import { authenticate, pushAlias } from "../../../../lib/push-auth";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try { return Response.json({ alias: pushAlias(process.env.NEXT_PUBLIC_ONESIGNAL_TEST_APP_ID ? "preview:" + process.env.NEXT_PUBLIC_ONESIGNAL_TEST_APP_ID + ":" + auth.user.id : auth.user.id), externalId: auth.user.id }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({ error: "Notifications not configured" }, { status: 503 }); }
}
