import type { NextConfig } from "next";

// Основной адрес — www.foxcarservice.ru. Он идёт через посредника в Яндекс Облаке (API Gateway),
// потому что российские провайдеры режут прямые соединения с Vercel (страница обрывается на ~16 КБ).
// Посредник ходит сюда на origin.foxcarservice.ru (только IP 216.198.79.1) с заголовком x-fox-proxy — такие запросы не переадресуем.
// foxcarservice.ru (без www) и прямые заходы на vercel.app переадресуем на www (301): ответ-переадресация
// меньше 16 КБ и проходит даже через замедление. /api/ не трогаем: webhook Telegram не ходит по переадресациям.
const MAIN = "https://www.foxcarservice.ru";
const PAGES = "/:path((?!api/).*)";
const config: NextConfig = {
  async redirects() {
    return [
      { source: PAGES, has: [{ type: "host" as const, value: "foxcarservice.ru" }], destination: `${MAIN}/:path`, permanent: true },
      // origin.foxcarservice.ru — служебный адрес, с которого шлюз забирает страницы; vercel.app — старый.
      ...["origin.foxcarservice.ru", "foxcarservice.vercel.app"].map((host) => ({
        source: PAGES,
        has: [{ type: "host" as const, value: host }],
        missing: [{ type: "header" as const, key: "x-fox-proxy" }],
        destination: `${MAIN}/:path`,
        permanent: true,
      })),
    ];
  },
};
export default config;
