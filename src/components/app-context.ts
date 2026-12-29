"use client";

import { createContext, useContext } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "@/lib/types";

export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
};

export type AppCtx = {
  sb: SupabaseClient;
  me: Profile;
  setMe: (p: Profile) => void;
  onlineIds: Set<string>;
  /** naik setiap kali ada perubahan realtime penting (pesan, pertemanan, dll.) */
  tick: number;
  unread: number;
  pendingRequests: number;
  toast: (message: string, kind?: "ok" | "error") => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  signOut: () => Promise<void>;
};

export const AppContext = createContext<AppCtx | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp harus dipakai di dalam AppShell");
  return ctx;
}
