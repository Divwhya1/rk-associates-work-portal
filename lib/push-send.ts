import { appId, pushAlias, isTestPush } from "./push-auth";
export async function sendTaskPush(recipient: string, test: boolean, idempotencyKey: string, manualCheck = false) {
  if (test !== isTestPush()) return "wrong_environment";
  const key = test ? process.env.ONESIGNAL_TEST_API_KEY : process.env.ONESIGNAL_APP_API_KEY;
  const id = test ? process.env.NEXT_PUBLIC_ONESIGNAL_TEST_APP_ID : appId;
  if (!key || !id) return "not_configured";
  try {
    const response = await fetch("https://api.onesignal.com/notifications?c=push", {
      method: "POST", headers: { Authorization: "Key " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: id, include_aliases: { external_id: [pushAlias(recipient, test)] }, target_channel: "push",
        headings: { en: test ? "RK ASSOCIATES TEST" : "RK ASSOCIATES" },
        contents: { en: test || manualCheck ? "Test assignment alert: your account was selected. No real task was created." : "A new task has been assigned to you. Open your work portal to view it." },
        url: test ? process.env.NEXT_PUBLIC_ONESIGNAL_TEST_ORIGIN : "https://rk-associates-work-portal.vercel.app",
        idempotency_key: idempotencyKey }), signal: AbortSignal.timeout(8000)
    });
    const result = await response.json();
    if (!response.ok) return response.status === 401 || response.status === 403 ? "provider_auth_failed" : "provider_rejected";
    return result.id ? "accepted" : "no_subscribed_recipient";
  } catch { return "not_confirmed"; }
}
