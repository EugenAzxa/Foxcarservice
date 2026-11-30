// Записи по постам для кабинета. В хранилище только машина, работы, время и пост.
// Контакты клиента из формы «Добавить запись» уходят карточкой в рабочий чат Telegram и на сайте не сохраняются.
import { guard } from "@/lib/auth";
import { blobReady, readBookings, updateBookings, type Booking, type BookingStatus } from "@/lib/content";
import { dayLabel, kbBooked, msgLink, sendCard, tgReady } from "@/lib/telegram";

const str = (v: unknown, max: number) => String(v ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const STATUSES: BookingStatus[] = ["booked", "work", "done"];

export async function GET() {
  const no = await guard(); if (no) return no;
  try {
    return Response.json({ ok: true, ready: blobReady(), tg: tgReady(), bookings: await readBookings() });
  } catch {
    return Response.json({ ok: false, error: "read" }, { status: 502 });
  }
}

type Op =
  | { op: "add"; car: string; plate?: string; client?: string; phone?: string; work: string; day: string; time: string; post: number }
  | { op: "status"; id: string; status: BookingStatus }
  | { op: "remove"; id: string };

export async function POST(req: Request) {
  const no = await guard(); if (no) return no;
  if (!blobReady()) return Response.json({ ok: false, error: "blob_not_configured" }, { status: 503 });
  const b = (await req.json().catch(() => null)) as Op | null;
  if (!b) return Response.json({ ok: false }, { status: 400 });

  try {
    if (b.op === "status") {
      if (!STATUSES.includes(b.status)) return Response.json({ ok: false }, { status: 400 });
      return Response.json({ ok: true, bookings: await updateBookings((l) => l.map((x) => (x.id === b.id ? { ...x, status: b.status } : x))) });
    }
    if (b.op === "remove") {
      return Response.json({ ok: true, bookings: await updateBookings((l) => l.filter((x) => x.id !== b.id)) });
    }
    if (b.op === "add") {
      const car = str(b.car, 80), work = str(b.work, 200), day = str(b.day, 10), time = str(b.time, 5);
      const post = (Number(b.post) === 2 ? 2 : 1) as 1 | 2;
      if (!car || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return Response.json({ ok: false, error: "fields" }, { status: 400 });
      const list = await readBookings();
      if (list.some((x) => x.day === day && x.time === time && x.post === post && x.status !== "done")) return Response.json({ ok: false, error: "busy" }, { status: 409 });

      // Контакты — только в Telegram
      let tg: string | undefined, link: string | undefined, sentToChat = false;
      const client = str(b.client, 60), phone = str(b.phone, 20), plate = str(b.plate, 12).toUpperCase();
      if (tgReady() && (client || phone || plate)) {
        const text = [
          "📅 Запись из кабинета",
          `Клиент: ${client || "—"}`,
          `Телефон: ${phone || "—"}`,
          `Авто: ${car}`,
          `Госномер: ${plate || "—"}`,
          `Работы: ${work || "—"}`,
          "",
          `Статус: 📅 записан на ${dayLabel(day)}, ${time}, пост ${post}`,
        ].join("\n");
        const m = await sendCard(text, kbBooked());
        if (m) { tg = `${m.chat.id}_${m.message_id}`; link = msgLink(m.chat.id, m.message_id); sentToChat = true; }
      }
      const rec: Booking = { id: `c${Date.now()}`, day, time, post, car, work, status: "booked", tg, link, created: new Date().toISOString() };
      const bookings = await updateBookings((l) => [...l, rec]);
      return Response.json({ ok: true, bookings, sentToChat });
    }
    return Response.json({ ok: false }, { status: 400 });
  } catch {
    return Response.json({ ok: false, error: "write" }, { status: 502 });
  }
}
