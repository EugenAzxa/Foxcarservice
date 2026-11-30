// Загрузка фото из кабинета (работы, обложки статей) в Vercel Blob. Браузер заранее сжимает до 1600 px.
import { guard } from "@/lib/auth";
import { blobReady, uploadImage } from "@/lib/content";

export async function POST(req: Request) {
  const no = await guard(); if (no) return no;
  if (!blobReady()) return Response.json({ ok: false, error: "blob_not_configured" }, { status: 503 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const folder = form?.get("folder") === "articles" ? "articles" : "works";
  if (!(file instanceof Blob) || !file.type.startsWith("image/")) return Response.json({ ok: false, error: "file" }, { status: 400 });
  if (file.size > 8 * 1024 * 1024) return Response.json({ ok: false, error: "too_big" }, { status: 413 });
  return Response.json({ ok: true, url: await uploadImage(file, folder) });
}
