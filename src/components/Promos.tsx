"use client";
// Блок «Акции» на главной: показывается, только если в кабинете есть включённые и не просроченные акции.
// Срок проверяется в браузере по Москве, поэтому акция пропадает сама, без правок и выкладки.
import { useEffect, useState } from "react";
import Book from "./Book";
import { useSiteContent } from "./SiteContent";
import { livePromos, type Promo } from "@/lib/catalog";

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const until = (d: string) => { const [, m, day] = d.split("-").map(Number); return `до ${day} ${MONTHS[m - 1]}`; };

export default function Promos() {
  const { promos } = useSiteContent();
  const [list, setList] = useState<Promo[]>([]);
  useEffect(() => { setList(livePromos(promos)); }, [promos]); // дата — только в браузере
  if (!list.length) return null;
  return (
    <section className="sec promos" id="akcii">
      <div className="wrap">
        <p className="eyebrow">Акции</p>
        <h2>Сейчас <em>выгоднее</em></h2>
        <div className="promo-grid">
          {list.map((p) => (
            <article key={p.id} className={`promo${p.photo ? " has-ph" : ""}`}>
              {p.photo && <img className="promo-ph" src={p.photo} alt="" loading="lazy" />}
              <div className="promo-b">
                {p.price && <span className="promo-price">{p.price}</span>}
                <h3>{p.title}</h3>
                {p.text && <p>{p.text}</p>}
                <div className="promo-foot">
                  <Book topic={`Акция: ${p.title}`} className="btn sm">Записаться по акции</Book>
                  {p.until && <span className="muted">{until(p.until)}</span>}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
