"use client";
import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
const appId = "13d8e889-76ab-4ffa-b287-dc7e254f3900";
let sdkPromise: Promise<any> | undefined;
let identityQueue: Promise<unknown> = Promise.resolve();
function serial<T>(action: () => Promise<T>): Promise<T> {
  const job = identityQueue.then(action, action);
  identityQueue = job.catch(() => {});
  return job;
}
function getSDK(): Promise<any> {
  if (!sdkPromise) sdkPromise = new Promise((resolve, reject) => {
    const w = window as any;
    w.OneSignalDeferred = w.OneSignalDeferred || [];
    w.OneSignalDeferred.push(async (sdk: any) => {
      try {
        await sdk.init({ appId, serviceWorkerPath: "OneSignalSDKWorker.js", notifyButton: { enable: false }, promptOptions: { slidedown: { prompts: [{ type: "push", autoPrompt: false }] } }, welcomeNotification: { disable: true } });
        resolve(sdk);
      } catch (error) { reject(error); }
    });
    const script = document.createElement("script");
    script.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
    script.async = true;
    script.onerror = () => reject(new Error("Push SDK could not load"));
    document.head.appendChild(script);
  });
  return sdkPromise;
}
async function identity(token: string, userId: string) {
  const res = await fetch("/api/push/identity", { method: "POST", headers: { Authorization: "Bearer " + token }, cache: "no-store" });
  if (!res.ok) throw new Error("Push identity not configured");
  const data = await res.json();
  if (data.externalId !== userId) throw new Error("Account mismatch");
  return data.jwt as string;
}
export async function disconnectPush() {
  if (!sdkPromise) return;
  try { await Promise.race([serial(async () => { const sdk = await getSDK(); await sdk.logout(); }), new Promise(resolve => setTimeout(resolve, 3000))]); } catch {}
}
export function PushControl({userId,accessToken}:{userId:string;accessToken:string}) {
  const [state,setState] = useState("Preparing alerts…");
  const [sdk,setSdk] = useState<any>(null);
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  useEffect(() => {
    let cancelled = false;
    let instance: any;
    const refresh = async (event: any) => {
      if (cancelled || event.externalId !== userId) return;
      try { await instance.updateUserJwt(userId, await identity(tokenRef.current,userId)); } catch {}
    };
    const sync = () => { if (!cancelled) setState(instance.User.PushSubscription.optedIn ? "Alerts enabled" : "Enable alerts"); };
    void serial(async () => {
      const jwt = await identity(tokenRef.current,userId);
      if (cancelled) return;
      instance = await getSDK();
      if (cancelled) return;
      if (!instance.Notifications.isPushSupported()) { setState("Push unsupported"); return; }
      instance.User.addEventListener("userJwtInvalidated", refresh);
      await instance.login(userId, jwt);
      if (cancelled) return;
      instance.User.PushSubscription.addEventListener("change", sync);
      setSdk(instance); sync();
    }).catch(() => { if (!cancelled) setState("Alerts unavailable"); });
    return () => { cancelled=true; if(instance){ instance.User.removeEventListener("userJwtInvalidated", refresh); instance.User.PushSubscription.removeEventListener("change",sync); } };
  },[userId]);
  async function enable() {
    if (!sdk || sdk.User.externalId !== userId) return;
    try { await sdk.Notifications.requestPermission(); if (sdk.Notifications.permission) await sdk.User.PushSubscription.optIn(); setState(sdk.User.PushSubscription.optedIn ? "Alerts enabled" : "Check browser permissions"); }
    catch { setState("Check browser permissions"); }
  }
  return <button type="button" className="icon-button" title={state} aria-label={state} disabled={!sdk || state==="Alerts enabled"} onClick={enable}><Bell size={18}/><span style={{fontSize:12}}>{state}</span></button>;
}
