// Прайс с правками из кабинета: исходные услуги из src/data/services.ts,
// плюс добавленные мастерами, минус скрытые. Цены всех услуг — в таблице prices («зона/услуга»).
// Без серверных зависимостей: используется и на сайте, и в кабинете.
import { zones as baseZones, type Zone } from "@/data/services";

export type ExtraService = { zone: string; name: string };
export type Promo = {
  id: string;
  title: string;
  text: string;
  price: string; // как показать: «−20%», «1 990 ₽», «ТО в подарок»
  until: string; // ГГГГ-ММ-ДД или "" (без срока)
  photo?: string;
  active: boolean;
};

export const serviceKey = (zone: string, name: string) => `${zone}/${name}`;

export function mergeZones(extra: ExtraService[], hidden: string[]): Zone[] {
  const hide = new Set(hidden);
  return baseZones.map((z) => ({
    ...z,
    services: [
      ...z.services.filter((s) => !hide.has(serviceKey(z.id, s.name))),
      ...extra.filter((e) => e.zone === z.id && !hide.has(serviceKey(z.id, e.name))).map((e) => ({ name: e.name })),
    ],
  }));
}

const mskToday = () => new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Moscow" }));
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Акции, которые сейчас видны на сайте: включённые и не просроченные (по Москве). */
export const livePromos = (list: Promo[]) => {
  const today = isoDay(mskToday());
  return list.filter((p) => p.active && (!p.until || p.until >= today));
};
