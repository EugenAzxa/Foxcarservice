"use client";
// Блок «Покажите, где стучит»: 3D-бокс с машиной на подъёмнике (Garage3D) + системы и детали
// из src/data/anatomy.ts. Цены деталей — из прайса с правками кабинета (usePrice).
import { useMemo, useState } from "react";
import Book from "./Book";
import Garage3D from "./Garage3D";
import { usePrice } from "./SiteContent";
import { BADGES, systems, type Part } from "@/data/anatomy";
import { rub, zones } from "@/data/services";

export default function Anatomy() {
  const [sysId, setSysId] = useState(systems[0].id);
  const [partId, setPartId] = useState<string | null>(systems[0].parts[0].id);
  const priceOf = usePrice();
  const sys = systems.find((s) => s.id === sysId)!;
  const part = sys.parts.find((p) => p.id === partId) ?? null;

  const price = (p: Part) => {
    if (!p.price) return null;
    const base = zones.find((z) => z.id === p.price!.zone)?.services.find((s) => s.name === p.price!.name)?.price;
    const v = priceOf(p.price.zone, p.price.name, base);
    return v ? rub(v) : null;
  };

  // клик по детали на машине: ищем её сначала в текущей системе, потом в остальных
  const pickTag = (tag: string) => {
    const own = sys.parts.find((p) => p.parts.includes(tag));
    if (own) { setPartId(own.id); return; }
    for (const s of systems) { const p = s.parts.find((x) => x.parts.includes(tag)); if (p) { setSysId(s.id); setPartId(p.id); return; } }
  };
  const pins = useMemo(() => sys.parts, [sys]);

  return (
    <section className="sec anat" id="uslugi">
      <div className="wrap">
        <p className="eyebrow">Что стучит?</p>
        <h2>Покажите, где стучит, — <em>подскажем, что это</em></h2>
        <p className="lead">Крутите машину, загляните под неё и нажмите на деталь: расскажем, что это, когда обслуживать и сколько стоит работа. Точную сумму мастер называет после осмотра на подъёмнике.</p>

        <div className="anat-grid">
          <Garage3D pins={pins} focus={part} onPick={pickTag}>
            <img className="g3-fb-img" src="/photo/car-xray.jpg" alt="Схема автомобиля: двигатель, подвеска, тормоза, выхлоп" loading="lazy" />
          </Garage3D>

          <div className="anat-side">
            <div className="anat-tabs" role="tablist" aria-label="Системы автомобиля">
              {systems.map((s) => (
                <button key={s.id} type="button" role="tab" aria-selected={s.id === sysId} className={s.id === sysId ? "on" : ""}
                  onClick={() => { setSysId(s.id); setPartId(s.parts[0].id); }}>
                  <i aria-hidden="true" />{s.label}
                </button>
              ))}
            </div>
            <p className="anat-cap">Элементы: {sys.label.toLowerCase()} — нажмите здесь или прямо на машине</p>
            <ul className="anat-list">
              {sys.parts.map((p) => {
                const pr = price(p);
                return (
                  <li key={p.id}>
                    <button type="button" className={p.id === partId ? "on" : ""} onClick={() => setPartId(p.id)} aria-pressed={p.id === partId}>
                      <i className={`dot ${p.badge}`} aria-hidden="true" />
                      <span>{p.name}</span>
                      {pr && <b>{pr}</b>}
                    </button>
                  </li>
                );
              })}
            </ul>

            {part && (
              <article className="anat-card" aria-live="polite">
                <div className="anat-card-top">
                  <span className={`badge ${part.badge}`}>{BADGES[part.badge]}</span>
                  <span className="muted">{part.note}</span>
                </div>
                <h3>{part.name}</h3>
                <p>{part.text}</p>
                {part.signs && (
                  <>
                    <p className="anat-sub">Признаки износа</p>
                    <ul className="anat-signs">{part.signs.map((s) => <li key={s}>{s}</li>)}</ul>
                  </>
                )}
                <div className="anat-foot">
                  <span>{part.price?.name ?? "Диагностика и ремонт"}</span>
                  <b>{price(part) ?? "после осмотра"}</b>
                </div>
                <Book topic={part.name} className="btn">Записаться: {part.name.toLowerCase()}</Book>
              </article>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
