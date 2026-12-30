-- =====================================================================
-- DEBLANC 관리 사이트 · 영구 삭제한 품목의 사진 파일 지우기 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다. 실행하는 것만으로는 사진이나 자료가 지워지지 않습니다.
--
--   관리자가 2단계 인증까지 마쳤을 때만 품목 사진을 지울 수 있게 합니다.
--   배너(banner)와 공지(notice) 폴더의 이미지는 지울 수 없습니다.
-- =====================================================================
drop policy if exists "item_photos_delete" on storage.objects;
create policy "item_photos_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'item-photos' and split_part(name, '/', 1) not in ('banner', 'notice')
    and (select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2');

select '사진 삭제 설정 완료' as 결과;
