/* Supabase 연결 정보 — 설정 방법은 setup/클라우드_설정방법.txt 참고
   - SUPABASE_URL: Project Settings > API 의 Project URL (https://xxxx.supabase.co)
   - SUPABASE_KEY: 같은 화면의 Publishable key (sb_publishable_...) 또는 anon public key
   이 두 값은 공개되어도 괜찮은 값입니다. 데이터는 서버의 보안 규칙(RLS)으로 보호됩니다.
   절대 service_role / secret 키를 여기에 넣지 마세요. */
const CONFIG={
  SUPABASE_URL:'https://yvfxoaloakxlehzuvzui.supabase.co',
  SUPABASE_KEY:'sb_publishable_G-EbqfEIw9XXqWjPhRVLGw_pMi6qQjE'
};
/* 고객용 사이트 주소. 왼쪽 메뉴 위의 '고객용 사이트' 버튼이 여기로 연결된다(비어 있으면 '준비 중'). */
const SHOP_URL='https://deblanc-crm.netlify.app';
