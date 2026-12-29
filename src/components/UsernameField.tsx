"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { USERNAME_RE, cn } from "@/lib/utils";

export type UsernameState = "idle" | "invalid" | "checking" | "available" | "taken" | "same";

export function useUsernameCheck(sb: SupabaseClient, value: string, current?: string) {
  const [state, setState] = useState<UsernameState>("idle");

  useEffect(() => {
    const v = value.trim().toLowerCase();
    if (!v) {
      setState("idle");
      return;
    }
    if (current && v === current) {
      setState("same");
      return;
    }
    if (!USERNAME_RE.test(v)) {
      setState("invalid");
      return;
    }
    setState("checking");
    let alive = true;
    const t = setTimeout(async () => {
      const { data, error } = await sb.rpc("username_available", { p_username: v });
      if (!alive) return;
      if (error) setState("idle");
      else setState(data ? "available" : "taken");
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [sb, value, current]);

  return state;
}

const MESSAGES: Record<UsernameState, { text: string; cls: string }> = {
  idle: { text: "3–20 karakter: huruf kecil, angka, titik, atau garis bawah.", cls: "text-muted" },
  invalid: { text: "Gunakan 3–20 karakter: huruf kecil a-z, angka, titik, atau _", cls: "text-rose-500" },
  checking: { text: "Memeriksa ketersediaan…", cls: "text-muted" },
  available: { text: "✓ Username tersedia", cls: "text-emerald-500" },
  taken: { text: "✗ Username sudah dipakai atau tidak diizinkan", cls: "text-rose-500" },
  same: { text: "Ini username kamu saat ini", cls: "text-muted" },
};

export function UsernameField({
  value,
  onChange,
  state,
}: {
  value: string;
  onChange: (v: string) => void;
  state: UsernameState;
}) {
  const msg = MESSAGES[state];
  return (
    <div>
      <label className="mb-1.5 block text-sm font-semibold">Username</label>
      <div
        className={cn(
          "flex items-center rounded-2xl border bg-surface px-4 transition-colors focus-within:border-accent",
          state === "available" ? "border-emerald-400" : state === "taken" || state === "invalid" ? "border-rose-400" : "border-line",
        )}
      >
        <span className="text-muted">@</span>
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.toLowerCase().replace(/\s/g, ""))}
          maxLength={20}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="usernamekeren"
          className="w-full bg-transparent px-2 py-3.5 outline-none"
        />
      </div>
      <p className={cn("mt-1.5 text-xs", msg.cls)}>{msg.text}</p>
    </div>
  );
}
