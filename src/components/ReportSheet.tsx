"use client";

import { useState } from "react";
import { useApp } from "./app-context";
import { Sheet } from "./Sheet";
import { cn, errText } from "@/lib/utils";

const REASONS = ["Spam", "Penipuan", "Pelecehan atau perundungan", "Konten tidak pantas", "Menyamar sebagai orang lain", "Lainnya"];

export function ReportSheet({
  open,
  onClose,
  userId,
  name,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  name: string;
}) {
  const { sb, me, toast } = useApp();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!reason) return;
    setBusy(true);
    const { error } = await sb
      .from("reports")
      .insert({ reporter_id: me.id, reported_id: userId, reason, details: details.trim() });
    setBusy(false);
    if (error) return toast(errText(error), "error");
    toast("Laporan terkirim. Terima kasih sudah menjaga CHATMU.");
    setReason("");
    setDetails("");
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title={`Laporkan ${name}`}>
      <div className="space-y-2">
        {REASONS.map((r) => (
          <button
            key={r}
            onClick={() => setReason(r)}
            className={cn(
              "flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left font-medium transition",
              reason === r ? "border-accent bg-accent/10" : "border-line",
            )}
          >
            {r}
            <span className={cn("h-5 w-5 rounded-full border-2", reason === r ? "border-accent bg-accent" : "border-line")} />
          </button>
        ))}
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Detail tambahan (opsional)"
          className="mt-2 w-full rounded-2xl border border-line bg-surface px-4 py-3 outline-none focus:border-accent"
        />
        <button
          onClick={submit}
          disabled={!reason || busy}
          className="mt-2 w-full rounded-2xl bg-rose-600 py-3.5 font-bold text-white disabled:opacity-40"
        >
          {busy ? "Mengirim…" : "Kirim laporan"}
        </button>
      </div>
    </Sheet>
  );
}
