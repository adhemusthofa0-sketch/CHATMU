/* eslint-disable @next/next/no-img-element */
import { cn, initials } from "@/lib/utils";

const COLORS = [
  "from-violet-500 to-fuchsia-500",
  "from-indigo-500 to-sky-500",
  "from-teal-500 to-emerald-500",
  "from-purple-500 to-teal-400",
  "from-blue-500 to-cyan-400",
];

export function Avatar({
  name,
  src,
  size = 48,
  online,
  className,
}: {
  name: string;
  src?: string | null;
  size?: number;
  online?: boolean;
  className?: string;
}) {
  const color = COLORS[(name.charCodeAt(0) || 0) % COLORS.length];
  return (
    <span className={cn("relative inline-block shrink-0", className)} style={{ width: size, height: size }}>
      {src ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          className="h-full w-full rounded-full object-cover bg-surface2"
        />
      ) : (
        <span
          className={cn("flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br font-bold text-white", color)}
          style={{ fontSize: size * 0.38 }}
        >
          {initials(name)}
        </span>
      )}
      {online && (
        <span
          className="absolute bottom-0 right-0 rounded-full border-2 border-surface bg-emerald-400"
          style={{ width: Math.max(10, size * 0.26), height: Math.max(10, size * 0.26) }}
        />
      )}
    </span>
  );
}
