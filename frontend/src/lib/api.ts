const BASE: string = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
const TOKEN_KEY = "lc_token";

let token: string | null = null;
try {
  token = localStorage.getItem(TOKEN_KEY);
} catch {
  token = null;
}

let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

export function getToken() {
  return token;
}

export function setToken(next: string | null) {
  token = next;
  try {
    if (next) localStorage.setItem(TOKEN_KEY, next);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage can be blocked; the session then lasts until reload */
  }
}

export const SERVER_DOWN_MESSAGE =
  "Can't reach the Live Campus server. Make sure the backend is running, then try again.";

/**
 * True when the reply didn't come from our backend at all: the dev proxy or a gateway answers
 * 500, 502, 503 or 504 with no JSON body when the backend is stopped or still starting.
 */
export function isServerDown(status: number, body: unknown): boolean {
  const fromBackend = typeof body === "object" && body !== null && "code" in body;
  return !fromBackend && (status === 500 || status === 502 || status === 503 || status === 504);
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

interface Options {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Send the login token. Defaults to true when a token exists. */
  auth?: boolean;
}

export async function api<T>(path: string, { method = "GET", body, auth = true }: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK", SERVER_DOWN_MESSAGE);
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: unknown = undefined;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }

  if (!res.ok) {
    if (isServerDown(res.status, data)) throw new ApiError(res.status, "SERVER_DOWN", SERVER_DOWN_MESSAGE);
    const err = (data ?? {}) as { code?: string; message?: string; fields?: Record<string, string> };
    if (res.status === 401 && auth && token && onUnauthorized) onUnauthorized();
    throw new ApiError(
      res.status,
      err.code ?? "ERROR",
      err.message ?? (res.status === 401 ? "Please sign in to continue." : "Something went wrong. Try again."),
      err.fields,
    );
  }
  return data as T;
}

/** Sends a file as multipart form data, e.g. a photo upload. */
export async function apiUpload<T>(path: string, file: File, field = "file"): Promise<T> {
  const form = new FormData();
  form.append(field, file);
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(BASE + path, { method: "POST", headers, body: form });
  } catch {
    throw new ApiError(0, "NETWORK", SERVER_DOWN_MESSAGE);
  }
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  if (!res.ok) {
    if (isServerDown(res.status, data)) throw new ApiError(res.status, "SERVER_DOWN", SERVER_DOWN_MESSAGE);
    const err = (data ?? {}) as { code?: string; message?: string };
    throw new ApiError(res.status, err.code ?? "ERROR", err.message ?? "The upload didn't work. Try again.");
  }
  return data as T;
}

/** Full address of a file the API serves, such as a lost-and-found photo. */
export function fileUrl(path: string): string {
  return BASE + path;
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong. Try again.";
}

export function wsUrl(): string {
  const base = BASE || window.location.origin;
  return base.replace(/^http/, "ws") + "/ws";
}
