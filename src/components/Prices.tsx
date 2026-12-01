"use client";
// Полный прайс по разделам (под 3D-блоком). Цены — из src/data/services.ts с правками кабинета,
// новые услуги из кабинета тоже здесь. Разделы раскрываются, на телефоне всё компактно.
import Book from "./Book";
import { usePrice, useZones } from "./SiteContent";
import { rub } from "@/data/services";

export default function Prices() {
  const priceOf = usePrice();
  const list = useZones();
  const from = (zone: (typeof list)[number]) => {
    const ps = zone.services.map((s) => priceOf(zone.id, s.name, s.price)).filter((p): p is number => !!p);
    return ps.length ? rub(Math.min(...ps)) : "по запросу";
  };
  return (
    <section className="sec alt" id="ceny">
      <div className="wrap">
        <p className="eyebrow">Цены</p>
        <h2>Прайс <em>на работы</em></h2>
        <p className="lead">Цены «от»: точную сумму называем после осмотра и согласуем до начала работ.</p>
        <div className="plist">
          {list.map((z, i) => (
            <details key={z.id} className="plist-z" open={i === 0}>
              <summary><span>{z.title}</span><small>{from(z)}</small></summary>
              <ul>
                {z.services.map((s) => {
                  const p = priceOf(z.id, s.name, s.price);
                  return <li key={s.name}><span>{s.name}</span><b className={p ? "" : "ask"}>{p ? rub(p) : "по запросу"}</b></li>;
                })}
              </ul>
              <Book topic={z.title} className="btn ghost sm">Записаться: {z.label.toLowerCase()}</Book>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
