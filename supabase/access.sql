-- 이용 기간 — 일반 시크릿 코드는 정해진 날까지(1년 사용권), 수강생 코드는 무제한
-- Supabase SQL Editor 에서 한 번 실행 (이미 있으면 건너뜀)
alter table public.members add column if not exists plan text;            -- 'year' = 일반 코드, 'student' = 수강생 코드, null = 예전 가입(무제한)
alter table public.members add column if not exists expires_at timestamptz; -- null = 무제한
alter table public.app_settings add column if not exists invite_expires_at timestamptz; -- 일반 코드로 들어온 사람의 이용 마감
alter table public.app_settings add column if not exists student_code text;             -- 수강생용 무제한 코드
update public.app_settings set invite_expires_at = '2027-12-21 23:59:59+09' where id = 1 and invite_expires_at is null;
update public.app_settings set student_code = 'DONVIP-' || upper(substr(md5(random()::text), 1, 6)) where id = 1 and student_code is null;
