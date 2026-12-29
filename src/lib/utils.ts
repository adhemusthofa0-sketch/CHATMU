import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "./types";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

const pad = (n: number) => String(n).padStart(2, "0");

export function formatTime(iso: string) {
  const d = new Date(iso);
  return `${pad(d.getHours())}.${pad(d.getMinutes())}`;
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (diff === 0) return "Hari ini";
  if (diff === 1) return "Kemarin";
  if (diff < 7) return DAYS[d.getDay()];
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function listTime(iso: string) {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (diff === 0) return formatTime(iso);
  if (diff === 1) return "Kemarin";
  if (diff < 7) return DAYS[d.getDay()];
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`;
}

export function lastSeenText(iso: string) {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (diff === 0) return `terakhir dilihat hari ini ${formatTime(iso)}`;
  if (diff === 1) return `terakhir dilihat kemarin ${formatTime(iso)}`;
  return `terakhir dilihat ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${formatTime(iso)}`;
}

export async function fetchProfiles(sb: SupabaseClient, ids: string[]) {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, Profile>();
  if (unique.length === 0) return map;
  const { data } = await sb.from("profiles").select("*").in("id", unique);
  (data as Profile[] | null)?.forEach((p) => map.set(p.id, p));
  return map;
}

export function errText(e: unknown, fallback = "Terjadi kesalahan. Coba lagi.") {
  if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") {
    const m = (e as { message: string }).message;
    if (m.includes("Failed to fetch")) return "Tidak ada koneksi internet.";
    return m;
  }
  return fallback;
}

export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;

/** Perkecil gambar di browser sebelum diunggah. */
export async function resizeImage(file: File, max = 512): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  const size = Math.min(max, side);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak mendukung pengolahan gambar");
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  return await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal memproses gambar"))), "image/jpeg", 0.85),
  );
}
