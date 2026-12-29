"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES, categorize, type HotCategory } from "@/lib/hot-category";
import type { HotReel, ReelsData } from "@/lib/reels";

/**
 * 영상 만들기 > 인기 게시물 — 사진 만들기의 인기 게시물(/hot)과 같은 화면.
 * 기간 탭 · 정렬(좋아요/댓글/조회수) · 계정 · 카테고리 칩 · 카드(마우스 올리면 '릴스 보기 / 각색하기').
 * 기본 정렬 = 댓글 많은 순 (댓글이 많이 달리는 게시물·상품이 가장 돈이 된다)
 */

const HIDDEN_KEY = "video.hot.hiddenCategories.v1";

type Period = "day" | "week" | "month" | "all";
type Sort = "likes" | "comments" | "views";

const PERIODS: { key: Period; label: string; days: number; hint: string }[] = [
  { key: "day", label: "일일", days: 1, hint: "최근 하루 안에 올라온 영상을" },
  { key: "week", label: "주간", days: 7, hint: "최근 7일 안에 올라온 영상을" },
  { key: "month", label: "월간", days: 30, hint: "최근 30일 안에 올라온 영상을" },
  { key: "all", label: "역대", days: 0, hint: "모은 영상 전부를" },
];
const SORTS: { key: Sort; label: string; word: string }[] = [
  { key: "likes", label: "❤️ 좋아요 많은 순", word: "좋아요" },
  { key: "comments", label: "💬 댓글 많은 순", word: "댓글" },
  { key: "views", label: "▶️ 조회수 많은 순", word: "조회수" },
];
const SHOW = 300;

const fmt = (n: number | null | undefined) =>
  n == null ? "-" : n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만` : n.toLocaleString("ko-KR");

function ago(sec: number, now: number) {
  if (!sec) return "";
  const h = Math.floor((now - sec * 1000) / 3_600_000);
  if (h < 1) return "방금 전";
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  if (d < 31) return `${d}일 전`;
  const dt = new Date(sec * 1000);
  return `${dt.getFullYear()}.${dt.getMonth() + 1}.${dt.getDate()}`;
}

const val = (r: HotReel, k: Sort) => (k === "likes" ? r.likes ?? 0 : k === "views" ? r.views ?? 0 : r.comments ?? 0);

export default function HotReels() {
  const router = useRouter();
  const [data, setData] = useState<ReelsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("all");
  const [sort, setSort] = useState<Sort>("comments");
  const [account, setAccount] = useState("all");
  // 카테고리 필터: 끈 카테고리만 기억한다 (처음엔 전부 켜짐). 다음에 열어도 그대로
  const [hidden, setHidden] = useState<HotCategory[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) || "[]");
      if (Array.isArray(v)) setHidden(v.filter((k) => CATEGORIES.some((c) => c.key === k)));
    } catch {}
  }, []);
  const saveHidden = (next: HotCategory[]) => {
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    } catch {}
  };
  const toggleCat = (k: HotCategory) => saveHidden(hidden.includes(k) ? hidden.filter((h) => h !== k) : [...hidden, k]);
  const onlyCat = (k: HotCategory) => saveHidden(CATEGORIES.map((c) => c.key).filter((c) => c !== k));

  useEffect(() => {
    fetch("/api/video/hot")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setData(j as ReelsData);
      })
      .catch((e) => setError((e as Error).message || "인기 게시물을 불러오지 못했어요."));
  }, []);

  // 영상마다 카테고리 (사진 쪽과 같은 카테고리·규칙)
  const catOf = useMemo(() => {
    const m = new Map<string, HotCategory>();
    const keys = new Set(CATEGORIES.map((c) => c.key));
    // 수집할 때 영상(썸네일 글자·장면)까지 보고 정한 카테고리가 있으면 그걸, 없으면 캡션으로
    if (data) for (const r of Object.values(data.reels)) m.set(r.code, r.cat && keys.has(r.cat as HotCategory) ? (r.cat as HotCategory) : categorize(`${r.caption ?? ""} ${r.ocr ?? ""}`));
    return m;
  }, [data]);

  const now = data ? Date.parse(data.updatedAt) : 0;

  // 기간·계정까지 고른 영상 (카테고리 필터 전) — 카테고리별 개수 표시에 씀
  const pool = useMemo(() => {
    if (!data) return [];
    const days = PERIODS.find((p) => p.key === period)!.days;
    const from = days ? now - days * 86_400_000 : 0;
    return Object.values(data.reels).filter(
      // 영상을 받을 수 없는 릴스(음악 들어간 릴스 등 — 수집할 때 확인)는 눌러도 실패하니 빼고 보여 준다
      (r) => r.thumb && r.playable !== false && (account === "all" || r.account === account) && (!days || (r.takenAt && r.takenAt * 1000 >= from)),
    );
  }, [data, period, account, now]);

  const counts = useMemo(() => {
    const m = new Map<HotCategory, number>();
    for (const r of pool) {
      const k = catOf.get(r.code) ?? "etc";
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [pool, catOf]);

  const list = useMemo(
    () =>
      pool
        .filter((r) => !hidden.includes(catOf.get(r.code) ?? "etc"))
        .sort((a, b) => val(b, sort) - val(a, sort) || (b.comments ?? 0) - (a.comments ?? 0))
        .slice(0, SHOW),
    [pool, hidden, catOf, sort],
  );

  const remix = (r: HotReel) => router.push(`/video?reel=${r.code}`);

  return (
    <>
      <h1>인기 게시물</h1>
      <p className="lead">
        상위 쇼핑 영상을 매일 모아서, 반응 좋은 순서로 보여 드려요.
        {data && (
          <>
            <br />
            <span className="small">마지막 업데이트: {new Date(data.updatedAt).toLocaleString("ko-KR", { dateStyle: "long", timeStyle: "short" })}</span>
          </>
        )}
      </p>

      <div className="hot-controls">
        <div className="seg hot-periods" role="tablist" aria-label="기간">
          {PERIODS.map((p) => (
            <button key={p.key} role="tab" aria-selected={period === p.key} className={period === p.key ? "on" : ""} onClick={() => setPeriod(p.key)} title={p.hint}>
              {p.label} 핫게시물
            </button>
          ))}
        </div>
        <div className="hot-filters">
          <div className="seg" aria-label="정렬">
            {SORTS.map((s) => (
              <button key={s.key} className={sort === s.key ? "on" : ""} onClick={() => setSort(s.key)}>
                {s.label}
              </button>
            ))}
          </div>
          <select value={account} onChange={(e) => setAccount(e.target.value)} aria-label="계정 고르기">
            <option value="all">모든 계정</option>
            {data?.accounts.map((a) => (
              <option key={a.name} value={a.name}>
                @{a.name}
                {a.followers ? ` (팔로워 ${fmt(a.followers)})` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="hot-cats" role="group" aria-label="카테고리 필터">
          <span className="hot-cats-label">카테고리</span>
          {CATEGORIES.filter((c) => (counts.get(c.key) ?? 0) > 0 || !hidden.includes(c.key)).map((c) => {
            const on = !hidden.includes(c.key);
            return (
              <button
                key={c.key}
                type="button"
                className={`hot-cat${on ? " on" : ""}`}
                aria-pressed={on}
                onClick={() => toggleCat(c.key)}
                onDoubleClick={() => onlyCat(c.key)}
                title={on ? "누르면 이 카테고리를 숨겨요 (두 번 누르면 이것만 보기)" : "누르면 다시 보여요"}
              >
                {c.label} <small>{counts.get(c.key) ?? 0}</small>
              </button>
            );
          })}
          {hidden.length > 0 && (
            <button type="button" className="hot-cat-reset" onClick={() => saveHidden([])}>
              전체 보기
            </button>
          )}
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          {PERIODS.find((p) => p.key === period)?.hint} {SORTS.find((s) => s.key === sort)?.word} 많은 순으로 보여 드려요.
        </p>
      </div>

      {error && <div className="notice notice-error">{error}</div>}
      {!data && !error && (
        <div className="hot-empty">
          <div className="spinner" />
          <p>불러오는 중이에요…</p>
        </div>
      )}
      {data && list.length === 0 && (
        <div className="hot-empty">
          {pool.length > 0 ? (
            <p>
              켜 둔 카테고리에 맞는 영상이 없어요.{" "}
              <button type="button" className="hot-cat-reset" onClick={() => saveHidden([])}>
                전체 보기
              </button>
            </p>
          ) : (
            <p>{period === "all" ? "아직 모은 영상이 없어요. 내일 아침 수집 후 다시 열어 주세요." : "이 기간에 올라온 영상이 없어요. 다른 기간을 눌러 보세요."}</p>
          )}
        </div>
      )}

      <div className="hot-grid">
        {list.map((r, i) => (
          <article className="hot-card" key={r.code}>
            <div className="hot-thumb vd-thumb">
              {r.thumb ? <img src={`/api/video/thumb/${r.code}`} alt={(r.caption || "").slice(0, 40)} loading="lazy" /> : <div className="hot-noimg">사진 없음</div>}
              <span className="hot-rank">{i + 1}</span>
              {r.duration ? <span className="hot-slides">▶ {Math.round(r.duration)}초</span> : null}
              <div className="hot-actions">
                <a className="btn btn-secondary" href={`https://www.instagram.com/reel/${r.code}/`} target="_blank" rel="noopener noreferrer">
                  게시물 보기 ↗
                </a>
                <button className="btn btn-primary" onClick={() => remix(r)}>
                  각색하기 ▶
                </button>
              </div>
            </div>
            <div className="hot-meta">
              <div className="hot-stats">
                {val(r, "likes") > 0 && <b className={sort === "likes" ? "hl" : ""}>❤️ {fmt(val(r, "likes"))}</b>}
                <b className={sort === "comments" ? "hl" : ""}>💬 {fmt(r.comments)}</b>
                <b className={sort === "views" ? "hl" : ""}>▶️ {fmt(r.views)}</b>
              </div>
              <div className="hot-who">
                @{r.account}
                {r.takenAt ? ` · ${ago(r.takenAt, now)}` : ""}
              </div>
              <p className="hot-cap">{r.caption || ""}</p>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
