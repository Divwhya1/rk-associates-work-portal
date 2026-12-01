import { verifyAccount, pushAlias, isTestPush } from "../../../../lib/push-auth";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const auth = await verifyAccount(request);
  const headers = { "Cache-Control": "no-store" };
  if (!auth.ok) {
    console.warn("Push account verification:", auth.code);
    return Response.json({ code: auth.code }, { status: auth.status, headers });
  }
  try { return Response.json({ alias: pushAlias(auth.user.id, isTestPush()), externalId: auth.user.id }, { headers }); }
  catch {
    console.warn("Push account verification: PUSH_KEY_MISSING");
    return Response.json({ code: "PUSH_KEY_MISSING" }, { status: 503, headers });
  }
}
