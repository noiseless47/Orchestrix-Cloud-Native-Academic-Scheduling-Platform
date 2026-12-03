"use client";

import Script from "next/script";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ShieldCheck } from "lucide-react";

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api").replace(/\/+$/, "");

type GoogleButtonOptions = {
  type: "standard";
  shape: "rectangular";
  theme: "outline";
  text: "signin_with";
  size: "large";
  width: number;
  logo_alignment: "left";
};

type GoogleIdentityApi = {
  accounts: {
    id: {
      initialize: (options: { client_id: string; ux_mode: "redirect"; login_uri: string; auto_select: false }) => void;
      renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdentityApi;
  }
}

const subscribeToOrigin = () => () => {};
const getAppOrigin = () => window.location.origin;
const getServerAppOrigin = () => "";

const signInErrors: Record<string, string> = {
  csrf: "Google sign-in could not be verified. Please try again.",
  configuration: "Google sign-in is not configured on the server yet.",
  account: "Google did not return a verified account. Try another account.",
  domain: "This Google account is not in the allowed organization.",
  verification: "Google sign-in failed. Please try again.",
};

export default function LoginPage() {
  const [scriptFailed, setScriptFailed] = useState(false);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const appOrigin = useSyncExternalStore(subscribeToOrigin, getAppOrigin, getServerAppOrigin);
  const googleButtonRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const googleIdentity = window.google;
    const buttonElement = googleButtonRef.current;
    if (!clientId || !scriptLoaded || !appOrigin || !googleIdentity || !buttonElement) return;

    const loginUri = new URL(`${apiBaseUrl}/auth/google/callback`, appOrigin).toString();
    googleIdentity.accounts.id.initialize({
      client_id: clientId,
      ux_mode: "redirect",
      login_uri: loginUri,
      auto_select: false,
    });
    buttonElement.replaceChildren();
    googleIdentity.accounts.id.renderButton(buttonElement, {
      type: "standard",
      shape: "rectangular",
      theme: "outline",
      text: "signin_with",
      size: "large",
      width: 340,
      logo_alignment: "left",
    });
  }, [appOrigin, scriptLoaded]);

  const search = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("popstate", onChange);
      return () => window.removeEventListener("popstate", onChange);
    },
    () => window.location.search,
    () => "",
  );
  const errorKey = new URLSearchParams(search).get("error");
  const errorMessage = errorKey ? signInErrors[errorKey] ?? "Could not sign in. Please try again." : "";

  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f7f4] px-4 py-10">
      {clientId && <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={() => setScriptLoaded(true)} onError={() => setScriptFailed(true)} />}
      <section className="w-full max-w-[440px] rounded-2xl border border-[#e0e7e1] bg-white p-7 shadow-[0_18px_50px_rgba(27,54,36,0.08)] sm:p-9" aria-labelledby="login-title">
        <div className="mb-8 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-[#236b52] font-[Manrope,sans-serif] text-xl font-extrabold text-white shadow-sm" aria-hidden="true">O</div>
          <div><div className="font-[Manrope,sans-serif] text-lg font-extrabold tracking-tight text-[#202625]">orchestrix</div><div className="text-[9px] font-bold tracking-[0.16em] text-[#8a958e]">ACADEMIC PLANNER</div></div>
        </div>

        <div className="mb-7">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.13em] text-[#39785a]">Welcome</p>
          <h1 id="login-title" className="font-[Manrope,sans-serif] text-2xl font-bold tracking-tight text-[#202625]">Sign in to Orchestrix</h1>
          <p className="mt-2 text-sm leading-6 text-[#68766d]">Use your Google account to access the academic scheduling workspace.</p>
        </div>

        {errorMessage && <p className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">{errorMessage}</p>}

        {!clientId ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950" role="status">
            Google sign-in needs a Web OAuth client ID. Set <code className="font-semibold">GOOGLE_CLIENT_ID</code> for the API and <code className="font-semibold">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> for the frontend.
          </div>
        ) : scriptFailed ? (
          <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">Google sign-in could not load. Check your connection and reload this page.</p>
        ) : (
          <>
            <div ref={googleButtonRef} className="flex min-h-11 justify-center" aria-label="Google sign in button" />
          </>
        )}

        <div className="mt-7 flex items-center justify-center gap-2 border-t border-[#edf0ed] pt-5 text-xs text-[#7a867e]"><ShieldCheck size={15} aria-hidden="true" />Protected with Google sign-in</div>
      </section>
    </main>
  );
}
