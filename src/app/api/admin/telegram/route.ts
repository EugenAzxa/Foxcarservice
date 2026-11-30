// Состояние бота для кабинета и подключение webhook (кнопка «Подключить бота» в Настройках).
import { guard } from "@/lib/auth";
import { tg, tgChat, tgToken, webhookSecret } from "@/lib/telegram";

export async function GET() {
  const no = await guard(); if (no) return no;
  if (!tgToken()) return Response.json({ ok: true, token: false, chat: !!tgChat() });
  const me = await tg<{ username: string }>("getMe", {});
  const hook = await tg<{ url: string; last_error_message?: string }>("getWebhookInfo", {});
  return Response.json({ ok: true, token: true, valid: !!me, bot: me?.username ?? null, chat: !!tgChat(), webhook: hook?.url ?? "", hookError: hook?.last_error_message ?? "" });
}

export async function POST(req: Request) {
  const no = await guard(); if (no) return no;
  if (!tgToken()) return Response.json({ ok: false, error: "no_token" }, { status: 400 });
  const origin = new URL(req.url).origin;
  if (!origin.startsWith("https://")) return Response.json({ ok: false, error: "https_only" }, { status: 400 });
  const r = await tg("setWebhook", {
    url: `${origin}/api/telegram`, secret_token: webhookSecret(), allowed_updates: ["message", "callback_query"], drop_pending_updates: true,
  });
  return Response.json({ ok: r !== null, url: `${origin}/api/telegram` });
}
