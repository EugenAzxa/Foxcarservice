// Контент сайта, который правят мастера в кабинете: цены, плашка отзывов, скрытые отзывы,
// статьи и работы. Хранится одним JSON в Vercel Blob (не персональные данные).
// Записи по постам лежат рядом в bookings.*.json: там только машина, работа, время и пост;
// имя и телефон клиента остаются в Telegram и на сайте не хранятся (152-ФЗ).
import { createHash } from "node:crypto";
import { del, get, list, put } from "@vercel/blob";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { articles as baseArticles, type Article } from "@/data/articles";
import { site } from "@/data/site";
import type { ExtraService, Promo } from "@/lib/catalog";

export type Work = { id: string; title: string; car: string; text: string; photo: string; date: string; tag?: string };
export type Badge = { rating: string; votes: number; reviews: number };
export type Content = {
  prices: Record<string, number | null>; // «зона/услуга» → цена, null = «по запросу»
  badge: Badge;
  hiddenReviews: string[]; // id отзывов (имя|дата), скрытых с сайта
  articles: Article[]; // новые и отредактированные статьи (по slug поверх src/data/articles.ts)
  removedArticles: string[]; // slug удалённых статей
  works: Work[] | null; // null = исходные работы из галереи
  extraServices: ExtraService[]; // услуги, добавленные в кабинете (цена — в prices)
  hiddenServices: string[]; // «зона/услуга», убранные с сайта
  promos: Promo[];
};

export type BookingStatus = "booked" | "work" | "done";
export type Booking = {
  id: string; day: string; time: string; post: 1 | 2;
  car: string; work: string; status: BookingStatus;
  tg?: string; // «chat_message» карточки в рабочем чате Telegram (там контакты клиента)
  link?: string; // ссылка на эту карточку (работает в супергруппах)
  created: string;
};

// Работы по умолчанию: настоящие фото из галереи карточки FOX на Яндекс Картах и из отзывов
// (скачаны 20.11.2026 с согласия пользователя). Подписи только по тому, что видно на фото.
export const DEFAULT_WORKS: Work[] = [
  { id: "y1", title: "Суппорты до и после аквабласта", car: "", tag: "Аквабласт деталей", text: "", photo: "/works/supporty-akvablast.jpg", date: "" },
  { id: "y2", title: "Головка блока и привод ГРМ на разборке", car: "", tag: "Ремонт двигателя", text: "", photo: "/works/dvigatel-gbc-grm.jpg", date: "" },
  { id: "y3", title: "Двигатель с коробкой снят в сборе", car: "", tag: "Ремонт двигателя", text: "", photo: "/works/dvigatel-v-sbore.jpg", date: "" },
  { id: "y4", title: "Volkswagen Scirocco: блок цилиндров и ГБЦ", car: "", tag: "Ремонт двигателя", text: "", photo: "/works/scirocco-blok-gbc.jpg", date: "" },
  { id: "y5", title: "Впускной коллектор и клапанная крышка после аквабласта", car: "", tag: "Аквабласт деталей · фото клиента", text: "", photo: "/works/kollektor-akvablast.jpg", date: "" },
  { id: "y6", title: "Замена мотора", car: "", tag: "Ремонт двигателя · фото клиента", text: "", photo: "/works/zamena-motora.jpg", date: "" },
  { id: "y7", title: "Mercedes-AMG в боксе", car: "", tag: "Обслуживание", text: "", photo: "/works/mercedes-amg.jpg", date: "" },
  { id: "y8", title: "Новое сцепление, заказанное через сервис", car: "", tag: "Запчасти под заказ · фото клиента", text: "", photo: "/works/sceplenie.jpg", date: "" },
];

export const DEFAULT_CONTENT: Content = {
  prices: {},
  badge: { rating: site.rating, votes: site.votes, reviews: site.reviews },
  hiddenReviews: [],
  articles: [],
  removedArticles: [],
  works: null,
  extraServices: [],
  hiddenServices: [],
  promos: [],
};

export const blobReady = () => !!process.env.BLOB_READ_WRITE_TOKEN;

// Папка данных с секретной частью пути: стор публичный (ради фото), а JSON-файлы
// не должны находиться по угадываемому адресу. Секрет выводится из токена Blob.
// Локальная разработка и превью пишут в свою папку, чтобы не трогать данные живого сайта.
const envDir = () => { const e = process.env.VERCEL_ENV ?? (process.env.NODE_ENV === "production" ? "production" : "development"); return e === "production" ? "data" : `data-${e}`; };
const dir = () => `${envDir()}/${createHash("sha256").update(`fox:${process.env.BLOB_READ_WRITE_TOKEN}`).digest("hex").slice(0, 24)}`;

// Публичный Blob кэширует перезаписанный файл на CDN, и чтение может вернуть старую версию.
// Поэтому каждая правка — новый файл «имя.время.json» (уникальный адрес, кэш не мешает),
// читаем самый свежий по списку, храним 10 последних версий как резервную копию.
const KEEP = 10;
const stampOf = (pathname: string) => Number(pathname.match(/\.(\d{13})\.json$/)?.[1] ?? 0);

async function versions(name: string) {
  const { blobs } = await list({ prefix: `${dir()}/${name}.`, limit: 1000 });
  return blobs.filter((b) => stampOf(b.pathname)).sort((a, b) => stampOf(b.pathname) - stampOf(a.pathname));
}

async function readJson<T>(name: string, fallback: T): Promise<T> {
  if (!blobReady()) return fallback;
  const [latest] = await versions(name);
  if (!latest) return fallback;
  const r = await get(latest.url, { access: "public" });
  if (!r || r.statusCode !== 200) throw new Error("read");
  return (await new Response(r.stream).json()) as T;
}

async function writeJson(name: string, value: unknown) {
  if (!blobReady()) throw new Error("blob_not_configured");
  let t = Date.now();
  const old = await versions(name);
  if (old[0] && stampOf(old[0].pathname) >= t) t = stampOf(old[0].pathname) + 1;
  await put(`${dir()}/${name}.${t}.json`, JSON.stringify(value), {
    access: "public", addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 31536000,
  });
  const extra = old.slice(KEEP - 1).map((b) => b.url);
  if (extra.length) await del(extra).catch(() => {});
}

const normalize = (c: Partial<Content>): Content => ({ ...DEFAULT_CONTENT, ...c, badge: { ...DEFAULT_CONTENT.badge, ...c.badge } });

/** Свежий контент прямо из хранилища (кабинет, изменения). */
export const readContent = async () => normalize(await readJson<Partial<Content>>("content", {}));

/** Контент для страниц сайта: кэшируется и сбрасывается при каждой правке в кабинете. */
let lastGood: Content | null = null;
export const getContent = unstable_cache(
  async () => {
    // Если хранилище на секунду недоступно, показываем последнюю удачную версию (или исходные данные)
    try { return (lastGood = await readContent()); } catch { return lastGood ?? DEFAULT_CONTENT; }
  },
  ["fox-content"],
  { tags: ["content"], revalidate: 300 },
);

/** Правка контента: прочитать свежий, изменить, сохранить, сбросить кэш страниц. */
export async function updateContent(fn: (c: Content) => Content | void) {
  const cur = await readContent();
  const next = fn(cur) ?? cur;
  await writeJson("content", next);
  revalidateTag("content", { expire: 0 });
  revalidatePath("/", "layout");
  return next;
}

/* Статьи: базовые из кода + правки из кабинета */
export function mergeArticles(c: Content): Article[] {
  const own = new Map(c.articles.map((a) => [a.slug, a]));
  const list = baseArticles.filter((a) => !own.has(a.slug)).concat(c.articles).filter((a) => !c.removedArticles.includes(a.slug));
  return list.sort((a, b) => b.date.localeCompare(a.date));
}
export const getArticles = async () => mergeArticles(await getContent());

export const reviewId = (r: { n: string; d: string }) => `${r.n}|${r.d}`;

/* Записи */
export const readBookings = () => readJson<Booking[]>("bookings", []);
export async function updateBookings(fn: (list: Booking[]) => Booking[]) {
  const next = fn(await readBookings());
  await writeJson("bookings", next);
  return next;
}

/** Картинка из кабинета (обложка статьи, фото работы) → публичный URL в Blob. */
export async function uploadImage(file: Blob, folder: "works" | "articles") {
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const r = await put(`${folder}/${Date.now()}.${ext}`, file, { access: "public", addRandomSuffix: true, contentType: file.type || "image/jpeg" });
  return r.url;
}
