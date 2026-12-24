/* 공개용(publishable) 키만 둔다. 고객이 부를 수 있는 것은 shop_catalog, shop_lookup, shop_result 함수와 본인 주문 새로 조회(FN)뿐이다. */
const CONFIG={
  SUPABASE_URL:'https://yvfxoaloakxlehzuvzui.supabase.co',
  SUPABASE_KEY:'sb_publishable_G-EbqfEIw9XXqWjPhRVLGw_pMi6qQjE',
  FN:'rapid-task',
  SITE:'https://deblanc-crm.netlify.app' // 문의 글에 넣는 상품 링크의 앞부분. 주소를 바꾸면 여기도 고친다
};
