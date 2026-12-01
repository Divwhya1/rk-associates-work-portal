import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
export const appId = "13d8e889-76ab-4ffa-b287-dc7e254f3900";
export async function verifyAccount(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return { ok: false as const, code: "SESSION_MISSING", status: 401 };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { ok: false as const, code: "SUPABASE_CONFIG", status: 503 };
  try {
    const headers = { apikey: key, Authorization: "Bearer " + token };
    const authResponse = await fetch(url + "/auth/v1/user", { headers, cache: "no-store", signal: AbortSignal.timeout(7000) });
    if (!authResponse.ok) return { ok: false as const, code: authResponse.status === 401 || authResponse.status === 403 ? "SESSION_REJECTED" : "AUTH_SERVICE_ERROR", status: authResponse.status === 401 || authResponse.status === 403 ? 401 : 503 };
    const user = await authResponse.json();
    if (typeof user.id !== "string" || !/^[0-9a-f-]{36}$/i.test(user.id)) return { ok: false as const, code: "SESSION_REJECTED", status: 401 };
    const profileResponse = await fetch(url + "/rest/v1/profiles?select=id,role,active&id=eq." + encodeURIComponent(user.id), { headers, cache: "no-store", signal: AbortSignal.timeout(7000) });
    if (!profileResponse.ok) return { ok: false as const, code: "PROFILE_READ_FAILED", status: 503 };
    const rows = await profileResponse.json();
    const profile = Array.isArray(rows) ? rows[0] : null;
    if (!profile || profile.id !== user.id || profile.active !== true) return { ok: false as const, code: "PROFILE_INACTIVE", status: 403 };
    const db = createClient(url, key, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    return { ok: true as const, db, user, profile };
  } catch { return { ok: false as const, code: "AUTH_CONNECTION_FAILED", status: 503 }; }
}
export async function authenticate(request: Request) {
  const result = await verifyAccount(request);
  return result.ok ? result : null;
}

export function isTestPush() {
  return process.env.VERCEL_ENV === "preview" && Boolean(process.env.NEXT_PUBLIC_ONESIGNAL_TEST_APP_ID);
}
export function pushAlias(userId: string, test = false) {
  const key = test ? process.env.ONESIGNAL_TEST_API_KEY : process.env.ONESIGNAL_APP_API_KEY;
  if (!key) throw new Error("Push unavailable");
  return createHmac("sha256", key).update("rk-associates:web-push:v1:" + (test ? "test:" : "") + userId).digest("hex");
}
