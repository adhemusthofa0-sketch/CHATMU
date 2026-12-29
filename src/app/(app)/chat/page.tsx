"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/app-context";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { LogoSvg } from "@/components/Logo";
import { Sheet } from "@/components/Sheet";
import { convName, loadOverview, previewText } from "@/lib/chat";
import type { Friendship, Overview, Profile } from "@/lib/types";
import { cn, errText, fetchProfiles, listTime } from "@/lib/utils";

export default function ChatListPage() {
  const { sb, me, tick, onlineIds, toast } = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<Overview[]>([]);
  const [profiles, setProfiles] = useState<Map<string, Profile>>(new Map());
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [picker, setPicker] = useState(false);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [starting, setStarting] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await loadOverview(sb);
    setRows(res.rows);
    setProfiles(res.profiles);
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    load();
  }, [load, tick]);

  async function openPicker() {
    setPicker(true);
    const { data } = await sb.from("friendships").select("*").eq("status", "accepted");
    const ids = ((data ?? []) as Friendship[]).map((f) => (f.requester_id === me.id ? f.addressee_id : f.requester_id));
    const map = await fetchProfiles(sb, ids);
    setFriends(Array.from(map.values()).sort((a, b) => a.display_name.localeCompare(b.display_name)));
  }

  async function startChat(id: string) {
    setStarting(id);
    const { data, error } = await sb.rpc("get_or_create_direct", { p_other: id });
    setStarting(null);
    if (error) return toast(errText(error), "error");
    setPicker(false);
    router.push(`/chat/${data}`);
  }

  const filtered = rows.filter((r) => convName(r, profiles).toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div>
      <header className="safe-top sticky top-0 z-20 bg-bg/85 px-4 pb-3 pt-4 backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <LogoSvg size={34} />
            <h1 className="text-brand text-3xl font-extrabold tracking-tight">CHATMU</h1>
          </div>
          <Link href="/profile" aria-label="Profilku">
            <Avatar name={me.display_name} src={me.avatar_url} size={38} />
          </Link>
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-surface2 px-4">
          <Icon name="search" size={18} className="text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari percakapan"
            className="w-full bg-transparent py-3 outline-none placeholder:text-muted"
          />
          {q && (
            <button onClick={() => setQ("")} aria-label="Hapus pencarian">
              <Icon name="close" size={16} className="text-muted" />
            </button>
          )}
        </div>
      </header>

      <div className="px-2">
        {loading ? (
          <div className="space-y-3 p-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex animate-pulse items-center gap-3">
                <div className="h-14 w-14 rounded-full bg-surface2" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/3 rounded bg-surface2" />
                  <div className="h-3 w-2/3 rounded bg-surface2" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="anim-fade flex flex-col items-center gap-2 px-8 py-16 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-[28px] bg-brand text-white shadow-brand">
              <Icon name="chat" size={34} />
            </span>
            <h2 className="mt-3 text-xl font-bold">{q ? "Tidak ada hasil" : "Belum ada percakapan"}</h2>
            <p className="max-w-xs text-sm text-muted">
              {q ? "Coba kata kunci lain." : "Tambahkan teman lewat username, lalu mulai ngobrol."}
            </p>
            {!q && (
              <div className="mt-3 flex gap-2">
                <Link href="/friends" className="rounded-2xl bg-brand px-5 py-3 font-semibold text-white shadow-brand">
                  Cari teman
                </Link>
                <button onClick={openPicker} className="rounded-2xl bg-surface2 px-5 py-3 font-semibold">
                  Chat baru
                </button>
              </div>
            )}
          </div>
        ) : (
          <ul>
            {filtered.map((r) => {
              const other = r.other_user_id ? profiles.get(r.other_user_id) : undefined;
              const name = convName(r, profiles);
              const unread = Number(r.unread_count);
              return (
                <li key={r.conv_id}>
                  <Link
                    href={`/chat/${r.conv_id}`}
                    className="anim-msg flex items-center gap-3 rounded-2xl p-3 transition hover:bg-surface active:scale-[0.99]"
                  >
                    <Avatar
                      name={name}
                      src={r.conv_type === "group" ? r.conv_avatar : other?.avatar_url}
                      size={56}
                      online={!!r.other_user_id && onlineIds.has(r.other_user_id)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-bold">{name}</span>
                        <span className={cn("shrink-0 text-xs", unread > 0 ? "font-bold text-accent" : "text-muted")}>
                          {r.last_created ? listTime(r.last_created) : ""}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn("truncate text-sm", unread > 0 ? "font-semibold" : "text-muted")}>
                          {previewText(r, me.id)}
                        </span>
                        {unread > 0 && (
                          <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-white">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <button
        onClick={openPicker}
        aria-label="Chat baru"
        className="safe-bottom fixed bottom-24 right-4 z-20 grid h-14 w-14 place-items-center rounded-[20px] bg-brand text-white shadow-brand transition active:scale-90 md:right-[calc(50%-20rem)]"
      >
        <Icon name="plus" size={26} />
      </button>

      <Sheet open={picker} onClose={() => setPicker(false)} title="Chat baru">
        {friends.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-muted">Kamu belum punya teman. Tambahkan teman dulu untuk memulai chat.</p>
            <Link href="/friends" onClick={() => setPicker(false)} className="mt-4 inline-block rounded-2xl bg-brand px-5 py-3 font-semibold text-white">
              Cari teman
            </Link>
          </div>
        ) : (
          <ul className="space-y-1">
            {friends.map((p) => (
              <li key={p.id}>
                <button
                  disabled={starting === p.id}
                  onClick={() => startChat(p.id)}
                  className="flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition hover:bg-surface2 disabled:opacity-50"
                >
                  <Avatar name={p.display_name} src={p.avatar_url} size={44} online={onlineIds.has(p.id)} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{p.display_name}</span>
                    <span className="block truncate text-sm text-muted">@{p.username}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </div>
  );
}
