import { ImageResponse } from "next/og";
import { LogoSvg } from "@/components/Logo";

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const maskable = name.startsWith("maskable");
  const size = parseInt(name.replace(/\D/g, ""), 10) || 512;
  const px = Math.min(Math.max(size, 48), 1024);
  return new ImageResponse(<LogoSvg size={px} rounded={!maskable} scale={maskable ? 0.78 : 1} />, {
    width: px,
    height: px,
    headers: { "Cache-Control": "public, max-age=86400" },
  });
}
