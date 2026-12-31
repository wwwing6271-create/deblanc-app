-- =====================================================================
-- DEBLANC 두 사이트 · 상품 문의 기록 설정
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 [Run]
-- 여러 번 실행해도 안전합니다(쌓인 기록과 고객·수주·품목 자료를 지우거나 바꾸지 않음). 5번과 11번 설정을 먼저 실행해 두어야 합니다.
--
--   shop_asks : 고객이 '문의하기'를 누른 기록(날짜, 상품 번호들). 같은 브라우저가 같은 날 같은 상품을 다시 누르면 한 번만 센다
--   shop_ask  : 고객용 사이트가 기록을 남기는 함수
--   ask_stats : 관리 사이트용 문의 기록(관리자 + 2단계 인증만)
-- 이름·연락처는 받지 않습니다. 하트와 같은 임의의 번호를 알아볼 수 없게 바꿔 보관합니다.
-- =====================================================================
create table if not exists public.shop_asks (
  id bigint generated always as identity primary key,
  day date not null default ((now() at time zone 'Asia/Seoul')::date), -- 한국 날짜
  at timestamptz not null default now(),
  visitor text not null,
  items text[] not null,       -- 비어 있으면 '목록에 없는 제품' 문의
  unique (day, visitor, items)
);
alter table public.shop_asks enable row level security;
alter table public.shop_asks force row level security;
revoke all on public.shop_asks from anon, authenticated;

create or replace function public.shop_ask(p_items text[], p_visitor uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_ip text := nullif(nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip', '');
  v_items text[]; k_ip text; v_new int;
begin
  if p_items is null or p_visitor is null or cardinality(p_items) > 20 then return jsonb_build_object('ok', false, 'reason', 'input'); end if;
  -- 고객에게 공개 중인 상품만 남긴다. 순서가 달라도 같은 문의로 보게 번호순으로 둔다
  select coalesce(array_agg(distinct x order by x), '{}') into v_items from public.shop_open_items() x where x = any(p_items);
  if cardinality(p_items) > 0 and cardinality(v_items) = 0 then return jsonb_build_object('ok', false, 'reason', 'item'); end if;
  if v_ip is not null then
    -- 한 곳에서 숫자를 부풀리지 못하게: 같은 인터넷 주소는 한 시간에 60번까지
    k_ip := 'q' || public.shop_hash(v_ip);
    perform pg_advisory_xact_lock(hashtextextended(k_ip, 0));
    delete from public.shop_attempts where at < now() - interval '1 day';
    if (select count(*) from public.shop_attempts where k = k_ip and at > now() - interval '1 hour') >= 60 then
      return jsonb_build_object('ok', false, 'reason', 'locked');
    end if;
  end if;
  insert into public.shop_asks(visitor, items) values (public.shop_hash(p_visitor::text), v_items) on conflict do nothing;
  get diagnostics v_new = row_count;
  if v_new > 0 and v_ip is not null then insert into public.shop_attempts(k) values (k_ip); end if;
  return jsonb_build_object('ok', true);
end $$;

-- since: 기록을 시작한 날. rows: d 날짜, t 시각, i 상품 번호들, v 이 기간 안에서만 쓰는 사람 번호
create or replace function public.ask_stats(p_from date default null, p_to date default null)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() or (auth.jwt() ->> 'aal') is distinct from 'aal2' then raise exception 'admin only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'since', (select min(day) from public.shop_asks),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'd', day, 't', to_char(at at time zone 'Asia/Seoul', 'HH24:MI'), 'i', to_jsonb(items), 'v', v) order by id desc)
      from (select *, dense_rank() over (order by visitor) as v from public.shop_asks
            where (p_from is null or day >= p_from) and (p_to is null or day <= p_to)) x), '[]'::jsonb));
end $$;

revoke execute on function public.shop_ask(text[], uuid), public.ask_stats(date, date) from public, anon, authenticated;
grant execute on function public.shop_ask(text[], uuid) to anon, authenticated;
grant execute on function public.ask_stats(date, date) to authenticated;

notify pgrst, 'reload schema';
select '문의 기록 설정 완료' as 결과;
