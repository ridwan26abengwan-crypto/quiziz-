// =====================================================================
// EduPancasila Quiz - HTTP Client untuk Backend PHP + MySQL (XAMPP)
// =====================================================================

const TEACHER_TOKEN_KEY = 'edu_pancasila_teacher_token_v1';

export const API_ENDPOINT =
  (import.meta.env.VITE_API_ENDPOINT as string | undefined) ||
  (import.meta.env.DEV ? '/api/index.php' : '/api/index');

export interface BackendHealthInfo {
  ok: boolean;
  backend: string;
  phpVersion: string;
  host: string;
  port: string;
  database: string;
  counts?: Record<string, number>;
  defaultAdminEmail?: string;
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(message: string, status = 400, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function getTeacherToken(): string {
  try {
    return localStorage.getItem(TEACHER_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setTeacherToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TEACHER_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TEACHER_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export async function apiGet<T = Record<string, unknown>>(
  action: string,
  params: Record<string, string | number | boolean | undefined> = {}
): Promise<T> {
  const qs = new URLSearchParams({ action });
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) {
      qs.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {};
  const token = getTeacherToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_ENDPOINT}?${qs.toString()}`, {
    method: 'GET',
    headers,
    cache: 'no-store',
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(
      'Server PHP tidak mengembalikan JSON yang valid. Pastikan Apache & MySQL di XAMPP sudah berjalan.',
      res.status,
      'INVALID_JSON'
    );
  }

  if (!res.ok || json.ok === false) {
    throw new ApiError(
      String(json.error || `Permintaan gagal (${res.status}).`),
      res.status,
      String(json.code || 'API_ERROR')
    );
  }

  return json as T;
}

export async function apiPost<T = Record<string, unknown>>(
  action: string,
  body: Record<string, unknown> = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getTeacherToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_ENDPOINT}?action=${encodeURIComponent(action)}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(
      'Server PHP tidak mengembalikan JSON yang valid. Pastikan Apache & MySQL di XAMPP sudah berjalan.',
      res.status,
      'INVALID_JSON'
    );
  }

  if (!res.ok || json.ok === false) {
    throw new ApiError(
      String(json.error || `Permintaan gagal (${res.status}).`),
      res.status,
      String(json.code || 'API_ERROR')
    );
  }

  return json as T;
}

export async function apiUpload<T = Record<string, unknown>>(
  action: string,
  formData: FormData
): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getTeacherToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_ENDPOINT}?action=${encodeURIComponent(action)}`, {
    method: 'POST',
    headers,
    body: formData,
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(
      'Gagal membaca respons unggah file dari server PHP.',
      res.status,
      'INVALID_JSON'
    );
  }

  if (!res.ok || json.ok === false) {
    throw new ApiError(
      String(json.error || `Unggah file gagal (${res.status}).`),
      res.status,
      String(json.code || 'UPLOAD_ERROR')
    );
  }

  return json as T;
}

export async function checkBackendHealth(): Promise<BackendHealthInfo | null> {
  try {
    return await apiGet<BackendHealthInfo>('health');
  } catch {
    return null;
  }
}

export const DATABASE_CONFIG_SUMMARY = {
  backend: import.meta.env.DEV ? 'PHP + MySQL (XAMPP)' : 'Vercel Serverless + PostgreSQL',
  database: import.meta.env.DEV ? 'edupancasila_db' : 'PostgreSQL (Neon / Supabase)',
  host: import.meta.env.DEV ? '127.0.0.1:3306' : 'Cloud (DATABASE_URL)',
  defaultAdminEmail: 'rdwanwannn@gmail.com',
};
