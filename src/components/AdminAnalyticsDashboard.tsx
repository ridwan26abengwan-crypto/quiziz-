import { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Heart,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  LeaderboardEntry,
  Material,
  Quiz,
  QuizResult,
  Reflection,
  Student,
} from '../types/edu';
import {
  DEFAULT_MAX_SCORE,
  formatIndonesianDate,
} from '../utils/quizLogic';

type DashboardTab =
  | 'students'
  | 'materials'
  | 'quizzes'
  | 'leaderboard'
  | 'reflections'
  | 'results';

interface AdminAnalyticsDashboardProps {
  adminName: string;
  students: Student[];
  materials: Material[];
  quizzes: Quiz[];
  results: QuizResult[];
  reflections: Reflection[];
  leaderboard: LeaderboardEntry[];
  onNavigate: (tab: DashboardTab) => void;
}

function getLastSevenDays(results: QuizResult[]) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    return {
      key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
      label: date.toLocaleDateString('id-ID', { weekday: 'short' }),
      count: 0,
      scoreTotal: 0,
    };
  });
  const dayByKey = new Map(days.map((day) => [day.key, day]));

  for (const result of results) {
    const date = new Date(result.createdAt);
    if (Number.isNaN(date.getTime())) continue;
    const day = dayByKey.get(
      `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
    );
    if (day) {
      day.count += 1;
      day.scoreTotal += result.percentage;
    }
  }

  return days.map((day) => ({
    ...day,
    average: day.count > 0 ? Math.round(day.scoreTotal / day.count) : 0,
  }));
}

export function AdminAnalyticsDashboard({
  adminName,
  students,
  materials,
  quizzes,
  results,
  reflections,
  leaderboard,
  onNavigate,
}: AdminAnalyticsDashboardProps) {
  const prefersReducedMotion = useReducedMotion();
  const weeklyActivity = useMemo(() => getLastSevenDays(results), [results]);
  const activeStudents = students.filter((student) => student.quizCount > 0).length;
  const participation = students.length
    ? Math.round((activeStudents / students.length) * 100)
    : 0;
  const weeklyAttempts = weeklyActivity.reduce((sum, day) => sum + day.count, 0);
  const averagePercentage = results.length
    ? Math.round(
        results.reduce((sum, result) => sum + result.percentage, 0) / results.length
      )
    : 0;
  const maxDailyAttempts = Math.max(1, ...weeklyActivity.map((day) => day.count));
  const publishedMaterials = materials.filter(
    (material) => material.status === 'published'
  ).length;
  const activeQuizzes = quizzes.filter((quiz) => quiz.isActive).length;
  const topStudents = leaderboard.filter((entry) => entry.quizCount > 0).slice(0, 4);
  const latestReflections = [...reflections]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  const stats = [
    {
      label: 'Total siswa',
      value: students.length,
      detail: `${activeStudents} sudah mengerjakan kuis`,
      icon: Users,
      color: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'Partisipasi belajar',
      value: `${participation}%`,
      detail: `${activeStudents} dari ${students.length} siswa`,
      icon: CheckCircle2,
      color: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Pengerjaan 7 hari',
      value: weeklyAttempts,
      detail: `${results.length} pengerjaan sepanjang waktu`,
      icon: ClipboardCheck,
      color: 'bg-violet-50 text-violet-700',
    },
    {
      label: 'Rata-rata nilai',
      value: `${averagePercentage}%`,
      detail: 'Persentase dari seluruh kuis',
      icon: BarChart3,
      color: 'bg-amber-50 text-amber-700',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#082B67] via-[#0757C9] to-[#397DE2] px-6 py-7 text-white shadow-[0_20px_60px_-28px_rgba(7,57,135,0.65)] sm:px-9 sm:py-9">
        <div className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full border-[36px] border-white/[0.07]" />
        <div className="pointer-events-none absolute -bottom-28 right-1/4 h-60 w-60 rounded-full bg-cyan-300/10 blur-2xl" />
        <div className="relative flex flex-col justify-between gap-7 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-50">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" />
              Pusat analitik pembelajaran
            </div>
            <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">
              Halo, {adminName.split(' ')[0] || 'Admin'}!
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-blue-100 sm:text-base">
              Pantau aktivitas, capaian nilai, dan partisipasi belajar siswa dalam
              satu ringkasan.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
            <span className="relative flex h-2.5 w-2.5">
              {!prefersReducedMotion && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-60" />
              )}
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-300" />
            </span>
            <div>
              <div className="text-xs font-bold">Data terkini</div>
              <div className="mt-0.5 text-[11px] text-blue-100">
                {new Date().toLocaleDateString('id-ID', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label="Statistik utama"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: index * 0.04 }}
              whileHover={prefersReducedMotion ? undefined : { y: -3 }}
              className="edu-card group p-5 transition-shadow hover:shadow-lg"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#6C7890]">
                    {stat.label}
                  </div>
                  <div className="mt-2 font-display text-3xl font-bold tabular-nums text-[#14213D]">
                    {stat.value}
                  </div>
                </div>
                <div className={`rounded-2xl p-3 ${stat.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-4 border-t border-[#EEF3FA] pt-3 text-xs text-[#6C7890]">
                {stat.detail}
              </div>
            </motion.div>
          );
        })}
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="edu-card p-5 sm:p-6 xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#14213D]">
                Aktivitas pengerjaan kuis
              </h2>
              <p className="mt-1 text-xs text-[#6C7890]">
                Frekuensi pengerjaan selama tujuh hari terakhir
              </p>
            </div>
            <div className="rounded-xl bg-[#EAF4FF] px-3 py-2 text-right">
              <div className="font-display text-xl font-bold tabular-nums text-[#0757C9]">
                {weeklyAttempts}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#6C7890]">
                total kuis
              </div>
            </div>
          </div>

          <div
            aria-label="Grafik batang jumlah kuis per hari"
            className="mt-6 grid h-48 grid-cols-7 gap-2 sm:gap-4"
          >
            {weeklyActivity.map((day, index) => {
              const height = day.count
                ? Math.max(10, (day.count / maxDailyAttempts) * 100)
                : 3;
              return (
                <div
                  key={day.key}
                  className="grid h-full min-w-0 grid-rows-[16px_1fr_16px] justify-items-center gap-2"
                  title={`${day.label}: ${day.count} kuis · rata-rata ${day.average}%`}
                >
                  <span className="min-h-4 text-[10px] font-bold tabular-nums text-[#0757C9]">
                    {day.count || ''}
                  </span>
                  <div className="flex h-full w-full items-end justify-center rounded-xl bg-[#F5F8FD] p-1">
                    <motion.div
                      initial={prefersReducedMotion ? false : { height: 0 }}
                      animate={{ height: `${height}%` }}
                      transition={{
                        duration: 0.45,
                        delay: index * 0.04,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`w-full max-w-10 rounded-lg ${
                        day.count
                          ? 'bg-gradient-to-t from-[#0757C9] to-[#65A9FF]'
                          : 'bg-[#DDE7F5]'
                      }`}
                    />
                  </div>
                  <span className="text-[10px] font-semibold capitalize text-[#6C7890]">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-2 text-[11px] text-[#6C7890]">
            <span className="h-2 w-2 rounded-full bg-[#3988EE]" />
            Rata-rata nilai per hari:{' '}
            <span className="font-bold text-[#14213D]">
              {weeklyAttempts
                ? `${Math.round(
                    weeklyActivity.reduce(
                      (sum, day) => sum + day.average * day.count,
                      0
                    ) / weeklyAttempts
                  )}%`
                : 'Belum ada data'}
            </span>
          </div>
        </div>

        <div className="edu-card p-5 sm:p-6 xl:col-span-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-violet-50 p-2.5 text-violet-700">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#14213D]">
                Sebaran nilai
              </h2>
              <p className="text-xs text-[#6C7890]">Berdasarkan predikat siswa</p>
            </div>
          </div>
          <div className="mt-6 space-y-5">
            {[
              { label: 'Sangat baik', min: 85, color: 'bg-emerald-500' },
              { label: 'Baik', min: 70, color: 'bg-blue-500' },
              { label: 'Cukup', min: 50, color: 'bg-amber-500' },
              { label: 'Perlu bimbingan', min: 0, color: 'bg-rose-400' },
            ].map((band) => {
              const count = students.filter(
                (student) => {
                  const averagePercentage = (student.averageScore / DEFAULT_MAX_SCORE) * 100;
                  return (
                    student.quizCount > 0 &&
                    averagePercentage >= band.min &&
                    averagePercentage <
                      (band.min === 85 ? 101 : band.min === 70 ? 85 : band.min === 50 ? 70 : 50)
                  );
                }
              ).length;
              const width = activeStudents
                ? Math.round((count / activeStudents) * 100)
                : 0;
              return (
                <div key={band.label}>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#35415A]">{band.label}</span>
                    <span className="tabular-nums text-[#6C7890]">
                      {count} <span className="text-[#9AA5B5]">· {width}%</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#F0F3F8]">
                    <motion.div
                      initial={prefersReducedMotion ? false : { width: 0 }}
                      animate={{ width: `${width}%` }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className={`h-full rounded-full ${band.color}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-6 flex items-center justify-between border-t border-[#EEF3FA] pt-4 text-xs">
            <span className="text-[#6C7890]">Siswa aktif mengerjakan kuis</span>
            <span className="font-bold tabular-nums text-[#14213D]">
              {activeStudents} / {students.length}
            </span>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="edu-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-[#EEF3FA] px-5 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-[#14213D]">
                  Siswa berprestasi
                </h2>
                <p className="text-[11px] text-[#6C7890]">Peringkat berdasarkan hasil kuis</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('leaderboard')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#0757C9] hover:underline"
            >
              Peringkat <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {topStudents.length ? (
            <div className="divide-y divide-[#F0F3F8] px-5 sm:px-6">
              {topStudents.map((student) => (
                <div
                  key={student.studentId}
                  className="flex items-center gap-3 py-3.5"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EAF4FF] text-xs font-bold text-[#0757C9]">
                    {student.rank}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-[#14213D]">
                      {student.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6C7890]">
                      Kelas {student.className} · {student.quizCount} kuis
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display font-bold tabular-nums text-[#0757C9]">
                      {student.bestScore}
                    </div>
                    <div className="text-[10px] text-[#6C7890]">skor terbaik</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-[#6C7890]">
              Peringkat siswa akan muncul setelah ada hasil kuis.
            </div>
          )}
        </div>

        <div className="edu-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-[#EEF3FA] px-5 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-rose-50 p-2.5 text-rose-600">
                <Heart className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-[#14213D]">
                  Refleksi terbaru
                </h2>
                <p className="text-[11px] text-[#6C7890]">Suara dan pemikiran siswa</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reflections')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#0757C9] hover:underline"
            >
              Semua <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {latestReflections.length ? (
            <div className="divide-y divide-[#F0F3F8] px-5 sm:px-6">
              {latestReflections.map((reflection) => (
                <div key={reflection.id} className="py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#14213D]">
                        {reflection.studentName}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] font-medium text-[#0757C9]">
                        {reflection.topic}
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] text-[#8A96A8]">
                      {formatIndonesianDate(reflection.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#6C7890]">
                    {reflection.content}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-[#6C7890]">
              Belum ada refleksi yang dikirim siswa.
            </div>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            label: 'Materi terbit',
            value: `${publishedMaterials} / ${materials.length}`,
            icon: FileText,
            tab: 'materials' as const,
          },
          {
            label: 'Kuis aktif',
            value: `${activeQuizzes} / ${quizzes.length}`,
            icon: BookOpen,
            tab: 'quizzes' as const,
          },
          {
            label: 'Total refleksi',
            value: reflections.length,
            icon: Heart,
            tab: 'reflections' as const,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="edu-card flex items-center gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="rounded-xl bg-[#F3F6FB] p-2.5 text-[#52627A]">
                <Icon className="h-4 w-4" />
              </div>
              <span className="flex-1 text-xs font-semibold text-[#6C7890]">
                {item.label}
              </span>
              <span className="font-display font-bold tabular-nums text-[#14213D]">
                {item.value}
              </span>
            </button>
          );
        })}
      </section>
    </div>
  );
}
