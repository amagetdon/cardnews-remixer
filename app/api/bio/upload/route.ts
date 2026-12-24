import { NextResponse } from "next/server";
import { bioUser, fail } from "@/lib/bio/guard";
import { uploadImage } from "@/lib/bio/store";

export const runtime = "nodejs";

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** 사진 올리기 (화면에서 미리 줄여서 보낸다) → 주소 */
export async function POST(req: Request) {
  const user = await bioUser();
  if (user instanceof NextResponse) return user;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "사진을 골라 주세요." }, { status: 400 });
  if (!TYPES.includes(file.type)) return NextResponse.json({ error: "사진 파일(JPG·PNG·WEBP·GIF)만 올릴 수 있어요." }, { status: 400 });
  if (file.size > 3 * 1024 * 1024) return NextResponse.json({ error: "사진이 너무 커요. 3MB 이하로 올려 주세요." }, { status: 413 });
  try {
    const url = await uploadImage(user.id, Buffer.from(await file.arrayBuffer()), file.type);
    return NextResponse.json({ url });
  } catch (e) {
    return fail(e, "upload");
  }
}
