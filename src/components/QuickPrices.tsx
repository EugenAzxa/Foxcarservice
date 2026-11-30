"use client";
// Популярные услуги с ценами на первом экране. Цены берутся с учётом правок из кабинета.
import Book from "./Book";
import { quick, rub, zones } from "@/data/services";
import { usePrice } from "./SiteContent";

export default function QuickPrices() {
  const priceOf = usePrice();
  return (
    <ul className="hero-quick" aria-label="Популярные услуги и цены">
      {quick.map((q) => {
        const base = zones.find((z) => z.id === q.zone)?.services.find((s) => s.name === q.name)?.price;
        const p = priceOf(q.zone, q.name, base);
        return (
          <li key={q.label}>
            <Book topic={q.label} className="hq"><span>{q.label}</span><b>{p ? rub(p) : "по запросу"}</b></Book>
          </li>
        );
      })}
    </ul>
  );
}
