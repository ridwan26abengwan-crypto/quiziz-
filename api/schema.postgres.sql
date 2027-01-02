-- =====================================================================
-- EduPancasila Quiz - PostgreSQL Schema (Vercel / Neon / Supabase)
-- Catatan: Tabel & akun Admin default juga dibuat otomatis oleh
-- api/index.ts saat pertama kali diakses. File ini disediakan jika
-- ingin dijalankan manual di Neon Console / Supabase SQL Editor.
-- =====================================================================

CREATE TABLE IF NOT EXISTS users (
  uid VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (role IN ('admin', 'teacher', 'pending', 'rejected')),
  invite_code VARCHAR(32),
  api_token VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_token ON users(api_token);

CREATE TABLE IF NOT EXISTS teacher_invites (
  code VARCHAR(32) PRIMARY KEY,
  label VARCHAR(100) NOT NULL,
  created_by_uid VARCHAR(64) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  max_uses INT NOT NULL DEFAULT 5,
  used_count INT NOT NULL DEFAULT 0,
  last_used_by_uid VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teacher_requests (
  uid VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by_uid VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS students (
  id VARCHAR(100) PRIMARY KEY,
  student_code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  normalized_name VARCHAR(100) NOT NULL,
  class_name VARCHAR(20) NOT NULL DEFAULT 'V',
  best_score INT NOT NULL DEFAULT 0,
  average_score NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  total_score INT NOT NULL DEFAULT 0,
  quiz_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_norm_class ON students(normalized_name, class_name);

CREATE TABLE IF NOT EXISTS materials (
  id VARCHAR(100) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  content TEXT NOT NULL,
  chapter VARCHAR(120) NOT NULL DEFAULT '',
  image_url TEXT,
  book_page INT,
  status VARCHAR(16) NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
  sort_order INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS books (
  id VARCHAR(100) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  file_name VARCHAR(255) NOT NULL,
  file_url TEXT NOT NULL,
  total_pages INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  uploaded_by VARCHAR(64) NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quizzes (
  id VARCHAR(100) PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  question_count INT NOT NULL DEFAULT 0,
  points_per_question INT NOT NULL DEFAULT 18,
  max_score INT NOT NULL DEFAULT 0,
  difficulty VARCHAR(20) NOT NULL DEFAULT 'semua',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS questions (
  id VARCHAR(100) PRIMARY KEY,
  quiz_id VARCHAR(100) NOT NULL,
  question TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_option CHAR(1) NOT NULL DEFAULT 'A' CHECK (correct_option IN ('A', 'B', 'C', 'D')),
  points INT NOT NULL DEFAULT 18,
  sort_order INT NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  difficulty VARCHAR(16) NOT NULL DEFAULT 'sedang' CHECK (difficulty IN ('mudah', 'sedang', 'sulit')),
  chapter VARCHAR(150) DEFAULT '',
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_questions_quiz ON questions(quiz_id);

CREATE TABLE IF NOT EXISTS results (
  id VARCHAR(100) PRIMARY KEY,
  student_id VARCHAR(100) NOT NULL,
  student_name VARCHAR(100) NOT NULL,
  class_name VARCHAR(20) NOT NULL,
  quiz_id VARCHAR(100) NOT NULL,
  quiz_title VARCHAR(180) NOT NULL,
  score INT NOT NULL DEFAULT 0,
  correct_count INT NOT NULL DEFAULT 0,
  wrong_count INT NOT NULL DEFAULT 0,
  total_questions INT NOT NULL DEFAULT 0,
  percentage NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_results_student ON results(student_id);
CREATE INDEX IF NOT EXISTS idx_results_quiz ON results(quiz_id);

CREATE TABLE IF NOT EXISTS reflections (
  id VARCHAR(100) PRIMARY KEY,
  student_id VARCHAR(100) NOT NULL,
  student_name VARCHAR(100) NOT NULL,
  class_name VARCHAR(20) NOT NULL,
  topic VARCHAR(150) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reflections_student ON reflections(student_id);

CREATE TABLE IF NOT EXISTS reading_progress (
  id VARCHAR(100) PRIMARY KEY,
  student_id VARCHAR(100) NOT NULL UNIQUE,
  book_id VARCHAR(100) NOT NULL,
  last_page INT NOT NULL DEFAULT 1,
  total_pages INT NOT NULL DEFAULT 1,
  completed_material_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  setting_value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
