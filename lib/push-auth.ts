import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
export const appId = "13d8e889-76ab-4ffa-b287-dc7e254f3900";
export async function authenticate(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return null;
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) return null;
  const { data: profile } = await db.from("profiles").select("id,role,active").eq("id", user.id).single();
  if (!profile?.active) return null;
  return { db, user, profile };
}

export function isTestPush() {
  return process.env.VERCEL_ENV === "preview" && Boolean(process.env.NEXT_PUBLIC_ONESIGNAL_TEST_APP_ID);
}
export function pushAlias(userId: string, test = false) {
  const key = test ? process.env.ONESIGNAL_TEST_API_KEY : process.env.ONESIGNAL_APP_API_KEY;
  if (!key) throw new Error("Push unavailable");
  return createHmac("sha256", key).update("rk-associates:web-push:v1:" + (test ? "test:" : "") + userId).digest("hex");
}
