import { Logo } from "./Logo";

export function SetupNotice() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <Logo size={56} withText />
      <h1 className="text-2xl font-bold">Supabase belum disambungkan</h1>
      <p className="text-muted">
        Aplikasi sudah siap, tetapi kunci Supabase belum diisi. Tambahkan dua variabel lingkungan berikut (di file{" "}
        <code className="rounded bg-surface2 px-1">.env.local</code> atau di Vercel → Settings → Environment Variables), lalu jalankan ulang:
      </p>
      <pre className="overflow-x-auto rounded-2xl bg-surface2 p-4 text-sm">
{`NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...`}
      </pre>
      <p className="text-sm text-muted">Panduan lengkap langkah demi langkah ada di file README.md.</p>
    </div>
  );
}
