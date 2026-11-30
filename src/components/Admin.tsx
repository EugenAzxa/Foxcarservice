"use client";
// Кабинет мастеров FOX (/admin). Вход по паролю из Vercel (ADMIN_PASSWORD).
// Цены, работы, статьи и плашка отзывов хранятся в Vercel Blob и сразу видны всем на сайте.
// Записи: только машина, работы, время и пост. Контакты клиентов живут в рабочем чате Telegram.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { rub, zones } from "@/data/services";
import { reviews } from "@/data/reviews";
import type { Article } from "@/data/articles";
import type { Booking, BookingStatus, Content, Work } from "@/lib/content";
import { livePromos, mergeZones, type Promo } from "@/lib/catalog";

const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const WD = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const short = (d: string) => { if (!d) return ""; const [y, m, day] = d.split("-").map(Number); return `${WD[new Date(y, m - 1, day).getDay()]}, ${day} ${MON[m - 1]}`; };
const SLOTS = Array.from({ length: 11 }, (_, i) => `${String(10 + i).padStart(2, "0")}:00`);
const ST: Record<BookingStatus, string> = { booked: "Записан", work: "В работе", done: "Готово" };
const msk = () => new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Moscow" }));
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const ERR: Record<string, string> = {
  blob_not_configured: "Хранилище Vercel Blob не подключено к проекту.",
  busy: "Этот пост уже занят на это время.",
  fields: "Заполните машину, дату и время.",
  rating: "Рейтинг: число от 1 до 5, например 5,0 или 4,9.",
  article_empty: "У статьи должны быть заголовок и текст.",
  work_empty: "Нужны фото и подпись.",
  read: "Не получилось прочитать данные. Обновите страницу.",
  write: "Не получилось сохранить. Попробуйте ещё раз.",
  too_big: "Фото слишком большое.",
  service_empty: "Напишите название услуги.",
  service_exists: "Такая услуга в этом разделе уже есть.",
  promo_empty: "У акции должен быть заголовок.",
};
const errText = (e: string) => ERR[e] ?? "Что-то пошло не так. Попробуйте ещё раз.";

class AuthError extends Error {}
async function api<T>(path: string, body?: unknown, method?: string): Promise<T> {
  const r = await fetch(path, body === undefined && !method ? { cache: "no-store" } : {
    method: method ?? "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 401) throw new AuthError();
  const j = await r.json().catch(() => ({ ok: false, error: "network" }));
  if (!j.ok) throw new Error(j.error ?? "error");
  return j as T;
}

/* Фото уменьшаем в браузере до 1600 px и JPEG ~0,8, чтобы загрузка была быстрой */
function shrink(file: File): Promise<Blob> {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? ok(b) : fail(new Error("canvas"))), "image/jpeg", 0.82);
    };
    img.onerror = fail;
    img.src = URL.createObjectURL(file);
  });
}
async function uploadPhoto(file: File, folder: "works" | "articles") {
  const fd = new FormData();
  fd.append("file", await shrink(file), "photo.jpg");
  fd.append("folder", folder);
  const r = await fetch("/api/admin/upload", { method: "POST", body: fd });
  if (r.status === 401) throw new AuthError();
  const j = await r.json();
  if (!j.ok) throw new Error(j.error);
  return j.url as string;
}

type Ctx = { content: Content; articles: Article[]; baseSlugs: string[]; defaultWorks: Work[] };
type Setter = (fn: (c: Ctx) => Ctx) => void;
type OnErr = (e: unknown) => void;

function Login({ onIn }: { onIn: () => void }) {
  const [p, setP] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  return (
    <main className="adm-login">
      <form onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr("");
        try { await api("/api/admin/login", { password: p }); onIn(); }
        catch (x) { setErr((x as Error).message === "not_configured" ? "Пароль кабинета ещё не задан в Vercel (переменная ADMIN_PASSWORD)." : "Неверный пароль"); }
        finally { setBusy(false); }
      }}>
        <span className="logo">FOX<small>Кабинет сервиса</small></span>
        <label>Пароль
          <span className="pw">
            <input type={show ? "text" : "password"} value={p} onChange={(e) => { setP(e.target.value); setErr(""); }} autoFocus autoComplete="current-password" />
            <button type="button" className="pw-eye" onClick={() => setShow((v) => !v)} aria-label={show ? "Скрыть пароль" : "Показать пароль"} aria-pressed={show}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{show && <path d="M4 4l16 16" />}</svg>
            </button>
          </span>
        </label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn" type="submit" disabled={busy || !p}>{busy ? "Входим…" : "Войти"}</button>
        <Link className="link" href="/">На сайт</Link>
      </form>
    </main>
  );
}

/* ---------- Записи ---------- */
function Bookings({ onErr }: { onErr: OnErr }) {
  const [list, setList] = useState<Booking[] | null>(null);
  const [tgOn, setTgOn] = useState(false);
  const [form, setForm] = useState(false);
  const [msg, setMsg] = useState("");
  const load = useCallback(() => api<{ bookings: Booking[]; tg: boolean }>("/api/admin/bookings").then((r) => { setList(r.bookings); setTgOn(r.tg); }).catch(onErr), [onErr]);
  useEffect(() => { load(); }, [load]);

  const today = isoDay(msk());
  const all = (list ?? []).filter((b) => b.day >= today || b.status !== "done");
  const days = [...new Set(all.map((b) => b.day))].sort();
  const act = (body: object) => api<{ bookings: Booking[] }>("/api/admin/bookings", body).then((r) => setList(r.bookings)).catch(onErr);

  return (
    <>
      <div className="adm-actions">
        <button className="btn" onClick={() => { setForm((v) => !v); setMsg(""); }}>{form ? "Скрыть форму" : "＋ Добавить запись"}</button>
        <button className="btn ghost sm" onClick={load}>Обновить</button>
      </div>
      <p className="muted adm-hint">Заявки с сайта приходят в рабочий чат Telegram. Нажмите под заявкой «📅 Записать», выберите день, время и пост, и запись появится здесь.</p>
      {msg && <p className="saved" role="status">{msg}</p>}
      {form && <AddBooking tgOn={tgOn} onDone={(r, sent) => { setList(r); setForm(false); setMsg(sent ? "Запись добавлена, карточка с контактами ушла в рабочий чат." : "Запись добавлена."); }} onErr={onErr} />}

      {list === null ? <p className="muted">Загружаем…</p> : (
        <>
          <div className="adm-stats">
            <div><b>{all.filter((b) => b.day === today).length}</b><span>сегодня</span></div>
            <div><b>{all.filter((b) => b.status === "booked").length}</b><span>записаны</span></div>
            <div><b>{all.filter((b) => b.status === "work").length}</b><span>в работе</span></div>
            <div><b>2</b><span>поста</span></div>
          </div>
          {!days.length && <p className="muted adm-empty">Записей пока нет. Добавьте первую кнопкой выше или из Telegram.</p>}
          {days.map((d) => (
            <section key={d} className="adm-card">
              <h3>{d === today ? "Сегодня, " : ""}{short(d)}</h3>
              <div className="adm-board">
                <div className="adm-hours"><span />{SLOTS.map((t) => <span key={t}>{t.slice(0, 2)}</span>)}</div>
                {([1, 2] as const).map((p) => (
                  <div className="adm-lane" key={p}>
                    <span>Пост {p}</span>
                    <div className="adm-track">
                      {all.filter((b) => b.day === d && b.post === p).map((b) => (
                        <div key={b.id} className={`adm-job ${b.status}`} style={{ left: `${(Math.max(0, SLOTS.indexOf(b.time)) / SLOTS.length) * 100}%`, width: `${100 / SLOTS.length}%` }} title={`${b.time} ${b.car}`}>
                          <small>{b.time}</small><b>{b.car}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <ul className="adm-list">
                {all.filter((b) => b.day === d).sort((a, b) => a.time.localeCompare(b.time) || a.post - b.post).map((b) => (
                  <li key={b.id}>
                    <div>
                      <b>{b.time} · пост {b.post} · {b.car}</b>
                      {b.work && <span>{b.work}</span>}
                      {b.link ? <a href={b.link} target="_blank" rel="noreferrer">Контакты в Telegram →</a> : b.tg ? <span className="adm-small">Контакты в рабочем чате Telegram</span> : null}
                    </div>
                    <div className="adm-li-act">
                      <select value={b.status} onChange={(e) => act({ op: "status", id: b.id, status: e.target.value })} className={`st ${b.status}`} aria-label="Статус">
                        {Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                      <button className="link" onClick={() => { if (confirm(`Удалить запись ${b.car} на ${b.time}?`)) act({ op: "remove", id: b.id }); }}>Удалить</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}

function AddBooking({ tgOn, onDone, onErr }: { tgOn: boolean; onDone: (l: Booking[], sent: boolean) => void; onErr: OnErr }) {
  const [f, setF] = useState({ car: "", plate: "", client: "", phone: "", work: "", day: isoDay(msk()), time: "11:00", post: "1" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="adm-form" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr("");
      try { const r = await api<{ bookings: Booking[]; sentToChat: boolean }>("/api/admin/bookings", { op: "add", ...f, post: Number(f.post) }); onDone(r.bookings, r.sentToChat); }
      catch (x) { if (x instanceof AuthError) onErr(x); else setErr(errText((x as Error).message)); }
      finally { setBusy(false); }
    }}>
      <h3>Новая запись</h3>
      <div className="adm-grid">
        <label>Марка и модель *<input required value={f.car} onChange={set("car")} placeholder="Skoda Octavia" /></label>
        <label>Госномер<input value={f.plate} onChange={set("plate")} placeholder="А123ВС 178" /></label>
        <label>Клиент<input value={f.client} onChange={set("client")} placeholder="Имя" /></label>
        <label>Телефон<input type="tel" value={f.phone} onChange={set("phone")} placeholder="+7" /></label>
      </div>
      <label>Работы<textarea rows={2} value={f.work} onChange={set("work")} placeholder="ТО, замена колодок" /></label>
      <div className="adm-grid three">
        <label>Дата *<input type="date" required value={f.day} min={isoDay(msk())} onChange={set("day")} /></label>
        <label>Время *<select value={f.time} onChange={set("time")}>{SLOTS.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Пост<select value={f.post} onChange={set("post")}><option value="1">Пост 1</option><option value="2">Пост 2</option></select></label>
      </div>
      <p className="muted adm-small">{tgOn
        ? "Клиент, телефон и госномер уйдут карточкой в рабочий чат Telegram. На сайте сохраняются только машина, работы, время и пост."
        : "Бот Telegram ещё не подключён: клиент, телефон и госномер не сохранятся. На сайте хранятся только машина, работы, время и пост."}</p>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" type="submit" disabled={busy}>{busy ? "Сохраняем…" : "Добавить запись"}</button>
    </form>
  );
}

/* ---------- Цены ---------- */
function Prices({ ctx, setCtx, onErr }: { ctx: Ctx; setCtx: Setter; onErr: OnErr }) {
  const [saved, setSaved] = useState("");
  const [err, setErr] = useState("");
  const [add, setAdd] = useState<Record<string, { name: string; price: string }>>({});
  const map = ctx.content.prices;
  const list = mergeZones(ctx.content.extraServices ?? [], ctx.content.hiddenServices ?? []);
  const base = (zone: string, name: string) => zones.find((z) => z.id === zone)?.services.find((s) => s.name === name)?.price;
  const isExtra = (zone: string, name: string) => (ctx.content.extraServices ?? []).some((e) => e.zone === zone && e.name === name);
  const save = (body: object, note: string) => {
    setErr("");
    return api<Ctx>("/api/admin/content", body).then((r) => { setCtx((c) => ({ ...c, content: r.content })); setSaved(note); return true; })
      .catch((x) => { if (x instanceof AuthError) onErr(x); else setErr(errText((x as Error).message)); return false; });
  };
  const hidden = ctx.content.hiddenServices ?? [];
  return (
    <>
      <p className="muted adm-hint">Все цены на сайте берутся отсюда: блок услуг, первый экран и поиск. Измените цену и уйдите из поля, через пару секунд она обновится у всех. Пустое поле = «по запросу». Новую услугу добавьте внизу раздела.</p>
      {saved && <p className="saved" role="status">Сохранено: {saved}</p>}
      {err && <p className="err" role="alert">{err}</p>}
      {list.map((z) => (
        <section key={z.id} className="adm-card">
          <h3>{z.title}</h3>
          <ul className="adm-prices">
            {z.services.map((s) => {
              const k = `${z.id}/${s.name}`;
              const v = k in map ? map[k] ?? undefined : base(z.id, s.name);
              return (
                <li key={k}>
                  <span>{s.name}{isExtra(z.id, s.name) && <small className="changed"> · новая</small>}</span>
                  <label>
                    от
                    <input inputMode="numeric" defaultValue={v ?? ""} key={`${k}-${v}`} placeholder="по запросу"
                      onBlur={(e) => {
                        const n = e.target.value.replace(/\D/g, "");
                        const next = n ? Number(n) : null;
                        if ((next ?? undefined) === v) return;
                        save({ op: "price", key: k, value: next }, `${s.name}: ${next ? rub(next) : "по запросу"}`);
                      }} />
                    ₽
                  </label>
                  <button className="link adm-del" onClick={() => { if (confirm(`Убрать «${s.name}» с сайта?`)) save({ op: "removeService", zone: z.id, name: s.name }, `«${s.name}» убрана`); }} aria-label={`Убрать ${s.name}`}>Убрать</button>
                </li>
              );
            })}
          </ul>
          <form className="adm-add" onSubmit={async (e) => {
            e.preventDefault();
            const f = add[z.id] ?? { name: "", price: "" };
            if (!f.name.trim()) return;
            const n = f.price.replace(/\D/g, "");
            if (await save({ op: "addService", zone: z.id, name: f.name.trim(), price: n ? Number(n) : null }, `«${f.name.trim()}» добавлена`)) setAdd({ ...add, [z.id]: { name: "", price: "" } });
          }}>
            <input placeholder="Новая услуга, например «Замена помпы»" value={add[z.id]?.name ?? ""} onChange={(e) => setAdd({ ...add, [z.id]: { name: e.target.value, price: add[z.id]?.price ?? "" } })} maxLength={120} />
            <input placeholder="Цена от, ₽" inputMode="numeric" value={add[z.id]?.price ?? ""} onChange={(e) => setAdd({ ...add, [z.id]: { name: add[z.id]?.name ?? "", price: e.target.value } })} />
            <button className="btn sm" type="submit">＋ Добавить</button>
          </form>
          {hidden.filter((h) => h.startsWith(`${z.id}/`)).length > 0 && (
            <p className="muted adm-small adm-hidden">Убраны с сайта: {hidden.filter((h) => h.startsWith(`${z.id}/`)).map((h) => (
              <button key={h} className="link" onClick={() => save({ op: "restoreService", key: h }, `«${h.slice(z.id.length + 1)}» возвращена`)}>{h.slice(z.id.length + 1)} ↩</button>
            ))}</p>
          )}
        </section>
      ))}
      <div className="row">
        <button className="btn ghost" onClick={() => { if (confirm("Вернуть все цены к исходным из прайса? Добавленные услуги останутся, но без цен.")) save({ op: "resetPrices" }, "цены сброшены к исходным"); }}>Вернуть исходные цены</button>
      </div>
    </>
  );
}

/* ---------- Акции ---------- */
const NO_PROMO: Partial<Promo> = { title: "", text: "", price: "", until: "", photo: "", active: true };
function Promos({ ctx, setCtx, onErr }: { ctx: Ctx; setCtx: Setter; onErr: OnErr }) {
  const [edit, setEdit] = useState<Partial<Promo> | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const promos = ctx.content.promos ?? [];
  const live = new Set(livePromos(promos).map((p) => p.id));
  const save = (body: object) => api<Ctx>("/api/admin/content", body).then((r) => setCtx((c) => ({ ...c, content: r.content })));

  if (edit) {
    const set = (k: keyof Promo) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setEdit({ ...edit, [k]: e.target.value });
    return (
      <form className="adm-form" onSubmit={async (e) => {
        e.preventDefault(); setBusy("save"); setErr("");
        try { await save({ op: "savePromo", promo: edit }); setEdit(null); setMsg("Акция сохранена."); }
        catch (x) { if (x instanceof AuthError) onErr(x); else setErr(errText((x as Error).message)); }
        finally { setBusy(""); }
      }}>
        <h3>{edit.id ? "Изменить акцию" : "Новая акция"}</h3>
        <label>Заголовок *<input required value={edit.title} onChange={set("title")} placeholder="Шиномонтаж со скидкой 20%" maxLength={120} /></label>
        <div className="adm-grid">
          <label>Цена или скидка<input value={edit.price} onChange={set("price")} placeholder="−20% или 1 990 ₽" maxLength={40} /></label>
          <label>Действует до<input type="date" value={edit.until} onChange={set("until")} /></label>
        </div>
        <label>Условия<textarea rows={3} value={edit.text} onChange={set("text")} placeholder="Для легковых R13–R17 при записи через сайт" maxLength={600} /></label>
        <label>Фото (по желанию)
          <input type="file" accept="image/*" onChange={async (e) => {
            const file = e.target.files?.[0]; if (!file) return;
            setBusy("photo");
            try { const url = await uploadPhoto(file, "works"); setEdit((x) => x && { ...x, photo: url }); } catch (x) { onErr(x); } finally { setBusy(""); }
          }} />
        </label>
        {edit.photo && <div className="row"><img className="adm-prev" src={edit.photo} alt="" /><button type="button" className="link" onClick={() => setEdit({ ...edit, photo: "" })}>Убрать фото</button></div>}
        <label className="check adm-check-row"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> <span>Показывать на сайте</span></label>
        <p className="muted adm-small">Когда срок пройдёт, акция сама исчезнет с сайта. Пустая дата — без срока.</p>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row">
          <button className="btn" type="submit" disabled={!!busy}>{busy === "save" ? "Сохраняем…" : busy === "photo" ? "Загружаем фото…" : "Сохранить"}</button>
          <button type="button" className="btn ghost" onClick={() => { setEdit(null); setErr(""); }}>Отмена</button>
        </div>
      </form>
    );
  }

  return (
    <>
      <div className="adm-actions">
        <button className="btn" onClick={() => { setMsg(""); setEdit({ ...NO_PROMO }); }}>＋ Новая акция</button>
      </div>
      <p className="muted adm-hint">Акции показываются на главной отдельным блоком сразу после первого экрана. Если активных акций нет, блока на сайте не видно.</p>
      {msg && <p className="saved" role="status">{msg}</p>}
      {!promos.length ? <p className="muted adm-empty">Акций пока нет.</p> : (
        <ul className="adm-card adm-list">
          {promos.map((p) => (
            <li key={p.id}>
              <div>
                <b>{p.title}{p.price ? ` · ${p.price}` : ""}</b>
                <span>{live.has(p.id) ? "На сайте" : p.active ? "Срок прошёл" : "Скрыта"}{p.until ? ` · до ${p.until.split("-").reverse().join(".")}` : " · без срока"}</span>
              </div>
              <div className="adm-li-act">
                <button className="btn ghost sm" onClick={() => { setMsg(""); setEdit({ ...p }); }}>Изменить</button>
                <button className="link" onClick={() => save({ op: "savePromo", promo: { ...p, active: !p.active } }).catch(onErr)}>{p.active ? "Скрыть" : "Показать"}</button>
                <button className="link" onClick={() => { if (confirm(`Удалить акцию «${p.title}»?`)) save({ op: "deletePromo", id: p.id }).then(() => setMsg("Акция удалена.")).catch(onErr); }}>Удалить</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ---------- Работы ---------- */
function Works({ ctx, setCtx, onErr }: { ctx: Ctx; setCtx: Setter; onErr: OnErr }) {
  const works = ctx.content.works ?? ctx.defaultWorks;
  const [f, setF] = useState({ title: "", car: "", text: "", photo: "" });
  const [busy, setBusy] = useState("");
  const save = (body: object) => api<Ctx>("/api/admin/content", body).then((r) => setCtx((c) => ({ ...c, content: r.content })));
  return (
    <>
      <form className="adm-card adm-form" onSubmit={async (e) => {
        e.preventDefault(); if (!f.photo) return; setBusy("save");
        try { await save({ op: "addWork", work: f }); setF({ title: "", car: "", text: "", photo: "" }); } catch (x) { onErr(x); } finally { setBusy(""); }
      }}>
        <h3>Новая работа</h3>
        <label>Фото
          <input type="file" accept="image/*" onChange={async (e) => {
            const file = e.target.files?.[0]; if (!file) return;
            setBusy("photo");
            try { setF((x) => ({ ...x, photo: "" })); const url = await uploadPhoto(file, "works"); setF((x) => ({ ...x, photo: url })); } catch (x) { onErr(x); } finally { setBusy(""); }
          }} />
        </label>
        {f.photo && <img className="adm-prev" src={f.photo} alt="" />}
        <label>Что сделали *<input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Замена ГРМ" /></label>
        <label>Машина<input value={f.car} onChange={(e) => setF({ ...f, car: e.target.value })} placeholder="Skoda Octavia 1.8" /></label>
        <label>Пара слов<textarea rows={3} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} placeholder="С чем приехали и что нашли" /></label>
        <button className="btn" type="submit" disabled={!!busy || !f.photo}>{busy === "photo" ? "Загружаем фото…" : busy === "save" ? "Публикуем…" : "Опубликовать на сайте"}</button>
      </form>
      <div className="adm-works">
        {works.map((w) => (
          <article key={w.id} className="adm-card">
            <img src={w.photo} alt="" />
            <b>{w.title}</b>
            <span className="muted">{[w.car || w.tag, w.date && short(w.date)].filter(Boolean).join(" · ")}</span>
            <button className="link" onClick={() => { if (confirm(`Убрать с сайта «${w.title}»?`)) save({ op: "removeWork", id: w.id }).catch(onErr); }}>Убрать с сайта</button>
          </article>
        ))}
      </div>
    </>
  );
}

/* ---------- Статьи ---------- */
const EMPTY: Partial<Article> = { title: "", description: "", tag: "", date: "", cover: "", body: "" };
function Articles({ ctx, setCtx, onErr }: { ctx: Ctx; setCtx: Setter; onErr: OnErr }) {
  const [edit, setEdit] = useState<{ a: Partial<Article>; prev?: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const save = (body: object) => api<Ctx & { saved?: Article }>("/api/admin/content", body).then((r) => { setCtx((c) => ({ ...c, content: r.content, articles: r.articles })); return r; });

  if (edit) {
    const a = edit.a;
    const set = (k: keyof Article) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setEdit({ ...edit, a: { ...a, [k]: e.target.value } });
    return (
      <form className="adm-form" onSubmit={async (e) => {
        e.preventDefault(); setBusy("save"); setErr("");
        try { const r = await save({ op: "saveArticle", article: a, prevSlug: edit.prev }); setEdit(null); setMsg(`Статья «${r.saved?.title}» опубликована.`); }
        catch (x) { if (x instanceof AuthError) onErr(x); else setErr(errText((x as Error).message)); }
        finally { setBusy(""); }
      }}>
        <h3>{edit.prev ? "Редактировать статью" : "Новая статья"}</h3>
        <label>Заголовок *<input required value={a.title} onChange={set("title")} placeholder="Когда менять тормозную жидкость" /></label>
        <label>Коротко о чём статья<textarea rows={2} value={a.description} onChange={set("description")} placeholder="1–2 предложения: видно в карточке и в поиске Яндекса" /></label>
        <div className="adm-grid">
          <label>Рубрика<input value={a.tag} onChange={set("tag")} placeholder="Тормоза" list="art-tags" /></label>
          <label>Дата<input type="date" value={a.date} onChange={set("date")} /></label>
        </div>
        <datalist id="art-tags">{[...new Set(ctx.articles.map((x) => x.tag))].map((t) => <option key={t} value={t} />)}</datalist>
        <label>Обложка
          <input type="file" accept="image/*" onChange={async (e) => {
            const file = e.target.files?.[0]; if (!file) return;
            setBusy("photo");
            try { const url = await uploadPhoto(file, "articles"); setEdit((x) => x && { ...x, a: { ...x.a, cover: url } }); } catch (x) { onErr(x); } finally { setBusy(""); }
          }} />
        </label>
        {a.cover && <div className="row"><img className="adm-prev" src={a.cover} alt="" /><button type="button" className="link" onClick={() => setEdit({ ...edit, a: { ...a, cover: "" } })}>Убрать обложку</button></div>}
        <label>Текст *<textarea required rows={16} value={a.body} onChange={set("body")} placeholder={"Абзацы через пустую строку.\n\n## Подзаголовок\n- пункт списка\n- ещё пункт"} /></label>
        <p className="muted adm-small">Подзаголовок: строка с «## » в начале. Пункт списка: строка с «- ». Новый абзац: пустая строка.</p>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row">
          <button className="btn" type="submit" disabled={!!busy}>{busy === "save" ? "Публикуем…" : busy === "photo" ? "Загружаем фото…" : "Опубликовать"}</button>
          <button type="button" className="btn ghost" onClick={() => { setEdit(null); setErr(""); }}>Отмена</button>
        </div>
      </form>
    );
  }

  return (
    <>
      <div className="adm-actions">
        <button className="btn" onClick={() => { setMsg(""); setEdit({ a: { ...EMPTY, date: isoDay(msk()) } }); }}>＋ Новая статья</button>
      </div>
      <p className="muted adm-hint">Статьи показываются в блоке «Статьи от мастеров FOX» на главной и на странице /stati. Публикуются сразу.</p>
      {msg && <p className="saved" role="status">{msg}</p>}
      <ul className="adm-card adm-list">
        {ctx.articles.map((a) => (
          <li key={a.slug}>
            <div><b>{a.title}</b><span>{a.tag} · {short(a.date)}</span><a href={`/stati/${a.slug}`} target="_blank" rel="noreferrer">Открыть на сайте →</a></div>
            <div className="adm-li-act">
              <button className="btn ghost sm" onClick={() => { setMsg(""); setEdit({ a: { ...a }, prev: a.slug }); }}>Изменить</button>
              <button className="link" onClick={() => { if (confirm(`Удалить статью «${a.title}» с сайта?`)) save({ op: "deleteArticle", slug: a.slug }).then(() => setMsg("Статья удалена.")).catch(onErr); }}>Удалить</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------- Отзывы ---------- */
function Reviews({ ctx, setCtx, onErr }: { ctx: Ctx; setCtx: Setter; onErr: OnErr }) {
  const b = ctx.content.badge;
  const [f, setF] = useState({ rating: b.rating, votes: String(b.votes), reviews: String(b.reviews) });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const hidden = new Set(ctx.content.hiddenReviews);
  const save = (body: object) => api<Ctx>("/api/admin/content", body).then((r) => setCtx((c) => ({ ...c, content: r.content })));
  return (
    <>
      <form className="adm-form" onSubmit={async (e) => {
        e.preventDefault(); setErr(""); setMsg("");
        try { await save({ op: "badge", rating: f.rating, votes: Number(f.votes), reviews: Number(f.reviews) }); setMsg("Плашка обновлена на сайте."); }
        catch (x) { if (x instanceof AuthError) onErr(x); else setErr(errText((x as Error).message)); }
      }}>
        <h3>Плашка рейтинга</h3>
        <p className="muted adm-small">Сверяйте с карточкой FOX на Яндекс Картах. Цифры видны на первом экране и в блоке отзывов.</p>
        <div className="adm-grid three">
          <label>Рейтинг<input value={f.rating} onChange={(e) => setF({ ...f, rating: e.target.value })} inputMode="decimal" placeholder="5,0" /></label>
          <label>Оценок<input value={f.votes} onChange={(e) => setF({ ...f, votes: e.target.value.replace(/\D/g, "") })} inputMode="numeric" /></label>
          <label>Отзывов<input value={f.reviews} onChange={(e) => setF({ ...f, reviews: e.target.value.replace(/\D/g, "") })} inputMode="numeric" /></label>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        {msg && <p className="saved" role="status">{msg}</p>}
        <button className="btn" type="submit">Сохранить</button>
      </form>
      <section className="adm-card">
        <h3>Отзывы в ленте «Что говорят…»</h3>
        <p className="muted adm-small">Снимите галочку, чтобы скрыть отзыв с сайта. Сейчас показано {reviews.length - hidden.size} из {reviews.length}.</p>
        <ul className="adm-revs">
          {reviews.map((r) => {
            const id = `${r.n}|${r.d}`;
            return (
              <li key={id}>
                <label className="check">
                  <input type="checkbox" checked={!hidden.has(id)} onChange={(e) => save({ op: "review", id, hidden: !e.target.checked }).catch(onErr)} />
                  <span><b>{r.n}</b> <small className="muted">{short(r.d)}</small><br />{r.t.length > 160 ? `${r.t.slice(0, 160)}…` : r.t}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

/* ---------- Настройки ---------- */
type TgState = { token: boolean; valid?: boolean; bot?: string | null; chat: boolean; webhook?: string; hookError?: string };
function Settings({ onErr }: { onErr: OnErr }) {
  const [s, setS] = useState<TgState | null>(null);
  const [msg, setMsg] = useState("");
  const load = useCallback(() => api<TgState>("/api/admin/telegram").then(setS).catch(onErr), [onErr]);
  useEffect(() => { load(); }, [load]);
  const hookOk = !!s?.webhook && s.webhook.endsWith("/api/telegram");
  const Line = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => <li className={ok ? "ok" : "no"}><span aria-hidden="true">{ok ? "✓" : "•"}</span>{children}</li>;
  return (
    <section className="adm-card">
      <h3>Telegram-бот для заявок</h3>
      {!s ? <p className="muted">Проверяем…</p> : (
        <ul className="adm-check">
          <Line ok={s.token && !!s.valid}>{s.token ? (s.valid ? <>Бот @{s.bot} найден</> : "Токен бота неверный: проверьте TELEGRAM_BOT_TOKEN") : "Нет токена бота: переменная TELEGRAM_BOT_TOKEN в Vercel"}</Line>
          <Line ok={hookOk}>{hookOk ? "Кнопки под заявками работают" : "Кнопки под заявками не подключены: нажмите «Подключить бота»"}{s.hookError ? ` (последняя ошибка: ${s.hookError})` : ""}</Line>
          <Line ok={s.chat}>{s.chat ? "Рабочий чат указан" : "Нет id рабочего чата: напишите в чате /id и вставьте ответ бота в TELEGRAM_CHAT_ID"}</Line>
        </ul>
      )}
      <div className="row">
        <button className="btn" disabled={!s?.token || !s.valid} onClick={() => api<{ url: string }>("/api/admin/telegram", {}).then(() => { setMsg("Бот подключён."); load(); }).catch((x) => (x instanceof AuthError ? onErr(x) : setMsg((x as Error).message === "https_only" ? "Подключать нужно на живом сайте (https), не на локальной копии." : "Не получилось подключить. Проверьте токен.")))}>Подключить бота</button>
        <button className="btn ghost sm" onClick={load}>Проверить ещё раз</button>
      </div>
      {msg && <p className="saved" role="status">{msg}</p>}
      <p className="muted adm-small">После изменения переменных в Vercel нужен новый деплой (Deployments → Redeploy). Пошаговая инструкция есть у разработчика сайта.</p>
    </section>
  );
}

const TABS = [["bookings", "Записи"], ["prices", "Цены"], ["promos", "Акции"], ["works", "Работы"], ["articles", "Статьи"], ["reviews", "Отзывы"], ["settings", "Настройки"]] as const;

export default function Admin() {
  const [auth, setAuth] = useState<boolean | null>(null);
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("bookings");
  const [err, setErr] = useState("");

  const onErr = useCallback((e: unknown) => {
    if (e instanceof AuthError) { setAuth(false); return; }
    setErr(errText((e as Error).message));
  }, []);
  const load = useCallback(() => api<Ctx>("/api/admin/content").then((r) => { setCtx(r); setAuth(true); }).catch((e) => { if (e instanceof AuthError) setAuth(false); else { setAuth(true); setErr(errText((e as Error).message)); } }), []);
  useEffect(() => { load(); }, [load]);
  const set: Setter = (fn) => setCtx((c) => (c ? fn(c) : c));

  if (auth === null) return null;
  if (!auth) return <Login onIn={() => { setErr(""); load(); }} />;

  return (
    <div className="adm">
      <aside className="adm-side">
        <span className="logo">FOX<small>Кабинет сервиса</small></span>
        <nav>
          {TABS.map(([k, v]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); setErr(""); }}>{v}</button>)}
        </nav>
        <div className="adm-foot">
          <Link className="link" href="/" target="_blank">Открыть сайт</Link>
          <button className="link" onClick={() => api("/api/admin/login", undefined, "DELETE").finally(() => setAuth(false))}>Выйти</button>
        </div>
      </aside>
      <main className="adm-main">
        <h1>{TABS.find(([k]) => k === tab)![1]}</h1>
        {err && <p className="err adm-err" role="alert">{err} <button className="link" onClick={() => setErr("")}>Закрыть</button></p>}
        {tab === "bookings" && <Bookings onErr={onErr} />}
        {tab === "settings" && <Settings onErr={onErr} />}
        {tab !== "bookings" && tab !== "settings" && (!ctx ? <p className="muted">Загружаем…</p> : (
          <>
            {tab === "prices" && <Prices ctx={ctx} setCtx={set} onErr={onErr} />}
            {tab === "promos" && <Promos ctx={ctx} setCtx={set} onErr={onErr} />}
            {tab === "works" && <Works ctx={ctx} setCtx={set} onErr={onErr} />}
            {tab === "articles" && <Articles ctx={ctx} setCtx={set} onErr={onErr} />}
            {tab === "reviews" && <Reviews ctx={ctx} setCtx={set} onErr={onErr} />}
          </>
        ))}
      </main>
    </div>
  );
}
