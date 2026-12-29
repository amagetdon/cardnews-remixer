"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { HotData } from "@/lib/hot";
import type { ReelsData } from "@/lib/reels";
import { useLoopStrip } from "./useLoopStrip";

type Item = { code: string; comments: number; cap: string };
const fmt = (n: number) => (n >= 10000 ? `${(n / 10000).toFixed(1)}만` : n.toLocaleString("ko-KR"));
const SHOW = 12;

/** 최근 한 달 댓글 많은 게시물. 모자라면 전체 기간에서 채운다 */
function pick(kind: "photo" | "video", d: HotData & ReelsData): Item[] {
  const all =
    kind === "video"
      ? Object.values(d.reels).filter((r) => r.thumb && r.playable !== false).map((r) => ({ code: r.code, comments: r.comments ?? 0, cap: r.caption ?? "", at: r.takenAt * 1000 }))
      : Object.values(d.posts).filter((p) => p.thumb).map((p) => ({ code: p.code, comments: p.comments ?? 0, cap: p.caption ?? "", at: Date.parse(p.date) }));
  const from = Date.parse(d.updatedAt) - 30 * 86_400_000;
  const fresh = all.filter((x) => x.at >= from);
  return (fresh.length >= SHOW ? fresh : all).sort((a, b) => b.comments - a.comments).slice(0, SHOW);
}

/** 만들기 첫 화면 아래: 뭘 넣을지 모를 때 바로 골라 시작하는 줄 */
export default function HotStrip({ kind }: { kind: "photo" | "video" }) {
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(kind === "video" ? "/api/video/hot" : "/api/hot")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => alive && setItems(pick(kind, d)))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [kind]);

  const view = useRef<HTMLDivElement>(null);
  useLoopStrip(view, !!items?.length);
  const step = (dir: 1 | -1) => view.current?.parentElement?.dispatchEvent(new CustomEvent("strip-step", { detail: dir }));

  if (items && !items.length) return null;
  return (
    <section className="strip">
      <div className="strip-head">
        <h2>요즘 댓글 많은 {kind === "video" ? "영상" : "사진"}</h2>
        <Link href={kind === "video" ? "/video/hot" : "/hot"}>전체 보기</Link>
      </div>
      {/* 오른쪽에서 왼쪽으로 계속 흐르고, 밀거나 끌거나 화살표로 넘길 수 있다. 이어 보이게 같은 줄을 두 번 놓는다 (둘째 줄은 화면 읽기·탭 이동에서 뺌) */}
      <div className="strip-wrap">
      {items && <button type="button" className="strip-arrow prev" aria-label="이전 게시물 보기" onClick={() => step(-1)}>‹</button>}
      {items && <button type="button" className="strip-arrow next" aria-label="다음 게시물 보기" onClick={() => step(1)}>›</button>}
      <div className="strip-view" ref={view}>
      <div className="strip-row">
        {(items ? [...items, ...items] : Array.from({ length: SHOW }, () => null)).map((x, i) =>
          x ? (
            <a key={i} aria-hidden={i >= items!.length || undefined} tabIndex={i >= items!.length ? -1 : undefined} className={`strip-card${i >= items!.length ? " strip-copy" : ""}`} href={kind === "video" ? `/video?reel=${x.code}` : `/?url=${encodeURIComponent(`https://www.instagram.com/p/${x.code}/`)}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={kind === "video" ? `/api/video/thumb/${x.code}` : `/api/hot/thumb/${x.code}`} alt={x.cap.slice(0, 40)} draggable={false} />
              <span className="strip-num">댓글 {fmt(x.comments)}</span>
              <span className="strip-go">이걸로 만들기</span>
            </a>
          ) : (
            <div key={i} className="strip-card strip-wait" />
          ),
        )}
      </div>
      </div>
      </div>
    </section>
  );
}
