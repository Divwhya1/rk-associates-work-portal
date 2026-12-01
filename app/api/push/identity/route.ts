import { createPrivateKey, sign } from "node:crypto";
import { appId, authenticate } from "../../../../lib/push-auth";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const pem = process.env.ONESIGNAL_IDENTITY_PRIVATE_KEY;
  if (!pem) return Response.json({ error: "Notifications not configured" }, { status: 503 });
  try {
    const header = Buffer.from(JSON.stringify({ alg: "ES256", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify({ iss: appId, exp: Math.floor(Date.now()/1000)+1800, identity: { external_id: auth.user.id } })).toString("base64url");
    const input = header + "." + payload;
    const signature = sign("sha256", Buffer.from(input), { key: createPrivateKey(pem.replace(/\\n/g, "\n")), dsaEncoding: "ieee-p1363" }).toString("base64url");
    return Response.json({ jwt: input + "." + signature, externalId: auth.user.id }, { headers: { "Cache-Control": "no-store" } });
  } catch { return Response.json({ error: "Notification identity unavailable" }, { status: 503 }); }
}
