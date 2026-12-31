-- =====================================================================
-- DEBLANC 고객용 사이트 · 이벤트 팝업 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(고객·수주·품목 자료를 지우거나 바꾸지 않음). 11_속도_설정.sql을 먼저 실행해 두어야 합니다.
-- 11번을 다시 실행했으면 이 파일도 이어서 다시 실행하세요.
-- 하는 일: 관리 사이트의 공지 중 '팝업'을 켠 것을 고객용 사이트에 내보내고, '공지사항'을 끈 것(팝업만)은 공지 목록에서 뺍니다.
-- 실행하기 전에는 팝업이 뜨지 않고, 팝업만 켠 공지가 공지 목록에 보입니다. 그래서 팝업을 등록하기 전에 실행하세요.
-- =====================================================================
begin;
create or replace function public.shop_live_notices(p_notices jsonb)
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b->>'id', 'title', coalesce(b->>'title', ''), 'body', coalesce(b->>'body', ''),
      'photo', case when b->>'photo' ~ '^notice/[0-9A-Za-z_-]+\.jpg$' then b->>'photo' else '' end,
      'top', b->>'top' = 'Y', 'date', b->>'from'
    ) order by b->>'from' desc, n desc), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_notices) = 'array' then p_notices else '[]'::jsonb end) with ordinality t(b, n)
  where b->>'on' = 'Y' and coalesce(b->>'list', '') <> 'N'
    and b->>'from' <= to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD')
    and (coalesce(b->>'to', '') = '' or b->>'to' >= to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD'))
$$;
-- 보이는 중인 팝업. 순서는 관리 사이트 popup.js의 popList와 같다(정한 순서, 새로 만든 것은 맨 앞)
create or replace function public.shop_live_popups(p_notices jsonb, p_set jsonb)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'style', case when p_set->>'style' in ('slide', 'corner') then p_set->>'style' else 'row' end,
    'hide', case when p_set->>'hide' = 'week' then 'week' else 'day' end,
    'list', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b->>'id', 'name', coalesce(b->>'title', ''), 'kind', case when p->>'kind' = 'text' then 'text' else 'img' end,
        'photo', case when p->>'photo' ~ '^notice/[0-9A-Za-z_-]+\.jpg$' then p->>'photo' else '' end,
        'photoM', case when p->>'photoM' ~ '^notice/[0-9A-Za-z_-]+\.jpg$' then p->>'photoM' else '' end,
        'r', case when p->>'r' ~ '^\d{1,2}(\.\d{1,3})?$' then (p->>'r')::numeric else 0.8 end,
        'rM', case when p->>'rM' ~ '^\d{1,2}(\.\d{1,3})?$' then (p->>'rM')::numeric else 0.8 end,
        'text', coalesce(p->>'text', ''), 'tone', coalesce(p->>'tone', ''), 'btn', coalesce(p->>'btn', ''),
        'link', case when p->>'link' = 'self' then case when coalesce(b->>'list', '') <> 'N' then 'notice:' || (b->>'id') else '' end else coalesce(p->>'link', '') end,
        'size', coalesce(p->>'size', ''), 'dev', coalesce(p->>'dev', '')
      ) order by k, b->>'from' desc, n desc)
      from (select b, n, b->'popup' as p, coalesce((select min(o) from jsonb_array_elements_text(case when jsonb_typeof(p_set->'order') = 'array' then p_set->'order' else '[]'::jsonb end)
                with ordinality t(id, o) where id = b->>'id'), 0) as k
            from jsonb_array_elements(case when jsonb_typeof(p_notices) = 'array' then p_notices else '[]'::jsonb end) with ordinality t(b, n)) x
      where b->>'on' = 'Y' and b->>'pop' = 'Y' and jsonb_typeof(p) = 'object'
        and (p->>'kind' = 'text' or p->>'photo' ~ '^notice/[0-9A-Za-z_-]+\.jpg$')
        and b->>'from' <= to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD')
        and (coalesce(b->>'to', '') = '' or b->>'to' >= to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD'))), '[]'::jsonb))
$$;
-- 팝업 설정(보이는 방식 등)도 미리 뽑아 둔 것에 함께 담는다
create or replace function public.shop_live_info(p_shop jsonb)
returns jsonb language sql immutable set search_path = ''
as $$ select jsonb_build_object('chat', case when p_shop->>'chat' like 'https://open.kakao.com/%' then p_shop->>'chat' else '' end, 'biz', coalesce(p_shop->>'biz', ''),
  'popup', coalesce(p_shop->'popup', '{}'::jsonb)) $$;
-- 첫 화면을 여는 데 필요한 것을 한 번에(11번의 함수에 popups를 더한 것)
create or replace function public.shop_home()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.shop_cache_ok() then
    return (select jsonb_build_object('chat', list->'chat', 'biz', list->'biz', 'ver', ver, 'home', home, 'best', best, 'banners', banners, 'notices', public.shop_live_notices(notices),
              'popups', public.shop_live_popups(notices, list->'popup'))
            from public.shop_cache where k = 'main');
  end if;
  return (select (public.shop_live_info(s) - 'popup') || jsonb_build_object('home', null, 'banners', public.shop_live_banners(s), 'notices', public.shop_live_notices(s->'notices'),
              'popups', public.shop_live_popups(s->'notices', s->'popup'))
          from (select data->'settings'->'shop' as s from public.app_data where id = 'main') t);
end $$;
revoke execute on function public.shop_live_notices(jsonb), public.shop_live_popups(jsonb, jsonb), public.shop_live_info(jsonb), public.shop_home() from public, anon, authenticated;
grant execute on function public.shop_home() to anon, authenticated;
-- 미리 뽑아 둔 것(원래 자료가 아님)을 비우고 새로 뽑는다
delete from public.shop_cache;
select public.shop_cache_fill();
commit;
notify pgrst, 'reload schema';
select '팝업 설정 완료' as 결과;
