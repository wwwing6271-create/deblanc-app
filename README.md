# DEBLANC 판매·납기 관리

- `site/` : 배포되는 웹앱 (Netlify가 이 폴더를 그대로 올림, `main` 브랜치에 올라오면 자동 배포)
- `setup/` : Supabase 데이터베이스 설정 SQL과 설정 방법 (배포되지 않음)

데이터와 로그인은 Supabase가 담당하고, 보안 규칙(RLS + 2단계 인증)은 `setup/1_데이터베이스_설정.sql`에 있습니다.
`site/app/js/config.js`의 키는 공개용(publishable) 키입니다. secret/service_role 키는 절대 넣지 마세요.
