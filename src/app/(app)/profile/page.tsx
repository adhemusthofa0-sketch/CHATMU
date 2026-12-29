"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/app-context";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { UsernameField, useUsernameCheck } from "@/components/UsernameField";
import { applyTheme, getTheme, type ThemeMode } from "@/lib/theme";
import type { Profile } from "@/lib/types";
import { cn, errText, fetchProfiles, resizeImage } from "@/lib/utils";

const STATUS_PRESETS = ["Tersedia", "Sibuk", "Di sekolah", "Di kantor", "Sedang rapat", "Hanya darurat", "Lagi santai"];

type InstallEvent = Event & { prompt: () => Promise<void> };

export default function ProfilePage() {
  const { sb, me, setMe, toast, confirm, signOut } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(me.display_name);
  const [bio, setBio] = useState(me.bio);
  const [status, setStatus] = useState(me.status);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [username, setUsername] = useState(me.username);
  const [savingUsername, setSavingUsername] = useState(false);
  const usernameState = useUsernameCheck(sb, username, me.username);

  const [theme, setThemeState] = useState<ThemeMode>("system");
  const [blocked, setBlocked] = useState<Profile[]>([]);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);

  useEffect(() => setThemeState(getTheme()), []);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const loadBlocked = useCallback(async () => {
    const { data } = await sb.from("blocks").select("blocked_id").eq("blocker_id", me.id);
    const ids = ((data ?? []) as Array<{ blocked_id: string }>).map((b) => b.blocked_id);
    const map = await fetchProfiles(sb, ids);
    setBlocked(Array.from(map.values()));
  }, [sb, me.id]);

  useEffect(() => {
    loadBlocked();
  }, [loadBlocked]);

  const dirty = name.trim() !== me.display_name || bio.trim() !== me.bio || status.trim() !== me.status;

  async function saveProfile() {
    if (!name.trim()) return toast("Nama tidak boleh kosong", "error");
    setSavingProfile(true);
    const { data, error } = await sb
      .from("profiles")
      .update({ display_name: name.trim(), bio: bio.trim(), status: status.trim() })
      .eq("id", me.id)
      .select()
      .single();
    setSavingProfile(false);
    if (error) return toast(errText(error), "error");
    setMe(data as Profile);
    toast("Profil disimpan");
  }

  async function saveUsername() {
    setSavingUsername(true);
    const { data, error } = await sb
      .from("profiles")
      .update({ username: username.trim().toLowerCase() })
      .eq("id", me.id)
      .select()
      .single();
    setSavingUsername(false);
    if (error) return toast(error.code === "23505" ? "Username sudah dipakai" : errText(error), "error");
    setMe(data as Profile);
    toast("Username diubah");
  }

  async function onPickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Pilih file gambar", "error");
    setUploading(true);
    try {
      const blob = await resizeImage(file, 512);
      const path = `${me.id}/avatar-${Date.now()}.jpg`;
      const { error } = await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: true });
      if (error) throw error;
      const { data: pub } = sb.storage.from("avatars").getPublicUrl(path);
      const { data, error: e2 } = await sb.from("profiles").update({ avatar_url: pub.publicUrl }).eq("id", me.id).select().single();
      if (e2) throw e2;
      setMe(data as Profile);
      toast("Foto profil diperbarui");
    } catch (err) {
      toast(errText(err, "Gagal mengunggah foto"), "error");
    } finally {
      setUploading(false);
    }
  }

  async function removeAvatar() {
    const { data, error } = await sb.from("profiles").update({ avatar_url: null }).eq("id", me.id).select().single();
    if (error) return toast(errText(error), "error");
    setMe(data as Profile);
    toast("Foto profil dihapus");
  }

  async function unblock(p: Profile) {
    const { error } = await sb.from("blocks").delete().eq("blocker_id", me.id).eq("blocked_id", p.id);
    if (error) return toast(errText(error), "error");
    toast(`${p.display_name} dibuka blokirnya`);
    loadBlocked();
  }

  async function install() {
    if (installEvent) {
      await installEvent.prompt();
      setInstallEvent(null);
    } else {
      toast("Android/Chrome: menu ⋮ → Pasang aplikasi. iPhone: tombol Bagikan → Tambah ke Layar Utama.");
    }
  }

  const card = "rounded-[24px] bg-surface p-5 shadow-sm";
  const input = "w-full rounded-2xl border border-line bg-surface px-4 py-3.5 outline-none transition-colors focus:border-accent";

  return (
    <div className="pb-6">
      <header className="safe-top relative overflow-hidden bg-brand px-4 pb-20 pt-5 text-white">
        <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10 blur-xl" />
        <h1 className="text-3xl font-extrabold">Profil</h1>
      </header>

      <div className="-mt-14 space-y-4 px-4">
        <section className={cn(card, "anim-pop text-center")}>
          <div className="relative mx-auto -mt-16 w-fit rounded-full bg-surface p-1.5">
            <Avatar name={me.display_name} src={me.avatar_url} size={104} />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="absolute bottom-1 right-1 grid h-9 w-9 place-items-center rounded-full bg-brand text-white shadow-brand transition active:scale-90"
              aria-label="Ganti foto profil"
            >
              <Icon name="camera" size={18} />
            </button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickAvatar} />
          </div>
          <p className="mt-2 text-sm text-muted">{uploading ? "Mengunggah foto…" : `@${me.username}`}</p>
          {me.avatar_url && !uploading && (
            <button onClick={removeAvatar} className="mt-1 text-xs text-rose-500 underline">
              Hapus foto
            </button>
          )}
          <Link href={`/u/${me.username}`} className="mt-3 inline-block text-sm font-semibold text-accent">
            Lihat profil publikku →
          </Link>
        </section>

        <section className={cn(card, "space-y-4")}>
          <h2 className="font-bold">Info profil</h2>
          <div>
            <label className="mb-1.5 block text-sm font-semibold">Nama</label>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} className={input} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold">Bio</label>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} rows={3} className={input} placeholder="Ceritakan sedikit tentang dirimu" />
            <p className="mt-1 text-right text-xs text-muted">{bio.length}/160</p>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold">Status</label>
            <input value={status} onChange={(e) => setStatus(e.target.value)} maxLength={80} className={input} />
            <div className="mt-2 flex flex-wrap gap-2">
              {STATUS_PRESETS.map((s) => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold transition",
                    status === s ? "bg-brand text-white" : "bg-surface2 text-muted hover:text-ink",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={saveProfile}
            disabled={!dirty || savingProfile}
            className="w-full rounded-2xl bg-brand py-3.5 font-bold text-white shadow-brand transition active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
          >
            {savingProfile ? "Menyimpan…" : "Simpan perubahan"}
          </button>
        </section>

        <section className={cn(card, "space-y-3")}>
          <h2 className="font-bold">Username</h2>
          <UsernameField value={username} onChange={setUsername} state={usernameState} />
          <button
            onClick={saveUsername}
            disabled={usernameState !== "available" || savingUsername}
            className="w-full rounded-2xl bg-brand py-3.5 font-bold text-white transition active:scale-[0.98] disabled:opacity-40"
          >
            {savingUsername ? "Menyimpan…" : "Ubah username"}
          </button>
        </section>

        <section className={cn(card, "space-y-3")}>
          <h2 className="font-bold">Tampilan</h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["light", "Terang", "sun"],
                ["dark", "Gelap", "moon"],
                ["system", "Otomatis", "info"],
              ] as const
            ).map(([mode, label, icon]) => (
              <button
                key={mode}
                onClick={() => {
                  applyTheme(mode);
                  setThemeState(mode);
                }}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-2xl border py-3 text-sm font-semibold transition",
                  theme === mode ? "border-accent bg-accent/10 text-accent" : "border-line text-muted",
                )}
              >
                <Icon name={icon} size={20} />
                {label}
              </button>
            ))}
          </div>
          <button onClick={install} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-surface2 py-3.5 font-semibold">
            <Icon name="download" size={19} /> Pasang aplikasi di HP
          </button>
        </section>

        <section className={cn(card, "space-y-3")}>
          <h2 className="font-bold">Pengguna diblokir</h2>
          {blocked.length === 0 ? (
            <p className="text-sm text-muted">Kamu belum memblokir siapa pun.</p>
          ) : (
            <ul className="space-y-2">
              {blocked.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Avatar name={p.display_name} src={p.avatar_url} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.display_name}</span>
                    <span className="block truncate text-xs text-muted">@{p.username}</span>
                  </span>
                  <button onClick={() => unblock(p)} className="rounded-xl bg-surface2 px-3.5 py-2 text-sm font-semibold">
                    Buka blokir
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <button
          onClick={async () => {
            const ok = await confirm({ title: "Keluar dari CHATMU?", message: "Kamu bisa masuk lagi kapan saja dengan akun Google.", confirmLabel: "Keluar", danger: true });
            if (ok) signOut();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/40 py-3.5 font-bold text-rose-500 transition active:scale-[0.98]"
        >
          <Icon name="logout" size={20} /> Keluar akun
        </button>
        <p className="pb-2 text-center text-xs text-muted">CHATMU · Tahap 1</p>
      </div>
    </div>
  );
}
