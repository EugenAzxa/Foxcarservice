// Вход и выход из кабинета. Пароль: переменная ADMIN_PASSWORD в Vercel.
import { adminConfigured, checkPassword, endSession, startSession } from "@/lib/auth";

export async function POST(req: Request) {
  if (!adminConfigured()) return Response.json({ ok: false, error: "not_configured" }, { status: 503 });
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!checkPassword(String(password ?? ""))) {
    await new Promise((r) => setTimeout(r, 800)); // притормаживаем перебор
    return Response.json({ ok: false, error: "wrong" }, { status: 401 });
  }
  await startSession();
  return Response.json({ ok: true });
}

export async function DELETE() {
  await endSession();
  return Response.json({ ok: true });
}
