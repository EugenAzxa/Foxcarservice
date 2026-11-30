// /llms-full.txt — то же, что /llms.txt, плюс полные тексты статей
import { buildLlms, llmsResponse } from "@/lib/llms";

export const dynamic = "force-dynamic";
export async function GET() { return llmsResponse(await buildLlms(true)); }
