# DEBLANC 판매·납기 관리

- `site/` : 배포되는 웹앱 (Netlify가 이 폴더를 그대로 올림, `main` 브랜치에 올라오면 자동 배포)
- `shop/site/` : 고객용 사이트 (첫 화면 배너, 베스트 슬라이드, 물품 찾기, 내 주문 조회, 공지사항). 별도 Netlify 사이트로 올림(Base directory = `shop`)
- `shop/netlify/edge-functions/item.js` : 상품 링크(`/p/품목 번호`, 여러 개는 쉼표로 이음). 카카오톡 미리보기에 상품 이름과 사진이 나오게 한다. 고객용 사이트와 함께 자동 배포
- `tools/` : 고객용 사이트 미리보기 파일 만들기 (배포되지 않음)
- `setup/` : Supabase 데이터베이스 설정 SQL과 설정 방법 (배포되지 않음)

데이터와 로그인은 Supabase가 담당하고, 보안 규칙(RLS + 2단계 인증)은 `setup/1_데이터베이스_설정.sql`에 있습니다.
`site/app/js/config.js`의 키는 공개용(publishable) 키입니다. secret/service_role 키는 절대 넣지 마세요.

## 배포 참고
- 저장소는 공개(Public)로 둔다. Netlify 무료 요금제는 비공개 저장소에서 팀 멤버로 인식된 커밋만 빌드한다.
- 비밀 키(service_role/secret)는 절대 넣지 않는다. config.js의 publishable 키는 공개용이다.
