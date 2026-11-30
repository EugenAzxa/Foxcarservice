"use client";
// ДЕМО-хранилище для демо-приложения /app: записи и «Мои записи» живут в localStorage этого браузера.
// Кабинет мастеров (/admin) работает по-настоящему через Vercel Blob и Telegram (src/lib/content.ts).
import { useEffect, useState } from "react";

export type Booking = {
  id: string; name: string; phone: string; car: string; service: string;
  day: string; time: string; post: 1 | 2; status: "new" | "confirmed" | "done"; demo?: boolean;
};

const K = { bookings: "fox.bookings", mine: "fox.mine" };
const EVT = "fox-demo";

export const today = () => new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Moscow" }));
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (n: number) => { const d = today(); d.setDate(d.getDate() + n); return iso(d); };

const demoBookings = (): Booking[] => [
  { id: "b1", name: "Андрей", phone: "+7 (900) 000-00-01", car: "Toyota Camry", service: "Замена масла в двигателе", day: plus(1), time: "11:00", post: 1, status: "confirmed", demo: true },
  { id: "b2", name: "Ольга", phone: "+7 (900) 000-00-02", car: "Hyundai Solaris", service: "Шиномонтаж", day: plus(2), time: "15:00", post: 2, status: "new", demo: true },
];

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* квота или приватный режим */ }
  window.dispatchEvent(new Event(EVT));
}

/* Подписка на изменения: админка в одной вкладке, сайт в другой. */
function useStored<T>(get: () => T, initial: T): T {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    const sync = () => setV(get());
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener("storage", sync); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

/* Записи */
export const getBookings = () => read<Booking[] | null>(K.bookings, null) ?? demoBookings();
export const useBookings = () => useStored(getBookings, [] as Booking[]);
export const addBooking = (b: Omit<Booking, "id" | "status">) => {
  const id = `b${Date.now()}`;
  write(K.bookings, [...getBookings(), { ...b, id, status: "new" }]);
  write(K.mine, [...read<string[]>(K.mine, []), id]);
  return id;
};
export const setStatus = (id: string, status: Booking["status"]) =>
  write(K.bookings, getBookings().map((b) => (b.id === id ? { ...b, status } : b)));
export const cancelBooking = (id: string) => {
  write(K.bookings, getBookings().filter((b) => b.id !== id));
  write(K.mine, read<string[]>(K.mine, []).filter((x) => x !== id));
};
export const useMine = () => useStored(() => read<string[]>(K.mine, []), [] as string[]);
export const resetDemo = () => {
  try { Object.values(K).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
};

/* Расписание: 2 подъёмника, слоты по часу с открытия до закрытия.
   Кроме настоящих (демо) записей занята часть слотов «псевдослучайно»,
   чтобы календарь выглядел живым; для одного дня картина всегда одинаковая. */
export const SLOTS = Array.from({ length: 11 }, (_, i) => `${String(10 + i).padStart(2, "0")}:00`);
function filler(day: string, time: string, post: number) {
  let h = 0;
  for (const c of `${day}${time}${post}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 100 < 34;
}
export function isBusy(bookings: Booking[], day: string, time: string, post: 1 | 2) {
  if (bookings.some((b) => b.day === day && b.time === time && b.post === post)) return true;
  if (day === iso(today()) && Number(time.slice(0, 2)) <= today().getHours()) return true;
  return filler(day, time, post);
}
export function freePost(bookings: Booking[], day: string, time: string): 1 | 2 | null {
  if (!isBusy(bookings, day, time, 1)) return 1;
  if (!isBusy(bookings, day, time, 2)) return 2;
  return null;
}
