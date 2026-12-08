import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — Machine Learning Practice Platform`,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    start_url: "/",
    display: "standalone",
    background_color: "#0c1417",
    theme_color: "#2b9aa6",
    icons: [
      {
        src: "/mlcode-thick.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/mlcode.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
