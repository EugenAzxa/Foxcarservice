// Вход в кабинет мастеров. Пароль задаётся в Vercel: переменная ADMIN_PASSWORD.
// После входа браузер получает подписанную cookie на 30 дней (httpOnly, только HTTPS).
// Смена пароля в Vercel сразу выкидывает все старые входы.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "fox_adm";
const DAYS = 30;

const key = () => createHash("sha256").update(`fox-admin:${process.env.ADMIN_PASSWORD ?? ""}`).digest();
const sign = (exp: number) => createHmac("sha256", key()).update(`adm:${exp}`).digest("hex");
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const adminConfigured = () => !!process.env.ADMIN_PASSWORD;

export function checkPassword(p: string) {
  const want = process.env.ADMIN_PASSWORD;
  if (!want) return false;
  const h = (s: string) => createHash("sha256").update(s).digest("hex");
  return same(h(p), h(want));
}

export async function startSession() {
  const exp = Date.now() + DAYS * 864e5;
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DAYS * 86400,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin() {
  if (!adminConfigured()) return false;
  const v = (await cookies()).get(COOKIE)?.value ?? "";
  const [exp, sig] = v.split(".");
  const n = Number(exp);
  return !!sig && n > Date.now() && same(sig, sign(n));
}

/** Для обработчиков API: 401, если не вошли. */
export async function guard() {
  return (await isAdmin()) ? null : Response.json({ ok: false, error: "auth" }, { status: 401 });
}
