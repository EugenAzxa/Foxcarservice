"use client";
// Контент из кабинета (цены, плашка отзывов, скрытые отзывы, работы) для клиентских компонентов.
// Данные читает сервер в src/app/layout.tsx (getContent) и передаёт сюда.
import { createContext, useContext } from "react";
import type { Badge, Work } from "@/lib/content";

export type SiteContent = { prices: Record<string, number | null>; badge: Badge; hiddenReviews: string[]; works: Work[] };
const Ctx = createContext<SiteContent | null>(null);

export function SiteContentProvider({ value, children }: { value: SiteContent; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSiteContent() {
  const v = useContext(Ctx);
  if (!v) throw new Error("SiteContentProvider is missing");
  return v;
}

/** Цена услуги: правка из кабинета поверх src/data/services.ts. null в кабинете = «по запросу». */
export function usePrice() {
  const { prices } = useSiteContent();
  return (zone: string, name: string, base?: number) => {
    const k = `${zone}/${name}`;
    return k in prices ? prices[k] ?? undefined : base;
  };
}
