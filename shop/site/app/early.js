/* 화면을 그리는 파일들을 기다리지 않고, 첫 화면에 필요한 것부터 부른다. 결과는 shop.js가 받아 쓴다(EARLY.home).
   1) 배너, 공지, 첫 화면 상품을 한 번에(shop_home, 정의는 setup/10_속도_설정.sql)
   2) 지난번에 본 첫 배너의 사진
   3) 글꼴. 이것을 기다리느라 화면이 늦게 뜨지 않게 따로 붙인다 */
/* 배너 사진의 파일. 이름이 _b.jpg로 끝나는 것은 관리 사이트가 가벼운 사진을 함께 올린 것이다(관리 사이트 banner.js의 bannerSmall과 같은 규칙).
   휴대폰용 사진이 있으면 그것을(_m), 없으면 PC용 사진에서 휴대폰에 보일 부분만 잘라 둔 것을(_p위치) 쓴다 */
function bannerFile(b,phone){
  const cut=(p,t)=>p.replace(/_b\.jpg$/,`_b_${t}.jpg`);
  if(!phone)return innerWidth*devicePixelRatio>1600?b.photo:cut(b.photo,'m');
  if(b.photoM)return cut(b.photoM,'m');
  return b.title||b.sub||b.btn?cut(b.photo,'p'+bannerPos(b).x):cut(b.photo,'m');
}
/* pos는 '글 위치'와 '휴대폰에서 보일 부분(왼쪽 0 ~ 오른쪽 100)'을 띄어 쓴 값이다. 예: 'left 70'. 관리 사이트 banner.js의 bannerPos와 같은 규칙 */
function bannerPos(b){const[p,x]=String(b.pos||'').split(' '),mid=p==='center';return{mid,x:/^\d{1,3}$/.test(x)&&+x<=100?+x:mid?50:70}}
if(!window.NO_EARLY){ // 미리보기 파일(tools/)에서는 부르지 않는다
const EARLY=window.EARLY={};
const url=CONFIG.SUPABASE_URL;
EARLY.home=fetch(`${url}/rest/v1/rpc/shop_home`,{method:'POST',headers:{'Content-Type':'application/json',apikey:CONFIG.SUPABASE_KEY},body:'{}',priority:'high',signal:AbortSignal.timeout?.(10000)})
  .then(r=>{if(!r.ok)throw new Error(r.status);return r.json()});
EARLY.home.catch(()=>{});
try{
  const b=location.hash&&location.hash!=='#find'?null:JSON.parse(localStorage.getItem('dbl_banner'))?.[0];
  if(b?.photo){const l=document.createElement('link');l.rel='preload';l.as='image';l.fetchPriority='high';l.href=`${url}/storage/v1/object/public/item-photos/${bannerFile(b,innerWidth<=640)}`;document.head.append(l)}
}catch(e){}
/* 처음 온 손님에게는 첫 배너 사진을 먼저 보내고 글꼴을 받는다(그동안은 기기의 글꼴로 보인다). 받아 둔 적이 있으면 바로 쓴다 */
let done=false;
EARLY.fonts=()=>{
  if(done)return;done=true;
  for(const href of ['https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500&family=Noto+Serif+KR:wght@400;500&display=swap',
    // 화면에 나온 글자만 조각으로 받는 글꼴. 통째로 받는 글꼴(굵기마다 약 770KB)은 휴대폰에서 상품 사진을 늦춘다
    'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css']){
    const l=document.createElement('link');l.rel='stylesheet';l.href=href;document.head.append(l);
  }
  try{localStorage.setItem('dbl_font','1')}catch(e){}
};
let had='';try{had=localStorage.getItem('dbl_font')}catch(e){}
if(had||(location.hash&&location.hash!=='#find'))EARLY.fonts();else setTimeout(EARLY.fonts,2500);
}
