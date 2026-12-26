import { z } from "zod";

/**
 * '내 페이지' (인포크링크 같은 링크 모음 페이지) — 화면·서버가 같이 쓰는 모양과 기본값.
 * 페이지 내용은 통째로 하나의 JSON(content)으로 저장한다.
 */

export const HANDLE_RE = /^[a-z0-9_][a-z0-9._]{1,28}[a-z0-9_]$/;
/** 다른 화면 주소와 헷갈리거나 사칭에 쓰일 수 있는 아이디 */
const RESERVED = new Set([
  "admin", "api", "app", "auth", "login", "logout", "mypage", "bio", "p", "video", "hot", "templates", "autodm",
  "connect", "privacy", "terms", "thanks", "shortform", "settings", "help", "support", "official", "donjakga",
  "studio", "coupang", "naver", "toss", "instagram", "kakao", "root", "www", "null", "undefined",
]);

/** 아이디 검사 — 문제가 있으면 한국어 안내, 괜찮으면 null */
export function handleProblem(h: string): string | null {
  if (!h) return "주소 아이디를 적어 주세요.";
  if (h.length < 3) return "아이디는 3글자 이상이어야 해요.";
  if (h.length > 30) return "아이디는 30글자까지 돼요.";
  if (/[A-Z]/.test(h)) return "영어는 소문자만 쓸 수 있어요.";
  if (!/^[a-z0-9._]+$/.test(h)) return "영어 소문자, 숫자, 점(.), 밑줄(_)만 쓸 수 있어요.";
  if (h.startsWith(".") || h.endsWith(".")) return "점(.)으로 시작하거나 끝날 수 없어요.";
  if (h.includes("..")) return "점(.)을 두 번 연달아 쓸 수 없어요.";
  if (!HANDLE_RE.test(h)) return "쓸 수 없는 아이디예요.";
  if (RESERVED.has(h)) return "이 아이디는 쓸 수 없어요. 다른 아이디를 골라 주세요.";
  return null;
}

export const PLATFORMS = [
  { id: "coupang", label: "쿠팡", color: "#e52528" },
  { id: "naver", label: "네이버", color: "#03c75a" },
  { id: "toss", label: "토스", color: "#3182f6" },
  { id: "etc", label: "기타", color: "#6b7280" },
] as const;
export type Platform = (typeof PLATFORMS)[number]["id"];

/** 광고 표시 문구 (공정위 추천·보증 심사지침: 경제적 이해관계를 잘 보이게 알려야 함) */
export const DISCLOSURES = [
  { id: "coupang", label: "쿠팡 파트너스", text: "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다." },
  { id: "naver", label: "네이버", text: "이 페이지는 네이버 쇼핑 커넥트 활동의 일환으로, 판매 시 일정액의 수수료를 제공받습니다." },
  { id: "toss", label: "토스", text: "이 페이지는 토스쇼핑 쉐어링크 활동의 일환으로, 구매 시 일정액의 수수료를 제공받습니다." },
  { id: "multi", label: "여러 곳", text: "이 페이지의 상품 링크는 쿠팡 파트너스 등 제휴 마케팅 링크로, 구매 시 일정액의 수수료를 제공받습니다." },
  { id: "custom", label: "직접 쓰기", text: "" },
] as const;
export type DisclosureId = (typeof DISCLOSURES)[number]["id"];

export const FONTS = [
  { id: "pretendard", label: "깔끔한 고딕", family: "Pretendard", url: "" },
  { id: "jua", label: "동글동글 굵게", family: "BioJua", url: "" },
  { id: "dovemayo", label: "부드러운 고딕", family: "Dovemayo Gothic", url: "https://cdn.jsdelivr.net/gh/fonts-archive/DovemayoGothic/Dovemayo-Gothic.woff2" },
  { id: "maruburi", label: "단정한 명조", family: "Maru Buri", url: "https://cdn.jsdelivr.net/gh/fonts-archive/MaruBuri/MaruBuri-Bold.woff2" },
] as const;
export type FontId = (typeof FONTS)[number]["id"];

const url = z.string().trim().max(2000);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const id = z.string().regex(/^[a-zA-Z0-9_-]{4,40}$/);

const LinkBlock = z.object({ id, type: z.literal("link"), hidden: z.boolean().default(false), title: z.string().max(80), url, thumb: url.default("") });
const ProductBlock = z.object({
  id,
  type: z.literal("product"),
  hidden: z.boolean().default(false),
  name: z.string().max(100),
  image: url.default(""),
  price: z.string().max(30).default(""),
  url,
  platform: z.enum(["coupang", "naver", "toss", "etc"]).default("etc"),
  desc: z.string().max(80).default(""),
});
const TextBlock = z.object({ id, type: z.literal("text"), hidden: z.boolean().default(false), text: z.string().max(500), align: z.enum(["left", "center"]).default("center") });
const DividerBlock = z.object({ id, type: z.literal("divider"), hidden: z.boolean().default(false), style: z.enum(["line", "dots", "space"]).default("line") });
const HeaderBlock = z.object({ id, type: z.literal("header"), hidden: z.boolean().default(false), text: z.string().max(60) });

export const BlockSchema = z.discriminatedUnion("type", [LinkBlock, ProductBlock, TextBlock, DividerBlock, HeaderBlock]);
export type Block = z.infer<typeof BlockSchema>;
export type LinkItem = z.infer<typeof LinkBlock>;
export type ProductItem = z.infer<typeof ProductBlock>;

export const ThemeSchema = z.object({
  preset: z.string().max(30).default("clean"),
  bgType: z.enum(["solid", "gradient", "image"]).default("solid"),
  bg: color.default("#ffffff"),
  bg2: color.default("#eef3ff"),
  bgAngle: z.number().int().min(0).max(360).default(160),
  bgImage: url.default(""),
  /** 배경 사진 위를 어둡게 (0~70%) — 글씨가 잘 보이게 */
  bgDim: z.number().int().min(0).max(70).default(30),
  text: color.default("#11161f"),
  btnShape: z.enum(["square", "rounded", "pill"]).default("rounded"),
  btnStyle: z.enum(["fill", "outline", "soft", "shadow"]).default("fill"),
  btnColor: color.default("#2b6fff"),
  btnText: color.default("#ffffff"),
  font: z.enum(["pretendard", "jua", "dovemayo", "maruburi"]).default("pretendard"),
  profileLayout: z.enum(["center", "left", "cover"]).default("center"),
  productLayout: z.enum(["grid", "list"]).default("grid"),
});
export type Theme = z.infer<typeof ThemeSchema>;

export const ContentSchema = z.object({
  profile: z.object({ name: z.string().max(40).default(""), bio: z.string().max(160).default(""), avatar: url.default("") }).default({ name: "", bio: "", avatar: "" }),
  disclosure: z.object({ on: z.boolean().default(true), kind: z.enum(["coupang", "naver", "toss", "multi", "custom"]).default("coupang"), text: z.string().max(200).default("") }).default({ on: true, kind: "coupang", text: "" }),
  theme: ThemeSchema.default(ThemeSchema.parse({})),
  blocks: z.array(BlockSchema).max(200).default([]),
});
export type Content = z.infer<typeof ContentSchema>;

export type BioPage = { id: string; handle: string; content: Content; published: boolean; updatedAt: string; viewCount: number };

/** 테마 묶음 — 누르면 색·버튼·글꼴이 한 번에 바뀐다 */
export const PRESETS: { id: string; label: string; theme: Partial<Theme> }[] = [
  { id: "clean", label: "깔끔 화이트", theme: { bgType: "solid", bg: "#ffffff", text: "#11161f", btnShape: "rounded", btnStyle: "fill", btnColor: "#2b6fff", btnText: "#ffffff", font: "pretendard" } },
  { id: "cream", label: "따뜻한 크림", theme: { bgType: "solid", bg: "#fbf6ee", text: "#3b2f26", btnShape: "pill", btnStyle: "outline", btnColor: "#8a5a3b", btnText: "#8a5a3b", font: "maruburi" } },
  { id: "peach", label: "복숭아 그라데이션", theme: { bgType: "gradient", bg: "#ffd6c9", bg2: "#ffeef7", bgAngle: 160, text: "#4a2330", btnShape: "pill", btnStyle: "fill", btnColor: "#ffffff", btnText: "#d2456b", font: "jua" } },
  { id: "mint", label: "상쾌한 민트", theme: { bgType: "gradient", bg: "#d9f7ec", bg2: "#e8f4ff", bgAngle: 180, text: "#12392f", btnShape: "rounded", btnStyle: "soft", btnColor: "#10a37f", btnText: "#0b5c48", font: "dovemayo" } },
  { id: "night", label: "밤하늘 다크", theme: { bgType: "gradient", bg: "#0f1226", bg2: "#2a1f4d", bgAngle: 170, text: "#f3f1ff", btnShape: "rounded", btnStyle: "outline", btnColor: "#c9b8ff", btnText: "#ffffff", font: "pretendard" } },
  { id: "coupang", label: "쇼핑 레드", theme: { bgType: "solid", bg: "#fff5f5", text: "#2b0f10", btnShape: "rounded", btnStyle: "fill", btnColor: "#e52528", btnText: "#ffffff", font: "pretendard" } },
  { id: "forest", label: "숲속 그린", theme: { bgType: "solid", bg: "#1f3a2c", text: "#f2f7ef", btnShape: "square", btnStyle: "fill", btnColor: "#f2f7ef", btnText: "#1f3a2c", font: "maruburi" } },
  { id: "lemon", label: "레몬 팝", theme: { bgType: "solid", bg: "#fff7c2", text: "#1d1a05", btnShape: "pill", btnStyle: "shadow", btnColor: "#ffffff", btnText: "#1d1a05", font: "jua" } },
];

export function emptyContent(): Content {
  return ContentSchema.parse({});
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function disclosureText(c: Content): string {
  if (!c.disclosure.on) return "";
  if (c.disclosure.kind === "custom") return c.disclosure.text.trim();
  return DISCLOSURES.find((d) => d.id === c.disclosure.kind)?.text ?? "";
}

/** 링크 주소 다듬기 — http(s)만, 'www.'로 시작하면 https 붙임. 이상하면 "" */
export function cleanUrl(raw: string): string {
  let s = (raw ?? "").trim();
  if (!s) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s.replace(/^\/+/, "");
  try {
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    if (!u.hostname.includes(".")) return "";
    return u.toString();
  } catch {
    return "";
  }
}

/** 사진 주소 — http(s) 또는 우리 저장소 경로(/api/bio/file/...)만 */
export function cleanImage(raw: string): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  if (s.startsWith("/api/bio/file/")) return s;
  const u = cleanUrl(s);
  return u.startsWith("https://") || u.startsWith("http://") ? u : "";
}

/** 링크 주소로 플랫폼 짐작 */
export function guessPlatform(link: string): Platform {
  let host = "";
  try {
    host = new URL(link).hostname.toLowerCase();
  } catch {
    return "etc";
  }
  if (/(^|\.)coupang\.com$|(^|\.)coupa\.ng$/.test(host)) return "coupang";
  if (/(^|\.)naver\.(com|me)$|(^|\.)naver\.net$/.test(host)) return "naver";
  if (/(^|\.)toss\.(im|me)$|(^|\.)tossshopping\.com$|(^|\.)toss\.page$/.test(host)) return "toss";
  return "etc";
}

/** 저장 전에 서버·화면 모두 같은 규칙으로 정리 (주소·사진은 안전한 것만) */
export function sanitizeContent(input: unknown): Content {
  const c = ContentSchema.parse(input);
  c.profile.avatar = cleanImage(c.profile.avatar);
  c.theme.bgImage = cleanImage(c.theme.bgImage);
  c.blocks = c.blocks.map((b) => {
    if (b.type === "link") return { ...b, url: cleanUrl(b.url), thumb: cleanImage(b.thumb) };
    if (b.type === "product") return { ...b, url: cleanUrl(b.url), image: cleanImage(b.image) };
    return b;
  });
  return c;
}

/** 공유 카드(카카오톡·인스타 DM 미리보기)에 들어갈 제목·설명 */
export function shareMeta(c: Content, handle: string) {
  const name = c.profile.name.trim() || `@${handle}`;
  const visible = c.blocks.filter((b) => !b.hidden);
  const products = visible.filter((b) => b.type === "product").length;
  const links = visible.filter((b) => b.type === "link").length;
  const fallback = products ? `추천 상품 ${products}개${links ? ` · 링크 ${links}개` : ""}를 모아 뒀어요` : links ? `링크 ${links}개를 모아 뒀어요` : "제 페이지에 놀러 오세요";
  return { title: name, description: c.profile.bio.trim() || fallback };
}
