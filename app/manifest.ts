import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Leafs Score Game",
    short_name: "Leafs Game",
    description: "Lucas, Connie and Marc's Maple Leafs final-score game",
    start_url: "/",
    display: "standalone",
    background_color: "#00205b",
    theme_color: "#00205b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
