import { NextResponse } from "next/server";
import { bioUser, fail } from "@/lib/bio/guard";
import { pageOfUser, statsOf } from "@/lib/bio/store";

export const runtime = "nodejs";

/** 내 페이지 방문·클릭 수 (본인만) */
export async function GET() {
  const user = await bioUser();
  if (user instanceof NextResponse) return user;
  try {
    const page = await pageOfUser(user.id);
    if (!page) return NextResponse.json({ stats: null });
    return NextResponse.json({ stats: await statsOf(page.id, page.viewCount) });
  } catch (e) {
    return fail(e, "stats");
  }
}
