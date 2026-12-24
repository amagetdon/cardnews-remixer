-- 돈작가 '내 페이지' (인포크링크 같은 링크 모음 페이지) — Supabase SQL Editor에 통째로 붙여 넣고 Run (schema.sql 다음에 1번만)
-- 기존 표는 건드리지 않는다 (bio_ 로 시작하는 표·함수, 'bio' 사진 저장소만 새로 만든다).
-- 표는 '행 보안(RLS)'만 켜고 정책은 두지 않는다 → 브라우저에서는 못 읽고, 서버(관리자 키)로만 읽고 쓴다.
-- (누구나 보는 공개 페이지도 서버가 읽어서 그려 준다. 고치기는 서버가 '본인 페이지인지' 확인한 뒤에만)

-- 페이지 (회원 1명 = 페이지 1개)
create table if not exists public.bio_pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  -- 주소 아이디: 영어 소문자·숫자·점(.)·밑줄(_), 3~30자, 점으로 시작·끝 X
  handle text not null unique check (handle ~ '^[a-z0-9_][a-z0-9._]{1,28}[a-z0-9_]$'),
  content jsonb not null default '{}'::jsonb,
  published boolean not null default true,
  view_count bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.bio_pages enable row level security;

-- 날짜별 방문·클릭 수 (item = '' 이면 방문, 아니면 링크·상품 id)
create table if not exists public.bio_stats (
  page_id uuid not null references public.bio_pages (id) on delete cascade,
  day date not null default (now() at time zone 'Asia/Seoul')::date,
  item text not null default '',
  count bigint not null default 0,
  primary key (page_id, day, item)
);
alter table public.bio_stats enable row level security;

-- 방문·클릭 1번 기록 (동시에 여러 명이 눌러도 숫자가 안 꼬이게)
create or replace function public.bio_hit(p_page uuid, p_item text)
returns void language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  insert into bio_stats (page_id, day, item, count) values (p_page, d, coalesce(left(p_item, 40), ''), 1)
  on conflict (page_id, day, item) do update set count = bio_stats.count + 1;
  if coalesce(p_item, '') = '' then
    update bio_pages set view_count = view_count + 1 where id = p_page;
  end if;
end $$;
revoke all on function public.bio_hit(uuid, text) from public, anon, authenticated;

-- 프로필·상품·배경 사진 저장소 (누구나 볼 수 있는 공개 저장소, 올리기는 서버만)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bio', 'bio', true, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;
