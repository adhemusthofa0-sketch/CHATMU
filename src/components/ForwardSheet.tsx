"use client";

import { useEffect, useState } from "react";
import { useApp } from "./app-context";
import { Avatar } from "./Avatar";
import { Sheet } from "./Sheet";
import { convName, loadOverview } from "@/lib/chat";
import type { Message, Overview, Profile } from "@/lib/types";
import { errText } from "@/lib/utils";

export function ForwardSheet({ message, onClose }: { message: Message | null; onClose: () => void }) {
  const { sb, me, toast } = useApp();
  const [rows, setRows] = useState<Overview[]>([]);
  const [profiles, setProfiles] = useState<Map<string, Profile>>(new Map());
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState<string | null>(null);

  useEffect(() => {
    if (!message) return;
    setLoading(true);
    loadOverview(sb).then((r) => {
      setRows(r.rows);
      setProfiles(r.profiles);
      setLoading(false);
    });
  }, [sb, message]);

  async function forward(r: Overview) {
    if (!message) return;
    setSending(r.conv_id);
    const { error } = await sb.from("messages").insert({
      conversation_id: r.conv_id,
      sender_id: me.id,
      body: message.body,
      forwarded: true,
    });
    setSending(null);
    if (error) return toast(errText(error, "Gagal meneruskan pesan"), "error");
    toast(`Diteruskan ke ${convName(r, profiles)}`);
    onClose();
  }

  return (
    <Sheet open={!!message} onClose={onClose} title="Teruskan ke…">
      {loading ? (
        <p className="py-8 text-center text-muted">Memuat…</p>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Belum ada percakapan tujuan.</p>
      ) : (
        <ul className="space-y-1">
          {rows.map((r) => {
            const other = r.other_user_id ? profiles.get(r.other_user_id) : undefined;
            const name = convName(r, profiles);
            return (
              <li key={r.conv_id}>
                <button
                  disabled={sending === r.conv_id}
                  onClick={() => forward(r)}
                  className="flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition hover:bg-surface2 disabled:opacity-50"
                >
                  <Avatar name={name} src={r.conv_type === "group" ? r.conv_avatar : other?.avatar_url} size={44} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                  <span className="rounded-full bg-brand px-3.5 py-1.5 text-xs font-bold text-white">
                    {sending === r.conv_id ? "…" : "Kirim"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
