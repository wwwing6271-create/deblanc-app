-- =====================================================================
-- DEBLANC 고객용 사이트 · 공개 조회 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(데이터를 지우거나 바꾸지 않음).
--
-- 로그인하지 않은 고객이 할 수 있는 일은 아래 함수 두 개를 부르는 것뿐입니다.
--   shop_catalog : '고객에게 공개'를 켠 품목만. 원가·판매가·공급처·메모는 내보내지 않음.
--   shop_lookup  : 이름+휴대전화번호가 둘 다 맞는 고객의 주문만. 주소·연락처·금액·메모는 내보내지 않음.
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
create or replace function public.shop_lookup(p_name text, p_phone text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_name text := lower(regexp_replace(coalesce(p_name, ''), '\s', '', 'g'));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_ip text := nullif(nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip', '');
  v_salt text; k_phone text; k_ip text;
  d jsonb; v_name_out text; v_orders jsonb;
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

  with c as (
    select x->>'id' as id, x->>'name' as name
    from jsonb_array_elements(coalesce(d->'customers', '[]'::jsonb)) x
    where lower(regexp_replace(coalesce(x->>'name', ''), '\s', '', 'g')) = v_name
      and regexp_replace(regexp_replace(coalesce(x->>'phone', ''), '\D', '', 'g'), '^82', '0') = v_phone
      and coalesce(x->>'deleted', '') <> 'Y' and coalesce(x->>'sample', '') <> 'true'
  ), o as (
    select x as o, st.v as st, co.v as co
    from jsonb_array_elements(coalesce(d->'orders', '[]'::jsonb)) x
    left join lateral (select v from jsonb_array_elements(coalesce(d->'settings'->'codes'->'status', '[]'::jsonb)) v
                       where v->>'name' = x->>'status' limit 1) st on true
    left join lateral (select v from jsonb_array_elements(coalesce(d->'settings'->'codes'->'courier', '[]'::jsonb)) v
                       where v->>'name' = x->>'courier' limit 1) co on true
    where x->>'customerId' in (select id from c)
      and coalesce(x->>'deleted', '') <> 'Y' and coalesce(st.v->>'type', 'open') <> 'cancel'
    order by x->>'date' desc, x->>'no' desc limit 30
  )
  select (select name from c limit 1), jsonb_agg(jsonb_build_object(
    'no', o->>'no', 'date', o->>'date',
    'status', o->>'status', 'type', coalesce(st->>'type', 'open'), 'desc', coalesce(st->>'desc', ''),
    'domestic', coalesce(o->>'ship', '') like '%국내%',
    'promised', coalesce(o->>'promisedDate', ''), 'expected', coalesce(o->>'expectedDate', ''),
    'courier', coalesce(o->>'courier', ''),
    'url', case when coalesce(o->>'invoice', '') <> '' and coalesce(co->>'url', '') like 'https://%'
                then replace(co->>'url', '{no}', regexp_replace(o->>'invoice', '[^0-9A-Za-z]', '', 'g')) else '' end,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('brand', coalesce(l->>'brand', ''), 'name', l->>'name', 'qty', l->'qty',
                'category', coalesce(it.v->>'category', ''), 'photo', coalesce(it.v->'photos'->>0, ''))), '[]'::jsonb)
              from jsonb_array_elements(coalesce(o->'lines', '[]'::jsonb)) l
              left join lateral (select v from jsonb_array_elements(coalesce(d->'items', '[]'::jsonb)) v
                                 where v->>'id' = l->>'itemId' limit 1) it on true),
    'track', jsonb_build_object('complete', coalesce(o->'track'->'complete', 'false'::jsonb), 'checked', coalesce(o->'track'->>'at', ''),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e->>'at', 'where', e->>'where', 'kind', e->>'kind')), '[]'::jsonb)
                 from jsonb_array_elements(coalesce(o->'track'->'events', '[]'::jsonb)) e)),
    'clear', jsonb_build_object('found', coalesce(o->'clear'->'found', 'false'::jsonb), 'checked', coalesce(o->'clear'->>'checked', ''),
      'status', coalesce(o->'clear'->>'status', ''), 'progress', coalesce(o->'clear'->>'progress', ''),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e->>'at', 'step', e->>'step')), '[]'::jsonb)
                 from jsonb_array_elements(coalesce(o->'clear'->'events', '[]'::jsonb)) e))
    ) order by o->>'date' desc, o->>'no' desc)
  into v_name_out, v_orders from o;

  if v_orders is null then
    -- 고객은 있는데 주문이 없는 경우도 똑같이 답해서, 고객인지 아닌지 알아낼 수 없게 한다
    insert into public.shop_attempts(k) values (k_phone);
    if v_ip is not null then insert into public.shop_attempts(k) values (k_ip); end if;
    return jsonb_build_object('ok', false, 'reason', 'nomatch');
  end if;
  return jsonb_build_object('ok', true, 'name', v_name_out, 'orders', v_orders);
end $$;

revoke execute on function public.shop_catalog() from public;
revoke execute on function public.shop_lookup(text, text) from public;
grant execute on function public.shop_catalog() to anon, authenticated;
grant execute on function public.shop_lookup(text, text) to anon, authenticated;

-- 4) 품목 사진 보관함: 보기는 누구나(주소를 아는 경우), 올리기는 관리자 + 2단계 인증만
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
