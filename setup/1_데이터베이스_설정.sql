-- =====================================================================
-- DEBLANC 판매관리 · Supabase 데이터베이스 설정 (여러 관리자가 같은 데이터를 함께 사용)
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(데이터를 지우지 않음).
-- =====================================================================

-- 1) 관리자 목록 (화면/API에서는 절대 읽거나 쓸 수 없음)
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
alter table public.admins force row level security;
revoke all on public.admins from anon, authenticated;

-- 2) 앱 데이터: 모든 관리자가 함께 쓰는 한 행 (id = 'main')
create table if not exists public.app_data (
  id text primary key default 'main' check (id = 'main'),
  data jsonb not null,
  version bigint not null default 1,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.app_data enable row level security;
alter table public.app_data force row level security;
revoke all on public.app_data from anon, authenticated;
grant select, insert, update on public.app_data to authenticated;

-- 3) 이전 저장본 자동 보관 (최근 60개, 화면/API에서는 접근 불가 · 복구는 SQL Editor에서)
create table if not exists public.app_data_history (
  hid bigserial primary key,
  data jsonb not null,
  version bigint not null,
  updated_by uuid,
  saved_at timestamptz not null default now()
);
alter table public.app_data_history enable row level security;
alter table public.app_data_history force row level security;
revoke all on public.app_data_history from anon, authenticated;

-- 4) 관리자 확인 함수
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 5) 보안 규칙: 관리자 + 2단계 인증(aal2) 완료일 때만 읽기·쓰기 (삭제 규칙 없음 = 삭제 불가)
drop policy if exists "admin_select" on public.app_data;
drop policy if exists "admin_insert" on public.app_data;
drop policy if exists "admin_update" on public.app_data;
create policy "admin_select" on public.app_data for select to authenticated
  using ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2');
create policy "admin_insert" on public.app_data for insert to authenticated
  with check ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2' and updated_by = (select auth.uid()));
create policy "admin_update" on public.app_data for update to authenticated
  using ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2')
  with check (updated_by = (select auth.uid()));

-- 6) 저장할 때마다 이전 내용을 history에 보관하고, 60개 넘으면 오래된 것부터 정리
create or replace function public.app_data_keep_history()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.updated_at := now();
  insert into public.app_data_history(data, version, updated_by) values (old.data, old.version, old.updated_by);
  delete from public.app_data_history
   where hid not in (select hid from public.app_data_history order by hid desc limit 60);
  return new;
end $$;
revoke execute on function public.app_data_keep_history() from public, anon, authenticated;
drop trigger if exists trg_app_data_history on public.app_data;
create trigger trg_app_data_history before update on public.app_data
  for each row execute function public.app_data_keep_history();
