/**
 * Logo CHATMU (orisinal): gelembung percakapan putih dengan huruf "c" terbuka
 * dan satu titik toska di tengahnya, di atas gradasi ungu → toska.
 * Komponen ini murni SVG sehingga juga dipakai untuk membuat ikon PWA.
 */
export function LogoSvg({
  size = 64,
  rounded = true,
  scale = 1,
}: {
  size?: number;
  rounded?: boolean;
  scale?: number;
}) {
  const t = (1 - scale) * 256;
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="cm-bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#14b8a6" />
        </linearGradient>
        <linearGradient id="cm-arc" x1="200" y1="190" x2="300" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx={rounded ? 120 : 0} fill="url(#cm-bg)" />
      <g transform={`translate(${t} ${t}) scale(${scale})`}>
        <path
          d="M256 112c-92 0-160 58-160 134 0 42 21 78 55 102l-10 58 62-34c15 3 33 5 53 5 92 0 160-58 160-134S348 112 256 112z"
          fill="#ffffff"
        />
        <path
          d="M300 207A58 58 0 1 0 300 285"
          fill="none"
          stroke="url(#cm-arc)"
          strokeWidth="30"
          strokeLinecap="round"
        />
        <circle cx="256" cy="246" r="14" fill="#14b8a6" />
      </g>
    </svg>
  );
}

export function Logo({ size = 40, withText = false }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoSvg size={size} />
      {withText && <span className="text-brand text-2xl font-extrabold tracking-tight">CHATMU</span>}
    </span>
  );
}
