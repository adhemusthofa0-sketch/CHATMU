import { ImageResponse } from "next/og";
import { LogoSvg } from "@/components/Logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<LogoSvg size={180} rounded={false} scale={0.9} />, size);
}
