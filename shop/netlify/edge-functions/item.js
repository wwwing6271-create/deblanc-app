/* 상품 링크(/p/품목 번호, 여러 개면 /p/번호,번호). 카카오톡이 읽을 상품 이름과 사진을 알려주고, 사람이 열면 그 상품 창으로 보낸다.
   고객에게 공개된 품목만 나오는 shop_list(설정 전이면 shop_catalog)만 부른다. 주소와 키는 shop/site/app/config.js와 같아야 한다(공개용 키). */
const DB='https://yvfxoaloakxlehzuvzui.supabase.co',KEY='sb_publishable_G-EbqfEIw9XXqWjPhRVLGw_pMi6qQjE';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cutTail=s=>{s=String(s??'').trim();return s.replace(/(?:\s*[(（]\s*\d+\s*[)）])+$/,'').trim()||s}; // 이름 끝의 괄호 숫자는 보이지 않게(shop.js와 같은 규칙)

export default async req=>{
  const url=new URL(req.url);
  let ids=[],l=[],failed=false;
  try{ids=[...new Set(decodeURIComponent(url.pathname.slice(3)).split(',').filter(Boolean))].slice(0,20)}catch(e){}
  try{
    const call=fn=>fetch(`${DB}/rest/v1/rpc/${fn}`,{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY},body:'{}',signal:AbortSignal.timeout(4000)});
    let r=await call('shop_list');if(r.status===404)r=await call('shop_catalog');
    if(!r.ok)throw 0;
    const {items}=await r.json();l=ids.map(id=>items.find(x=>x.id===id)).filter(Boolean);
  }catch(e){failed=true}
  const p=l[0],title=p?[p.brand,cutTail(p.name)].filter(Boolean).join(' ')+(l.length>1?` 외 ${l.length-1}개`:''):'DEBLANC';
  const photo=l.find(x=>x.photos?.[0])?.photos[0],img=photo?`${DB}/storage/v1/object/public/item-photos/${photo.replace(/_2k_t\.jpg$/,'_2k_m.jpg').split('/').map(encodeURIComponent).join('/')}`:'';
  const path=ids.map(encodeURIComponent).join(','),to='/#item/'+path;
  return new Response(`<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="DEBLANC">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${l.length>1?`DEBLANC에서 상품 ${l.length}개 보기`:'DEBLANC에서 자세히 보기'}">
<meta property="og:url" content="${esc(url.origin+'/p/'+path)}">${img?`\n<meta property="og:image" content="${esc(img)}">`:''}
<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${esc(to)}">
</head><body style="margin:0;padding:40px 20px;background:#f7f3ec;color:#26231f;font-family:sans-serif"><a href="${esc(to)}" style="color:inherit">상품 화면으로 가기</a></body></html>`,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':failed?'no-store':'public, max-age=0, s-maxage=300', // 공개를 끄거나 사진을 바꾸면 5분 안에 반영된다
    'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=63072000; includeSubDomains',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
  }});
};
export const config={path:'/p/*',cache:'manual'};
