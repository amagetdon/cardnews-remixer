import type { User } from "@supabase/supabase-js";
import { UserFacingError } from "./errors";
import { supabaseAdmin } from "./supabase/server";

/**
 * 회원 자격 — 로그인만으로는 못 쓰고, 관리자가 정한 시크릿 코드를 한 번 넣어야 이용할 수 있다.
 * 관리자(ADMIN_EMAILS)는 코드 없이 늘 이용 가능.
 */
export type MemberStatus = "active" | "blocked" | "none";

export class NeedCodeError extends UserFacingError {}
export class BlockedError extends UserFacingError {}

/**
 * 관리자 = ADMIN_EMAILS 에 있는 이메일이면서, 그 이메일이 인증됐고, 구글로 로그인한 적이 있는 계정만.
 * (누가 이메일 가입에 관리자 주소를 적어도 메일 인증·구글 로그인을 못 하면 관리자가 될 수 없다)
 */
export function isAdmin(user: User | null): boolean {
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!user?.email || !list.includes(user.email.toLowerCase())) return false;
  if (!user.email_confirmed_at) return false;
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? [user.app_metadata?.provider as string];
  return providers.includes("google");
}

export type MemberInfo = {
  status: MemberStatus;
  /** 'year' = 일반 코드(기간제), 'student' = 수강생 코드(무제한), null = 예전 가입(무제한) */
  plan: string | null;
  /** 이용 마감 (null = 무제한) */
  expiresAt: string | null;
  /** 기간이 끝나서 코드를 다시 넣어야 함 */
  expired: boolean;
};

/** 회원 정보 — 기간이 끝난 회원은 status 'none'(코드 다시 넣기)으로 돌려준다 */
export async function memberInfo(user: User): Promise<MemberInfo> {
  if (isAdmin(user)) return { status: "active", plan: "admin", expiresAt: null, expired: false };
  const db = supabaseAdmin();
  let { data, error } = await db.from("members").select("status, plan, expires_at").eq("user_id", user.id).maybeSingle();
  if (error) {
    // access.sql 을 아직 안 돌렸으면 예전처럼 상태만
    ({ data } = (await db.from("members").select("status").eq("user_id", user.id).maybeSingle()) as never);
  }
  const row = data as { status?: MemberStatus; plan?: string | null; expires_at?: string | null } | null;
  const status: MemberStatus = row?.status ?? "none";
  const expiresAt = row?.expires_at ?? null;
  const expired = status === "active" && !!expiresAt && new Date(expiresAt).getTime() < Date.now();
  return { status: expired ? "none" : status, plan: row?.plan ?? null, expiresAt, expired };
}

export async function memberStatus(user: User): Promise<MemberStatus> {
  return (await memberInfo(user)).status;
}

/** 이용 가능한 회원인지 — 아니면 안내 오류 */
export async function requireMember(user: User): Promise<void> {
  const st = await memberStatus(user);
  if (st === "none") throw new NeedCodeError("마이페이지에서 시크릿 코드를 먼저 넣어 주세요.");
  if (st === "blocked") throw new BlockedError("이용이 중지된 계정이에요. 운영자에게 문의해 주세요.");
}

export const normalizeCode = (s: string) => s.trim().toUpperCase().replace(/\s+/g, "");

export type AccessSettings = {
  inviteCode: string;
  /** 일반 코드로 들어온 사람의 이용 마감 (null = 무제한) */
  inviteExpiresAt: string | null;
  /** 수강생용 무제한 코드 */
  studentCode: string;
};

export async function accessSettings(): Promise<AccessSettings> {
  const db = supabaseAdmin();
  const { data, error } = await db.from("app_settings").select("invite_code, invite_expires_at, student_code").eq("id", 1).maybeSingle();
  if (error) return { inviteCode: await inviteCode(), inviteExpiresAt: null, studentCode: "" };
  return { inviteCode: data?.invite_code ?? "", inviteExpiresAt: data?.invite_expires_at ?? null, studentCode: data?.student_code ?? "" };
}

export async function inviteCode(): Promise<string> {
  const { data } = await supabaseAdmin().from("app_settings").select("invite_code").eq("id", 1).maybeSingle();
  return data?.invite_code ?? "";
}
