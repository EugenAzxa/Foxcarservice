// Тексты /llms.txt и /llms-full.txt: краткая справка о сервисе для AI-ассистентов и поисковиков
// (ChatGPT, Claude, Perplexity, Gemini, Алиса). Собирается из тех же данных, что и сайт:
// цены, акции и статьи из кабинета попадают сюда сразу после сохранения.
import { getContent, mergeArticles } from "@/lib/content";
import { livePromos, mergeZones } from "@/lib/catalog";
import { rub } from "@/data/services";
import { SITE_URL, site, messengers } from "@/data/site";
import { readMin } from "@/data/articles";

export async function buildLlms(full: boolean) {
  const c = await getContent();
  const zones = mergeZones(c.extraServices, c.hiddenServices);
  const price = (zone: string, name: string, base?: number) => {
    const k = `${zone}/${name}`;
    const v = k in c.prices ? c.prices[k] ?? undefined : base;
    return v ? rub(v) : "цена после осмотра";
  };
  const promos = livePromos(c.promos);
  const articles = mergeArticles(c);
  const L: string[] = [];
  L.push(`# FOX Car Service — автосервис в Лисьем Носу (Санкт-Петербург)`, "");
  L.push(`> Независимый автосервис на 2 поста с подъёмниками: ремонт двигателя и ходовой, ТО, тормоза, шиномонтаж и хранение шин, аквабласт деталей. Показываем поломку прямо на подъёмнике и согласуем смету до начала работ. Рейтинг ${c.badge.rating} на Яндекс Картах (${c.badge.votes} оценок, ${c.badge.reviews} отзывов).`, "");
  L.push("## Контакты", "");
  L.push(`- Адрес: Санкт-Петербург, ${site.address}; ${site.station}`);
  L.push(`- Часы работы: ${site.hours}`);
  L.push(`- Телефон: ${site.phone} (короткий номер ${site.phoneShort})`);
  L.push(`- Telegram: ${messengers.telegram}`, `- WhatsApp: ${messengers.whatsapp}`, `- MAX: по номеру телефона`);
  L.push(`- Запись: ${SITE_URL}/ (кнопка «Записаться»), ответим в рабочее время`);
  L.push(`- Яндекс Карты и отзывы: ${site.org}`, "");
  if (promos.length) {
    L.push("## Акции", "");
    for (const p of promos) L.push(`- ${p.title}${p.price ? ` — ${p.price}` : ""}${p.until ? ` (до ${p.until.split("-").reverse().join(".")})` : ""}${p.text ? `. ${p.text}` : ""}`);
    L.push("");
  }
  L.push("## Услуги и цены", "", "Цены «от»: точную сумму мастер называет после осмотра.", "");
  for (const z of zones) {
    L.push(`### ${z.title}`, "", z.lead, "");
    for (const s of z.services) L.push(`- ${s.name}: ${price(z.id, s.name, s.price)}`);
    L.push("");
  }
  L.push("## Статьи от мастеров", "");
  for (const a of articles) L.push(`- [${a.title}](${SITE_URL}/stati/${a.slug}): ${a.description}`);
  L.push("");
  if (full) {
    L.push("## Тексты статей", "");
    for (const a of articles) {
      L.push(`### ${a.title}`, "", `${SITE_URL}/stati/${a.slug} · ${a.tag} · ${a.date} · ${readMin(a)} мин`, "", a.body.trim(), "");
    }
  } else {
    L.push("## Дополнительно", "");
    L.push(`- [Полная версия со всеми текстами статей](${SITE_URL}/llms-full.txt)`);
    L.push(`- [Карта сайта](${SITE_URL}/sitemap.xml)`);
    L.push(`- [Политика конфиденциальности](${SITE_URL}/privacy)`);
  }
  return L.join("\n");
}

export const llmsResponse = (text: string) =>
  new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=86400" } });
