-- =====================================================================
-- DEBLANC 고객용 사이트 · 공개 조회 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(데이터를 지우거나 바꾸지 않음).
--
-- 로그인하지 않은 고객이 할 수 있는 일은 아래 함수 세 개와 하트 함수 두 개(5_하트_설정.sql)를 부르는 것뿐입니다.
--   shop_catalog : '고객에게 공개'를 켠 품목만. 원가·판매가·공급처·메모는 내보내지 않음.
--   shop_lookup  : 이름+휴대전화번호가 둘 다 맞는 고객의 주문만. 주소·연락처·금액·메모는 내보내지 않음.
--   shop_result  : 방금 조회에 성공한 고객이 받은 임시 번호로 같은 주문을 다시 보기(2시간).
-- 배송·통관 조회 결과는 ship_cache 한 곳에 모아 두 사이트가 함께 씁니다(같은 송장을 두 번 조회하지 않게).
-- app_data 표 자체는 지금처럼 관리자(2단계 인증)만 읽을 수 있습니다.
-- =====================================================================

-- 1) 조회 실패 기록(시도 횟수 제한용). 번호와 IP는 알아볼 수 없게 바꿔서 하루만 보관
create table if not exists public.shop_salt (
  id int primary key default 1 check (id = 1),
  salt text not null default gen_random_uuid()::text
);
insert into public.shop_salt default values on conflict do nothing;
create table if not exists public.shop_attempts (
  k text not null,
  at timestamptz not null default now()
);
create index if not exists shop_attempts_k_at on public.shop_attempts (k, at);
-- 조회에 성공한 고객에게 주는 임시 번호
create table if not exists public.shop_tokens (
  token uuid primary key default gen_random_uuid(),
  ids text[] not null,
  at timestamptz not null default now()
);
-- 배송(track)·통관(clear) 조회 결과. 송장번호마다 한 줄
create table if not exists public.ship_cache (
  kind text not null check (kind in ('track', 'clear')),
  no text not null,
  code text not null default '',
  data jsonb,                 -- 마지막으로 성공한 결과
  ok_at timestamptz,          -- 마지막으로 성공한 때
  tried_at timestamptz,       -- 마지막으로 조회를 시도한 때
  err text not null default '',
  done boolean not null default false,  -- 배송 완료·통관 완료면 다시 조회하지 않음
  day date, n int not null default 0,   -- 오늘 조회한 횟수
  primary key (kind, no, code)
);
-- 스마트택배 요금은 한 달 동안 조회한 송장번호 개수로 센다
create table if not exists public.ship_usage (
  month text not null, no text not null, primary key (month, no)
);
do $$ declare t text; begin
  foreach t in array array['shop_tokens', 'ship_cache', 'ship_usage'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
alter table public.shop_salt enable row level security;
alter table public.shop_salt force row level security;
alter table public.shop_attempts enable row level security;
alter table public.shop_attempts force row level security;
revoke all on public.shop_salt, public.shop_attempts from anon, authenticated;

-- 2) 물품 찾기
create or replace function public.shop_catalog()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with d as (select data from public.app_data where id = 'main'),
  s as (select case when data->'settings'->'shop'->>'chat' like 'https://open.kakao.com/%' then data->'settings'->'shop'->>'chat' else '' end as chat,
               coalesce(data->'settings'->'shop'->>'biz', '') as biz from d)
  select jsonb_build_object(
    'chat', coalesce((select chat from s), ''),
    'biz', coalesce((select biz from s), ''),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', i->>'id', 'brand', coalesce(i->>'brand', ''), 'name', i->>'name',
          'category', coalesce(i->>'category', ''), 'lead', coalesce(i->>'lead', ''),
          'desc', coalesce(i->>'pubDesc', ''), 'photos', coalesce(i->'photos', '[]'::jsonb))
        order by coalesce(i->>'pubAt', i->>'createdAt', '') desc, i->>'name')
      from d, jsonb_array_elements(coalesce(d.data->'items', '[]'::jsonb)) i
      where i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true'
    ), '[]'::jsonb))
$$;

-- 3) 내 주문 조회
-- 주문을 고객에게 보일 모양으로 만든다(안에서만 쓰는 함수). 조회 결과는 ship_cache가 있으면 그것을 쓴다.
create or replace function public.ship_no(p text) returns text language sql immutable set search_path = ''
as $$ select upper(regexp_replace(coalesce(p, ''), '[^0-9A-Za-z]', '', 'g')) $$;
create or replace function public.shop_orders(d jsonb, p_ids text[])
returns jsonb language sql stable set search_path = ''
as $$
  with o as (
    select x as o, st.v as st, co.v as co, tr.data as tr, tr.ok_at as tr_at, cl.data as cl, cl.ok_at as cl_at
    from jsonb_array_elements(coalesce(d->'orders', '[]'::jsonb)) x
    left join lateral (select v from jsonb_array_elements(coalesce(d->'settings'->'codes'->'status', '[]'::jsonb)) t(v)
                       where v->>'name' = x->>'status' limit 1) st on true
    left join lateral (select v from jsonb_array_elements(coalesce(d->'settings'->'codes'->'courier', '[]'::jsonb)) t(v)
                       where v->>'name' = x->>'courier' limit 1) co on true
    left join public.ship_cache tr on tr.kind = 'track' and tr.no = public.ship_no(x->>'invoice') and tr.code = co.v->>'code' and tr.data is not null
    left join public.ship_cache cl on cl.kind = 'clear' and cl.no = public.ship_no(x->>'invoice') and cl.code = '' and cl.data is not null
    where x->>'id' = any (p_ids)
      and coalesce(x->>'deleted', '') <> 'Y' and coalesce(st.v->>'type', 'open') <> 'cancel'
  ), p as (
    select o, st, co, coalesce(tr, o->'track') as t, coalesce(cl, o->'clear') as c,
      coalesce(to_char(tr_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'), o->'track'->>'at', '') as t_at,
      coalesce(to_char(cl_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'), o->'clear'->>'checked', '') as c_at
    from o
  )
  select jsonb_agg(jsonb_build_object(
    'no', o->>'no', 'date', o->>'date',
    'status', o->>'status', 'type', coalesce(st->>'type', 'open'), 'desc', coalesce(st->>'desc', ''),
    'domestic', coalesce(o->>'ship', '') like '%국내%',
    'promised', coalesce(o->>'promisedDate', ''), 'expected', coalesce(o->>'expectedDate', ''),
    'courier', coalesce(o->>'courier', ''),
    'url', case when public.ship_no(o->>'invoice') <> '' and coalesce(co->>'url', '') like 'https://%'
                then replace(co->>'url', '{no}', public.ship_no(o->>'invoice')) else '' end,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('brand', coalesce(l->>'brand', ''), 'name', l->>'name', 'qty', l->'qty',
                'category', coalesce(it.v->>'category', ''), 'photo', coalesce(it.v->'photos'->>0, ''))), '[]'::jsonb)
              from jsonb_array_elements(coalesce(o->'lines', '[]'::jsonb)) l
              left join lateral (select v from jsonb_array_elements(coalesce(d->'items', '[]'::jsonb)) t(v)
                                 where v->>'id' = l->>'itemId' limit 1) it on true),
    'track', jsonb_build_object('complete', coalesce(t->'complete', 'false'::jsonb), 'checked', t_at,
      'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e->>'at', 'where', e->>'where', 'kind', e->>'kind')), '[]'::jsonb)
                 from jsonb_array_elements(coalesce(t->'events', '[]'::jsonb)) e)),
    'clear', jsonb_build_object('found', coalesce(c->'found', 'false'::jsonb), 'checked', c_at,
      'status', coalesce(c->>'status', ''), 'progress', coalesce(c->>'progress', ''),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e->>'at', 'step', e->>'step')), '[]'::jsonb)
                 from jsonb_array_elements(coalesce(c->'events', '[]'::jsonb)) e))
    ) order by o->>'date' desc, o->>'no' desc)
  from p
$$;
revoke execute on function public.shop_orders(jsonb, text[]) from public, anon, authenticated;

create or replace function public.shop_result(p_token uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce((select jsonb_build_object('ok', true, 'orders', public.shop_orders(a.data, t.ids))
    from public.shop_tokens t, public.app_data a
    where t.token = p_token and t.at > now() - interval '2 hours' and a.id = 'main'), jsonb_build_object('ok', false))
$$;

create or replace function public.shop_lookup(p_name text, p_phone text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_name text := lower(regexp_replace(coalesce(p_name, ''), '\s', '', 'g'));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_ip text := nullif(nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip', '');
  v_salt text; k_phone text; k_ip text;
  d jsonb; v_name_out text; v_orders jsonb; v_cust text[]; v_ids text[]; v_token uuid;
begin
  if v_phone like '82%' then v_phone := '0' || substr(v_phone, 3); end if;
  if v_name = '' or length(v_name) > 40 or v_phone !~ '^0\d{8,10}$' then
    return jsonb_build_object('ok', false, 'reason', 'input');
  end if;

  select salt into v_salt from public.shop_salt where id = 1;
  k_phone := 'p' || encode(sha256(convert_to(v_salt || v_phone, 'UTF8')), 'hex');
  k_ip := 'i' || encode(sha256(convert_to(v_salt || coalesce(v_ip, '-'), 'UTF8')), 'hex');
  -- 동시에 여러 번 보내 횟수 제한을 피하지 못하게 같은 IP·번호는 차례로 처리
  if v_ip is not null then perform pg_advisory_xact_lock(hashtextextended(k_ip, 0)); end if;
  perform pg_advisory_xact_lock(hashtextextended(k_phone, 0));
  delete from public.shop_attempts where at < now() - interval '1 day';
  -- 같은 번호 5번, 같은 인터넷 주소 10번(휴대폰은 여러 명이 주소를 함께 쓸 수 있어 넉넉히) 틀리면 10분 제한
  if (select count(*) from public.shop_attempts where k = k_phone and at > now() - interval '10 minutes') >= 5
     or (v_ip is not null and (select count(*) from public.shop_attempts where k = k_ip and at > now() - interval '10 minutes') >= 10) then
    return jsonb_build_object('ok', false, 'reason', 'locked');
  end if;

  select data into d from public.app_data where id = 'main';

  select array_agg(x->>'id'), min(x->>'name') into v_cust, v_name_out
  from jsonb_array_elements(coalesce(d->'customers', '[]'::jsonb)) x
  where lower(regexp_replace(coalesce(x->>'name', ''), '\s', '', 'g')) = v_name
    and regexp_replace(regexp_replace(coalesce(x->>'phone', ''), '\D', '', 'g'), '^82', '0') = v_phone
    and coalesce(x->>'deleted', '') <> 'Y' and coalesce(x->>'sample', '') <> 'true';
  select array_agg(id) into v_ids from (
    select x->>'id' as id from jsonb_array_elements(coalesce(d->'orders', '[]'::jsonb)) x
    where x->>'customerId' = any (v_cust) and coalesce(x->>'deleted', '') <> 'Y'
    order by x->>'date' desc, x->>'no' desc limit 30) t;
  v_orders := public.shop_orders(d, v_ids);

  if v_orders is null then
    -- 고객은 있는데 주문이 없는 경우도 똑같이 답해서, 고객인지 아닌지 알아낼 수 없게 한다
    insert into public.shop_attempts(k) values (k_phone);
    if v_ip is not null then insert into public.shop_attempts(k) values (k_ip); end if;
    return jsonb_build_object('ok', false, 'reason', 'nomatch');
  end if;
  delete from public.shop_tokens where at < now() - interval '2 hours';
  insert into public.shop_tokens(ids) values (v_ids) returning token into v_token;
  return jsonb_build_object('ok', true, 'name', v_name_out, 'orders', v_orders, 'token', v_token);
end $$;

revoke execute on function public.shop_catalog() from public;
revoke execute on function public.shop_lookup(text, text) from public;
grant execute on function public.shop_catalog() to anon, authenticated;
grant execute on function public.shop_lookup(text, text) to anon, authenticated;

revoke execute on function public.shop_result(uuid) from public;
grant execute on function public.shop_result(uuid) to anon, authenticated;

-- 4) 배송·통관 자동 조회 (서버 기능 rapid-task가 쓴다)
-- 지금 새로 조회해야 할 송장을 고르고 '조회함'으로 표시까지 한 번에 한다. 여러 명이 동시에 열어도 한 번만 조회된다.
--   배송: 1시간마다, 하루 9번까지(스마트택배 한도 10번. 1번은 직접 누를 때를 위해 남김), 한 달 송장 개수 한도 안에서만
--   통관: 30분마다. 배송 완료·통관 완료·취소·예시 자료·120일 지난 주문은 조회하지 않음
create or replace function public.ship_claim(p_token uuid default null, p_force text default null)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  d jsonb; r record; jobs jsonb := '[]'; v_ids text[]; v_key text; v_limit int; v_ok boolean; v_more boolean := false;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_month text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM');
begin
  if p_token is not null then
    select ids into v_ids from public.shop_tokens where token = p_token and at > now() - interval '2 hours';
    if v_ids is null then return jsonb_build_object('ok', false); end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ship_claim', 0));
  select data into d from public.app_data where id = 'main';
  v_key := coalesce(d->'settings'->>'trackerKey', '');
  v_limit := case when d->'settings'->>'trackerLimit' ~ '^\d{1,7}$' then (d->'settings'->>'trackerLimit')::int else 100 end;
  for r in
    select o.*, k.kind, case k.kind when 'track' then o.courier else '' end as code from (
      select x->>'id' as id, public.ship_no(x->>'invoice') as no, coalesce(x->>'ship', '') like '%국내%' as dom,
             coalesce(co.v->>'code', '') as courier, x->>'date' as date
      from jsonb_array_elements(coalesce(d->'orders', '[]'::jsonb)) x
      left join lateral (select v from jsonb_array_elements(coalesce(d->'settings'->'codes'->'status', '[]'::jsonb)) t(v)
                         where v->>'name' = x->>'status' limit 1) st on true
      left join lateral (select v from jsonb_array_elements(coalesce(d->'settings'->'codes'->'courier', '[]'::jsonb)) t(v)
                         where v->>'name' = x->>'courier' limit 1) co on true
      where coalesce(x->>'sample', '') <> 'true' and coalesce(x->>'deleted', '') <> 'Y'
        and coalesce(st.v->>'type', 'open') <> 'cancel'
        and (x->>'id' = p_force or (p_force is null and coalesce(st.v->>'type', 'open') <> 'delivered'
             and greatest(x->>'date', x->>'shippedAt') >= to_char(v_today - 120, 'YYYY-MM-DD')))
        and (v_ids is null or x->>'id' = any (v_ids))
    ) o cross join (values ('track'), ('clear')) k(kind)
    where length(o.no) between 6 and 30
      and case k.kind when 'track' then v_key <> '' and o.courier <> '' else not o.dom end
    order by o.date desc
  loop
    if jsonb_array_length(jobs) >= 30 then v_more := true; exit; end if;
    insert into public.ship_cache(kind, no, code) values (r.kind, r.no, r.code) on conflict do nothing;
    -- 이미 배송이 끝난 송장은 통관도 더 볼 필요가 없다
    if r.kind = 'clear' and p_force is null and exists (select 1 from public.ship_cache where kind = 'track' and no = r.no and done) then continue; end if;
    select not c.done
       and (p_force is not null or c.tried_at is null or c.tried_at < now() - case r.kind when 'track' then interval '60 minutes' else interval '30 minutes' end)
       and (c.day is distinct from v_today or c.n < case when r.kind = 'clear' then 50 when p_force is not null then 10 else 9 end)
      into v_ok from public.ship_cache c where c.kind = r.kind and c.no = r.no and c.code = r.code;
    if not v_ok then continue; end if;
    if r.kind = 'track' and not exists (select 1 from public.ship_usage where month = v_month and no = r.no) then
      if (select count(*) from public.ship_usage where month = v_month) >= v_limit then
        update public.ship_cache set err = 'quota' where kind = r.kind and no = r.no and code = r.code; continue;
      end if;
      insert into public.ship_usage values (v_month, r.no);
    end if;
    update public.ship_cache set tried_at = now(), n = case when day = v_today then n + 1 else 1 end, day = v_today
      where kind = r.kind and no = r.no and code = r.code;
    jobs := jobs || jsonb_build_object('kind', r.kind, 'no', r.no, 'code', r.code);
  end loop;
  return jsonb_build_object('ok', true, 'jobs', jobs, 'more', v_more, 'key', v_key);
end $$;

-- 조회 결과 저장. 실패하면 마지막으로 성공한 결과는 그대로 두고 15분 뒤 다시 조회할 수 있게 한다
create or replace function public.ship_store(p_kind text, p_no text, p_code text, p_data jsonb, p_done boolean, p_err text)
returns void language sql volatile security definer set search_path = ''
as $$
  update public.ship_cache set
    data = case when p_err = '' then p_data else data end,
    ok_at = case when p_err = '' then now() else ok_at end,
    done = case when p_err = '' then p_done else done end,
    tried_at = case when p_err = '' then tried_at else now() - case kind when 'track' then interval '45 minutes' else interval '15 minutes' end end,
    err = left(p_err, 200)
  where kind = p_kind and no = p_no and code = p_code
$$;

-- 관리 사이트가 결과를 읽는 함수(관리자 + 2단계 인증만)
create or replace function public.ship_status()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() or (auth.jwt() ->> 'aal') is distinct from 'aal2' then raise exception 'admin only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'used', (select count(*) from public.ship_usage where month = to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM')),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'no', no, 'code', code, 'data', data, 'err', err,
      'checked', to_char(ok_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'))) from public.ship_cache
      where tried_at > now() - interval '200 days'), '[]'::jsonb));
end $$;
revoke execute on function public.ship_claim(uuid, text), public.ship_store(text, text, text, jsonb, boolean, text), public.ship_status(), public.ship_no(text) from public, anon, authenticated;
grant execute on function public.ship_claim(uuid, text), public.ship_store(text, text, text, jsonb, boolean, text) to service_role;
grant execute on function public.ship_status() to authenticated;

-- 5) 품목 사진 보관함: 보기는 누구나(주소를 아는 경우), 올리기는 관리자 + 2단계 인증만
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('item-photos', 'item-photos', true, 2097152, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'];
drop policy if exists "item_photos_insert" on storage.objects;
drop policy if exists "item_photos_select" on storage.objects;
create policy "item_photos_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-photos' and (select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2');
create policy "item_photos_select" on storage.objects for select to authenticated
  using (bucket_id = 'item-photos' and (select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2');

-- 새 함수를 API가 바로 알아보게 함
notify pgrst, 'reload schema';
select '고객용 사이트 설정 완료' as 결과;
