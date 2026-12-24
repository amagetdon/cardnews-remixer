"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * 만드는 중 화면 — 지금 몇 단계인지, 몇 % 됐는지 실시간으로 보여 준다.
 * 글 쓰기와 사진 만들기는 동시에 돌아가므로 '진행 중' 단계가 둘일 수 있다.
 * (사진 몇 장 같은 내부 숫자는 보여 주지 않는다 — %로만)
 */

export type StageKey = "fetch" | "write" | "photo" | "design" | "finish";
export type StageStatus = "wait" | "run" | "done" | "skip" | "fail";
type Stage = { status: StageStatus; startedAt?: number; frac?: number; note?: string };
/** 단계 설명: label=단계 이름, doing=지금 하는 일, title=큰 제목, weight=전체 %에서 차지하는 몫, expect=보통 걸리는 초 */
export type StageMeta = { label: string; doing: string; title: string; weight: number; expect: number };
export type ProgressConfig<K extends string> = { meta: Record<K, StageMeta>; order: K[]; both?: [K, K, string] };

const META: Record<StageKey, StageMeta> = {
  fetch: { label: "게시물 가져오기", doing: "인스타그램에서 사진과 글을 가져오는 중", title: "게시물을 가져오고 있어요", weight: 10, expect: 6 },
  write: { label: "새 글 쓰기", doing: "원본을 읽고 새 말투로 다시 쓰는 중", title: "새 글을 쓰고 있어요", weight: 30, expect: 25 },
  photo: { label: "새 사진 만들기", doing: "원본 색감은 살리고 구도를 새로 잡는 중", title: "새 사진을 만들고 있어요", weight: 40, expect: 70 },
  design: { label: "디자인 입히기", doing: "고른 템플릿에 글을 자리 잡는 중", title: "디자인을 입히고 있어요", weight: 12, expect: 20 },
  finish: { label: "마무리", doing: "편집 화면을 준비하는 중", title: "거의 다 됐어요", weight: 8, expect: 2 },
};
/** 사진 만들기 (기본값) */
export const PHOTO_PROGRESS: ProgressConfig<StageKey> = {
  meta: META,
  order: ["fetch", "write", "photo", "design", "finish"],
  both: ["write", "photo", "새 글과 새 사진을 동시에 만들고 있어요"],
};

const fresh = <K extends string>(order: K[]) => Object.fromEntries(order.map((k) => [k, { status: "wait" }])) as Record<K, Stage>;

/**
 * 단계 하나가 얼마나 됐는지 (0~1).
 * 진짜 진행률(frac)을 알면 그걸 쓰고, 모르는 단계(서버 응답 기다리기)는 그 단계 안에서만 걸린 시간으로 천천히 채운다 (97%에서 멈춤, 끝나야 100%)
 */
function stageFrac(meta: StageMeta, s: Stage, now: number) {
  if (s.status === "done") return 1;
  if (s.status !== "run") return s.status === "fail" ? (s.frac ?? 0) : 0;
  const t = (now - (s.startedAt ?? now)) / 1000;
  const byTime = meta.expect > 0 ? 0.9 * (1 - Math.exp(-t / meta.expect)) : 0;
  return Math.min(0.97, Math.max(byTime, (s.frac ?? 0) * 0.97));
}

export function useProgress<K extends string = StageKey>(config: ProgressConfig<K> = PHOTO_PROGRESS as unknown as ProgressConfig<K>) {
  const { meta, order } = config;
  const [stages, setStages] = useState<Record<K, Stage>>(() => fresh(order));
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const shown = useRef(0);

  const begin = useCallback((plan: Partial<Record<K, StageStatus>>) => {
    const t = Date.now();
    const s = fresh(order);
    for (const k of order) if (plan[k]) s[k] = { status: plan[k]!, startedAt: plan[k] === "run" ? t : undefined };
    shown.current = 0;
    setStartedAt(t);
    setStages(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = useCallback((key: K, status: StageStatus, frac?: number) => {
    setStages((prev) => {
      const cur = prev[key];
      const next: Stage = {
        status,
        startedAt: status === "run" ? (cur.status === "run" ? cur.startedAt : Date.now()) : cur.startedAt,
        frac: frac ?? cur.frac,
        note: status === "run" ? cur.note : undefined,
      };
      return { ...prev, [key]: next };
    });
  }, []);

  // 진행률만 올린다 — 이미 끝난(또는 멈춘) 단계를 늦게 온 진행률이 다시 '진행 중'으로 되돌리지 않게
  // note: 지금 하는 일을 더 자세히 (예: "틱톡 검색 중 3/4")
  const tick = useCallback((key: K, frac: number, note?: string) => {
    setStages((prev) => {
      const cur = prev[key];
      if (cur.status === "done" || cur.status === "fail" || cur.status === "skip") return prev;
      return { ...prev, [key]: { status: "run", startedAt: cur.status === "run" ? cur.startedAt : Date.now(), frac, note: note ?? cur.note } };
    });
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const live = order.filter((k) => stages[k].status !== "skip");
  const total = live.reduce((a, k) => a + meta[k].weight, 0) || 1;
  const raw = live.reduce((a, k) => a + meta[k].weight * stageFrac(meta[k], stages[k], now), 0) / total;
  const allDone = live.every((k) => stages[k].status === "done");
  // 단계 구성이 바뀌어도 숫자가 뒤로 가지 않게 (다 끝나야 100)
  shown.current = allDone ? 100 : Math.max(shown.current, Math.min(99, Math.floor(raw * 100)));

  return { config, stages, begin, set, tick, percent: shown.current, elapsed: Math.max(0, Math.floor((now - startedAt) / 1000)), now };
}

type Props<K extends string> = ReturnType<typeof useProgress<K>> & {
  /** 실패했을 때 그 단계 아래에 보여 줄 내용 (이유·고치는 법) */
  failure?: ReactNode;
  /** 큰 제목 아래 한 줄 */
  hint?: string;
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function ProgressPanel<K extends string>({ config, stages, percent, elapsed, now, failure, hint }: Props<K>) {
  const { meta: META, order: ORDER } = config;
  const live = ORDER.filter((k) => stages[k].status !== "skip");
  const running = live.filter((k) => stages[k].status === "run");
  const failed = live.find((k) => stages[k].status === "fail");
  const idx = Math.max(0, live.indexOf(failed ?? running[0] ?? live.find((k) => stages[k].status === "wait") ?? live[live.length - 1]));
  const both = config.both;
  const title = failed
    ? `${META[failed].label}에서 멈췄어요`
    : both && running.includes(both[0]) && running.includes(both[1])
      ? both[2]
      : META[running[0] ?? live[idx]].title;

  return (
    <div className="prog" aria-live="polite">
      <div className="prog-top">
        <p className="prog-step">
          <b>{idx + 1}단계</b> {META[live[idx]].label} · {failed ? "멈춤" : running.length ? "진행 중" : "준비 중"}
        </p>
        <div className="prog-segs">
          {live.map((k) => (
            <span key={k} className={`prog-seg is-${stages[k].status}`}>
              <i style={{ width: `${Math.round(stageFrac(META[k], stages[k], now) * 100)}%` }} />
            </span>
          ))}
        </div>
      </div>

      <div className="prog-grid">
        <section className="prog-main">
          <div className="prog-head">
            <span className={`prog-ring${failed ? " is-fail" : ""}`} />
            <div>
              <h2>{title}</h2>
              <p>{failed ? "아래 이유를 확인하고 다시 눌러 주세요." : hint ?? "화면을 닫지 말고 잠시만 기다려 주세요."}</p>
            </div>
          </div>

          <div className="prog-pct">
            <strong>{percent}<small>%</small></strong>
            <span>{mmss(elapsed)} 지남</span>
          </div>
          <div className="prog-bar"><i style={{ width: `${percent}%` }} /></div>

          <ul className="prog-tasks">
            {live.filter((k) => stages[k].status !== "done").slice(0, 3).map((k) => (
              <li key={k} className={`is-${stages[k].status}`}>
                <span className="prog-dot" />
                <div>
                  <b>{META[k].label}</b>
                  <small>{stages[k].status === "run" ? stages[k].note || META[k].doing : stages[k].status === "fail" ? "여기서 멈췄어요" : "기다리는 중"}</small>
                </div>
              </li>
            ))}
          </ul>
          {failure && <div className="prog-fail" role="alert">{failure}</div>}
        </section>

        <aside className="prog-side">
          <h3>진행 단계</h3>
          <ol>
            {live.map((k, i) => {
              const st = stages[k].status;
              return (
                <li key={k} className={`is-${st}`}>
                  <span className="prog-badge">{st === "done" ? "✓" : st === "fail" ? "!" : i + 1}</span>
                  <div>
                    <b>{META[k].label}</b>
                    {st === "run" && <small>진행 중 · {Math.round(stageFrac(META[k], stages[k], now) * 100)}%</small>}
                    {st === "fail" && <small>멈춤</small>}
                    {st === "done" && <small>완료</small>}
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
    </div>
  );
}
