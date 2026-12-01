import { randomUUID } from "node:crypto";
import { authenticate, isTestPush } from "../../../../lib/push-auth";
import { sendTaskPush } from "../../../../lib/push-send";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const test = isTestPush();
  if (!test && process.env.VERCEL_ENV !== "production") return Response.json({ error: "Unavailable" }, { status: 404 });
  const auth = await authenticate(request);
  if (!auth || auth.profile.role !== "admin") return Response.json({ error: "Administrator only" }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.recipient !== "string") return Response.json({ error: "Select a recipient" }, { status: 400 });
  if (!test && body.recipient !== auth.user.id) return Response.json({ error: "Production test is self-only" }, { status: 403 });
  const { data: recipient } = await auth.db.from("profiles").select("id,role,active").eq("id", body.recipient).single();
  if (!recipient?.active || (recipient.id !== auth.user.id && recipient.role !== "employee")) return Response.json({ error: "Select an active employee or your own account" }, { status: 400 });
  const notification = await sendTaskPush(recipient.id, test, randomUUID(), true);
  return Response.json({ notification }, { status: notification === "accepted" ? 200 : 422 });
}
