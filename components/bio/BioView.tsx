/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from "react";
import { FONTS, PLATFORMS, disclosureText, type Block, type Content, type ProductItem } from "@/lib/bio/types";

/**
 * '내 페이지' 그리기 — 공개 페이지(/@아이디)와 편집 화면 미리보기가 똑같은 이 컴포넌트를 쓴다.
 * 훅을 안 써서 서버·브라우저 어디서든 그릴 수 있다. 클릭 수 세기는 BioTracker가 data-bio-i 로 한다.
 */

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function lum(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}

export function themeStyle(c: Content): CSSProperties {
  const t = c.theme;
  const bg =
    t.bgType === "gradient"
      ? `linear-gradient(${t.bgAngle}deg, ${t.bg}, ${t.bg2})`
      : t.bgType === "image" && t.bgImage
        ? `linear-gradient(${hexA("#000000", t.bgDim / 100)}, ${hexA("#000000", t.bgDim / 100)}), url("${t.bgImage.replace(/"/g, "%22")}") center / cover no-repeat, ${t.bg}`
        : t.bg;
  const font = FONTS.find((f) => f.id === t.font) ?? FONTS[0];
  const family =
    font.id === "pretendard"
      ? `var(--font-pretendard), Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif`
      : font.id === "jua"
        ? `var(--font-jua), "Apple SD Gothic Neo", sans-serif`
        : `"${font.family}", var(--font-pretendard), -apple-system, sans-serif`;
  const radius = t.btnShape === "pill" ? "999px" : t.btnShape === "square" ? "4px" : "14px";
  let btnBg = t.btnColor, btnBorder = "transparent", btnShadow = "0 1px 2px rgba(0,0,0,.06)";
  if (t.btnStyle === "outline") (btnBg = "transparent"), (btnBorder = t.btnColor), (btnShadow = "none");
  if (t.btnStyle === "soft") (btnBg = hexA(t.btnColor, 0.16)), (btnShadow = "none");
  if (t.btnStyle === "shadow") (btnBorder = t.text), (btnShadow = `4px 4px 0 ${t.text}`);
  const goBg = lum(t.btnColor) > 0.8 ? (lum(t.btnText) > 0.8 ? t.text : t.btnText) : t.btnColor;
  return {
    "--b-bg": bg,
    "--b-text": t.text,
    "--b-sub": hexA(t.text, 0.66),
    "--b-faint": hexA(t.text, 0.12),
    "--b-btn": btnBg,
    "--b-btn-border": btnBorder,
    "--b-btn-shadow": btnShadow,
    "--b-btn-text": t.btnText,
    // 상품 카드는 늘 흰 바탕 → '보러 가기' 버튼은 흰 카드 위에서 보이는 색으로
    "--b-accent": goBg,
    "--b-accent-text": lum(goBg) > 0.45 ? "#11161f" : "#ffffff",
    "--b-radius": radius,
    "--b-font": family,
  } as CSSProperties;
}

/** CDN 글꼴은 쓸 때만 불러온다 */
export function fontFaceCss(c: Content): string {
  const f = FONTS.find((x) => x.id === c.theme.font);
  if (!f?.url) return "";
  return `@font-face{font-family:"${f.family}";src:url("${f.url}") format("woff2");font-display:swap;}`;
}

type Props = {
  content: Content;
  handle: string;
  /** 편집 화면 미리보기 — 링크는 새 창으로, 숨긴 항목도 흐리게 보여 줌 */
  preview?: boolean;
};

export default function BioView({ content: c, handle, preview }: Props) {
  const p = c.profile;
  const disc = disclosureText(c);
  const blocks = c.blocks.filter((b) => !b.hidden && valid(b));
  const name = p.name.trim() || `@${handle}`;
  const linkProps = (b: Block) => ({
    href: "url" in b ? b.url : undefined,
    "data-bio-i": b.id,
    ...(preview ? { target: "_blank", rel: "noopener noreferrer" } : { rel: "noopener" }),
  });

  // 붙어 있는 상품들은 한 묶음(격자/목록)으로
  const groups: (Block | ProductItem[])[] = [];
  for (const b of blocks) {
    const last = groups[groups.length - 1];
    if (b.type === "product" && Array.isArray(last)) last.push(b);
    else groups.push(b.type === "product" ? [b] : b);
  }

  const avatar = p.avatar ? (
    <img className="bio-avatar" src={p.avatar} alt="" referrerPolicy="no-referrer" />
  ) : (
    <div className="bio-avatar bio-avatar-empty" aria-hidden>
      {name.replace(/^@/, "").slice(0, 1).toUpperCase()}
    </div>
  );

  return (
    <div className={`bio-root layout-${c.theme.profileLayout}`} style={themeStyle(c)}>
      {fontFaceCss(c) && <style dangerouslySetInnerHTML={{ __html: fontFaceCss(c) }} />}
      <div className="bio-inner">
        {disc && <p className="bio-disclosure">{disc}</p>}
        <header className="bio-profile">
          {avatar}
          <div className="bio-profile-text">
            <h1 className="bio-name">{name}</h1>
            {p.bio && <p className="bio-bio">{p.bio}</p>}
          </div>
        </header>

        <div className="bio-blocks">
          {groups.map((g, gi) => {
            if (Array.isArray(g)) {
              return (
                <div key={g[0].id + gi} className={`bio-products ${c.theme.productLayout}`}>
                  {g.map((b) => (
                    <a key={b.id} className="bio-product" {...linkProps(b)}>
                      <div className="bio-product-img">
                        {b.image ? <img src={b.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span aria-hidden>🛍️</span>}
                        <Badge platform={b.platform} />
                      </div>
                      <div className="bio-product-body">
                        <div className="bio-product-name">{b.name || "상품"}</div>
                        {b.desc && <div className="bio-product-desc">{b.desc}</div>}
                        {b.price && <div className="bio-product-price">{b.price}</div>}
                        <span className="bio-product-go">보러 가기</span>
                      </div>
                    </a>
                  ))}
                </div>
              );
            }
            const b = g;
            if (b.type === "link")
              return (
                <a key={b.id} className={`bio-link${b.thumb ? " has-thumb" : ""}`} {...linkProps(b)}>
                  {b.thumb && <img className="bio-link-thumb" src={b.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                  <span className="bio-link-title">{b.title || b.url}</span>
                </a>
              );
            if (b.type === "header") return <h2 key={b.id} className="bio-header">{b.text}</h2>;
            if (b.type === "text") return <p key={b.id} className={`bio-text align-${b.align}`}>{b.text}</p>;
            if (b.type === "divider") return <hr key={b.id} className={`bio-divider ${b.style}`} />;
            return null;
          })}
          {blocks.length === 0 && <p className="bio-empty">{preview ? "왼쪽(또는 편집 탭)에서 링크나 상품을 넣으면 여기에 보여요." : "아직 준비 중이에요."}</p>}
        </div>

        <footer className="bio-footer">
          <a href="/" target={preview ? "_blank" : undefined}>돈작가 스튜디오로 만들었어요</a>
        </footer>
      </div>
    </div>
  );
}

function valid(b: Block): boolean {
  if (b.type === "link") return !!b.url;
  if (b.type === "product") return !!b.url;
  if (b.type === "text" || b.type === "header") return !!b.text.trim();
  return true;
}

function Badge({ platform }: { platform: string }): ReactNode {
  const p = PLATFORMS.find((x) => x.id === platform);
  if (!p || p.id === "etc") return null;
  return (
    <span className="bio-badge" style={{ background: p.color }}>
      {p.label}
    </span>
  );
}
