import type { MetadataRoute } from "next";

// Makes the site installable: "Add to Home Screen" gives students an app icon
// that opens straight into their dashboard without browser bars.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bass Note Piano",
    short_name: "Bass Note",
    description: "Live piano, guitar and bass lessons, and a curriculum that opens one scale at a time.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    // Drawn from the brand mark at full size (2026-12-28): 192 and 512 are what Android and Chrome ask for, and the maskable one keeps
    // the mark inside the middle of the square so a round or squircle crop never cuts it.
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
