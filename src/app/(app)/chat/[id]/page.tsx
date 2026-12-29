"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useApp } from "@/components/app-context";
import { Avatar } from "@/components/Avatar";
import { ForwardSheet } from "@/components/ForwardSheet";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import type { Conversation, Member, Message, Pin, Profile, Reaction } from "@/lib/types";
import { cn, dayLabel, errText, fetchProfiles, formatTime, lastSeenText } from "@/lib/utils";

const PAGE = 40;
const QUICK_EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

export default function ChatRoomPage() {
  const { id } = useParams<{ id: string }>();
  return <ChatRoom key={id} id={id} />;
}

function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 break-all" onClick={(e) => e.stopPropagation()}>
            {p}
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

function ChatRoom({ id }: { id: string }) {
  const { sb, me, tick, onlineIds, toast, confirm } = useApp();
  const router = useRouter();

  const [conv, setConv] = useState<Conversation | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [profiles, setProfiles] = useState<Map<string, Profile>>(new Map());
  const [messages, setMessages] = useState<Message[]>([]);
  const [extra, setExtra] = useState<Map<string, Message>>(new Map());
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [detached, setDetached] = useState(false);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [pins, setPins] = useState<Pin[]>([]);
  const [pinIdx, setPinIdx] = useState(0);
  const [typingIds, setTypingIds] = useState<Set<string>>(new Set());
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [selected, setSelected] = useState<Message | null>(null);
  const [forwarding, setForwarding] = useState<Message | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [results, setResults] = useState<Message[]>([]);
  const [searching, setSearching] = useState(false);
  const [iBlocked, setIBlocked] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [showDown, setShowDown] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickRef = useRef(true);
  const prependRef = useRef<number | null>(null);
  const lastIdRef = useRef<string | null>(null);
  const chRef = useRef<ReturnType<typeof sb.channel> | null>(null);
  const subscribedRef = useRef(false);
  const typingTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lastTyping = useRef(0);
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesRef = useRef<Message[]>([]);
  const extraRef = useRef<Map<string, Message>>(new Map());
  const detachedRef = useRef(false);
  messagesRef.current = messages;
  extraRef.current = extra;
  detachedRef.current = detached;

  const otherMember = members.find((m) => m.user_id !== me.id);
  const other = otherMember ? profiles.get(otherMember.user_id) : undefined;
  const isGroup = conv?.type === "group";
  const title = isGroup ? conv?.title || "Grup" : other?.display_name || "Pengguna CHATMU";
  const otherOnline = !!other && onlineIds.has(other.id);
  const unavailable = !isGroup && loaded && !other;

  const byId = useMemo(() => {
    const m = new Map<string, Message>(extra);
    messages.forEach((x) => m.set(x.id, x));
    return m;
  }, [messages, extra]);

  const reactionsByMsg = useMemo(() => {
    const m = new Map<string, Reaction[]>();
    reactions.forEach((r) => m.set(r.message_id, [...(m.get(r.message_id) ?? []), r]));
    return m;
  }, [reactions]);

  const sortedPins = useMemo(
    () => [...pins].sort((a, b) => +new Date(b.pinned_at) - +new Date(a.pinned_at)),
    [pins],
  );
  const pinnedIds = useMemo(() => new Set(pins.map((p) => p.message_id)), [pins]);

  // ---------- util ----------
  const ensureMessages = useCallback(
    async (ids: string[]) => {
      const missing = Array.from(new Set(ids.filter(Boolean))).filter(
        (x) => !messagesRef.current.some((m) => m.id === x) && !extraRef.current.has(x),
      );
      if (missing.length === 0) return;
      const { data } = await sb.from("messages").select("*").in("id", missing);
      if (data && data.length) {
        setExtra((prev) => {
          const n = new Map(prev);
          (data as Message[]).forEach((m) => n.set(m.id, m));
          return n;
        });
      }
    },
    [sb],
  );

  const hydrate = useCallback(
    async (list: Message[]) => {
      if (list.length === 0) return;
      const ids = list.map((m) => m.id);
      const { data } = await sb.from("message_reactions").select("*").in("message_id", ids);
      if (data) {
        setReactions((prev) => {
          const keep = prev.filter((r) => !ids.includes(r.message_id));
          return [...keep, ...(data as Reaction[])];
        });
      }
      await ensureMessages(list.map((m) => m.reply_to).filter((x): x is string => !!x));
    },
    [sb, ensureMessages],
  );

  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    if (readTimer.current) clearTimeout(readTimer.current);
    readTimer.current = setTimeout(() => {
      sb.rpc("mark_conversation_read", { p_conv: id }).then(() => {});
    }, 300);
  }, [sb, id]);

  const loadLatest = useCallback(async () => {
    const { data } = await sb
      .from("messages")
      .select("*")
      .eq("conversation_id", id)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    const list = ((data ?? []) as Message[]).reverse();
    setMessages((prev) => {
      const pending = prev.filter((m) => m._status);
      return [...list, ...pending.filter((p) => !list.some((l) => l.id === p.id))];
    });
    setHasMore(list.length === PAGE);
    setDetached(false);
    stickRef.current = true;
    await hydrate(list);
  }, [sb, id, hydrate]);

  // ---------- muat awal ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: c } = await sb.from("conversations").select("*").eq("id", id).maybeSingle();
      if (!alive) return;
      if (!c) {
        setNotFound(true);
        return;
      }
      setConv(c as Conversation);
      const [mem, pn] = await Promise.all([
        sb.from("conversation_members").select("*").eq("conversation_id", id),
        sb.from("pinned_messages").select("*").eq("conversation_id", id),
      ]);
      const memList = (mem.data ?? []) as Member[];
      const prof = await fetchProfiles(sb, memList.map((m) => m.user_id));
      if (!alive) return;
      setMembers(memList);
      setProfiles(prof);
      const pinList = (pn.data ?? []) as Pin[];
      setPins(pinList);
      ensureMessages(pinList.map((p) => p.message_id));
      const otherId = memList.find((m) => m.user_id !== me.id)?.user_id;
      if (otherId) {
        const { data: b } = await sb.from("blocks").select("blocked_id").eq("blocker_id", me.id).eq("blocked_id", otherId).maybeSingle();
        if (alive) setIBlocked(!!b);
      }
      await loadLatest();
      if (!alive) return;
      setLoaded(true);
      markRead();
    })();
    return () => {
      alive = false;
    };
  }, [sb, id, me.id, loadLatest, ensureMessages, markRead]);

  // ---------- sinkron ulang (setelah koneksi kembali / ada perubahan global) ----------
  useEffect(() => {
    if (!loaded || detachedRef.current) return;
    (async () => {
      const [{ data }, mem] = await Promise.all([
        sb.from("messages").select("*").eq("conversation_id", id).order("created_at", { ascending: false }).limit(PAGE),
        sb.from("conversation_members").select("*").eq("conversation_id", id),
      ]);
      const latest = ((data ?? []) as Message[]).reverse();
      if (mem.data) setMembers(mem.data as Member[]);
      setMessages((prev) => {
        const map = new Map(prev.map((m) => [m.id, m]));
        latest.forEach((m) => map.set(m.id, m));
        return Array.from(map.values()).sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at));
      });
      hydrate(latest);
      markRead();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  // ---------- realtime ----------
  useEffect(() => {
    const timers = typingTimers.current;
    const ch = sb
      .channel(`room-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => {
        const m = p.new as Message;
        if (!detachedRef.current) {
          setMessages((prev) =>
            prev.some((x) => x.id === m.id) ? prev.map((x) => (x.id === m.id ? m : x)) : [...prev, m],
          );
        }
        if (m.reply_to) ensureMessages([m.reply_to]);
        if (m.sender_id !== me.id) {
          markRead();
          setTypingIds((prev) => {
            const n = new Set(prev);
            n.delete(m.sender_id);
            return n;
          });
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => {
        const m = p.new as Message;
        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...m } : x)));
        setExtra((prev) => (prev.has(m.id) ? new Map(prev).set(m.id, m) : prev));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, (p) => {
        if (p.eventType === "DELETE") {
          const o = p.old as { message_id: string; user_id: string };
          setReactions((prev) => prev.filter((r) => !(r.message_id === o.message_id && r.user_id === o.user_id)));
          return;
        }
        const n = p.new as Reaction;
        if (n.conversation_id !== id) return;
        setReactions((prev) => [...prev.filter((r) => !(r.message_id === n.message_id && r.user_id === n.user_id)), n]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "pinned_messages" }, (p) => {
        if (p.eventType === "DELETE") {
          const o = p.old as { message_id: string };
          setPins((prev) => prev.filter((x) => x.message_id !== o.message_id));
          return;
        }
        const n = p.new as Pin;
        if (n.conversation_id !== id) return;
        setPins((prev) => [...prev.filter((x) => x.message_id !== n.message_id), n]);
        ensureMessages([n.message_id]);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter: `conversation_id=eq.${id}` }, (p) => {
        const n = p.new as Member;
        setMembers((prev) => prev.map((m) => (m.user_id === n.user_id ? { ...m, ...n } : m)));
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const uid = (payload as { user_id: string }).user_id;
        if (!uid || uid === me.id) return;
        setTypingIds((prev) => new Set(prev).add(uid));
        const old = timers.get(uid);
        if (old) clearTimeout(old);
        timers.set(
          uid,
          setTimeout(() => {
            setTypingIds((prev) => {
              const n = new Set(prev);
              n.delete(uid);
              return n;
            });
          }, 4000),
        );
      })
      .subscribe((status) => {
        subscribedRef.current = status === "SUBSCRIBED";
      });
    chRef.current = ch;

    const onVis = () => document.visibilityState === "visible" && markRead();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      subscribedRef.current = false;
      chRef.current = null;
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      if (readTimer.current) clearTimeout(readTimer.current);
      sb.removeChannel(ch);
    };
  }, [sb, id, me.id, ensureMessages, markRead]);

  // last_seen lawan bicara
  const otherId = other?.id;
  useEffect(() => {
    if (!otherId) return;
    const ch = sb
      .channel(`prof-${otherId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${otherId}` }, (p) => {
        setProfiles((prev) => new Map(prev).set(otherId, p.new as Profile));
      })
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [sb, otherId]);

  // ---------- scroll ----------
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (prependRef.current != null) {
      el.scrollTop += el.scrollHeight - prependRef.current;
      prependRef.current = null;
      return;
    }
    const last = messages[messages.length - 1];
    if (last && last.id !== lastIdRef.current) {
      const first = lastIdRef.current === null;
      lastIdRef.current = last.id;
      if (first || stickRef.current || last.sender_id === me.id) {
        el.scrollTo({ top: el.scrollHeight, behavior: first ? "auto" : "smooth" });
      }
    }
  }, [messages, me.id]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    stickRef.current = near;
    setShowDown(!near);
  }

  async function loadOlder() {
    const first = messages.find((m) => !m._status);
    if (!first || loadingMore) return;
    setLoadingMore(true);
    const { data } = await sb
      .from("messages")
      .select("*")
      .eq("conversation_id", id)
      .lt("created_at", first.created_at)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    const list = ((data ?? []) as Message[]).reverse();
    prependRef.current = scrollRef.current?.scrollHeight ?? 0;
    setMessages((prev) => [...list, ...prev]);
    setHasMore(list.length === PAGE);
    setLoadingMore(false);
    hydrate(list);
  }

  function flash(mid: string) {
    setFlashId(mid);
    setTimeout(() => setFlashId((cur) => (cur === mid ? null : cur)), 1700);
  }

  async function jumpTo(target: Message) {
    setSearchOpen(false);
    const inList = messagesRef.current.some((m) => m.id === target.id);
    if (!inList) {
      const { data } = await sb
        .from("messages")
        .select("*")
        .eq("conversation_id", id)
        .gte("created_at", target.created_at)
        .order("created_at", { ascending: true })
        .limit(120);
      const list = (data ?? []) as Message[];
      stickRef.current = false;
      setDetached(true);
      setHasMore(true);
      lastIdRef.current = list[list.length - 1]?.id ?? null;
      setMessages(list);
      hydrate(list);
    }
    setTimeout(() => {
      document.getElementById(`msg-${target.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      flash(target.id);
    }, 80);
  }

  async function backToLatest() {
    await loadLatest();
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }));
  }

  // ---------- pencarian ----------
  useEffect(() => {
    const q = searchQ.trim();
    if (!searchOpen || q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    let alive = true;
    const t = setTimeout(async () => {
      const esc = q.replace(/[\\%_]/g, (c) => `\\${c}`);
      const { data } = await sb
        .from("messages")
        .select("*")
        .eq("conversation_id", id)
        .is("deleted_at", null)
        .ilike("body", `%${esc}%`)
        .order("created_at", { ascending: false })
        .limit(40);
      if (!alive) return;
      setResults((data ?? []) as Message[]);
      setSearching(false);
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [sb, id, searchQ, searchOpen]);

  // ---------- kirim ----------
  function resizeInput() {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 140) + "px";
  }

  function onType(v: string) {
    setText(v);
    requestAnimationFrame(resizeInput);
    if (v.trim() && Date.now() - lastTyping.current > 2000 && subscribedRef.current) {
      lastTyping.current = Date.now();
      chRef.current?.send({ type: "broadcast", event: "typing", payload: { user_id: me.id } });
    }
  }

  async function insertMessage(m: Message) {
    const { data, error } = await sb
      .from("messages")
      .insert({
        id: m.id,
        conversation_id: id,
        sender_id: me.id,
        body: m.body,
        reply_to: m.reply_to,
      })
      .select()
      .single();
    if (error) {
      setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, _status: "failed" } : x)));
      toast(error.code === "42501" ? "Pesan tidak dapat dikirim ke percakapan ini" : errText(error), "error");
      return;
    }
    setMessages((prev) => prev.map((x) => (x.id === m.id ? (data as Message) : x)));
  }

  async function send() {
    const body = text.trim();
    if (!body) return;

    if (editing) {
      const target = editing;
      if (body === target.body) {
        cancelEdit();
        return;
      }
      setMessages((prev) => prev.map((x) => (x.id === target.id ? { ...x, body, edited_at: new Date().toISOString() } : x)));
      cancelEdit();
      const { error } = await sb.from("messages").update({ body }).eq("id", target.id);
      if (error) {
        toast(errText(error, "Gagal mengedit pesan"), "error");
        loadLatest();
      }
      return;
    }

    const msg: Message = {
      id: crypto.randomUUID(),
      conversation_id: id,
      sender_id: me.id,
      kind: "text",
      body,
      reply_to: replyTo?.id ?? null,
      forwarded: false,
      edited_at: null,
      deleted_at: null,
      created_at: new Date().toISOString(),
      _status: "sending",
    };
    if (detachedRef.current) await loadLatest();
    stickRef.current = true;
    setMessages((prev) => [...prev, msg]);
    setText("");
    setReplyTo(null);
    requestAnimationFrame(resizeInput);
    insertMessage(msg);
  }

  function cancelEdit() {
    setEditing(null);
    setText("");
    requestAnimationFrame(resizeInput);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
      e.preventDefault();
      send();
    }
  }

  // ---------- aksi pesan ----------
  async function react(m: Message, emoji: string) {
    const mine = reactions.find((r) => r.message_id === m.id && r.user_id === me.id);
    if (mine && mine.emoji === emoji) {
      setReactions((prev) => prev.filter((r) => r !== mine));
      const { error } = await sb.from("message_reactions").delete().eq("message_id", m.id).eq("user_id", me.id);
      if (error) toast(errText(error), "error");
    } else {
      const r: Reaction = { message_id: m.id, conversation_id: id, user_id: me.id, emoji };
      setReactions((prev) => [...prev.filter((x) => !(x.message_id === m.id && x.user_id === me.id)), r]);
      const { error } = await sb.from("message_reactions").upsert(r, { onConflict: "message_id,user_id" });
      if (error) toast(errText(error), "error");
    }
  }

  async function togglePin(m: Message) {
    if (pinnedIds.has(m.id)) {
      setPins((prev) => prev.filter((p) => p.message_id !== m.id));
      const { error } = await sb.from("pinned_messages").delete().eq("message_id", m.id);
      if (error) return toast(errText(error), "error");
      toast("Sematan dilepas");
    } else {
      const pin: Pin = { message_id: m.id, conversation_id: id, pinned_by: me.id, pinned_at: new Date().toISOString() };
      setPins((prev) => [...prev, pin]);
      const { error } = await sb.from("pinned_messages").insert({ message_id: m.id, conversation_id: id, pinned_by: me.id });
      if (error) {
        setPins((prev) => prev.filter((p) => p.message_id !== m.id));
        return toast(errText(error), "error");
      }
      toast("Pesan disematkan 📌");
    }
  }

  async function deleteMessage(m: Message) {
    const ok = await confirm({
      title: "Hapus pesan ini?",
      message: "Pesan akan dihapus untuk semua orang di percakapan ini.",
      confirmLabel: "Hapus",
      danger: true,
    });
    if (!ok) return;
    const now = new Date().toISOString();
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, body: "", deleted_at: now } : x)));
    if (pinnedIds.has(m.id)) sb.from("pinned_messages").delete().eq("message_id", m.id).then(() => {});
    const { error } = await sb.from("messages").update({ deleted_at: now }).eq("id", m.id);
    if (error) {
      toast(errText(error, "Gagal menghapus pesan"), "error");
      loadLatest();
    }
  }

  async function copy(m: Message) {
    try {
      await navigator.clipboard.writeText(m.body);
      toast("Pesan disalin");
    } catch {
      toast("Tidak bisa menyalin pesan", "error");
    }
  }

  function discard(m: Message) {
    setMessages((prev) => prev.filter((x) => x.id !== m.id));
  }

  async function retry(m: Message) {
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, _status: "sending" } : x)));
    insertMessage(m);
  }

  async function unblock() {
    if (!other) return;
    const { error } = await sb.from("blocks").delete().eq("blocker_id", me.id).eq("blocked_id", other.id);
    if (error) return toast(errText(error), "error");
    setIBlocked(false);
    toast("Blokir dibuka");
  }

  // ---------- status pesan ----------
  function statusOf(m: Message): "sending" | "failed" | "sent" | "delivered" | "read" {
    if (m._status) return m._status;
    const others = members.filter((x) => x.user_id !== me.id);
    if (others.length === 0) return "sent";
    const t = +new Date(m.created_at);
    if (others.every((x) => +new Date(x.last_read_at) >= t)) return "read";
    if (others.every((x) => +new Date(x.last_delivered_at) >= t)) return "delivered";
    return "sent";
  }

  // ---------- render ----------
  if (notFound) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <h1 className="text-xl font-bold">Percakapan tidak ditemukan</h1>
          <p className="mt-1 text-sm text-muted">Percakapan ini tidak ada atau kamu bukan anggotanya.</p>
          <Link href="/chat" className="mt-5 inline-block rounded-2xl bg-brand px-6 py-3 font-semibold text-white">
            Ke daftar chat
          </Link>
        </div>
      </div>
    );
  }

  const typingOther = typingIds.size > 0;
  const subtitle = typingOther ? (
    <span className="inline-flex items-center gap-1 text-white">
      sedang mengetik
      <span className="inline-flex gap-0.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className="dot-blink h-1 w-1 rounded-full bg-white" style={{ animationDelay: `${i * 0.18}s` }} />
        ))}
      </span>
    </span>
  ) : isGroup ? (
    `${members.length} anggota`
  ) : other ? (
    otherOnline ? "Online" : lastSeenText(other.last_seen)
  ) : (
    ""
  );

  const pinnedCurrent = sortedPins.length ? sortedPins[pinIdx % sortedPins.length] : null;
  const pinnedMsg = pinnedCurrent ? byId.get(pinnedCurrent.message_id) : undefined;

  const replyPreview = (rid: string | null) => {
    if (!rid) return null;
    const r = byId.get(rid);
    return r ?? null;
  };
  const nameOf = (uid: string) => (uid === me.id ? "Anda" : profiles.get(uid)?.display_name || "Pengguna");

  return (
    <div className="flex h-dvh flex-col bg-bg">
      {/* Header */}
      <header className="safe-top z-20 bg-brand text-white shadow-lg">
        <div className="flex items-center gap-2 px-2 py-2.5">
          <button onClick={() => router.push("/chat")} className="rounded-full p-2 transition hover:bg-white/15" aria-label="Kembali">
            <Icon name="back" size={24} />
          </button>
          <Link href={other ? `/u/${other.username}` : "#"} className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar name={title} src={isGroup ? conv?.avatar_url : other?.avatar_url} size={42} online={otherOnline} />
            <span className="min-w-0">
              <span className="block truncate font-bold leading-tight">{title}</span>
              <span className="block truncate text-xs text-white/85">{subtitle}</span>
            </span>
          </Link>
          <button
            onClick={() => {
              setSearchOpen((s) => !s);
              setSearchQ("");
            }}
            className="rounded-full p-2.5 transition hover:bg-white/15"
            aria-label="Cari pesan"
          >
            <Icon name="search" size={21} />
          </button>
        </div>
        {searchOpen && (
          <div className="anim-fade px-3 pb-3">
            <div className="flex items-center gap-2 rounded-2xl bg-white/20 px-4">
              <Icon name="search" size={17} />
              <input
                autoFocus
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Cari pesan di percakapan ini"
                className="w-full bg-transparent py-2.5 text-white outline-none placeholder:text-white/70"
              />
              <button onClick={() => setSearchOpen(false)} aria-label="Tutup pencarian">
                <Icon name="close" size={18} />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Pesan tersemat */}
      {pinnedCurrent && !searchOpen && (
        <button
          onClick={() => {
            if (pinnedMsg) jumpTo(pinnedMsg);
            setPinIdx((i) => i + 1);
          }}
          className="anim-fade flex items-center gap-3 border-b border-line bg-surface px-4 py-2 text-left"
        >
          <Icon name="pin" size={16} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-bold text-accent">
              Pesan disematkan{sortedPins.length > 1 ? ` (${(pinIdx % sortedPins.length) + 1}/${sortedPins.length})` : ""}
            </span>
            <span className="block truncate text-sm">{pinnedMsg ? (pinnedMsg.deleted_at ? "Pesan dihapus" : pinnedMsg.body) : "…"}</span>
          </span>
        </button>
      )}

      {/* Isi */}
      <div className="relative min-h-0 flex-1">
        <div ref={scrollRef} onScroll={onScroll} className="scroll-thin h-full overflow-y-auto px-3 py-3">
          {!loaded ? (
            <p className="py-10 text-center text-sm text-muted">Memuat pesan…</p>
          ) : (
            <>
              {hasMore && (
                <div className="mb-3 flex justify-center">
                  <button
                    onClick={loadOlder}
                    disabled={loadingMore}
                    className="rounded-full bg-surface px-4 py-1.5 text-xs font-semibold text-accent shadow-sm disabled:opacity-50"
                  >
                    {loadingMore ? "Memuat…" : "Muat pesan sebelumnya"}
                  </button>
                </div>
              )}
              {messages.length === 0 && (
                <div className="anim-fade mx-auto mt-16 max-w-xs text-center">
                  <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-brand text-3xl shadow-brand">👋</span>
                  <p className="mt-3 font-bold">Mulai percakapan</p>
                  <p className="text-sm text-muted">Kirim pesan pertama untuk menyapa {title}.</p>
                </div>
              )}
              {messages.map((m, i) => {
                const prev = messages[i - 1];
                const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
                const mine = m.sender_id === me.id;
                const sameSender = prev && prev.sender_id === m.sender_id && !newDay;
                const deleted = !!m.deleted_at;
                const rs = reactionsByMsg.get(m.id) ?? [];
                const grouped = Array.from(
                  rs.reduce((acc, r) => acc.set(r.emoji, [...(acc.get(r.emoji) ?? []), r.user_id]), new Map<string, string[]>()),
                );
                const quoted = replyPreview(m.reply_to);
                const st = mine ? statusOf(m) : null;
                return (
                  <Fragment key={m.id}>
                    {newDay && (
                      <div className="my-3 flex justify-center">
                        <span className="rounded-full bg-surface px-3 py-1 text-[11px] font-semibold text-muted shadow-sm">
                          {dayLabel(m.created_at)}
                        </span>
                      </div>
                    )}
                    <div
                      id={`msg-${m.id}`}
                      className={cn(
                        "flex rounded-2xl",
                        mine ? "justify-end" : "justify-start",
                        sameSender ? "mt-0.5" : "mt-2.5",
                        flashId === m.id && "hl-flash",
                      )}
                    >
                      <div className={cn("flex max-w-[82%] flex-col", mine ? "items-end" : "items-start")}>
                        {isGroup && !mine && !sameSender && (
                          <span className="mb-0.5 px-2 text-xs font-bold text-accent">{nameOf(m.sender_id)}</span>
                        )}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => !m._status && !deleted && setSelected(m)}
                          onKeyDown={(e) => e.key === "Enter" && !m._status && !deleted && setSelected(m)}
                          className={cn(
                            "anim-msg cursor-pointer rounded-[22px] px-3.5 py-2 text-[15px] shadow-sm transition active:scale-[0.99]",
                            mine ? "rounded-br-md bg-brand text-white" : "rounded-bl-md bg-bubble-in text-ink",
                            m._status === "sending" && "opacity-70",
                            deleted && "cursor-default italic opacity-70",
                          )}
                        >
                          {m.forwarded && !deleted && (
                            <div className={cn("mb-1 flex items-center gap-1 text-[11px] italic", mine ? "text-white/80" : "text-muted")}>
                              <Icon name="forward" size={12} /> Diteruskan
                            </div>
                          )}
                          {m.reply_to && !deleted && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (quoted) jumpTo(quoted);
                              }}
                              className={cn(
                                "mb-1.5 block w-full rounded-xl border-l-4 px-2.5 py-1.5 text-left text-xs",
                                mine ? "border-white/70 bg-white/15" : "border-accent bg-accent/10",
                              )}
                            >
                              <span className={cn("block font-bold", mine ? "text-white" : "text-accent")}>
                                {quoted ? nameOf(quoted.sender_id) : "Pesan"}
                              </span>
                              <span className="line-clamp-2 opacity-90">
                                {quoted ? (quoted.deleted_at ? "Pesan dihapus" : quoted.body) : "Pesan tidak tersedia"}
                              </span>
                            </button>
                          )}
                          {deleted ? (
                            <span className="flex items-center gap-1.5">
                              <Icon name="ban" size={14} /> Pesan ini telah dihapus
                            </span>
                          ) : (
                            <span className="whitespace-pre-wrap break-words">
                              <Linkified text={m.body} />
                            </span>
                          )}
                          <span
                            className={cn(
                              "float-right ml-3 mt-1.5 inline-flex items-center gap-1 text-[10.5px] not-italic",
                              mine ? "text-white/80" : "text-muted",
                            )}
                          >
                            {pinnedIds.has(m.id) && <Icon name="pin" size={10} />}
                            {m.edited_at && !deleted && "diedit · "}
                            {formatTime(m.created_at)}
                            {st && (
                              <span title={st} className={cn("ml-0.5 inline-flex", st === "read" && "text-cyan-200")}>
                                {st === "sending" ? (
                                  <Icon name="clock" size={13} />
                                ) : st === "failed" ? (
                                  <Icon name="alert" size={13} className="text-amber-300" />
                                ) : st === "sent" ? (
                                  <Icon name="check" size={13} />
                                ) : (
                                  <Icon name="check2" size={14} />
                                )}
                              </span>
                            )}
                          </span>
                        </div>

                        {m._status === "failed" && (
                          <div className="mt-1 flex items-center gap-2 px-1 text-xs">
                            <span className="text-rose-500">Gagal terkirim</span>
                            <button onClick={() => retry(m)} className="font-bold text-accent">
                              Coba lagi
                            </button>
                            <button onClick={() => discard(m)} className="font-bold text-muted">
                              Hapus
                            </button>
                          </div>
                        )}

                        {grouped.length > 0 && !deleted && (
                          <div className={cn("-mt-1.5 flex flex-wrap gap-1 px-1", mine ? "justify-end" : "justify-start")}>
                            {grouped.map(([emoji, users]) => (
                              <button
                                key={emoji}
                                onClick={() => react(m, emoji)}
                                className={cn(
                                  "anim-pop flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs shadow-sm",
                                  users.includes(me.id) ? "border-accent bg-accent/15" : "border-line bg-surface",
                                )}
                              >
                                <span>{emoji}</span>
                                {users.length > 1 && <span className="font-semibold">{users.length}</span>}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </Fragment>
                );
              })}
              {typingOther && (
                <div className="anim-fade mt-2.5 flex">
                  <div className="flex items-center gap-1 rounded-[22px] rounded-bl-md bg-bubble-in px-4 py-3 shadow-sm">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="dot-blink h-2 w-2 rounded-full bg-muted" style={{ animationDelay: `${i * 0.18}s` }} />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {(showDown || detached) && loaded && (
          <button
            onClick={() => (detached ? backToLatest() : scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }))}
            className="anim-pop absolute bottom-3 right-4 grid h-11 w-11 place-items-center rounded-full bg-surface text-accent shadow-lg"
            aria-label="Ke pesan terbaru"
          >
            <Icon name="chevronDown" size={22} />
          </button>
        )}

        {/* Hasil pencarian */}
        {searchOpen && (
          <div className="anim-fade absolute inset-0 z-10 overflow-y-auto bg-bg">
            {searchQ.trim().length < 2 ? (
              <p className="p-8 text-center text-sm text-muted">Ketik minimal 2 huruf untuk mencari pesan.</p>
            ) : searching ? (
              <p className="p-8 text-center text-sm text-muted">Mencari…</p>
            ) : results.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">Tidak ada pesan yang cocok.</p>
            ) : (
              <ul className="divide-y divide-line">
                {results.map((r) => (
                  <li key={r.id}>
                    <button onClick={() => jumpTo(r)} className="block w-full px-4 py-3 text-left transition hover:bg-surface">
                      <span className="flex justify-between text-xs text-muted">
                        <span className="font-bold text-accent">{nameOf(r.sender_id)}</span>
                        <span>
                          {dayLabel(r.created_at)} · {formatTime(r.created_at)}
                        </span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 text-sm">{r.body}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Komposer */}
      <footer className="safe-bottom border-t border-line bg-surface/90 backdrop-blur-xl">
        {iBlocked ? (
          <div className="flex items-center justify-between gap-3 p-4">
            <p className="text-sm text-muted">Kamu memblokir pengguna ini.</p>
            <button onClick={unblock} className="rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white">
              Buka blokir
            </button>
          </div>
        ) : unavailable ? (
          <p className="p-4 text-center text-sm text-muted">Kamu tidak dapat membalas percakapan ini.</p>
        ) : (
          <>
            {(replyTo || editing) && (
              <div className="anim-fade flex items-center gap-3 border-b border-line px-4 py-2">
                <Icon name={editing ? "edit" : "reply"} size={18} className="shrink-0 text-accent" />
                <div className="min-w-0 flex-1 border-l-4 border-accent pl-2.5">
                  <p className="text-xs font-bold text-accent">
                    {editing ? "Edit pesan" : `Membalas ${nameOf(replyTo!.sender_id)}`}
                  </p>
                  <p className="truncate text-sm text-muted">{(editing ?? replyTo)!.body}</p>
                </div>
                <button
                  onClick={() => (editing ? cancelEdit() : setReplyTo(null))}
                  className="rounded-full p-1.5 text-muted hover:bg-surface2"
                  aria-label="Batal"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2 p-3">
              <textarea
                ref={inputRef}
                value={text}
                onChange={(e) => onType(e.target.value)}
                onKeyDown={onKeyDown}
                rows={1}
                maxLength={4000}
                placeholder="Ketik pesan…"
                className="max-h-36 min-h-[46px] flex-1 resize-none rounded-3xl bg-surface2 px-4 py-3 outline-none placeholder:text-muted"
              />
              <button
                onClick={send}
                disabled={!text.trim()}
                aria-label={editing ? "Simpan edit" : "Kirim"}
                className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-brand text-white shadow-brand transition active:scale-90 disabled:opacity-40 disabled:shadow-none"
              >
                <Icon name={editing ? "check" : "send"} size={20} />
              </button>
            </div>
          </>
        )}
      </footer>

      {/* Menu aksi pesan */}
      <Sheet open={!!selected} onClose={() => setSelected(null)}>
        {selected && (
          <div>
            <div className="mb-3 line-clamp-2 rounded-2xl bg-surface2 px-4 py-2.5 text-sm text-muted">{selected.body}</div>
            <div className="mb-3 flex justify-between rounded-2xl bg-surface2 p-2">
              {QUICK_EMOJI.map((e) => {
                const mine = reactions.find((r) => r.message_id === selected.id && r.user_id === me.id)?.emoji === e;
                return (
                  <button
                    key={e}
                    onClick={() => {
                      react(selected, e);
                      setSelected(null);
                    }}
                    className={cn("rounded-full p-2 text-2xl transition hover:scale-125 active:scale-90", mine && "bg-accent/20")}
                  >
                    {e}
                  </button>
                );
              })}
            </div>
            {(
              [
                ["reply", "Balas", () => { setReplyTo(selected); setEditing(null); inputRef.current?.focus(); }, false],
                ["forward", "Teruskan", () => setForwarding(selected), false],
                ["copy", "Salin", () => copy(selected), false],
                ["pin", pinnedIds.has(selected.id) ? "Lepas sematan" : "Sematkan", () => togglePin(selected), false],
                ...(selected.sender_id === me.id
                  ? ([
                      ["edit", "Edit", () => { setEditing(selected); setReplyTo(null); setText(selected.body); setTimeout(() => { inputRef.current?.focus(); resizeInput(); }, 50); }, false],
                      ["trash", "Hapus", () => deleteMessage(selected), true],
                    ] as const)
                  : []),
              ] as ReadonlyArray<readonly [string, string, () => void, boolean]>
            ).map(([icon, label, fn, danger]) => (
              <button
                key={label}
                onClick={() => {
                  setSelected(null);
                  fn();
                }}
                className={cn(
                  "flex w-full items-center gap-4 rounded-2xl px-3 py-3.5 text-left font-semibold transition hover:bg-surface2",
                  danger && "text-rose-500",
                )}
              >
                <Icon name={icon} size={21} />
                {label}
              </button>
            ))}
          </div>
        )}
      </Sheet>

      <ForwardSheet message={forwarding} onClose={() => setForwarding(null)} />
    </div>
  );
}
