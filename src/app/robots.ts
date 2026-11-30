import type { MetadataRoute } from "next";
import { SITE_URL } from "@/data/site";

// Открыто всем поисковикам и AI-ассистентам (ChatGPT, Claude, Perplexity, Gemini, Алиса),
// закрыты только кабинет, демо-приложение и служебные адреса. Кратко о сервисе для AI: /llms.txt.
const CLOSED = ["/admin", "/app", "/api/"];
const AI_BOTS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "anthropic-ai",
  "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "YandexAdditional", "YandexAdditionalBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: CLOSED },
      { userAgent: "Yandex", allow: "/", disallow: CLOSED },
      { userAgent: "Googlebot", allow: "/", disallow: CLOSED },
      { userAgent: AI_BOTS, allow: "/", disallow: CLOSED },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
