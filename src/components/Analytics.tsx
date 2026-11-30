"use client";
// Google Tag Manager (GTM-PGKHB2V8) — только с согласия посетителя (152-ФЗ, cookie).
// Пока посетитель не нажал «Принять», скрипты Google не загружаются вообще.
// Выбор хранится в браузере посетителя; поменять его можно ссылкой «Настройки cookie» в подвале.
import { useEffect, useState } from "react";
import Script from "next/script";
import Link from "next/link";
import { usePathname } from "next/navigation";

const GTM_ID = "GTM-PGKHB2V8";
const KEY = "fox.cookies";
export const COOKIE_EVENT = "fox-cookie-settings";

type Choice = "yes" | "no" | null;
const read = (): Choice => { try { const v = localStorage.getItem(KEY); return v === "yes" || v === "no" ? v : null; } catch { return null; } };
const save = (v: "yes" | "no") => { try { localStorage.setItem(KEY, v); } catch { /* приватный режим */ } };

export default function Analytics() {
  const path = usePathname();
  const [choice, setChoice] = useState<Choice | "loading">("loading");
  useEffect(() => {
    setChoice(read());
    const open = () => setChoice(null);
    addEventListener(COOKIE_EVENT, open);
    return () => removeEventListener(COOKIE_EVENT, open);
  }, []);
  if (path?.startsWith("/admin")) return null; // в кабинете мастеров счётчиков нет

  return (
    <>
      {choice === "yes" && (
        <>
          <Script id="gtm-init" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());window.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});`}</Script>
          <Script id="gtm" strategy="afterInteractive" src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`} />
        </>
      )}
      {choice === null && (
        <div className="cookie" role="dialog" aria-label="Согласие на cookie">
          <p>
            Мы используем cookie и сервисы Google для статистики посещений, чтобы делать сайт удобнее.
            Подробнее в <Link href="/privacy#cookies">политике конфиденциальности</Link>.
          </p>
          <div className="cookie-btns">
            <button type="button" className="btn sm" onClick={() => { save("yes"); setChoice("yes"); }}>Принять</button>
            <button type="button" className="btn ghost sm" onClick={() => { save("no"); setChoice("no"); }}>Отклонить</button>
          </div>
        </div>
      )}
    </>
  );
}

/** Ссылка «Настройки cookie»: снова показывает баннер. */
export function CookieSettings() {
  return <button type="button" className="foot-staff" onClick={() => dispatchEvent(new Event(COOKIE_EVENT))}>Настройки cookie</button>;
}
