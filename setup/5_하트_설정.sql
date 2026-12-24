-- =====================================================================
-- DEBLANC 고객용 사이트 · 하트(관심 표시) 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(눌러 둔 하트를 지우지 않음). 4_고객용사이트_설정.sql을 먼저 실행해 두어야 합니다.
--
--   shop_likes : 공개한 품목의 하트 수와, 이 브라우저가 누른 품목
--   shop_like  : 하트 누르기·취소. 한 브라우저는 품목마다 한 번만 센다
--   like_stats : 관리 사이트용 품목별 하트 수(관리자 + 2단계 인증만)
-- 이름·연락처는 받지 않습니다. 브라우저마다 만든 임의의 번호도 알아볼 수 없게 바꿔 보관합니다.
-- =====================================================================

create table if not exists public.shop_likes (
  item_id text not null,
  visitor text not null,
  at timestamptz not null default now(),
  primary key (item_id, visitor)
);
create index if not exists shop_likes_visitor on public.shop_likes (visitor);
alter table public.shop_likes enable row level security;
alter table public.shop_likes force row level security;
revoke all on public.shop_likes from anon, authenticated;

-- 고객에게 공개 중인 품목 번호(안에서만 쓰는 함수). 조건은 shop_catalog와 같다
create or replace function public.shop_open_items()
returns setof text language sql stable security definer set search_path = ''
as $$
  select i->>'id' from public.app_data a, jsonb_array_elements(coalesce(a.data->'items', '[]'::jsonb)) i
  where a.id = 'main' and i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true'
$$;
create or replace function public.shop_hash(p text)
returns text language sql stable security definer set search_path = ''
as $$ select encode(sha256(convert_to((select salt from public.shop_salt where id = 1) || p, 'UTF8')), 'hex') $$;

create or replace function public.shop_likes(p_visitor uuid default null)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'counts', coalesce((select jsonb_object_agg(item_id, n) from (
      select item_id, count(*) as n from public.shop_likes where item_id in (select public.shop_open_items()) group by item_id) t), '{}'::jsonb),
    'mine', coalesce((select jsonb_agg(item_id) from public.shop_likes where visitor = public.shop_hash(p_visitor::text)), '[]'::jsonb))
$$;

create or replace function public.shop_like(p_item text, p_visitor uuid, p_on boolean)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_ip text := nullif(nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip', '');
  v_visitor text := public.shop_hash(p_visitor::text);
  k_ip text; k_item text; v_new int;
begin
  if p_item is null or p_visitor is null or p_on is null then return jsonb_build_object('ok', false, 'reason', 'input'); end if;
  if not p_on then
    delete from public.shop_likes where item_id = p_item and visitor = v_visitor;
  else
    if not exists (select 1 from public.shop_open_items() x where x = p_item) then return jsonb_build_object('ok', false, 'reason', 'item'); end if;
    if v_ip is not null then
      -- 한 곳에서 숫자를 부풀리지 못하게: 같은 인터넷 주소는 한 시간에 100번, 같은 품목은 하루 20번까지
      -- (휴대폰은 여러 명이 주소를 함께 쓸 수 있어 넉넉히)
      k_ip := 'l' || public.shop_hash(v_ip); k_item := 'l' || public.shop_hash(v_ip || '|' || p_item);
      perform pg_advisory_xact_lock(hashtextextended(k_ip, 0));
      delete from public.shop_attempts where at < now() - interval '1 day';
      if (select count(*) from public.shop_attempts where k = k_ip and at > now() - interval '1 hour') >= 100
         or (select count(*) from public.shop_attempts where k = k_item) >= 20 then
        return jsonb_build_object('ok', false, 'reason', 'locked');
      end if;
    end if;
    insert into public.shop_likes(item_id, visitor) values (p_item, v_visitor) on conflict do nothing;
    get diagnostics v_new = row_count;
    if v_new > 0 and v_ip is not null then insert into public.shop_attempts(k) values (k_ip), (k_item); end if;
  end if;
  return jsonb_build_object('ok', true, 'n', (select count(*) from public.shop_likes where item_id = p_item));
end $$;

-- 품목마다 n = 지금까지, m = 최근 30일
create or replace function public.like_stats()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() or (auth.jwt() ->> 'aal') is distinct from 'aal2' then raise exception 'admin only' using errcode = '42501'; end if;
  return coalesce((select jsonb_object_agg(item_id, jsonb_build_object('n', n, 'm', m)) from (
    select item_id, count(*) as n, count(*) filter (where at > now() - interval '30 days') as m from public.shop_likes group by item_id) t), '{}'::jsonb);
end $$;

revoke execute on function public.shop_open_items(), public.shop_hash(text), public.shop_likes(uuid), public.shop_like(text, uuid, boolean), public.like_stats() from public, anon, authenticated;
grant execute on function public.shop_likes(uuid), public.shop_like(text, uuid, boolean) to anon, authenticated;
grant execute on function public.like_stats() to authenticated;

notify pgrst, 'reload schema';
select '하트 설정 완료' as 결과;
