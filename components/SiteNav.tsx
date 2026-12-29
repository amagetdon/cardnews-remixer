"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import { useLang } from "@/lib/lang";

const TABS = [
  { href: "/", label: "사진 콘텐츠 만들기" },
  { href: "/hot", label: "인기 게시물" },
  { href: "/templates", label: "디자인 템플릿" },
];
// 영상 만들기 쪽 탭 (사진 만들기와 같은 짜임)
const VIDEO_TABS = [
  { href: "/video", label: "영상 콘텐츠 만들기" },
  { href: "/video/hot", label: "인기 게시물" },
  { href: "/video/templates", label: "디자인 템플릿" },
  { href: "/video/personas", label: "페르소나 설정" },
  { href: "/video/voices", label: "목소리 선택" },
];
// 자동 DM 쪽 탭
const AUTODM_TABS = [{ href: "/autodm", label: "자동 DM" }];
// 영어 화면(자동 DM 검수 녹화용)에서 쓰는 메뉴 이름
const EN: Record<string, string> = { "사진 만들기": "Photos", "영상 만들기": "Videos", "자동 DM": "Auto DM", "내 페이지": "My page", "사진 콘텐츠 만들기": "Create photo content", "영상 콘텐츠 만들기": "Create video content", "인기 게시물": "Trending posts", "디자인 템플릿": "Templates", "페르소나 설정": "Personas", "목소리 선택": "Voices" };
/** 돈작가 스튜디오 — 맨 위 큰 갈래: 사진 만들기 / 영상 만들기 / 자동 DM / 내 페이지(링크 모음)
 *  자동 DM 은 관리자 화면에서 켠 경우에만 보인다 (/api/autodm/visible) */
const MODES = [
  { key: "photo", href: "/", label: "사진 만들기" },
  { key: "video", href: "/video", label: "영상 만들기" },
  { key: "autodm", href: "/autodm", label: "자동 DM" },
  { key: "bio", href: "/bio", label: "내 페이지" },
] as const;
type Mode = (typeof MODES)[number]["key"];

/** 주소 → 갈래. 마이페이지·로그인 같은 공통 화면은 어느 갈래도 아님 */
function modeOf(path: string): Mode | null {
  if (path.startsWith("/video")) return "video";
  if (path.startsWith("/autodm")) return "autodm";
  if (path === "/bio" || path.startsWith("/bio/")) return "bio";
  if (path === "/" || path.startsWith("/hot") || path.startsWith("/templates")) return "photo";
  return null;
}
// 숏폼 영상 탭은 메뉴에서 숨김 (관리자 포함 누구에게도 안 보임) — /shortform 주소는 그대로 남아 있음

/** 화면이 이 값을 켜 두면(만들던 콘텐츠가 있을 때) 다른 탭으로 갈 때 한 번 묻는다 */
export const DIRTY_ATTR = "data-unsaved";

/**
 * 맨 위 탭 3개 — 머리줄(로고)과 함께 화면 위에 붙어서 스크롤해도 늘 보인다.
 * 머리줄 높이를 --header-h 로 알려 줘서, 아래쪽에서 위에 붙는 것들(미리보기 등)이 그 밑에 붙게 한다.
 */
export default function SiteNav() {
  const path = usePathname();
  const en = useLang() === "en";
  const L = (s: string) => (en ? EN[s] ?? s : s);
  const [showAutodm, setShowAutodm] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/autodm/visible")
      .then((r) => (r.ok ? r.json() : { show: false }))
      .then((d: { show?: boolean }) => alive && setShowAutodm(!!d.show))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    const set = () => document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

  // 폰에서는 메뉴가 한 줄로 옆으로 밀린다 → 지금 화면의 메뉴가 보이게 당겨 둔다
  useEffect(() => {
    const on = document.querySelector<HTMLElement>(".site-tabs .tab.on");
    const bar = on?.parentElement;
    if (on && bar) bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
  }, [path]);

  const guard = (e: MouseEvent, href: string) => {
    if (href === path && !document.body.hasAttribute(DIRTY_ATTR)) return;
    if (document.body.hasAttribute(DIRTY_ATTR) && !window.confirm("다른 탭으로 가면 지금 만들던 콘텐츠가 사라져요. 이동할까요?")) {
      e.preventDefault();
      return;
    }
    // 같은 탭(만들기)을 다시 누르면 처음 화면으로
    if (href === path) {
      e.preventDefault();
      window.location.href = href;
    }
  };

  const mode = modeOf(path);
  const tabs = mode === "video" ? VIDEO_TABS : mode === "autodm" ? AUTODM_TABS : mode === "photo" ? TABS : [];
  const modes = MODES.filter((m) => m.key !== "autodm" || showAutodm || mode === "autodm");

  return (
    <div className="site-nav">
    <nav className="mode-switch" aria-label="만들 것 고르기">
      {modes.map((m) => (
        <Link
          key={m.key}
          href={m.href}
          className={`mode-btn${mode === m.key ? " on" : ""}`}
          aria-current={mode === m.key ? "page" : undefined}
          onClick={(e) => guard(e, m.href)}
        >
          {L(m.label)}
        </Link>
      ))}
    </nav>
    {tabs.length > 0 && (
    <nav className="tabs site-tabs" aria-label="메뉴">
      {tabs.map((t) => {
        const on = t.href === "/" || t.href === "/video" || t.href === "/autodm" ? path === t.href : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            className={`tab${on ? " on" : ""}`}
            href={t.href}
            aria-current={on ? "page" : undefined}
            onClick={(e) => guard(e, t.href)}
          >
            {L(t.label)}
          </Link>
        );
      })}
    </nav>
    )}
    </div>
  );
}
