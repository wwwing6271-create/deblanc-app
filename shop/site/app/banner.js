/* 첫 화면 배너: 관리 사이트에서 올린 배너를 자동으로 넘긴다. 기본 배너는 '올린 배너가 없다'는 답을 받았을 때만 보인다.
   서버가 느리거나 답하지 않으면 지난번에 받은 배너를, 처음 온 손님에게는 빈 자리를 두고 기다렸다가 받은 배너를 보인다. */
const BASE_BANNERS=[
  {img:'app/img/b1.jpg',imgM:'app/img/b1m.jpg',title:'찾으시던 가방,\n여기서 만나보세요',sub:'브랜드나 제품 이름으로 찾아보실 수 있어요.',link:'list',btn:'제품 보기',tone:'dark'},
  {img:'app/img/b2.jpg',imgM:'app/img/b2m.jpg',title:'목록에 없는 제품도\n편하게 문의해 주세요',sub:'브랜드와 제품 이름을 알려주시면 확인해 드려요.',link:'',btn:'',tone:'light'},
  {img:'app/img/b3.jpg',imgM:'app/img/b3m.jpg',title:'주문하신 물건,\n지금 어디쯤일까요',sub:'배송과 통관 상태를 한 번에 보여드려요.',link:'order',btn:'내 주문 조회',tone:'dark'}
];
/* 배너마다 어느 사진 파일을 쓸지(bannerFile)와 글 위치(bannerPos)는 early.js에 있다 */
const BANNER_SEC=4; // 한 장을 보여주는 시간(초)
async function banner({el,load,photo,esc,ico,go}){
  const KEPT='dbl_banner',text=b=>b.title||b.sub||b.btn,phone=matchMedia('(max-width:640px)');
  let list=[],n=0,sl=[],dots=[],stop=null,drawn='';
  let at=0,off=matchMedia('(prefers-reduced-motion:reduce)').matches,hold=false,timer=0;
  const slide=(b,i)=>`<div class="sl ${b.tone==='light'?'light':'dark'} ${bannerPos(b).mid?'mid':''} ${b.photoM||!b.photo?'':'nomo'} ${text(b)?'':'plain'}" style="--x:${bannerPos(b).x}%" role="group" aria-label="${n}장 중 ${i+1}번째">
    <img ${i?'data-src':'src'}="${esc(phone.matches&&b.imgM||b.img)}" ${b.full?`data-full="${esc(phone.matches&&b.fullM||b.full)}"`:''} alt="${text(b)?'':esc(b.alt||'')}" ${i?'':'fetchpriority="high"'}>
    ${text(b)?`<div class="cap"><div>${b.title?`<h2>${esc(b.title).replace(/\n/g,' <br>')}</h2>`:''}${b.sub?`<p>${esc(b.sub)}</p>`:''}${b.link&&b.btn?(b.link==='order'?`<a class="go" href="#order">${esc(b.btn)}</a>`:`<button class="go" data-go="${esc(b.link)}">${esc(b.btn)}</button>`):''}</div></div>`:''}</div>`;
  const draw=rows=>{
    const t=JSON.stringify(rows);if(t===drawn)return;drawn=t;
    list=rows.length?rows.map(b=>({...b,img:photo(bannerFile(b,false)),imgM:photo(bannerFile(b,true)),full:photo(b.photo),fullM:b.photoM?photo(b.photoM):''})):BASE_BANNERS;n=list.length;
    el.innerHTML=`<div class="sls">${list.map(slide).join('')}</div>${n>1?`<button class="ar prev" data-bs="-1" aria-label="이전 배너">${ico('M15 4l-8 8 8 8')}</button><button class="ar next" data-bs="1" aria-label="다음 배너">${ico('M9 4l8 8-8 8')}</button>
      <div class="dots">${list.map((b,i)=>`<button data-b="${i}" aria-label="${i+1}번째 배너 보기"></button>`).join('')}<button class="stop" id="bnStop"></button></div>`:''}`;
    el.classList.remove('wait');el.hidden=false;
    sl=[...el.querySelectorAll('.sl')];dots=[...el.querySelectorAll('[data-b]')];stop=el.querySelector('#bnStop');
    mark();show(0);
  };
  const show=i=>{
    at=(i+n)%n;sl.forEach((s,k)=>{s.classList.toggle('on',k===at);s.inert=k!==at});
    dots.forEach((d,k)=>k===at?d.setAttribute('aria-current','true'):d.removeAttribute('aria-current'));
    el.classList.toggle('lit',list[at].tone==='light');
    ahead(sl[at].querySelector('img'),sl[(at+1)%n]?.querySelector('img'));
    run();
  };
  /* 처음에는 첫 사진만 받는다. 다음 사진은 지금 사진을 다 받은 뒤에 시작해 서로 늦추지 않고, 넘어갈 때는 비지 않게 한다 */
  const get=im=>{if(im?.dataset.src){im.src=im.dataset.src;delete im.dataset.src}};
  const ahead=(now,nx)=>{get(now);const go=()=>{window.EARLY?.fonts?.();setTimeout(()=>get(nx),900)};if(now.complete)go();else{now.addEventListener('load',go,{once:true});now.addEventListener('error',go,{once:true})}};
  const run=()=>{clearTimeout(timer);if(n>1&&!off&&!hold)timer=setTimeout(()=>document.hidden||!el.offsetParent||document.querySelector('dialog[open]')?run():show(at+1),BANNER_SEC*1000)};
  const mark=()=>{if(!stop)return;stop.setAttribute('aria-label',off?'배너 자동 넘김 켜기':'배너 자동 넘김 멈추기');stop.innerHTML=ico(off?'M8 5l11 7-11 7z':'M8 5v14M16 5v14')};
  el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
    if(d.b!=null)show(+d.b);else if(d.bs!=null)show(at+ +d.bs);else if(d.go!=null)go(d.go);else if(b===stop){off=!off;mark();run()}});
  // 마우스를 올리거나 키보드로 들어와 있는 동안은 넘기지 않는다
  const keep=v=>()=>{hold=v;run()};
  el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')keep(true)()});el.addEventListener('pointerleave',keep(false));
  el.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))keep(true)()});el.addEventListener('focusout',keep(false));
  let t=null;
  el.addEventListener('touchstart',e=>{t=e.touches.length===1?e.touches[0]:null},{passive:true});
  el.addEventListener('touchend',e=>{if(!t||n<2)return;const x=e.changedTouches[0].clientX-t.clientX,y=e.changedTouches[0].clientY-t.clientY;t=null;if(Math.abs(x)>40&&Math.abs(x)>Math.abs(y)*1.5)show(at+(x<0?1:-1))},{passive:true});
  phone.addEventListener('change',()=>{if(!drawn)return;const t=drawn;drawn='';draw(JSON.parse(t))}); // 화면을 돌려 폭이 바뀌면 알맞은 사진으로
  let kept=null;
  if(!window.SHOP_MOCK)try{kept=JSON.parse(localStorage.getItem(KEPT))}catch(e){}
  if(Array.isArray(kept)&&kept.length)draw(kept);else{el.classList.add('wait');el.hidden=false}
  for(const sec of [0,2,5,10]){
    if(sec)await new Promise(ok=>setTimeout(ok,sec*1000));
    let rows;try{rows=await Promise.race([load(),new Promise((_,no)=>setTimeout(no,15000))])}catch(e){continue} // 답이 없으면 다시 부른다
    if(!Array.isArray(rows))continue;
    draw(rows);
    if(!window.SHOP_MOCK)try{localStorage.setItem(KEPT,JSON.stringify(rows))}catch(e){}
    return;
  }
  if(!drawn){el.classList.remove('wait');el.hidden=true} // 끝내 받지 못하면 엉뚱한 배너 대신 자리를 비운다
}
