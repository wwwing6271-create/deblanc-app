-- =====================================================================
-- 처음 버전(1인용)으로 이미 설정한 경우에만, 딱 한 번 실행하세요.
-- 아직 데이터가 없을 때만 동작합니다(데이터가 있으면 아무것도 바꾸지 않고 멈춤).
-- 이 파일 실행 후 1_데이터베이스_설정.sql 을 다시 한 번 실행하세요.
-- =====================================================================
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='app_data' and column_name='owner') then
    if exists (select 1 from public.app_data) then
      raise exception '데이터가 이미 있어서 멈췄어요. Claude에게 알려주세요.';
    end if;
    drop table public.app_data cascade;
    drop table if exists public.app_data_history cascade;
    raise notice '1인용 테이블을 지웠어요. 이제 1_데이터베이스_설정.sql 을 실행하세요.';
  else
    raise notice '이미 공동사용 구조예요. 바꿀 것이 없어요.';
  end if;
end $$;
