// Telegram-бот сервиса: заявки с сайта и записи из кабинета приходят в рабочий чат
// с кнопками «В работу / Записать / Закрыта». Кнопки обрабатывает /api/telegram (webhook).
// Переменные в Vercel: TELEGRAM_BOT_TOKEN (от @BotFather) и TELEGRAM_CHAT_ID (id рабочего чата,
// бот подскажет его на команду /id). Секрет webhook выводится из токена, отдельно задавать не нужно.
import { createHash } from "node:crypto";

export type Btn = { text: string; callback_data: string };
export type Keyboard = Btn[][];

export const tgToken = () => process.env.TELEGRAM_BOT_TOKEN ?? "";
export const tgChat = () => process.env.TELEGRAM_CHAT_ID ?? "";
export const tgReady = () => !!(tgToken() && tgChat());
export const webhookSecret = () => createHash("sha256").update(`fox-tg:${tgToken()}`).digest("hex").slice(0, 32);

export async function tg<T = unknown>(method: string, body: Record<string, unknown>): Promise<T | null> {
  if (!tgToken()) return null;
  const r = await fetch(`https://api.telegram.org/bot${tgToken()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!r) return null;
  const j = (await r.json().catch(() => null)) as { ok: boolean; result: T } | null;
  return j?.ok ? j.result : null;
}

/* Время и даты по Москве */
const MSK = "Europe/Moscow";
export const mskNow = () => new Date(new Date().toLocaleString("en-US", { timeZone: MSK }));
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const stamp = () => new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short", timeZone: MSK }).format(new Date());
const WD = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
export const dayLabel = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return `${WD[new Date(y, m - 1, d).getDay()]} ${d} ${MON[m - 1]}`;
};
export const HOURS = Array.from({ length: 11 }, (_, i) => 10 + i); // 10:00 … 20:00

/* Статус — последняя строка сообщения */
const STATUS_RE = /\n\nСтатус: [^\n]*$/;
export const withStatus = (text: string, status: string) => `${text.replace(STATUS_RE, "")}\n\nСтатус: ${status}`;
export const field = (text: string, name: string) => text.match(new RegExp(`^${name}: (.*)$`, "m"))?.[1]?.trim() ?? "";

/* Клавиатуры. callback_data: s:w / s:c — статус, b — выбор дня, d:ГГГГММДД, t:ГГГГММДД:ЧЧ, p:ГГГГММДД:ЧЧ:пост */
export const kbMain = (): Keyboard => [
  [{ text: "🔧 В работу", callback_data: "s:w" }, { text: "📅 Записать", callback_data: "b" }],
  [{ text: "✅ Закрыта", callback_data: "s:c" }],
];
export const kbBooked = (): Keyboard => [
  [{ text: "🔧 В работу", callback_data: "s:w" }, { text: "↔️ Перенести", callback_data: "b" }],
  [{ text: "✅ Закрыта", callback_data: "s:c" }],
];
export const kbClosed = (): Keyboard => [[{ text: "↩️ Вернуть в работу", callback_data: "s:w" }]];

const compact = (day: string) => day.replaceAll("-", "");
export const expand = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

export function kbDays(): Keyboard {
  const start = mskNow();
  const days = Array.from({ length: 9 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return iso(d); });
  const rows: Keyboard = [];
  for (let i = 0; i < days.length; i += 3) {
    rows.push(days.slice(i, i + 3).map((d, j) => ({ text: i + j === 0 ? "Сегодня" : i + j === 1 ? "Завтра" : dayLabel(d), callback_data: `d:${compact(d)}` })));
  }
  rows.push([{ text: "← Назад", callback_data: "x" }]);
  return rows;
}

export function kbHours(day: string): Keyboard {
  const now = mskNow();
  const today = iso(now) === day;
  const hs = HOURS.filter((h) => !today || h > now.getHours());
  const rows: Keyboard = [];
  for (let i = 0; i < hs.length; i += 4) rows.push(hs.slice(i, i + 4).map((h) => ({ text: `${h}:00`, callback_data: `t:${compact(day)}:${h}` })));
  if (!hs.length) rows.push([{ text: "Сегодня уже поздно, выберите другой день", callback_data: "b" }]);
  rows.push([{ text: "← Другой день", callback_data: "b" }]);
  return rows;
}

export function kbPosts(day: string, hour: number, busy: (post: 1 | 2) => boolean): Keyboard {
  return [
    ([1, 2] as const).map((p) => busy(p)
      ? { text: `Пост ${p}: занят`, callback_data: "busy" }
      : { text: `Пост ${p}`, callback_data: `p:${compact(day)}:${hour}:${p}` }),
    [{ text: "← Другое время", callback_data: `d:${compact(day)}` }],
  ];
}

/** Ссылка на сообщение: работает для супергрупп (id вида -100…). */
export const msgLink = (chat: string | number, msg: number) => {
  const c = String(chat);
  return c.startsWith("-100") ? `https://t.me/c/${c.slice(4)}/${msg}` : undefined;
};

export async function sendCard(text: string, keyboard: Keyboard) {
  return tg<{ message_id: number; chat: { id: number } }>("sendMessage", {
    chat_id: tgChat(), text, reply_markup: { inline_keyboard: keyboard }, link_preview_options: { is_disabled: true },
  });
}
