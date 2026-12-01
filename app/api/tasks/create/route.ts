import { appId, authenticate } from "../../../../lib/push-auth";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (!auth || auth.profile.role !== "admin") return Response.json({ error: "Unauthorized" }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.title !== "string" || !body.title.trim() || typeof body.assigned_to !== "string" || !["High","Medium","Low"].includes(body.priority)) return Response.json({ error: "Invalid task" }, { status: 400 });
  const { data: employee } = await auth.db.from("profiles").select("id,role,active").eq("id", body.assigned_to).single();
  if (!employee?.active || employee.role !== "employee") return Response.json({ error: "Select an active employee" }, { status: 400 });
  const { data: task, error } = await auth.db.from("tasks").insert({
    title: body.title.trim(), description: typeof body.description === "string" ? body.description.trim() || null : null,
    assigned_to: employee.id, assigned_by: auth.user.id,
    due_date: body.due_date || null, priority: body.priority, status: "Not Started", progress: 0
  }).select("id").single();
  if (error || !task) return Response.json({ error: error?.message || "Task creation failed" }, { status: 400 });
  let notification = "not_configured";
  const key = process.env.ONESIGNAL_APP_API_KEY;
  if (key && process.env.ONESIGNAL_IDENTITY_PRIVATE_KEY && process.env.ONESIGNAL_PUSH_ENABLED === "true") {
    try {
      const response = await fetch("https://api.onesignal.com/notifications?c=push", {
        method: "POST", headers: { Authorization: "Key " + key, "Content-Type": "application/json" },
        body: JSON.stringify({ app_id: appId, include_aliases: { external_id: [employee.id] }, target_channel: "push",
          headings: { en: "RK ASSOCIATES" }, contents: { en: "A new task has been assigned to you. Open your work portal to view it." },
          idempotency_key: task.id }), signal: AbortSignal.timeout(6000)
      });
      const result = await response.json();
      notification = response.ok && result.id ? "accepted" : "not_confirmed";
    } catch { notification = "not_confirmed"; }
  }
  return Response.json({ id: task.id, notification }, { status: 201 });
}
