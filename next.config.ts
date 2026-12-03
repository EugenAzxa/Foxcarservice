import type { NextConfig } from "next";

// Основной адрес — www.foxcarservice.ru. Он идёт через посредника в Яндекс Облаке (API Gateway),
// потому что российские провайдеры режут прямые соединения с Vercel (страница обрывается на ~16 КБ).
// Посредник ходит сюда на foxcarservice.vercel.app с заголовком x-fox-proxy — такие запросы не переадресуем.
// foxcarservice.ru (без www) и прямые заходы на vercel.app переадресуем на www (301): ответ-переадресация
// меньше 16 КБ и проходит даже через замедление. /api/ не трогаем: webhook Telegram не ходит по переадресациям.
const MAIN = "https://www.foxcarservice.ru";
const PAGES = "/:path((?!api/).*)";
const config: NextConfig = {
  async redirects() {
    return [
      { source: PAGES, has: [{ type: "host" as const, value: "foxcarservice.ru" }], destination: `${MAIN}/:path`, permanent: true },
      {
        source: PAGES,
        has: [{ type: "host" as const, value: "foxcarservice.vercel.app" }],
        missing: [{ type: "header" as const, key: "x-fox-proxy" }],
        destination: `${MAIN}/:path`,
        permanent: true,
      },
    ];
  },
};
export default config;
