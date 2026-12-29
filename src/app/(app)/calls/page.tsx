import { Icon } from "@/components/Icon";

export default function CallsPage() {
  return (
    <div>
      <header className="safe-top px-4 pb-3 pt-4">
        <h1 className="text-brand text-3xl font-extrabold">Panggilan</h1>
      </header>
      <div className="anim-fade flex flex-col items-center gap-2 px-8 py-16 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-[28px] bg-brand text-white shadow-brand">
          <Icon name="phone" size={34} />
        </span>
        <h2 className="mt-3 text-xl font-bold">Segera hadir</h2>
        <p className="max-w-xs text-sm text-muted">
          Voice call, video call, dan riwayat panggilan akan aktif di Tahap 3. Untuk sekarang, kamu bisa mengobrol lewat chat.
        </p>
      </div>
    </div>
  );
}
