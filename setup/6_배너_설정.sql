-- =====================================================================
-- DEBLANC 고객용 사이트 · 첫 화면 배너 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(데이터를 지우거나 바꾸지 않음). 4_고객용사이트_설정.sql을 먼저 실행해 두어야 합니다.
--
--   shop_banners : 관리 사이트에서 '보이기'로 둔 배너의 사진 경로와 글만, 정한 순서대로 내보냅니다.
-- 사진은 품목 사진과 같은 보관함(item-photos)의 banner 폴더에 올라갑니다. 새 보관함은 만들지 않습니다.
-- =====================================================================
create or replace function public.shop_banners()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'photo', b->>'photo',
      'photoM', case when b->>'photoM' ~ '^banner/[0-9A-Za-z_-]+\.jpg$' then b->>'photoM' else '' end,
      'title', coalesce(b->>'title', ''), 'sub', coalesce(b->>'sub', ''), 'btn', coalesce(b->>'btn', ''),
      'link', coalesce(b->>'link', ''), 'pos', coalesce(b->>'pos', ''), 'tone', coalesce(b->>'tone', ''), 'alt', coalesce(b->>'alt', '')
    ) order by n), '[]'::jsonb)
  from public.app_data a,
    jsonb_array_elements(case when jsonb_typeof(a.data->'settings'->'shop'->'banners') = 'array' then a.data->'settings'->'shop'->'banners' else '[]'::jsonb end) with ordinality t(b, n)
  where a.id = 'main' and b->>'on' = 'Y' and b->>'photo' ~ '^banner/[0-9A-Za-z_-]+\.jpg$'
$$;
revoke execute on function public.shop_banners() from public, anon, authenticated;
grant execute on function public.shop_banners() to anon, authenticated;

notify pgrst, 'reload schema';
select '배너 설정 완료' as 결과;
