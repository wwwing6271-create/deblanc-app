-- =====================================================================
-- DEBLANC 고객용 사이트 · 공지사항 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(데이터를 지우거나 바꾸지 않음). 4_고객용사이트_설정.sql을 먼저 실행해 두어야 합니다.
--
--   shop_notices : 관리 사이트에서 '보이기'로 두었고 오늘(한국 시간)이 기간 안인 공지만, 최근 것부터 내보냅니다.
-- 대표 이미지는 품목 사진과 같은 보관함(item-photos)의 notice 폴더에 올라갑니다. 새 보관함은 만들지 않습니다.
-- =====================================================================
create or replace function public.shop_notices()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b->>'id', 'title', coalesce(b->>'title', ''), 'body', coalesce(b->>'body', ''),
      'photo', case when b->>'photo' ~ '^notice/[0-9A-Za-z_-]+\.jpg$' then b->>'photo' else '' end,
      'top', b->>'top' = 'Y', 'date', b->>'from'
    ) order by b->>'from' desc, n desc), '[]'::jsonb)
  from public.app_data a,
    jsonb_array_elements(case when jsonb_typeof(a.data->'settings'->'shop'->'notices') = 'array' then a.data->'settings'->'shop'->'notices' else '[]'::jsonb end) with ordinality t(b, n)
  where a.id = 'main' and b->>'on' = 'Y'
    and b->>'from' <= to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD')
    and (coalesce(b->>'to', '') = '' or b->>'to' >= to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD'))
$$;
revoke execute on function public.shop_notices() from public, anon, authenticated;
grant execute on function public.shop_notices() to anon, authenticated;

notify pgrst, 'reload schema';
select '공지 설정 완료' as 결과;
