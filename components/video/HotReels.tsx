"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { viewGain, type HotReel, type ReelsData } from "@/lib/reels";

type Sort = "gain" | "views" | "comments";
// 기본 = 댓글 많은 순 (댓글이 많이 달리는 게시물·상품이 가장 돈이 된다)
const SORT_LABEL: Record<Sort, string> = { comments: "댓글 많은 순", gain: "요즘 뜨는 순", views: "조회수 순" };

const fmt = (n: number | null | undefined) => {
  if (n == null) return "-";
  if (n >= 1e8) return `${(n / 1e8).toFixed(1).replace(/\.0$/, "")}억`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1).replace(/\.0$/, "")}만`;
  return n.toLocaleString("ko-KR");
};

/**
 * 인기 영상 — 매일 아침 자동으로 모은 쇼핑 릴스 계정들의 릴스 (조회수·댓글).
 * 카드의 '이 영상으로 만들기' 한 번이면 영상 만들기가 바로 시작된다.
 */
export default function HotReels({ limit, onPick }: { limit?: number; onPick?: (code: string) => void }) {
  const [data, setData] = useState<ReelsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("comments");
  const [account, setAccount] = useState("");

  useEffect(() => {
    fetch("/api/video/hot")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "불러오지 못했어요.");
        setData(j);
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  const list = useMemo(() => {
    const all = Object.values(data?.reels ?? {}).filter((r) => !account || r.account === account);
    const score = (r: HotReel) => (sort === "gain" ? viewGain(r) || (r.views ?? 0) / 100 : sort === "views" ? r.views ?? 0 : r.comments);
    return all.sort((a, b) => score(b) - score(a)).slice(0, limit ?? 200);
  }, [data, sort, account, limit]);

  return (
    <section className="vd-hot">
      <div className="vd-hot-head">
        <div>
          {limit ? <h2>인기 게시물에서 고르기</h2> : <h1>인기 게시물</h1>}
          <p className="muted small">
            쇼핑 릴스 계정 {data?.accounts.length ?? 0}곳을 매일 아침 자동으로 모아요
            {data?.updatedAt ? ` · ${new Date(data.updatedAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} 기준` : ""}
          </p>
        </div>
        <div className="vd-hot-filters">
          {(Object.keys(SORT_LABEL) as Sort[]).map((s) => (
            <button key={s} className={`vd-sort${sort === s ? " on" : ""}`} onClick={() => setSort(s)}>
              {SORT_LABEL[s]}
            </button>
          ))}
          {!limit && data && (
            <select value={account} onChange={(e) => setAccount(e.target.value)} aria-label="계정 고르기">
              <option value="">모든 계정</option>
              {data.accounts.map((a) => (
                <option key={a.name} value={a.name}>
                  @{a.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      {error && <div className="hot-empty">{error}</div>}
      {!data && !error && (
        <div className="hot-empty">
          <div className="spinner" />
          불러오는 중…
        </div>
      )}
      <div className="hot-grid vd-grid">
        {list.map((r, i) => (
          <article className="hot-card" key={r.code}>
            <div className="hot-thumb vd-thumb">
              {r.thumb ? <img src={`/api/video/thumb/${r.code}`} alt={(r.caption || "").slice(0, 40)} loading="lazy" /> : <div className="hot-noimg">미리보기 없음</div>}
              <span className="hot-rank">{i + 1}</span>
              <div className="hot-actions">
                <a className="btn btn-secondary" href={`https://www.instagram.com/reel/${r.code}/`} target="_blank" rel="noopener noreferrer">
                  릴스 보기 ↗
                </a>
                {onPick ? (
                  <button className="btn btn-primary" onClick={() => onPick(r.code)}>
                    이 영상으로 만들기 ▶
                  </button>
                ) : (
                  <Link className="btn btn-primary" href={`/video?reel=${r.code}`}>
                    이 영상으로 만들기 ▶
                  </Link>
                )}
              </div>
            </div>
            <div className="hot-meta">
              {viewGain(r) > 0 && <div className="hot-gain">하루 ▶ +{fmt(viewGain(r))}</div>}
              <div className="hot-stats">
                <b className={sort !== "comments" ? "hl" : ""}>▶ {fmt(r.views)}</b>
                <b className={sort === "comments" ? "hl" : ""}>💬 {fmt(r.comments)}</b>
              </div>
              <div className="hot-who">@{r.account}</div>
              {r.caption && <p className="hot-cap">{r.caption}</p>}
            </div>
          </article>
        ))}
      </div>
      {limit && data && Object.keys(data.reels).length > limit && (
        <div style={{ textAlign: "center", marginTop: 16 }}>
          <Link className="btn btn-secondary" href="/video/hot">
            인기 게시물 전체 보기 →
          </Link>
        </div>
      )}
    </section>
  );
}
