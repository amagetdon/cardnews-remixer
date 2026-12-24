import { NextResponse } from "next/server";
import { bioUser, fail } from "@/lib/bio/guard";
import { handleTaken } from "@/lib/bio/store";
import { handleProblem } from "@/lib/bio/types";

export const runtime = "nodejs";

/** 아이디 쓸 수 있는지 미리 확인 */
export async function GET(req: Request) {
  const user = await bioUser();
  if (user instanceof NextResponse) return user;
  const h = (new URL(req.url).searchParams.get("h") ?? "").trim();
  const problem = handleProblem(h);
  if (problem) return NextResponse.json({ ok: false, message: problem });
  try {
    if (await handleTaken(h, user.id)) return NextResponse.json({ ok: false, message: "이미 다른 분이 쓰고 있는 아이디예요." });
    return NextResponse.json({ ok: true, message: "쓸 수 있는 아이디예요!" });
  } catch (e) {
    return fail(e, "handle");
  }
}
