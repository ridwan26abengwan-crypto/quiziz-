import { useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { checkBackendHealth } from './lib/api';
import {
  fetchCurrentTeacher,
  getStoredStudentSession,
  logoutStudent,
  logoutTeacher,
  saveQuizAttempt,
  saveReadingProgressState,
  saveStudentReflection,
  seedInitialCurriculumIfEmpty,
  subscribeBooks,
  subscribeMaterials,
  subscribeMyStudentProfile,
  subscribeQuestions,
  subscribeQuizzes,
  subscribeReadingProgress,
  subscribeReflections,
  subscribeResults,
  subscribeStudents,
  type StudentSession,
  type TeacherUser,
} from './services/eduService';
import type {
  Book,
  Material,
  Question,
  Quiz,
  QuizResult,
  ReadingProgress,
  Reflection,
  Student,
} from './types/edu';
import type { ScoredAttempt } from './utils/quizLogic';
import { BrandProvider } from './components/BrandEmblem';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { StudentLoginPage, TeacherLoginPage } from './components/AuthPages';
import { StudentPortal } from './components/StudentPortal';
import { TeacherPortal } from './components/TeacherPortal';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';
import { SEED_BOOK, SEED_MATERIALS, SEED_QUESTIONS, SEED_QUIZ } from './data/seedData';

type AppRoute =
  | 'landing'
  | 'student-login'
  | 'student-portal'
  | 'teacher-login'
  | 'teacher-portal';

function MainApp() {
  const prefersReducedMotion = useReducedMotion();
  const [route, setRoute] = useState<AppRoute>(() => {
    const stored = getStoredStudentSession();
    return stored ? 'student-portal' : 'landing';
  });
  const [authReady, setAuthReady] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [teacherUser, setTeacherUser] = useState<TeacherUser | null>(null);
  const [pendingTeacherUser, setPendingTeacherUser] = useState<TeacherUser | null>(null);
  const [teacherDisplayName, setTeacherDisplayName] = useState('Guru Kelas V');
  const [studentSession, setStudentSession] = useState<StudentSession | null>(
    () => getStoredStudentSession()
  );
  const [myStudentProfile, setMyStudentProfile] = useState<Student | null>(null);

  const [students, setStudents] = useState<Student[]>([]);
  const [materials, setMaterials] = useState<Material[]>(SEED_MATERIALS);
  const [books, setBooks] = useState<Book[]>([SEED_BOOK]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([SEED_QUIZ]);
  const [questions, setQuestions] = useState<Question[]>(SEED_QUESTIONS);
  const [results, setResults] = useState<QuizResult[]>([]);
  const [reflections, setReflections] = useState<Reflection[]>([]);
  const [readingProgress, setReadingProgress] = useState<ReadingProgress | null>(
    null
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (type: ToastMessage['type'], text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  const checkHealthAndSession = async () => {
    const health = await checkBackendHealth();
    setBackendOnline(Boolean(health?.ok));

    const user = await fetchCurrentTeacher();
    if (user) {
      if (user.role === 'admin' || user.role === 'teacher') {
        setTeacherUser(user);
        setPendingTeacherUser(null);
        setTeacherDisplayName(user.name || user.email.split('@')[0] || 'Guru Kelas V');
        if (user.role === 'admin') {
          seedInitialCurriculumIfEmpty(user.uid).catch(() => undefined);
        }
      } else {
        setTeacherUser(null);
        setPendingTeacherUser(user);
      }
    } else {
      setTeacherUser(null);
      setPendingTeacherUser(null);
    }
    setAuthReady(true);
  };

  useEffect(() => {
    checkHealthAndSession();
  }, []);

  const isTeacherActive = route === 'teacher-portal' && Boolean(teacherUser);

  // Langganan data berkala dari API PHP + MySQL
  useEffect(() => {
    if (!authReady || !backendOnline) return;
    if (!studentSession && !teacherUser) return;

    const activeStudentId = studentSession?.studentId || null;
    const unsubs = [
      subscribeMaterials(isTeacherActive, setMaterials),
      subscribeBooks(isTeacherActive, setBooks),
      subscribeQuizzes(isTeacherActive, setQuizzes),
      subscribeQuestions(isTeacherActive, setQuestions),
      subscribeStudents(isTeacherActive, setStudents),
      subscribeResults(isTeacherActive, activeStudentId, setResults),
      subscribeReflections(isTeacherActive, activeStudentId, setReflections),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, backendOnline, teacherUser, isTeacherActive, studentSession?.studentId]);

  // Langganan profil siswa aktif
  useEffect(() => {
    if (!authReady || !backendOnline || !studentSession) {
      setMyStudentProfile(null);
      return;
    }
    return subscribeMyStudentProfile(studentSession.studentId, (profile) => {
      setMyStudentProfile(profile);
      if (profile?.studentCode && profile.studentCode !== studentSession.studentCode) {
        setStudentSession((prev) =>
          prev ? { ...prev, studentCode: profile.studentCode } : prev
        );
      }
    });
  }, [authReady, backendOnline, studentSession?.studentId]);

  // Langganan progres membaca siswa aktif
  useEffect(() => {
    if (!authReady || !backendOnline || !studentSession) {
      setReadingProgress(null);
      return;
    }
    return subscribeReadingProgress(studentSession.studentId, setReadingProgress);
  }, [authReady, backendOnline, studentSession?.studentId]);

  const handleStudentLoginSuccess = (session: StudentSession) => {
    setStudentSession(session);
    setRoute('student-portal');
    showToast('success', `Selamat datang, ${session.name}!`);
  };

  const handleStudentLogout = async () => {
    await logoutStudent();
    setStudentSession(null);
    setMyStudentProfile(null);
    setStudents([]);
    setResults([]);
    setReflections([]);
    setRoute('landing');
    showToast('info', 'Kamu telah keluar dari sesi siswa.');
  };

  const handleTeacherLoginSuccess = async (loggedInUser?: TeacherUser) => {
    const active = loggedInUser || (await fetchCurrentTeacher());
    if (active) {
      if (active.role === 'admin' || active.role === 'teacher') {
        setTeacherUser(active);
        setPendingTeacherUser(null);
        setTeacherDisplayName(active.name || active.email.split('@')[0] || 'Guru Kelas V');
        setRoute('teacher-portal');
        showToast(
          'success',
          active.role === 'admin'
            ? 'Berhasil masuk ke Dashboard Admin Utama.'
            : 'Berhasil masuk ke Dashboard Guru.'
        );
        if (active.role === 'admin') {
          seedInitialCurriculumIfEmpty(active.uid).catch(() => undefined);
        }
      } else {
        setTeacherUser(null);
        setPendingTeacherUser(active);
      }
    }
  };

  const handleTeacherLogout = async () => {
    await logoutTeacher();
    setTeacherUser(null);
    setPendingTeacherUser(null);
    setRoute('landing');
    showToast('info', 'Anda telah keluar dari Panel Guru.');
  };

  const handleSubmitQuiz = async (quiz: Quiz, scored: ScoredAttempt) => {
    if (!studentSession) throw new Error('Sesi siswa tidak ditemukan.');
    const currentStudent = students.find((s) => s.id === studentSession.studentId);
    try {
      const saved = await saveQuizAttempt(studentSession, currentStudent, quiz, {
        score: scored.score,
        correctCount: scored.correctCount,
        wrongCount: scored.wrongCount,
        totalQuestions: scored.totalQuestions,
        percentage: scored.percentage,
        answers: scored.answers,
      });
      setResults((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      showToast('success', `Hasil kuis tersimpan! Skor kamu: ${scored.score} / ${scored.maxScore}`);
      return saved;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan hasil kuis.';
      showToast('error', msg);
      throw err;
    }
  };

  const handleMarkMaterialRead = async (materialId: string) => {
    if (!studentSession) return;
    const prevIds = readingProgress?.completedMaterialIds || [];
    if (prevIds.includes(materialId)) return;
    const nextIds = [...prevIds, materialId];
    const activeBook = books.find((b) => b.isActive) || books[0] || SEED_BOOK;
    const updated = await saveReadingProgressState(studentSession, {
      bookId: readingProgress?.bookId || activeBook.id,
      lastPage: readingProgress?.lastPage || 1,
      totalPages: readingProgress?.totalPages || activeBook.totalPages,
      completedMaterialIds: nextIds,
    });
    setReadingProgress(updated);
    showToast('success', 'Materi ditandai sudah dibaca.');
  };

  const handleSaveBookPage = (
    bookId: string,
    page: number,
    totalPages: number
  ) => {
    if (!studentSession) return;
    saveReadingProgressState(studentSession, {
      bookId,
      lastPage: page,
      totalPages,
      completedMaterialIds: readingProgress?.completedMaterialIds || [],
    })
      .then(setReadingProgress)
      .catch(() => undefined);
  };

  const handleSubmitReflection = async (topic: string, content: string) => {
    if (!studentSession) return;
    const saved = await saveStudentReflection(studentSession, topic, content);
    setReflections((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
    showToast('success', 'Refleksi belajarmu berhasil dikirim ke guru.');
  };

  const routeTransition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <>
      {backendOnline === false && (
        <div
          role="alert"
          className="fixed top-0 left-0 right-0 z-50 bg-[#FFF8E1] border-b border-[#F5B700]/60 px-4 py-2.5 flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm text-[#78350F] shadow-sm"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
            {import.meta.env.DEV ? (
              <>
                Backend PHP / MySQL (XAMPP) belum terhubung. Pastikan layanan{' '}
                <strong>Apache</strong> &amp; <strong>MySQL</strong> di XAMPP Control Panel aktif.
              </>
            ) : (
              <>
                Backend API / database PostgreSQL belum terhubung. Pastikan{' '}
                <strong>DATABASE_URL</strong> sudah diatur di Vercel Environment Variables.
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => checkHealthAndSession()}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0757C9] hover:bg-[#063B8F] text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Coba Lagi
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {route === 'landing' && (
          <motion.div
            key="route-landing"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={routeTransition}
          >
            <LandingPage
              onStartStudent={() => setRoute('student-login')}
              onOpenTeacherLogin={() =>
                setRoute(teacherUser ? 'teacher-portal' : 'teacher-login')
              }
            />
          </motion.div>
        )}

        {route === 'student-login' && (
          <motion.div
            key="route-student-login"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={routeTransition}
          >
            <StudentLoginPage
              onSuccess={handleStudentLoginSuccess}
              onBack={() => setRoute('landing')}
            />
          </motion.div>
        )}

        {route === 'student-portal' && studentSession && (
          <motion.div
            key="route-student-portal"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={routeTransition}
          >
            <StudentPortal
              session={studentSession}
              myProfile={myStudentProfile}
              students={
                myStudentProfile
                  ? [
                      myStudentProfile,
                      ...students.filter((s) => s.id !== myStudentProfile.id),
                    ]
                  : students
              }
              materials={materials}
              books={books}
              quizzes={quizzes}
              questions={questions}
              results={results}
              reflections={reflections}
              readingProgress={readingProgress}
              onSubmitQuiz={handleSubmitQuiz}
              onMarkMaterialRead={handleMarkMaterialRead}
              onSaveBookPage={handleSaveBookPage}
              onSubmitReflection={handleSubmitReflection}
              onLogout={handleStudentLogout}
            />
          </motion.div>
        )}

        {route === 'teacher-login' && (
          <motion.div
            key="route-teacher-login"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={routeTransition}
          >
            <TeacherLoginPage
              pendingUser={pendingTeacherUser}
              onSuccess={handleTeacherLoginSuccess}
              onPendingSignOut={handleTeacherLogout}
              onBack={() => setRoute('landing')}
            />
          </motion.div>
        )}

        {route === 'teacher-portal' && teacherUser && (
          <motion.div
            key="route-teacher-portal"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={routeTransition}
          >
            <TeacherPortal
              teacherName={teacherDisplayName}
              teacherEmail={teacherUser.email}
              teacherUid={teacherUser.uid}
              teacherRole={teacherUser.role === 'admin' ? 'admin' : 'teacher'}
              teacherInviteCode={teacherUser.inviteCode}
              onTeacherProfileUpdated={(updated) => {
                setTeacherUser(updated);
                setTeacherDisplayName(updated.name);
              }}
              students={students}
              materials={materials}
              books={books}
              quizzes={quizzes}
              questions={questions}
              results={results}
              reflections={reflections}
              onNotify={showToast}
              onLogout={handleTeacherLogout}
            />
          </motion.div>
        )}

        {route === 'teacher-portal' && !teacherUser && (
          <motion.div
            key="route-teacher-portal-login"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={routeTransition}
          >
            <TeacherLoginPage
              pendingUser={pendingTeacherUser}
              onSuccess={handleTeacherLoginSuccess}
              onPendingSignOut={handleTeacherLogout}
              onBack={() => setRoute('landing')}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrandProvider>
        <MotionConfig reducedMotion="user">
          <MainApp />
        </MotionConfig>
      </BrandProvider>
    </ErrorBoundary>
  );
}
