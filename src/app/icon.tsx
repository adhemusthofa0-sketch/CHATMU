import { ImageResponse } from "next/og";
import { LogoSvg } from "@/components/Logo";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(<LogoSvg size={64} />, size);
}
