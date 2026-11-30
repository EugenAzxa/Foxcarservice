// /llms.txt — справка о FOX Car Service для AI-ассистентов (стандарт llmstxt.org)
import { buildLlms, llmsResponse } from "@/lib/llms";

export const dynamic = "force-dynamic";
export async function GET() { return llmsResponse(await buildLlms(false)); }
