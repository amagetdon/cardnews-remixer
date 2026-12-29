import type { ReactNode } from "react";
import { DESIGN } from "@/lib/design";
import HotStrip from "@/components/studio/HotStrip";

const COPY = {
  photo: { title: ["링크 하나로", "새 사진 완성"], lead: ["인기 게시물 주소만 넣으면", "새 사진과 새 글로 다시 만들어 드려요."], short: null },
  video: { title: ["링크 하나로", "새 영상 완성"], lead: ["영상 주소만 넣으면 같은 제품 영상을 찾아서", "대본, 자막, AI 목소리까지 한 번에 넣어 드려요."], short: ["영상 주소만 넣으면", "대본부터 목소리까지 완성!"] },
} as const;

/** 만들기 첫 화면. 예전 디자인(v1)이면 제목·설명·입력칸을 그대로 보여 준다 */
export default function StudioHero({ kind, title, lead, notice, children }: { kind: "photo" | "video"; title: string; lead: string; notice?: ReactNode; children: ReactNode }) {
  if (DESIGN === "v1") {
    return (
      <>
        <h1>{title}</h1>
        {notice}
        <p className="lead">{lead}</p>
        {children}
      </>
    );
  }
  const c = COPY[kind];
  return (
    <>
      <section className={`hero hero-${kind}`}>
        <div className="hero-in">
          <div className="hero-copy">
            <h1>
              {c.title[0]}
              <br />
              {c.title[1]}
            </h1>
            <p className={`hero-lead${c.short ? " hero-long" : ""}`}>{c.lead[0]} <br className="hero-br" />{c.lead[1]}</p>
            {/* 폰은 칸이 좁아 짧은 설명으로 — 사진 쪽과 같은 두 줄이어야 캐릭터 자리도 같다 */}
            {c.short && <p className="hero-lead hero-short">{c.short[0]}<br />{c.short[1]}</p>}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="hero-art" src={`/studio/${kind}.webp`} alt="" width={1000} height={970} />
          <div className="hero-form">
            {notice}
            {children}
          </div>
        </div>
      </section>
      <HotStrip kind={kind} />
    </>
  );
}
