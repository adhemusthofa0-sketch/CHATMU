"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AppContext, type ConfirmOptions } from "./app-context";
import { Icon } from "./Icon";
import { LogoSvg } from "./Logo";
import { SetupNotice } from "./SetupNotice";
import { Sheet } from "./Sheet";

type Toast = { id: number; message: string; kind: "ok" | "error" };

const NAV = [
  { href: "/chat", label: "Chat", icon: "chat" },
  { href: "/calls", label: "Panggilan", icon: "phone" },
  { href: "/friends", label: "Teman", icon: "users" },
  { href: "/profile", label: "Profil", icon: "user" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  if (!supabaseConfigured) return <SetupNotice />;
  return <Shell>{children}</Shell>;
}

function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const sb = useMemo(() => getSupabase(), []);
  const [me, setMe] = useState<Profile | null>(null);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [tick, setTick] = useState(0);
  const [unread, setUnread] = useState(0);
  const [pending, setPending] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<{ opts: ConfirmOptions; resolve: (v: boolean) => void } | null>(null);
  const toastId = useRef(0);

  const toast = useCallback((message: string, kind: "ok" | "error" = "ok") => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const confirm = useCallback(
    (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setConfirmState({ opts, resolve })),
    [],
  );

  const signOut = useCallback(async () => {
    await sb.auth.signOut();
    router.replace("/login");
  }, [sb, router]);

  // 1. Muat sesi + profil
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await sb.auth.getUser();
      if (!alive) return;
      if (!data.user) {
        router.replace("/login");
        return;
      }
      const { data: profile } = await sb.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
      if (!alive) return;
      if (!profile) {
        router.replace("/onboarding");
        return;
      }
      setMe(profile as Profile);
    })();
    return () => {
      alive = false;
    };
  }, [sb, router]);

  const meId = me?.id;

  const refreshCounts = useCallback(async () => {
    if (!meId) return;
    const [req, ov] = await Promise.all([
      sb.from("friendships").select("id", { count: "exact", head: true }).eq("addressee_id", meId).eq("status", "pending"),
      sb.rpc("conversation_overview"),
    ]);
    setPending(req.count ?? 0);
    const rows = (ov.data ?? []) as Array<{ unread_count: number }>;
    setUnread(rows.reduce((s, r) => s + Number(r.unread_count), 0));
  }, [sb, meId]);

  // 2. Realtime global + presence
  useEffect(() => {
    if (!meId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const bump = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setTick((t) => t + 1);
        refreshCounts();
      }, 250);
    };

    sb.rpc("mark_all_delivered").then(() => {});
    refreshCounts();

    const changes = sb
      .channel(`app-${meId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        if ((payload.new as { sender_id: string }).sender_id !== meId) sb.rpc("mark_all_delivered").then(() => {});
        bump();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, bump)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversation_members" }, bump)
      .on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, bump)
      .subscribe();

    const presence = sb.channel("presence-online", { config: { presence: { key: meId } } });
    const track = () => presence.track({ at: Date.now() });
    presence
      .on("presence", { event: "sync" }, () => setOnlineIds(new Set(Object.keys(presence.presenceState()))))
      .subscribe((status) => {
        if (status === "SUBSCRIBED" && document.visibilityState === "visible") track();
      });

    const touch = () =>
      sb.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", meId).then(() => {});

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        track();
        sb.rpc("mark_all_delivered").then(() => {});
        setTick((t) => t + 1);
        refreshCounts();
      } else {
        presence.untrack();
        touch();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    const beat = setInterval(() => document.visibilityState === "visible" && touch(), 60000);
    touch();

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(beat);
      if (timer) clearTimeout(timer);
      sb.removeChannel(changes);
      sb.removeChannel(presence);
    };
  }, [sb, meId, refreshCounts]);

  const ctx = useMemo(
    () =>
      me
        ? { sb, me, setMe: (p: Profile) => setMe(p), onlineIds, tick, unread, pendingRequests: pending, toast, confirm, signOut }
        : null,
    [sb, me, onlineIds, tick, unread, pending, toast, confirm, signOut],
  );

  if (!ctx) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="anim-float">
          <LogoSvg size={84} />
        </div>
      </div>
    );
  }

  const inChat = /^\/chat\/.+/.test(pathname);

  return (
    <AppContext.Provider value={ctx}>
      <div className="relative mx-auto min-h-dvh max-w-2xl bg-bg md:border-x md:border-line">
        <div className={cn(!inChat && "pb-24")}>{children}</div>

        {!inChat && (
          <nav className="safe-bottom fixed bottom-0 left-1/2 z-30 w-full max-w-2xl -translate-x-1/2 border-t border-line bg-surface/85 backdrop-blur-xl">
            <ul className="flex items-center justify-around px-2 py-2">
              {NAV.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                const badge = item.href === "/chat" ? unread : item.href === "/friends" ? pending : 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        "relative flex min-w-[68px] flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 text-[11px] font-semibold transition-all",
                        active ? "bg-brand text-white shadow-brand" : "text-muted hover:text-ink",
                      )}
                    >
                      <Icon name={item.icon} size={22} />
                      {item.label}
                      {badge > 0 && (
                        <span className="absolute -top-1 right-2 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-surface">
                          {badge > 99 ? "99+" : badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>

      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "anim-pop pointer-events-auto max-w-sm rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-xl",
              t.kind === "error" ? "bg-rose-600" : "bg-slate-900 dark:bg-slate-700",
            )}
          >
            {t.message}
          </div>
        ))}
      </div>

      <Sheet
        open={!!confirmState}
        onClose={() => {
          confirmState?.resolve(false);
          setConfirmState(null);
        }}
      >
        {confirmState && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold">{confirmState.opts.title}</h2>
              {confirmState.opts.message && <p className="mt-1 text-sm text-muted">{confirmState.opts.message}</p>}
            </div>
            <div className="flex gap-3">
              <button
                className="flex-1 rounded-2xl bg-surface2 py-3 font-semibold"
                onClick={() => {
                  confirmState.resolve(false);
                  setConfirmState(null);
                }}
              >
                Batal
              </button>
              <button
                className={cn(
                  "flex-1 rounded-2xl py-3 font-semibold text-white",
                  confirmState.opts.danger ? "bg-rose-600" : "bg-brand",
                )}
                onClick={() => {
                  confirmState.resolve(true);
                  setConfirmState(null);
                }}
              >
                {confirmState.opts.confirmLabel ?? "Ya"}
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </AppContext.Provider>
  );
}
