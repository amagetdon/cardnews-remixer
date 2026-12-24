import { NextResponse } from "next/server";
import { requestApiKey } from "@/lib/user-key";
import { withApiKey } from "@/lib/openai";
import { makeSearchTerms } from "@/lib/video/search-terms";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 60;

/** 원본 릴스 장면 + 캡션 → 제품 이름 + 검색어 (한국어·중국어·영어) */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const b = ((await req.json().catch(() => ({}))) ?? {}) as { frames?: { t: number; dataUrl: string }[]; caption?: string };
    const frames = (b.frames ?? []).filter((f) => typeof f.dataUrl === "string" && f.dataUrl.startsWith("data:image/")).slice(0, 8);
    if (!frames.length) return NextResponse.json({ error: "영상 장면을 읽지 못했어요." }, { status: 400 });
    const key = await requestApiKey(); // 관리자는 서버 관리자 키, 회원은 본인 키 (지금 정책 그대로)
    return NextResponse.json(await withApiKey(key, () => makeSearchTerms({ frames, caption: (b.caption ?? "").slice(0, 3000) })));
  } catch (e) {
    return videoFail(e, "terms");
  }
}
