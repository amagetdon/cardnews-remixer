import { NextResponse } from "next/server";
import { requestApiKey } from "@/lib/user-key";
import { withApiKey } from "@/lib/openai";
import { matchProduct } from "@/lib/video/match";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 60;

const isImg = (s: unknown): s is string => typeof s === "string" && s.startsWith("data:image/") && s.length < 400_000;

/** 원본 릴스 장면 + 찾은 영상들 장면 → 영상마다 같은 제품인지 0~5 (이용자 본인 키) */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const b = ((await req.json().catch(() => ({}))) ?? {}) as { product?: string; ref?: unknown[]; sheets?: unknown[] };
    const ref = (b.ref ?? []).filter(isImg).slice(0, 4);
    const sheets = (b.sheets ?? []).slice(0, 16);
    if (!ref.length || !sheets.length || !sheets.every(isImg)) return NextResponse.json({ error: "비교할 장면이 없어요." }, { status: 400 });
    const key = await requestApiKey();
    return NextResponse.json({ same: await withApiKey(key, () => matchProduct({ product: String(b.product ?? "").slice(0, 80), ref, sheets: sheets as string[] })) });
  } catch (e) {
    return videoFail(e, "match");
  }
}
