import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { apiRequest, publishAuthChange } from "./api";

export type SacAccount = {
  id: string;
  name: string;
  email: string;
  roles: string[];
};

type AuthState = { account: SacAccount | null; ready: boolean };
export const AUTH_RETURN_KEY = "sac-auth-return-to";

let state: AuthState = { account: null, ready: false };
let loading: Promise<void> | null = null;
let subscribed = false;
const listeners = new Set<() => void>();
const EMPTY: AuthState = { account: null, ready: false };

function notify() {
  listeners.forEach((listener) => listener());
  publishAuthChange();
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function setAccount(account: SacAccount | null, ready = true) {
  state = { account, ready };
  notify();
}

export function updateSavedAccountName(name: string): void {
  if (!state.account) return;
  setAccount({ ...state.account, name });
}

async function loadAccount(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setAccount(null);
      return;
    }
    const result = await apiRequest<{ user: SacAccount | null }>("/auth/me");
    setAccount(result.user);
  } catch (error) {
    console.error("Could not restore the SAC session.", error);
    setAccount(null);
  }
}

function refreshSession(force = false): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!subscribed) {
    subscribed = true;
    supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      // Defer: calling Supabase inside the callback can deadlock the auth client.
      setTimeout(() => void refreshSession(true), 0);
    });
  }
  if (!force && (state.ready || loading)) return loading ?? Promise.resolve();
  loading = loadAccount().finally(() => {
    loading = null;
  });
  return loading;
}

export function useSacAuth(): AuthState {
  const auth = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  useEffect(() => {
    void refreshSession();
  }, []);
  return auth;
}

export function useSacAccount(): SacAccount | null {
  return useSacAuth().account;
}

export function getSavedAccount(): SacAccount | null {
  return state.account;
}

export function isSignedIn(): boolean {
  return state.account !== null;
}

/** Creates an account. Returns true when signed in right away, false when the email must be verified first. */
export async function registerAccount(account: { name: string; email: string; password: string }): Promise<boolean> {
  if (account.password.length < 10) throw new Error("Password must be at least 10 characters long.");
  const { data, error } = await supabase.auth.signUp({
    email: account.email,
    password: account.password,
    options: { data: { name: account.name }, emailRedirectTo: `${window.location.origin}/login` },
  });
  if (error) throw new Error(error.message);
  if (!data.session) return false;
  await refreshSession(true);
  return true;
}

export async function loginAccount(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error(
      /confirm/i.test(error.message)
        ? "Verify your email first: open the link we sent you, then log in."
        : "That email and password did not match an account.",
    );
  }
  await refreshSession(true);
}

/** Starts Google sign-in. Returns true when the session is ready, false when the browser is redirecting. */
export async function loginWithGoogle(): Promise<boolean> {
  const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/login` });
  if (result.error) throw new Error("Unable to continue with Google.");
  if (result.redirected) return false;
  await refreshSession(true);
  return true;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw new Error(error.message);
}

export async function setNewPassword(password: string): Promise<void> {
  if (password.length < 10) throw new Error("Password must be at least 10 characters long.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(error.message);
}

export async function changeAccountPassword(currentPassword: string, newPassword: string): Promise<void> {
  const email = state.account?.email;
  if (!email) throw new Error("Please sign in to continue.");
  if (newPassword.length < 10) throw new Error("Enter your current password and a new password of at least 10 characters.");
  const check = await supabase.auth.signInWithPassword({ email, password: currentPassword });
  if (check.error) throw new Error("Your current password is incorrect.");
  if (currentPassword === newPassword) throw new Error("Choose a password you have not used before.");
  await setNewPassword(newPassword);
}

export async function logoutAccount(): Promise<void> {
  await supabase.auth.signOut();
  setAccount(null);
}
