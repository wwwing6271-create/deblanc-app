-- =====================================================================
-- DEBLANC 관리 사이트 · 저장 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(고객·수주·품목 자료를 지우거나 바꾸지 않음). 11번 설정을 먼저 실행해 두어야 합니다.
--
-- 왜 저장이 안 됐나: 서버는 한 번의 저장이 8초를 넘으면 중간에 취소합니다. 자료가 한 줄에 모두 들어 있어 품목이 많아질수록 저장이 오래 걸립니다.
-- 1) 저장 한 번에 55초까지 기다립니다(사이트는 60초까지 기다림).
-- 2) 자료를 더 빠른 방식(lz4)으로 압축합니다. 저장 시간의 대부분이 압축이었습니다. 이미 있는 이전 저장본은 그대로 읽힙니다.
-- 3) 새 품목만 더할 때 전체 품목을 하나씩 다시 맞추지 않고 바로 뒤에 붙입니다.
-- 마지막에 나오는 표는 저장 한 번에 걸린 시간입니다(재 보기만 하고 되돌립니다). 고객이나 품목 내용은 나오지 않습니다.
-- 주의: 11번 설정을 다시 실행하면 3)이 풀리므로 이 파일도 다시 실행하세요.
-- =====================================================================
create or replace function pg_temp.save_ms() returns numeric language plpgsql as $$
declare t timestamptz := clock_timestamp(); ms numeric;
begin
  begin
    update public.app_data set data = data || '{}'::jsonb, version = version + 1 where id = 'main';
    ms := round(extract(epoch from clock_timestamp() - t)::numeric, 2);
    raise exception 'undo' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null; end;
  return ms;
end $$;
select set_config('deblanc.before', pg_temp.save_ms()::text, false), set_config('deblanc.limit',
  coalesce((select split_part(x, '=', 2) from pg_db_role_setting s join pg_roles r on r.oid = s.setrole, unnest(s.setconfig) x
            where r.rolname = 'authenticated' and s.setdatabase = 0 and x like 'statement_timeout=%'), '없음'), false);

alter role authenticated set statement_timeout = '55s';
do $$ begin
  alter table public.app_data alter column data set compression lz4;
  alter table public.app_data_history alter column data set compression lz4;
  alter table public.shop_cache alter column list set compression lz4, alter column home set compression lz4;
exception when feature_not_supported then raise notice '빠른 압축은 건너뜀: %', sqlerrm; end $$;

-- 부르는 방법과 답은 11번 설정의 app_save와 같다
create or replace function public.app_save(p_version bigint, p_set jsonb, p_items jsonb default null)
returns jsonb language plpgsql volatile security invoker set search_path = ''
as $$
declare d jsonb; v_items jsonb; v_ids text[]; v_version bigint; v_at timestamptz;
begin
  if jsonb_typeof(p_set) is distinct from 'object' or p_set ? 'items' then raise exception 'bad set' using errcode = '22023'; end if;
  select data into d from public.app_data where id = 'main' and version = p_version for update;
  if not found then return jsonb_build_object('conflict', true); end if;
  if p_items is not null then
    select coalesce(array_agg(i->>'id'), '{}') into v_ids from jsonb_array_elements(p_items->'put') i;
    if p_items->'del' = '[]'::jsonb and not exists (select 1 from jsonb_array_elements(coalesce(d->'items', '[]'::jsonb)) i where i->>'id' = any(v_ids)) then
      v_items := coalesce(d->'items', '[]'::jsonb) || (p_items->'put'); -- 새 품목만 있을 때
    else
      with put as (select i, i->>'id' as id, o from jsonb_array_elements(p_items->'put') with ordinality t(i, o)),
      old as (select i, i->>'id' as id, o from jsonb_array_elements(coalesce(d->'items', '[]'::jsonb)) with ordinality t(i, o)),
      r as (
        select 0 as part, old.o, coalesce(put.i, old.i) as i from old left join put on put.id = old.id where not (p_items->'del') ? coalesce(old.id, '')
        union all
        select 1, put.o, put.i from put where not exists (select 1 from old where old.id = put.id)
      ) select coalesce(jsonb_agg(i order by part, o), '[]'::jsonb) into v_items from r;
    end if;
    if jsonb_array_length(v_items) is distinct from (p_items->>'n')::int then raise exception 'item count' using errcode = '22023'; end if;
    p_set := p_set || jsonb_build_object('items', v_items);
  end if;
  update public.app_data set data = d || p_set, version = p_version + 1, updated_by = (select auth.uid())
    where id = 'main' and version = p_version returning version, updated_at into v_version, v_at;
  if not found then return jsonb_build_object('conflict', true); end if;
  return jsonb_build_object('version', v_version, 'updated_at', v_at);
end $$;
revoke execute on function public.app_save(bigint, jsonb, jsonb) from public, anon;
grant execute on function public.app_save(bigint, jsonb, jsonb) to authenticated;
notify pgrst, 'reload config';
notify pgrst, 'reload schema';

select '저장 설정 완료' as 결과, current_setting('deblanc.before') as "바꾸기 전 저장(초)", pg_temp.save_ms() as "바꾼 뒤 저장(초)", current_setting('deblanc.limit') as "바꾸기 전 제한",
  pg_size_pretty(pg_column_size(a.data)::bigint) as "자료 크기", jsonb_array_length(a.data->'items') as "품목 수"
from public.app_data a where a.id = 'main';
