import { NextResponse } from "next/server";
import { pageByHandle, recordHit } from "@/lib/bio/store";
import { HANDLE_RE } from "@/lib/bio/types";

export const runtime = "nodejs";

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|kakaotalk-scrap|preview|headless|lighthouse/i;

/** 공개 페이지 방문(i 없음)·링크 클릭(i=항목 id) 1번 기록 — 누구나 (로그인 X) */
export async function POST(req: Request) {
  if (BOT.test(req.headers.get("user-agent") ?? "")) return new NextResponse(null, { status: 204 });
  const body = (await req.text().catch(() => "")).slice(0, 300);
  let h = "", i = "";
  try {
    ({ h = "", i = "" } = JSON.parse(body) as { h?: string; i?: string });
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  if (typeof h !== "string" || !HANDLE_RE.test(h) || typeof i !== "string" || !/^[a-zA-Z0-9_-]{0,40}$/.test(i)) return new NextResponse(null, { status: 204 });
  const page = await pageByHandle(h);
  if (!page || !page.published) return new NextResponse(null, { status: 204 });
  // 실제로 있는 항목만 센다
  if (i && !page.content.blocks.some((b) => b.id === i)) return new NextResponse(null, { status: 204 });
  await recordHit(page.id, i);
  return new NextResponse(null, { status: 204 });
}
