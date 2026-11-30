// Заявка с сайта → сообщение в рабочий чат Telegram с кнопками «В работу / Записать / Закрыта».
// Переменные в Vercel: TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID (инструкция: notes/telegram-bot.md).
// Пока их нет, отвечаем 503, и окно на сайте предлагает отправить заявку в мессенджер.
// Персональные данные на сервере сайта не сохраняются: заявка живёт только в чате сервиса.
import { kbMain, sendCard, stamp, tgReady } from "@/lib/telegram";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[<>]/g, "").replace(/\s+\n/g, "\n").trim().slice(0, max);
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, " · ");

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }

  if (body.hp) return Response.json({ ok: true }); // ловушка для ботов
  const name = clean(body.name, 60);
  const phone = clean(body.phone, 20);
  const car = oneLine(clean(body.car, 120));
  const issue = oneLine(clean(body.issue, 600));
  if (body.agree !== true) return Response.json({ ok: false, error: "consent" }, { status: 400 });
  if (phone.replace(/\D/g, "").length < 10) return Response.json({ ok: false, error: "phone" }, { status: 400 });
  if (!tgReady()) return Response.json({ ok: false, error: "not_configured" }, { status: 503 });

  const text = [
    "🦊 Новая заявка с сайта",
    `Имя: ${name || "—"}`,
    `Телефон: ${phone}`,
    `Авто: ${car || "—"}`,
    `Причина / что беспокоит: ${issue || "—"}`,
    `Когда оставлена: ${stamp()}`,
    "Согласие на обработку ПД: да",
    "",
    "Статус: 🆕 новая",
  ].join("\n");

  const sent = await sendCard(text, kbMain());
  if (!sent) return Response.json({ ok: false, error: "send" }, { status: 502 });
  return Response.json({ ok: true });
}
