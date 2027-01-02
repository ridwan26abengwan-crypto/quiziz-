import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Gamepad2,
  Heart,
  HelpCircle,
  Home,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import type {
  Book,
  Material,
  MaterialStatus,
  OptionKey,
  Question,
  QuestionDifficulty,
  Quiz,
  QuizDifficultyFilter,
  QuizResult,
  Reflection,
  Student,
  TeacherInvite,
  TeacherRequest,
  UserProfile,
} from '../types/edu';
import {
  computeTeacherAnalytics,
  DIFFICULTY_META,
  formatIndonesianDate,
  QUIZ_DIFFICULTY_LABELS,
  rankLeaderboard,
  resolveActiveQuestionsForQuiz,
} from '../utils/quizLogic';
import {
  OFFICIAL_TEXTBOOK_FILENAME,
  OFFICIAL_TEXTBOOK_TITLE,
  OFFICIAL_TEXTBOOK_TOTAL_PAGES,
  OFFICIAL_TEXTBOOK_URL,
  resolveMaterialBookPage,
} from '../utils/materialParser';
import {
  generateTextbookQuestions,
  type GeneratedQuestionDraft,
  type GeneratorDifficultyFilter,
  type TextbookChapterFilter,
} from '../utils/textbookQuestionGenerator';
import { DATABASE_CONFIG_SUMMARY } from '../lib/api';
import {
  approveTeacherRequest,
  createTeacherInvite,
  deleteBookByTeacher,
  deleteMaterialByTeacher,
  deleteQuestionByTeacher,
  deleteQuizByTeacher,
  deleteReflectionByTeacher,
  deleteStudentByTeacher,
  deleteTeacherInvite,
  rejectTeacherRequest,
  resetInstitutionLogo,
  saveGeneratedQuestionsBatch,
  seedInitialCurriculumIfEmpty,
  subscribeTeacherAccounts,
  subscribeTeacherInvites,
  subscribeTeacherRequests,
  syncOfficialTextbookCurriculumByTeacher,
  toggleBookActiveByTeacher,
  toggleQuestionPublishedByTeacher,
  toggleQuizActiveByTeacher,
  toggleTeacherInviteActive,
  updateAdminCredentials,
  updateQuestionDifficultyByTeacher,
  updateTeacherSelfProfile,
  uploadAndSaveBookByTeacher,
  uploadAndSaveBranding,
  upsertMaterialByTeacher,
  upsertQuestionByTeacher,
  upsertQuizByTeacher,
  upsertStudentByTeacher,
  type TeacherUser,
} from '../services/eduService';
import { DefaultPancasilaSvg, PancasilaCrestIcon, useBranding } from './BrandEmblem';
import { AdminAnalyticsDashboard } from './AdminAnalyticsDashboard';
import { ConfirmDialog, type ConfirmDialogState } from './ConfirmDialog';
import { LeaderboardView } from './LeaderboardView';
import { PdfBookReader } from './PdfBookReader';

export type TeacherTab =
  | 'dashboard'
  | 'students'
  | 'materials'
  | 'books'
  | 'questions'
  | 'quizzes'
  | 'results'
  | 'leaderboard'
  | 'reflections'
  | 'settings';

interface TeacherPortalProps {
  teacherName: string;
  teacherEmail: string;
  teacherUid: string;
  teacherRole: 'admin' | 'teacher';
  teacherInviteCode?: string;
  onTeacherProfileUpdated?: (user: TeacherUser) => void;
  students: Student[];
  materials: Material[];
  books: Book[];
  quizzes: Quiz[];
  questions: Question[];
  results: QuizResult[];
  reflections: Reflection[];
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onLogout: () => void;
}

const ADMIN_SIDEBAR_ITEMS: {
  id: TeacherTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard Admin', icon: Home },
  { id: 'students', label: 'Semua Siswa', icon: Users },
  { id: 'materials', label: 'Kelola Materi', icon: FileText },
  { id: 'books', label: 'Kelola Buku', icon: BookOpen },
  { id: 'questions', label: 'Bank Soal', icon: HelpCircle },
  { id: 'quizzes', label: 'Kelola Kuis', icon: Gamepad2 },
  { id: 'results', label: 'Rekap Nilai', icon: ClipboardCheck },
  { id: 'leaderboard', label: 'Papan Peringkat', icon: Trophy },
  { id: 'reflections', label: 'Refleksi Siswa', icon: Heart },
  { id: 'settings', label: 'Pengaturan Admin', icon: Settings },
];

const GURU_SIDEBAR_ITEMS: {
  id: TeacherTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Ruang Guru', icon: Home },
  { id: 'students', label: 'Data Siswa', icon: Users },
  { id: 'materials', label: 'Materi Pelajaran', icon: FileText },
  { id: 'books', label: 'Buku Siswa PDF', icon: BookOpen },
  { id: 'questions', label: 'Buat Soal', icon: HelpCircle },
  { id: 'quizzes', label: 'Daftar Kuis', icon: Gamepad2 },
  { id: 'results', label: 'Hasil Belajar', icon: ClipboardCheck },
  { id: 'leaderboard', label: 'Peringkat Kelas', icon: Trophy },
  { id: 'reflections', label: 'Catatan Refleksi', icon: Heart },
  { id: 'settings', label: 'Profil Saya', icon: Settings },
];

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  teacherName,
  teacherEmail,
  teacherUid,
  teacherRole,
  teacherInviteCode,
  onTeacherProfileUpdated,
  students,
  materials,
  books,
  quizzes,
  questions,
  results,
  reflections,
  onNotify,
  onLogout,
}) => {
  const isAdmin = teacherRole === 'admin';
  const sidebarItems = isAdmin ? ADMIN_SIDEBAR_ITEMS : GURU_SIDEBAR_ITEMS;
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<TeacherTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const openConfirmDelete = (config: Omit<ConfirmDialogState, 'open'>) => {
    setConfirmDialog({ ...config, open: true });
  };

  const runConfirmDelete = async () => {
    if (!confirmDialog) return;
    setConfirmLoading(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  const { branding, setBranding } = useBranding();
  const [institutionNameInput, setInstitutionNameInput] = useState(
    branding.institutionName || 'EDU PANCASILA'
  );
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string>('');
  const [savingBranding, setSavingBranding] = useState(false);

  useEffect(() => {
    setInstitutionNameInput(branding.institutionName || 'EDU PANCASILA');
  }, [branding.institutionName]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreviewUrl('');
      return;
    }
    const objUrl = URL.createObjectURL(logoFile);
    setLogoPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [logoFile]);

  const handleSelectLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
    if (!allowed.includes(file.type)) {
      onNotify('error', 'Format logo harus PNG, JPG, WebP, atau SVG.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('error', 'Ukuran file logo maksimal 5 MB.');
      return;
    }
    setLogoFile(file);
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBranding(true);
    try {
      const updated = await uploadAndSaveBranding({
        institutionName: institutionNameInput.trim() || 'EDU PANCASILA',
        file: logoFile,
      });
      setBranding(updated);
      setLogoFile(null);
      onNotify('success', 'Logo & nama lembaga berhasil disimpan dan langsung tampil di seluruh aplikasi.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan logo lembaga.'
      );
    } finally {
      setSavingBranding(false);
    }
  };

  const handleResetLogo = () => {
    openConfirmDelete({
      title: 'Hapus Logo Lembaga?',
      description: 'Logo lembaga akan dihapus dan tampilan kembali ke lambang default EDU PANCASILA.',
      itemLabel: branding.institutionName || 'Logo Lembaga',
      confirmText: 'Ya, Reset Logo',
      onConfirm: async () => {
        setSavingBranding(true);
        try {
          const updated = await resetInstitutionLogo();
          setBranding(updated);
          setLogoFile(null);
          onNotify('success', 'Logo lembaga berhasil dihapus dan dikembalikan ke default.');
        } catch (err) {
          onNotify(
            'error',
            err instanceof Error ? err.message : 'Gagal mereset logo lembaga.'
          );
        } finally {
          setSavingBranding(false);
        }
      },
    });
  };

  // State form edit Email & Password Admin / Profil Guru
  const [profileName, setProfileName] = useState(teacherName);
  const [profileEmail, setProfileEmail] = useState(teacherEmail);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  useEffect(() => {
    setProfileName(teacherName);
    setProfileEmail(teacherEmail);
  }, [teacherName, teacherEmail]);
  const [searchTerm, setSearchTerm] = useState('');
  const [busy, setBusy] = useState(false);

  // Student modal state
  const [studentModal, setStudentModal] = useState<{
    open: boolean;
    editingId?: string;
    name: string;
    className: string;
  }>({ open: false, name: '', className: 'V' });
  const [inspectStudent, setInspectStudent] = useState<Student | null>(null);
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<Student | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Material modal state
  const [materialModal, setMaterialModal] = useState<{
    open: boolean;
    editingId?: string;
    title: string;
    description: string;
    chapter: string;
    content: string;
    imageUrl: string;
    bookPage: number;
    status: MaterialStatus;
    order: number;
  }>({
    open: false,
    title: '',
    description: '',
    chapter: 'Bab 1 • Pancasila',
    content: '',
    imageUrl: '',
    bookPage: 19,
    status: 'published',
    order: 1,
  });

  // Book modal & PDF preview state
  const [bookModal, setBookModal] = useState<{
    open: boolean;
    editingId?: string;
    title: string;
    description: string;
    file: File | null;
    existingFileName: string;
    existingFileUrl: string;
    totalPages: number;
    isActive: boolean;
  }>({
    open: false,
    title: '',
    description: '',
    file: null,
    existingFileName: '',
    existingFileUrl: '',
    totalPages: OFFICIAL_TEXTBOOK_TOTAL_PAGES,
    isActive: true,
  });
  const [detectingPages, setDetectingPages] = useState(false);
  const [detectedPageInfo, setDetectedPageInfo] = useState<string>('');
  const [previewBook, setPreviewBook] = useState<Book | null>(null);

  // Question filter & modal state
  const [questionDiffFilter, setQuestionDiffFilter] = useState<'semua' | QuestionDifficulty>('semua');
  const [questionStatusFilter, setQuestionStatusFilter] = useState<'semua' | 'aktif' | 'nonaktif'>('semua');
  const [questionChapterFilter, setQuestionChapterFilter] = useState<TextbookChapterFilter>('semua');

  const [questionModal, setQuestionModal] = useState<{
    open: boolean;
    editingId?: string;
    quizId: string;
    question: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: OptionKey;
    points: number;
    order: number;
    isPublished: boolean;
    difficulty: QuestionDifficulty;
    chapter: string;
    explanation: string;
  }>({
    open: false,
    quizId: quizzes[0]?.id || 'kuis-pendidikan-pancasila-kelas-5',
    question: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctOption: 'A',
    points: 18,
    order: 1,
    isPublished: true,
    difficulty: 'sedang',
    chapter: 'Bab 1 • Pancasila dalam Kehidupanku',
    explanation: '',
  });

  // Automated textbook question generator modal state
  const [autoGenModal, setAutoGenModal] = useState<{
    open: boolean;
    chapter: TextbookChapterFilter;
    difficulty: GeneratorDifficultyFilter;
    count: number;
    quizId: string;
    pointsPerQuestion: number;
    attachToQuiz: boolean;
    drafts: (GeneratedQuestionDraft & { selected: boolean })[];
    metaInfo: { availableFreshCount: number; usedFallbackDuplicates: boolean } | null;
  }>({
    open: false,
    chapter: 'semua',
    difficulty: 'campuran',
    count: 5,
    quizId: quizzes[0]?.id || 'kuis-pendidikan-pancasila-kelas-5',
    pointsPerQuestion: 18,
    attachToQuiz: true,
    drafts: [],
    metaInfo: null,
  });

  // Quiz modal state
  const [quizModal, setQuizModal] = useState<{
    open: boolean;
    editingId?: string;
    title: string;
    description: string;
    questionIds: string[];
    pointsPerQuestion: number;
    difficulty: QuizDifficultyFilter;
    isActive: boolean;
  }>({
    open: false,
    title: '',
    description: '',
    questionIds: [],
    pointsPerQuestion: 18,
    difficulty: 'semua',
    isActive: true,
  });

  const [teacherInvites, setTeacherInvites] = useState<TeacherInvite[]>([]);
  const [teacherRequests, setTeacherRequests] = useState<TeacherRequest[]>([]);
  const [teacherAccounts, setTeacherAccounts] = useState<UserProfile[]>([]);
  const [inviteLabel, setInviteLabel] = useState('Guru Kelas V');
  const [inviteMaxUses, setInviteMaxUses] = useState(5);
  const [copiedInviteCode, setCopiedInviteCode] = useState<string | null>(null);

  useEffect(() => {
    if (!teacherUid || !isAdmin) {
      setTeacherInvites([]);
      setTeacherRequests([]);
      setTeacherAccounts([]);
      return;
    }
    const unsubs = [
      subscribeTeacherInvites(setTeacherInvites),
      subscribeTeacherRequests(setTeacherRequests),
      subscribeTeacherAccounts(setTeacherAccounts),
    ];
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [teacherUid, isAdmin]);

  const pendingRequestsCount = useMemo(
    () => teacherRequests.filter((r) => r.status === 'pending').length,
    [teacherRequests]
  );

  const analytics = useMemo(
    () => computeTeacherAnalytics(students, materials, quizzes, results),
    [students, materials, quizzes, results]
  );

  const leaderboard = useMemo(() => rankLeaderboard(students), [students]);

  const navigateTab = (tab: TeacherTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setSearchTerm('');
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await createTeacherInvite(
        teacherUid,
        inviteLabel,
        inviteMaxUses
      );
      setInviteLabel('Guru Kelas V');
      onNotify('success', `Kode undangan guru dibuat: ${created.code}`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal membuat kode undangan.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleInvite = async (code: string, isActive: boolean) => {
    setBusy(true);
    try {
      await toggleTeacherInviteActive(code, isActive);
      onNotify(
        'success',
        isActive
          ? `Kode ${code} diaktifkan kembali.`
          : `Kode ${code} dinonaktifkan.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mengubah status kode.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteInvite = (code: string) => {
    openConfirmDelete({
      title: 'Hapus Kode Undangan?',
      description: 'Kode undangan yang dihapus tidak dapat digunakan lagi oleh guru baru.',
      itemLabel: code,
      confirmText: 'Ya, Hapus Kode',
      onConfirm: async () => {
        setBusy(true);
        try {
          await deleteTeacherInvite(code);
          onNotify('success', `Kode undangan ${code} berhasil dihapus.`);
        } catch (err) {
          onNotify(
            'error',
            err instanceof Error ? err.message : 'Gagal menghapus kode undangan.'
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleCopyInvite = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopiedInviteCode(code);
    window.setTimeout(() => setCopiedInviteCode(null), 2000);
  };

  const handleApproveRequest = async (req: TeacherRequest) => {
    setBusy(true);
    try {
      await approveTeacherRequest(teacherUid, req);
      onNotify('success', `Akses guru untuk ${req.name} telah disetujui.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyetujui permintaan guru.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRejectRequest = async (req: TeacherRequest) => {
    setBusy(true);
    try {
      await rejectTeacherRequest(teacherUid, req.uid);
      onNotify('info', `Permintaan akses ${req.name} ditolak.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menolak permintaan guru.'
      );
    } finally {
      setBusy(false);
    }
  };

  // =========================================================
  // Handlers: Student CRUD
  // =========================================================
  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (studentModal.name.trim().length < 2) {
      onNotify('error', 'Nama siswa minimal 2 huruf.');
      return;
    }
    setBusy(true);
    try {
      const res = await upsertStudentByTeacher({
        id: studentModal.editingId,
        name: studentModal.name,
        className: studentModal.className,
      });
      setStudentModal({ open: false, name: '', className: 'V' });
      onNotify(
        'success',
        `Data siswa berhasil disimpan ke database MySQL (Kode Unik: ${res.studentCode}).`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan data siswa.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteStudent = async () => {
    if (!deleteStudentTarget) return;
    const target = deleteStudentTarget;
    setBusy(true);
    try {
      const { deletedResults } = await deleteStudentByTeacher(target.id);
      if (inspectStudent?.id === target.id) {
        setInspectStudent(null);
      }
      setDeleteStudentTarget(null);
      onNotify(
        'success',
        `Siswa ${target.name} beserta ${deletedResults} hasil kuisnya telah dihapus permanen.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus siswa dan hasil kuisnya.'
      );
    } finally {
      setBusy(false);
    }
  };

  // =========================================================
  // Handlers: Material CRUD
  // =========================================================
  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await upsertMaterialByTeacher({
        id: materialModal.editingId,
        title: materialModal.title,
        description: materialModal.description,
        chapter: materialModal.chapter,
        content: materialModal.content,
        imageUrl: materialModal.imageUrl || undefined,
        bookPage: materialModal.bookPage,
        status: materialModal.status,
        order: materialModal.order,
      });
      setMaterialModal((p) => ({ ...p, open: false }));
      onNotify('success', 'Materi pembelajaran berhasil disimpan.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan materi.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMaterialStatus = async (mat: Material) => {
    setBusy(true);
    try {
      await upsertMaterialByTeacher({
        id: mat.id,
        title: mat.title,
        description: mat.description,
        chapter: mat.chapter,
        content: mat.content,
        imageUrl: mat.imageUrl,
        bookPage: mat.bookPage,
        status: mat.status === 'published' ? 'draft' : 'published',
        order: mat.order,
      });
      onNotify(
        'success',
        mat.status === 'published'
          ? 'Materi disembunyikan dari siswa.'
          : 'Materi dipublikasikan ke siswa.'
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mengubah status materi.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSyncOfficialCurriculum = async () => {
    setBusy(true);
    try {
      await syncOfficialTextbookCurriculumByTeacher(teacherUid);
      onNotify(
        'success',
        'Materi lengkap (Bab 1–4 + Glosarium) dan Buku Siswa Pendidikan Pancasila (192 Hal.) berhasil diperbarui ke database.'
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memperbarui materi resmi.'
      );
    } finally {
      setBusy(false);
    }
  };

  // =========================================================
  // Handlers: Book PDF Upload & CRUD
  // =========================================================
  const detectPdfPageCount = async (file: File): Promise<number | null> => {
    const buffer = await file.arrayBuffer();

    // 1. Metode utama: PDF.js (paling akurat untuk semua PDF modern)
    try {
      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer.slice(0)),
      });
      const pdf = await loadingTask.promise;
      const count = pdf.numPages;
      await pdf.destroy().catch(() => undefined);
      if (count >= 1) return count;
    } catch {
      // lanjut ke fallback pembacaan struktur PDF
    }

    // 2. Fallback: hitung objek /Type /Page langsung dari isi file PDF
    try {
      const rawText = new TextDecoder('latin1').decode(new Uint8Array(buffer));
      const pageMatches = rawText.match(/\/Type\s*\/Page(?![sA-Za-z])/g);
      if (pageMatches && pageMatches.length >= 1) {
        return pageMatches.length;
      }
      const countMatches = [...rawText.matchAll(/\/Count\s+(\d+)/g)];
      if (countMatches.length > 0) {
        const maxCount = Math.max(...countMatches.map((m) => Number(m[1]) || 0));
        if (maxCount >= 1) return maxCount;
      }
    } catch {
      // ignore fallback error
    }

    return null;
  };

  const handlePdfFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      onNotify('error', 'Harap pilih file berformat PDF (.pdf).');
      return;
    }

    setDetectingPages(true);
    setDetectedPageInfo('');
    setBookModal((prev) => ({
      ...prev,
      file,
      title: prev.title || file.name.replace(/\.pdf$/i, ''),
    }));

    try {
      const detectedPages = await detectPdfPageCount(file);
      if (detectedPages && detectedPages >= 1) {
        setBookModal((prev) => ({
          ...prev,
          file,
          title: prev.title || file.name.replace(/\.pdf$/i, ''),
          totalPages: detectedPages,
        }));
        setDetectedPageInfo(`Terdeteksi otomatis: ${detectedPages} halaman dari "${file.name}".`);
        onNotify('info', `Jumlah halaman terdeteksi otomatis: ${detectedPages} halaman.`);
      } else {
        setDetectedPageInfo('Jumlah halaman belum terbaca otomatis, silakan isi manual.');
      }
    } finally {
      setDetectingPages(false);
    }
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (detectingPages) {
      onNotify('info', 'Tunggu sebentar, sedang mendeteksi jumlah halaman PDF...');
      return;
    }
    setBusy(true);
    try {
      let finalTotalPages = Math.max(1, Number(bookModal.totalPages) || 1);
      if (bookModal.file && !detectedPageInfo.startsWith('Terdeteksi otomatis:')) {
        const rechecked = await detectPdfPageCount(bookModal.file);
        if (rechecked && rechecked >= 1) {
          finalTotalPages = rechecked;
        }
      }

      await uploadAndSaveBookByTeacher({
        id: bookModal.editingId,
        title: bookModal.title,
        description: bookModal.description,
        file: bookModal.file,
        existingFileName: bookModal.existingFileName,
        existingFileUrl: bookModal.existingFileUrl,
        totalPages: finalTotalPages,
        isActive: bookModal.isActive,
      });
      setBookModal((p) => ({ ...p, open: false, file: null }));
      setDetectedPageInfo('');
      onNotify(
        'success',
        `Buku PDF berhasil disimpan (${finalTotalPages} halaman) dan langsung tersinkron ke akun siswa.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mengunggah buku PDF.'
      );
    } finally {
      setBusy(false);
    }
  };

  // =========================================================
  // Handlers: Question, Auto-Generator & Quiz CRUD
  // =========================================================
  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const savedId = await upsertQuestionByTeacher({
        id: questionModal.editingId,
        quizId: questionModal.quizId,
        question: questionModal.question,
        optionA: questionModal.optionA,
        optionB: questionModal.optionB,
        optionC: questionModal.optionC,
        optionD: questionModal.optionD,
        correctOption: questionModal.correctOption,
        points: questionModal.points,
        order: questionModal.order,
        isPublished: questionModal.isPublished,
        difficulty: questionModal.difficulty,
        chapter: questionModal.chapter,
        explanation: questionModal.explanation,
      });

      const targetQuiz = quizzes.find((qz) => qz.id === questionModal.quizId);
      if (targetQuiz && !targetQuiz.questionIds.includes(savedId)) {
        await upsertQuizByTeacher({
          id: targetQuiz.id,
          title: targetQuiz.title,
          description: targetQuiz.description,
          questionIds: [...targetQuiz.questionIds, savedId],
          pointsPerQuestion: targetQuiz.pointsPerQuestion,
          difficulty: targetQuiz.difficulty || 'semua',
          isActive: targetQuiz.isActive,
        });
      }

      setQuestionModal((p) => ({ ...p, open: false }));
      onNotify('success', 'Soal berhasil disimpan.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan soal.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleQuestionPublished = async (q: Question) => {
    setBusy(true);
    try {
      await toggleQuestionPublishedByTeacher(q, !q.isPublished);
      onNotify(
        'success',
        !q.isPublished
          ? 'Soal diaktifkan dan tampil di Quiziz siswa.'
          : 'Soal dinonaktifkan dari Quiziz siswa.'
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mengubah status soal.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleChangeQuestionDifficulty = async (
    q: Question,
    difficulty: QuestionDifficulty
  ) => {
    setBusy(true);
    try {
      await updateQuestionDifficultyByTeacher(q, difficulty);
      onNotify(
        'success',
        `Tingkat kesulitan soal diubah menjadi ${DIFFICULTY_META[difficulty].label}.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memperbarui tingkat kesulitan.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      onNotify('error', 'Masukkan password admin saat ini untuk menyimpan perubahan.');
      return;
    }
    if (newPassword && newPassword.length < 6) {
      onNotify('error', 'Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword && newPassword !== confirmNewPassword) {
      onNotify('error', 'Konfirmasi password baru tidak cocok.');
      return;
    }
    setBusy(true);
    try {
      const updated = await updateAdminCredentials({
        currentPassword,
        newName: profileName,
        newEmail: profileEmail,
        newPassword: newPassword || undefined,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onTeacherProfileUpdated?.(updated);
      onNotify('success', 'Email, nama, dan password Admin berhasil diperbarui.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memperbarui akun Admin.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGuruProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword && newPassword.length < 6) {
      onNotify('error', 'Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword && newPassword !== confirmNewPassword) {
      onNotify('error', 'Konfirmasi password baru tidak cocok.');
      return;
    }
    if (newPassword && !currentPassword) {
      onNotify('error', 'Masukkan password saat ini untuk mengganti password.');
      return;
    }
    setBusy(true);
    try {
      const updated = await updateTeacherSelfProfile({
        currentPassword: currentPassword || undefined,
        newName: profileName,
        newPassword: newPassword || undefined,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onTeacherProfileUpdated?.(updated);
      onNotify('success', 'Profil guru berhasil diperbarui.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memperbarui profil guru.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateTextbookDrafts = () => {
    const safeCount = Math.max(5, Math.min(20, Math.floor(autoGenModal.count) || 5));
    const out = generateTextbookQuestions({
      chapter: autoGenModal.chapter,
      difficulty: autoGenModal.difficulty,
      count: safeCount,
      quizId:
        autoGenModal.quizId ||
        quizzes[0]?.id ||
        'kuis-pendidikan-pancasila-kelas-5',
      existingQuestions: questions,
      pointsPerQuestion: autoGenModal.pointsPerQuestion,
      startOrder: questions.length + 1,
    });
    setAutoGenModal((prev) => ({
      ...prev,
      count: safeCount,
      drafts: out.drafts.map((d) => ({ ...d, selected: true })),
      metaInfo: {
        availableFreshCount: out.availableFreshCount,
        usedFallbackDuplicates: out.usedFallbackDuplicates,
      },
    }));
  };

  const handleSaveGeneratedDrafts = async () => {
    const chosenDrafts = autoGenModal.drafts.filter((d) => d.selected);
    if (chosenDrafts.length === 0) {
      onNotify('error', 'Pilih minimal 1 soal hasil generator untuk disimpan.');
      return;
    }
    setBusy(true);
    try {
      const targetQuizId =
        autoGenModal.quizId ||
        quizzes[0]?.id ||
        'kuis-pendidikan-pancasila-kelas-5';
      const targetQuiz = quizzes.find((qz) => qz.id === targetQuizId);
      const res = await saveGeneratedQuestionsBatch(chosenDrafts, {
        quizId: targetQuizId,
        points: autoGenModal.pointsPerQuestion || 18,
        publishImmediately: autoGenModal.attachToQuiz,
        startOrder: questions.length + 1,
      });
      setAutoGenModal((p) => ({ ...p, open: false, drafts: [], metaInfo: null }));
      onNotify(
        'success',
        `${res.createdCount} soal otomatis dari Buku Pendidikan Pancasila berhasil disimpan${
          autoGenModal.attachToQuiz && targetQuiz ? ' & diaktifkan di kuis' : ''
        }.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan soal otomatis.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quizModal.questionIds.length === 0) {
      onNotify('error', 'Pilih minimal 1 soal untuk dimasukkan ke kuis.');
      return;
    }
    setBusy(true);
    try {
      await upsertQuizByTeacher({
        id: quizModal.editingId,
        title: quizModal.title,
        description: quizModal.description,
        questionIds: quizModal.questionIds,
        pointsPerQuestion: quizModal.pointsPerQuestion,
        difficulty: quizModal.difficulty,
        isActive: quizModal.isActive,
      });
      setQuizModal((p) => ({ ...p, open: false }));
      onNotify('success', 'Konfigurasi kuis berhasil disimpan.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyimpan kuis.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleQuizActive = async (qz: Quiz) => {
    setBusy(true);
    try {
      await toggleQuizActiveByTeacher(qz, !qz.isActive);
      onNotify(
        'success',
        !qz.isActive
          ? `Kuis "${qz.title}" diaktifkan untuk siswa.`
          : `Kuis "${qz.title}" dinonaktifkan.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mengubah status kuis.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSeedInitialData = async () => {
    setBusy(true);
    try {
      await seedInitialCurriculumIfEmpty(teacherUid);
      onNotify('success', 'Data awal kurikulum Pendidikan Pancasila Kelas V berhasil disinkronkan ke database MySQL.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menyinkronkan data awal.'
      );
    } finally {
      setBusy(false);
    }
  };

  const filteredStudents = students.filter((s) =>
    s.name.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const filteredResults = results.filter(
    (r) =>
      r.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.quizTitle.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const maxBucketCount = Math.max(
    1,
    ...analytics.scoreDistribution.map((b) => b.count)
  );

  return (
    <div className="min-h-screen bg-[#F6F9FD] flex flex-col lg:flex-row">
      {/* Desktop Sidebar — Berbeda antara Admin & Guru */}
      <aside
        className={`hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 text-white z-30 ${
          isAdmin ? 'bg-[#063B8F]' : 'bg-[#0F4C5C]'
        }`}
      >
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
          <PancasilaCrestIcon className="w-10 h-10 shrink-0" />
          <div>
            <div className="font-display font-bold text-lg leading-tight">
              EDU PANCASILA
            </div>
            <p className="text-[11px] text-[#EAF4FF]/90 font-semibold">
              {isAdmin ? 'ADMIN UTAMA' : 'AKUN GURU'}
            </p>
          </div>
        </div>

        <nav
          aria-label={isAdmin ? 'Menu Admin' : 'Menu Guru'}
          className="flex-1 p-3.5 space-y-1 overflow-y-auto"
        >
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                onClick={() => navigateTab(item.id)}
                className={`relative w-full flex items-center gap-3 px-4 py-2.5 rounded-[14px] text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'text-[#EAF4FF]/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="teacher-sidebar-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={`absolute inset-0 rounded-[14px] shadow-sm ${
                      isAdmin ? 'bg-[#0757C9]' : 'bg-[#18A673]'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-4 h-4 shrink-0 relative z-10" />
                <span className="truncate relative z-10 flex-1 text-left">
                  {item.label}
                </span>
                {isAdmin && item.id === 'settings' && pendingRequestsCount > 0 && (
                  <span className="relative z-10 px-1.5 py-0.5 rounded-full bg-[#F5B700] text-[#063B8F] text-[10px] font-bold tabular-nums">
                    {pendingRequestsCount}
                  </span>
                )}
              </motion.button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="rounded-[16px] bg-white/10 p-3.5 space-y-2.5">
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">
                {teacherName}
              </div>
              <div className="text-[11px] text-[#EAF4FF]/80 truncate">
                {teacherEmail}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="w-full py-2.5 px-3 rounded-[12px] bg-white/15 hover:bg-[#E52424] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/45"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={prefersReducedMotion ? false : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? undefined : { x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={`relative w-72 max-w-[85vw] text-white flex flex-col h-full z-10 ${
                isAdmin ? 'bg-[#063B8F]' : 'bg-[#0F4C5C]'
              }`}
            >
              <div className="p-5 border-b border-white/10 flex items-center justify-between">
                <span className="font-display font-bold text-base">
                  {isAdmin ? 'Panel Admin Utama' : 'Ruang Kerja Guru'}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="p-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
                {sidebarItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTab(item.id)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-[14px] text-sm font-semibold ${
                        activeTab === item.id
                          ? isAdmin
                            ? 'bg-[#0757C9] text-white'
                            : 'bg-[#18A673] text-white'
                          : 'text-[#EAF4FF]/90'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full py-3 rounded-[14px] bg-[#E52424] text-white text-sm font-bold flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Workspace */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-[#0757C9] text-white shadow-sm">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu guru"
                className="lg:hidden p-2 rounded-[12px] bg-white/15"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="font-display font-bold text-base sm:text-lg truncate">
                Dashboard Guru · EDU PANCASILA Kelas V
              </div>
            </div>

            <button
              type="button"
              onClick={handleSeedInitialData}
              disabled={busy}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-[12px] bg-white/15 hover:bg-white/25 text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <Database className="w-4 h-4" />
              Sinkronkan Data Awal
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          <AnimatePresence mode="wait">
          {/* 1. DASHBOARD GURU */}
          {activeTab === 'dashboard' && (
            <motion.div
              key="teacher-dashboard"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              {isAdmin ? (
                <AdminAnalyticsDashboard
                  adminName={teacherName}
                  students={students}
                  materials={materials}
                  quizzes={quizzes}
                  results={results}
                  reflections={reflections}
                  leaderboard={leaderboard}
                  onNavigate={navigateTab}
                />
              ) : (
                <>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#14213D]">
                    Ringkasan Pembelajaran Kelas V
                  </h1>
                  <p className="text-sm text-[#6C7890] mt-1">
                    Pantau perkembangan siswa, materi, kuis, dan rata-rata nilai
                    secara langsung lintas perangkat.
                  </p>
                </div>
              </div>

              {students.length === 0 && (
                <div className="rounded-[18px] border border-[#BBD9FF] bg-[#EAF4FF] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Users className="w-5 h-5 text-[#0757C9] shrink-0 mt-0.5" />
                    <div className="text-xs sm:text-sm text-[#14213D] space-y-0.5">
                      <div className="font-bold text-[#063B8F]">
                        Menunggu Siswa Masuk Secara Realtime
                      </div>
                      <p className="text-[#14213D]/80 leading-relaxed">
                        Setiap siswa yang masuk dari HP, tablet, atau laptop akan otomatis
                        mendapatkan Kode Siswa Unik (<span className="font-mono font-bold">EP-XXXXXX</span>) dan langsung tampil di dashboard guru secara realtime.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {[
                  {
                    label: 'Total Siswa',
                    val: analytics.totalStudents,
                    icon: Users,
                    color: 'text-[#0757C9] bg-[#EAF4FF]',
                  },
                  {
                    label: 'Total Materi',
                    val: analytics.totalMaterials,
                    icon: FileText,
                    color: 'text-[#18A673] bg-[#EAF9F3]',
                  },
                  {
                    label: 'Total Kuis',
                    val: analytics.totalQuizzes,
                    icon: Gamepad2,
                    color: 'text-[#B88300] bg-[#FFF5D6]',
                  },
                  {
                    label: 'Total Pengerjaan',
                    val: analytics.totalAttempts,
                    icon: ClipboardCheck,
                    color: 'text-[#6B3FD9] bg-[#F3EEFF]',
                  },
                  {
                    label: 'Rata-rata Nilai',
                    val: analytics.averageScore,
                    icon: BarChart3,
                    color: 'text-[#E52424] bg-[#FEECEC]',
                  },
                ].map((stat, sIdx) => {
                  const Icon = stat.icon;
                  return (
                    <motion.div
                      key={stat.label}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, delay: sIdx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                      whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                      className="edu-card p-5 space-y-3 transition-shadow hover:shadow-md"
                    >
                      <div
                        className={`w-10 h-10 rounded-[12px] flex items-center justify-center ${stat.color}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-[#6C7890]">
                          {stat.label}
                        </div>
                        <div className="font-mono font-bold text-2xl sm:text-3xl text-[#14213D] tabular-nums mt-0.5">
                          {stat.val}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Simple Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 edu-card p-6 space-y-5">
                  <h2 className="font-display font-bold text-lg text-[#14213D]">
                    Distribusi Hasil Skor Kuis
                  </h2>
                  <div className="space-y-4">
                    {analytics.scoreDistribution.map((bucket, bIdx) => {
                      const pct = Math.round(
                        (bucket.count / maxBucketCount) * 100
                      );
                      return (
                        <div key={bucket.label} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-[#14213D]">
                              {bucket.label}
                            </span>
                            <span className="text-[#6C7890] tabular-nums">
                              {bucket.count} pengerjaan
                            </span>
                          </div>
                          <div className="h-3 rounded-full bg-[#F6F9FD] overflow-hidden">
                            <motion.div
                              initial={prefersReducedMotion ? false : { scaleX: 0 }}
                              animate={{ scaleX: 1 }}
                              transition={{
                                duration: 0.45,
                                delay: bIdx * 0.05,
                                ease: [0.16, 1, 0.3, 1],
                              }}
                              className="h-full rounded-full origin-left"
                              style={{
                                width: `${bucket.count > 0 ? Math.max(8, pct) : 0}%`,
                                backgroundColor: bucket.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-6 edu-card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-lg text-[#14213D]">
                      Pengerjaan Kuis Terbaru
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigateTab('results')}
                      className="text-xs font-bold text-[#0757C9] hover:underline cursor-pointer"
                    >
                      Lihat Semua →
                    </button>
                  </div>

                  {results.length === 0 ? (
                    <p className="text-sm text-[#6C7890] py-8 text-center">
                      Belum ada hasil kuis yang masuk.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {results.slice(0, 5).map((r, rIdx) => (
                        <motion.div
                          key={r.id}
                          initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.18, delay: rIdx * 0.04 }}
                          className="rounded-[14px] bg-[#F6F9FD] px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-[#14213D] truncate">
                              {r.studentName}
                            </div>
                            <div className="text-xs text-[#6C7890] truncate">
                              {r.quizTitle} · {formatIndonesianDate(r.createdAt)}
                            </div>
                          </div>
                          <div className="font-mono font-bold text-base text-[#0757C9] tabular-nums shrink-0">
                            {r.score} / {r.totalQuestions * 18}
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
                </>
              )}
            </motion.div>
          )}

          {/* 2. MANAJEMEN SISWA */}
          {activeTab === 'students' && (
            <motion.div
              key="teacher-students"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display font-bold text-2xl text-[#14213D]">
                    Manajemen Siswa
                  </h1>
                  <p className="text-sm text-[#6C7890]">
                    Tambah, ubah, hapus, dan pantau hasil belajar siswa Kelas V.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setStudentModal({ open: true, name: '', className: 'V' })
                  }
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-[14px] bg-[#0757C9] text-white font-bold text-sm hover:bg-[#063B8F] cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Siswa
                </button>
              </div>

              <div className="edu-card p-4">
                <div className="relative max-w-sm">
                  <Search className="w-4 h-4 text-[#6C7890] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Cari nama siswa..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  />
                </div>
              </div>

              {filteredStudents.length === 0 ? (
                <div className="edu-card p-10 text-center text-sm text-[#6C7890]">
                  Belum ada siswa terdaftar.
                </div>
              ) : (
                <div className="edu-card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#F6F9FD] text-xs font-bold text-[#6C7890] border-b border-[#E2ECF8]">
                          <th className="py-3.5 px-5">Nama</th>
                          <th className="py-3.5 px-5">Kode Siswa</th>
                          <th className="py-3.5 px-5">Kelas</th>
                          <th className="py-3.5 px-5">Tanggal Bergabung</th>
                          <th className="py-3.5 px-5 text-right">
                            Skor Terbaik
                          </th>
                          <th className="py-3.5 px-5 text-right">
                            Jumlah Kuis
                          </th>
                          <th className="py-3.5 px-5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF3FA]">
                        {filteredStudents.map((st) => (
                          <tr key={st.id} className="hover:bg-[#F6F9FD]">
                            <td className="py-3.5 px-5 font-semibold text-[#14213D]">
                              {st.name}
                            </td>
                            <td className="py-3.5 px-5 whitespace-nowrap">
                              {st.studentCode ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="font-mono font-bold text-xs text-[#063B8F] tabular-nums">
                                    {st.studentCode}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard
                                        ?.writeText(st.studentCode)
                                        .catch(() => undefined);
                                      setCopiedCodeId(st.id);
                                      window.setTimeout(
                                        () => setCopiedCodeId(null),
                                        1800
                                      );
                                    }}
                                    title={`Salin kode ${st.studentCode}`}
                                    aria-label={`Salin kode ${st.name}`}
                                    className="p-1 rounded-[6px] hover:bg-[#EAF4FF] text-[#6C7890] hover:text-[#0757C9] cursor-pointer"
                                  >
                                    {copiedCodeId === st.id ? (
                                      <Check className="w-3.5 h-3.5 text-[#18A673]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-[#6C7890]">-</span>
                              )}
                            </td>
                            <td className="py-3.5 px-5 text-[#6C7890]">
                              Kelas {st.className}
                            </td>
                            <td className="py-3.5 px-5 text-[#6C7890] whitespace-nowrap">
                              {formatIndonesianDate(st.createdAt)}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono font-bold text-[#0757C9] tabular-nums">
                              {st.bestScore}
                            </td>
                            <td className="py-3.5 px-5 text-right tabular-nums text-[#6C7890]">
                              {st.quizCount}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => setInspectStudent(st)}
                                className="px-3 py-1.5 rounded-[10px] bg-[#EAF4FF] text-[#0757C9] text-xs font-bold cursor-pointer"
                              >
                                Hasil
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setStudentModal({
                                    open: true,
                                    editingId: st.id,
                                    name: st.name,
                                    className: st.className,
                                  })
                                }
                                aria-label={`Edit ${st.name}`}
                                className="p-2 rounded-[10px] bg-[#F6F9FD] text-[#14213D] hover:bg-[#EAF4FF] cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setDeleteStudentTarget(st)}
                                aria-label={`Hapus ${st.name}`}
                                className="p-2 rounded-[10px] bg-[#FEECEC] text-[#E52424] hover:bg-[#FADADA] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* 3. MANAJEMEN MATERI */}
          {activeTab === 'materials' && (
            <motion.div
              key="teacher-materials"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display font-bold text-2xl text-[#14213D]">
                    Manajemen Materi
                  </h1>
                  <p className="text-sm text-[#6C7890]">
                    Kelola materi terstruktur Pendidikan Pancasila Kelas V sesuai buku Kemendikbudristek.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSyncOfficialCurriculum}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-[14px] border border-[#D4E2F4] bg-white hover:bg-[#EAF4FF] text-[#063B8F] font-bold text-sm cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Perbarui Materi & Buku Resmi
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMaterialModal({
                        open: true,
                        title: '',
                        description: '',
                        chapter: `Bab ${materials.length + 1}`,
                        content: '',
                        imageUrl: '',
                        bookPage: 19,
                        status: 'published',
                        order: materials.length + 1,
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-[14px] bg-[#0757C9] text-white font-bold text-sm hover:bg-[#063B8F] cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Materi
                  </button>
                </div>
              </div>

              {materials.length === 0 ? (
                <div className="edu-card p-10 text-center text-sm text-[#6C7890]">
                  Belum ada materi. Klik "Perbarui Materi & Buku Resmi" atau "Tambah Materi".
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {materials.map((mat) => {
                    const pageRef = resolveMaterialBookPage(mat);
                    return (
                      <div
                        key={mat.id}
                        className="edu-card p-6 flex flex-col justify-between space-y-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs font-bold">
                            <span className="text-[#0757C9] truncate">
                              {mat.chapter}
                              <span aria-hidden="true"> · </span>
                              <span className="text-[#6C7890] tabular-nums">
                                Hal. {pageRef} PDF
                              </span>
                            </span>
                            <span
                              className={
                                mat.status === 'published'
                                  ? 'text-[#18A673] shrink-0 whitespace-nowrap'
                                  : 'text-[#6C7890] shrink-0 whitespace-nowrap'
                              }
                            >
                              {mat.status === 'published'
                                ? 'Dipublikasikan'
                                : 'Disembunyikan'}
                            </span>
                          </div>
                          <h3 className="font-display font-bold text-lg text-[#14213D]">
                            {mat.title}
                          </h3>
                          <p className="text-sm text-[#6C7890] line-clamp-2">
                            {mat.description}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EEF3FA]">
                          <button
                            type="button"
                            onClick={() => handleToggleMaterialStatus(mat)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#F6F9FD] hover:bg-[#EAF4FF] text-xs font-bold text-[#14213D] cursor-pointer whitespace-nowrap"
                          >
                            {mat.status === 'published' ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                Sembunyikan
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                Publikasikan
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setMaterialModal({
                                open: true,
                                editingId: mat.id,
                                title: mat.title,
                                description: mat.description,
                                chapter: mat.chapter,
                                content: mat.content,
                                imageUrl: mat.imageUrl || '',
                                bookPage: pageRef,
                                status: mat.status,
                                order: mat.order,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#EAF4FF] text-xs font-bold text-[#0757C9] cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              openConfirmDelete({
                                title: 'Hapus Materi Pembelajaran?',
                                description: 'Materi ini akan dihapus dari daftar bacaan siswa dan Admin/Guru.',
                                itemLabel: mat.title,
                                confirmText: 'Ya, Hapus Materi',
                                onConfirm: async () => {
                                  try {
                                    await deleteMaterialByTeacher(mat.id);
                                    onNotify('success', `Materi "${mat.title}" berhasil dihapus.`);
                                  } catch (err) {
                                    onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus materi.');
                                  }
                                },
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#FEECEC] text-xs font-bold text-[#E52424] cursor-pointer ml-auto whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* 4. MANAJEMEN BUKU */}
          {activeTab === 'books' && (
            <motion.div
              key="teacher-books"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display font-bold text-2xl text-[#14213D]">
                    Manajemen Buku PDF
                  </h1>
                  <p className="text-sm text-[#6C7890]">
                    Unggah buku PDF Pendidikan Pancasila Kelas V, pratinjau langsung isi buku, atau atur buku yang aktif dibaca siswa.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewBook(
                        books.find((b) => b.fileUrl === OFFICIAL_TEXTBOOK_URL) ||
                          books[0] || {
                            id: 'official-preview',
                            title: OFFICIAL_TEXTBOOK_TITLE,
                            description: 'Buku Siswa Resmi Kurikulum Merdeka Kelas V SD (192 Halaman)',
                            fileName: OFFICIAL_TEXTBOOK_FILENAME,
                            fileUrl: OFFICIAL_TEXTBOOK_URL,
                            totalPages: OFFICIAL_TEXTBOOK_TOTAL_PAGES,
                            isActive: true,
                            createdAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString(),
                          }
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-[14px] border border-[#D4E2F4] bg-white hover:bg-[#EAF4FF] text-[#063B8F] font-bold text-sm cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    Lihat Buku Pancasila (192 Hal.)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setBookModal({
                        open: true,
                        title: '',
                        description: '',
                        file: null,
                        existingFileName: '',
                        existingFileUrl: '',
                        totalPages: OFFICIAL_TEXTBOOK_TOTAL_PAGES,
                        isActive: true,
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-[14px] bg-[#0757C9] text-white font-bold text-sm hover:bg-[#063B8F] cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4" />
                    Upload Buku PDF
                  </button>
                </div>
              </div>

              <div className="edu-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#F6F9FD] text-xs font-bold text-[#6C7890] border-b border-[#E2ECF8]">
                        <th className="py-3.5 px-5">Judul Buku</th>
                        <th className="py-3.5 px-5">File</th>
                        <th className="py-3.5 px-5 text-right">Halaman</th>
                        <th className="py-3.5 px-5">Status</th>
                        <th className="py-3.5 px-5">Tanggal Upload</th>
                        <th className="py-3.5 px-5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF3FA]">
                      {books.map((book) => (
                        <tr key={book.id} className="hover:bg-[#F6F9FD]">
                          <td className="py-3.5 px-5 font-semibold text-[#14213D]">
                            {book.title}
                          </td>
                          <td className="py-3.5 px-5 text-[#6C7890]">
                            {book.fileName}
                          </td>
                          <td className="py-3.5 px-5 text-right tabular-nums">
                            {book.totalPages}
                          </td>
                          <td className="py-3.5 px-5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                                book.isActive
                                  ? 'bg-[#EAF9F3] text-[#116E4C] border-[#18A673]/30'
                                  : 'bg-[#FEECEC] text-[#A81818] border-[#E52424]/30'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  book.isActive ? 'bg-[#18A673]' : 'bg-[#E52424]'
                                }`}
                                aria-hidden="true"
                              />
                              {book.isActive ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-[#6C7890] whitespace-nowrap">
                            {formatIndonesianDate(book.createdAt)}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() => setPreviewBook(book)}
                              className="px-3 py-1.5 rounded-[10px] bg-[#F6F9FD] border border-[#D4E2F4] text-[#14213D] hover:bg-[#EAF4FF] text-xs font-bold cursor-pointer"
                            >
                              Lihat PDF
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              title={
                                book.isActive
                                  ? 'Klik untuk menonaktifkan buku dari siswa'
                                  : 'Klik untuk mengaktifkan buku bagi siswa'
                              }
                              onClick={async () => {
                                const nextActive = !book.isActive;
                                setBusy(true);
                                try {
                                  await toggleBookActiveByTeacher(book, nextActive);
                                  onNotify(
                                    'success',
                                    nextActive
                                      ? `Buku "${book.title}" berhasil diaktifkan untuk siswa.`
                                      : `Buku "${book.title}" dinonaktifkan dari akun siswa.`
                                  );
                                } catch (err) {
                                  onNotify(
                                    'error',
                                    err instanceof Error
                                      ? err.message
                                      : 'Gagal memperbarui status buku.'
                                  );
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60 ${
                                book.isActive
                                  ? 'bg-[#18A673] hover:bg-[#13875d]'
                                  : 'bg-[#E52424] hover:bg-[#C81E1E]'
                              }`}
                            >
                              <span
                                className="w-2 h-2 rounded-full bg-white"
                                aria-hidden="true"
                              />
                              {book.isActive ? 'Aktif' : 'Nonaktif'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setBookModal({
                                  open: true,
                                  editingId: book.id,
                                  title: book.title,
                                  description: book.description || '',
                                  file: null,
                                  existingFileName: book.fileName,
                                  existingFileUrl: book.fileUrl,
                                  totalPages: book.totalPages,
                                  isActive: book.isActive,
                                })
                              }
                              className="px-3 py-1.5 rounded-[10px] bg-[#EAF4FF] text-[#0757C9] text-xs font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openConfirmDelete({
                                  title: 'Hapus Buku PDF?',
                                  description: 'Buku ini akan dihapus dari perpustakaan digital siswa.',
                                  itemLabel: book.title,
                                  confirmText: 'Ya, Hapus Buku',
                                  onConfirm: async () => {
                                    try {
                                      await deleteBookByTeacher(book.id);
                                      onNotify('success', `Buku "${book.title}" berhasil dihapus.`);
                                    } catch (err) {
                                      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus buku.');
                                    }
                                  },
                                })
                              }
                              className="px-3 py-1.5 rounded-[10px] bg-[#FEECEC] text-[#E52424] text-xs font-bold cursor-pointer"
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* 5. MANAJEMEN SOAL */}
          {activeTab === 'questions' && (
            <motion.div
              key="teacher-questions"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display font-bold text-2xl text-[#14213D]">
                    Manajemen Soal & Quiziz
                  </h1>
                  <p className="text-sm text-[#6C7890]">
                    Atur tingkat kesulitan, aktif/nonaktifkan soal Quiziz secara langsung, atau buat soal otomatis sesuai materi Buku Pendidikan Pancasila.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const defaultQuizId =
                        quizzes[0]?.id || 'kuis-pendidikan-pancasila-kelas-5';
                      const out = generateTextbookQuestions({
                        chapter: 'semua',
                        difficulty: 'campuran',
                        count: 5,
                        quizId: defaultQuizId,
                        existingQuestions: questions,
                        pointsPerQuestion: 18,
                        startOrder: questions.length + 1,
                      });
                      setAutoGenModal({
                        open: true,
                        chapter: 'semua',
                        difficulty: 'campuran',
                        count: 5,
                        quizId: defaultQuizId,
                        pointsPerQuestion: 18,
                        attachToQuiz: true,
                        drafts: out.drafts.map((d) => ({ ...d, selected: true })),
                        metaInfo: {
                          availableFreshCount: out.availableFreshCount,
                          usedFallbackDuplicates: out.usedFallbackDuplicates,
                        },
                      });
                    }}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-[14px] bg-[#F5B700] hover:bg-[#ffd247] text-[#14213D] font-bold text-sm cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4" />
                    Buat Soal Otomatis (Buku)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setQuestionModal({
                        open: true,
                        quizId:
                          quizzes[0]?.id || 'kuis-pendidikan-pancasila-kelas-5',
                        question: '',
                        optionA: '',
                        optionB: '',
                        optionC: '',
                        optionD: '',
                        correctOption: 'A',
                        points: 18,
                        order: questions.length + 1,
                        isPublished: true,
                        difficulty: 'sedang',
                        chapter: 'Bab 1 • Pancasila dalam Kehidupanku',
                        explanation: '',
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-[14px] bg-[#0757C9] text-white font-bold text-sm hover:bg-[#063B8F] cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Soal Manual
                  </button>
                </div>
              </div>

              {/* Filter & Summary Bar */}
              {(() => {
                const activeCount = questions.filter((q) => q.isPublished).length;
                const inactiveCount = questions.length - activeCount;
                const easyCount = questions.filter(
                  (q) => (q.difficulty || 'sedang') === 'mudah'
                ).length;
                const medCount = questions.filter(
                  (q) => (q.difficulty || 'sedang') === 'sedang'
                ).length;
                const hardCount = questions.filter(
                  (q) => (q.difficulty || 'sedang') === 'sulit'
                ).length;

                const filteredQuestions = questions.filter((q) => {
                  const qDiff = q.difficulty || 'sedang';
                  if (questionDiffFilter !== 'semua' && qDiff !== questionDiffFilter) {
                    return false;
                  }
                  if (questionStatusFilter === 'aktif' && !q.isPublished) {
                    return false;
                  }
                  if (questionStatusFilter === 'nonaktif' && q.isPublished) {
                    return false;
                  }
                  if (
                    questionChapterFilter !== 'semua' &&
                    !(q.chapter || '').toLowerCase().includes(questionChapterFilter.toLowerCase())
                  ) {
                    return false;
                  }
                  if (
                    searchTerm.trim() &&
                    !q.question.toLowerCase().includes(searchTerm.trim().toLowerCase())
                  ) {
                    return false;
                  }
                  return true;
                });

                return (
                  <>
                    <div className="edu-card p-4 sm:p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#6C7890] tabular-nums">
                        <div>
                          Total Bank Soal:{' '}
                          <strong className="text-[#14213D]">{questions.length}</strong>
                          <span aria-hidden="true"> · </span>
                          <span className="text-[#18A673] font-bold">
                            Aktif di Quiziz: {activeCount}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span className="text-[#B45309] font-bold">
                            Nonaktif: {inactiveCount}
                          </span>
                        </div>
                        <div>
                          Mudah: <strong className="text-[#117A54]">{easyCount}</strong>
                          <span aria-hidden="true"> · </span>
                          Sedang: <strong className="text-[#063B8F]">{medCount}</strong>
                          <span aria-hidden="true"> · </span>
                          Sulit: <strong className="text-[#B71818]">{hardCount}</strong>
                        </div>
                      </div>

                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1 p-1 bg-[#F6F9FD] border border-[#DCE7F6] rounded-[12px]">
                            {(
                              [
                                { id: 'semua', label: 'Semua' },
                                { id: 'mudah', label: 'Mudah' },
                                { id: 'sedang', label: 'Sedang' },
                                { id: 'sulit', label: 'Sulit' },
                              ] as const
                            ).map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setQuestionDiffFilter(tab.id)}
                                className={`px-3 py-1.5 rounded-[9px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                  questionDiffFilter === tab.id
                                    ? 'bg-[#0757C9] text-white shadow-xs'
                                    : 'text-[#6C7890] hover:text-[#14213D]'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-1 p-1 bg-[#F6F9FD] border border-[#DCE7F6] rounded-[12px]">
                            {(
                              [
                                { id: 'semua', label: 'Semua Status' },
                                { id: 'aktif', label: 'Aktif' },
                                { id: 'nonaktif', label: 'Nonaktif' },
                              ] as const
                            ).map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setQuestionStatusFilter(tab.id)}
                                className={`px-3 py-1.5 rounded-[9px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                  questionStatusFilter === tab.id
                                    ? 'bg-[#18A673] text-white shadow-xs'
                                    : 'text-[#6C7890] hover:text-[#14213D]'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>

                          <select
                            aria-label="Filter Bab Soal"
                            value={questionChapterFilter}
                            onChange={(e) =>
                              setQuestionChapterFilter(
                                e.target.value as TextbookChapterFilter
                              )
                            }
                            className="px-3 py-2 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-xs font-bold text-[#14213D]"
                          >
                            <option value="semua">Semua Bab</option>
                            <option value="Bab 1">Bab 1: Pancasila</option>
                            <option value="Bab 2">Bab 2: Norma</option>
                            <option value="Bab 3">Bab 3: Keragaman</option>
                            <option value="Bab 4">Bab 4: NKRI & Lingkungan</option>
                          </select>
                        </div>

                        <div className="relative w-full lg:w-64">
                          <Search className="w-4 h-4 text-[#6C7890] absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Cari teks soal..."
                            className="w-full pl-9 pr-3 py-2 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-xs sm:text-sm"
                          />
                        </div>
                      </div>
                    </div>

                    {filteredQuestions.length === 0 ? (
                      <div className="edu-card p-10 text-center text-sm text-[#6C7890]">
                        Tidak ada soal yang sesuai dengan filter. Klik{' '}
                        <strong>Buat Soal Otomatis (Buku)</strong> untuk menambah soal baru sesuai Buku Pendidikan Pancasila.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {filteredQuestions.map((q, idx) => {
                          const qDiff = q.difficulty || 'sedang';
                          const diffMeta = DIFFICULTY_META[qDiff];
                          return (
                            <div
                              key={q.id}
                              className={`edu-card p-5 sm:p-6 space-y-3 ${
                                !q.isPublished ? 'opacity-80 bg-[#F8FAFD]' : ''
                              }`}
                            >
                              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                                <div className="space-y-1.5 flex-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                                    <span className="text-[#0757C9]">
                                      Soal #{idx + 1}
                                    </span>
                                    <span aria-hidden="true" className="text-[#6C7890]">·</span>
                                    <span style={{ color: diffMeta.colorHex }}>
                                      Kesulitan: {diffMeta.label}
                                    </span>
                                    <span aria-hidden="true" className="text-[#6C7890]">·</span>
                                    <span className="text-[#14213D]">
                                      {q.points} Poin
                                    </span>
                                    <span aria-hidden="true" className="text-[#6C7890]">·</span>
                                    <span className="text-[#18A673]">
                                      Kunci: {q.correctOption}
                                    </span>
                                    {q.chapter && (
                                      <>
                                        <span aria-hidden="true" className="text-[#6C7890]">·</span>
                                        <span className="text-[#6C7890] font-semibold">
                                          {q.chapter}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  <h3 className="font-bold text-base text-[#14213D]">
                                    {q.question}
                                  </h3>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  <select
                                    aria-label={`Ubah kesulitan soal ${idx + 1}`}
                                    disabled={busy}
                                    value={qDiff}
                                    onChange={(e) =>
                                      handleChangeQuestionDifficulty(
                                        q,
                                        e.target.value as QuestionDifficulty
                                      )
                                    }
                                    className="px-2.5 py-2 rounded-[10px] border border-[#D4E2F4] bg-[#F6F9FD] text-xs font-bold text-[#14213D] cursor-pointer"
                                  >
                                    <option value="mudah">Mudah</option>
                                    <option value="sedang">Sedang</option>
                                    <option value="sulit">Sulit</option>
                                  </select>

                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleToggleQuestionPublished(q)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                      q.isPublished
                                        ? 'bg-[#EAF9F3] text-[#117A54] hover:bg-[#d7f3e8]'
                                        : 'bg-[#FFF5D6] text-[#92400E] hover:bg-[#fde9aa]'
                                    }`}
                                  >
                                    {q.isPublished ? (
                                      <>
                                        <Eye className="w-3.5 h-3.5" />
                                        Aktif di Quiziz
                                      </>
                                    ) : (
                                      <>
                                        <EyeOff className="w-3.5 h-3.5" />
                                        Nonaktif
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setQuestionModal({
                                        open: true,
                                        editingId: q.id,
                                        quizId: q.quizId,
                                        question: q.question,
                                        optionA: q.optionA,
                                        optionB: q.optionB,
                                        optionC: q.optionC,
                                        optionD: q.optionD,
                                        correctOption: q.correctOption,
                                        points: q.points,
                                        order: q.order,
                                        isPublished: q.isPublished,
                                        difficulty: q.difficulty || 'sedang',
                                        chapter:
                                          q.chapter ||
                                          'Bab 1 • Pancasila dalam Kehidupanku',
                                        explanation: q.explanation || '',
                                      })
                                    }
                                    className="p-2 rounded-[10px] bg-[#EAF4FF] text-[#0757C9] cursor-pointer"
                                    aria-label={`Edit soal ${idx + 1}`}
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openConfirmDelete({
                                        title: `Hapus Soal Nomor ${idx + 1}?`,
                                        description: 'Soal ini akan dihapus permanen dari Bank Soal dan kuis terkait.',
                                        itemLabel:
                                          q.question.length > 90
                                            ? `${q.question.slice(0, 90)}...`
                                            : q.question,
                                        confirmText: 'Ya, Hapus Soal',
                                        onConfirm: async () => {
                                          try {
                                            await deleteQuestionByTeacher(q.id);
                                            onNotify('success', `Soal nomor ${idx + 1} berhasil dihapus.`);
                                          } catch (err) {
                                            onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus soal.');
                                          }
                                        },
                                      })
                                    }
                                    className="p-2 rounded-[10px] bg-[#FEECEC] text-[#E52424] cursor-pointer"
                                    aria-label={`Hapus soal ${idx + 1}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => {
                                  const text =
                                    key === 'A'
                                      ? q.optionA
                                      : key === 'B'
                                        ? q.optionB
                                        : key === 'C'
                                          ? q.optionC
                                          : q.optionD;
                                  const isCorrect = q.correctOption === key;
                                  return (
                                    <div
                                      key={key}
                                      className={`rounded-[12px] px-3 py-2 border ${
                                        isCorrect
                                          ? 'bg-[#EAF9F3] border-[#18A673]/30 font-bold text-[#116E4C]'
                                          : 'bg-[#F6F9FD] border-[#E2ECF8] text-[#14213D]'
                                      }`}
                                    >
                                      {key}. {text}
                                    </div>
                                  );
                                })}
                              </div>

                              {q.explanation && (
                                <div className="text-xs text-[#6C7890] bg-[#F6F9FD] rounded-[10px] px-3 py-2">
                                  <strong className="text-[#063B8F]">
                                    Pembahasan:{' '}
                                  </strong>
                                  {q.explanation}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </motion.div>
          )}

          {/* 6. MANAJEMEN KUIS */}
          {activeTab === 'quizzes' && (
            <motion.div
              key="teacher-quizzes"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display font-bold text-2xl text-[#14213D]">
                    Manajemen Kuis
                  </h1>
                  <p className="text-sm text-[#6C7890]">
                    Susun paket kuis dari bank soal, atur filter tingkat kesulitan soal, dan aktif/nonaktifkan kuis untuk siswa Kelas V.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setQuizModal({
                      open: true,
                      title: '',
                      description: '',
                      questionIds: questions
                        .filter((q) => q.isPublished)
                        .slice(0, 5)
                        .map((q) => q.id),
                      pointsPerQuestion: 18,
                      difficulty: 'semua',
                      isActive: true,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-[14px] bg-[#0757C9] text-white font-bold text-sm hover:bg-[#063B8F] cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Buat Kuis Baru
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {quizzes.map((qz) => {
                  const activeMatching = resolveActiveQuestionsForQuiz(
                    qz,
                    questions
                  );
                  return (
                    <div
                      key={qz.id}
                      className="edu-card p-6 flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                          <span className="text-[#0757C9] tabular-nums">
                            {activeMatching.length} Soal Aktif (dari{' '}
                            {qz.questionIds.length}) · {qz.pointsPerQuestion}{' '}
                            Poin/Soal
                          </span>
                          <span
                            className={
                              qz.isActive ? 'text-[#18A673]' : 'text-[#6C7890]'
                            }
                          >
                            {qz.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[#6C7890]">
                          Filter Kesulitan:{' '}
                          <strong className="text-[#14213D]">
                            {QUIZ_DIFFICULTY_LABELS[qz.difficulty || 'semua']}
                          </strong>
                        </div>
                        <h3 className="font-display font-bold text-xl text-[#14213D]">
                          {qz.title}
                        </h3>
                        <p className="text-sm text-[#6C7890]">
                          {qz.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#EEF3FA]">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleQuizActive(qz)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] text-xs font-bold cursor-pointer whitespace-nowrap ${
                            qz.isActive
                              ? 'bg-[#FFF5D6] text-[#92400E]'
                              : 'bg-[#EAF9F3] text-[#117A54]'
                          }`}
                        >
                          {qz.isActive ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              Nonaktifkan
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              Aktifkan
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setQuizModal({
                              open: true,
                              editingId: qz.id,
                              title: qz.title,
                              description: qz.description,
                              questionIds: qz.questionIds,
                              pointsPerQuestion: qz.pointsPerQuestion,
                              difficulty: qz.difficulty || 'semua',
                              isActive: qz.isActive,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#EAF4FF] text-[#0757C9] text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit & Pilih Soal
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            openConfirmDelete({
                              title: 'Hapus Kuis?',
                              description: 'Kuis yang dihapus tidak akan muncul lagi di halaman siswa.',
                              itemLabel: qz.title,
                              confirmText: 'Ya, Hapus Kuis',
                              onConfirm: async () => {
                                try {
                                  await deleteQuizByTeacher(qz.id);
                                  onNotify('success', `Kuis "${qz.title}" berhasil dihapus.`);
                                } catch (err) {
                                  onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus kuis.');
                                }
                              },
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#FEECEC] text-[#E52424] text-xs font-bold cursor-pointer ml-auto whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* 7. HASIL SISWA */}
          {activeTab === 'results' && (
            <motion.div
              key="teacher-results"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div>
                <h1 className="font-display font-bold text-2xl text-[#14213D]">
                  Hasil Pengerjaan Kuis Siswa
                </h1>
                <p className="text-sm text-[#6C7890]">
                  Seluruh riwayat skor siswa Kelas V dari yang terbaru.
                </p>
              </div>

              <div className="edu-card p-4">
                <div className="relative max-w-sm">
                  <Search className="w-4 h-4 text-[#6C7890] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Cari nama siswa atau judul kuis..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  />
                </div>
              </div>

              {filteredResults.length === 0 ? (
                <div className="edu-card p-10 text-center text-sm text-[#6C7890]">
                  Belum ada hasil kuis siswa.
                </div>
              ) : (
                <div className="edu-card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#F6F9FD] text-xs font-bold text-[#6C7890] border-b border-[#E2ECF8]">
                          <th className="py-3.5 px-5">Tanggal</th>
                          <th className="py-3.5 px-5">Nama Siswa</th>
                          <th className="py-3.5 px-5">Kuis</th>
                          <th className="py-3.5 px-5 text-right">Benar</th>
                          <th className="py-3.5 px-5 text-right">Salah</th>
                          <th className="py-3.5 px-5 text-right">Skor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF3FA]">
                        {filteredResults.map((r) => (
                          <tr key={r.id} className="hover:bg-[#F6F9FD]">
                            <td className="py-3.5 px-5 text-[#6C7890] whitespace-nowrap">
                              {formatIndonesianDate(r.createdAt)}
                            </td>
                            <td className="py-3.5 px-5 font-semibold text-[#14213D]">
                              {r.studentName}
                            </td>
                            <td className="py-3.5 px-5 text-[#14213D]">
                              {r.quizTitle}
                            </td>
                            <td className="py-3.5 px-5 text-right font-bold text-[#18A673] tabular-nums">
                              {r.correctCount}
                            </td>
                            <td className="py-3.5 px-5 text-right font-bold text-[#E52424] tabular-nums">
                              {r.wrongCount}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono font-bold text-[#0757C9] tabular-nums">
                              {r.score} / {r.totalQuestions * 18}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* 8. PAPAN PERINGKAT */}
          {activeTab === 'leaderboard' && (
            <motion.div
              key="teacher-leaderboard"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              <LeaderboardView
                entries={leaderboard}
                title="Papan Peringkat Kelas V"
              />
            </motion.div>
          )}

          {/* 9. REFLEKSI SISWA */}
          {activeTab === 'reflections' && (
            <motion.div
              key="teacher-reflections"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div>
                <h1 className="font-display font-bold text-2xl text-[#14213D]">
                  Refleksi Pembelajaran Siswa
                </h1>
                <p className="text-sm text-[#6C7890]">
                  Membaca catatan pemahaman dan kesan belajar siswa Kelas V.
                </p>
              </div>

              {reflections.length === 0 ? (
                <div className="edu-card p-10 text-center text-sm text-[#6C7890]">
                  Belum ada refleksi siswa yang dikirim.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {reflections.map((refItem, refIdx) => (
                    <motion.div
                      key={refItem.id}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(refIdx * 0.04, 0.2) }}
                      whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                      className="edu-card p-6 space-y-3 transition-shadow hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold text-base text-[#14213D]">
                            {refItem.studentName}{' '}
                            <span className="text-xs font-medium text-[#6C7890]">
                              · Kelas {refItem.className}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-[#0757C9] mt-0.5">
                            {refItem.topic}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            openConfirmDelete({
                              title: 'Hapus Refleksi Siswa?',
                              description: 'Catatan refleksi ini akan dihapus permanen dari database.',
                              itemLabel: `${refItem.studentName} — ${refItem.topic}`,
                              confirmText: 'Ya, Hapus Refleksi',
                              onConfirm: async () => {
                                try {
                                  await deleteReflectionByTeacher(refItem.id);
                                  onNotify('success', `Refleksi dari ${refItem.studentName} berhasil dihapus.`);
                                } catch (err) {
                                  onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus refleksi.');
                                }
                              },
                            })
                          }
                          aria-label="Hapus refleksi"
                          className="p-2 rounded-[10px] bg-[#FEECEC] text-[#E52424] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-sm text-[#14213D] bg-[#F6F9FD] rounded-[14px] p-4 leading-relaxed">
                        {refItem.content}
                      </p>

                      <div className="text-xs text-[#6C7890]">
                        {formatIndonesianDate(refItem.createdAt)}
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* 10. PENGATURAN ADMIN (isAdmin) ATAU PROFIL GURU (!isAdmin) */}
          {activeTab === 'settings' && !isAdmin && (
            <motion.div
              key="teacher-profile-only"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl space-y-6"
            >
              <div>
                <h1 className="font-display font-bold text-2xl text-[#0F4C5C]">
                  Profil Akun Guru
                </h1>
                <p className="text-sm text-[#6C7890]">
                  Kelola nama tampilan dan kata sandi akun guru Anda sendiri.
                </p>
              </div>

              <div className="edu-card p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="rounded-[14px] bg-[#F6F9FD] p-4">
                    <div className="text-xs text-[#6C7890]">Email Terdaftar</div>
                    <div className="font-mono font-bold text-[#14213D] mt-0.5 truncate">
                      {teacherEmail}
                    </div>
                  </div>
                  <div className="rounded-[14px] bg-[#F6F9FD] p-4">
                    <div className="text-xs text-[#6C7890]">Peran Akun</div>
                    <div className="font-bold text-[#18A673] mt-0.5">
                      Guru Kelas {teacherInviteCode ? `(${teacherInviteCode})` : ''}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveGuruProfile} className="space-y-3 pt-2 border-t border-[#E2ECF8]">
                  <div>
                    <label className="block text-xs font-bold text-[#14213D] mb-1">
                      Nama Guru
                    </label>
                    <input
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F8FBFF] text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#14213D] mb-1">
                        Password Saat Ini
                      </label>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Wajib jika ganti sandi"
                        className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F8FBFF] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#14213D] mb-1">
                        Password Baru (Opsional)
                      </label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min. 6 karakter"
                        className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F8FBFF] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#14213D] mb-1">
                        Ulangi Password Baru
                      </label>
                      <input
                        type="password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Konfirmasi sandi"
                        className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F8FBFF] text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#18A673] hover:bg-[#13875d] text-white font-bold text-sm cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Simpan Profil Guru
                  </button>
                </form>
              </div>
            </motion.div>
          )}

          {activeTab === 'settings' && isAdmin && (
            <motion.div
              key="teacher-settings"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-3xl space-y-6"
            >
              <div>
                <h1 className="font-display font-bold text-2xl text-[#14213D]">
                  Pengaturan Admin Utama &amp; Lembaga
                </h1>
                <p className="text-sm text-[#6C7890]">
                  Atur logo &amp; nama lembaga, email dan password admin, pendaftaran guru baru, serta kode undangan.
                </p>
              </div>

              {/* LOGO & NAMA LEMBAGA */}
              <div className="edu-card p-6 space-y-5 border-2 border-[#18A673]/20">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-[12px] bg-[#18A673] text-white flex items-center justify-center shrink-0">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#14213D]">
                      Upload Logo Lembaga
                    </h2>
                    <p className="text-xs text-[#6C7890]">
                      Logo yang diunggah akan otomatis tampil di halaman utama, login, dashboard siswa, serta panel guru &amp; admin.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveBranding} className="space-y-4">
                  <div className="flex flex-col sm:flex-row items-center gap-5 rounded-[16px] bg-[#F6F9FD] border border-[#DCE8FA] p-4">
                    <div className="w-24 h-24 rounded-2xl bg-white border border-[#DCE8FA] shadow-xs flex items-center justify-center overflow-hidden shrink-0 p-2">
                      {logoPreviewUrl ? (
                        <img
                          src={logoPreviewUrl}
                          alt="Pratinjau Logo Baru"
                          className="w-full h-full object-contain"
                        />
                      ) : branding.logoUrl ? (
                        <img
                          src={branding.logoUrl}
                          alt={branding.institutionName || 'Logo Lembaga'}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <DefaultPancasilaSvg className="w-16 h-16" />
                      )}
                    </div>

                    <div className="flex-1 w-full space-y-2.5 text-center sm:text-left">
                      <div>
                        <label className="block text-xs font-bold text-[#14213D] mb-1">
                          Nama Lembaga / Sekolah
                        </label>
                        <input
                          type="text"
                          value={institutionNameInput}
                          onChange={(e) => setInstitutionNameInput(e.target.value)}
                          placeholder="Contoh: SD Negeri 1 Nusantara"
                          maxLength={100}
                          className="w-full px-3.5 py-2 rounded-[12px] border border-[#D4E2F4] bg-white text-sm font-semibold text-[#14213D]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#14213D] mb-1">
                          Pilih File Logo (PNG, JPG, WebP, SVG · Maks. 5 MB)
                        </label>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleSelectLogoFile}
                          className="w-full text-xs sm:text-sm file:mr-3 file:py-2 file:px-4 file:rounded-[10px] file:border-0 file:bg-[#EAF4FF] file:text-[#0757C9] file:font-bold cursor-pointer"
                        />
                        {logoFile && (
                          <p className="text-xs font-semibold text-[#18A673] mt-1">
                            File dipilih: {logoFile.name} (klik Simpan untuk menerapkan)
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="submit"
                      disabled={savingBranding}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#18A673] hover:bg-[#13875d] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {savingBranding ? 'Menyimpan Logo...' : 'Simpan Logo Lembaga'}
                    </button>

                    {(branding.logoUrl || logoFile) && (
                      <button
                        type="button"
                        disabled={savingBranding}
                        onClick={() => {
                          if (logoFile && !branding.logoUrl) {
                            setLogoFile(null);
                          } else {
                            handleResetLogo();
                          }
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-[#FEECEC] hover:bg-[#fdd8d8] text-[#E52424] font-bold text-sm cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-4 h-4" />
                        Reset ke Logo Default
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* EDIT EMAIL & PASSWORD ADMIN */}
              <div className="edu-card p-6 space-y-4 border-2 border-[#0757C9]/20">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-[12px] bg-[#063B8F] text-white flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#14213D]">
                      Edit Email &amp; Password Admin
                    </h2>
                    <p className="text-xs text-[#6C7890]">
                      Masukkan password admin saat ini untuk menyimpan perubahan nama, email, atau password baru ke database MySQL.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveAdminCredentials} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#14213D] mb-1">
                        Nama Admin
                      </label>
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F8FBFF] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#14213D] mb-1">
                        Email Admin
                      </label>
                      <input
                        type="email"
                        required
                        value={profileEmail}
                        onChange={(e) => setProfileEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F8FBFF] text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#14213D] mb-1">
                        Password Saat Ini *
                      </label>
                      <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Password lama"
                        className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F8FBFF] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#14213D] mb-1">
                        Password Baru (Opsional)
                      </label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min. 6 karakter"
                        className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F8FBFF] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#14213D] mb-1">
                        Ulangi Password Baru
                      </label>
                      <input
                        type="password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Konfirmasi sandi"
                        className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F8FBFF] text-sm"
                      />
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#0757C9] hover:bg-[#063B8F] text-white font-bold text-sm cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Simpan Email &amp; Password Admin
                    </button>
                  </div>
                </form>
              </div>

              {/* Manajemen Akses & Pendaftaran Guru Baru */}
              <div className="edu-card p-6 space-y-6">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-[12px] bg-[#EAF4FF] text-[#0757C9] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#14213D]">
                      Akses &amp; Pendaftaran Guru Baru
                    </h2>
                    <p className="text-xs text-[#6C7890]">
                      Bagikan Kode Undangan Guru agar rekan guru dapat langsung
                      mendaftar, atau setujui permintaan akses yang masuk secara
                      realtime.
                    </p>
                  </div>
                </div>

                <div className="rounded-[14px] bg-[#EAF4FF] border border-[#0757C9]/20 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-[#063B8F] leading-relaxed">
                    <span className="font-bold">Info Pendaftaran Guru:</span>{' '}
                    Semua guru baru dapat langsung mendaftar memakai Email &amp; Kata Sandi
                    yang tersimpan aman di database MySQL{' '}
                    <span className="font-mono font-bold">
                      {DATABASE_CONFIG_SUMMARY.database}
                    </span>{' '}
                    (tanpa perlu konfigurasi Firebase Console).
                  </div>
                </div>

                {/* Permintaan Akses Guru Masuk */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#14213D] flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#D97706]" />
                      Permintaan Persetujuan Guru
                    </h3>
                    {pendingRequestsCount > 0 && (
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#FFF6DF] text-[#9A5B00] text-xs font-bold tabular-nums">
                        {pendingRequestsCount} Menunggu
                      </span>
                    )}
                  </div>

                  {teacherRequests.length === 0 ? (
                    <div className="rounded-[14px] bg-[#F6F9FD] border border-[#E2ECF8] p-4 text-xs text-[#6C7890]">
                      Belum ada permintaan pendaftaran guru baru yang menunggu
                      persetujuan.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {teacherRequests.map((req) => (
                        <div
                          key={req.uid}
                          className="rounded-[14px] bg-[#F6F9FD] border border-[#E2ECF8] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#14213D] truncate">
                                {req.name}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  req.status === 'approved'
                                    ? 'bg-[#EAF9F3] text-[#117A54]'
                                    : req.status === 'rejected'
                                      ? 'bg-[#FEECEC] text-[#A81818]'
                                      : 'bg-[#FFF6DF] text-[#9A5B00]'
                                }`}
                              >
                                {req.status === 'approved'
                                  ? 'Disetujui'
                                  : req.status === 'rejected'
                                    ? 'Ditolak'
                                    : 'Menunggu'}
                              </span>
                            </div>
                            <div className="text-xs text-[#063B8F] truncate mt-0.5">
                              {req.email}
                            </div>
                            <div className="text-[11px] text-[#6C7890] mt-0.5">
                              {formatIndonesianDate(req.updatedAt)}
                            </div>
                          </div>

                          {req.status !== 'approved' && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleApproveRequest(req)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#18A673] hover:bg-[#13875d] text-white text-xs font-bold cursor-pointer"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Setujui Guru
                              </button>
                              {req.status === 'pending' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleRejectRequest(req)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[#D4E2F4] bg-white hover:bg-[#FEECEC] text-[#A81818] text-xs font-semibold cursor-pointer"
                                >
                                  <UserX className="w-3.5 h-3.5" />
                                  Tolak
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Buat & Kelola Kode Undangan Guru */}
                <div className="pt-4 border-t border-[#E2ECF8] space-y-3">
                  <h3 className="text-sm font-bold text-[#14213D] flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#0757C9]" />
                    Kode Undangan Guru (Aktif Otomatis)
                  </h3>
                  <form
                    onSubmit={handleCreateInvite}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-semibold text-[#6C7890] mb-1">
                        Keterangan Undangan
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={inviteLabel}
                        onChange={(e) => setInviteLabel(e.target.value)}
                        placeholder="Misal: Guru Kelas V-B"
                        className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm text-[#14213D]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#6C7890] mb-1">
                        Maks. Pakai
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        required
                        value={inviteMaxUses}
                        onChange={(e) =>
                          setInviteMaxUses(Number(e.target.value) || 1)
                        }
                        className="w-full px-3 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm font-bold text-[#14213D] tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[12px] bg-[#0757C9] hover:bg-[#063B8F] text-white text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        Buat Kode Undangan
                      </button>
                    </div>
                  </form>

                  {teacherInvites.length > 0 && (
                    <div className="space-y-2">
                      {teacherInvites.map((inv) => (
                        <div
                          key={inv.code}
                          className="rounded-[14px] bg-[#F6F9FD] border border-[#E2ECF8] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono font-bold text-sm text-[#063B8F] bg-[#EAF4FF] border border-[#0757C9]/20 px-2.5 py-1 rounded-[10px] shrink-0">
                              {inv.code}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#14213D] truncate">
                                {inv.label}
                              </div>
                              <div className="text-[11px] text-[#6C7890] tabular-nums">
                                Terpakai {inv.usedCount} / {inv.maxUses} ·{' '}
                                {inv.isActive ? 'Aktif' : 'Nonaktif'}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyInvite(inv.code)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] bg-white border border-[#D4E2F4] hover:bg-[#EAF4FF] text-[#063B8F] text-xs font-semibold cursor-pointer"
                            >
                              {copiedInviteCode === inv.code ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[#18A673]" />
                                  Disalin
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  Salin
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleToggleInvite(inv.code, !inv.isActive)
                              }
                              className="px-2.5 py-1.5 rounded-[10px] bg-white border border-[#D4E2F4] hover:bg-[#F6F9FD] text-[#14213D] text-xs font-semibold cursor-pointer"
                            >
                              {inv.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Hapus kode ${inv.code}`}
                              onClick={() => handleDeleteInvite(inv.code)}
                              className="p-1.5 rounded-[10px] bg-white border border-[#D4E2F4] hover:bg-[#FEECEC] text-[#A81818] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Daftar Guru Aktif */}
                {teacherAccounts.length > 0 && (
                  <div className="pt-4 border-t border-[#E2ECF8] space-y-2.5">
                    <h3 className="text-sm font-bold text-[#14213D] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#18A673]" />
                      Daftar Akun Guru Aktif ({teacherAccounts.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {teacherAccounts.map((acc) => (
                        <div
                          key={acc.uid}
                          className="rounded-[12px] bg-[#F6F9FD] border border-[#E2ECF8] px-3.5 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#14213D] truncate">
                              {acc.name}
                            </div>
                            <div className="text-[11px] text-[#6C7890] truncate">
                              {acc.email || acc.uid}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-[#EAF9F3] text-[#117A54] text-[10px] font-bold shrink-0">
                            {acc.inviteCode ? acc.inviteCode : 'Guru Aktif'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="edu-card p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[#18A673]" />
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#14213D]">
                      Database MySQL (XAMPP) Terhubung
                    </h2>
                    <p className="text-xs text-[#6C7890]">
                      Seluruh data disimpan secara lokal melalui API PHP + MySQL
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="rounded-[14px] bg-[#F6F9FD] p-4">
                    <div className="text-xs text-[#6C7890]">Backend</div>
                    <div className="font-mono font-bold text-[#14213D] mt-0.5">
                      {DATABASE_CONFIG_SUMMARY.backend}
                    </div>
                  </div>
                  <div className="rounded-[14px] bg-[#F6F9FD] p-4">
                    <div className="text-xs text-[#6C7890]">
                      Nama Database MySQL
                    </div>
                    <div className="font-mono font-bold text-[#14213D] mt-0.5 truncate">
                      {DATABASE_CONFIG_SUMMARY.database}
                    </div>
                  </div>
                  <div className="rounded-[14px] bg-[#F6F9FD] p-4">
                    <div className="text-xs text-[#6C7890]">Host Server</div>
                    <div className="font-mono font-bold text-[#14213D] mt-0.5 truncate">
                      {DATABASE_CONFIG_SUMMARY.host}
                    </div>
                  </div>
                  <div className="rounded-[14px] bg-[#F6F9FD] p-4">
                    <div className="text-xs text-[#6C7890]">Admin Default</div>
                    <div className="font-mono font-bold text-[#14213D] mt-0.5 truncate">
                      {DATABASE_CONFIG_SUMMARY.defaultAdminEmail}
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSeedInitialData}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-[14px] bg-[#0757C9] text-white font-bold text-sm hover:bg-[#063B8F] cursor-pointer"
                  >
                    <Database className="w-4 h-4" />
                    Sinkronkan / Isi Data Awal Kelas V
                  </button>
                </div>
              </div>

              <div className="edu-card p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#14213D]">
                  Panduan Penggunaan Lintas Perangkat (LAN / WiFi Sekolah)
                </h2>
                <ol className="list-decimal list-inside space-y-2 text-sm text-[#6C7890] leading-relaxed">
                  <li>
                    Pastikan layanan <strong>Apache</strong> dan <strong>MySQL</strong> di{' '}
                    <strong>XAMPP Control Panel</strong> berstatus aktif (hijau).
                  </li>
                  <li>
                    Database <strong className="text-[#14213D]">{DATABASE_CONFIG_SUMMARY.database}</strong>{' '}
                    beserta tabel-tabelnya dibuat otomatis oleh <code className="font-mono">api/config.php</code>.
                  </li>
                  <li>
                    Siswa dan guru lain di jaringan WiFi yang sama dapat mengakses aplikasi
                    menggunakan alamat IP komputer server ini.
                  </li>
                  <li>
                    Data materi, hasil kuis, dan refleksi disegarkan otomatis setiap 4 detik.
                  </li>
                </ol>
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </main>
      </div>

      {/* MODALS */}
      {/* Student Modal */}
      <AnimatePresence>
      {studentModal.open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="edu-card max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display font-bold text-xl text-[#14213D]">
              {studentModal.editingId ? 'Edit Siswa' : 'Tambah Siswa Baru'}
            </h3>
            <form onSubmit={handleSaveStudent} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={studentModal.name}
                  onChange={(e) =>
                    setStudentModal((p) => ({ ...p, name: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">
                  Kelas
                </label>
                <input
                  type="text"
                  required
                  value={studentModal.className}
                  onChange={(e) =>
                    setStudentModal((p) => ({ ...p, className: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setStudentModal({ open: false, name: '', className: 'V' })
                  }
                  className="px-4 py-2 rounded-[12px] border border-[#D4E2F4] text-sm font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-[12px] bg-[#0757C9] text-white text-sm font-bold cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Delete Student Permanent Confirmation Modal */}
      <AnimatePresence>
      {deleteStudentTarget && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-student-title"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="edu-card max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[12px] bg-[#FEECEC] text-[#E52424] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3
                  id="delete-student-title"
                  className="font-display font-bold text-lg text-[#14213D]"
                >
                  Hapus Permanen Siswa?
                </h3>
                <p className="text-sm text-[#6C7890] mt-1 leading-relaxed">
                  Menghapus{' '}
                  <span className="font-bold text-[#14213D]">
                    {deleteStudentTarget.name}
                  </span>{' '}
                  akan menghapus profil siswa, posisi papan peringkat, serta{' '}
                  <span className="font-bold text-[#A81818]">
                    seluruh hasil kuisnya (
                    {
                      results.filter((r) => r.studentId === deleteStudentTarget.id)
                        .length
                    }{' '}
                    percobaan)
                  </span>{' '}
                  secara permanen dan tidak dapat dikembalikan.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteStudentTarget(null)}
                className="px-4 py-2 rounded-[12px] border border-[#D4E2F4] text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDeleteStudent}
                className="px-5 py-2 rounded-[12px] bg-[#E52424] hover:bg-[#B91C1C] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Inspect Student Results Modal */}
      <AnimatePresence>
      {inspectStudent && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="edu-card max-w-lg w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-xl text-[#14213D]">
                Riwayat Hasil: {inspectStudent.name}
              </h3>
              <button
                type="button"
                onClick={() => setInspectStudent(null)}
                aria-label="Tutup"
                className="p-1.5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-[14px] bg-[#EAF4FF] border border-[#BBD9FF] p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[#6C7890] font-semibold">Kode Siswa Unik</div>
                <div className="font-mono font-bold text-sm text-[#063B8F] tabular-nums mt-0.5">
                  {inspectStudent.studentCode || '-'}
                </div>
              </div>
              <div>
                <div className="text-[#6C7890] font-semibold">
                  Perangkat Terhubung ({inspectStudent.authorizedUids?.length || 1})
                </div>
                <div className="font-mono text-[#14213D] truncate mt-0.5" title={inspectStudent.authUid}>
                  UID: {inspectStudent.authUid || '-'}
                </div>
              </div>
            </div>
            {results.filter((r) => r.studentId === inspectStudent.id).length ===
            0 ? (
              <p className="text-sm text-[#6C7890] py-6 text-center">
                Siswa ini belum memiliki riwayat pengerjaan kuis.
              </p>
            ) : (
              <div className="space-y-2.5">
                {results
                  .filter((r) => r.studentId === inspectStudent.id)
                  .map((r) => (
                    <div
                      key={r.id}
                      className="rounded-[14px] bg-[#F6F9FD] p-4 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-bold text-sm text-[#14213D]">
                          {r.quizTitle}
                        </div>
                        <div className="text-xs text-[#6C7890]">
                          {formatIndonesianDate(r.createdAt)} · Benar{' '}
                          {r.correctCount}, Salah {r.wrongCount}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-lg text-[#0757C9] tabular-nums">
                        {r.score}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Material Modal */}
      <AnimatePresence>
      {materialModal.open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="edu-card max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-display font-bold text-xl text-[#14213D]">
              {materialModal.editingId ? 'Edit Materi' : 'Tambah Materi Baru'}
            </h3>
            <form onSubmit={handleSaveMaterial} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">
                    Judul Materi
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={materialModal.title}
                    onChange={(e) =>
                      setMaterialModal((p) => ({ ...p, title: e.target.value }))
                    }
                    className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1">
                    Bab / Topik
                  </label>
                  <input
                    type="text"
                    required
                    value={materialModal.chapter}
                    onChange={(e) =>
                      setMaterialModal((p) => ({
                        ...p,
                        chapter: e.target.value,
                      }))
                    }
                    className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={materialModal.description}
                  onChange={(e) =>
                    setMaterialModal((p) => ({
                      ...p,
                      description: e.target.value,
                    }))
                  }
                  className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1">
                  Isi Materi Lengkap (Gunakan ## Judul Bagian, ### Subjudul, - poin)
                </label>
                <textarea
                  rows={8}
                  required
                  minLength={10}
                  value={materialModal.content}
                  onChange={(e) =>
                    setMaterialModal((p) => ({ ...p, content: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">
                    Status Publikasi
                  </label>
                  <select
                    value={materialModal.status}
                    onChange={(e) =>
                      setMaterialModal((p) => ({
                        ...p,
                        status: e.target.value as MaterialStatus,
                      }))
                    }
                    className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  >
                    <option value="published">Publikasikan ke Siswa</option>
                    <option value="draft">Sembunyikan (Draft)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1">
                    Halaman Buku PDF
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={materialModal.bookPage}
                    onChange={(e) =>
                      setMaterialModal((p) => ({
                        ...p,
                        bookPage: Number(e.target.value) || 1,
                      }))
                    }
                    className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1">
                    Urutan Tampil
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={materialModal.order}
                    onChange={(e) =>
                      setMaterialModal((p) => ({
                        ...p,
                        order: Number(e.target.value) || 1,
                      }))
                    }
                    className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMaterialModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 rounded-[12px] border border-[#D4E2F4] text-sm font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-[12px] bg-[#0757C9] text-white text-sm font-bold cursor-pointer"
                >
                  Simpan Materi
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Book Upload Modal */}
      <AnimatePresence>
      {bookModal.open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="edu-card max-w-lg w-full p-6 space-y-4"
          >
            <h3 className="font-display font-bold text-xl text-[#14213D]">
              {bookModal.editingId ? 'Edit Buku PDF' : 'Upload Buku PDF Baru'}
            </h3>
            <form onSubmit={handleSaveBook} className="space-y-4">
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setBookModal((p) => ({
                      ...p,
                      title: OFFICIAL_TEXTBOOK_TITLE,
                      description:
                        'Buku Siswa resmi Kurikulum Merdeka terbitan Kemendikbudristek RI (192 halaman lengkap Bab 1–4 & Glosarium).',
                      file: null,
                      existingFileName: OFFICIAL_TEXTBOOK_FILENAME,
                      existingFileUrl: OFFICIAL_TEXTBOOK_URL,
                      totalPages: OFFICIAL_TEXTBOOK_TOTAL_PAGES,
                    }))
                  }
                  className="w-full py-2 px-3 rounded-[12px] bg-[#EAF4FF] hover:bg-[#d8eaff] text-[#063B8F] text-xs font-bold text-center cursor-pointer"
                >
                  Pakai Buku Resmi Kemendikbud Pendidikan Pancasila Kelas V (192 Hal.)
                </button>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1">
                  Judul Buku
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={bookModal.title}
                  onChange={(e) =>
                    setBookModal((p) => ({ ...p, title: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1">
                  Deskripsi Buku
                </label>
                <input
                  type="text"
                  value={bookModal.description}
                  onChange={(e) =>
                    setBookModal((p) => ({ ...p, description: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1">
                  File Buku PDF (.pdf)
                </label>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handlePdfFileSelect}
                  className="w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-[10px] file:border-0 file:bg-[#EAF4FF] file:text-[#0757C9] file:font-bold"
                />
                {bookModal.existingFileName && !bookModal.file && (
                  <p className="text-xs text-[#6C7890] mt-1">
                    File saat ini: {bookModal.existingFileName}
                  </p>
                )}
                {detectingPages && (
                  <p className="text-xs font-semibold text-[#0757C9] mt-1.5">
                    Mendeteksi jumlah halaman dari file PDF...
                  </p>
                )}
                {!detectingPages && detectedPageInfo && (
                  <p
                    className={`text-xs font-semibold mt-1.5 ${
                      detectedPageInfo.startsWith('Terdeteksi otomatis:')
                        ? 'text-[#18A673]'
                        : 'text-[#B45309]'
                    }`}
                  >
                    {detectedPageInfo}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">
                    Jumlah Halaman {detectingPages ? '(Menghitung...)' : '(Otomatis)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={bookModal.totalPages}
                    onChange={(e) =>
                      setBookModal((p) => ({
                        ...p,
                        totalPages: Number(e.target.value) || 1,
                      }))
                    }
                    className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm font-bold tabular-nums"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bookModal.isActive}
                      onChange={(e) =>
                        setBookModal((p) => ({
                          ...p,
                          isActive: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#0757C9]"
                    />
                    Aktifkan untuk Siswa
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 rounded-[12px] border border-[#D4E2F4] text-sm font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy || detectingPages}
                  className="px-5 py-2 rounded-[12px] bg-[#0757C9] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {detectingPages
                    ? 'Membaca Halaman...'
                    : busy
                      ? 'Mengunggah...'
                      : 'Simpan Buku'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Teacher Book PDF Preview Modal */}
      <AnimatePresence>
      {previewBook && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="edu-card max-w-5xl w-full p-4 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto bg-[#F6F9FD]"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display font-bold text-lg sm:text-xl text-[#14213D] truncate">
                Pratinjau Buku PDF · {previewBook.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewBook(null)}
                aria-label="Tutup pratinjau buku"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-white border border-[#D4E2F4] text-xs font-bold text-[#14213D] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
                Tutup
              </button>
            </div>
            <PdfBookReader
              books={[previewBook]}
              progress={null}
              onSavePage={() => {}}
              compact
            />
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Question Modal */}
      <AnimatePresence>
      {questionModal.open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="edu-card max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-display font-bold text-xl text-[#14213D]">
              {questionModal.editingId ? 'Edit Soal' : 'Tambah Soal Baru'}
            </h3>
            <form onSubmit={handleSaveQuestion} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-1">
                  Pertanyaan
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={questionModal.question}
                  onChange={(e) =>
                    setQuestionModal((p) => ({
                      ...p,
                      question: e.target.value,
                    }))
                  }
                  className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => {
                  const field =
                    key === 'A'
                      ? 'optionA'
                      : key === 'B'
                        ? 'optionB'
                        : key === 'C'
                          ? 'optionC'
                          : 'optionD';
                  return (
                    <div key={key}>
                      <label className="block text-xs font-bold mb-1">
                        Pilihan {key}
                      </label>
                      <input
                        type="text"
                        required
                        value={questionModal[field]}
                        onChange={(e) =>
                          setQuestionModal((p) => ({
                            ...p,
                            [field]: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Tingkat Kesulitan Soal
                  </label>
                  <select
                    value={questionModal.difficulty}
                    onChange={(e) =>
                      setQuestionModal((p) => ({
                        ...p,
                        difficulty: e.target.value as QuestionDifficulty,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm font-bold"
                  >
                    <option value="mudah">Mudah (Konsep Dasar)</option>
                    <option value="sedang">Sedang (Penerapan)</option>
                    <option value="sulit">Sulit (Analisis & HOTS)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Bab Referensi Buku
                  </label>
                  <select
                    value={questionModal.chapter}
                    onChange={(e) =>
                      setQuestionModal((p) => ({
                        ...p,
                        chapter: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  >
                    <option value="Bab 1 • Pancasila dalam Kehidupanku">
                      Bab 1 • Pancasila dalam Kehidupanku
                    </option>
                    <option value="Bab 2 • Norma dalam Kehidupanku">
                      Bab 2 • Norma dalam Kehidupanku
                    </option>
                    <option value="Bab 3 • Keragaman Budaya Indonesiaku">
                      Bab 3 • Keragaman Budaya Indonesiaku
                    </option>
                    <option value="Bab 4 • Aku dan Lingkungan Sekitarku">
                      Bab 4 • Aku dan Lingkungan Sekitarku
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Jawaban Benar
                  </label>
                  <select
                    value={questionModal.correctOption}
                    onChange={(e) =>
                      setQuestionModal((p) => ({
                        ...p,
                        correctOption: e.target.value as OptionKey,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm font-bold"
                  >
                    <option value="A">Pilihan A</option>
                    <option value="B">Pilihan B</option>
                    <option value="C">Pilihan C</option>
                    <option value="D">Pilihan D</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Poin</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={questionModal.points}
                    onChange={(e) =>
                      setQuestionModal((p) => ({
                        ...p,
                        points: Number(e.target.value) || 18,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Kuis</label>
                  <select
                    value={questionModal.quizId}
                    onChange={(e) =>
                      setQuestionModal((p) => ({
                        ...p,
                        quizId: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  >
                    {quizzes.map((qz) => (
                      <option key={qz.id} value={qz.id}>
                        {qz.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Pembahasan Singkat (Opsional, tampil di review siswa)
                </label>
                <input
                  type="text"
                  value={questionModal.explanation}
                  onChange={(e) =>
                    setQuestionModal((p) => ({
                      ...p,
                      explanation: e.target.value,
                    }))
                  }
                  placeholder="Contoh: Buku Siswa Hal. 10: Ir. Sukarno menyampaikan gagasan Pancasila pada 1 Juni 1945."
                  className="w-full px-3.5 py-2 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={questionModal.isPublished}
                  onChange={(e) =>
                    setQuestionModal((p) => ({
                      ...p,
                      isPublished: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#0757C9]"
                />
                Aktifkan soal ini di Quiziz siswa
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuestionModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 rounded-[12px] border border-[#D4E2F4] text-sm font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-[12px] bg-[#0757C9] text-white text-sm font-bold cursor-pointer"
                >
                  Simpan Soal
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Auto Question Generator Modal */}
      <AnimatePresence>
      {autoGenModal.open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="edu-card max-w-3xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-xl text-[#14213D]">
                  Buat Soal Otomatis Sesuai Materi Buku Pancasila
                </h3>
                <p className="text-xs sm:text-sm text-[#6C7890] mt-0.5">
                  Pilih bab dari Buku Pendidikan Pancasila Kelas V dan tingkat kesulitan, lalu simpan ke bank soal & Quiziz siswa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAutoGenModal((p) => ({ ...p, open: false }))}
                aria-label="Tutup generator soal"
                className="p-1.5 rounded-[10px] hover:bg-[#F6F9FD] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#F6F9FD] border border-[#DCE7F6] rounded-[16px] p-4">
              <div>
                <label className="block text-xs font-bold mb-1 text-[#14213D]">
                  Bab Materi Buku
                </label>
                <select
                  value={autoGenModal.chapter}
                  onChange={(e) =>
                    setAutoGenModal((p) => ({
                      ...p,
                      chapter: e.target.value as TextbookChapterFilter,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-[10px] border border-[#D4E2F4] bg-white text-xs font-bold"
                >
                  <option value="semua">Semua Bab (Bab 1–4)</option>
                  <option value="Bab 1">Bab 1: Pancasila</option>
                  <option value="Bab 2">Bab 2: Norma</option>
                  <option value="Bab 3">Bab 3: Keragaman Budaya</option>
                  <option value="Bab 4">Bab 4: NKRI & Lingkungan</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-[#14213D]">
                  Tingkat Kesulitan
                </label>
                <select
                  value={autoGenModal.difficulty}
                  onChange={(e) =>
                    setAutoGenModal((p) => ({
                      ...p,
                      difficulty: e.target.value as GeneratorDifficultyFilter,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-[10px] border border-[#D4E2F4] bg-white text-xs font-bold"
                >
                  <option value="campuran">Campuran (Mudah–Sulit)</option>
                  <option value="mudah">Mudah</option>
                  <option value="sedang">Sedang</option>
                  <option value="sulit">Sulit</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-[#14213D]">
                  Jumlah Soal (5 – 20)
                </label>
                <input
                  type="number"
                  min={5}
                  max={20}
                  step={1}
                  value={autoGenModal.count}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setAutoGenModal((p) => ({
                      ...p,
                      count: Number.isNaN(val) ? 5 : val,
                    }));
                  }}
                  onBlur={() => {
                    setAutoGenModal((p) => ({
                      ...p,
                      count: Math.max(5, Math.min(20, Math.floor(p.count) || 5)),
                    }));
                  }}
                  className="w-full px-3 py-2 rounded-[10px] border border-[#D4E2F4] bg-white text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0757C9]"
                />
                <span className="block text-[10px] text-[#6C7890] mt-0.5">
                  Minimal 5, maksimal 20 soal
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-[#14213D]">
                  Kuis Tujuan
                </label>
                <select
                  value={autoGenModal.quizId}
                  onChange={(e) =>
                    setAutoGenModal((p) => ({ ...p, quizId: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-[10px] border border-[#D4E2F4] bg-white text-xs font-bold"
                >
                  {quizzes.map((qz) => (
                    <option key={qz.id} value={qz.id}>
                      {qz.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#14213D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoGenModal.attachToQuiz}
                    onChange={(e) =>
                      setAutoGenModal((p) => ({
                        ...p,
                        attachToQuiz: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#0757C9]"
                  />
                  Otomatis masukkan ke daftar soal Kuis terpilih & aktifkan di Quiziz
                </label>

                <button
                  type="button"
                  onClick={handleGenerateTextbookDrafts}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#0757C9] hover:bg-[#063B8F] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Buat Daftar Soal Otomatis
                </button>
              </div>
            </div>

            {autoGenModal.metaInfo && (
              <div className="text-xs font-semibold text-[#6C7890]">
                Menampilkan{' '}
                <strong className="text-[#14213D]">
                  {autoGenModal.drafts.length} soal
                </strong>{' '}
                sesuai Buku Siswa Pendidikan Pancasila Kelas V (tersedia{' '}
                <strong className="text-[#18A673]">
                  {autoGenModal.metaInfo.availableFreshCount} soal baru
                </strong>{' '}
                yang belum ada di bank soal).
              </div>
            )}

            <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {autoGenModal.drafts.map((draft, idx) => {
                const diffMeta = DIFFICULTY_META[draft.difficulty];
                return (
                  <div
                    key={`${draft.idCode}-${idx}`}
                    className="rounded-[14px] border border-[#DCE7F6] bg-white p-4 space-y-2"
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.selected}
                        onChange={(e) =>
                          setAutoGenModal((p) => ({
                            ...p,
                            drafts: p.drafts.map((item, dIdx) =>
                              dIdx === idx
                                ? { ...item, selected: e.target.checked }
                                : item
                            ),
                          }))
                        }
                        className="mt-1 accent-[#0757C9]"
                      />
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span style={{ color: diffMeta.colorHex }}>
                            {diffMeta.label}
                          </span>
                          <span aria-hidden="true" className="text-[#6C7890]">·</span>
                          <span className="text-[#0757C9]">{draft.chapter}</span>
                          <span aria-hidden="true" className="text-[#6C7890]">·</span>
                          <span className="text-[#18A673]">
                            Kunci: {draft.correctOption}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-[#14213D]">
                          {idx + 1}. {draft.question}
                        </div>
                        <div className="text-xs text-[#6C7890]">
                          Jawaban Benar:{' '}
                          <strong className="text-[#14213D]">
                            {draft.correctOption}.{' '}
                            {draft.correctOption === 'A'
                              ? draft.optionA
                              : draft.correctOption === 'B'
                                ? draft.optionB
                                : draft.correctOption === 'C'
                                  ? draft.optionC
                                  : draft.optionD}
                          </strong>
                        </div>
                        <div className="text-xs text-[#6C7890]">
                          {draft.explanation}
                        </div>
                      </div>
                    </label>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EEF3FA]">
              <button
                type="button"
                onClick={() => setAutoGenModal((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-[12px] border border-[#D4E2F4] text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  autoGenModal.drafts.filter((d) => d.selected).length === 0
                }
                onClick={handleSaveGeneratedDrafts}
                className="px-5 py-2.5 rounded-[12px] bg-[#18A673] hover:bg-[#13875d] disabled:opacity-50 text-white text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                {busy
                  ? 'Menyimpan...'
                  : `Simpan ${
                      autoGenModal.drafts.filter((d) => d.selected).length
                    } Soal ke Database`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Quiz Modal */}
      <AnimatePresence>
      {quizModal.open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="edu-card max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-display font-bold text-xl text-[#14213D]">
              {quizModal.editingId ? 'Edit Kuis' : 'Buat Kuis Baru'}
            </h3>
            <form onSubmit={handleSaveQuiz} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-1">
                  Judul Kuis
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={quizModal.title}
                  onChange={(e) =>
                    setQuizModal((p) => ({ ...p, title: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1">
                  Deskripsi
                </label>
                <input
                  type="text"
                  value={quizModal.description}
                  onChange={(e) =>
                    setQuizModal((p) => ({ ...p, description: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">
                    Poin per Soal
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={quizModal.pointsPerQuestion}
                    onChange={(e) =>
                      setQuizModal((p) => ({
                        ...p,
                        pointsPerQuestion: Number(e.target.value) || 18,
                      }))
                    }
                    className="w-full px-4 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1">
                    Tingkat Kesulitan Kuis
                  </label>
                  <select
                    value={quizModal.difficulty}
                    onChange={(e) =>
                      setQuizModal((p) => ({
                        ...p,
                        difficulty: e.target.value as QuizDifficultyFilter,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#D4E2F4] bg-[#F6F9FD] text-sm font-semibold"
                  >
                    <option value="semua">Campuran (Semua)</option>
                    <option value="mudah">Hanya Mudah</option>
                    <option value="sedang">Hanya Sedang</option>
                    <option value="sulit">Hanya Sulit</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={quizModal.isActive}
                      onChange={(e) =>
                        setQuizModal((p) => ({
                          ...p,
                          isActive: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#0757C9]"
                    />
                    Aktifkan Kuis untuk Siswa
                  </label>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="text-sm font-semibold">
                    Pilih Soal yang Masuk ke Kuis ({quizModal.questionIds.length}{' '}
                    soal · Skor Maks{' '}
                    {quizModal.questionIds.length * quizModal.pointsPerQuestion})
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() =>
                        setQuizModal((p) => ({
                          ...p,
                          questionIds: questions
                            .filter(
                              (q) =>
                                q.isPublished &&
                                (p.difficulty === 'semua' ||
                                  (q.difficulty || 'sedang') === p.difficulty)
                            )
                            .map((q) => q.id),
                        }))
                      }
                      className="text-[#0757C9] hover:underline cursor-pointer"
                    >
                      Pilih Semua Aktif Sesuai Kesulitan
                    </button>
                  </div>
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto border border-[#E2ECF8] rounded-[14px] p-3 bg-[#F6F9FD]">
                  {questions.map((q) => {
                    const checked = quizModal.questionIds.includes(q.id);
                    const qDiff = DIFFICULTY_META[q.difficulty || 'sedang'];
                    return (
                      <label
                        key={q.id}
                        className="flex items-start gap-2.5 text-xs sm:text-sm cursor-pointer p-2 rounded-[10px] hover:bg-white"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...quizModal.questionIds, q.id]
                              : quizModal.questionIds.filter(
                                  (id) => id !== q.id
                                );
                            setQuizModal((p) => ({
                              ...p,
                              questionIds: next,
                            }));
                          }}
                          className="mt-1 accent-[#0757C9]"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-[11px] font-bold flex items-center gap-2">
                            <span style={{ color: qDiff.colorHex }}>
                              {qDiff.label}
                            </span>
                            <span aria-hidden="true" className="text-[#6C7890]">·</span>
                            <span
                              className={
                                q.isPublished ? 'text-[#18A673]' : 'text-[#B45309]'
                              }
                            >
                              {q.isPublished ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </div>
                          <span className="text-[#14213D]">{q.question}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuizModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 rounded-[12px] border border-[#D4E2F4] text-sm font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-[12px] bg-[#0757C9] text-white text-sm font-bold cursor-pointer"
                >
                  Simpan Kuis
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      <ConfirmDialog
        dialog={confirmDialog}
        loading={confirmLoading}
        onCancel={() => {
          if (!confirmLoading) setConfirmDialog(null);
        }}
        onConfirm={runConfirmDelete}
      />
    </div>
  );
};
