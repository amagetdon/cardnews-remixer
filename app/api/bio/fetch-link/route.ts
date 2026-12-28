import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { bioUser } from "@/lib/bio/guard";
import { cleanUrl, guessPlatform } from "@/lib/bio/types";

export const runtime = "nodejs";

/**
 * 링크 주소만 넣으면 상품 이름·사진·가격을 자동으로 채운다 — 그 페이지의 og 태그(공유 미리보기 정보)를 읽을 뿐, AI·API 키 안 씀.
 * 쇼핑몰이 막으면(자주 그렇다) 비워서 돌려주고, 화면은 '직접 적어 주세요'로 안내한다.
 */

function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const s = ip.toLowerCase();
    if (s === "::1" || s === "::" || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe80")) return true;
    const m = s.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? privateIp(m[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function safeHost(u: URL): Promise<boolean> {
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (u.port && u.port !== "80" && u.port !== "443") return false;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
  try {
    const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    return addrs.length > 0 && addrs.every((a) => !privateIp(a.address));
  } catch {
    return false;
  }
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();

function meta(html: string, keys: string[]): string {
  for (const k of keys) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${k}["'][^>]*content=["']([^"']*)["']`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${k}["']`, "i");
    const m = html.match(re1) ?? html.match(re2);
    if (m?.[1]) return decode(m[1]);
  }
  return "";
}

function priceText(raw: string): string {
  const n = Number(raw.replace(/[^\d.]/g, ""));
  return n > 0 ? `${Math.round(n).toLocaleString("ko-KR")}원` : "";
}

export async function POST(req: Request) {
  const user = await bioUser();
  if (user instanceof NextResponse) return user;
  const { url: raw } = ((await req.json().catch(() => ({}))) ?? {}) as { url?: string };
  const start = cleanUrl(String(raw ?? ""));
  if (!start) return NextResponse.json({ error: "링크 주소를 확인해 주세요." }, { status: 400 });

  let url = new URL(start);
  let html = "";
  try {
    for (let hop = 0; hop < 6; hop++) {
      if (!(await safeHost(url))) return NextResponse.json({ error: "이 주소는 읽을 수 없어요." }, { status: 400 });
      const res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(7000),
        headers: {
          "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
          accept: "text/html,application/xhtml+xml",
          "accept-language": "ko-KR,ko;q=0.9",
        },
      });
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) {
        url = new URL(loc, url);
        continue;
      }
      if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) break;
      // 앞부분(머리말)만 읽는다
      const reader = res.body?.getReader();
      const dec = new TextDecoder();
      while (reader && html.length < 600_000) {
        const { done, value } = await reader.read();
        if (done) break;
        html += dec.decode(value, { stream: true });
        if (/<\/head>/i.test(html)) break;
      }
      await reader?.cancel().catch(() => {});
      break;
    }
  } catch {
    html = "";
  }

  let title = meta(html, ["og:title", "twitter:title"]) || decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "");
  // 이동 안내·차단 화면의 제목이 상품 이름으로 들어가지 않게
  if (/^(deeplink redirect|access denied|just a moment|attention required)/i.test(title)) title = "";
  let image = meta(html, ["og:image", "og:image:url", "twitter:image"]);
  if (image) {
    try {
      image = new URL(image, url).toString();
      if (!image.startsWith("http")) image = "";
    } catch {
      image = "";
    }
  }
  const price = priceText(meta(html, ["product:price:amount", "og:price:amount", "price"]));
  const desc = meta(html, ["og:description", "description"]).slice(0, 80);
  const platform = guessPlatform(url.toString()) !== "etc" ? guessPlatform(url.toString()) : guessPlatform(start);
  return NextResponse.json({ found: !!(title || image), title: title.slice(0, 100), image, price, desc, platform });
}
