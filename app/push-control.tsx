"use client";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { Bell } from "lucide-react";

const productionOrigin = "https://rk-associates-work-portal.vercel.app";
const productionAppId = "13d8e889-76ab-4ffa-b287-dc7e254f3900";
let sdkPromise: Promise<any> | undefined;
let activeSDK: any;
let generation = 0;
function bounded<T>(promise: Promise<T>, ms = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Notification setup timed out")), ms);
    promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}
function appForOrigin(): string | null {
  if (typeof window === "undefined") return null;
  if (window.location.origin === productionOrigin) return productionAppId;
  if (process.env.NEXT_PUBLIC_ONESIGNAL_TEST_ORIGIN === window.location.origin)
    return process.env.NEXT_PUBLIC_ONESIGNAL_TEST_APP_ID || null;
  return null;
}
function getSDK(appId: string): Promise<any> {
  if (!sdkPromise) {
    sdkPromise = bounded(new Promise<any>((resolve, reject) => {
      const w = window as any;
      w.OneSignalDeferred = w.OneSignalDeferred || [];
      w.OneSignalDeferred.push(async (sdk: any) => {
        try {
          await sdk.init({ appId, serviceWorkerPath: "OneSignalSDKWorker.js", notifyButton: { enable: false }, promptOptions: { slidedown: { prompts: [{ type: "push", autoPrompt: false }] } }, welcomeNotification: { disable: true } });
          activeSDK = sdk;
          resolve(sdk);
        } catch (error) { reject(error); }
      });
      const script = document.createElement("script");
      script.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
      script.async = true;
      script.onerror = () => reject(new Error("Notification SDK could not load"));
      document.head.appendChild(script);
    }));
  }
  return sdkPromise;
}
async function identity(token: string, userId: string) {
  const res = await fetch("/api/push/identity", { method: "POST", headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: AbortSignal.timeout(18000) });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const codes: Record<string,string> = {SESSION_MISSING:"Session missing", SESSION_REJECTED:"Session rejected; sign out and sign in again", SUPABASE_CONFIG:"Server database configuration missing", AUTH_SERVICE_ERROR:"Authentication service returned an error", PROFILE_READ_FAILED:"Employee profile could not be read", PROFILE_INACTIVE:"Employee profile is inactive or missing", AUTH_CONNECTION_FAILED:"Authentication connection failed", PUSH_KEY_MISSING:"Notification API key missing from deployment"};
    throw new Error(codes[data?.code] || "Identity endpoint returned HTTP " + res.status);
  }
  if (!data) throw new Error("Invalid identity response");
  if (data.externalId !== userId || typeof data.alias !== "string" || !data.alias) throw new Error("Notification account mismatch");
  return data.alias as string;
}
async function unsubscribeLocal() {
  if (!("serviceWorker" in navigator)) return;
  const registrations = await navigator.serviceWorker.getRegistrations();
  for (const registration of registrations) {
    const worker = registration.active || registration.waiting || registration.installing;
    if (!worker || !new URL(worker.scriptURL).pathname.endsWith("/OneSignalSDKWorker.js")) continue;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) await subscription.unsubscribe();
  }
}
export async function disconnectPush() {
  generation++;
  try {
    await bounded((async () => {
      if (activeSDK) {
        try { await activeSDK.User?.PushSubscription?.optOut(); } catch {}
        try { await activeSDK.logout(); } catch {}
      }
      await unsubscribeLocal();
    })(), 3000);
  } catch {}
}

export class PushBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <span role="status" style={{fontSize:12}}>Alerts unavailable</span>;
    return this.props.children;
  }
}

type Phase = "idle" | "loading" | "permission" | "enabled" | "blocked" | "error" | "preview";
export function PushControl({userId,accessToken,isAdmin,employees}:{userId:string;accessToken:string;isAdmin:boolean;employees:{id:string;full_name:string;email:string}[]}) {
  const [phase,setPhase] = useState<Phase>("idle");
  const [detail,setDetail] = useState("");
  const [testRecipient,setTestRecipient] = useState(userId);
  const [testStatus,setTestStatus] = useState("");
  const [sending,setSending] = useState(false);
  const [isTest,setIsTest] = useState(false);
  const [isProduction,setIsProduction] = useState(false);
  const sdkRef = useRef<any>(null);
  const aliasRef = useRef<string | null>(null);
  const alive = useRef(false);
  useEffect(() => { alive.current = true; setIsTest(window.location.origin === process.env.NEXT_PUBLIC_ONESIGNAL_TEST_ORIGIN); setIsProduction(window.location.origin === productionOrigin); return () => { alive.current = false; }; }, []);
  function status(next: Phase, message = "") {
    if (alive.current) { setPhase(next); setDetail(message); }
  }
  async function prepare() {
    const appId = appForOrigin();
    if (!appId) {
      status("preview", "Dashboard preview works. Browser delivery needs a OneSignal app configured for this preview address.");
      return;
    }
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      status("blocked", "This browser does not support web push.");
      return;
    }
    if (Notification.permission === "denied") {
      status("blocked", "Allow notifications in your browser's site settings, then reload.");
      return;
    }
    const current = generation;
    const preview = window.location.origin !== productionOrigin;
    let step = "account verification";
    status("loading");
    try {
      const alias = await identity(accessToken,userId);
      step = "OneSignal SDK initialization";
      const sdk = await getSDK(appId);
      if (!alive.current || current !== generation) return;
      if (!sdk.Notifications?.isPushSupported?.()) { status("blocked", "Push is not supported in this browser."); return; }
      step = "OneSignal account linking";
      if (sdk.User?.externalId !== alias) {
        if (sdk.User?.externalId && sdk.User?.PushSubscription?.optedIn) await sdk.User.PushSubscription.optOut();
        await sdk.login(alias);
        for (let i=0; i<20 && sdk.User?.externalId !== alias; i++) await new Promise(resolve => setTimeout(resolve,200));
        if (sdk.User?.externalId !== alias) throw new Error("Account linking incomplete");
      }
      if (!alive.current || current !== generation) {
        try { await sdk.User?.PushSubscription?.optOut(); await sdk.logout(); } catch {}
        return;
      }
      sdkRef.current = sdk;
      aliasRef.current = alias;
      status(sdk.User?.PushSubscription?.optedIn && sdk.User?.PushSubscription?.id && sdk.User?.PushSubscription?.token && sdk.Notifications?.permission ? "enabled" : "permission");
    } catch (error) {
      const reason = step === "account verification" ? (error instanceof Error ? error.message : "Unknown verification error") : "Check browser and OneSignal settings";
      status("error", "Failed at " + step + ": " + reason + ". Your tasks are unaffected.");
    }
  }
  async function allow() {
    const sdk = sdkRef.current;
    const preview = window.location.origin !== productionOrigin;
    if (!sdk || !aliasRef.current || sdk.User?.externalId !== aliasRef.current) {
      status("error", "Account is not ready for notifications. Reload and retry.");
      return;
    }
    try {
      await sdk.Notifications.requestPermission();
      if (sdk.Notifications.permission) {
        await sdk.User.PushSubscription.optIn();
        const subscribed = Boolean(sdk.User.PushSubscription.optedIn && sdk.User.PushSubscription.id && sdk.User.PushSubscription.token);
        status(subscribed ? "enabled" : "permission", subscribed ? (preview ? "Test browser subscribed." : "") : "Subscription pending; click again to check.");
      } else {
        status("blocked", "Permission not granted. Check browser site settings and reload.");
      }
    } catch { status("error", "Browser permission request failed. Reload and retry."); }
  }
  async function testAssignment() {
    if (sending || (!isTest && !isProduction) || !isAdmin) return;
    setSending(true); setTestStatus("");
    try {
      const res = await fetch("/api/push/test", {method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},body:JSON.stringify({recipient:isTest ? testRecipient : userId}),signal:AbortSignal.timeout(12000)});
      const data = await res.json();
      const messages: Record<string,string> = {accepted:"Test alert accepted. Check the selected device.", no_subscribed_recipient:"No subscribed device found for that account.",not_configured:"Notification API key missing.",provider_auth_failed:"Notification API key rejected.",provider_rejected:"OneSignal rejected the test request.",not_confirmed:"Delivery request could not be confirmed."};
      setTestStatus(messages[data.notification] || "Test request failed.");
    } catch { setTestStatus("Test request failed."); }
    finally { setSending(false); }
  }
  const labels: Record<Phase,string> = { idle:"Set up alerts", loading:"Preparing alerts…", permission:"Allow notifications", enabled:"Alerts enabled", blocked:"Check permissions", error:"Retry alerts", preview:"Preview: alerts not connected" };
  return <div style={{display:"flex",flexDirection:"column",alignItems:"flex-start",gap:4,maxWidth:240}}>
    <button type="button" className="icon-button" title={detail || labels[phase]} aria-label={labels[phase]} disabled={phase==="loading"||phase==="enabled"||phase==="blocked"||phase==="preview"} onClick={phase==="permission"?allow:prepare}><Bell size={18}/><span style={{fontSize:12}}>{labels[phase]}</span></button>
    {detail && <small role="status" style={{fontSize:11,lineHeight:1.3}}>{detail}</small>}
    {(isTest || isProduction) && isAdmin && phase==="enabled" && <div style={{display:"flex",flexDirection:"column",gap:4}}><select aria-label="Test notification recipient" value={testRecipient} onChange={e=>setTestRecipient(e.target.value)}><option value={userId}>My account (test)</option>{isTest && employees.map(e=><option key={e.id} value={e.id}>{e.full_name || e.email}</option>)}</select><button type="button" className="icon-button" disabled={sending} onClick={testAssignment}>{sending?"Sending…":"Send test notification"}</button>{testStatus && <small role="status">{testStatus}</small>}</div>}
  </div>;
}
