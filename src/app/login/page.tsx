"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogoSvg } from "@/components/Logo";
import { Icon } from "@/components/Icon";
import { SetupNotice } from "@/components/SetupNotice";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { errText } from "@/lib/utils";

function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function LoginInner() {
  const params = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(params.get("error") ? "Login gagal. Silakan coba lagi." : "");

  async function signIn() {
    setLoading(true);
    setError("");
    const { error } = await getSupabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError(errText(error));
      setLoading(false);
    }
  }

  const features = [
    ["chat", "Chat waktu nyata, pribadi maupun grup"],
    ["users", "Cari teman lewat username"],
    ["check2", "Status terkirim, dibaca, dan mengetik"],
  ];

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-brand text-white">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-20 -right-16 h-80 w-80 rounded-full bg-cyan-300/20 blur-3xl" />

      <div className="safe-top relative mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 pt-10 text-center">
        <div className="anim-float drop-shadow-2xl">
          <LogoSvg size={108} />
        </div>
        <h1 className="mt-6 text-5xl font-extrabold tracking-tight">CHATMU</h1>
        <p className="mt-3 max-w-xs text-lg text-white/90">Ngobrol dengan orang-orang terdekatmu, kapan saja.</p>

        <ul className="mt-8 space-y-3 text-left">
          {features.map(([icon, text]) => (
            <li key={text} className="flex items-center gap-3 text-white/95">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/20">
                <Icon name={icon} size={18} />
              </span>
              <span className="text-sm font-medium">{text}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="safe-bottom relative mx-auto w-full max-w-md rounded-t-[32px] bg-surface p-6 text-ink shadow-2xl">
        <h2 className="text-xl font-bold">Selamat datang 👋</h2>
        <p className="mb-5 mt-1 text-sm text-muted">Masuk dengan akun Google untuk mulai. Tanpa kata sandi tambahan.</p>
        {error && <p className="mb-3 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-500">{error}</p>}
        <button
          onClick={signIn}
          disabled={loading}
          className="flex w-full items-center justify-center gap-3 rounded-2xl border border-line bg-surface px-5 py-4 font-semibold shadow-sm transition hover:shadow-md active:scale-[0.98] disabled:opacity-60"
        >
          <GoogleG />
          {loading ? "Mengalihkan ke Google…" : "Masuk dengan Google"}
        </button>
        <p className="mt-4 text-center text-xs text-muted">
          Dengan masuk, kamu menyetujui penggunaan CHATMU secara wajar dan saling menghormati.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  if (!supabaseConfigured) return <SetupNotice />;
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}
