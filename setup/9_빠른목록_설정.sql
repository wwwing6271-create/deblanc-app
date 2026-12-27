-- =====================================================================
-- DEBLANC 고객용 사이트 · 빠른 목록 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(데이터를 지우거나 바꾸지 않음). 4_고객용사이트_설정.sql을 먼저 실행해 두어야 합니다.
--
--   shop_list : 공개 품목 목록. shop_catalog와 같지만 사진은 대표 사진 하나와 장수(n)만 내보내 훨씬 가볍습니다.
--   shop_item : 공개 품목 하나의 사진 전부. 고객이 상품을 열 때만 부릅니다.
-- 공개 조건은 shop_catalog와 같습니다. 원가·공급처·메모는 내보내지 않습니다.
-- =====================================================================
create or replace function public.shop_list()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with d as materialized (select data->'items' as items, data->'settings'->'shop' as shop from public.app_data where id = 'main')
  select jsonb_build_object(
    'chat', coalesce((select case when shop->>'chat' like 'https://open.kakao.com/%' then shop->>'chat' end from d), ''),
    'biz', coalesce((select shop->>'biz' from d), ''),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', i->>'id', 'brand', coalesce(i->>'brand', ''), 'name', i->>'name',
          'category', coalesce(i->>'category', ''), 'desc', coalesce(i->>'pubDesc', ''),
          'photos', case when i->'photos'->>0 is null then '[]'::jsonb else jsonb_build_array(i->'photos'->0) end,
          'n', case when jsonb_typeof(i->'photos') = 'array' then jsonb_array_length(i->'photos') else 0 end)
        order by coalesce(i->>'pubAt', i->>'createdAt', '') desc, i->>'name')
      from d, jsonb_array_elements(coalesce(d.items, '[]'::jsonb)) i
      where i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true'
    ), '[]'::jsonb))
$$;

create or replace function public.shop_item(p_id text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select i->'photos' from public.app_data a, jsonb_array_elements(coalesce(a.data->'items', '[]'::jsonb)) i
    where a.id = 'main' and i->>'id' = p_id
      and i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true'
    limit 1), '[]'::jsonb)
$$;

revoke execute on function public.shop_list(), public.shop_item(text) from public, anon, authenticated;
grant execute on function public.shop_list(), public.shop_item(text) to anon, authenticated;

notify pgrst, 'reload schema';
select '빠른 목록 설정 완료' as 결과;
