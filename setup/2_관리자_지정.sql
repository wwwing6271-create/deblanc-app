-- 관리자 계정을 Authentication > Users 에서 만든 뒤 실행하세요.
-- 아래 이메일을 실제 관리자 이메일로 바꾸고 [Run]. 관리자를 더 추가할 때도 이메일만 바꿔서 다시 실행하면 됩니다.
insert into public.admins (user_id)
select id from auth.users where email = '관리자이메일@example.com'
on conflict do nothing;

-- 확인: 등록된 관리자 목록
select u.email, a.created_at from public.admins a join auth.users u on u.id = a.user_id order by a.created_at;

-- (참고) 관리자에서 빼려면:
-- delete from public.admins where user_id = (select id from auth.users where email = '뺄이메일@example.com');
