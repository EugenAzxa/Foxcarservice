// Webhook Telegram-бота: нажатия кнопок под заявками в рабочем чате.
//   В работу / Закрыта — меняют строку «Статус» в сообщении (и статус записи в кабинете, если она есть).
//   Записать — бот спрашивает день, время и пост; запись появляется в кабинете (/admin → Записи).
//     В запись попадают только машина и причина; имя и телефон остаются в чате.
//   /id в любом чате — бот отвечает id этого чата (нужен для TELEGRAM_CHAT_ID).
// Подключается кнопкой в кабинете: Настройки → «Подключить бота».
import { readBookings, updateBookings, type Booking } from "@/lib/content";
import {
  dayLabel, expand, field, kbBooked, kbClosed, kbDays, kbHours, kbMain, kbPosts, msgLink, tg, tgChat, webhookSecret, withStatus,
  type Keyboard,
} from "@/lib/telegram";

type Msg = { message_id: number; chat: { id: number; type: string }; text?: string };
type Update = {
  message?: Msg;
  callback_query?: { id: string; from: { first_name?: string; username?: string }; message?: Msg; data?: string };
};

const ok = () => Response.json({ ok: true });

export async function POST(req: Request) {
  if (req.headers.get("x-telegram-bot-api-secret-token") !== webhookSecret()) return new Response("forbidden", { status: 403 });
  const u = (await req.json().catch(() => null)) as Update | null;
  if (!u) return ok();

  // /id — подсказать id чата при настройке
  const m = u.message;
  if (m?.text && /^\/(id|start)(@\w+)?$/.test(m.text.trim())) {
    const isWork = String(m.chat.id) === tgChat();
    await tg("sendMessage", {
      chat_id: m.chat.id,
      text: isWork
        ? "✅ Этот чат подключён: сюда приходят заявки с сайта FOX."
        : `id этого чата: ${m.chat.id}\nВставьте его в Vercel в переменную TELEGRAM_CHAT_ID.`,
    });
    return ok();
  }

  const q = u.callback_query;
  if (!q?.message?.text || !q.data) return ok();
  const msg = q.message;
  const text = msg.text!;
  if (String(msg.chat.id) !== tgChat()) { await tg("answerCallbackQuery", { callback_query_id: q.id, text: "Этот чат не подключён к сайту" }); return ok(); }

  const who = q.from.first_name || (q.from.username ? `@${q.from.username}` : "мастер");
  const answer = (t?: string) => tg("answerCallbackQuery", { callback_query_id: q.id, ...(t ? { text: t } : {}) });
  const keyboard = (kb: Keyboard) => tg("editMessageReplyMarkup", { chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: { inline_keyboard: kb } });
  const edit = (status: string, kb: Keyboard) => tg("editMessageText", {
    chat_id: msg.chat.id, message_id: msg.message_id, text: withStatus(text, status), reply_markup: { inline_keyboard: kb }, link_preview_options: { is_disabled: true },
  });
  const ref = `${msg.chat.id}_${msg.message_id}`;
  const isThis = (b: Booking) => b.tg === ref;
  const bookedNow = async () => (await readBookings()).find(isThis);

  const d = q.data;
  if (d === "busy") { await answer("Этот пост уже занят на это время"); return ok(); }

  if (d === "s:w" || d === "s:c") {
    const status = d === "s:w" ? `🔧 в работе (${who})` : `✅ закрыта (${who})`;
    await edit(status, d === "s:w" ? kbBooked() : kbClosed());
    const b = await bookedNow();
    if (b) await updateBookings((l) => l.map((x) => (isThis(x) ? { ...x, status: d === "s:w" ? "work" : "done" } : x)));
    await answer(d === "s:w" ? "Взяли в работу" : "Заявка закрыта");
    return ok();
  }

  if (d === "x") { await keyboard((await bookedNow()) ? kbBooked() : kbMain()); await answer(); return ok(); }
  if (d === "b") { await keyboard(kbDays()); await answer("Выберите день"); return ok(); }

  if (d.startsWith("d:")) { await keyboard(kbHours(expand(d.slice(2)))); await answer("Выберите время"); return ok(); }

  if (d.startsWith("t:")) {
    const [, ds, hs] = d.split(":");
    const day = expand(ds), hour = Number(hs), time = `${hour}:00`.padStart(5, "0");
    const list = await readBookings();
    await keyboard(kbPosts(day, hour, (p) => list.some((b) => b.day === day && b.time === time && b.post === p && b.status !== "done" && !isThis(b))));
    await answer("Выберите пост");
    return ok();
  }

  if (d.startsWith("p:")) {
    const [, ds, hs, ps] = d.split(":");
    const day = expand(ds), time = `${Number(hs)}:00`.padStart(5, "0"), post = (Number(ps) === 2 ? 2 : 1) as 1 | 2;
    let clash = false;
    await updateBookings((list) => {
      clash = list.some((b) => b.day === day && b.time === time && b.post === post && b.status !== "done" && !isThis(b));
      if (clash) return list;
      const prev = list.find(isThis);
      const car = field(text, "Авто");
      const work = field(text, "Причина / что беспокоит") || field(text, "Работы");
      const rec: Booking = {
        id: prev?.id ?? `tg${ref}`, day, time, post,
        car: car && car !== "—" ? car : "Авто не указано", work: work && work !== "—" ? work.slice(0, 200) : "",
        status: "booked", tg: ref, link: msgLink(msg.chat.id, msg.message_id), created: prev?.created ?? new Date().toISOString(),
      };
      return prev ? list.map((b) => (isThis(b) ? rec : b)) : [...list, rec];
    });
    if (clash) { await answer("Пост уже занят, выберите другой"); return ok(); }
    await edit(`📅 записан на ${dayLabel(day)}, ${time}, пост ${post} (${who})`, kbBooked());
    await answer("Записали. Запись появилась в кабинете");
    return ok();
  }

  await answer();
  return ok();
}
