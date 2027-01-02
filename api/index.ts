import crypto from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import pg from 'pg';
import type { Pool as PgPool } from 'pg';

const { Pool } = pg;
type Pool = PgPool;

// =====================================================================
// EduPancasila Quiz - Vercel Serverless API (PostgreSQL: Neon/Supabase)
// =====================================================================

const DEFAULT_ADMIN_EMAIL =
  (process.env.DEFAULT_ADMIN_EMAIL || 'rdwanwannn@gmail.com').toLowerCase();
const DEFAULT_ADMIN_PASSWORD = process.env.DEFAULT_ADMIN_PASSWORD || 'Ridwan005';
const DEFAULT_ADMIN_NAME =
  process.env.DEFAULT_ADMIN_NAME || 'Admin Guru Pendidikan Pancasila';

const DATABASE_URL =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  '';
const DATABASE_URL_UNPOOLED = process.env.DATABASE_URL_UNPOOLED || DATABASE_URL;

let pool: Pool | null = null;
let schemaReady = false;

function makePool(connStr: string, max = 5): Pool {
  return new Pool({
    connectionString: connStr,
    ssl:
      connStr.includes('localhost') || connStr.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
    max,
  });
}

function getPool(): Pool {
  if (!DATABASE_URL) {
    throw new Error(
      'Environment variable DATABASE_URL belum diatur di Vercel. Tambahkan DATABASE_URL dari Neon Postgres atau Supabase di Vercel Project Settings -> Environment Variables.'
    );
  }
  if (!pool) {
    pool = makePool(DATABASE_URL, 5);
  }
  return pool;
}

// =====================================================================
// Password Hashing (Node built-in scrypt — zero native addon issues)
// =====================================================================

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;
  if (stored.startsWith('scrypt:')) {
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, originalHex] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  }
  return false;
}

// =====================================================================
// Schema Auto-Initialization & Default Admin Seed
// =====================================================================

async function ensureSchema(_db: Pool): Promise<void> {
  if (schemaReady) return;
  const useDirect = Boolean(DATABASE_URL_UNPOOLED && DATABASE_URL_UNPOOLED !== DATABASE_URL);
  const schemaDb = useDirect ? makePool(DATABASE_URL_UNPOOLED, 1) : _db;
  try {
    await runSchemaQueries(schemaDb);
  } finally {
    if (useDirect) {
      await schemaDb.end().catch(() => undefined);
    }
  }
}

async function runSchemaQueries(db: Pool): Promise<void> {

  await db.query(`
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
  `);

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS cnt FROM users WHERE role IN ('admin', 'teacher')`
  );
  if ((countRes.rows[0]?.cnt || 0) === 0) {
    await db.query(
      `INSERT INTO users (uid, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, 'admin')
       ON CONFLICT (uid) DO NOTHING`,
      [
        'teacher-admin-default',
        DEFAULT_ADMIN_NAME,
        DEFAULT_ADMIN_EMAIL,
        hashPassword(DEFAULT_ADMIN_PASSWORD),
      ]
    );
  }

  schemaReady = true;
}

// =====================================================================
// Helpers & Row Mappers
// =====================================================================

type Req = IncomingMessage & { body?: unknown; query?: Record<string, string | string[] | undefined> };
type Res = ServerResponse;

function sendJson(res: Res, data: Record<string, unknown>, status = 200): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.end(JSON.stringify(data));
}

function sendError(res: Res, message: string, status = 400, code = 'ERROR'): void {
  sendJson(res, { ok: false, code, error: message }, status);
}

async function readJsonBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function iso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string' && v) return new Date(v).toISOString();
  return new Date().toISOString();
}

function generateId(prefix = 'id'): string {
  return `${prefix}-${crypto.randomBytes(8).toString('hex')}`;
}

function normalizeStudentName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function buildStudentId(name: string, className: string): string {
  const normName = normalizeStudentName(name).replace(/[^a-z0-9]+/g, '-') || 'siswa';
  const normClass = className.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'v';
  const base = `${normClass}-${normName}`.replace(/^-+|-+$/g, '').slice(0, 72);
  const hash = crypto
    .createHash('md5')
    .update(`${normalizeStudentName(name)}|${className.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 6);
  return `${base}-${hash}`;
}

function generateCode(prefix: string, length = 6): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return `${prefix}-${out}`;
}

async function generateUniqueStudentCode(db: Pool): Promise<string> {
  for (let i = 0; i < 10; i += 1) {
    const code = generateCode('EP', 6);
    const res = await db.query(`SELECT 1 FROM students WHERE student_code = $1`, [code]);
    if (res.rowCount === 0) return code;
  }
  return generateCode('EP', 8);
}

function getBearerToken(req: Req): string {
  const header = req.headers['authorization'] || '';
  const value = Array.isArray(header) ? header[0] : header;
  const match = value.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

interface DbUserRow {
  uid: string;
  name: string;
  email: string;
  role: 'admin' | 'teacher' | 'pending' | 'rejected';
  invite_code: string | null;
  password_hash?: string;
  created_at: Date | string;
  updated_at: Date | string;
}

async function getAuthUser(db: Pool, req: Req): Promise<DbUserRow | null> {
  const token = getBearerToken(req);
  if (!token) return null;
  const res = await db.query<DbUserRow>(
    `SELECT uid, name, email, role, invite_code, created_at, updated_at FROM users WHERE api_token = $1 LIMIT 1`,
    [token]
  );
  return res.rows[0] || null;
}

function mapUser(row: DbUserRow) {
  const out: Record<string, unknown> = {
    uid: row.uid,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
  if (row.invite_code) out.inviteCode = row.invite_code;
  return out;
}

function mapStudent(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    authUid: String(row.id),
    authorizedUids: [String(row.id)],
    studentCode: String(row.student_code),
    name: String(row.name),
    normalizedName: String(row.normalized_name),
    className: String(row.class_name),
    bestScore: Number(row.best_score || 0),
    averageScore: Number(row.average_score || 0),
    totalScore: Number(row.total_score || 0),
    quizCount: Number(row.quiz_count || 0),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapMaterial(row: Record<string, unknown>) {
  const out: Record<string, unknown> = {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description),
    content: String(row.content),
    chapter: String(row.chapter || ''),
    status: String(row.status),
    order: Number(row.sort_order || 1),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
  if (row.image_url) out.imageUrl = String(row.image_url);
  if (row.book_page !== null && row.book_page !== undefined) out.bookPage = Number(row.book_page);
  return out;
}

const STORAGE_BUCKET = process.env.NEON_STORAGE_BUCKET || 'uploads';
const NEON_S3_PREFIX = 'neon-s3:';

let s3Client: S3Client | null = null;

function isStorageConfigured(): boolean {
  return Boolean(
    process.env.AWS_ENDPOINT_URL_S3 &&
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY
  );
}

function getS3Client(): S3Client {
  if (!isStorageConfigured()) {
    throw new Error(
      'Neon Object Storage belum terkonfigurasi. Pastikan AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID, dan AWS_SECRET_ACCESS_KEY ada di Environment Variables.'
    );
  }
  if (!s3Client) {
    s3Client = new S3Client({
      region: process.env.AWS_REGION || 'us-east-2',
      endpoint: process.env.AWS_ENDPOINT_URL_S3,
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
      },
    });
  }
  return s3Client;
}

async function presignBookGetUrl(key: string, fileName: string): Promise<string> {
  const safeName = String(fileName || 'buku.pdf').replace(/["\r\n]/g, '');
  const s3 = getS3Client();
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key,
      ResponseContentType: 'application/pdf',
      ResponseContentDisposition: `inline; filename="${safeName}"`,
    }),
    { expiresIn: 3600 }
  );
}

function mapBook(row: Record<string, unknown>, directUrl?: string) {
  const id = String(row.id);
  const rawUrl = String(row.file_url || '');
  const updatedIso = iso(row.updated_at);
  let resolvedUrl = rawUrl;
  if (rawUrl.startsWith(NEON_S3_PREFIX)) {
    const key = rawUrl.slice(NEON_S3_PREFIX.length);
    const v = crypto.createHash('md5').update(key).digest('hex').slice(0, 8);
    resolvedUrl = `/api/index?action=book_file&id=${encodeURIComponent(id)}&v=${v}`;
  }
  const out: Record<string, unknown> = {
    id,
    title: String(row.title),
    description: String(row.description || ''),
    fileName: String(row.file_name),
    fileUrl: resolvedUrl,
    totalPages: Number(row.total_pages || 1),
    isActive: Boolean(row.is_active),
    uploadedBy: String(row.uploaded_by || 'system'),
    createdAt: iso(row.created_at),
    updatedAt: updatedIso,
  };
  if (directUrl) {
    out.directUrl = directUrl;
  }
  return out;
}

function mapQuiz(row: Record<string, unknown>) {
  const ids = Array.isArray(row.question_ids) ? row.question_ids : [];
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description),
    questionIds: ids,
    questionCount: Number(row.question_count || 0),
    pointsPerQuestion: Number(row.points_per_question || 18),
    maxScore: Number(row.max_score || 0),
    difficulty: String(row.difficulty || 'semua'),
    isActive: Boolean(row.is_active),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapQuestion(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    quizId: String(row.quiz_id),
    question: String(row.question),
    optionA: String(row.option_a),
    optionB: String(row.option_b),
    optionC: String(row.option_c),
    optionD: String(row.option_d),
    correctOption: String(row.correct_option).trim(),
    points: Number(row.points || 18),
    order: Number(row.sort_order || 1),
    isPublished: Boolean(row.is_published),
    difficulty: String(row.difficulty || 'sedang'),
    chapter: String(row.chapter || ''),
    explanation: String(row.explanation || ''),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapResult(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    studentId: String(row.student_id),
    authUid: String(row.student_id),
    studentName: String(row.student_name),
    className: String(row.class_name),
    quizId: String(row.quiz_id),
    quizTitle: String(row.quiz_title),
    score: Number(row.score || 0),
    correctCount: Number(row.correct_count || 0),
    wrongCount: Number(row.wrong_count || 0),
    totalQuestions: Number(row.total_questions || 0),
    percentage: Number(row.percentage || 0),
    answers: Array.isArray(row.answers) ? row.answers : [],
    createdAt: iso(row.created_at),
  };
}

function mapReflection(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    studentId: String(row.student_id),
    authUid: String(row.student_id),
    studentName: String(row.student_name),
    className: String(row.class_name),
    topic: String(row.topic),
    content: String(row.content),
    createdAt: iso(row.created_at),
  };
}

function mapProgress(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    studentId: String(row.student_id),
    authUid: String(row.student_id),
    bookId: String(row.book_id),
    lastPage: Number(row.last_page || 1),
    totalPages: Number(row.total_pages || 1),
    completedMaterialIds: Array.isArray(row.completed_material_ids) ? row.completed_material_ids : [],
    updatedAt: iso(row.updated_at),
  };
}

function mapInvite(row: Record<string, unknown>) {
  const out: Record<string, unknown> = {
    code: String(row.code),
    label: String(row.label),
    createdByUid: String(row.created_by_uid),
    isActive: Boolean(row.is_active),
    maxUses: Number(row.max_uses || 5),
    usedCount: Number(row.used_count || 0),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
  if (row.last_used_by_uid) out.lastUsedByUid = String(row.last_used_by_uid);
  return out;
}

function mapRequest(row: Record<string, unknown>) {
  const out: Record<string, unknown> = {
    uid: String(row.uid),
    name: String(row.name),
    email: String(row.email),
    status: String(row.status),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
  if (row.reviewed_by_uid) out.reviewedByUid = String(row.reviewed_by_uid);
  return out;
}

async function recalculateQuizMetrics(db: Pool, quizId: string): Promise<void> {
  const qRes = await db.query(
    `SELECT id, points, is_published FROM questions WHERE quiz_id = $1 ORDER BY sort_order ASC, created_at ASC`,
    [quizId]
  );
  const publishedIds: string[] = [];
  let totalPoints = 0;
  for (const row of qRes.rows) {
    if (row.is_published) {
      publishedIds.push(String(row.id));
      totalPoints += Number(row.points || 0);
    }
  }
  const count = publishedIds.length;
  const avgPoints = count > 0 ? Math.round(totalPoints / count) : 18;
  await db.query(
    `UPDATE quizzes SET question_ids = $1::jsonb, question_count = $2, points_per_question = $3, max_score = $4, updated_at = NOW() WHERE id = $5`,
    [JSON.stringify(publishedIds), count, avgPoints, totalPoints, quizId]
  );
}

// =====================================================================
// Main Handler
// =====================================================================

export default async function handler(req: Req, res: Res): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const action = (url.searchParams.get('action') || 'health').trim();

  let db: Pool;
  try {
    db = getPool();
    await ensureSchema(db);
  } catch (err) {
    sendError(
      res,
      err instanceof Error ? err.message : 'Gagal terhubung ke database PostgreSQL.',
      500,
      'DB_CONNECTION_FAILED'
    );
    return;
  }

  const requireTeacher = async (): Promise<DbUserRow | null> => {
    const user = await getAuthUser(db, req);
    if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
      sendError(res, 'Akses ditolak. Silakan login sebagai Guru atau Admin terlebih dahulu.', 401, 'UNAUTHORIZED');
      return null;
    }
    return user;
  };

  const requireAdmin = async (): Promise<DbUserRow | null> => {
    const user = await getAuthUser(db, req);
    if (!user || user.role !== 'admin') {
      sendError(res, 'Akses khusus Admin. Akun guru tidak memiliki izin untuk pengaturan ini.', 403, 'FORBIDDEN_ADMIN_ONLY');
      return null;
    }
    return user;
  };

  try {
    switch (action) {
      case 'health': {
        const counts: Record<string, number> = {};
        for (const tbl of ['students', 'materials', 'books', 'quizzes', 'questions', 'results', 'reflections', 'users']) {
          const r = await db.query(`SELECT COUNT(*)::int AS cnt FROM ${tbl}`);
          counts[tbl] = Number(r.rows[0]?.cnt || 0);
        }
        sendJson(res, {
          ok: true,
          backend: 'vercel-neon-postgres',
          database: 'PostgreSQL (Neon)',
          branch: process.env.NEON_BRANCH || 'production',
          services: {
            postgres: Boolean(DATABASE_URL),
            objectStorage: Boolean(
              process.env.AWS_ENDPOINT_URL_S3 &&
                process.env.AWS_ACCESS_KEY_ID &&
                process.env.AWS_SECRET_ACCESS_KEY
            ),
            functions: Boolean(process.env.NEON_FUNCTION_HOST_SUFFIX),
            realtime: Boolean(
              process.env.NEON_REALTIME_URL && process.env.NEON_REALTIME_SECRET
            ),
          },
          counts,
        });
        return;
      }

      // ---------------------------------------------------------------
      // INSTITUTION BRANDING & LOGO UPLOAD
      // ---------------------------------------------------------------
      case 'branding': {
        const r = await db.query(
          `SELECT setting_key, setting_value FROM app_settings WHERE setting_key IN ('institution_name', 'institution_logo_url', 'institution_logo_mime')`
        );
        const map: Record<string, string> = {};
        for (const row of r.rows) {
          map[String(row.setting_key)] = String(row.setting_value || '');
        }
        const rawLogo = map.institution_logo_url || '';
        let logoUrl = '';
        if (rawLogo.startsWith(NEON_S3_PREFIX)) {
          const key = rawLogo.slice(NEON_S3_PREFIX.length);
          const v = crypto.createHash('md5').update(key).digest('hex').slice(0, 8);
          logoUrl = `/api/index?action=logo_file&v=${v}`;
        } else if (rawLogo) {
          logoUrl = rawLogo;
        }
        sendJson(res, {
          ok: true,
          branding: {
            institutionName: map.institution_name || 'EDU PANCASILA',
            logoUrl,
            logoMime: map.institution_logo_mime || '',
          },
        });
        return;
      }

      case 'logo_file': {
        const r = await db.query(
          `SELECT setting_key, setting_value FROM app_settings WHERE setting_key IN ('institution_logo_url', 'institution_logo_mime')`
        );
        const map: Record<string, string> = {};
        for (const row of r.rows) {
          map[String(row.setting_key)] = String(row.setting_value || '');
        }
        const rawLogo = map.institution_logo_url || '';
        if (!rawLogo) {
          sendError(res, 'Logo lembaga belum diunggah.', 404);
          return;
        }
        if (!rawLogo.startsWith(NEON_S3_PREFIX)) {
          res.statusCode = 302;
          res.setHeader('Location', rawLogo);
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.end();
          return;
        }
        const key = rawLogo.slice(NEON_S3_PREFIX.length);
        const mime = map.institution_logo_mime || 'image/png';
        const signedUrl = await getSignedUrl(
          getS3Client(),
          new GetObjectCommand({
            Bucket: STORAGE_BUCKET,
            Key: key,
            ResponseContentType: mime,
            ResponseContentDisposition: 'inline',
          }),
          { expiresIn: 3600 }
        );
        res.statusCode = 302;
        res.setHeader('Location', signedUrl);
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.end();
        return;
      }

      case 'branding_presign_upload': {
        if (!(await requireAdmin())) return;
        const body = await readJsonBody(req);
        const origName = String(body.fileName || 'logo.png').trim();
        const contentType = String(body.contentType || 'image/png').trim();
        const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
        if (!allowedTypes.includes(contentType)) {
          sendError(res, 'Format logo harus PNG, JPG, WebP, atau SVG.', 400);
          return;
        }
        const extMap: Record<string, string> = {
          'image/png': '.png',
          'image/jpeg': '.jpg',
          'image/webp': '.webp',
          'image/svg+xml': '.svg',
        };
        const ext = extMap[contentType] || '.png';
        const baseName = origName
          .replace(/\.[a-z0-9]+$/i, '')
          .replace(/[^a-zA-Z0-9._-]+/g, '_')
          .slice(0, 60) || 'logo';
        const key = `logos/${Date.now()}_${baseName}${ext}`;
        const uploadUrl = await getSignedUrl(
          getS3Client(),
          new PutObjectCommand({
            Bucket: STORAGE_BUCKET,
            Key: key,
            ContentType: contentType,
          }),
          { expiresIn: 600 }
        );
        sendJson(res, { ok: true, key, uploadUrl, contentType });
        return;
      }

      case 'branding_update': {
        if (!(await requireAdmin())) return;
        const body = await readJsonBody(req);
        const institutionName = String(body.institutionName ?? '').trim().slice(0, 100);
        const storageKey = String(body.storageKey || '').trim();
        const contentType = String(body.contentType || 'image/png').trim();

        const upsertSetting = async (k: string, v: string) => {
          await db.query(
            `INSERT INTO app_settings (setting_key, setting_value, updated_at)
             VALUES ($1, $2, NOW())
             ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`,
            [k, v]
          );
        };

        if (institutionName) {
          await upsertSetting('institution_name', institutionName);
        }
        if (storageKey) {
          // Hapus logo lama jika berbeda
          const oldRes = await db.query(
            `SELECT setting_value FROM app_settings WHERE setting_key = 'institution_logo_url' LIMIT 1`
          );
          const oldVal = String(oldRes.rows[0]?.setting_value || '');
          if (oldVal.startsWith(NEON_S3_PREFIX) && oldVal !== `${NEON_S3_PREFIX}${storageKey}` && isStorageConfigured()) {
            await getS3Client()
              .send(new DeleteObjectCommand({ Bucket: STORAGE_BUCKET, Key: oldVal.slice(NEON_S3_PREFIX.length) }))
              .catch(() => undefined);
          }
          await upsertSetting('institution_logo_url', `${NEON_S3_PREFIX}${storageKey}`);
          await upsertSetting('institution_logo_mime', contentType);
        }

        const r = await db.query(
          `SELECT setting_key, setting_value FROM app_settings WHERE setting_key IN ('institution_name', 'institution_logo_url', 'institution_logo_mime')`
        );
        const map: Record<string, string> = {};
        for (const row of r.rows) {
          map[String(row.setting_key)] = String(row.setting_value || '');
        }
        const rawLogo = map.institution_logo_url || '';
        const logoUrl = rawLogo.startsWith(NEON_S3_PREFIX)
          ? `/api/index?action=logo_file&v=${crypto.createHash('md5').update(rawLogo.slice(NEON_S3_PREFIX.length)).digest('hex').slice(0, 8)}`
          : rawLogo;

        sendJson(res, {
          ok: true,
          branding: {
            institutionName: map.institution_name || 'EDU PANCASILA',
            logoUrl,
            logoMime: map.institution_logo_mime || '',
          },
        });
        return;
      }

      case 'branding_upload': {
        if (!(await requireAdmin())) return;
        const body = await readJsonBody(req);
        const base64Data = String(body.fileBase64 || '').trim();
        const contentType = String(body.contentType || 'image/png').trim();
        const origName = String(body.fileName || 'logo.png').trim();
        const institutionName = String(body.institutionName ?? '').trim().slice(0, 100);
        if (!base64Data) {
          sendError(res, 'Data file logo tidak ditemukan.', 400);
          return;
        }
        const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
        if (!allowedTypes.includes(contentType)) {
          sendError(res, 'Format logo harus PNG, JPG, WebP, atau SVG.', 400);
          return;
        }
        const extMap: Record<string, string> = {
          'image/png': '.png',
          'image/jpeg': '.jpg',
          'image/webp': '.webp',
          'image/svg+xml': '.svg',
        };
        const ext = extMap[contentType] || '.png';
        const baseName = origName
          .replace(/\.[a-z0-9]+$/i, '')
          .replace(/[^a-zA-Z0-9._-]+/g, '_')
          .slice(0, 60) || 'logo';
        const key = `logos/${Date.now()}_${baseName}${ext}`;
        const buffer = Buffer.from(base64Data, 'base64');
        await getS3Client().send(
          new PutObjectCommand({
            Bucket: STORAGE_BUCKET,
            Key: key,
            Body: buffer,
            ContentType: contentType,
          })
        );

        const oldRes = await db.query(
          `SELECT setting_value FROM app_settings WHERE setting_key = 'institution_logo_url' LIMIT 1`
        );
        const oldVal = String(oldRes.rows[0]?.setting_value || '');
        if (oldVal.startsWith(NEON_S3_PREFIX) && isStorageConfigured()) {
          await getS3Client()
            .send(new DeleteObjectCommand({ Bucket: STORAGE_BUCKET, Key: oldVal.slice(NEON_S3_PREFIX.length) }))
            .catch(() => undefined);
        }

        const upsertSetting = async (k: string, v: string) => {
          await db.query(
            `INSERT INTO app_settings (setting_key, setting_value, updated_at)
             VALUES ($1, $2, NOW())
             ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`,
            [k, v]
          );
        };
        await upsertSetting('institution_logo_url', `${NEON_S3_PREFIX}${key}`);
        await upsertSetting('institution_logo_mime', contentType);
        if (institutionName) {
          await upsertSetting('institution_name', institutionName);
        }
        const v = crypto.createHash('md5').update(key).digest('hex').slice(0, 8);
        sendJson(res, {
          ok: true,
          branding: {
            institutionName: institutionName || 'EDU PANCASILA',
            logoUrl: `/api/index?action=logo_file&v=${v}`,
            logoMime: contentType,
          },
        });
        return;
      }

      case 'branding_reset_logo': {
        if (!(await requireAdmin())) return;
        const oldRes = await db.query(
          `SELECT setting_value FROM app_settings WHERE setting_key = 'institution_logo_url' LIMIT 1`
        );
        const oldVal = String(oldRes.rows[0]?.setting_value || '');
        if (oldVal.startsWith(NEON_S3_PREFIX) && isStorageConfigured()) {
          await getS3Client()
            .send(new DeleteObjectCommand({ Bucket: STORAGE_BUCKET, Key: oldVal.slice(NEON_S3_PREFIX.length) }))
            .catch(() => undefined);
        }
        await db.query(`DELETE FROM app_settings WHERE setting_key IN ('institution_logo_url', 'institution_logo_mime')`);
        const nameRes = await db.query(
          `SELECT setting_value FROM app_settings WHERE setting_key = 'institution_name' LIMIT 1`
        );
        sendJson(res, {
          ok: true,
          branding: {
            institutionName: String(nameRes.rows[0]?.setting_value || 'EDU PANCASILA'),
            logoUrl: '',
            logoMime: '',
          },
        });
        return;
      }

      // ---------------------------------------------------------------
      // STUDENT AUTH
      // ---------------------------------------------------------------
      case 'student_login_name': {
        const body = await readJsonBody(req);
        const cleanName = String(body.name || '').trim().replace(/\s+/g, ' ');
        const cleanClass = String(body.className || 'V').trim() || 'V';
        if (cleanName.length < 2) {
          sendError(res, 'Masukkan nama lengkap minimal 2 huruf.', 400);
          return;
        }
        const normName = normalizeStudentName(cleanName);
        const studentId = buildStudentId(cleanName, cleanClass);

        const existingRes = await db.query(
          `SELECT * FROM students WHERE normalized_name = $1 AND class_name = $2 LIMIT 1`,
          [normName, cleanClass]
        );
        if (existingRes.rows[0]) {
          const ex = existingRes.rows[0];
          sendError(
            res,
            `Nama "${ex.name}" (Kelas ${ex.class_name}) sudah terdaftar. Gunakan tab "Masuk Pakai Kode" dan masukkan Kode Siswa Unik agar terhubung ke profil yang sama.`,
            409,
            'STUDENT_EXISTS_USE_CODE'
          );
          return;
        }

        const code = await generateUniqueStudentCode(db);
        await db.query(
          `INSERT INTO students (id, student_code, name, normalized_name, class_name) VALUES ($1, $2, $3, $4, $5)`,
          [studentId, code, cleanName.slice(0, 100), normName, cleanClass.slice(0, 20)]
        );
        sendJson(res, {
          ok: true,
          session: {
            studentId,
            studentCode: code,
            name: cleanName.slice(0, 100),
            className: cleanClass.slice(0, 20),
            authUid: studentId,
            mode: 'mysql',
          },
        });
        return;
      }

      case 'student_login_code': {
        const body = await readJsonBody(req);
        let code = String(body.code || '').trim().toUpperCase();
        if (!code) {
          sendError(res, 'Masukkan Kode Siswa Unik Anda (contoh: EP-7M4K2P).', 400);
          return;
        }
        if (!code.startsWith('EP-')) code = `EP-${code.replace(/^-+/, '')}`;
        const stRes = await db.query(`SELECT * FROM students WHERE student_code = $1 LIMIT 1`, [code]);
        const student = stRes.rows[0];
        if (!student) {
          sendError(res, `Kode Siswa "${code}" tidak ditemukan. Periksa kembali huruf/angka atau tanyakan ke Guru.`, 404);
          return;
        }
        sendJson(res, {
          ok: true,
          session: {
            studentId: String(student.id),
            studentCode: String(student.student_code),
            name: String(student.name),
            className: String(student.class_name),
            authUid: String(student.id),
            mode: 'mysql',
          },
        });
        return;
      }

      case 'student_logout':
      case 'teacher_logout': {
        if (action === 'teacher_logout') {
          const user = await getAuthUser(db, req);
          if (user) {
            await db.query(`UPDATE users SET api_token = NULL WHERE uid = $1`, [user.uid]);
          }
        }
        sendJson(res, { ok: true });
        return;
      }

      // ---------------------------------------------------------------
      // TEACHER / ADMIN AUTH
      // ---------------------------------------------------------------
      case 'teacher_login': {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!email || !password) {
          sendError(res, 'Email dan password wajib diisi.', 400);
          return;
        }
        const uRes = await db.query<DbUserRow>(`SELECT * FROM users WHERE email = $1 LIMIT 1`, [email]);
        const user = uRes.rows[0];
        if (!user || !verifyPassword(password, user.password_hash || '')) {
          sendError(res, 'Email atau password guru tidak sesuai.', 401);
          return;
        }
        const token = crypto.randomBytes(32).toString('hex');
        await db.query(`UPDATE users SET api_token = $1, updated_at = NOW() WHERE uid = $2`, [token, user.uid]);
        sendJson(res, {
          ok: true,
          token,
          user: mapUser(user),
          status: user.role === 'admin' || user.role === 'teacher' ? 'approved' : 'pending',
        });
        return;
      }

      case 'teacher_register': {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const inviteCode = String(body.inviteCode || '').trim().toUpperCase();

        if (name.length < 2) {
          sendError(res, 'Masukkan nama lengkap guru minimal 2 huruf.', 400);
          return;
        }
        if (!email.includes('@')) {
          sendError(res, 'Format alamat email tidak valid.', 400);
          return;
        }
        if (password.length < 6) {
          sendError(res, 'Kata sandi minimal terdiri dari 6 karakter.', 400);
          return;
        }

        const existsRes = await db.query(`SELECT uid FROM users WHERE email = $1 LIMIT 1`, [email]);
        if (existsRes.rows[0]) {
          sendError(res, 'Email ini sudah terdaftar. Silakan login lewat form Login.', 409, 'EMAIL_EXISTS');
          return;
        }

        const uid = generateId('teacher');
        const token = crypto.randomBytes(32).toString('hex');
        let role: 'teacher' | 'pending' = 'pending';
        let appliedInvite: string | null = null;
        let inviteError: string | null = null;

        if (inviteCode) {
          const invRes = await db.query(`SELECT * FROM teacher_invites WHERE code = $1 LIMIT 1`, [inviteCode]);
          const inv = invRes.rows[0];
          if (!inv) inviteError = `Kode Undangan Guru "${inviteCode}" tidak ditemukan.`;
          else if (!inv.is_active) inviteError = `Kode Undangan Guru "${inviteCode}" sudah dinonaktifkan.`;
          else if (Number(inv.used_count) >= Number(inv.max_uses)) {
            inviteError = `Kode Undangan Guru "${inviteCode}" sudah mencapai batas pemakaian.`;
          } else {
            role = 'teacher';
            appliedInvite = inviteCode;
            await db.query(
              `UPDATE teacher_invites SET used_count = used_count + 1, last_used_by_uid = $1, updated_at = NOW() WHERE code = $2`,
              [uid, inviteCode]
            );
          }
        }

        await db.query(
          `INSERT INTO users (uid, name, email, password_hash, role, invite_code, api_token) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [uid, name.slice(0, 120), email.slice(0, 160), hashPassword(password), role, appliedInvite, token]
        );

        if (role !== 'teacher') {
          await db.query(
            `INSERT INTO teacher_requests (uid, name, email, status) VALUES ($1, $2, $3, 'pending')
             ON CONFLICT (uid) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, status = 'pending', updated_at = NOW()`,
            [uid, name.slice(0, 120), email.slice(0, 160)]
          );
        }

        const freshRes = await db.query<DbUserRow>(
          `SELECT uid, name, email, role, invite_code, created_at, updated_at FROM users WHERE uid = $1`,
          [uid]
        );
        sendJson(res, {
          ok: true,
          token,
          user: mapUser(freshRes.rows[0]),
          status: role === 'teacher' ? 'approved' : 'pending',
          inviteApplied: appliedInvite !== null,
          inviteError,
        });
        return;
      }

      case 'teacher_me': {
        const user = await getAuthUser(db, req);
        sendJson(res, { ok: true, user: user ? mapUser(user) : null });
        return;
      }

      case 'teacher_activate_invite': {
        const user = await getAuthUser(db, req);
        if (!user) return sendError(res, 'Silakan login terlebih dahulu.', 401);
        const body = await readJsonBody(req);
        const code = String(body.code || '').trim().toUpperCase();
        const invRes = await db.query(`SELECT * FROM teacher_invites WHERE code = $1 LIMIT 1`, [code]);
        const inv = invRes.rows[0];
        if (!inv) return sendError(res, `Kode Undangan Guru "${code}" tidak ditemukan.`, 404);
        if (!inv.is_active) return sendError(res, `Kode Undangan Guru "${code}" sudah dinonaktifkan.`, 400);
        if (Number(inv.used_count) >= Number(inv.max_uses)) {
          return sendError(res, `Kode Undangan Guru "${code}" sudah mencapai batas pemakaian.`, 400);
        }
        const newName = String(body.name || '').trim() || user.name;
        await db.query(
          `UPDATE teacher_invites SET used_count = used_count + 1, last_used_by_uid = $1, updated_at = NOW() WHERE code = $2`,
          [user.uid, code]
        );
        await db.query(
          `UPDATE users SET role = 'teacher', name = $1, invite_code = $2, updated_at = NOW() WHERE uid = $3`,
          [newName.slice(0, 120), code, user.uid]
        );
        await db.query(`UPDATE teacher_requests SET status = 'approved', updated_at = NOW() WHERE uid = $1`, [user.uid]);
        const freshRes = await db.query<DbUserRow>(
          `SELECT uid, name, email, role, invite_code, created_at, updated_at FROM users WHERE uid = $1`,
          [user.uid]
        );
        sendJson(res, { ok: true, user: mapUser(freshRes.rows[0]) });
        return;
      }

      case 'teacher_request_access': {
        const user = await getAuthUser(db, req);
        if (!user) return sendError(res, 'Silakan login terlebih dahulu.', 401);
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim() || user.name;
        await db.query(
          `INSERT INTO teacher_requests (uid, name, email, status) VALUES ($1, $2, $3, 'pending')
           ON CONFLICT (uid) DO UPDATE SET name = EXCLUDED.name, status = 'pending', updated_at = NOW()`,
          [user.uid, name.slice(0, 120), user.email]
        );
        sendJson(res, { ok: true });
        return;
      }

      case 'my_teacher_request': {
        const user = await getAuthUser(db, req);
        if (!user) return sendJson(res, { ok: true, request: null });
        const r = await db.query(`SELECT * FROM teacher_requests WHERE uid = $1 LIMIT 1`, [user.uid]);
        sendJson(res, { ok: true, request: r.rows[0] ? mapRequest(r.rows[0]) : null });
        return;
      }

      case 'admin_update_credentials': {
        const admin = await requireAdmin();
        if (!admin) return;
        const body = await readJsonBody(req);
        const currentPassword = String(body.currentPassword || '');
        const newName = String(body.newName || '').trim();
        const newEmail = String(body.newEmail || '').trim().toLowerCase();
        const newPassword = String(body.newPassword || '');
        if (!currentPassword) return sendError(res, 'Masukkan password admin saat ini untuk konfirmasi perubahan.', 400);

        const fullRes = await db.query<DbUserRow>(`SELECT * FROM users WHERE uid = $1 LIMIT 1`, [admin.uid]);
        const fullAdmin = fullRes.rows[0];
        if (!fullAdmin || !verifyPassword(currentPassword, fullAdmin.password_hash || '')) {
          return sendError(res, 'Password admin saat ini tidak sesuai.', 401);
        }

        const targetName = (newName || fullAdmin.name).slice(0, 120);
        const targetEmail = (newEmail || fullAdmin.email).slice(0, 160);
        if (!targetEmail.includes('@')) return sendError(res, 'Format email admin baru tidak valid.', 400);

        if (targetEmail !== fullAdmin.email) {
          const chk = await db.query(`SELECT uid FROM users WHERE email = $1 AND uid <> $2`, [targetEmail, admin.uid]);
          if (chk.rows[0]) return sendError(res, 'Email tersebut sudah digunakan oleh akun lain.', 409);
        }

        if (newPassword) {
          if (newPassword.length < 6) return sendError(res, 'Password baru minimal harus terdiri dari 6 karakter.', 400);
          await db.query(
            `UPDATE users SET name = $1, email = $2, password_hash = $3, updated_at = NOW() WHERE uid = $4`,
            [targetName, targetEmail, hashPassword(newPassword), admin.uid]
          );
        } else {
          await db.query(`UPDATE users SET name = $1, email = $2, updated_at = NOW() WHERE uid = $3`, [
            targetName,
            targetEmail,
            admin.uid,
          ]);
        }
        const freshRes = await db.query<DbUserRow>(
          `SELECT uid, name, email, role, invite_code, created_at, updated_at FROM users WHERE uid = $1`,
          [admin.uid]
        );
        sendJson(res, { ok: true, user: mapUser(freshRes.rows[0]) });
        return;
      }

      case 'teacher_update_self': {
        const teacher = await requireTeacher();
        if (!teacher) return;
        const body = await readJsonBody(req);
        const currentPassword = String(body.currentPassword || '');
        const newName = String(body.newName || '').trim();
        const newPassword = String(body.newPassword || '');
        const fullRes = await db.query<DbUserRow>(`SELECT * FROM users WHERE uid = $1 LIMIT 1`, [teacher.uid]);
        const fullUser = fullRes.rows[0];
        if (!fullUser) return sendError(res, 'Akun tidak ditemukan.', 404);
        const targetName = (newName || fullUser.name).slice(0, 120);
        if (newPassword) {
          if (!currentPassword || !verifyPassword(currentPassword, fullUser.password_hash || '')) {
            return sendError(res, 'Password saat ini tidak sesuai.', 401);
          }
          if (newPassword.length < 6) return sendError(res, 'Password baru minimal 6 karakter.', 400);
          await db.query(`UPDATE users SET name = $1, password_hash = $2, updated_at = NOW() WHERE uid = $3`, [
            targetName,
            hashPassword(newPassword),
            teacher.uid,
          ]);
        } else {
          await db.query(`UPDATE users SET name = $1, updated_at = NOW() WHERE uid = $2`, [targetName, teacher.uid]);
        }
        const freshRes = await db.query<DbUserRow>(
          `SELECT uid, name, email, role, invite_code, created_at, updated_at FROM users WHERE uid = $1`,
          [teacher.uid]
        );
        sendJson(res, { ok: true, user: mapUser(freshRes.rows[0]) });
        return;
      }

      // ---------------------------------------------------------------
      // ADMIN-ONLY TEACHER MANAGEMENT
      // ---------------------------------------------------------------
      case 'teacher_invites': {
        if (!(await requireAdmin())) return;
        const r = await db.query(`SELECT * FROM teacher_invites ORDER BY created_at DESC`);
        sendJson(res, { ok: true, items: r.rows.map(mapInvite) });
        return;
      }

      case 'teacher_invite_create': {
        const admin = await requireAdmin();
        if (!admin) return;
        const body = await readJsonBody(req);
        const label = String(body.label || 'Guru Kelas V').trim().slice(0, 100) || 'Guru Kelas V';
        const maxUses = Math.max(1, Math.min(100, Number(body.maxUses || 5)));
        const code = generateCode('GURU', 6);
        await db.query(
          `INSERT INTO teacher_invites (code, label, created_by_uid, is_active, max_uses, used_count) VALUES ($1, $2, $3, TRUE, $4, 0)`,
          [code, label, admin.uid, maxUses]
        );
        const r = await db.query(`SELECT * FROM teacher_invites WHERE code = $1`, [code]);
        sendJson(res, { ok: true, item: mapInvite(r.rows[0]) });
        return;
      }

      case 'teacher_invite_toggle': {
        if (!(await requireAdmin())) return;
        const body = await readJsonBody(req);
        await db.query(`UPDATE teacher_invites SET is_active = $1, updated_at = NOW() WHERE code = $2`, [
          Boolean(body.isActive),
          String(body.code || '').trim().toUpperCase(),
        ]);
        sendJson(res, { ok: true });
        return;
      }

      case 'teacher_invite_delete': {
        if (!(await requireAdmin())) return;
        const body = await readJsonBody(req);
        await db.query(`DELETE FROM teacher_invites WHERE code = $1`, [
          String(body.code || '').trim().toUpperCase(),
        ]);
        sendJson(res, { ok: true });
        return;
      }

      case 'teacher_requests': {
        if (!(await requireAdmin())) return;
        const r = await db.query(`SELECT * FROM teacher_requests ORDER BY updated_at DESC`);
        sendJson(res, { ok: true, items: r.rows.map(mapRequest) });
        return;
      }

      case 'teacher_request_approve': {
        const admin = await requireAdmin();
        if (!admin) return;
        const body = await readJsonBody(req);
        const uid = String(body.uid || '').trim();
        await db.query(`UPDATE teacher_requests SET status = 'approved', reviewed_by_uid = $1, updated_at = NOW() WHERE uid = $2`, [
          admin.uid,
          uid,
        ]);
        await db.query(`UPDATE users SET role = 'teacher', updated_at = NOW() WHERE uid = $1`, [uid]);
        sendJson(res, { ok: true });
        return;
      }

      case 'teacher_request_reject': {
        const admin = await requireAdmin();
        if (!admin) return;
        const body = await readJsonBody(req);
        await db.query(`UPDATE teacher_requests SET status = 'rejected', reviewed_by_uid = $1, updated_at = NOW() WHERE uid = $2`, [
          admin.uid,
          String(body.uid || '').trim(),
        ]);
        sendJson(res, { ok: true });
        return;
      }

      case 'teacher_accounts': {
        if (!(await requireAdmin())) return;
        const r = await db.query(
          `SELECT uid, name, email, role, invite_code, created_at, updated_at
           FROM users WHERE role IN ('admin', 'teacher')
           ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at ASC`
        );
        sendJson(res, { ok: true, items: r.rows.map((row) => mapUser(row as DbUserRow)) });
        return;
      }

      // ---------------------------------------------------------------
      // SEED CURRICULUM
      // ---------------------------------------------------------------
      case 'seed_curriculum': {
        const teacher = await requireTeacher();
        if (!teacher) return;
        const body = await readJsonBody(req);
        const force = Boolean(body.force);
        const materials = Array.isArray(body.materials) ? body.materials : [];
        const book = body.book && typeof body.book === 'object' ? (body.book as Record<string, unknown>) : null;
        const quiz = body.quiz && typeof body.quiz === 'object' ? (body.quiz as Record<string, unknown>) : null;
        const questions = Array.isArray(body.questions) ? body.questions : [];

        const mCnt = Number((await db.query(`SELECT COUNT(*)::int AS cnt FROM materials`)).rows[0]?.cnt || 0);
        if ((force || mCnt === 0) && materials.length > 0) {
          for (const raw of materials) {
            const m = raw as Record<string, unknown>;
            await db.query(
              `INSERT INTO materials (id, title, description, content, chapter, image_url, book_page, status, sort_order)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
               ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description,
               content=EXCLUDED.content, chapter=EXCLUDED.chapter, book_page=EXCLUDED.book_page,
               status=EXCLUDED.status, sort_order=EXCLUDED.sort_order, updated_at=NOW()`,
              [
                String(m.id),
                String(m.title),
                String(m.description || ''),
                String(m.content || ''),
                String(m.chapter || ''),
                m.imageUrl ? String(m.imageUrl) : null,
                typeof m.bookPage === 'number' ? m.bookPage : null,
                String(m.status || 'published'),
                Number(m.order || 1),
              ]
            );
          }
        }

        const bCnt = Number((await db.query(`SELECT COUNT(*)::int AS cnt FROM books`)).rows[0]?.cnt || 0);
        if ((force || bCnt === 0) && book) {
          await db.query(
            `INSERT INTO books (id, title, description, file_name, file_url, total_pages, is_active, uploaded_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
             ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description,
             file_name=EXCLUDED.file_name, file_url=EXCLUDED.file_url, total_pages=EXCLUDED.total_pages,
             is_active=EXCLUDED.is_active, updated_at=NOW()`,
            [
              String(book.id),
              String(book.title),
              String(book.description || ''),
              String(book.fileName),
              String(book.fileUrl),
              Number(book.totalPages || 192),
              Boolean(book.isActive),
              teacher.uid,
            ]
          );
        }

        const qzCnt = Number((await db.query(`SELECT COUNT(*)::int AS cnt FROM quizzes`)).rows[0]?.cnt || 0);
        if ((force || qzCnt === 0) && quiz) {
          await db.query(
            `INSERT INTO quizzes (id, title, description, question_ids, question_count, points_per_question, max_score, difficulty, is_active)
             VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9)
             ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description, is_active=EXCLUDED.is_active, updated_at=NOW()`,
            [
              String(quiz.id),
              String(quiz.title),
              String(quiz.description || ''),
              JSON.stringify(quiz.questionIds || []),
              Number(quiz.questionCount || 0),
              Number(quiz.pointsPerQuestion || 18),
              Number(quiz.maxScore || 0),
              String(quiz.difficulty || 'semua'),
              Boolean(quiz.isActive),
            ]
          );
        }

        const qsCnt = Number((await db.query(`SELECT COUNT(*)::int AS cnt FROM questions`)).rows[0]?.cnt || 0);
        if ((force || qsCnt === 0) && questions.length > 0) {
          for (const raw of questions) {
            const q = raw as Record<string, unknown>;
            await db.query(
              `INSERT INTO questions (id, quiz_id, question, option_a, option_b, option_c, option_d, correct_option, points, sort_order, is_published, difficulty, chapter, explanation)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
               ON CONFLICT (id) DO UPDATE SET question=EXCLUDED.question, option_a=EXCLUDED.option_a,
               option_b=EXCLUDED.option_b, option_c=EXCLUDED.option_c, option_d=EXCLUDED.option_d,
               correct_option=EXCLUDED.correct_option, points=EXCLUDED.points, sort_order=EXCLUDED.sort_order,
               is_published=EXCLUDED.is_published, difficulty=EXCLUDED.difficulty, chapter=EXCLUDED.chapter,
               explanation=EXCLUDED.explanation, updated_at=NOW()`,
              [
                String(q.id),
                String(q.quizId),
                String(q.question),
                String(q.optionA),
                String(q.optionB),
                String(q.optionC),
                String(q.optionD),
                String(q.correctOption),
                Number(q.points || 18),
                Number(q.order || 1),
                Boolean(q.isPublished),
                String(q.difficulty || 'sedang'),
                String(q.chapter || ''),
                String(q.explanation || ''),
              ]
            );
          }
          if (quiz) await recalculateQuizMetrics(db, String(quiz.id));
        }

        sendJson(res, { ok: true });
        return;
      }

      // ---------------------------------------------------------------
      // READ ENDPOINTS
      // ---------------------------------------------------------------
      case 'materials': {
        const all = url.searchParams.get('all') === '1';
        const r = await db.query(
          all
            ? `SELECT * FROM materials ORDER BY sort_order ASC, created_at ASC`
            : `SELECT * FROM materials WHERE status = 'published' ORDER BY sort_order ASC, created_at ASC`
        );
        sendJson(res, { ok: true, items: r.rows.map(mapMaterial) });
        return;
      }

      case 'books': {
        const all = url.searchParams.get('all') === '1';
        const r = await db.query(
          all
            ? `SELECT * FROM books ORDER BY created_at DESC`
            : `SELECT * FROM books WHERE is_active = TRUE ORDER BY created_at DESC`
        );
        const canSign = isStorageConfigured();
        const items = await Promise.all(
          r.rows.map(async (row) => {
            const rawUrl = String(row.file_url || '');
            let directUrl: string | undefined;
            if (canSign && rawUrl.startsWith(NEON_S3_PREFIX)) {
              const key = rawUrl.slice(NEON_S3_PREFIX.length);
              directUrl = await presignBookGetUrl(key, String(row.file_name || 'buku.pdf')).catch(
                () => undefined
              );
            }
            return mapBook(row, directUrl);
          })
        );
        sendJson(res, { ok: true, items });
        return;
      }

      case 'quizzes': {
        const all = url.searchParams.get('all') === '1';
        const r = await db.query(
          all
            ? `SELECT * FROM quizzes ORDER BY created_at DESC`
            : `SELECT * FROM quizzes WHERE is_active = TRUE ORDER BY created_at DESC`
        );
        sendJson(res, { ok: true, items: r.rows.map(mapQuiz) });
        return;
      }

      case 'questions': {
        const all = url.searchParams.get('all') === '1';
        const r = await db.query(
          all
            ? `SELECT * FROM questions ORDER BY sort_order ASC, created_at ASC`
            : `SELECT * FROM questions WHERE is_published = TRUE ORDER BY sort_order ASC, created_at ASC`
        );
        sendJson(res, { ok: true, items: r.rows.map(mapQuestion) });
        return;
      }

      case 'students': {
        const r = await db.query(`SELECT * FROM students ORDER BY best_score DESC, average_score DESC, name ASC`);
        sendJson(res, { ok: true, items: r.rows.map(mapStudent) });
        return;
      }

      case 'student_profile': {
        const studentId = (url.searchParams.get('studentId') || '').trim();
        if (!studentId) return sendJson(res, { ok: true, item: null });
        const r = await db.query(`SELECT * FROM students WHERE id = $1 LIMIT 1`, [studentId]);
        sendJson(res, { ok: true, item: r.rows[0] ? mapStudent(r.rows[0]) : null });
        return;
      }

      case 'results': {
        const all = url.searchParams.get('all') === '1';
        const studentId = (url.searchParams.get('studentId') || '').trim();
        const r = all
          ? await db.query(`SELECT * FROM results ORDER BY created_at DESC`)
          : studentId
            ? await db.query(`SELECT * FROM results WHERE student_id = $1 ORDER BY created_at DESC`, [studentId])
            : { rows: [] };
        sendJson(res, { ok: true, items: r.rows.map(mapResult) });
        return;
      }

      case 'reflections': {
        const all = url.searchParams.get('all') === '1';
        const studentId = (url.searchParams.get('studentId') || '').trim();
        const r = all
          ? await db.query(`SELECT * FROM reflections ORDER BY created_at DESC`)
          : studentId
            ? await db.query(`SELECT * FROM reflections WHERE student_id = $1 ORDER BY created_at DESC`, [studentId])
            : { rows: [] };
        sendJson(res, { ok: true, items: r.rows.map(mapReflection) });
        return;
      }

      case 'reading_progress': {
        const studentId = (url.searchParams.get('studentId') || '').trim();
        if (!studentId) return sendJson(res, { ok: true, item: null });
        const r = await db.query(`SELECT * FROM reading_progress WHERE student_id = $1 LIMIT 1`, [studentId]);
        sendJson(res, { ok: true, item: r.rows[0] ? mapProgress(r.rows[0]) : null });
        return;
      }

      // ---------------------------------------------------------------
      // STUDENT WRITES
      // ---------------------------------------------------------------
      case 'save_quiz_attempt': {
        const body = await readJsonBody(req);
        const studentId = String(body.studentId || '').trim();
        const stRes = await db.query(`SELECT * FROM students WHERE id = $1 LIMIT 1`, [studentId]);
        const student = stRes.rows[0];
        if (!student) return sendError(res, 'Profil siswa tidak ditemukan.', 404);

        const resId = String(body.id || '').trim() || generateId('res');
        await db.query(
          `INSERT INTO results (id, student_id, student_name, class_name, quiz_id, quiz_title, score, correct_count, wrong_count, total_questions, percentage, answers)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)`,
          [
            resId,
            studentId,
            String(student.name),
            String(student.class_name),
            String(body.quizId || ''),
            String(body.quizTitle || 'Kuis Pendidikan Pancasila').slice(0, 180),
            Number(body.score || 0),
            Number(body.correctCount || 0),
            Number(body.wrongCount || 0),
            Number(body.totalQuestions || 0),
            Number(body.percentage || 0),
            JSON.stringify(Array.isArray(body.answers) ? body.answers : []),
          ]
        );

        const aggRes = await db.query(
          `SELECT COUNT(*)::int AS cnt, COALESCE(MAX(score),0)::int AS best,
                  COALESCE(SUM(score),0)::int AS total, COALESCE(AVG(score),0)::float AS avg_score
           FROM results WHERE student_id = $1`,
          [studentId]
        );
        const s = aggRes.rows[0];
        await db.query(
          `UPDATE students SET best_score=$1, total_score=$2, average_score=$3, quiz_count=$4, updated_at=NOW() WHERE id=$5`,
          [s.best, s.total, Math.round(Number(s.avg_score) * 100) / 100, s.cnt, studentId]
        );
        const saved = await db.query(`SELECT * FROM results WHERE id = $1`, [resId]);
        sendJson(res, { ok: true, item: mapResult(saved.rows[0]) });
        return;
      }

      case 'save_reflection': {
        const body = await readJsonBody(req);
        const studentId = String(body.studentId || '').trim();
        const topic = String(body.topic || 'Refleksi Belajar').trim().slice(0, 150);
        const content = String(body.content || '').trim().slice(0, 2000);
        if (!studentId || !content) return sendError(res, 'Isi refleksi wajib diisi.', 400);
        const stRes = await db.query(`SELECT name, class_name FROM students WHERE id = $1 LIMIT 1`, [studentId]);
        const student = stRes.rows[0];
        if (!student) return sendError(res, 'Profil siswa tidak ditemukan.', 404);
        const refId = generateId('ref');
        await db.query(
          `INSERT INTO reflections (id, student_id, student_name, class_name, topic, content) VALUES ($1,$2,$3,$4,$5,$6)`,
          [refId, studentId, String(student.name), String(student.class_name), topic, content]
        );
        const saved = await db.query(`SELECT * FROM reflections WHERE id = $1`, [refId]);
        sendJson(res, { ok: true, item: mapReflection(saved.rows[0]) });
        return;
      }

      case 'save_reading_progress': {
        const body = await readJsonBody(req);
        const studentId = String(body.studentId || '').trim();
        if (!studentId) return sendError(res, 'studentId wajib diisi.', 400);
        const bookId = String(body.bookId || 'buku-pendidikan-pancasila-kelas-5').trim();
        const lastPage = Math.max(1, Number(body.lastPage || 1));
        const totalPages = Math.max(1, Number(body.totalPages || 192));
        const completedIds = Array.isArray(body.completedMaterialIds)
          ? [...new Set(body.completedMaterialIds)].slice(0, 100)
          : [];
        await db.query(
          `INSERT INTO reading_progress (id, student_id, book_id, last_page, total_pages, completed_material_ids)
           VALUES ($1,$2,$3,$4,$5,$6::jsonb)
           ON CONFLICT (student_id) DO UPDATE SET book_id=EXCLUDED.book_id, last_page=EXCLUDED.last_page,
           total_pages=EXCLUDED.total_pages, completed_material_ids=EXCLUDED.completed_material_ids, updated_at=NOW()`,
          [studentId, studentId, bookId, lastPage, totalPages, JSON.stringify(completedIds)]
        );
        const saved = await db.query(`SELECT * FROM reading_progress WHERE student_id = $1`, [studentId]);
        sendJson(res, { ok: true, item: mapProgress(saved.rows[0]) });
        return;
      }

      // ---------------------------------------------------------------
      // TEACHER / ADMIN CRUD
      // ---------------------------------------------------------------
      case 'student_upsert': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim().replace(/\s+/g, ' ');
        const className = String(body.className || 'V').trim() || 'V';
        if (name.length < 2) return sendError(res, 'Nama siswa minimal 2 huruf.', 400);
        const id = String(body.id || '').trim() || buildStudentId(name, className);
        const normName = normalizeStudentName(name);
        const existing = await db.query(`SELECT student_code FROM students WHERE id = $1`, [id]);
        if (existing.rows[0]) {
          await db.query(`UPDATE students SET name=$1, normalized_name=$2, class_name=$3, updated_at=NOW() WHERE id=$4`, [
            name.slice(0, 100),
            normName,
            className.slice(0, 20),
            id,
          ]);
        } else {
          const code = await generateUniqueStudentCode(db);
          await db.query(
            `INSERT INTO students (id, student_code, name, normalized_name, class_name) VALUES ($1,$2,$3,$4,$5)`,
            [id, code, name.slice(0, 100), normName, className.slice(0, 20)]
          );
        }
        const saved = await db.query(`SELECT * FROM students WHERE id = $1`, [id]);
        sendJson(res, { ok: true, item: mapStudent(saved.rows[0]) });
        return;
      }

      case 'student_delete': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        const id = String(body.studentId || '').trim();
        const rDel = await db.query(`DELETE FROM results WHERE student_id = $1`, [id]);
        const rfDel = await db.query(`DELETE FROM reflections WHERE student_id = $1`, [id]);
        await db.query(`DELETE FROM reading_progress WHERE student_id = $1`, [id]);
        await db.query(`DELETE FROM students WHERE id = $1`, [id]);
        sendJson(res, {
          ok: true,
          deletedResults: rDel.rowCount || 0,
          deletedReflections: rfDel.rowCount || 0,
        });
        return;
      }

      case 'material_upsert': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        const id = String(body.id || '').trim() || generateId('materi');
        await db.query(
          `INSERT INTO materials (id, title, description, content, chapter, image_url, book_page, status, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description,
           content=EXCLUDED.content, chapter=EXCLUDED.chapter, image_url=EXCLUDED.image_url,
           book_page=EXCLUDED.book_page, status=EXCLUDED.status, sort_order=EXCLUDED.sort_order, updated_at=NOW()`,
          [
            id,
            String(body.title || '').slice(0, 200),
            String(body.description || ''),
            String(body.content || ''),
            String(body.chapter || '').slice(0, 120),
            body.imageUrl ? String(body.imageUrl) : null,
            body.bookPage !== undefined && body.bookPage !== '' && body.bookPage !== null
              ? Number(body.bookPage)
              : null,
            String(body.status || 'published'),
            Number(body.order || 1),
          ]
        );
        const saved = await db.query(`SELECT * FROM materials WHERE id = $1`, [id]);
        sendJson(res, { ok: true, item: mapMaterial(saved.rows[0]) });
        return;
      }

      case 'material_delete': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        await db.query(`DELETE FROM materials WHERE id = $1`, [String(body.materialId || '')]);
        sendJson(res, { ok: true });
        return;
      }

      case 'book_file': {
        const bookId = (url.searchParams.get('id') || '').trim();
        if (!bookId) return sendError(res, 'Parameter id buku wajib diisi.', 400);
        const r = await db.query(`SELECT file_url, file_name FROM books WHERE id = $1 LIMIT 1`, [bookId]);
        const row = r.rows[0];
        if (!row) return sendError(res, 'Buku PDF tidak ditemukan.', 404);
        const rawUrl = String(row.file_url || '');
        if (!rawUrl.startsWith(NEON_S3_PREFIX)) {
          res.statusCode = 302;
          res.setHeader('Location', rawUrl);
          res.setHeader('Cache-Control', 'no-store');
          res.end();
          return;
        }
        const key = rawUrl.slice(NEON_S3_PREFIX.length);
        const signedUrl = await presignBookGetUrl(key, String(row.file_name || 'buku.pdf'));
        res.statusCode = 302;
        res.setHeader('Location', signedUrl);
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'no-store');
        res.end();
        return;
      }

      case 'book_presign_upload': {
        const teacher = await requireTeacher();
        if (!teacher) return;
        const body = await readJsonBody(req);
        const origName = String(body.fileName || 'buku.pdf').trim();
        const ext = origName.toLowerCase().endsWith('.pdf') ? '.pdf' : '.pdf';
        const baseName = origName
          .replace(/\.pdf$/i, '')
          .replace(/[^a-zA-Z0-9._-]+/g, '_')
          .slice(0, 80) || 'buku';
        const bookId = String(body.id || '').trim() || generateId('buku');
        const key = `books/${Date.now()}_${baseName}${ext}`;
        const s3 = getS3Client();
        const uploadUrl = await getSignedUrl(
          s3,
          new PutObjectCommand({
            Bucket: STORAGE_BUCKET,
            Key: key,
            ContentType: 'application/pdf',
          }),
          { expiresIn: 900 }
        );
        sendJson(res, {
          ok: true,
          bookId,
          key,
          bucket: STORAGE_BUCKET,
          uploadUrl,
          fileName: origName,
        });
        return;
      }

      case 'book_upsert': {
        const teacher = await requireTeacher();
        if (!teacher) return;
        const body = await readJsonBody(req);
        const id = String(body.id || '').trim() || generateId('buku');
        const storageKey = String(body.storageKey || '').trim();
        const rawFileUrl = storageKey
          ? `${NEON_S3_PREFIX}${storageKey}`
          : String(body.fileUrl || '').trim();
        await db.query(
          `INSERT INTO books (id, title, description, file_name, file_url, total_pages, is_active, uploaded_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (id) DO UPDATE SET
             title=EXCLUDED.title,
             description=EXCLUDED.description,
             file_name=CASE WHEN EXCLUDED.file_name <> '' THEN EXCLUDED.file_name ELSE books.file_name END,
             file_url=CASE WHEN EXCLUDED.file_url <> '' THEN EXCLUDED.file_url ELSE books.file_url END,
             total_pages=EXCLUDED.total_pages,
             is_active=EXCLUDED.is_active,
             updated_at=NOW()`,
          [
            id,
            String(body.title || 'Buku PDF').slice(0, 200),
            String(body.description || ''),
            String(body.fileName || 'buku.pdf'),
            rawFileUrl,
            Math.max(1, Number(body.totalPages || 1)),
            Boolean(body.isActive),
            teacher.uid,
          ]
        );
        const saved = await db.query(`SELECT * FROM books WHERE id = $1`, [id]);
        sendJson(res, { ok: true, item: mapBook(saved.rows[0]) });
        return;
      }

      case 'book_upload': {
        const teacher = await requireTeacher();
        if (!teacher) return;
        const body = await readJsonBody(req);
        const base64Data = String(body.fileBase64 || '').trim();
        if (!base64Data) {
          sendError(res, 'Data file PDF tidak ditemukan.', 400);
          return;
        }
        const origName = String(body.fileName || 'buku.pdf').trim();
        const baseName = origName
          .replace(/\.pdf$/i, '')
          .replace(/[^a-zA-Z0-9._-]+/g, '_')
          .slice(0, 80) || 'buku';
        const bookId = String(body.id || '').trim() || generateId('buku');
        const key = `books/${Date.now()}_${baseName}.pdf`;
        const buffer = Buffer.from(base64Data, 'base64');
        const s3 = getS3Client();
        await s3.send(
          new PutObjectCommand({
            Bucket: STORAGE_BUCKET,
            Key: key,
            Body: buffer,
            ContentType: 'application/pdf',
          })
        );
        const storedUrl = `${NEON_S3_PREFIX}${key}`;
        await db.query(
          `INSERT INTO books (id, title, description, file_name, file_url, total_pages, is_active, uploaded_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (id) DO UPDATE SET
             title=EXCLUDED.title,
             description=EXCLUDED.description,
             file_name=EXCLUDED.file_name,
             file_url=EXCLUDED.file_url,
             total_pages=EXCLUDED.total_pages,
             is_active=EXCLUDED.is_active,
             updated_at=NOW()`,
          [
            bookId,
            String(body.title || origName).slice(0, 200),
            String(body.description || ''),
            origName,
            storedUrl,
            Math.max(1, Number(body.totalPages || 1)),
            Boolean(body.isActive),
            teacher.uid,
          ]
        );
        const saved = await db.query(`SELECT * FROM books WHERE id = $1`, [bookId]);
        sendJson(res, { ok: true, item: mapBook(saved.rows[0]) });
        return;
      }

      case 'book_toggle': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        await db.query(`UPDATE books SET is_active = $1, updated_at = NOW() WHERE id = $2`, [
          Boolean(body.isActive),
          String(body.bookId || ''),
        ]);
        sendJson(res, { ok: true });
        return;
      }

      case 'book_delete': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        const bookId = String(body.bookId || '');
        const existing = await db.query(`SELECT file_url FROM books WHERE id = $1 LIMIT 1`, [bookId]);
        const rawUrl = String(existing.rows[0]?.file_url || '');
        if (rawUrl.startsWith(NEON_S3_PREFIX) && isStorageConfigured()) {
          const key = rawUrl.slice(NEON_S3_PREFIX.length);
          await getS3Client()
            .send(new DeleteObjectCommand({ Bucket: STORAGE_BUCKET, Key: key }))
            .catch(() => undefined);
        }
        await db.query(`DELETE FROM books WHERE id = $1`, [bookId]);
        sendJson(res, { ok: true });
        return;
      }

      case 'question_upsert': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        const id = String(body.id || '').trim() || generateId('soal');
        const quizId = String(body.quizId || 'kuis-pendidikan-pancasila-kelas-5').trim();
        await db.query(
          `INSERT INTO questions (id, quiz_id, question, option_a, option_b, option_c, option_d, correct_option, points, sort_order, is_published, difficulty, chapter, explanation)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           ON CONFLICT (id) DO UPDATE SET quiz_id=EXCLUDED.quiz_id, question=EXCLUDED.question,
           option_a=EXCLUDED.option_a, option_b=EXCLUDED.option_b, option_c=EXCLUDED.option_c,
           option_d=EXCLUDED.option_d, correct_option=EXCLUDED.correct_option, points=EXCLUDED.points,
           sort_order=EXCLUDED.sort_order, is_published=EXCLUDED.is_published, difficulty=EXCLUDED.difficulty,
           chapter=EXCLUDED.chapter, explanation=EXCLUDED.explanation, updated_at=NOW()`,
          [
            id,
            quizId,
            String(body.question || ''),
            String(body.optionA || ''),
            String(body.optionB || ''),
            String(body.optionC || ''),
            String(body.optionD || ''),
            String(body.correctOption || 'A'),
            Number(body.points || 18),
            Number(body.order || 1),
            Boolean(body.isPublished),
            String(body.difficulty || 'sedang'),
            String(body.chapter || '').slice(0, 150),
            String(body.explanation || ''),
          ]
        );
        await recalculateQuizMetrics(db, quizId);
        const saved = await db.query(`SELECT * FROM questions WHERE id = $1`, [id]);
        sendJson(res, { ok: true, item: mapQuestion(saved.rows[0]) });
        return;
      }

      case 'question_toggle': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        const qId = String(body.questionId || '');
        const r = await db.query(
          `UPDATE questions SET is_published = $1, updated_at = NOW() WHERE id = $2 RETURNING quiz_id`,
          [Boolean(body.isPublished), qId]
        );
        if (r.rows[0]) await recalculateQuizMetrics(db, String(r.rows[0].quiz_id));
        sendJson(res, { ok: true });
        return;
      }

      case 'question_difficulty': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        await db.query(`UPDATE questions SET difficulty = $1, updated_at = NOW() WHERE id = $2`, [
          String(body.difficulty || 'sedang'),
          String(body.questionId || ''),
        ]);
        sendJson(res, { ok: true });
        return;
      }

      case 'questions_batch_save': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        const quizId = String(body.quizId || 'kuis-pendidikan-pancasila-kelas-5').trim();
        const drafts = Array.isArray(body.drafts) ? body.drafts : [];
        const points = Math.max(1, Number(body.points || 18));
        const publishImmediately = Boolean(body.publishImmediately);
        const startOrder = Number(body.startOrder || 1);
        const createdIds: string[] = [];

        for (let i = 0; i < drafts.length; i += 1) {
          const d = drafts[i] as Record<string, unknown>;
          const id = generateId('soal');
          await db.query(
            `INSERT INTO questions (id, quiz_id, question, option_a, option_b, option_c, option_d, correct_option, points, sort_order, is_published, difficulty, chapter, explanation)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
            [
              id,
              quizId,
              String(d.question || ''),
              String(d.optionA || ''),
              String(d.optionB || ''),
              String(d.optionC || ''),
              String(d.optionD || ''),
              String(d.correctOption || 'A'),
              points,
              startOrder + i,
              publishImmediately,
              String(d.difficulty || 'sedang'),
              String(d.chapter || '').slice(0, 150),
              String(d.explanation || ''),
            ]
          );
          createdIds.push(id);
        }
        await recalculateQuizMetrics(db, quizId);
        sendJson(res, { ok: true, createdCount: createdIds.length, createdIds });
        return;
      }

      case 'question_delete': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        const r = await db.query(`DELETE FROM questions WHERE id = $1 RETURNING quiz_id`, [
          String(body.questionId || ''),
        ]);
        if (r.rows[0]) await recalculateQuizMetrics(db, String(r.rows[0].quiz_id));
        sendJson(res, { ok: true });
        return;
      }

      case 'quiz_upsert': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        const id = String(body.id || '').trim() || generateId('kuis');
        const questionIds = Array.isArray(body.questionIds) ? body.questionIds : [];
        const ppq = Math.max(1, Number(body.pointsPerQuestion || 18));
        const maxScore = body.maxScore !== undefined ? Number(body.maxScore) : questionIds.length * ppq;
        await db.query(
          `INSERT INTO quizzes (id, title, description, question_ids, question_count, points_per_question, max_score, difficulty, is_active)
           VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9)
           ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description,
           question_ids=EXCLUDED.question_ids, question_count=EXCLUDED.question_count,
           points_per_question=EXCLUDED.points_per_question, max_score=EXCLUDED.max_score,
           difficulty=EXCLUDED.difficulty, is_active=EXCLUDED.is_active, updated_at=NOW()`,
          [
            id,
            String(body.title || '').slice(0, 180),
            String(body.description || ''),
            JSON.stringify(questionIds),
            questionIds.length,
            ppq,
            maxScore,
            String(body.difficulty || 'semua'),
            Boolean(body.isActive),
          ]
        );
        const saved = await db.query(`SELECT * FROM quizzes WHERE id = $1`, [id]);
        sendJson(res, { ok: true, item: mapQuiz(saved.rows[0]) });
        return;
      }

      case 'quiz_toggle': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        await db.query(`UPDATE quizzes SET is_active = $1, updated_at = NOW() WHERE id = $2`, [
          Boolean(body.isActive),
          String(body.quizId || ''),
        ]);
        sendJson(res, { ok: true });
        return;
      }

      case 'quiz_delete': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        await db.query(`DELETE FROM quizzes WHERE id = $1`, [String(body.quizId || '')]);
        sendJson(res, { ok: true });
        return;
      }

      case 'reflection_delete': {
        if (!(await requireTeacher())) return;
        const body = await readJsonBody(req);
        await db.query(`DELETE FROM reflections WHERE id = $1`, [String(body.reflectionId || '')]);
        sendJson(res, { ok: true });
        return;
      }

      default:
        sendError(res, `Endpoint API '${action}' tidak dikenal.`, 404, 'NOT_FOUND');
    }
  } catch (err) {
    sendError(
      res,
      err instanceof Error ? err.message : 'Terjadi kesalahan pada server Vercel.',
      500,
      'SERVER_ERROR'
    );
  }
}
