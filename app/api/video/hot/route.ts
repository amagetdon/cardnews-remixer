import { NextResponse } from "next/server";
import { reelsRawUrl } from "@/lib/reels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 인기 영상 목록 (reels-data 브랜치의 reels.json) — CDN 10분 캐시 */
export async function GET() {
  try {
    const bucket = Math.floor(Date.now() / 600_000);
    const res = await fetch(`${reelsRawUrl("reels.json")}?v=${bucket}`, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    return NextResponse.json(await res.json(), {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
    });
  } catch {
    return NextResponse.json({ error: "인기 영상을 아직 못 불러왔어요. 매일 아침 수집 후 다시 열어 주세요." }, { status: 503 });
  }
}
