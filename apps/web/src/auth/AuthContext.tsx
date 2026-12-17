import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { authApi } from "../api/auth";
import { loadAuth, saveAuth, type StoredAuth } from "../api/client";
import type { Role } from "../api/types";
import { AREA, AREA_ROLE } from "../lib/area";

interface AuthContextValue {
  user: StoredAuth["user"] | null;
  role: Role | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<Role>;
  /** `reload`: reload the current page signed out (the header's "Đăng xuất"), so nothing of the account stays on screen. */
  logout: (opts?: { reload?: boolean }) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Each site only holds its own kind of account: a session left in this origin's storage by an older, shared
  // setup (an admin on the buyers' site, say) is dropped.
  const [auth, setAuth] = useState<StoredAuth | null>(() => {
    const stored = loadAuth();
    if (stored && stored.user.role !== AREA_ROLE[AREA]) {
      saveAuth(null);
      return null;
    }
    return stored;
  });

  useEffect(() => {
    const onChange = () => setAuth(loadAuth());
    window.addEventListener("auth-changed", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener("auth-changed", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);

  const login = async (email: string, password: string) => {
    const res = await authApi.login({ email, password, area: AREA_ROLE[AREA] });
    saveAuth(res);
    setAuth(res);
    return res.user.role;
  };

  // Signs out locally right away (no waiting on a possibly cold backend);
  // the server-side revocation goes out in the background.
  const logout = (opts?: { reload?: boolean }) => {
    const current = loadAuth();
    saveAuth(null);
    setAuth(null);
    // keepalive: the revocation still goes out while the page reloads.
    if (current?.refreshToken) void authApi.logout(current.refreshToken);
    // A page that needs an account (RequireAuth) then sends them to the login page, which brings them back here.
    if (opts?.reload) window.location.reload();
  };

  return (
    <AuthContext.Provider
      value={{ user: auth?.user ?? null, role: auth?.user.role ?? null, isAuthenticated: !!auth, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
