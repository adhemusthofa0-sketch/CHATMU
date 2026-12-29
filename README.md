# CHATMU

Aplikasi chat antar manusia (PWA) — Next.js + Supabase (Auth Google, Database, Realtime, Storage).

## Status pengerjaan

- [x] **Tahap 1** — login Google, username unik, profil, pertemanan (tambah/terima/tolak, ikuti, blokir, laporkan), chat teks realtime
- [ ] Tahap 2 — foto, video, dokumen, voice note, stiker
- [ ] Tahap 3 — voice/video call, notifikasi
- [ ] Tahap 4 — grup, pengaturan lengkap, penyempurnaan

## Cara mengatur Tahap 1 (langkah demi langkah)

### 1. Buat proyek Supabase
1. Buka https://supabase.com → **Start your project** → masuk.
2. **New project** → isi nama (mis. `chatmu`), buat **Database Password**, pilih region terdekat (Singapore) → **Create**. Tunggu ±2 menit.

### 2. Jalankan SQL database
1. Di menu kiri Supabase klik **SQL Editor** → **New query**.
2. Buka file `supabase/migrations/0001_tahap1.sql` dari proyek ini, salin **seluruh isinya**, tempel, lalu klik **Run**.
3. Harus muncul "Success. No rows returned". (Aman dijalankan ulang.)

### 3. Aktifkan login Google
1. Buka https://console.cloud.google.com → buat project baru.
2. **APIs & Services → OAuth consent screen** → pilih *External* → isi nama aplikasi `CHATMU` dan email Anda → simpan.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → tipe **Web application**.
4. Pada **Authorized redirect URIs** tempel alamat dari Supabase: **Authentication → Providers → Google** (bentuknya `https://xxxx.supabase.co/auth/v1/callback`).
5. Klik **Create**, salin **Client ID** dan **Client Secret**.
6. Kembali ke Supabase → **Authentication → Providers → Google** → aktifkan, tempel Client ID & Secret → **Save**.
7. **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:3000` (nanti ganti ke alamat Vercel Anda)
   - **Redirect URLs**: tambahkan `http://localhost:3000/**` dan `https://NAMA-APP.vercel.app/**`

### 4. Isi kunci di aplikasi
1. Supabase → **Project Settings → API** → salin **Project URL** dan **anon public key**.
2. Salin `.env.example` menjadi `.env.local` dan isi kedua nilai tersebut.

### 5. Jalankan
```bash
npm install
npm run dev
```
Buka http://localhost:3000 → **Masuk dengan Google**.

### 6. Deploy ke Vercel
1. Unggah proyek ke GitHub → di https://vercel.com **Add New → Project** → pilih repo.
2. Pada **Environment Variables** tambahkan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. **Deploy**. Lalu tambahkan alamat Vercel ke **Redirect URLs** Supabase (langkah 3.7).
4. Di HP: buka alamat Vercel di Chrome → menu ⋮ → **Pasang aplikasi** (iPhone: Safari → Bagikan → **Tambah ke Layar Utama**).

## Cara mengetes
Butuh **2 akun Google** (mis. dua browser/profil berbeda atau satu browser + mode penyamaran).
1. Akun A & B masuk dan membuat username.
2. A: tab **Teman → Cari** → ketik username B → **Tambah**.
3. B: tab **Teman → Permintaan** → **Terima**.
4. Salah satu tekan **Chat**, lalu kirim pesan. Coba balas, reaksi, edit, hapus, sematkan, teruskan, cari.

## Keamanan
- Semua tabel memakai Row Level Security: pesan hanya bisa dibaca anggota percakapan.
- Penulisan sensitif (permintaan teman, blokir, memulai chat) lewat fungsi RPC `security definer`.
- Foto profil di bucket publik `avatars` (hanya pemilik yang bisa mengubah). File chat (Tahap 2) akan disimpan di bucket **privat**.
