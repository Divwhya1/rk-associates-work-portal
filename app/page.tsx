"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity, AlertCircle, ArrowUpRight, Bell, BriefcaseBusiness, CalendarDays,
  CheckCircle2, ChevronDown, CircleUserRound, ClipboardList, Clock3, FileText,
  LayoutDashboard, LogOut, Plus, Search, ShieldCheck, Users, X
} from "lucide-react";
import { getSupabase } from "../lib/supabase";
import { PushControl, PushBoundary, disconnectPush } from "./push-control";

type Profile = { id: string; full_name: string; email: string; role: "admin" | "employee"; active: boolean };
type Task = {
  id: string; title: string; description: string | null; assigned_to: string;
  assigned_by: string; due_date: string | null; priority: "High" | "Medium" | "Low";
  status: "Not Started" | "In Progress" | "Under Review" | "Completed" | "Blocked";
  progress: number; created_at: string; updated_at: string;
  assignee?: Profile;
};

const statusOptions = ["Not Started", "In Progress", "Under Review", "Completed", "Blocked"] as const;
const emptyForm = { title: "", description: "", assigned_to: "", due_date: "", priority: "Medium" as "High" | "Medium" | "Low" };

export default function Home() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginMessage, setLoginMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [section, setSection] = useState("Overview");
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [toast, setToast] = useState("");

  const supabase = useMemo(() => {
    try { return getSupabase(); } catch { return null; }
  }, []);

  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) void loadWorkspace(data.session.user.id);
      else setReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) void loadWorkspace(nextSession.user.id);
      else { setProfile(null); setTasks([]); setEmployees([]); setReady(true); }
    });
    return () => listener.subscription.unsubscribe();
  }, [supabase]);

  async function loadWorkspace(userId: string) {
    if (!supabase) return;
    setReady(false);
    const { data: p, error: profileError } = await supabase.from("profiles").select("*").eq("id", userId).single();
    if (profileError || !p || !p.active) {
      setLoginMessage("Your account is not active yet. Please contact the RK ASSOCIATES administrator.");
      await supabase.auth.signOut();
      setReady(true);
      return;
    }
    setProfile(p as Profile);
    const { data: taskData } = await supabase.from("tasks").select("*").order("due_date", { ascending: true });
    setTasks((taskData || []) as Task[]);
    if (p.role === "admin") {
      const { data: people } = await supabase.from("profiles").select("*").eq("active", true).order("full_name");
      setEmployees((people || []) as Profile[]);
    }
    setReady(true);
  }

  
async function signIn(e: React.FormEvent) {
  e.preventDefault();
  if (!supabase) return;

  setLoading(true);
  setLoginMessage("");

  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password: password
  });

  setLoginMessage(
    error ? error.message : "Login successful!"
  );

  setLoading(false);
}

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || loading) return;
    setLoading(true);
    setLoginMessage("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + "/reset-password"
      });
      setLoginMessage(error ? "Unable to request a reset right now. Please try again later or contact the administrator." : "If your account is registered, a reset link will be sent to your email. Check your spam folder too.");
    } catch { setLoginMessage("Unable to request a reset. Please try again later."); }
    finally { setLoading(false); }
  }

  async function signOut() {
    await disconnectPush();
    if (supabase) await supabase.auth.signOut();
  }

  async function createTask(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !profile || !form.title.trim() || !form.assigned_to) return;
    if (process.env.NEXT_PUBLIC_TASK_PUSH_ENABLED !== "true") {
      await createTaskWithoutPush();
      return;
    }
    setLoading(true);
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/tasks/create", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify(form) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to create task.");
      setToast(result.notification === "accepted" ? "Task created; push notification submitted." : "Task created; push notification not confirmed.");
      setShowCreate(false); setForm(emptyForm);
      await loadWorkspace(profile.id);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Task creation could not be confirmed. Refresh before retrying.");
    } finally { setLoading(false); }
  }

  async function createTaskWithoutPush() {
    if (!supabase || !profile || !form.title.trim() || !form.assigned_to) return;
    setLoading(true);
    const { error } = await supabase.from("tasks").insert({
      title: form.title.trim(), description: form.description.trim() || null,
      assigned_to: form.assigned_to, assigned_by: profile.id,
      due_date: form.due_date || null, priority: form.priority,
      status: "Not Started", progress: 0
    });
    if (error) setToast(error.message);
    else {
      setToast("Task created successfully.");
      setShowCreate(false); setForm(emptyForm);
      await loadWorkspace(profile.id);
    }
    setLoading(false);
  }

  async function updateTask(taskId: string, updates: Partial<Task>) {
    if (!supabase || !profile) return;
    const { error } = await supabase.from("tasks").update(updates).eq("id", taskId);
    if (error) setToast(error.message);
    else {
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ...updates } : t));
      setToast("Task updated.");
    }
  }

  const isAdmin = profile?.role === "admin";
  const visibleTasks = tasks.filter(t => {
    const q = search.toLowerCase();
    const matchesSearch = !q || t.title.toLowerCase().includes(q) || (t.description || "").toLowerCase().includes(q);
    if (!isAdmin && t.assigned_to !== profile?.id) return false;
    if (section === "My Tasks" && isAdmin) return t.assigned_to === profile?.id;
    if (section === "Overdue") return !!t.due_date && t.due_date < new Date().toISOString().slice(0,10) && t.status !== "Completed";
    if (section === "Completed") return t.status === "Completed";
    if (section === "Team") return isAdmin;
    return matchesSearch;
  }).filter(t => {
    const q = search.toLowerCase();
    return !q || t.title.toLowerCase().includes(q) || (t.description || "").toLowerCase().includes(q);
  });

  const total = tasks.length;
  const completed = tasks.filter(t => t.status === "Completed").length;
  const overdue = tasks.filter(t => t.due_date && t.due_date < new Date().toISOString().slice(0,10) && t.status !== "Completed").length;
  const inProgress = tasks.filter(t => t.status === "In Progress").length;
  const pending = tasks.filter(t => t.status === "Not Started" || t.status === "Blocked" || t.status === "Under Review").length;

  if (!ready) return <main className="loading-screen"><div className="brand-mark" style={{background:"#142b46",color:"#fff"}}>RK</div><p>Preparing your workspace…</p></main>;

  if (!session || !profile) return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand-lockup"><div className="brand-mark" style={{background:"#142b46",color:"#fff"}}>RK</div><div><strong>RK Workspace</strong><span>RK ASSOCIATES</span></div></div>
        <div className="login-copy"><div className="eyebrow">SECURE EMPLOYEE ACCESS</div><h1>Welcome back.</h1><p>Sign in to manage tasks, deadlines and company work.</p></div>
        {!supabase && <div className="notice error"><AlertCircle size={17}/> Backend setup is required. Add your Supabase project values to <code>.env.local</code>.</div>}
        <form onSubmit={forgot ? requestReset : signIn} className="login-form">
          
<label htmlFor="email">Personal email address</label>
<input
  id="email"
  type="email"
  placeholder="you@example.com"
  value={email}
  onChange={e => setEmail(e.target.value)}
  required
/>

{!forgot && <>
<label htmlFor="password">Password</label>
<input
  id="password"
  type="password"
  placeholder="Enter your password"
  value={password}
  onChange={e => setPassword(e.target.value)}
  required
/>
</>}

<button className="primary-button" disabled={!supabase || loading}>
  {loading ? (forgot ? "Sending…" : "Signing in…") : (forgot ? "Send reset link" : "Sign in")}
  <ArrowUpRight size={17}/>
</button>
</form>
        <button type="button" disabled={loading} onClick={() => { setForgot(!forgot); setLoginMessage(""); setPassword(""); }} style={{background:"none",border:0,color:"inherit",textDecoration:"underline",cursor:"pointer",marginTop:12}}>{forgot ? "Back to sign in" : "Forgot password?"}</button>

        {loginMessage && <div className="notice">{loginMessage}</div>}
        <div className="login-foot"><ShieldCheck size={15}/> Access is limited to invited RK ASSOCIATES accounts.</div>
      </section>
      <div className="login-side"><div className="side-content"><div className="eyebrow light">ONE WORKSPACE. CLEAR ACCOUNTABILITY.</div><h2>Every task.<br/>Every deadline.<br/><em>One clear view.</em></h2><p>A simpler way to coordinate work and keep the whole team moving.</p></div><div className="side-bottom">RK ASSOCIATES <span>•</span> INTERNAL WORKSPACE</div></div>
    </main>
  );

  const navItems = isAdmin
    ? [{ label: "Overview", icon: LayoutDashboard }, { label: "All Tasks", icon: ClipboardList }, { label: "Team", icon: Users }, { label: "Overdue", icon: Clock3 }, { label: "Completed", icon: CheckCircle2 }]
    : [{ label: "Overview", icon: LayoutDashboard }, { label: "My Tasks", icon: ClipboardList }, { label: "Overdue", icon: Clock3 }, { label: "Completed", icon: CheckCircle2 }];

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup sidebar-brand"><div className="brand-mark" style={{background:"#142b46",color:"#fff"}}>RK</div><div><strong>RK Workspace</strong><span>RK ASSOCIATES</span></div></div>
        <div className="nav-caption">WORKSPACE</div>
        <nav>{navItems.map(item => { const Icon = item.icon; return <button key={item.label} className={`nav-item ${section === item.label ? "active" : ""}`} onClick={() => setSection(item.label)}><Icon size={18}/>{item.label}{item.label === "Overdue" && overdue > 0 && <span className="nav-count">{overdue}</span>}</button>; })}</nav>
        <div className="sidebar-bottom"><div className="help-card"><ShieldCheck size={18}/><strong>Secure workspace</strong><span>Your account access is managed by the administrator.</span></div><button className="nav-item signout" onClick={signOut}><LogOut size={18}/> Sign out</button></div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> <strong>{section}</strong></div>
          <div className="top-actions"><PushBoundary key={profile.id}><PushControl userId={profile.id} accessToken={session.access_token} isAdmin={Boolean(isAdmin)} employees={employees.filter(e => e.role === "employee")}/></PushBoundary><div className="role-pill">{isAdmin ? "ADMINISTRATOR" : "EMPLOYEE"}</div><div className="avatar">{(profile.full_name || profile.email).slice(0,1).toUpperCase()}</div><div className="profile-name"><strong>{profile.full_name || profile.email.split("@")[0]}</strong><span>{profile.email}</span></div></div>
        </header>

        <div className="content">
          <div className="page-heading"><div><div className="eyebrow">{isAdmin ? "COMPANY OVERVIEW" : "PERSONAL WORKSPACE"}</div><h1>{section === "Overview" ? (isAdmin ? "Work overview" : "Your work overview") : section}</h1><p>{isAdmin ? "A clear view of work across RK ASSOCIATES." : "Stay on top of your assigned work and deadlines."}</p></div>{isAdmin && <button className="primary-button compact" onClick={() => setShowCreate(true)}><Plus size={17}/> Create task</button>}</div>

          {section === "Overview" && <div className="stats-grid">
            <Stat icon={<ClipboardList/>} label={isAdmin ? "Total tasks" : "My tasks"} value={total} tone="blue"/>
            <Stat icon={<Activity/>} label="In progress" value={inProgress} tone="violet"/>
            <Stat icon={<CheckCircle2/>} label="Completed" value={completed} tone="green"/>
            <Stat icon={<AlertCircle/>} label="Overdue" value={overdue} tone="red"/>
          </div>}

          {section === "Overview" && isAdmin && <div className="overview-grid">
            <div className="panel"><div className="panel-heading"><div><h3>Task status</h3><p>Current distribution of company tasks</p></div><span className="subtle-label">LIVE DATA</span></div>
              <div className="status-bars">
                <StatusBar label="Completed" value={completed} total={total} color="green"/>
                <StatusBar label="In progress" value={inProgress} total={total} color="blue"/>
                <StatusBar label="Pending / review / blocked" value={pending} total={total} color="amber"/>
              </div>
            </div>
            <div className="panel attention-panel"><div className="panel-heading"><div><h3>Needs attention</h3><p>Items that may need your review</p></div><AlertCircle size={19}/></div>
              <div className="attention-row"><span className="attention-icon red"><Clock3 size={17}/></span><div><strong>{overdue} overdue tasks</strong><small>Past their deadline and not completed</small></div></div>
              <div className="attention-row"><span className="attention-icon amber"><CalendarDays size={17}/></span><div><strong>{tasks.filter(t => t.due_date === new Date().toISOString().slice(0,10) && t.status !== "Completed").length} due today</strong><small>Deadlines falling today</small></div></div>
              <div className="attention-row"><span className="attention-icon blue"><FileText size={17}/></span><div><strong>{tasks.filter(t => t.status === "Under Review").length} awaiting review</strong><small>Submitted by employees</small></div></div>
            </div>
          </div>}

          {isAdmin && section === "Team" && <div className="panel"><div className="panel-heading"><div><h3>Employee directory</h3><p>Active accounts in the company workspace</p></div><span className="subtle-label">{employees.length} ACTIVE</span></div><div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>EMAIL</th><th>ROLE</th><th>OPEN TASKS</th><th>COMPLETED</th></tr></thead><tbody>{employees.map(emp => <tr key={emp.id}><td><strong>{emp.full_name || "Name not added"}</strong></td><td>{emp.email}</td><td><span className="status-chip">{emp.role}</span></td><td>{tasks.filter(t => t.assigned_to === emp.id && t.status !== "Completed").length}</td><td>{tasks.filter(t => t.assigned_to === emp.id && t.status === "Completed").length}</td></tr>)}</tbody></table>{employees.length === 0 && <EmptyState text="No employee accounts have been added yet."/>}</div></div>}

          <div className="panel task-panel">
            <div className="panel-heading"><div><h3>{section === "Overview" ? (isAdmin ? "Recent tasks" : "Your assigned tasks") : section}</h3><p>{isAdmin ? "Review ownership, status and deadlines." : "Update progress and keep your work current."}</p></div><div className="search-box"><Search size={16}/><input placeholder="Search tasks…" value={search} onChange={e => setSearch(e.target.value)}/></div></div>
            <div className="table-wrap"><table><thead><tr><th>TASK</th>{isAdmin && <th>ASSIGNED TO</th>}<th>PRIORITY</th><th>DEADLINE</th><th>STATUS</th><th>PROGRESS</th></tr></thead><tbody>
              {visibleTasks.slice(0, section === "Overview" ? 8 : 100).map(task => {
                const assignee = employees.find(e => e.id === task.assigned_to);
                const late = task.due_date && task.due_date < new Date().toISOString().slice(0,10) && task.status !== "Completed";
                return <tr key={task.id}><td><div className="task-title">{task.title}</div><div className="task-id">#{task.id.slice(0,8)}</div></td>{isAdmin && <td>{assignee?.full_name || assignee?.email || "Employee"}</td>}<td><Priority value={task.priority}/></td><td><span className={late ? "late-date" : ""}>{task.due_date ? new Date(task.due_date + "T00:00:00").toLocaleDateString("en-IN", {day:"2-digit",month:"short",year:"numeric"}) : "No deadline"}</span></td><td><select className="status-select" value={task.status} onChange={e => updateTask(task.id, { status: e.target.value as Task["status"], progress: e.target.value === "Completed" ? 100 : task.progress })}><option value="Not Started">Not Started</option><option value="In Progress">In Progress</option><option value="Under Review">Under Review</option><option value="Completed">Completed</option><option value="Blocked">Blocked</option></select></td><td><div className="progress-cell"><div className="progress-track"><div style={{width: `${task.progress}%`}}/></div><span>{task.progress}%</span><select aria-label="Update progress" value={task.progress} onChange={e => updateTask(task.id, { progress: Number(e.target.value) })}><option value={0}>0%</option><option value={25}>25%</option><option value={50}>50%</option><option value={75}>75%</option><option value={100}>100%</option></select></div></td></tr>;
              })}
            </tbody></table>{visibleTasks.length === 0 && <EmptyState text="No tasks to display yet. Tasks assigned to you will appear here."/>}</div>
          </div>
          <footer className="footer">© {new Date().getFullYear()} RK ASSOCIATES <span>•</span> Internal Work Management Portal</footer>
        </div>
      </section>

      {showCreate && <div className="modal-backdrop" onClick={() => setShowCreate(false)}><div className="modal" onClick={e => e.stopPropagation()}><div className="modal-heading"><div><div className="eyebrow">TASK MANAGEMENT</div><h2>Create a task</h2></div><button className="icon-button" onClick={() => setShowCreate(false)}><X size={19}/></button></div><form onSubmit={createTask} className="task-form"><label>Task title<input required value={form.title} onChange={e => setForm({...form,title:e.target.value})} placeholder="e.g. Prepare monthly report"/></label><label>Description<textarea rows={3} value={form.description} onChange={e => setForm({...form,description:e.target.value})} placeholder="Describe the expected outcome and instructions"/></label><div className="form-two"><label>Assign to<select required value={form.assigned_to} onChange={e => setForm({...form,assigned_to:e.target.value})}><option value="">Select employee</option>{employees.filter(e => e.role === "employee").map(e => <option key={e.id} value={e.id}>{e.full_name || e.email}</option>)}</select></label><label>Deadline<input type="date" value={form.due_date} onChange={e => setForm({...form,due_date:e.target.value})}/></label></div><label>Priority<select value={form.priority} onChange={e => setForm({...form,priority:e.target.value as typeof form.priority})}><option>High</option><option>Medium</option><option>Low</option></select></label><button className="primary-button" disabled={loading || employees.filter(e => e.role === "employee").length === 0}>{loading ? "Creating…" : "Create and assign task"} <ArrowUpRight size={17}/></button></form></div></div>}
      {toast && <button className="toast" onClick={() => setToast("")}>{toast} <X size={15}/></button>}
    </main>
  );
}

function Stat({icon,label,value,tone}:{icon:React.ReactNode;label:string;value:number;tone:string}) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div><span>{label}</span><strong>{value}</strong></div><ArrowUpRight className="stat-arrow" size={17}/></div>;
}
function StatusBar({label,value,total,color}:{label:string;value:number;total:number;color:string}) {
  return <div className="status-bar-row"><div className="status-bar-label"><span>{label}</span><strong>{value}</strong></div><div className="wide-track"><div className={color} style={{width:`${total ? value/total*100 : 0}%`}}/></div></div>;
}
function Priority({value}:{value:string}) { return <span className={`priority ${value.toLowerCase()}`}><i/> {value}</span>; }
function EmptyState({text}:{text:string}) { return <div className="empty-state"><ClipboardList size={25}/><p>{text}</p></div>; }
