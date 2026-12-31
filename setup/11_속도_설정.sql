-- =====================================================================
-- DEBLANC 두 사이트 · 속도 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(고객·수주·품목 자료를 지우거나 바꾸지 않음). 1, 4~9번 설정을 먼저 실행해 두어야 합니다.
--
-- 왜 느렸나: 자료가 app_data 한 줄에 모두 들어 있어서, 배너 하나를 보여줄 때도 전체 품목을 꺼내 풀어야 했습니다.
-- 1) 고객용 사이트가 읽을 것만 미리 뽑아 shop_cache, shop_photos 표에 둡니다(공개 품목의 공개해도 되는 값만).
--    뽑아 둔 것이 지금 자료와 다르면(updated_at 비교) 쓰지 않고 예전처럼 원래 자료를 직접 읽습니다. 그래서 옛 내용이 보이지 않습니다.
--    관리 사이트가 저장을 마칠 때마다 shop_refresh를 불러 새로 뽑습니다(못 부른 때는 2분 안에 저절로). 저장과 따로 하므로 저장이 느려지거나 실패하지 않습니다.
-- 2) app_save : 관리 사이트가 저장할 때 전체 대신 바뀐 부분만 받습니다. 권한 확인, 충돌 확인, 이전 저장본 보관은 그대로입니다.
-- 주의: 6~9번 설정을 다시 실행하면 느린 예전 함수로 돌아갑니다. 그때는 이 파일을 다시 실행하세요.
-- 이 파일을 다시 실행했으면 12번 설정(저장 설정)도 이어서 다시 실행하세요.
-- =====================================================================
create table if not exists public.shop_cache (
  k text primary key,          -- 'main' 하나
  at timestamptz not null,     -- 뽑을 때의 app_data.updated_at
  rev text,                    -- 뽑을 때의 품목 표시. 같으면 품목은 다시 뽑지 않는다
  ver text not null,           -- 목록이 바뀌면 달라지는 값
  list jsonb not null, home jsonb not null, best jsonb not null, banners jsonb not null, notices jsonb not null
);
create table if not exists public.shop_photos (id text primary key, photos jsonb not null);
do $$ declare t text; begin
  foreach t in array array['shop_cache', 'shop_photos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- 원래 자료를 직접 읽는 함수(안에서만 씀). 공개 조건은 shop_catalog와 같다 ----------
create or replace function public.shop_live_items(d jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_agg(
      jsonb_build_object('id', i->>'id', 'brand', coalesce(i->>'brand', ''), 'name', i->>'name',
        'category', coalesce(i->>'category', ''), 'sub', coalesce(i->>'sub', ''), 'desc', coalesce(i->>'pubDesc', ''),
        'photos', case when i->'photos'->>0 is null then '[]'::jsonb else jsonb_build_array(i->'photos'->0) end,
        'n', case when jsonb_typeof(i->'photos') = 'array' then jsonb_array_length(i->'photos') else 0 end)
      order by coalesce(i->>'pubAt', i->>'createdAt', '') desc, i->>'name'), '[]'::jsonb)
  from jsonb_array_elements(coalesce(d->'items', '[]'::jsonb)) i
  where i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true'
$$;
create or replace function public.shop_live_best(d jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_agg(i->>'id' order by coalesce(i->>'bestAt', '') desc, i->>'name'), '[]'::jsonb)
  from jsonb_array_elements(coalesce(d->'items', '[]'::jsonb)) i
  where i->>'best' = 'Y' and i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true'
$$;
create or replace function public.shop_live_banners(p_shop jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'photo', b->>'photo',
      'photoM', case when b->>'photoM' ~ '^banner/[0-9A-Za-z_-]+\.jpg$' then b->>'photoM' else '' end,
      'title', coalesce(b->>'title', ''), 'sub', coalesce(b->>'sub', ''), 'btn', coalesce(b->>'btn', ''),
      'link', coalesce(b->>'link', ''), 'pos', coalesce(b->>'pos', ''), 'tone', coalesce(b->>'tone', ''), 'alt', coalesce(b->>'alt', '')
    ) order by n), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_shop->'banners') = 'array' then p_shop->'banners' else '[]'::jsonb end) with ordinality t(b, n)
  where b->>'on' = 'Y' and b->>'photo' ~ '^banner/[0-9A-Za-z_-]+\.jpg$'
$$;
-- 기간은 볼 때마다 오늘(한국 시간)과 비교한다
create or replace function public.shop_live_notices(p_notices jsonb)
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b->>'id', 'title', coalesce(b->>'title', ''), 'body', coalesce(b->>'body', ''),
      'photo', case when b->>'photo' ~ '^notice/[0-9A-Za-z_-]+\.jpg$' then b->>'photo' else '' end,
      'top', b->>'top' = 'Y', 'date', b->>'from'
    ) order by b->>'from' desc, n desc), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_notices) = 'array' then p_notices else '[]'::jsonb end) with ordinality t(b, n)
  where b->>'on' = 'Y'
    and b->>'from' <= to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD')
    and (coalesce(b->>'to', '') = '' or b->>'to' >= to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD'))
$$;
create or replace function public.shop_live_info(p_shop jsonb)
returns jsonb language sql immutable set search_path = ''
as $$ select jsonb_build_object('chat', case when p_shop->>'chat' like 'https://open.kakao.com/%' then p_shop->>'chat' else '' end, 'biz', coalesce(p_shop->>'biz', '')) $$;

-- 첫 화면에 보일 것만: 브랜드마다 최근 상품 20개와 베스트. 이름이 같은 상품을 묶는 규칙은 고객용 shop.js의 groupKey와 같다
--   n: 전체 상품 수, brands: [[브랜드, 상품 수], ...]
create or replace function public.shop_live_home(p_list jsonb, p_best jsonb)
returns jsonb language sql stable set search_path = ''
as $$
  with a as materialized (
    select i, o, i->>'brand' as brand, lower(i->>'brand') || '|' || lower(regexp_replace(
      coalesce(nullif(regexp_replace(btrim(normalize(i->>'name', nfc)), '(\s*[(（]\s*\d+\s*[)）])+$', ''), ''), i->>'name'), '\s+', '', 'g')) as g
    from jsonb_array_elements(p_list) with ordinality t(i, o)
  ), g as (select g, min(o) as o, (array_agg(brand order by o))[1] as brand from a group by g),
  r as (select g, brand, row_number() over (partition by brand order by o) as k from g)
  select jsonb_build_object(
    'n', (select count(*) from g),
    'brands', coalesce((select jsonb_agg(jsonb_build_array(brand, c) order by brand) from (select brand, count(*) as c from g group by brand) x), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(a.i order by a.o) from a join r using (g)
                       where r.k <= 20 or r.g in (select b.g from a b where p_best ? (b.i->>'id'))), '[]'::jsonb))
$$;

-- ---------- 미리 뽑아 두기 ----------
create or replace function public.shop_cache_fill()
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare a record; c record; v_rev text; v_shop jsonb; v_list jsonb; v_best jsonb; v_home jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('shop_cache', 0));
  select at, rev into c from public.shop_cache where k = 'main';
  if exists (select 1 from public.app_data where id = 'main' and updated_at = c.at) then return; end if;
  select data, updated_at, version into a from public.app_data where id = 'main';
  if not found then return; end if;
  v_shop := a.data->'settings'->'shop';
  -- 관리 사이트가 적어 둔 품목 표시를 믿을 수 있을 때만 '품목이 그대로'라고 본다
  v_rev := case when a.data->'itemsMark'->>'ok' = 'true' and a.data->'itemsMark'->>'v' = a.version::text then a.data->'itemsMark'->>'rev' end;
  if v_rev is not null and v_rev = c.rev then
    update public.shop_cache set at = a.updated_at, banners = public.shop_live_banners(v_shop), notices = coalesce(v_shop->'notices', '[]'::jsonb),
      list = list || public.shop_live_info(v_shop) where k = 'main';
    return;
  end if;
  v_list := public.shop_live_items(a.data);
  v_best := public.shop_live_best(a.data);
  v_home := public.shop_live_home(v_list, v_best);
  insert into public.shop_photos as p
    select i->>'id', case when jsonb_typeof(i->'photos') = 'array' then i->'photos' else '[]'::jsonb end
    from (select distinct on (i->>'id') i from jsonb_array_elements(coalesce(a.data->'items', '[]'::jsonb)) i
          where i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true' and i->>'id' is not null order by i->>'id') x
    on conflict (id) do update set photos = excluded.photos where p.photos is distinct from excluded.photos;
  delete from public.shop_photos p where not exists (select 1 from jsonb_array_elements(v_list) i where i->>'id' = p.id);
  insert into public.shop_cache as s (k, at, rev, ver, list, home, best, banners, notices)
    values ('main', a.updated_at, v_rev, md5(v_list::text), public.shop_live_info(v_shop) || jsonb_build_object('items', v_list), v_home, v_best,
            public.shop_live_banners(v_shop), coalesce(v_shop->'notices', '[]'::jsonb))
    on conflict (k) do update set at = excluded.at, rev = excluded.rev, ver = excluded.ver, list = excluded.list, home = excluded.home,
      best = excluded.best, banners = excluded.banners, notices = excluded.notices;
end $$;
-- 관리 사이트가 저장한 뒤 부르는 함수(관리자 + 2단계 인증만)
create or replace function public.shop_refresh()
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_admin() or (auth.jwt() ->> 'aal') is distinct from 'aal2' then raise exception 'admin only' using errcode = '42501'; end if;
  perform public.shop_cache_fill();
  return true;
end $$;
-- 뽑아 둔 것을 지금 써도 되는지(자료가 그 뒤로 바뀌지 않았는지)
create or replace function public.shop_cache_ok()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.shop_cache c join public.app_data a on a.id = 'main' and a.updated_at = c.at where c.k = 'main') $$;

-- ---------- 고객용 사이트가 부르는 함수. 이름과 답의 모양은 예전과 같다 ----------
create or replace function public.shop_list()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.shop_cache_ok() then return (select list || jsonb_build_object('ver', ver) from public.shop_cache where k = 'main'); end if;
  return (select public.shop_live_info(data->'settings'->'shop') || jsonb_build_object('items', public.shop_live_items(data)) from public.app_data where id = 'main');
end $$;
create or replace function public.shop_item(p_id text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.shop_cache_ok() then return coalesce((select photos from public.shop_photos where id = p_id), '[]'::jsonb); end if;
  return coalesce((
    select i->'photos' from public.app_data a, jsonb_array_elements(coalesce(a.data->'items', '[]'::jsonb)) i
    where a.id = 'main' and i->>'id' = p_id
      and i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true' limit 1), '[]'::jsonb);
end $$;
create or replace function public.shop_best()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.shop_cache_ok() then return (select best from public.shop_cache where k = 'main'); end if;
  return coalesce((select public.shop_live_best(data) from public.app_data where id = 'main'), '[]'::jsonb);
end $$;
create or replace function public.shop_banners()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.shop_cache_ok() then return (select banners from public.shop_cache where k = 'main'); end if;
  return coalesce((select public.shop_live_banners(data->'settings'->'shop') from public.app_data where id = 'main'), '[]'::jsonb);
end $$;
create or replace function public.shop_notices()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.shop_cache_ok() then return (select public.shop_live_notices(notices) from public.shop_cache where k = 'main'); end if;
  return coalesce((select public.shop_live_notices(data->'settings'->'shop'->'notices') from public.app_data where id = 'main'), '[]'::jsonb);
end $$;
create or replace function public.shop_open_items()
returns setof text language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.shop_cache_ok() then return query select id from public.shop_photos; return; end if;
  return query select i->>'id' from public.app_data a, jsonb_array_elements(coalesce(a.data->'items', '[]'::jsonb)) i
    where a.id = 'main' and i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true';
end $$;
-- 첫 화면을 여는 데 필요한 것을 한 번에. 뽑아 둔 것이 없으면 배너와 공지만 주고(home은 null), 사이트가 나머지를 예전처럼 따로 부른다
create or replace function public.shop_home()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.shop_cache_ok() then
    return (select jsonb_build_object('chat', list->'chat', 'biz', list->'biz', 'ver', ver, 'home', home, 'best', best, 'banners', banners, 'notices', public.shop_live_notices(notices))
            from public.shop_cache where k = 'main');
  end if;
  return (select public.shop_live_info(s) || jsonb_build_object('home', null, 'banners', public.shop_live_banners(s), 'notices', public.shop_live_notices(s->'notices'))
          from (select data->'settings'->'shop' as s from public.app_data where id = 'main') t);
end $$;

-- ---------- 바뀐 부분만 저장 ----------
-- p_set: 통째로 바꿀 칸({"orders": [...], ...}). p_items: {"n": 저장 뒤 품목 수, "put": [바뀌거나 새로 생긴 품목], "del": [뺄 품목 번호]}
-- 이미 있던 품목은 제자리에서 바꾸고 새 품목은 맨 뒤에 붙인다. 품목 수가 맞지 않으면 저장하지 않는다(사이트가 예전처럼 전체를 보낸다).
-- 이 함수는 부른 사람의 권한으로 돈다. 그래서 app_data의 보안 규칙(관리자 + 2단계 인증)이 그대로 적용된다.
create or replace function public.app_save(p_version bigint, p_set jsonb, p_items jsonb default null)
returns jsonb language plpgsql volatile security invoker set search_path = ''
as $$
declare d jsonb; v_items jsonb; v_version bigint; v_at timestamptz;
begin
  if jsonb_typeof(p_set) is distinct from 'object' or p_set ? 'items' then raise exception 'bad set' using errcode = '22023'; end if;
  select data into d from public.app_data where id = 'main' and version = p_version for update;
  if not found then return jsonb_build_object('conflict', true); end if;
  if p_items is not null then
    with put as (select i, i->>'id' as id, o from jsonb_array_elements(p_items->'put') with ordinality t(i, o)),
    old as (select i, i->>'id' as id, o from jsonb_array_elements(coalesce(d->'items', '[]'::jsonb)) with ordinality t(i, o)),
    r as (
      select 0 as part, old.o, coalesce(put.i, old.i) as i from old left join put on put.id = old.id where not (p_items->'del') ? coalesce(old.id, '')
      union all
      select 1, put.o, put.i from put where not exists (select 1 from old where old.id = put.id)
    ) select coalesce(jsonb_agg(i order by part, o), '[]'::jsonb) into v_items from r;
    if jsonb_array_length(v_items) is distinct from (p_items->>'n')::int then raise exception 'item count' using errcode = '22023'; end if;
    d := jsonb_set(d, '{items}', v_items);
  end if;
  update public.app_data set data = d || p_set, version = p_version + 1, updated_by = (select auth.uid())
    where id = 'main' and version = p_version returning version, updated_at into v_version, v_at;
  if not found then return jsonb_build_object('conflict', true); end if;
  return jsonb_build_object('version', v_version, 'updated_at', v_at);
end $$;

revoke execute on function public.shop_live_items(jsonb), public.shop_live_best(jsonb), public.shop_live_banners(jsonb), public.shop_live_notices(jsonb), public.shop_live_info(jsonb),
  public.shop_live_home(jsonb, jsonb), public.shop_cache_fill(), public.shop_cache_ok(), public.shop_refresh(), public.shop_open_items(), public.app_save(bigint, jsonb, jsonb),
  public.shop_list(), public.shop_item(text), public.shop_best(), public.shop_banners(), public.shop_notices(), public.shop_home() from public, anon, authenticated;
grant execute on function public.shop_list(), public.shop_item(text), public.shop_best(), public.shop_banners(), public.shop_notices(), public.shop_home() to anon, authenticated;
grant execute on function public.shop_refresh(), public.app_save(bigint, jsonb, jsonb) to authenticated;

select public.shop_cache_fill();
-- 저장하자마자 창을 닫아 shop_refresh를 못 부른 때를 위해 2분마다 확인한다(바뀐 것이 없으면 바로 끝난다).
-- 이 기능(pg_cron)을 쓸 수 없는 서버면 건너뛴다. 그래도 관리 사이트를 다시 열면 새로 뽑힌다
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('deblanc_shop_cache', '*/2 * * * *', 'select public.shop_cache_fill()');
exception when others then raise notice '2분마다 확인하기는 건너뜀: %', sqlerrm; end $$;
notify pgrst, 'reload schema';
select '속도 설정 완료' as 결과, (select count(*) from public.shop_photos) as "공개 품목 수";
