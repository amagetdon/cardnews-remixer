import { NextResponse } from "next/server";
import { bioUser, fail } from "@/lib/bio/guard";
import { handleTaken, pageOfUser, savePage } from "@/lib/bio/store";
import { handleProblem, sanitizeContent } from "@/lib/bio/types";

export const runtime = "nodejs";

/** 내 페이지 불러오기 (아직 없으면 page: null) */
export async function GET() {
  const user = await bioUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json({ page: await pageOfUser(user.id) });
  } catch (e) {
    return fail(e, "get");
  }
}

/** 내 페이지 저장 — 본인 페이지만 (user_id 로 찾아서 덮어쓴다) */
export async function PUT(req: Request) {
  const user = await bioUser();
  if (user instanceof NextResponse) return user;
  const body = (await req.json().catch(() => null)) as { handle?: unknown; content?: unknown; published?: unknown } | null;
  if (!body || typeof body.handle !== "string") return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
  if (JSON.stringify(body).length > 400_000) return NextResponse.json({ error: "페이지 내용이 너무 많아요." }, { status: 413 });
  const handle = body.handle.trim();
  const problem = handleProblem(handle);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  let content;
  try {
    content = sanitizeContent(body.content);
  } catch {
    return NextResponse.json({ error: "저장할 내용에 이상한 값이 있어요. 새로고침 후 다시 해 주세요." }, { status: 400 });
  }
  try {
    if (await handleTaken(handle, user.id)) return NextResponse.json({ error: "이미 다른 분이 쓰고 있는 아이디예요." }, { status: 409 });
    const page = await savePage(user.id, handle, content, body.published !== false);
    return NextResponse.json({ page });
  } catch (e) {
    return fail(e, "save");
  }
}
