import { apiGet, apiPost, ApiError, getTeacherToken, setTeacherToken } from '../lib/api';
import { SEED_BOOK, SEED_MATERIALS, SEED_QUESTIONS, SEED_QUIZ } from '../data/seedData';
import type {
  Book,
  InstitutionBranding,
  Material,
  MaterialStatus,
  Question,
  QuestionDifficulty,
  Quiz,
  QuizDifficultyFilter,
  QuizResult,
  ReadingProgress,
  Reflection,
  Student,
  TeacherInvite,
  TeacherRequest,
  UserProfile,
} from '../types/edu';
import type { GeneratedQuestionDraft } from '../utils/textbookQuestionGenerator';
import { generateDocId, normalizeStudentCode } from '../utils/quizLogic';

const LOCAL_SESSION_KEY = 'edu_pancasila_student_session_v1';
const REFRESH_EVENT = 'edu_pancasila_data_refresh';
const POLL_INTERVAL_MS = 10_000;

export interface StudentSession {
  studentId: string;
  studentCode: string;
  name: string;
  className: string;
  authUid: string;
  mode: 'mysql';
}

export interface TeacherUser {
  uid: string;
  name: string;
  email: string;
  role: 'admin' | 'teacher' | 'pending' | 'rejected';
  inviteCode?: string;
}

export interface TeacherAuthResult {
  user: TeacherUser;
  status: 'approved' | 'pending';
  inviteApplied?: boolean;
  inviteError?: string | null;
}

export class DuplicateStudentError extends Error {
  code = 'STUDENT_EXISTS_USE_CODE';
  constructor(message: string) {
    super(message);
    this.name = 'DuplicateStudentError';
  }
}

function notifyDataRefresh(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
  }
}

function createPoller(fetcher: () => Promise<void>): () => void {
  let disposed = false;
  let inFlight = false;
  let refreshRequested = false;
  const isPageVisible = () => document.visibilityState === 'visible';
  const run = async () => {
    if (disposed || !isPageVisible()) return;
    if (inFlight) {
      refreshRequested = true;
      return;
    }

    inFlight = true;
    try {
      await fetcher();
    } catch {
      // Keep polling after transient network errors.
    } finally {
      inFlight = false;
      if (refreshRequested && !disposed && isPageVisible()) {
        refreshRequested = false;
        void run();
      }
    }
  };
  void run();
  const timer = window.setInterval(() => void run(), POLL_INTERVAL_MS);
  const onRefresh = () => void run();
  const onVisibilityChange = () => {
    if (isPageVisible()) {
      void run();
    }
  };
  window.addEventListener(REFRESH_EVENT, onRefresh);
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    disposed = true;
    window.clearInterval(timer);
    window.removeEventListener(REFRESH_EVENT, onRefresh);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export function getStoredStudentSession(): StudentSession | null {
  const session = readLocalJson<StudentSession | null>(LOCAL_SESSION_KEY, null);
  if (!session) return null;
  return { ...session, mode: 'mysql' };
}

export function clearStoredStudentSession(): void {
  try {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  } catch {
    // ignore
  }
}

// =====================================================================
// Student Authentication
// =====================================================================

export async function loginStudentByName(
  fullName: string,
  className: string
): Promise<StudentSession> {
  try {
    const res = await apiPost<{ session: StudentSession }>('student_login_name', {
      name: fullName.trim(),
      className: className || 'V',
    });
    writeLocalJson(LOCAL_SESSION_KEY, res.session);
    notifyDataRefresh();
    return res.session;
  } catch (err) {
    if (err instanceof ApiError && err.code === 'STUDENT_EXISTS_USE_CODE') {
      throw new DuplicateStudentError(err.message);
    }
    throw err;
  }
}

export async function loginStudentByCode(rawCode: string): Promise<StudentSession> {
  const code = normalizeStudentCode(rawCode);
  const res = await apiPost<{ session: StudentSession }>('student_login_code', {
    code,
  });
  writeLocalJson(LOCAL_SESSION_KEY, res.session);
  notifyDataRefresh();
  return res.session;
}

export async function logoutStudent(): Promise<void> {
  clearStoredStudentSession();
  await apiPost('student_logout').catch(() => undefined);
}

// =====================================================================
// Teacher Authentication & Management
// =====================================================================

export async function fetchCurrentTeacher(): Promise<TeacherUser | null> {
  if (!getTeacherToken()) return null;
  try {
    const res = await apiGet<{ user: TeacherUser | null }>('teacher_me');
    return res.user || null;
  } catch {
    return null;
  }
}

export async function fetchTeacherProfile(_uid: string): Promise<UserProfile | null> {
  const user = await fetchCurrentTeacher();
  if (!user) return null;
  return {
    uid: user.uid,
    name: user.name,
    email: user.email,
    role:
      user.role === 'admin'
        ? 'admin'
        : user.role === 'teacher'
          ? 'teacher'
          : 'student',
    inviteCode: user.inviteCode,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function updateAdminCredentials(input: {
  currentPassword: string;
  newName?: string;
  newEmail?: string;
  newPassword?: string;
}): Promise<TeacherUser> {
  const res = await apiPost<{ user: TeacherUser }>('admin_update_credentials', {
    currentPassword: input.currentPassword,
    newName: input.newName?.trim() || '',
    newEmail: input.newEmail?.trim() || '',
    newPassword: input.newPassword || '',
  });
  notifyDataRefresh();
  return res.user;
}

export async function updateTeacherSelfProfile(input: {
  currentPassword?: string;
  newName?: string;
  newPassword?: string;
}): Promise<TeacherUser> {
  const res = await apiPost<{ user: TeacherUser }>('teacher_update_self', {
    currentPassword: input.currentPassword || '',
    newName: input.newName?.trim() || '',
    newPassword: input.newPassword || '',
  });
  notifyDataRefresh();
  return res.user;
}

export async function loginTeacherWithEmail(
  email: string,
  password: string
): Promise<TeacherAuthResult> {
  const res = await apiPost<{
    token: string;
    user: TeacherUser;
    status: 'approved' | 'pending';
  }>('teacher_login', { email: email.trim(), password });

  setTeacherToken(res.token);
  notifyDataRefresh();
  return {
    user: res.user,
    status: res.status,
  };
}

export async function registerTeacherWithEmail(
  name: string,
  email: string,
  password: string,
  inviteCode?: string
): Promise<TeacherAuthResult> {
  const res = await apiPost<{
    token: string;
    user: TeacherUser;
    status: 'approved' | 'pending';
    inviteApplied?: boolean;
    inviteError?: string | null;
  }>('teacher_register', {
    name: name.trim(),
    email: email.trim(),
    password,
    inviteCode: inviteCode?.trim() || '',
  });

  setTeacherToken(res.token);
  notifyDataRefresh();
  return {
    user: res.user,
    status: res.status,
    inviteApplied: res.inviteApplied,
    inviteError: res.inviteError,
  };
}

export async function activateTeacherWithInviteCode(
  _user: TeacherUser,
  rawCode: string,
  displayName?: string
): Promise<TeacherUser> {
  const res = await apiPost<{ user: TeacherUser }>('teacher_activate_invite', {
    code: rawCode.trim().toUpperCase(),
    name: displayName?.trim() || '',
  });
  notifyDataRefresh();
  return res.user;
}

export async function submitTeacherAccessRequest(
  _user: TeacherUser,
  displayName?: string
): Promise<void> {
  await apiPost('teacher_request_access', {
    name: displayName?.trim() || '',
  });
  notifyDataRefresh();
}

export async function logoutTeacher(): Promise<void> {
  await apiPost('teacher_logout').catch(() => undefined);
  setTeacherToken(null);
}

export function subscribeMyTeacherRequest(
  _uid: string,
  callback: (req: TeacherRequest | null) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ request: TeacherRequest | null }>('my_teacher_request');
    callback(res.request || null);
  });
}

export function subscribeTeacherInvites(
  callback: (invites: TeacherInvite[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: TeacherInvite[] }>('teacher_invites');
    callback(res.items || []);
  });
}

export function subscribeTeacherRequests(
  callback: (requests: TeacherRequest[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: TeacherRequest[] }>('teacher_requests');
    callback(res.items || []);
  });
}

export function subscribeTeacherAccounts(
  callback: (accounts: UserProfile[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: UserProfile[] }>('teacher_accounts');
    callback(res.items || []);
  });
}

export async function createTeacherInvite(
  _createdByUid: string,
  label: string,
  maxUses = 5
): Promise<TeacherInvite> {
  const res = await apiPost<{ item: TeacherInvite }>('teacher_invite_create', {
    label: label.trim() || 'Guru Kelas V',
    maxUses,
  });
  notifyDataRefresh();
  return res.item;
}

export async function toggleTeacherInviteActive(
  code: string,
  isActive: boolean
): Promise<void> {
  await apiPost('teacher_invite_toggle', { code, isActive });
  notifyDataRefresh();
}

export async function deleteTeacherInvite(code: string): Promise<void> {
  await apiPost('teacher_invite_delete', { code });
  notifyDataRefresh();
}

export async function approveTeacherRequest(
  request: TeacherRequest,
  _reviewerUid: string
): Promise<void> {
  await apiPost('teacher_request_approve', { uid: request.uid });
  notifyDataRefresh();
}

export async function rejectTeacherRequest(
  requestUid: string,
  _reviewerUid: string
): Promise<void> {
  await apiPost('teacher_request_reject', { uid: requestUid });
  notifyDataRefresh();
}

// =====================================================================
// Curriculum Seeding
// =====================================================================

export async function seedInitialCurriculumIfEmpty(_adminUid: string): Promise<void> {
  await apiPost('seed_curriculum', {
    force: false,
    materials: SEED_MATERIALS,
    book: SEED_BOOK,
    quiz: SEED_QUIZ,
    questions: SEED_QUESTIONS,
  });
  notifyDataRefresh();
}

export async function syncOfficialTextbookCurriculumByTeacher(
  _adminUid: string
): Promise<void> {
  await apiPost('seed_curriculum', {
    force: true,
    materials: SEED_MATERIALS,
    book: SEED_BOOK,
    quiz: SEED_QUIZ,
    questions: SEED_QUESTIONS,
  });
  notifyDataRefresh();
}

// =====================================================================
// Realtime Subscriptions (Polling + Instant Mutation Refresh)
// =====================================================================

export function subscribeMaterials(
  isTeacher: boolean,
  callback: (items: Material[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: Material[] }>('materials', { all: isTeacher ? 1 : 0 });
    callback(res.items && res.items.length > 0 ? res.items : SEED_MATERIALS);
  });
}

export function subscribeBooks(
  isTeacher: boolean,
  callback: (items: Book[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: Book[] }>('books', { all: isTeacher ? 1 : 0 });
    callback(res.items || []);
  });
}

export function subscribeQuizzes(
  isTeacher: boolean,
  callback: (items: Quiz[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: Quiz[] }>('quizzes', { all: isTeacher ? 1 : 0 });
    callback(res.items && res.items.length > 0 ? res.items : [SEED_QUIZ]);
  });
}

export function subscribeQuestions(
  isTeacher: boolean,
  callback: (items: Question[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: Question[] }>('questions', { all: isTeacher ? 1 : 0 });
    callback(res.items && res.items.length > 0 ? res.items : SEED_QUESTIONS);
  });
}

export function subscribeStudents(
  isTeacher: boolean,
  callback: (items: Student[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: Student[] }>('students', { all: isTeacher ? 1 : 0 });
    callback(res.items || []);
  });
}

export function subscribeMyStudentProfile(
  studentId: string,
  callback: (student: Student | null) => void
): () => void {
  if (!studentId) {
    callback(null);
    return () => undefined;
  }
  return createPoller(async () => {
    const res = await apiGet<{ item: Student | null }>('student_profile', { studentId });
    callback(res.item || null);
  });
}

export function subscribeResults(
  isTeacher: boolean,
  studentId: string | null,
  callback: (items: QuizResult[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: QuizResult[] }>('results', {
      all: isTeacher ? 1 : 0,
      studentId: studentId || undefined,
    });
    callback(res.items || []);
  });
}

export function subscribeReflections(
  isTeacher: boolean,
  studentId: string | null,
  callback: (items: Reflection[]) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ items: Reflection[] }>('reflections', {
      all: isTeacher ? 1 : 0,
      studentId: studentId || undefined,
    });
    callback(res.items || []);
  });
}

export function subscribeReadingProgress(
  studentId: string,
  callback: (progress: ReadingProgress | null) => void
): () => void {
  if (!studentId) {
    callback(null);
    return () => undefined;
  }
  return createPoller(async () => {
    const res = await apiGet<{ item: ReadingProgress | null }>('reading_progress', {
      studentId,
    });
    callback(res.item || null);
  });
}

// =====================================================================
// Student Write Actions
// =====================================================================

export async function saveQuizAttempt(
  session: StudentSession,
  _currentStudent: Student | undefined,
  quiz: Quiz,
  scored: Pick<
    QuizResult,
    'score' | 'correctCount' | 'wrongCount' | 'totalQuestions' | 'percentage' | 'answers'
  >
): Promise<QuizResult> {
  const res = await apiPost<{ item: QuizResult }>('save_quiz_attempt', {
    id: generateDocId('res'),
    studentId: session.studentId,
    quizId: quiz.id,
    quizTitle: quiz.title,
    score: scored.score,
    correctCount: scored.correctCount,
    wrongCount: scored.wrongCount,
    totalQuestions: scored.totalQuestions,
    percentage: scored.percentage,
    answers: scored.answers,
  });
  notifyDataRefresh();
  return res.item;
}

export async function saveStudentReflection(
  session: StudentSession,
  topic: string,
  content: string
): Promise<Reflection> {
  const res = await apiPost<{ item: Reflection }>('save_reflection', {
    studentId: session.studentId,
    topic: topic.trim(),
    content: content.trim(),
  });
  notifyDataRefresh();
  return res.item;
}

export async function saveReadingProgressState(
  session: StudentSession,
  input: {
    bookId: string;
    lastPage: number;
    totalPages: number;
    completedMaterialIds: string[];
  }
): Promise<ReadingProgress> {
  const res = await apiPost<{ item: ReadingProgress }>('save_reading_progress', {
    studentId: session.studentId,
    bookId: input.bookId,
    lastPage: input.lastPage,
    totalPages: input.totalPages,
    completedMaterialIds: input.completedMaterialIds,
  });
  notifyDataRefresh();
  return res.item;
}

// =====================================================================
// Teacher CRUD Operations
// =====================================================================

export async function upsertStudentByTeacher(input: {
  id?: string;
  name: string;
  className: string;
}): Promise<Student> {
  const res = await apiPost<{ item: Student }>('student_upsert', input);
  notifyDataRefresh();
  return res.item;
}

export async function deleteStudentByTeacher(
  studentId: string,
  _results?: QuizResult[],
  _reflections?: Reflection[]
): Promise<{ deletedResults: number; deletedReflections: number }> {
  const res = await apiPost<{
    deletedResults?: number;
    deletedReflections?: number;
  }>('student_delete', { studentId });
  notifyDataRefresh();
  return {
    deletedResults: Number(res.deletedResults || 0),
    deletedReflections: Number(res.deletedReflections || 0),
  };
}

export async function upsertMaterialByTeacher(input: {
  id?: string;
  title: string;
  description: string;
  content: string;
  chapter: string;
  bookPage?: number;
  imageUrl?: string;
  status: MaterialStatus;
  order: number;
}): Promise<Material> {
  const res = await apiPost<{ item: Material }>('material_upsert', input);
  notifyDataRefresh();
  return res.item;
}

export async function deleteMaterialByTeacher(materialId: string): Promise<void> {
  await apiPost('material_delete', { materialId });
  notifyDataRefresh();
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadAndSaveBookByTeacher(input: {
  id?: string;
  file?: File | null;
  title: string;
  description?: string;
  existingFileName?: string;
  existingFileUrl?: string;
  totalPages: number;
  isActive: boolean;
  uploadedBy?: string;
}): Promise<Book> {
  if (input.file) {
    // 1. Minta presigned URL dari backend agar bisa upload langsung ke Neon Object Storage
    //    (aman untuk file PDF besar tanpa terkena batas 4.5 MB Vercel Serverless)
    try {
      const presign = await apiPost<{
        bookId: string;
        key: string;
        uploadUrl: string;
        fileName: string;
      }>('book_presign_upload', {
        id: input.id,
        fileName: input.file.name,
        contentType: 'application/pdf',
      });

      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/pdf',
        },
        body: input.file,
      });

      if (!putRes.ok) {
        throw new Error(`Unggah ke Neon Storage gagal (HTTP ${putRes.status}).`);
      }

      const res = await apiPost<{ item: Book }>('book_upsert', {
        id: presign.bookId,
        title: input.title,
        description: input.description || '',
        fileName: presign.fileName,
        storageKey: presign.key,
        totalPages: input.totalPages,
        isActive: input.isActive,
      });
      notifyDataRefresh();
      return res.item;
    } catch (directErr) {
      // Fallback: jika browser diblokir CORS saat PUT langsung & file <= 3 MB, kirim via API
      if (input.file.size <= 3 * 1024 * 1024) {
        const fileBase64 = await fileToBase64(input.file);
        const res = await apiPost<{ item: Book }>('book_upload', {
          id: input.id,
          title: input.title,
          description: input.description || '',
          fileName: input.file.name,
          fileBase64,
          totalPages: input.totalPages,
          isActive: input.isActive,
        });
        notifyDataRefresh();
        return res.item;
      }
      throw directErr;
    }
  }

  const res = await apiPost<{ item: Book }>('book_upsert', {
    id: input.id,
    title: input.title,
    description: input.description || '',
    fileName: input.existingFileName || 'buku.pdf',
    fileUrl: input.existingFileUrl || '',
    totalPages: input.totalPages,
    isActive: input.isActive,
  });
  notifyDataRefresh();
  return res.item;
}

export async function toggleBookActiveByTeacher(
  book: Book,
  isActive: boolean
): Promise<void> {
  await apiPost('book_toggle', { bookId: book.id, isActive });
  notifyDataRefresh();
}

export async function deleteBookByTeacher(bookId: string): Promise<void> {
  await apiPost('book_delete', { bookId });
  notifyDataRefresh();
}

export async function upsertQuestionByTeacher(
  input: Omit<Question, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<Question> {
  const res = await apiPost<{ item: Question }>('question_upsert', input);
  notifyDataRefresh();
  return res.item;
}

export async function toggleQuestionPublishedByTeacher(
  question: Question,
  isPublished: boolean
): Promise<void> {
  await apiPost('question_toggle', { questionId: question.id, isPublished });
  notifyDataRefresh();
}

export async function updateQuestionDifficultyByTeacher(
  question: Question,
  difficulty: QuestionDifficulty
): Promise<void> {
  await apiPost('question_difficulty', { questionId: question.id, difficulty });
  notifyDataRefresh();
}

export async function saveGeneratedQuestionsBatch(
  drafts: GeneratedQuestionDraft[],
  options: {
    quizId: string;
    points: number;
    publishImmediately: boolean;
    startOrder: number;
  }
): Promise<{ createdCount: number; createdIds: string[] }> {
  const res = await apiPost<{ createdCount: number; createdIds: string[] }>(
    'questions_batch_save',
    {
      quizId: options.quizId,
      drafts,
      points: options.points,
      publishImmediately: options.publishImmediately,
      startOrder: options.startOrder,
    }
  );
  notifyDataRefresh();
  return res;
}

export async function deleteQuestionByTeacher(questionId: string): Promise<void> {
  await apiPost('question_delete', { questionId });
  notifyDataRefresh();
}

export async function upsertQuizByTeacher(input: {
  id?: string;
  title: string;
  description: string;
  questionIds: string[];
  pointsPerQuestion: number;
  maxScore?: number;
  difficulty?: QuizDifficultyFilter;
  isActive: boolean;
}): Promise<Quiz> {
  const res = await apiPost<{ item: Quiz }>('quiz_upsert', input);
  notifyDataRefresh();
  return res.item;
}

export async function toggleQuizActiveByTeacher(
  quiz: Quiz,
  isActive: boolean
): Promise<void> {
  await apiPost('quiz_toggle', { quizId: quiz.id, isActive });
  notifyDataRefresh();
}

export async function deleteQuizByTeacher(quizId: string): Promise<void> {
  await apiPost('quiz_delete', { quizId });
  notifyDataRefresh();
}

export async function deleteReflectionByTeacher(reflectionId: string): Promise<void> {
  await apiPost('reflection_delete', { reflectionId });
  notifyDataRefresh();
}

// =====================================================================
// Institution Branding & Logo Upload
// =====================================================================

const DEFAULT_BRANDING: InstitutionBranding = {
  institutionName: 'EDU PANCASILA',
  logoUrl: '',
  logoMime: '',
};

export async function fetchBranding(): Promise<InstitutionBranding> {
  try {
    const res = await apiGet<{ branding?: InstitutionBranding }>('branding');
    return res.branding || DEFAULT_BRANDING;
  } catch {
    return DEFAULT_BRANDING;
  }
}

export function subscribeBranding(
  callback: (branding: InstitutionBranding) => void
): () => void {
  return createPoller(async () => {
    const res = await apiGet<{ branding?: InstitutionBranding }>('branding');
    if (res.branding) callback(res.branding);
  });
}

export async function uploadAndSaveBranding(input: {
  institutionName?: string;
  file?: File | null;
}): Promise<InstitutionBranding> {
  if (input.file) {
    const contentType = input.file.type || 'image/png';
    try {
      const presign = await apiPost<{
        key: string;
        uploadUrl: string;
        contentType: string;
      }>('branding_presign_upload', {
        fileName: input.file.name,
        contentType,
      });

      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': presign.contentType },
        body: input.file,
      });
      if (!putRes.ok) {
        throw new Error(`Unggah logo gagal (HTTP ${putRes.status}).`);
      }

      const res = await apiPost<{ branding: InstitutionBranding }>('branding_update', {
        institutionName: input.institutionName || '',
        storageKey: presign.key,
        contentType: presign.contentType,
      });
      notifyDataRefresh();
      return res.branding;
    } catch (directErr) {
      if (input.file.size <= 3 * 1024 * 1024) {
        const fileBase64 = await fileToBase64(input.file);
        const res = await apiPost<{ branding: InstitutionBranding }>('branding_upload', {
          institutionName: input.institutionName || '',
          fileName: input.file.name,
          contentType,
          fileBase64,
        });
        notifyDataRefresh();
        return res.branding;
      }
      throw directErr;
    }
  }

  const res = await apiPost<{ branding: InstitutionBranding }>('branding_update', {
    institutionName: input.institutionName || '',
  });
  notifyDataRefresh();
  return res.branding;
}

export async function resetInstitutionLogo(): Promise<InstitutionBranding> {
  const res = await apiPost<{ branding: InstitutionBranding }>('branding_reset_logo', {});
  notifyDataRefresh();
  return res.branding;
}
