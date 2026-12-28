import { NextResponse } from "next/server";
import { readTicket } from "@/lib/voice-ticket";

export const runtime = "nodejs";

/** 목소리 서버(맥)가 이용권이 진짜인지 묻는 곳 */
export async function POST(req: Request) {
  const b = ((await req.json().catch(() => null)) ?? {}) as { ticket?: unknown };
  const user = typeof b.ticket === "string" && b.ticket.length <= 400 ? readTicket(b.ticket) : null;
  return user ? NextResponse.json({ user }) : NextResponse.json({ error: "이용권이 맞지 않아요." }, { status: 401 });
}
