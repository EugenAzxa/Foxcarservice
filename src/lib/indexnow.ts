// IndexNow: сразу сообщаем Яндексу (и через него Bing и другим участникам протокола), что страница
// изменилась, — новые статьи, цены и акции из кабинета индексируются за минуты, а не дни.
// Ключ публичный по протоколу: файл public/73943522a1323bfdd29449e168bb0f5d.txt. Google IndexNow не поддерживает — ему хватает sitemap.xml.
import { SITE_HOST, SITE_URL } from "@/data/site";

export const INDEXNOW_KEY = "73943522a1323bfdd29449e168bb0f5d";

export async function pingIndexNow(paths: string[]) {
  if (process.env.VERCEL_ENV !== "production" || !paths.length) return;
  await fetch("https://yandex.com/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: SITE_HOST, key: INDEXNOW_KEY, keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`, urlList: [...new Set(paths)].map((p) => SITE_URL + p) }),
  }).catch(() => {});
}
