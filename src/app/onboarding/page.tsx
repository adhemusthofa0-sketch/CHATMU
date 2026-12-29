"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { LogoSvg } from "@/components/Logo";
import { SetupNotice } from "@/components/SetupNotice";
import { UsernameField, useUsernameCheck } from "@/components/UsernameField";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { errText } from "@/lib/utils";

function Onboarding() {
  const sb = useMemo(() => getSupabase(), []);
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState("");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const state = useUsernameCheck(sb, username);

  useEffect(() => {
    (async () => {
      const { data } = await sb.auth.getUser();
      const user = data.user;
      if (!user) return router.replace("/login");
      const { data: existing } = await sb.from("profiles").select("id").eq("id", user.id).maybeSingle();
      if (existing) return router.replace("/chat");
      const meta = (user.user_metadata ?? {}) as Record<string, string>;
      setUserId(user.id);
      setName((meta.full_name || meta.name || "").slice(0, 50));
      setAvatar(meta.avatar_url || meta.picture || null);
      const guess = (user.email?.split("@")[0] ?? "").toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 16);
      setUsername(guess.length >= 3 ? guess : "");
      setReady(true);
    })();
  }, [sb, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state !== "available" || !name.trim()) return;
    setSaving(true);
    setError("");
    const { error } = await sb.from("profiles").insert({
      id: userId,
      username: username.trim().toLowerCase(),
      display_name: name.trim(),
      avatar_url: avatar,
    });
    if (error) {
      setError(error.code === "23505" ? "Username baru saja dipakai orang lain. Pilih yang lain." : errText(error));
      setSaving(false);
      return;
    }
    router.replace("/chat");
  }

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="anim-float">
          <LogoSvg size={84} />
        </div>
      </div>
    );
  }

  const canSubmit = state === "available" && name.trim().length > 0 && !saving;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="anim-pop rounded-[32px] border border-line bg-surface p-6 shadow-xl">
        <div className="mb-5 flex items-center gap-3">
          <LogoSvg size={44} />
          <div>
            <h1 className="text-xl font-extrabold">Lengkapi profilmu</h1>
            <p className="text-sm text-muted">Satu langkah lagi sebelum mulai ngobrol.</p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="flex justify-center">
            <Avatar name={name || "?"} src={avatar} size={88} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold">Nama</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
              placeholder="Nama yang dilihat temanmu"
              className="w-full rounded-2xl border border-line bg-surface px-4 py-3.5 outline-none transition-colors focus:border-accent"
            />
          </div>
          <UsernameField value={username} onChange={setUsername} state={state} />
          {error && <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-500">{error}</p>}
          <button
            disabled={!canSubmit}
            className="w-full rounded-2xl bg-brand py-4 font-bold text-white shadow-brand transition active:scale-[0.98] disabled:opacity-40"
          >
            {saving ? "Menyimpan…" : "Mulai pakai CHATMU"}
          </button>
          <button
            type="button"
            onClick={async () => {
              await sb.auth.signOut();
              router.replace("/login");
            }}
            className="w-full text-sm text-muted underline"
          >
            Keluar dan pakai akun lain
          </button>
        </form>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  if (!supabaseConfigured) return <SetupNotice />;
  return <Onboarding />;
}
