import { externalBrowserUrl } from "@/lib/in-app";
import { inviteCode } from "@/lib/members";
import { thanksHtml } from "./template";

// 사람이 한꺼번에 몰려도 서버마다 5분에 한 번만 DB를 읽는다
let cached: { code: string; at: number } | null = null;

async function currentCode(): Promise<string> {
  if (cached && Date.now() - cached.at < 5 * 60_000) return cached.code;
  try {
    const code = await inviteCode();
    if (code) cached = { code, at: Date.now() };
  } catch (e) {
    console.error("[thanks] 이용 코드를 못 읽음", e);
  }
  return cached?.code ?? "";
}

/** 후기 참여 선물 안내 — 사진 생성기 이용 코드 + 전자책 쿠폰(THANKS_COUPON) */
export async function GET(req: Request) {
  const code = await currentCode();
  const coupon = process.env.THANKS_COUPON ?? "";
  if (!code || !coupon) {
    console.error("[thanks] 값 없음", { code: !!code, coupon: !!coupon });
    return new Response("잠시 문제가 생겼어요. 조금 뒤 다시 열어 주세요.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  // 코드를 주소에 실어 보내 로그인만 하면 자동 등록되게 한다 (이름이 code 면 proxy.ts 가 로그인 코드로 오해함)
  const appUrl = `${new URL(req.url).origin}/mypage?invite=${encodeURIComponent(code)}`;
  const externalUrl = externalBrowserUrl(req.headers.get("user-agent") ?? "", appUrl);
  return new Response(thanksHtml({ code, coupon, appUrl, externalUrl }), {
    // 카카오톡이면 버튼 주소가 달라지므로 공용 캐시에는 두지 않는다
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-cache", "x-robots-tag": "noindex, nofollow" },
  });
}
