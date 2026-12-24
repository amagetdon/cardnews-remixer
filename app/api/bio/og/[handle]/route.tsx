/* eslint-disable @next/next/no-img-element */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { devFile, pageByHandle } from "@/lib/bio/store";
import { HANDLE_RE, shareMeta } from "@/lib/bio/types";

export const runtime = "nodejs";

/**
 * 공유 카드 그림 (카카오톡·인스타 DM·문자에 주소를 붙이면 뜨는 1200×630 사진).
 * 페이지 색·프로필 사진·상품 사진으로 그때그때 그린다.
 */

let fontCache: Buffer | null = null;
async function font() {
  fontCache ??= await readFile(join(process.cwd(), "node_modules/pretendard/dist/public/static/Pretendard-Bold.otf"));
  return fontCache;
}

/** 바깥 사진을 받아 작은 PNG 로 (못 받으면 null — 카드 전체가 깨지지 않게) */
async function imageData(src: string, size: number, req: Request): Promise<string | null> {
  if (!src) return null;
  try {
    let buf: Buffer | null;
    if (src.startsWith("/api/bio/file/")) buf = await devFile(src.split("/").pop() ?? "");
    else {
      const u = new URL(src, req.url);
      if (u.protocol !== "https:" && u.protocol !== "http:") return null;
      const res = await fetch(u, { signal: AbortSignal.timeout(4000), headers: { "user-agent": "Mozilla/5.0 (compatible; DonjakgaOG/1.0)" } });
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      if (ab.byteLength > 8 * 1024 * 1024) return null;
      buf = Buffer.from(ab);
    }
    if (!buf) return null;
    const png = await sharp(buf).resize(size, size, { fit: "cover" }).png().toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function GET(req: Request, ctx: { params: Promise<{ handle: string }> }) {
  const handle = (await ctx.params).handle.toLowerCase();
  const page = HANDLE_RE.test(handle) ? await pageByHandle(handle) : null;
  const c = page?.published ? page.content : null;
  const t = c?.theme;
  const { title, description } = c ? shareMeta(c, handle) : { title: "돈작가 스튜디오", description: "링크와 추천 상품을 한 곳에" };
  const products = (c?.blocks ?? []).filter((b) => b.type === "product" && !b.hidden && b.image).slice(0, 3) as { image: string }[];
  const [avatar, ...thumbs] = await Promise.all([imageData(c?.profile.avatar ?? "", 280, req), ...products.map((p) => imageData(p.image, 220, req))]);

  const bg = !t ? "#2b6fff" : t.bgType === "gradient" ? `linear-gradient(${t.bgAngle}deg, ${t.bg}, ${t.bg2})` : t.bg;
  const text = t?.text ?? "#ffffff";
  const host = new URL(req.url).host;
  const initial = title.replace(/^@/, "").slice(0, 1).toUpperCase();

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: bg, color: text, fontFamily: "Pretendard", padding: 64, alignItems: "center", gap: 56 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 22, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            {avatar ? (
              <img src={avatar} width={150} height={150} style={{ borderRadius: 999, border: `6px solid ${text}22` }} alt="" />
            ) : (
              <div style={{ width: 150, height: 150, borderRadius: 999, background: `${text}1f`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 72 }}>{initial}</div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
              <div style={{ fontSize: 62, lineHeight: 1.15, letterSpacing: -2, display: "flex" }}>{title.slice(0, 18)}</div>
              <div style={{ fontSize: 30, opacity: 0.6, display: "flex" }}>@{handle}</div>
            </div>
          </div>
          <div style={{ fontSize: 34, lineHeight: 1.45, opacity: 0.82, display: "flex", maxHeight: 150, overflow: "hidden" }}>{description.slice(0, 70)}</div>
          <div style={{ display: "flex", fontSize: 26, opacity: 0.5, marginTop: 8 }}>{host}/@{handle}</div>
        </div>
        {thumbs.filter(Boolean).length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {thumbs.filter(Boolean).slice(0, 2).map((src, i) => (
              <img key={i} src={src!} width={220} height={220} style={{ borderRadius: 28, boxShadow: "0 8px 30px rgba(0,0,0,.18)" }} alt="" />
            ))}
          </div>
        )}
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Pretendard", data: await font(), weight: 700, style: "normal" }],
      headers: { "cache-control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" },
    },
  );
}
