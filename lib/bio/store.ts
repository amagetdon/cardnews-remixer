import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AUTH_ENABLED } from "@/lib/supabase/env";
import { supabaseAdmin } from "@/lib/supabase/server";
import { UserFacingError } from "@/lib/errors";
import { ContentSchema, emptyContent, type BioPage, type Content } from "./types";

/**
 * '내 페이지' 저장소.
 * - 실서비스: Supabase 표 bio_pages / bio_stats + 사진 저장소 'bio' (supabase/bio.sql)
 * - 로그인이 꺼진 로컬 개발(npm run dev, 환경변수 없음): .bio-dev/ 폴더의 파일 (화면 흐름 시험용)
 */

const DEV = !AUTH_ENABLED && process.env.NODE_ENV !== "production";
const DEV_DIR = join(process.cwd(), ".bio-dev");
export const DEV_USER_ID = "00000000-0000-0000-0000-000000000001";

type Row = { id: string; user_id: string; handle: string; content: unknown; published: boolean; view_count: number; updated_at: string };
type DevDb = { pages: Row[]; stats: { page_id: string; day: string; item: string; count: number }[] };

export class NotReadyError extends UserFacingError {}

function notReady(e: { code?: string; message?: string } | null): never {
  console.error("[bio]", e);
  if (e?.code === "42P01" || e?.code === "PGRST205" || /bio_pages|bio_stats|bio_hit/.test(e?.message ?? "")) {
    throw new NotReadyError("'내 페이지' 기능을 준비하는 중이에요. 잠시 뒤에 다시 해 주세요. (운영자: supabase/bio.sql 실행 필요)");
  }
  throw new UserFacingError("저장소에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.");
}

async function devRead(): Promise<DevDb> {
  try {
    return JSON.parse(await readFile(join(DEV_DIR, "db.json"), "utf8")) as DevDb;
  } catch {
    return { pages: [], stats: [] };
  }
}
async function devWrite(db: DevDb) {
  await mkdir(DEV_DIR, { recursive: true });
  await writeFile(join(DEV_DIR, "db.json"), JSON.stringify(db, null, 1));
}

function toPage(r: Row): BioPage {
  const parsed = ContentSchema.safeParse(r.content ?? {});
  return {
    id: r.id,
    handle: r.handle,
    content: parsed.success ? parsed.data : emptyContent(),
    published: r.published,
    updatedAt: r.updated_at,
    viewCount: Number(r.view_count ?? 0),
  };
}

const COLS = "id, user_id, handle, content, published, view_count, updated_at";

export function storeAvailable(): boolean {
  return DEV || AUTH_ENABLED;
}

export async function pageByHandle(handle: string): Promise<BioPage | null> {
  if (DEV) {
    const r = (await devRead()).pages.find((p) => p.handle === handle);
    return r ? toPage(r) : null;
  }
  if (!AUTH_ENABLED) return null;
  const { data, error } = await supabaseAdmin().from("bio_pages").select(COLS).eq("handle", handle).maybeSingle();
  if (error) {
    console.error("[bio] pageByHandle", error);
    return null;
  }
  return data ? toPage(data as Row) : null;
}

export async function pageOfUser(userId: string): Promise<BioPage | null> {
  if (DEV) {
    const r = (await devRead()).pages.find((p) => p.user_id === userId);
    return r ? toPage(r) : null;
  }
  const { data, error } = await supabaseAdmin().from("bio_pages").select(COLS).eq("user_id", userId).maybeSingle();
  if (error) notReady(error);
  return data ? toPage(data as Row) : null;
}

/** 아이디를 다른 사람이 쓰고 있는지 */
export async function handleTaken(handle: string, exceptUserId: string): Promise<boolean> {
  if (DEV) return (await devRead()).pages.some((p) => p.handle === handle && p.user_id !== exceptUserId);
  const { data, error } = await supabaseAdmin().from("bio_pages").select("user_id").eq("handle", handle).maybeSingle();
  if (error) notReady(error);
  return !!data && (data as { user_id: string }).user_id !== exceptUserId;
}

/** 내 페이지 저장 (없으면 새로 만든다) */
export async function savePage(userId: string, handle: string, content: Content, published: boolean): Promise<BioPage> {
  const now = new Date().toISOString();
  if (DEV) {
    const db = await devRead();
    if (db.pages.some((p) => p.handle === handle && p.user_id !== userId)) throw new UserFacingError("이미 다른 분이 쓰고 있는 아이디예요.");
    let r = db.pages.find((p) => p.user_id === userId);
    if (!r) {
      r = { id: randomUUID(), user_id: userId, handle, content, published, view_count: 0, updated_at: now };
      db.pages.push(r);
    } else Object.assign(r, { handle, content, published, updated_at: now });
    await devWrite(db);
    return toPage(r);
  }
  const { data, error } = await supabaseAdmin()
    .from("bio_pages")
    .upsert({ user_id: userId, handle, content, published, updated_at: now }, { onConflict: "user_id" })
    .select(COLS)
    .single();
  if (error) {
    if (error.code === "23505") throw new UserFacingError("이미 다른 분이 쓰고 있는 아이디예요.");
    notReady(error);
  }
  return toPage(data as Row);
}

const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

/** 방문(item '') 또는 링크·상품 클릭 1번 기록 */
export async function recordHit(pageId: string, item: string): Promise<void> {
  if (DEV) {
    const db = await devRead();
    const day = today();
    const s = db.stats.find((x) => x.page_id === pageId && x.day === day && x.item === item);
    if (s) s.count++;
    else db.stats.push({ page_id: pageId, day, item, count: 1 });
    if (!item) {
      const p = db.pages.find((x) => x.id === pageId);
      if (p) p.view_count++;
    }
    await devWrite(db);
    return;
  }
  const { error } = await supabaseAdmin().rpc("bio_hit", { p_page: pageId, p_item: item });
  if (error) console.error("[bio] hit", error);
}

export type Stats = {
  totalViews: number;
  /** 최근 14일 방문 (오래된 날 → 오늘) */
  days: { day: string; views: number; clicks: number }[];
  /** 항목별 전체 클릭 수 */
  clicks: Record<string, number>;
};

export async function statsOf(pageId: string, totalViews: number): Promise<Stats> {
  let rows: { day: string; item: string; count: number }[];
  if (DEV) rows = (await devRead()).stats.filter((s) => s.page_id === pageId);
  else {
    const { data, error } = await supabaseAdmin().from("bio_stats").select("day, item, count").eq("page_id", pageId).limit(20000);
    if (error) notReady(error);
    rows = (data ?? []) as typeof rows;
  }
  const clicks: Record<string, number> = {};
  const byDay = new Map<string, { views: number; clicks: number }>();
  for (const r of rows) {
    const n = Number(r.count);
    const d = byDay.get(r.day) ?? { views: 0, clicks: 0 };
    if (r.item) {
      clicks[r.item] = (clicks[r.item] ?? 0) + n;
      d.clicks += n;
    } else d.views += n;
    byDay.set(r.day, d);
  }
  const days: Stats["days"] = [];
  const base = Date.now() + 9 * 3600_000;
  for (let i = 13; i >= 0; i--) {
    const day = new Date(base - i * 86400_000).toISOString().slice(0, 10);
    days.push({ day, ...(byDay.get(day) ?? { views: 0, clicks: 0 }) });
  }
  return { totalViews, days, clicks };
}

/** 사진 올리기 → 보여 줄 주소 */
export async function uploadImage(userId: string, bytes: Buffer, type: string): Promise<string> {
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : type === "image/gif" ? "gif" : "jpg";
  const name = `${randomUUID()}.${ext}`;
  if (DEV) {
    await mkdir(join(DEV_DIR, "files"), { recursive: true });
    await writeFile(join(DEV_DIR, "files", name), bytes);
    return `/api/bio/file/${name}`;
  }
  const db = supabaseAdmin();
  const path = `${userId}/${name}`;
  const { error } = await db.storage.from("bio").upload(path, bytes, { contentType: type, cacheControl: "31536000", upsert: false });
  if (error) {
    console.error("[bio] upload", error);
    if (/bucket/i.test(error.message)) throw new NotReadyError("사진 저장소를 준비하는 중이에요. 사진 주소를 붙여 넣어 주세요. (운영자: supabase/bio.sql 실행 필요)");
    throw new UserFacingError("사진을 올리지 못했어요. 잠시 뒤에 다시 해 주세요.");
  }
  return db.storage.from("bio").getPublicUrl(path).data.publicUrl;
}

/** 로컬 개발용 사진 읽기 */
export async function devFile(name: string): Promise<Buffer | null> {
  if (!DEV || !/^[a-f0-9-]{36}\.(jpg|png|webp|gif)$/.test(name)) return null;
  try {
    return await readFile(join(DEV_DIR, "files", name));
  } catch {
    return null;
  }
}

export const isDevStore = () => DEV;
