-- =====================================================================
-- DEBLANC 고객용 사이트 · 베스트 제품 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(데이터를 지우거나 바꾸지 않음). 4_고객용사이트_설정.sql을 먼저 실행해 두어야 합니다.
--
--   shop_best : 관리 사이트에서 '베스트'로 지정했고 고객에게 공개 중인 품목의 번호만, 최근에 지정한 것부터 내보냅니다.
-- =====================================================================
create or replace function public.shop_best()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(i->>'id' order by coalesce(i->>'bestAt', '') desc, i->>'name'), '[]'::jsonb)
  from public.app_data a, jsonb_array_elements(coalesce(a.data->'items', '[]'::jsonb)) i
  where a.id = 'main' and i->>'best' = 'Y'
    and i->>'pub' = 'Y' and coalesce(i->>'deleted', '') <> 'Y' and coalesce(i->>'sample', '') <> 'true' -- 공개 조건은 shop_catalog와 같다
$$;
revoke execute on function public.shop_best() from public, anon, authenticated;
grant execute on function public.shop_best() to anon, authenticated;

notify pgrst, 'reload schema';
select '베스트 설정 완료' as 결과;
