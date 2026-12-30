-- =====================================================================
-- DEBLANC 고객용 사이트 · 상세분류 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(고객·수주·품목 자료를 지우거나 바꾸지 않음). 11_속도_설정.sql을 먼저 실행해 두어야 합니다.
-- 하는 일: 고객용 상품 목록에 상세분류(sub)를 함께 내보내고, 미리 뽑아 둔 목록을 새로 뽑습니다.
-- 실행하기 전에는 고객용 사이트에 상세분류 칸이 나오지 않을 뿐, 나머지는 그대로 동작합니다.
-- =====================================================================
begin;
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
revoke execute on function public.shop_live_items(jsonb) from public, anon, authenticated;
-- 품목이 그대로면 다시 뽑지 않으므로, 뽑아 둔 목록(원래 자료가 아님)을 비우고 새로 뽑는다
delete from public.shop_cache;
select public.shop_cache_fill();
commit;
select '상세분류 설정 완료' as 결과;
