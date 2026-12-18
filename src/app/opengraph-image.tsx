import { ImageResponse } from "next/og";
import { SITE_NAME } from "@/lib/site";
import { OG_MARK_DATA_URI, OG_MARK_RATIO } from "@/assets/ogMark";

export const runtime = "nodejs";
export const alt = `${SITE_NAME} | Live Ethiopian piano, guitar and bass lessons`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Use the bundled mark and ImageResponse's local font, including for offline builds.
export default function OpengraphImage() {
  return new ImageResponse(
    <div style={{
      display: "flex", flexDirection: "column", justifyContent: "space-between",
      width: "100%", height: "100%", background: "#0b0a09", color: "#fcfaf7",
      padding: "68px 78px",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" src={OG_MARK_DATA_URI} width={82} height={Math.round(82 / OG_MARK_RATIO)} />
        <span style={{ fontWeight: 700, fontSize: 39, letterSpacing: "-1.8px" }}>{SITE_NAME}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 110, fontWeight: 700, letterSpacing: "-5px", lineHeight: 1.04 }}>
        <span>Ethiopian music,</span>
        <span style={{ color: "#d97757" }}>taught live.</span>
      </div>
      <span style={{ color: "#d9d4cf", fontSize: 35, letterSpacing: "-0.7px" }}>Weekly piano, guitar and bass lessons on Discord.</span>
    </div>,
    size,
  );
}
