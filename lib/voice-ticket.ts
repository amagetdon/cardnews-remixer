import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * 목소리 서버(돈작가 맥) 이용권 — 로그인 + 이용 코드를 확인한 회원에게만 10분짜리로 준다.
 * 맥은 이 표를 /api/voice/verify 에 되물어 확인하므로 맥에는 비밀값이 없다.
 * 회원 번호는 그대로 넣지 않고 되돌릴 수 없는 짧은 값으로 바꿔 넣는다 (한 사람당 대기 1개를 세는 데만 쓴다).
 */
const LIFE = 10 * 60_000;

function secret(): string {
  const s = process.env.KEY_ENCRYPTION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("KEY_ENCRYPTION_SECRET 이 없어요.");
  return "dev-only-secret";
}
const sign = (body: string) => createHmac("sha256", secret()).update(`voice-ticket:${body}`).digest("base64url");

export function makeTicket(userId: string, now = Date.now()): string {
  const u = createHash("sha256").update(`voice:${userId}`).digest("hex").slice(0, 16);
  const body = `${u}.${now + LIFE}`;
  return `${body}.${sign(body)}`;
}

/** 맞는 이용권이면 사람 구분값, 아니면 null */
export function readTicket(ticket: string, now = Date.now()): string | null {
  const [u, exp, sig, more] = ticket.split(".");
  if (!u || !exp || !sig || more !== undefined) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(`${u}.${exp}`));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return Number(exp) > now ? u : null;
}
