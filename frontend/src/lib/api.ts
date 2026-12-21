const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
const API_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, "");

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public errors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export async function ensureCsrfCookie(): Promise<void> {
  await fetch(`${API_ORIGIN}/sanctum/csrf-cookie`, {
    method: "GET",
    credentials: "include",
  });
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const method = (options.method ?? "GET").toUpperCase();

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    if (!getCookie("XSRF-TOKEN")) {
      await ensureCsrfCookie();
    }
  }

  const xsrf = getCookie("XSRF-TOKEN");

  const response = await fetch(`${API_BASE}${normalized}`, {
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(xsrf ? { "X-XSRF-TOKEN": xsrf } : {}),
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    let payload: {
      message?: string;
      code?: string;
      errors?: Record<string, string[]>;
    } = {};
    try {
      payload = await response.json();
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiError(
      response.status,
      payload.message ?? `HTTP ${response.status}`,
      payload.code,
      payload.errors,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  timezone_storage: string;
  timezone_display: string;
  currency: string;
  timestamp_utc: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  job_title: string | null;
  locale: "fr" | "en";
  is_active: boolean;
  roles: string[];
  permissions: string[];
  two_factor_enabled: boolean;
  two_factor_required: boolean;
  last_login_at: string | null;
  last_login_ip: string | null;
  is_locked: boolean;
  archive_reason: string | null;
  deleted_at: string | null;
  created_at: string | null;
}

export interface MeResponse {
  user: AuthUser;
  two_factor_verified: boolean;
  two_factor_setup_required: boolean;
  two_factor_required: boolean;
}

export interface RoleInfo {
  id: number;
  name: string;
  labels: { fr: string; en: string };
  two_factor_required: boolean;
  permissions: string[];
}

export interface AuditLogEntry {
  id: number;
  log_name: string;
  event: string | null;
  description: string;
  subject_type: string | null;
  subject_id: number | null;
  causer: { id: number; name: string; email: string } | null;
  role_name: string | null;
  ip_address: string | null;
  user_agent: string | null;
  properties: Record<string, unknown>;
  created_at: string | null;
}
