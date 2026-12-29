import { NextResponse } from "next/server";
import { requestApiKey } from "@/lib/user-key";
import { withApiKey } from "@/lib/openai";
import { ctaText, makeVideoPlan, slotsText } from "@/lib/video/script";
import { judgeVersions, writeVersion } from "@/lib/video/writer";
import { clampPersona, type Persona } from "@/lib/video/persona";
import { requireVideo, videoFail } from "@/lib/video/access";

export const runtime = "nodejs";
export const maxDuration = 300; // 쓰기 1번 + 다시 쓰기 최대 2번 + 컷 맞춤 심사 (시간 예산은 lib/video/quality.ts PLAN_BUDGET)

type Body = { frames?: { t: number; dataUrl: string }[]; caption?: string; keyword?: string; duration?: number; slots?: { start: number; end: number; y: number }[]; maxChars?: number; personas?: Persona[]; speed?: number; vspeed?: number; direction?: string; quiet?: { total?: number; synced?: boolean } };

/** 장면 캡처 + 캡션 → 상단 제목 + 내레이션(자막) + 캡션 */
export async function POST(req: Request) {
  try {
    await requireVideo();
    const startedAt = Date.now();
    const b = ((await req.json().catch(() => ({}))) ?? {}) as Body;
    const frames = (b.frames ?? []).filter((f) => typeof f.dataUrl === "string" && f.dataUrl.startsWith("data:image/")).slice(0, 16);
    if (!frames.length) return NextResponse.json({ error: "영상 장면을 읽지 못했어요." }, { status: 400 });
    const key = await requestApiKey(); // 이용자 본인 키만 (운영자 키 대납 없음)
    const base = {
      frames,
      caption: (b.caption ?? "").slice(0, 3000),
      keyword: (b.keyword ?? "").trim().slice(0, 20),
      duration: Math.max(1, Number(b.duration) || 10),
      maxChars: Number(b.maxChars) || undefined,
      slots: (b.slots ?? []).slice(0, 20).map((x) => ({ start: Number(x.start) || 0, end: Number(x.end) || 0, y: Number(x.y) || 0 })),
    };
    const personas = (Array.isArray(b.personas) ? b.personas : []).slice(0, 6).map(clampPersona);
    if (!personas.length) return NextResponse.json(await withApiKey(key, () => makeVideoPlan(base)));
    // 고른 페르소나마다 대본 하나씩 동시에 → 저장 전 검사·다시 쓰기 → 컷 맞춤 심사로 장면 없는 줄이 적은 순 (하나가 실패해도 나머지로)
    const input = {
      frames: base.frames,
      caption: base.caption,
      cta: "",
      duration: base.duration,
      maxChars: Math.max(8, Math.min(24, Math.round(base.maxChars || 16))),
      speed: Math.min(1.8, Math.max(0.8, Number(b.speed) || 1.2)),
      vspeed: Math.min(1.5, Math.max(1, Number(b.vspeed) || 1.2)),
      slotText: slotsText(base.slots),
      direction: String(b.direction ?? "").slice(0, 800),
      startedAt,
      quiet: b.quiet ? { total: Math.min(90, Math.max(4, Number(b.quiet.total) || base.duration)), synced: !!b.quiet.synced } : undefined, // 말 없는 영상: 짧은 자막만
    };
    const plans = await withApiKey(key, async () => {
      const settled = await Promise.allSettled(personas.map((x) => writeVersion(x, { ...input, cta: x.cta.trim() || ctaText(base.keyword) })));
      const done = settled
        .flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))
        .filter((p) => p.lines.length > 0); // 빈 대본은 고를 수 없게 아예 뺀다
      const failed = settled.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));
      if (failed.length) console.error("[video/plan] 실패한 페르소나", failed.length, failed[0]);
      // 전부 실패하면 첫 실패 이유 그대로 (1분당 한도·키 문제 등을 이용자에게 정확히 알려 주게)
      if (!done.length) throw failed[0] ?? new Error("대본을 만들지 못했어요.");
      return judgeVersions(done, { ...input, cta: ctaText(base.keyword) }, personas);
    });
    return NextResponse.json({ plans });
  } catch (e) {
    return videoFail(e, "plan");
  }
}
