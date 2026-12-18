import axios from "axios";
import { api, baseURL } from "./client";
import type { AuthResponse, User } from "./types";

export type AccountType = "CUSTOMER" | "ORGANIZER";

/** The "Đăng ký" form. CCCD + ngày sinh are required for a buyer account. */
export interface SignupData {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  nationalId?: string;
  dateOfBirth?: string;
  accountType: AccountType;
}

export const authApi = {
  /** Sign-up step 1: the whole form; emails a confirmation link (409 if the email or phone already has an account). */
  startSignup: (data: SignupData) => api.post<{ ok: true; email: string }>("/user/auth/register/start", data).then((r) => r.data),

  /** Sign-up step 2, from the emailed link: creates the account. Does not sign in — 400 if the link is used up or expired. */
  verifySignup: (token: string) =>
    api
      .post<{ email: string; accountType: AccountType; alreadyConfirmed: boolean }>("/user/auth/register/verify", { token })
      .then((r) => r.data),

  login: (data: { email: string; password: string; area?: string }) =>
    api.post<AuthResponse>("/user/auth/login", data).then((r) => r.data),

  /**
   * Revokes the session server-side, so its access token stops working at
   * the gateway immediately. Plain fetch with keepalive (not the api
   * instance): it must not trigger the refresh-on-401 dance, and must still
   * go out if the page navigates away right after.
   */
  logout: (refreshToken: string) =>
    fetch(`${baseURL}/user/auth/logout`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      keepalive: true,
    }).then(
      () => undefined,
      () => undefined,
    ),

  /** OAuth callback: trade the one-time code for tokens. Plain axios — no stale Authorization header from a previous session. */
  oauthExchange: (code: string) => axios.post<AuthResponse>(`${baseURL}/user/auth/oauth/exchange`, { code }).then((r) => r.data),
  /** Supabase-brokered Google sign-in: trade the Supabase access token (URL fragment) for this system's own session. */
  supabaseLogin: (accessToken: string, state: string) =>
    axios.post<AuthResponse>(`${baseURL}/user/auth/oauth/supabase`, { accessToken, state }, { withCredentials: true }).then((r) => r.data),
  /** The same for a sign-in the mobile app started: answers a one-time code for the app instead of a session. */
  supabaseAppCode: (accessToken: string, state: string) =>
    axios.post<{ code: string }>(`${baseURL}/user/auth/oauth/supabase/app`, { accessToken, state }, { withCredentials: true }).then((r) => r.data),

  /** Always resolves the same way whether or not the email has an account. */
  forgotPassword: (email: string) => api.post<{ ok: true }>("/user/auth/forgot-password", { email }).then((r) => r.data),

  resetPassword: (token: string, newPassword: string) =>
    api.post<{ ok: true }>("/user/auth/reset-password", { token, newPassword }).then((r) => r.data),

  /** Signed in: emails a one-time link to the CURRENT address; it opens the page where the new email is entered. */
  requestEmailChange: () => api.post<{ ok: true }>("/user/auth/email-change").then((r) => r.data),

  confirmEmailChange: (token: string, newEmail: string) =>
    api.post<{ ok: true }>("/user/auth/confirm-email-change", { token, newEmail }).then((r) => r.data),

  /** Signed in: schedules the account for deletion in 30 days and signs it out everywhere. */
  requestDeletion: () => api.post<{ deletionScheduledFor: string }>("/user/users/me/deletion").then((r) => r.data),

  /** Account waiting for deletion: emails a restore link. Always resolves the same way, account or not. */
  requestAccountRestore: (email: string) => api.post<{ ok: true }>("/user/auth/account-restore", { email }).then((r) => r.data),

  /** From the emailed link: cancels the deletion. Does not sign in. */
  confirmAccountRestore: (token: string) =>
    api.post<{ ok: true; email: string }>("/user/auth/account-restore/confirm", { token }).then((r) => r.data),

  me: () => api.get<User>("/user/users/me").then((r) => r.data),

  updateMe: (data: Partial<Pick<User, "fullName" | "phone" | "avatarUrl" | "dateOfBirth" | "gender" | "nationalId" | "organizerDescription">>) =>
    api.patch<User>("/user/users/me", data).then((r) => r.data),
};
