import type { NextConfig } from "next";

// Основной адрес — foxcarservice.ru. www и старый foxcarservice.vercel.app переадресуем туда (301),
// чтобы поисковики не видели копий. /api/ не трогаем: webhook Telegram не ходит по переадресациям.
const MAIN = "https://foxcarservice.ru";
const config: NextConfig = {
  async redirects() {
    return ["www.foxcarservice.ru", "foxcarservice.vercel.app"].map((host) => ({
      source: "/:path((?!api/).*)",
      has: [{ type: "host" as const, value: host }],
      destination: `${MAIN}/:path`,
      permanent: true,
    }));
  },
};
export default config;
