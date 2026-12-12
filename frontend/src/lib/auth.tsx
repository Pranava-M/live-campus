import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, getToken, setToken, setUnauthorizedHandler } from "./api";
import type { AuthResponse, User } from "./types";

interface AuthCtx {
  user: User | null;
  /** True until we know whether a saved session is still valid. */
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  acceptSession: (res: AuthResponse) => void;
  updateUser: (u: User) => void;
  logout: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => getToken() !== null);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    api<User>("/api/me")
      .then((u) => !cancelled && setUser(u))
      .catch(() => {
        /* a 401 already cleared the session; a network error leaves us signed out for now */
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const acceptSession = useCallback((res: AuthResponse) => {
    setToken(res.token);
    setUser(res.user);
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await api<AuthResponse>("/api/auth/login", { method: "POST", body: { username, password }, auth: false });
      acceptSession(res);
      return res.user;
    },
    [acceptSession],
  );

  const value = useMemo<AuthCtx>(
    () => ({ user, loading, login, acceptSession, updateUser: setUser, logout }),
    [user, loading, login, acceptSession, logout],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
