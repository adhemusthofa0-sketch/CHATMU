"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/app-context";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import type { Friendship, Profile } from "@/lib/types";
import { cn, errText, fetchProfiles } from "@/lib/utils";

type Tab = "friends" | "requests" | "search";

export default function FriendsPage() {
  const { sb, me, tick, onlineIds, toast, pendingRequests } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("friends");
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [profiles, setProfiles] = useState<Map<string, Profile>>(new Map());
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await sb.from("friendships").select("*").order("created_at", { ascending: false });
    const list = (data ?? []) as Friendship[];
    const ids = list.map((f) => (f.requester_id === me.id ? f.addressee_id : f.requester_id));
    const map = await fetchProfiles(sb, ids);
    setFriendships(list);
    setProfiles(map);
    setLoading(false);
  }, [sb, me.id]);

  useEffect(() => {
    load();
  }, [load, tick]);

  // pencarian
  useEffect(() => {
    const q = query.trim().toLowerCase().replace(/^@/, "").replace(/[^a-z0-9_.]/g, "");
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    let alive = true;
    const t = setTimeout(async () => {
      const { data } = await sb
        .from("profiles")
        .select("*")
        .ilike("username", `%${q.replace(/_/g, "\\_")}%`)
        .neq("id", me.id)
        .limit(20);
      if (!alive) return;
      const rows = (data ?? []) as Profile[];
      rows.sort((a, b) => Number(b.username.startsWith(q)) - Number(a.username.startsWith(q)));
      setResults(rows);
      setSearching(false);
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [sb, query, me.id]);

  const relationOf = (id: string) =>
    friendships.find((f) => (f.requester_id === me.id ? f.addressee_id : f.requester_id) === id);
  const otherOf = (f: Friendship) => profiles.get(f.requester_id === me.id ? f.addressee_id : f.requester_id);

  const friends = friendships.filter((f) => f.status === "accepted");
  const incoming = friendships.filter((f) => f.status === "pending" && f.addressee_id === me.id);
  const outgoing = friendships.filter((f) => f.status === "pending" && f.requester_id === me.id);

  async function openChat(userId: string) {
    setBusy(userId);
    const { data, error } = await sb.rpc("get_or_create_direct", { p_other: userId });
    setBusy(null);
    if (error) return toast(errText(error), "error");
    router.push(`/chat/${data}`);
  }

  async function addFriend(userId: string) {
    setBusy(userId);
    const { data, error } = await sb.rpc("send_friend_request", { p_target: userId });
    setBusy(null);
    if (error) return toast(errText(error), "error");
    toast(data === "accepted" ? "Kalian sekarang berteman 🎉" : data === "already_sent" ? "Permintaan sudah dikirim" : "Permintaan pertemanan terkirim");
    load();
  }

  async function respond(f: Friendship, accept: boolean) {
    setBusy(f.id);
    const { error } = await sb.rpc("respond_friend_request", { p_id: f.id, p_accept: accept });
    setBusy(null);
    if (error) return toast(errText(error), "error");
    toast(accept ? "Permintaan diterima" : "Permintaan ditolak");
    load();
  }

  async function cancel(f: Friendship) {
    setBusy(f.id);
    const { error } = await sb.from("friendships").delete().eq("id", f.id);
    setBusy(null);
    if (error) return toast(errText(error), "error");
    toast("Permintaan dibatalkan");
    load();
  }

  const tabs: Array<[Tab, string, number]> = [
    ["friends", "Teman", friends.length],
    ["requests", "Permintaan", pendingRequests],
    ["search", "Cari", 0],
  ];

  const Row = ({ p, action }: { p: Profile; action: React.ReactNode }) => (
    <li className="anim-msg flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-sm">
      <Link href={`/u/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={p.display_name} src={p.avatar_url} size={48} online={onlineIds.has(p.id)} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{p.display_name}</span>
          <span className="block truncate text-sm text-muted">@{p.username}</span>
        </span>
      </Link>
      {action}
    </li>
  );

  const btn = "rounded-xl px-3.5 py-2 text-sm font-semibold transition active:scale-95 disabled:opacity-50";

  return (
    <div>
      <header className="safe-top sticky top-0 z-20 bg-bg/85 px-4 pb-3 pt-4 backdrop-blur-xl">
        <h1 className="text-brand text-3xl font-extrabold">Teman</h1>
        <div className="mt-3 flex rounded-2xl bg-surface2 p-1">
          {tabs.map(([key, label, count]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={cn(
                "relative flex-1 rounded-xl py-2 text-sm font-semibold transition",
                tab === key ? "bg-surface shadow text-accent" : "text-muted",
              )}
            >
              {label}
              {count > 0 && (
                <span
                  className={cn(
                    "ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] text-white",
                    key === "requests" ? "bg-rose-500" : "bg-accent",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      <div className="space-y-2 px-4 pb-4">
        {tab === "search" && (
          <>
            <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-4 focus-within:border-accent">
              <Icon name="search" size={18} className="text-muted" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari username, mis. budi_santoso"
                autoCapitalize="none"
                className="w-full bg-transparent py-3.5 outline-none"
              />
            </div>
            {query.trim().length < 2 ? (
              <Empty icon="search" title="Cari temanmu" text="Ketik minimal 2 huruf dari username teman yang ingin kamu tambahkan." />
            ) : searching ? (
              <p className="py-8 text-center text-muted">Mencari…</p>
            ) : results.length === 0 ? (
              <Empty icon="userX" title="Tidak ditemukan" text="Pastikan username diketik dengan benar." />
            ) : (
              <ul className="space-y-2">
                {results.map((p) => {
                  const rel = relationOf(p.id);
                  let action: React.ReactNode;
                  if (!rel)
                    action = (
                      <button disabled={busy === p.id} onClick={() => addFriend(p.id)} className={cn(btn, "bg-brand text-white")}>
                        Tambah
                      </button>
                    );
                  else if (rel.status === "accepted")
                    action = (
                      <button disabled={busy === p.id} onClick={() => openChat(p.id)} className={cn(btn, "bg-accent/10 text-accent")}>
                        Chat
                      </button>
                    );
                  else if (rel.requester_id === me.id)
                    action = <span className="rounded-xl bg-surface2 px-3.5 py-2 text-sm font-semibold text-muted">Terkirim</span>;
                  else
                    action = (
                      <button disabled={busy === rel.id} onClick={() => respond(rel, true)} className={cn(btn, "bg-brand text-white")}>
                        Terima
                      </button>
                    );
                  return <Row key={p.id} p={p} action={action} />;
                })}
              </ul>
            )}
          </>
        )}

        {tab === "friends" &&
          (loading ? (
            <p className="py-10 text-center text-muted">Memuat…</p>
          ) : friends.length === 0 ? (
            <Empty
              icon="users"
              title="Belum ada teman"
              text="Cari teman lewat username lalu kirim permintaan pertemanan."
              action={
                <button onClick={() => setTab("search")} className={cn(btn, "bg-brand text-white")}>
                  Cari teman
                </button>
              }
            />
          ) : (
            <ul className="space-y-2">
              {friends
                .map((f) => otherOf(f))
                .filter((p): p is Profile => !!p)
                .sort((a, b) => a.display_name.localeCompare(b.display_name))
                .map((p) => (
                  <Row
                    key={p.id}
                    p={p}
                    action={
                      <button
                        disabled={busy === p.id}
                        onClick={() => openChat(p.id)}
                        className="grid h-10 w-10 place-items-center rounded-full bg-accent/10 text-accent transition active:scale-90"
                        aria-label={`Chat dengan ${p.display_name}`}
                      >
                        <Icon name="chat" size={19} />
                      </button>
                    }
                  />
                ))}
            </ul>
          ))}

        {tab === "requests" && (
          <>
            {incoming.length === 0 && outgoing.length === 0 && (
              <Empty icon="userPlus" title="Tidak ada permintaan" text="Permintaan pertemanan yang masuk akan muncul di sini." />
            )}
            {incoming.length > 0 && (
              <>
                <h2 className="px-1 pt-2 text-sm font-bold text-muted">Masuk ({incoming.length})</h2>
                <ul className="space-y-2">
                  {incoming.map((f) => {
                    const p = otherOf(f);
                    if (!p) return null;
                    return (
                      <Row
                        key={f.id}
                        p={p}
                        action={
                          <span className="flex gap-1.5">
                            <button disabled={busy === f.id} onClick={() => respond(f, true)} className={cn(btn, "bg-brand text-white")}>
                              Terima
                            </button>
                            <button disabled={busy === f.id} onClick={() => respond(f, false)} className={cn(btn, "bg-surface2")}>
                              Tolak
                            </button>
                          </span>
                        }
                      />
                    );
                  })}
                </ul>
              </>
            )}
            {outgoing.length > 0 && (
              <>
                <h2 className="px-1 pt-3 text-sm font-bold text-muted">Terkirim ({outgoing.length})</h2>
                <ul className="space-y-2">
                  {outgoing.map((f) => {
                    const p = otherOf(f);
                    if (!p) return null;
                    return (
                      <Row
                        key={f.id}
                        p={p}
                        action={
                          <button disabled={busy === f.id} onClick={() => cancel(f)} className={cn(btn, "bg-surface2")}>
                            Batalkan
                          </button>
                        }
                      />
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Empty({ icon, title, text, action }: { icon: string; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="anim-fade flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-3xl bg-brand text-white shadow-brand">
        <Icon name={icon} size={28} />
      </span>
      <h3 className="mt-2 text-lg font-bold">{title}</h3>
      <p className="max-w-xs text-sm text-muted">{text}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
