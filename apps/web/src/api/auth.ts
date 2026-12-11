import axios from "axios";
import { api, baseURL } from "./client";
import type { AuthResponse, User } from "./types";

export type AccountType = "CUSTOMER" | "ORGANIZER";

export interface CompleteSignupData {
  token: string;
  password: string;
  fullName: string;
  phone?: string;
  nationalId?: string;
  dateOfBirth?: string;
}

export const authApi = {
  /** Sign-up step 1: emails a verification link to this address (409 if it already has an account). */
  startSignup: (data: { email: string; accountType: AccountType }) =>
    api.post<{ ok: true; email: string }>("/user/auth/register/start", data).then((r) => r.data),

  /** What the emailed link is for — 400 if it's used up or expired. */
  previewSignup: (token: string) =>
    api.get<{ email: string; accountType: AccountType }>("/user/auth/register/preview", { params: { token } }).then((r) => r.data),

  /** Sign-up step 2, from the emailed link: creates the account and signs it in. */
  completeSignup: (data: CompleteSignupData) => api.post<AuthResponse>("/user/auth/register/complete", data).then((r) => r.data),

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

  /** Always resolves the same way whether or not the email has an account. */
  forgotPassword: (email: string) => api.post<{ ok: true }>("/user/auth/forgot-password", { email }).then((r) => r.data),

  resetPassword: (token: string, newPassword: string) =>
    api.post<{ ok: true }>("/user/auth/reset-password", { token, newPassword }).then((r) => r.data),

  /** Signed in: emails a one-time link to the CURRENT address; it opens the page where the new email is entered. */
  requestEmailChange: () => api.post<{ ok: true }>("/user/auth/email-change").then((r) => r.data),

  confirmEmailChange: (token: string, newEmail: string) =>
    api.post<{ ok: true }>("/user/auth/confirm-email-change", { token, newEmail }).then((r) => r.data),

  me: () => api.get<User>("/user/users/me").then((r) => r.data),

  updateMe: (data: Partial<Pick<User, "fullName" | "phone" | "avatarUrl" | "dateOfBirth" | "gender" | "nationalId" | "organizerDescription">>) =>
    api.patch<User>("/user/users/me", data).then((r) => r.data),
};
