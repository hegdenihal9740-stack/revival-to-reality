import { supabase } from "@/integrations/supabase/client";

type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// The app's API is served by this app itself (src/routes/api/v1/$.ts) and backed by Lovable Cloud.
const apiBaseUrl = "/api/v1";

export function apiUrl(path: string): string {
  return `${apiBaseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function apiRequest<T>(
  path: string,
  options: { method?: ApiMethod; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers = new Headers({ Accept: "application/json" });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const init: RequestInit = { method, cache: "no-store", headers };
  if (options.body !== undefined) init.body = JSON.stringify(options.body);
  const response = await fetch(apiUrl(path), init);
  const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) {
    throw new Error(payload?.error || `The request failed (${response.status}).`);
  }
  return payload as T;
}

export function publishAuthChange(): void {
  window.dispatchEvent(new Event("sac-auth-change"));
}
