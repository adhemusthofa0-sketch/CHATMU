"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useApp } from "@/components/app-context";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { Sheet } from "@/components/Sheet";
import type { Friendship, Profile } from "@/lib/types";
import { cn, errText, lastSeenText } from "@/lib/utils";

type Stats = { friends: number; followers: number; following: number };

export default function UserPage() {
  const { username } = useParams<{ username: string }>();
  const { sb, me, tick, onlineIds, toast, confirm } = useApp();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [friendship, setFriendship] = useState<Friendship | null>(null);
  const [following, setFollowing] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [stats, setStats] = useState<Stats>({ friends: 0, followers: 0, following: 0 });
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);

  const load = useCallback(async () => {
    const { data } = await sb.from("profiles").select("*").eq("username", String(username).toLowerCase()).maybeSingle();
    const p = data as Profile | null;
    setProfile(p);
    if (!p) {
      setLoading(false);
      return;
    }
    const [fr, fo, bl, st] = await Promise.all([
      sb.from("friendships").select("*")
        .or(`and(requester_id.eq.${me.id},addressee_id.eq.${p.id}),and(requester_id.eq.${p.id},addressee_id.eq.${me.id})`)
        .maybeSingle(),
      sb.from("follows").select("follower_id").eq("follower_id", me.id).eq("following_id", p.id).maybeSingle(),
      sb.from("blocks").select("blocked_id").eq("blocker_id", me.id).eq("blocked_id", p.id).maybeSingle(),
      sb.rpc("profile_stats", { p_user: p.id }),
    ]);
    setFriendship((fr.data as Friendship | null) ?? null);
    setFollowing(!!fo.data);
    setBlocked(!!bl.data);
    if (st.data) setStats(st.data as Stats);
    setLoading(false);
  }, [sb, username, me.id]);

  useEffect(() => {
    load();
  }, [load, tick]);

  async function run(fn: () => Promise<{ error: unknown } | { data: unknown; error: unknown }>, ok?: string) {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (res.error) {
      toast(errText(res.error), "error");
      return null;
    }
    if (ok) toast(ok);
    await load();
    return res;
  }

  if (loading) return <p className="py-20 text-center text-muted">Memuat…</p>;

  if (!profile) {
    return (
      <div className="px-6 py-24 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-surface2 text-muted">
          <Icon name="userX" size={28} />
        </span>
        <h1 className="mt-4 text-xl font-bold">Pengguna tidak ditemukan</h1>
        <p className="mt-1 text-sm text-muted">@{username} tidak ada atau tidak dapat dilihat.</p>
        <button onClick={() => router.back()} className="mt-5 rounded-2xl bg-brand px-6 py-3 font-semibold text-white">
          Kembali
        </button>
      </div>
    );
  }

  const isMe = profile.id === me.id;
  const online = onlineIds.has(profile.id);
  const isFriend = friendship?.status === "accepted";
  const sent = friendship?.status === "pending" && friendship.requester_id === me.id;
  const received = friendship?.status === "pending" && friendship.addressee_id === me.id;

  const primary = "flex-1 rounded-2xl py-3.5 font-bold transition active:scale-[0.97] disabled:opacity-50";

  async function startChat() {
    if (!profile) return;
    setBusy(true);
    const { data, error } = await sb.rpc("get_or_create_direct", { p_other: profile.id });
    setBusy(false);
    if (error) return toast(errText(error), "error");
    router.push(`/chat/${data}`);
  }

  return (
    <div>
      <div className="relative bg-brand px-4 pb-16 pt-4 text-white">
        <div className="safe-top flex items-center justify-between">
          <button onClick={() => router.back()} className="rounded-full bg-white/20 p-2" aria-label="Kembali">
            <Icon name="back" />
          </button>
          {!isMe && (
            <button onClick={() => setMenu(true)} className="rounded-full bg-white/20 px-4 py-2 text-sm font-semibold">
              Lainnya
            </button>
          )}
        </div>
      </div>

      <div className="relative -mt-12 px-4">
        <div className="anim-pop rounded-[28px] bg-surface p-5 pt-0 text-center shadow-lg">
          <div className="-mt-10 flex justify-center">
            <div className="rounded-full bg-surface p-1.5">
              <Avatar name={profile.display_name} src={profile.avatar_url} size={92} online={online} />
            </div>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold">{profile.display_name}</h1>
          <p className="text-muted">@{profile.username}</p>
          <p className="mt-2 text-sm font-medium text-accent">{profile.status}</p>
          {profile.bio && <p className="mx-auto mt-2 max-w-sm whitespace-pre-wrap text-sm">{profile.bio}</p>}
          {!isMe && (
            <p className="mt-2 text-xs text-muted">{online ? "● Online" : lastSeenText(profile.last_seen)}</p>
          )}

          <div className="mt-4 grid grid-cols-3 divide-x divide-line rounded-2xl bg-surface2 py-3">
            {[
              ["Teman", stats.friends],
              ["Pengikut", stats.followers],
              ["Mengikuti", stats.following],
            ].map(([label, n]) => (
              <div key={label}>
                <div className="text-lg font-extrabold">{n}</div>
                <div className="text-xs text-muted">{label}</div>
              </div>
            ))}
          </div>

          {isMe ? (
            <Link href="/profile" className="mt-4 block rounded-2xl bg-brand py-3.5 font-bold text-white">
              Edit profil
            </Link>
          ) : blocked ? (
            <div className="mt-4 space-y-3">
              <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-500">Kamu memblokir pengguna ini.</p>
              <button
                disabled={busy}
                onClick={() => run(async () => sb.from("blocks").delete().eq("blocker_id", me.id).eq("blocked_id", profile.id), "Blokir dibuka")}
                className={cn(primary, "w-full bg-surface2")}
              >
                Buka blokir
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              <div className="flex gap-2.5">
                {isFriend && (
                  <button disabled={busy} onClick={startChat} className={cn(primary, "bg-brand text-white shadow-brand")}>
                    Kirim pesan
                  </button>
                )}
                {!friendship && (
                  <button
                    disabled={busy}
                    onClick={() => run(async () => sb.rpc("send_friend_request", { p_target: profile.id }), "Permintaan pertemanan terkirim")}
                    className={cn(primary, "bg-brand text-white shadow-brand")}
                  >
                    Tambah teman
                  </button>
                )}
                {sent && (
                  <button
                    disabled={busy}
                    onClick={() => run(async () => sb.from("friendships").delete().eq("id", friendship!.id), "Permintaan dibatalkan")}
                    className={cn(primary, "bg-surface2")}
                  >
                    Batalkan permintaan
                  </button>
                )}
                {received && (
                  <>
                    <button
                      disabled={busy}
                      onClick={() => run(async () => sb.rpc("respond_friend_request", { p_id: friendship!.id, p_accept: true }), "Permintaan diterima")}
                      className={cn(primary, "bg-brand text-white shadow-brand")}
                    >
                      Terima
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => run(async () => sb.rpc("respond_friend_request", { p_id: friendship!.id, p_accept: false }), "Permintaan ditolak")}
                      className={cn(primary, "bg-surface2")}
                    >
                      Tolak
                    </button>
                  </>
                )}
              </div>
              <button
                disabled={busy}
                onClick={() =>
                  following
                    ? run(async () => sb.from("follows").delete().eq("follower_id", me.id).eq("following_id", profile.id), "Berhenti mengikuti")
                    : run(async () => sb.from("follows").insert({ follower_id: me.id, following_id: profile.id }), "Sekarang kamu mengikuti")
                }
                className={cn(primary, "w-full", following ? "bg-surface2" : "border border-accent text-accent")}
              >
                {following ? "Berhenti mengikuti" : "Ikuti"}
              </button>
            </div>
          )}
        </div>
      </div>

      <Sheet open={menu} onClose={() => setMenu(false)} title={`@${profile.username}`}>
        <div className="space-y-1">
          {isFriend && (
            <button
              className="flex w-full items-center gap-3 rounded-2xl p-3.5 text-left font-semibold hover:bg-surface2"
              onClick={async () => {
                setMenu(false);
                const ok = await confirm({
                  title: `Hapus ${profile.display_name} dari teman?`,
                  message: "Riwayat chat tetap ada, tetapi kalian perlu berteman lagi untuk memulai chat baru.",
                  confirmLabel: "Hapus teman",
                  danger: true,
                });
                if (ok) run(async () => sb.from("friendships").delete().eq("id", friendship!.id), "Teman dihapus");
              }}
            >
              <Icon name="userX" /> Hapus dari teman
            </button>
          )}
          {!blocked && (
            <button
              className="flex w-full items-center gap-3 rounded-2xl p-3.5 text-left font-semibold text-rose-500 hover:bg-surface2"
              onClick={async () => {
                setMenu(false);
                const ok = await confirm({
                  title: `Blokir ${profile.display_name}?`,
                  message: "Dia tidak bisa mengirim pesan atau permintaan pertemanan kepadamu, dan kalian tidak lagi berteman.",
                  confirmLabel: "Blokir",
                  danger: true,
                });
                if (ok) run(async () => sb.rpc("block_user", { p_target: profile.id }), "Pengguna diblokir");
              }}
            >
              <Icon name="ban" /> Blokir
            </button>
          )}
          <button
            className="flex w-full items-center gap-3 rounded-2xl p-3.5 text-left font-semibold text-rose-500 hover:bg-surface2"
            onClick={() => {
              setMenu(false);
              setReport(true);
            }}
          >
            <Icon name="flag" /> Laporkan
          </button>
        </div>
      </Sheet>
      <ReportSheet open={report} onClose={() => setReport(false)} userId={profile.id} name={profile.display_name} />
    </div>
  );
}
