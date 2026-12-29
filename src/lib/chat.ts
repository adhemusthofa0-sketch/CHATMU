import type { SupabaseClient } from "@supabase/supabase-js";
import type { Overview, Profile } from "./types";
import { fetchProfiles } from "./utils";

export async function loadOverview(sb: SupabaseClient) {
  const { data } = await sb.rpc("conversation_overview");
  const rows = (data ?? []) as Overview[];
  const ids = rows.flatMap((r) => [r.other_user_id, r.last_sender]).filter((x): x is string => !!x);
  const profiles = await fetchProfiles(sb, ids);
  return { rows, profiles };
}

export function convName(r: Overview, profiles: Map<string, Profile>) {
  if (r.conv_type === "group") return r.conv_title || "Grup";
  return (r.other_user_id && profiles.get(r.other_user_id)?.display_name) || "Pengguna CHATMU";
}

export function previewText(r: Overview, meId: string) {
  if (r.last_deleted) return "🚫 Pesan ini telah dihapus";
  const mine = r.last_sender === meId ? "Anda: " : "";
  return mine + (r.last_body ?? "");
}
