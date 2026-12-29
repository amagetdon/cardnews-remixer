import { NextResponse } from "next/server";
import { requestApiKey } from "@/lib/user-key";
import { withApiKey } from "@/lib/openai";
import { judgeShots } from "@/lib/video/match";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 60;

const isImg = (s: unknown): s is string => typeof s === "string" && s.startsWith("data:image/") && s.length < 400_000;

/** 소스 영상의 컷마다 원본과 같은 제품을 실제로 찍은 깨끗한 화면인지 (이용자 본인 키) */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const b = ((await req.json().catch(() => ({}))) ?? {}) as { product?: string; ref?: unknown[]; sheets?: unknown[] };
    const ref = (b.ref ?? []).filter(isImg).slice(0, 4);
    const sheets = (b.sheets ?? []).slice(0, 16);
    if (!ref.length || !sheets.length || !sheets.every(isImg)) return NextResponse.json({ error: "비교할 장면이 없어요." }, { status: 400 });
    const key = await requestApiKey();
    return NextResponse.json({ shots: await withApiKey(key, () => judgeShots({ product: String(b.product ?? "").slice(0, 80), ref, sheets: sheets as string[] })) });
  } catch (e) {
    return videoFail(e, "shots");
  }
}
