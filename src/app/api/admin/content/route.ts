// Контент из кабинета: цены, плашка отзывов, скрытые отзывы, статьи, работы.
// Каждая правка сразу сбрасывает кэш страниц, и сайт показывает новое у всех посетителей.
import { guard } from "@/lib/auth";
import { blobReady, DEFAULT_WORKS, mergeArticles, readContent, updateContent, type Content, type Work } from "@/lib/content";
import { articles as baseArticles, type Article } from "@/data/articles";

const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const TR: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
const slugify = (s: string) => s.toLowerCase().split("").map((c) => TR[c] ?? c).join("").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || `statya-${Date.now()}`;

export async function GET() {
  const no = await guard(); if (no) return no;
  const c = await readContent().catch(() => null);
  if (!c) return Response.json({ ok: false, error: "read" }, { status: 502 });
  return Response.json({ ok: true, ready: blobReady(), content: c, articles: mergeArticles(c), baseSlugs: baseArticles.map((a) => a.slug), defaultWorks: DEFAULT_WORKS });
}

type Op =
  | { op: "price"; key: string; value: number | null }
  | { op: "resetPrices" }
  | { op: "badge"; rating: string; votes: number; reviews: number }
  | { op: "review"; id: string; hidden: boolean }
  | { op: "saveArticle"; article: Partial<Article>; prevSlug?: string }
  | { op: "deleteArticle"; slug: string }
  | { op: "addWork"; work: Partial<Work> }
  | { op: "removeWork"; id: string };

export async function POST(req: Request) {
  const no = await guard(); if (no) return no;
  if (!blobReady()) return Response.json({ ok: false, error: "blob_not_configured" }, { status: 503 });
  const b = (await req.json().catch(() => null)) as Op | null;
  if (!b) return Response.json({ ok: false }, { status: 400 });

  let err = "";
  let saved: Article | undefined;
  const fn = (c: Content): Content | void => {
    switch (b.op) {
      case "price": {
        const v = b.value === null ? null : Math.max(0, Math.round(Number(b.value)));
        if (b.value !== null && !Number.isFinite(v)) { err = "price"; return; }
        c.prices = { ...c.prices, [str(b.key, 200)]: v };
        return c;
      }
      case "resetPrices": c.prices = {}; return c;
      case "badge": {
        const rating = str(b.rating, 4).replace(".", ",");
        if (!/^[1-5](,\d)?$/.test(rating)) { err = "rating"; return; }
        c.badge = { rating, votes: Math.max(0, Math.round(Number(b.votes) || 0)), reviews: Math.max(0, Math.round(Number(b.reviews) || 0)) };
        return c;
      }
      case "review": {
        const id = str(b.id, 200);
        c.hiddenReviews = b.hidden ? [...new Set([...c.hiddenReviews, id])] : c.hiddenReviews.filter((x) => x !== id);
        return c;
      }
      case "saveArticle": {
        const a = b.article;
        const title = str(a.title, 160), body = str(a.body, 40000);
        if (!title || !body) { err = "article_empty"; return; }
        const prev = b.prevSlug ? str(b.prevSlug, 90) : "";
        let slug = prev || slugify(title);
        const taken = new Set(mergeArticles(c).map((x) => x.slug));
        if (!prev) { const base = slug; let i = 2; while (taken.has(slug)) slug = `${base}-${i++}`; }
        const date = /^\d{4}-\d{2}-\d{2}$/.test(str(a.date, 10)) ? str(a.date, 10) : new Date().toISOString().slice(0, 10);
        saved = {
          slug, title, body, date,
          description: str(a.description, 300) || body.replace(/^## .*$/gm, "").replace(/\s+/g, " ").trim().slice(0, 200),
          tag: str(a.tag, 40) || "Полезное",
          ...(str(a.topic, 120) ? { topic: str(a.topic, 120) } : {}),
          ...(str(a.cover, 500) ? { cover: str(a.cover, 500) } : {}),
        };
        c.articles = [...c.articles.filter((x) => x.slug !== slug), saved];
        c.removedArticles = c.removedArticles.filter((x) => x !== slug);
        return c;
      }
      case "deleteArticle": {
        const slug = str(b.slug, 90);
        c.articles = c.articles.filter((x) => x.slug !== slug);
        if (baseArticles.some((x) => x.slug === slug)) c.removedArticles = [...new Set([...c.removedArticles, slug])];
        return c;
      }
      case "addWork": {
        const w = b.work;
        if (!str(w.photo, 500) || !str(w.title, 160)) { err = "work_empty"; return; }
        const list = c.works ?? DEFAULT_WORKS;
        c.works = [{ id: `w${Date.now()}`, title: str(w.title, 160), car: str(w.car, 80), text: str(w.text, 500), photo: str(w.photo, 500), date: new Date().toISOString().slice(0, 10) }, ...list];
        return c;
      }
      case "removeWork": c.works = (c.works ?? DEFAULT_WORKS).filter((w) => w.id !== b.id); return c;
    }
  };

  try {
    const c = await updateContent((cur) => { const r = fn(cur); if (err) throw new Error(err); return r; });
    return Response.json({ ok: true, content: c, articles: mergeArticles(c), saved });
  } catch (e) {
    return Response.json({ ok: false, error: err || (e as Error).message }, { status: err ? 400 : 502 });
  }
}
