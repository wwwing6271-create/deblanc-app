/* DEBLANC 고객용 사이트. 서버(Supabase)의 공개 함수와, 본인 주문만 새로 조회하는 서버 기능만 부른다. 정의는 setup/4_고객용사이트_설정.sql, 하트는 setup/5_하트_설정.sql, 배너는 setup/6_배너_설정.sql, 베스트는 setup/7_베스트_설정.sql, 공지는 setup/8_공지_설정.sql, 빠른 목록은 setup/9_빠른목록_설정.sql, 첫 화면 한 번에 받기는 setup/11_속도_설정.sql, 문의 기록은 setup/14_문의기록_설정.sql */
{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function rpc(fn,args={}){
  if(window.SHOP_MOCK)return window.SHOP_MOCK(fn,args);
  const r=await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`,{method:'POST',headers:{'Content-Type':'application/json',apikey:CONFIG.SUPABASE_KEY},body:JSON.stringify(args)});
  if(!r.ok)throw new Error(r.status);
  return r.json();
}
const photo=p=>/^data:image\//.test(p)?p:`${CONFIG.SUPABASE_URL}/storage/v1/object/public/item-photos/${p.split('/').map(encodeURIComponent).join('/')}`;
const small=p=>photo(p.replace(/_t\.jpg$/,'_s.jpg')); // 작은 사진이 함께 올라간 것만 작은 사진을 쓴다(관리 사이트 items.js와 같은 규칙)
const mid=p=>photo(p.replace(/_2k_t\.jpg$/,'_2k_m.jpg')); // 목록과 상품 창에는 중간 사진, 확대할 때만 큰 사진
/* 목록 카드에는 카드 크기의 가벼운 사진. 예전에 올려 아직 없는 품목은 아래 error에서 중간 사진으로 바꾼다.
   없는 사진을 물어보느라 늦지 않게, 두 번 없다고 나오면 하루 동안 예전 사진은 바로 중간 사진을 쓴다(파일 이름 앞부분이 올린 때다) */
const CARD_FROM=Date.UTC(2026,11,27,15); // 12/28 0시(한국)부터 올린 것은 카드 사진이 반드시 있다
let NOCARD=0;try{NOCARD=Date.now()-localStorage.getItem('dbl_nocard')<864e5?2:0}catch(e){}
const isOld=p=>!(parseInt((p.split('/').pop()||'').slice(0,8),36)>=CARD_FROM);
const tiny=p=>NOCARD>1&&isOld(p)?mid(p):photo(p.replace(/_2k_t\.jpg$/,'_2k_c.jpg'));
const kind=c=>/지갑/.test(c)?'wallet':/신발|슈즈/.test(c)?'shoe':/액세서리|스카프|의류/.test(c)?'scarf':/백팩/.test(c)?'pack':'flap';
const pic=(p,cat,alt='',back='')=>p?`<img src="${esc(mid(p))}" data-full="${esc(photo(p))}" alt="${esc(alt)}" ${back?`fetchpriority="high" style="background:url(&quot;${esc(back)}&quot;) center/cover"`:'loading="lazy"'}>`:art(kind(cat||''),'#bfae95');
const cardPic=(p,cat,alt='')=>p?`<img src="${esc(tiny(p))}" data-mid="${esc(mid(p))}" data-full="${esc(photo(p))}" alt="${esc(alt)}" loading="lazy">`:pic(p,cat,alt);

const ico=(d,x='')=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${x}<path d="${d}"/></svg>`;
const SHARE=ico('M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V20h14v-7.5'); // 공유하기
const LENS=ico('M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6','<circle cx="10.5" cy="10.5" r="7"/>');

/* ---------- 하트 ----------
   누른 사람은 이 브라우저에 만든 임의의 번호로만 구분한다. 서버 설정 전이거나 불러오지 못하면 하트를 보이지 않는다. */
const HEART='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 20.3C7.2 16.6 3.2 13.2 3.2 9a4.7 4.7 0 0 1 8.8-2.3A4.7 4.7 0 0 1 20.8 9c0 4.2-4 7.6-8.8 11.3z"/></svg>';
let LIKE=null,VISITOR='';const LIKING=new Set();
try{VISITOR=localStorage.getItem('dbl_visitor')||''}catch(e){}
async function loadLikes(){
  try{const r=await rpc('shop_likes',{p_visitor:VISITOR||null});LIKE={n:r.counts,mine:new Set(r.mine)};drawSorts();hearts()}catch(e){if(F.sort==='like'&&!LIKE){F.sort='new';drawSorts()}}
  if(F.sort==='like'&&CAT)find(); // 새로고침처럼 하트보다 목록이 먼저 온 경우
}
const heartBtn=p=>`<button class="hrt" data-like="${esc(p.id)}" hidden></button>`;
function hearts(root=document){ // 화면에 있는 하트 버튼을 지금 숫자로 맞춘다
  if(!LIKE)return;
  root.querySelectorAll('[data-like]').forEach(b=>{
    const id=b.dataset.like,n=LIKE.n[id]||0,name=itemOf(id)?.name||'';
    b.hidden=false;b.setAttribute('aria-pressed',LIKE.mine.has(id));b.setAttribute('aria-label',`${name} 하트${n?` ${n}개`:''}`);
    b.innerHTML=HEART+(n?`<span>${n.toLocaleString('ko-KR')}</span>`:'');
  });
}
async function like(id){
  if(LIKING.has(id))return;LIKING.add(id);
  visitor();
  const on=!LIKE.mine.has(id),was=LIKE.n[id]||0;
  const set=(o,n)=>{LIKE.mine[o?'add':'delete'](id);LIKE.n[id]=Math.max(0,n);hearts()};
  set(on,was+(on?1:-1)); // 먼저 화면에 보이고, 저장하지 못하면 되돌린다
  let r;try{r=await rpc('shop_like',{p_item:id,p_visitor:VISITOR,p_on:on})}catch(e){}
  if(r?.ok)set(on,r.n);else{set(!on,was);say(r?.reason==='locked'?'하트를 너무 많이 눌렀어요. 나중에 다시 눌러 주세요.':'하트를 저장하지 못했어요. 잠시 후 다시 눌러 주세요.')}
  LIKING.delete(id);
}
let SAY_T=0;
function say(t){const el=$('#say');el.textContent=t;el.hidden=false;el.hidePopover?.();el.showPopover?.();clearTimeout(SAY_T);SAY_T=setTimeout(()=>{el.hidePopover?.();el.hidden=true},3500)}

/* ---------- 물품 찾기 ---------- */
let CAT=null,LOADERR=false,BEST=[]; // BEST: 베스트로 지정한 품목 번호(보여줄 순서)
const BI=brandIndex(DEFAULT_BRANDS); // '디올'로 찾아도 DIOR 제품이 나오게
const F={q:'',cat:'전체',sub:'',brand:'',sort:'new',page:1,key:'',all:false}; // all: 첫 화면(베스트와 새 제품만) 대신 전체 목록을 보는 중
const ROWS=10; // 한 쪽에 보이는 줄 수. 한 줄의 개수는 style.css의 --cols
const cols=()=>+getComputedStyle($('#list')).getPropertyValue('--cols')||6;
/* 목록에는 상품마다 대표 사진 하나만 받는다(나머지 사진은 상품을 열 때 photosOf가 받는다). 서버 설정(setup/9) 전이면 예전처럼 전부 받는다 */
const getList=()=>rpc('shop_list').catch(e=>{if(e.message!=='404')throw e;return rpc('shop_catalog')});
/* 지난번에 받은 목록을 이 브라우저에 두었다가 바로 보여주고, 그 사이 새 목록을 받아 바꾼다 */
const KEEP='dbl_list';
function keptList(){if(window.SHOP_MOCK)return null;try{const c=JSON.parse(localStorage.getItem(KEEP));return Array.isArray(c?.items)?c:null}catch(e){return null}}
let BYID=new Map();
const itemOf=id=>BYID.get(id);
const num=n=>n.toLocaleString('ko-KR');
/* 품목명 끝의 괄호 숫자("티셔츠(1)")는 관리용이라 고객에게 보이지 않게 뺀다. 관리 사이트 items.js의 cutTail과 같은 규칙 */
const cutTail=s=>{s=String(s??'').trim();return s.replace(/(?:\s*[(（]\s*\d+\s*[)）])+$/,'').trim()||s};
const cutNames=l=>l.map(p=>({...p,name:cutTail(p.name)})); // 받은 자료는 그대로 두고(지난 목록과 비교한다) 새로 만든다
const cutOrders=l=>l.map(o=>({...o,lines:cutNames(o.lines)}));
/* ---------- 같은 상품 묶기 ----------
   브랜드와 이름이 같은 상품은 한 칸으로 보이고, 상품 창에서 사진으로 옵션(색상 등)을 고른다. 관리 사이트 group.js와 같은 규칙(띄어쓰기, 대소문자 무시).
   하트, 담기, 문의 링크는 고른 옵션의 것이라 관리자가 어느 옵션인지 알 수 있다. */
let GROUPS=new Map(); // 묶음 이름 → 그 상품의 옵션들(최근 등록순)
const groupKey=p=>`${p.name.normalize('NFC').toLowerCase().replace(/\s+/g,'')}|${p.brand.toLowerCase()}`;
const optsOf=p=>GROUPS.get(p.key)||[p];
/* 목록에서 상품마다 맨 앞의 것 하나만 남긴다 */
const once=l=>{const s=new Set();return l.filter(p=>!s.has(p.key)&&s.add(p.key))};
/* 선택 칸을 새 목록으로 채운다. 손님이 고르던 값은 그대로 둔다 */
function fill(el,first,list){const was=el.value;el.innerHTML=first+list.map(b=>`<option value="${esc(b)}">${esc(b)}</option>`).join('');if(list.includes(was))el.value=was}
/* 상세분류 칸: 고른 분류에 상세분류가 있을 때만 보인다 */
const subsOf=cat=>[...new Set((CAT?.items||[]).filter(p=>p.category===cat).map(p=>p.sub).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
function fillSub(){const l=subsOf($('#cat').value);fill($('#sub'),'<option value="">모든 상세분류</option>',l);$('#sub').hidden=!l.length}
function setCatalog(c){
  const was=BYID;CAT=c={...c,items:cutNames(c.items)};BYID=new Map(c.items.map(p=>[p.id,p]));
  was.forEach((o,id)=>{const p=BYID.get(id);if(p&&o.photos.length>1&&o.photos.length===p.n&&o.photos[0]===p.photos[0])p.photos=o.photos}); // 이미 받은 사진 목록은 다시 받지 않는다
  GROUPS=new Map();c.items.forEach(p=>{p.key=groupKey(p);GROUPS.has(p.key)?GROUPS.get(p.key).push(p):GROUPS.set(p.key,[p])});
  fill($('#brand'),'<option value="">모든 브랜드</option>',[...new Set(c.part?c.part.brands.map(b=>b[0]):c.items.map(p=>p.brand))].filter(Boolean).sort());
  fill($('#cat'),'<option value="전체">모든 분류</option>',[...new Set(c.items.map(p=>p.category).filter(Boolean))]);
  fillSub();
  $('#biz').textContent=CAT.biz;$('#biz').hidden=!CAT.biz;
}
/* 첫 화면 자료(배너, 공지, 베스트, 브랜드마다 최근 상품)를 한 번에 받은 것. early.js가 먼저 불러 둔다.
   서버 설정(setup/11) 전이거나 받지 못하면 null이고, 그때는 예전처럼 하나씩 부른다 */
const HOME=(window.EARLY?.home||Promise.reject()).catch(()=>null);
/* 전체 목록은 첫 화면의 사진이 다 나온 뒤에 받는다. 손님이 먼저 찾기 시작하면 바로 받는다 */
let NEED=()=>{};
function quiet(){return new Promise(ok=>{
  NEED=ok;const end=Date.now()+4000;
  const look=()=>{const wait=[...document.querySelectorAll('#bn .on img,#best img,#fresh img')].some(i=>{const r=i.getBoundingClientRect();return!i.complete&&r.width&&r.top<innerHeight&&r.bottom>0&&r.left<innerWidth});
    if((!wait&&!$('#bn').classList.contains('wait'))||Date.now()>end)ok();else setTimeout(look,150)};
  setTimeout(look,300);
})}
async function loadCatalog(){
  LOADERR=false;
  const kept=CAT?null:keptList();if(kept)setCatalog(kept);
  find();land();
  const h=CAT&&!kept?null:await HOME;
  // 베스트는 없어도 되는 자료라 3초까지만 기다리고, 서버 설정 전이거나 불러오지 못하면 보이지 않는다
  const best=h?.best||Promise.race([rpc('shop_best'),new Promise((_,no)=>setTimeout(no,3000))]).catch(()=>[]);
  let same=!!kept&&!!h?.ver&&kept.ver===h.ver; // 목록이 지난번과 같으면 다시 받지 않는다
  if(same)Object.assign(CAT,{chat:h.chat,biz:h.biz});
  else if(!CAT&&h?.home){setCatalog({chat:h.chat,biz:h.biz,items:h.home.items,part:h.home});BEST=h.best||[];find();land()}
  if(CAT?.part&&isHome())await quiet();
  if(!same)try{
    const c=await getList(),t=JSON.stringify(c);
    same=!!kept&&t===JSON.stringify(kept);
    if(!same){setCatalog(c);if(!window.SHOP_MOCK)try{localStorage.setItem(KEEP,t)}catch(e){try{localStorage.removeItem(KEEP)}catch(x){}}}
  }catch(e){LOADERR=!CAT||!!CAT.part}
  land();
  BEST=await best;if(!Array.isArray(BEST))BEST=[];
  if(!same||BEST.length)find(); // 바뀐 것이 없으면 다시 그리지 않는다
  land();
}
const photoN=p=>p.n??p.photos.length;
/* 상품의 사진 전부. 한 번 받으면 다시 받지 않는다 */
const ASKED=new Map(); // 받는 중인 것은 함께 기다린다
function photosOf(p){
  if(photoN(p)<=p.photos.length)return Promise.resolve(p.photos);
  if(!ASKED.has(p.id))ASKED.set(p.id,rpc('shop_item',{p_id:p.id}).then(l=>{if(Array.isArray(l)&&l.length)p.photos=l;p.n=p.photos.length;return p.photos}).finally(()=>ASKED.delete(p.id)));
  return ASKED.get(p.id).then(l=>{p.photos=l;p.n=l.length;return l});
}
/* ---------- 사진 미리 받기 ----------
   누를 것 같은 상품과 다음에 볼 사진을 먼저 받아 두면 눌렀을 때 바로 나온다. 데이터 절약을 켠 손님에게는 하지 않는다. */
const AHEAD=new Set(),SAVER=!!navigator.connection?.saveData;
function ahead(p){if(!p||SAVER||window.SHOP_MOCK||AHEAD.has(p))return;AHEAD.add(p);const i=new Image();i.fetchPriority='low';i.src=mid(p)}
let HOVER_T=0;
document.addEventListener('pointerover',e=>{
  if(e.pointerType!=='mouse')return;clearTimeout(HOVER_T);
  const b=e.target.closest?.('[data-item],[data-opt],[data-ph]');if(!b)return;
  HOVER_T=setTimeout(()=>{ // 스쳐 지나가는 것은 받지 않는다
    if(b.dataset.ph!=null)return ahead($('#dlg')._p?.photos[+b.dataset.ph]);
    const p=itemOf(b.dataset.item||b.dataset.opt);if(p){ahead(p.photos[0]);photosOf(p).catch(()=>{})}
  },90);
});
document.addEventListener('pointerdown',e=>{const b=e.target.closest?.('[data-item],[data-opt]'),p=b&&itemOf(b.dataset.item||b.dataset.opt);if(p)photosOf(p).catch(()=>{})},{passive:true});
/* 정렬: 보던 화면은 그대로 두고 순서만 바꾼다. 브랜드별로 볼 때는 줄 안의 순서가 바뀐다. 좋아요순은 하트를 받은 뒤에만 보인다 */
const SORTS=[['new','최근 등록순'],['like','좋아요순'],['best','베스트순'],['name','이름순']];
function drawSorts(){
  const el=$('#sorts'),l=SORTS.filter(([k])=>k!=='like'||LIKE||F.sort==='like');
  if(el.children.length!==l.length)el.innerHTML=l.map(([k,t])=>`<button data-sort="${k}">${t}</button>`).join('');
  el.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sort===F.sort));
}
function sortItems(l){ // 받은 목록은 최근 등록순이고, 순위가 같으면 그 순서가 그대로 남는다
  if(F.sort==='name')l.sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  if(F.sort==='like')l.sort((a,b)=>(LIKE?.n[b.id]||0)-(LIKE?.n[a.id]||0));
  if(F.sort==='best'){const at=new Map(BEST.map((id,i)=>[id,i])),n=p=>at.get(p.id)??BEST.length;l.sort((a,b)=>n(a)-n(b))}
  return l;
}
drawSorts();
$('#brand').innerHTML='<option value="">모든 브랜드</option>';$('#cat').innerHTML='<option value="전체">모든 분류</option>';
/* 카드 사진 아래쪽에 다른 옵션의 작은 사진과 개수 */
const optMark=p=>{const o=optsOf(p);return o.length<2?'':`<span class="ops">${o.filter(x=>x!==p&&x.photos[0]).slice(0,3).map(x=>`<img src="${esc(small(x.photos[0]))}" data-full="${esc(photo(x.photos[0]))}" alt="" loading="lazy">`).join('')}<i>${num(o.length)}가지</i></span>`};
const card=p=>`<div class="item"><button class="open" data-item="${esc(p.id)}"><span class="pic">${cardPic(p.photos[0],p.category,p.name)}${p.photos[0]?'':'<span class="soon">사진 준비 중</span>'}${optMark(p)}</span><span class="br">${esc(p.brand)}</span><b>${esc(p.name)}</b><span class="pr">가격 문의</span></button>${heartBtn(p)}</div>`;
const showBest=bestRoll({el:$('#best'),ico,card,name:'베스트',head:of=>`<h2>${of?`<span>${esc(of)}</span> `:''}베스트</h2><p>DEBLANC이 고른 제품이에요.</p>`});
/* 쪽 번호: 10개씩 한 줄로 보인다. 10쪽에서 다음을 누르면 11~20이 나온다 */
function pager(at,n){
  if(n<2)return'';
  const from=Math.floor((at-1)/10)*10+1,size=Math.min(10,n-from+1);
  const go=(p,t,label)=>`<button data-page="${p}" aria-label="${label}" ${p<1||p>n?'disabled':''}>${t}</button>`;
  return`<nav class="pages" aria-label="제품 목록 쪽">${go(at-1,ico('M15 4l-8 8 8 8'),'이전 쪽')}<div style="--k:${size}">${Array.from({length:size},(_,i)=>from+i).map(p=>`<button data-page="${p}" aria-label="${p}쪽" ${p===at?'aria-current="page"':''}>${p}</button>`).join('')}</div>${go(at+1,ico('M9 4l8 8-8 8'),'다음 쪽')}</nav>`;
}
/* ---------- 첫 화면 ----------
   아무 조건 없이 들어오면 베스트 한 줄과, 브랜드마다 최근 제품 한 줄씩만 보인다. 나머지는 위의 검색으로 찾는다. */
const FRESH_N=20,ROLLS=new Map(); // 브랜드 한 줄의 제품 수, 브랜드 → 그 줄
const condKey=()=>JSON.stringify([F.q,F.cat,F.sub,F.brand,F.sort]);
const isHome=()=>!!CAT?.items.length&&!F.all&&!F.q.trim()&&F.cat==='전체'&&!F.brand&&F.page===1;
const picked=()=>!!(F.q.trim()||F.cat!=='전체'||F.brand); // 검색 조건을 고른 상태
const ROWSAY={new:'최근 등록 제품',like:'좋아요 많은 순',best:'베스트 먼저',name:'이름순'};
const rowNear=new IntersectionObserver(a=>a.forEach(e=>{if(e.isIntersecting){rowNear.unobserve(e.target);const r=[...ROLLS.values()].find(r=>r.el===e.target);r.on=true;drawRow(r)}}),{rootMargin:'500px 0px'});
function drawRow(r){r.show(r.items.slice(0,FRESH_N),r.brand+'|'+F.sort);hearts(r.el);bagMarks(r.el)}
/* 브랜드가 많아도 가볍게, 화면에 가까워진 줄만 그린다. 최근에 제품을 올린 브랜드가 위에 온다 */
function drawFresh(){
  const total=new Map(CAT.part?.brands||[]); // 아직 전체 목록을 받기 전이면 서버가 센 상품 수를 쓴다
  // 줄의 차례는 정렬과 관계없이 최근에 올린 브랜드부터이고, 줄 안의 제품만 고른 순서로 놓는다
  const m=new Map(CAT.items.map(p=>[p.brand||'',[]]));once(sortItems([...CAT.items])).forEach(p=>m.get(p.brand||'').push(p));
  if(m.has('')){const x=m.get('');m.delete('');m.set('',x)} // 브랜드를 적지 않은 제품은 맨 아래
  ROLLS.forEach((r,b)=>{if(!m.has(b)){rowNear.unobserve(r.el);r.el.remove();ROLLS.delete(b)}});
  let at=0;
  m.forEach((items,brand)=>{
    let r=ROLLS.get(brand);const name=brand||'그 밖의 제품';
    if(!r){
      const el=document.createElement('section');el.className='best';el.setAttribute('aria-label',`${name} 제품`);
      r={el,brand,items,n:0,on:false};ROLLS.set(brand,r);
      r.show=bestRoll({el,ico,card,name:`${name} 제품`,head:()=>`<h2>${esc(name)}</h2><p>${ROWSAY[F.sort]}</p>${brand&&r.n>1?`<button class="more" data-br="${esc(brand)}">${num(r.n)}개 모두 보기</button>`:''}`});
      rowNear.observe(el);
    }
    const was=r.n;r.items=items;r.n=total.get(brand)??items.length;
    if($('#fresh').children[at]!==r.el)$('#fresh').insertBefore(r.el,$('#fresh').children[at]||null);
    at++;
    if(r.on){drawRow(r);const b=r.el.querySelector('[data-br]');if(b&&was!==r.n)b.textContent=`${num(r.n)}개 모두 보기`}
  });
}
function drawHome(){
  $('#guide').innerHTML=`전체 <b>${num(CAT.part?.n??GROUPS.size)}개</b> 제품 중에서 찾아드려요.`;
  showBest(once(CAT.items.filter(p=>BEST.includes(p.id)).sort((a,b)=>BEST.indexOf(a.id)-BEST.indexOf(b.id))),'');
  $('#count').textContent='';$('#list').innerHTML='';
  F.size=cols()*ROWS;$('#fresh').hidden=false;drawFresh();hearts($('#best'));bagMarks();
}
const toHome=()=>Object.assign(F,{q:'',cat:'전체',sub:'',brand:'',sort:'new',page:1,all:false});
function find(){
  const part=!!CAT?.part&&!isHome();if(part)NEED(); // 첫 화면 것만 받은 상태에서 찾기 시작했다
  if(!CAT||part){showBest([],'');$('#fresh').hidden=$('#cnt').hidden=true;$('#count').textContent='';$('#list').innerHTML=`<div class="none"><p>${LOADERR?'제품을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.':'제품을 불러오는 중이에요.'}</p>${LOADERR?'<button class="btn line" id="reload">다시 불러오기</button>':''}</div>`;return}
  if(CAT.part&&F.sort!=='new')NEED(); // 첫 화면 것에는 브랜드마다 최근 제품만 있어, 다른 순서는 전체 목록이 와야 맞다
  const home=isHome();$('#vFind').classList.toggle('home',home);
  $('#listTop').textContent=home?'어떤 제품을 찾으세요?':'제품';$('#guide').hidden=!home;$('#cnt').hidden=home||!CAT.items.length;if(!home)$('#fresh').hidden=true;
  if(F.sub&&!subsOf(F.cat).includes(F.sub))F.sub=''; // 그 사이 없어진 상세분류면 분류 전체를 보인다
  // 검색 칸은 조건이 실제로 바뀌었을 때만 맞춘다. 손님이 고르는 중에 목록이 새로 와도 지워지지 않게
  const now=condKey();
  if(now!==F.shown){F.shown=now;$('#brand').value=F.brand;$('#cat').value=F.cat;fillSub();$('#sub').value=F.sub;$('#q').value=F.q}
  drawSorts();$('#look').hidden=!CAT.items.length;$('#goHome').hidden=!picked();
  document.querySelectorAll('#views button').forEach(b=>b.setAttribute('aria-pressed',!picked()&&(b.dataset.view==='brand')===home));
  if(home)return drawHome();
  const w=F.q.toLowerCase().split(/\s+/).filter(Boolean);
  const all=CAT.items.filter(p=>(F.cat==='전체'||p.category===F.cat)&&(!F.sub||p.sub===F.sub)&&(!F.brand||p.brand===F.brand)&&w.every(x=>`${brandText(p.brand,BI)} ${p.name} ${p.category} ${p.sub||''} ${p.desc}`.toLowerCase().includes(x)));
  const l=once(sortItems(all));
  const key=condKey();if(key!==F.key){F.key=key;F.page=1} // 조건이 바뀌면 첫 쪽부터
  const size=cols()*ROWS,n=Math.max(1,Math.ceil(l.length/size));F.page=Math.min(F.page,n);F.size=size;
  // 베스트: 고른 분류와 브랜드 안에서만. 글자로 찾을 때는 브랜드 이름으로 찾은 경우에만 보인다. 조건 없는 전체 보기, 둘째 쪽부터, 베스트순에서는 목록만
  const best=F.page>1||F.sort==='best'||!picked()?[]:once(all.filter(p=>BEST.includes(p.id)&&w.every(x=>brandText(p.brand,BI).toLowerCase().includes(x))).sort((a,b)=>BEST.indexOf(a.id)-BEST.indexOf(b.id)));
  const one=F.brand||(w.length&&new Set(best.map(p=>p.brand)).size===1?best[0].brand:'');
  showBest(best,one||F.sub||(F.cat==='전체'?'':F.cat));
  $('#count').textContent=CAT.items.length?`제품 ${l.length.toLocaleString('ko-KR')}개${n>1?` 중 ${((F.page-1)*size+1).toLocaleString('ko-KR')}~${Math.min(l.length,F.page*size).toLocaleString('ko-KR')}번째`:''}`:'';
  $('#list').innerHTML=l.length?`<div class="grid">${l.slice((F.page-1)*size,F.page*size).map(card).join('')}</div>${pager(F.page,n)}`
    :CAT.items.length?`<div class="none"><p>조건에 맞는 제품이 없어요. 찾으시는 제품을 알려주시면 확인해 드릴게요.</p><button class="btn line" id="reset">검색 조건 지우기</button></div>`
    :'<div class="none"><p>제품을 준비하고 있어요. 곧 이곳에서 보실 수 있어요.</p></div>';
  hearts();bagMarks();
}
/* 배너의 버튼: 제품 목록, 분류, 브랜드로 옮겨 간다. 내 주문 조회는 링크가 그대로 처리한다 */
function bannerGo(link){
  save();F.all=true;
  const[k,v]=[link.split(':')[0],link.slice(link.indexOf(':')+1)];
  F.sub='';if(k==='cat')Object.assign(F,{q:'',cat:v,brand:''});else if(k==='brand')Object.assign(F,{q:'',cat:'전체',brand:v});
  if(CAT&&!CAT.part){ // 그 사이 없어진 분류나 브랜드면 전체를 보인다
    if(!CAT.items.some(p=>p.category===F.cat))F.cat='전체';
    if(!CAT.items.some(p=>p.brand===F.brand))F.brand='';
  }
  find();push('#find');$('#listTop').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
}
/* 작은 사진 줄. 아직 못 받은 사진은 빈칸으로 자리를 잡아 두어 화면이 밀리지 않게 한다 */
const thumbs=p=>Array.from({length:photoN(p)},(_,i)=>{const x=p.photos[i];return x?`<button data-ph="${i}" aria-pressed="${i===($('#dlg')._i||0)}" aria-label="사진 ${i+1}"><img src="${esc(small(x))}" data-full="${esc(photo(x))}" alt="" loading="lazy" ${i>5?'fetchpriority="low"':''}></button>`:'<button disabled aria-hidden="true"></button>'}).join('');
/* 상품 창의 옵션 고르기. 누르면 사진, 하트, 문의 글이 그 옵션의 것으로 바뀐다 */
const optPick=p=>{const o=optsOf(p);return o.length<2?'':`<div class="opt" role="group" aria-label="옵션 고르기"><p><b>${num(o.length)}가지</b> 중에서 골라 주세요</p><div>${o.map((x,i)=>`<button data-opt="${esc(x.id)}" aria-pressed="${x===p}" aria-label="옵션 ${i+1}">${x.photos[0]?`<img src="${esc(small(x.photos[0]))}" data-full="${esc(photo(x.photos[0]))}" alt="" loading="lazy">`:art(kind(x.category||''),'#bfae95')}</button>`).join('')}</div></div>`};
function optGo(id){const at=$('#dlg').scrollTop,was=$('#dlg .opt>div').scrollTop;detail(id);put({...cur,w:cur.w.map(x=>x[0]==='dlg'?['dlg',id]:x)});$('#dlg').scrollTop=at;$('#dlg .opt>div').scrollTop=was;$('#dlg .opt [aria-pressed=true]').focus({preventScroll:true})}
function detail(id){
  const p=itemOf(id);if(!p)return;
  // 링크(/p/품목 번호)를 함께 보내면 카카오톡이 상품 이름과 사진을 미리보기로 붙인다. 그 주소는 shop/netlify/edge-functions/item.js가 답한다
  const text=`안녕하세요, ${fullName(p)} 문의드려요.\n${linkOf([p])}`;
  $('#dlg')._i=0;
  $('#dlg').innerHTML=`<div class="dt"><div class="pic"><div class="shot"><div id="big">${pic(p.photos[0],p.category,p.name,p.photos[0]&&tiny(p.photos[0]))}</div>${p.photos[0]?`<button id="mag" aria-label="사진 크게 보기" title="사진 크게 보기">${LENS}</button>`:''}</div>${p.photos[0]?'':'<span class="soon">사진 준비 중</span>'}${photoN(p)>1?`<div class="thumbs">${thumbs(p)}</div>`:''}</div>
  <div><span class="fine">${esc(p.brand)}</span><h2 id="dName">${esc(p.name)}</h2><div class="ph"><p class="big">가격 문의</p><div class="acts"><button class="shr" data-share="${esc(p.id)}">${SHARE}<span>공유하기</span></button>${heartBtn(p)}</div></div>${optPick(p)}${p.desc?`<p>${esc(p.desc)}</p>`:''}
  ${p.category?`<dl><dt>분류</dt><dd>${esc(p.category)}${p.sub?` &gt; ${esc(p.sub)}`:''}</dd></dl>`:''}
  <div class="askbox"><p class="fine">${CAT.chat?'버튼을 누르면 아래 글이 복사돼요. 카카오톡 채팅방에 붙여넣어 보내주세요.':'아래 글을 복사해 주문하시던 채널로 보내주세요.'}</p><p class="asktx" id="askTx">${esc(text)}</p></div>
  <button class="btn" id="copy">${CAT.chat?'이 상품 문의하기':'문의 글 복사하기'}</button>
  <button class="btn line" data-add="${esc(p.id)}"></button>
  <button class="btn line" id="close">닫기</button></div></div>`;
  $('#dlg')._p=p;hearts();bagMarks();if(!$('#dlg').open)$('#dlg').showModal();
  if(photoN(p)>p.photos.length)photosOf(p).catch(()=>{}).then(()=>{ // 받지 못하면 빈칸을 걷고 대표 사진만 보인다. 다시 열면 다시 받는다
    const t=$('#dlg .thumbs');if($('#dlg')._p!==p||!t)return;
    if(p.photos.length>1)t.innerHTML=thumbs(p);else t.remove();
    next(p,0);
  });else next(p,0);
}
const fullName=p=>[p.brand,p.name].filter(Boolean).join(' ');
const linkOf=l=>`${CONFIG.SITE}/p/${l.map(p=>encodeURIComponent(p.id)).join(',')}`;
/* 공유하기. 휴대폰은 카카오톡, 문자 등을 고르는 공유 창을 열고, 그 창이 없는 곳(PC, 다른 앱 안의 브라우저)에서는 링크를 복사한다.
   받는 앱이 이름과 사진을 링크 미리보기로 붙이므로 이름을 글로 또 보내지 않는다. 문의가 아니라서 문의 기록에는 세지 않는다 */
async function share(l){
  if(!l.length)return;
  const title=fullName(l[0])+(l.length>1?` 외 ${l.length-1}개`:''),url=linkOf(l);
  if(navigator.share&&matchMedia('(pointer:coarse)').matches)try{return await navigator.share({title,url})}catch(e){if(e.name==='AbortError')return} // 손님이 그냥 닫은 것
  const t=`${title}\n${url}`;
  if(await copyText(t))say('링크를 복사했어요. 카카오톡이나 문자에 붙여넣어 보내주세요.');else win('paste',[t,false,true]);
}
/* 문의 글을 복사한다. 인스타그램 같은 앱 안의 브라우저는 새 복사 기능이 막혀 있을 수 있어 예전 방식을 먼저 쓴다 */
async function copyText(t){
  const was=document.activeElement,a=document.createElement('textarea');
  a.value=t;a.readOnly=true;a.className='off';($('#dlg').open?$('#dlg'):$('#bag').open?$('#bag'):document.body).append(a);a.select();a.setSelectionRange(0,t.length);
  let ok=false;try{ok=document.execCommand('copy')}catch(e){}
  a.remove();was?.focus({preventScroll:true});
  if(!ok)try{await navigator.clipboard.writeText(t);ok=true}catch(e){}
  return ok;
}
/* 어떤 상품을 문의했는지 관리 사이트에서 볼 수 있게 남긴다(setup/14_문의기록_설정.sql). 빈 목록은 '목록에 없는 제품' 문의.
   서버 설정 전이거나 실패해도 문의는 그대로 되고, 손님에게 알리지 않는다 */
function visitor(){if(!VISITOR){VISITOR=crypto.randomUUID();try{localStorage.setItem('dbl_visitor',VISITOR)}catch(e){}}return VISITOR}
function asked(ids){try{rpc('shop_ask',{p_items:ids,p_visitor:visitor()}).catch(()=>{})}catch(e){}}
/* 오픈채팅은 글을 미리 채워서 열 수 없다. 그래서 채팅방을 열기 전에 붙여넣는 방법을 크게 보여준다 */
async function ask(t,ids){
  const copied=copyText(t);if(ids)asked(ids); // 복사는 누른 바로 그때 해야 한다
  const ok=await copied;
  if(!CAT?.chat&&ok)return say('문의 글을 복사했어요. 주문하시던 채널로 보내주세요.');
  win('paste',[t,ok]);
}
function pasteOpen([t,ok,shared]){ // shared: 문의가 아니라 공유할 링크
  const touch=matchMedia('(pointer:coarse)').matches;
  $('#paste').innerHTML=`<h2 id="psName">${ok?'문의 글을 복사했어요':'아래 글을 직접 복사해 주세요'}</h2>
  ${ok?'':`<p class="asktx">${esc(t)}</p>`}
  ${shared?'<p>글을 길게 눌러 복사한 뒤 카카오톡이나 문자에 붙여넣어 보내주세요.</p>':CAT?.chat?`<div class="chatpic" aria-hidden="true"><b>${touch?'붙여넣기':'Ctrl + V'}</b><span>메시지 입력</span></div>
  <ol class="steps"><li>아래 버튼으로 채팅방을 열어요.</li><li>${touch?'메시지 입력 칸을 <b>길게 눌러요.</b>':'메시지 입력 칸을 눌러요.'}</li><li>${touch?'<b>붙여넣기</b>를 누르고':'<b>Ctrl + V</b>로 붙여넣고'} 보내면 끝이에요.</li></ol>
  <a class="btn" id="chat" href="${esc(CAT.chat)}" target="_blank" rel="noopener">카카오톡 채팅방 열기</a>`:'<p>복사한 글을 주문하시던 채널로 보내주세요.</p>'}
  <button class="btn line" id="psClose">닫기</button>`;
  $('#paste').showModal();
}
/* ---------- 여러 상품 한 번에 문의하기 ----------
   담은 상품은 이 브라우저에만 둔다. 링크 하나(/p/번호,번호)에 모두 담아 보내면, 그 링크에서 담은 상품을 한꺼번에 볼 수 있다. */
const BAG_MAX=20;
let BAG=[],SENT=null; // SENT: 문의 글이나 공유받은 링크로 들어와 보는 상품들. 내가 담은 것과 섞지 않는다
try{BAG=JSON.parse(localStorage.getItem('dbl_ask'))||[]}catch(e){}
if(!Array.isArray(BAG))BAG=[];
const found=ids=>ids.map(itemOf).filter(Boolean); // 그 사이 공개를 끝낸 상품은 빠진다
function bagSet(l){BAG=l;try{localStorage.setItem('dbl_ask',JSON.stringify(l))}catch(e){}bagMarks()}
function bagToggle(id){
  const l=found(BAG).map(p=>p.id);
  if(l.includes(id))return bagSet(l.filter(x=>x!==id));
  if(l.length>=BAG_MAX)return say(`한 번에 ${BAG_MAX}개까지 담을 수 있어요.`);
  bagSet([...l,id]);say(`담았어요. 지금 ${l.length+1}개를 한 번에 문의할 수 있어요.`);
}
function bagMarks(root=document){ // 담기 버튼과 아래쪽 줄을 지금 담은 상품으로 맞춘다
  const l=found(BAG),has=new Set(l.map(p=>p.id));
  root.querySelectorAll('[data-add]').forEach(b=>{
    const on=has.has(b.dataset.add);
    b.setAttribute('aria-pressed',on);b.textContent=on?'담았어요 · 다시 누르면 빼기':'담아서 다른 상품과 함께 문의하기';
  });
  $('#bagBar').hidden=!l.length||location.hash==='#order';document.body.classList.toggle('bagged',!$('#bagBar').hidden);
  $('#bagN').textContent=`문의할 상품 ${l.length}개`;
  if($('#bag').open&&!SENT)bagDraw();
}
function bagDraw(){
  const l=found(SENT||BAG);
  $('#bag').innerHTML=`<h2 id="bgName">${SENT?'공유받은 상품':'문의할 상품'} <span class="num">${l.length}</span>개</h2>
  ${l.length?`<ul>${l.map(p=>`<li><button class="bi" data-item="${esc(p.id)}">${cardPic(p.photos[0],p.category)}<span><small>${esc(p.brand)}</small><b>${esc(p.name)}</b></span></button>${SENT?'':`<button class="zb" data-out="${esc(p.id)}" aria-label="${esc(p.name)} 빼기">${ico('M6 6l12 12M18 6L6 18')}</button>`}</li>`).join('')}</ul>`:'<p class="fine">담은 상품이 없어요. 상품을 누르고 들어가서 담아 주세요.</p>'}
  ${SENT&&l.length<SENT.length?`<p class="fine">지금은 볼 수 없는 상품 ${SENT.length-l.length}개는 빠졌어요.</p>`:''}
  ${!SENT&&l.length?`<button class="btn" id="bagAsk">${l.length>1?`${l.length}개 한 번에 문의하기`:'문의하기'}</button><button class="btn line shr" data-share="">${SHARE}<span>담은 상품 공유하기</span></button>`:''}
  <div class="two">${!SENT&&l.length?'<button class="btn line" id="bagClear">모두 빼기</button>':''}<button class="btn line" id="bagClose">${SENT?'닫기':'더 둘러보기'}</button></div>`;
}
function bagAsk(){
  const l=found(BAG),url=linkOf(l);
  ask(l.length>1?`안녕하세요, 상품 ${l.length}개 문의드려요.\n${l.map((p,i)=>`${i+1}. ${fullName(p)}`).join('\n')}\n${url}`:`안녕하세요, ${fullName(l[0])} 문의드려요.\n${url}`,l.map(p=>p.id));
}
/* 문의 글이나 공유받은 링크로 들어오면(#item/품목 번호, 여러 개면 쉼표로 이어짐) 그 상품 창이나 목록을 연다 */
function openLinked(){
  const m=/^#item\/(.+)$/.exec(location.hash);if(!m||!CAT||CAT.part)return;
  let ids=[];try{ids=[...new Set(decodeURIComponent(m[1]).split(',').filter(Boolean))].slice(0,BAG_MAX)}catch(e){}
  put(cur,'#find'); // 창을 닫고 새로고침했을 때 다시 열리지 않게
  if(document.querySelector('dialog[open]:not(.corner)'))return;
  if(!found(ids).length)return say('지금은 볼 수 없는 제품이에요. 다른 제품을 둘러봐 주세요.');
  if(ids.length<2)return win('dlg',ids[0]);
  win('bag',ids);
}
/* 지금 사진을 다 받은 뒤 다음 사진을 미리 받는다 */
function next(p,i){const m=$('#big img'),go=()=>{if($('#dlg')._p===p&&$('#dlg').open)ahead(p.photos[i+1])};if(!m)return;if(m.complete)go();else m.addEventListener('load',go,{once:true})}
function pick(i){ // 상세 화면의 큰 사진을 i번째로 바꾼다. 다 받을 때까지는 작은 사진을 늘려 보인다
  const p=$('#dlg')._p;$('#dlg')._i=i;$('#big').innerHTML=pic(p.photos[i],p.category,p.name,i?small(p.photos[i]):tiny(p.photos[0]));next(p,i);
  document.querySelectorAll('[data-ph]').forEach(x=>x.setAttribute('aria-pressed',+x.dataset.ph===i));
}

/* 카드 사진이 아직 없으면 중간 사진으로, 중간·작은 사진 파일도 없으면(백업에서 되살린 경우 등) 큰 사진으로 바꿔 보여준다 */
addEventListener('error',e=>{const i=e.target;if(!(i instanceof HTMLImageElement))return;const m=i.dataset.mid;delete i.dataset.mid;if(m&&i.src!==m){i.src=m;if(!NOCARD||NOCARD<2){NOCARD++;if(NOCARD>1)try{localStorage.setItem('dbl_nocard',Date.now())}catch(e){}}}else if(i.dataset.full&&i.src!==i.dataset.full)i.src=i.dataset.full},true);

/* ---------- 사진 크게 보기 ---------- */
const Z={p:null,i:0,on:false,moved:false}; // on: 한 번 더 확대한 상태
function zoomOpen(i){
  const p=$('#dlg')._p;if(!p?.photos.length)return;const many=p.photos.length>1;Object.assign(Z,{p,moved:false});
  $('#zoom').innerHTML=`<div class="zt"><p><b>${esc(p.name)}</b>${many?'<span id="zn" role="status"></span>':''}</p><button class="txtbtn" id="zk"></button><button class="zb" id="zx" aria-label="닫기">${ico('M5 5l14 14M19 5L5 19')}</button></div>
  <div class="zw"><div class="zv" id="zv"><img id="zi" alt="${esc(p.name)}" draggable="false"><p class="fine" id="ze" role="alert" hidden>사진을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p></div>${many?`<button class="zb prev" data-zs="-1" aria-label="이전 사진">${ico('M15 4l-8 8 8 8')}</button><button class="zb next" data-zs="1" aria-label="다음 사진">${ico('M9 4l8 8-8 8')}</button>`:''}</div>`;
  const im=$('#zi'),v=$('#zv');
  im.onload=()=>{im.style.visibility='';$('#zk').disabled=false;zoomFit()};
  im.onerror=()=>{const f=photo(Z.p.photos[Z.i]);if(im.src!==f){im.src=f;return}im.hidden=true;$('#ze').hidden=false};
  // 마우스로 끌어서 옮긴다. 손가락은 브라우저의 스크롤을 그대로 쓴다
  let d=null,t=null;
  v.onpointerdown=e=>{Z.moved=false;d=Z.on&&e.pointerType==='mouse'&&e.button===0?{x:e.clientX,y:e.clientY,l:v.scrollLeft,t:v.scrollTop}:null};
  v.onpointermove=e=>{if(!d)return;const x=e.clientX-d.x,y=e.clientY-d.y;if(!Z.moved&&Math.hypot(x,y)<5)return;if(!Z.moved){Z.moved=true;v.setPointerCapture(e.pointerId)}v.scrollLeft=d.l-x;v.scrollTop=d.t-y};
  v.onpointerup=v.onpointercancel=()=>d=null;
  // 확대하지 않았을 때 옆으로 밀면 다음 사진
  v.addEventListener('touchstart',e=>{t=!Z.on&&e.touches.length===1&&!((window.visualViewport?.scale||1)>1.01)?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
  v.addEventListener('touchend',e=>{if(!t)return;const x=e.changedTouches[0].clientX-t.x,y=e.changedTouches[0].clientY-t.y;t=null;if(Math.abs(x)>50&&Math.abs(x)>Math.abs(y)*1.5)zoomGo(x<0?1:-1)},{passive:true});
  $('#zoom').showModal();zoomShow(p.photos[i]?i:0);
}
function zoomShow(i){
  const im=$('#zi');Z.i=i;Z.on=false;
  im.hidden=false;im.style.visibility='hidden';$('#ze').hidden=true;$('#zk').disabled=true;$('#zk').textContent='더 크게';
  // 상품 창에서 이미 받은 중간 사진을 먼저 보이고, 큰 사진을 다 받으면 바꾼다
  const x=Z.p.photos[i],full=photo(x),big=new Image();
  im.src=mid(x);
  if(mid(x)!==full){big.onload=()=>{if($('#zi')===im&&Z.i===i&&!im.hidden)im.src=full};big.src=full}
  if($('#zn'))$('#zn').textContent=`${i+1} / ${Z.p.photos.length}`;
}
function zoomGo(n){const c=Z.p.photos.length;if(c>1){zoomShow((Z.i+n+c)%c);pick(Z.i)}}
/* 화면에 맞춘 크기, 또는 그 2배 이상(원본이 더 크면 원본 크기, 최대 4배). x, y는 누른 자리 */
function zoomFit(x,y){
  const im=$('#zi'),v=$('#zv');if(!im?.naturalWidth||!$('#zoom').open)return;
  const r=im.getBoundingClientRect(),b=v.getBoundingClientRect(),W=im.naturalWidth,H=im.naturalHeight;
  const px=x==null?.5:(x-r.left)/r.width,py=y==null?.5:(y-r.top)/r.height;
  v.classList.toggle('on',Z.on);
  const fit=Math.min(b.width/W,b.height/H),k=Z.on?fit*Math.min(4,Math.max(2,1/fit)):fit;
  im.style.width=Math.floor(W*k)+'px';im.style.height=Math.floor(H*k)+'px';
  $('#zk').textContent=Z.on?'원래 크기로':'더 크게';
  v.scrollLeft=px*W*k-(x==null?b.width/2:x-b.left);v.scrollTop=py*H*k-(y==null?b.height/2:y-b.top);
}
const zoomToggle=(x,y)=>{Z.on=!Z.on;zoomFit(x,y)};
addEventListener('resize',()=>zoomFit());
$('#zoom').addEventListener('keydown',e=>{const n={ArrowLeft:-1,ArrowRight:1}[e.key];if(n&&!Z.on){e.preventDefault();zoomGo(n)}});

/* ---------- 내 주문 조회 ---------- */
let RES=null,SEL=0,BUSY=false,LIVE='',LIVE_T=0;
const today=()=>{const d=new Date();return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const D8=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)?new Date(s+'T00:00:00'):null;
const md=d=>`${d.getMonth()+1}월 ${d.getDate()}일`,wk=d=>'일월화수목금토'[d.getDay()]+'요일';
const stamp=s=>{const n=String(s||'').replace(/\D/g,'');return n.length>=8?`${+n.slice(4,6)}.${+n.slice(6,8)}${n.length>=12?` ${n.slice(8,10)}:${n.slice(10,12)}`:''}`:''};
/* 세관 용어 풀이 */
const EASY=[[/보류/,'세관에서 추가로 확인하고 있어요'],[/입항|하선|하기/,'국내에 도착했어요'],[/수입신고\s*수리|통관목록\s*심사완료/,'통관이 승인됐어요'],[/반출/,'세관 창고에서 나왔어요'],[/반입/,'세관 창고에 도착했어요'],[/검사/,'세관에서 물건을 확인하고 있어요'],[/수입신고|심사/,'세관에서 서류를 확인하고 있어요']];
const easy=s=>EASY.find(([r])=>r.test(s))?.[1]||'';
/* 관리 화면의 진행상황과 통관·택배 내역을 합쳐 고객에게 보일 단계를 정한다 */
function view(o){
  const c=o.clear,ct=`${c.status} ${c.progress}`,dom=o.domestic,ev=o.track.events;
  const cDone=c.found&&/수입신고\s*수리|통관목록\s*심사완료|반출완료/.test(ct),hold=c.found&&!cDone&&/보류|검사|취하|각하/.test(ct);
  // 관리 화면이 아직 '발송 완료'로 저장되지 않았어도 택배가 국내에서 움직이면 배송 중으로 보인다(관리 화면 shipping.js의 shipStage와 같은 기준)
  const moved=ev.some(e=>e.kind&&!/접수|통관|준비|예정|등록/.test(e.kind))&&(dom||cDone||!c.found&&!/EMS|DHL|UPS|FEDEX/i.test(o.courier));
  let st;
  if(o.type==='delivered'||o.track.complete)st=6;
  else if(o.type==='shipped')st=!dom&&c.found&&!cDone?3:dom||cDone||ev.length?5:2; // 해외에서 바로 보낸 송장은 통관 전까지 '오는 중'
  else if(moved)st=5;
  else if(o.type==='ready')st=4;
  else if(!dom&&(c.found||/통관/.test(o.status)))st=cDone?4:3;
  else st=/배송/.test(o.status)?2:/발주|확보|매입/.test(o.status)?1:0;
  const due=D8(o.expected||o.promised),was=D8(o.promised),t=today();
  const late=st<6&&due&&was&&due>was,over=st<6&&due&&(o.expected||o.promised)<t,isToday=(o.expected||o.promised)===t;
  let h=[o.status&&o.status!=='주문접수'?`${o.status} 단계예요`:'주문을 확인했어요',dom?'상품을 확보하고 있어요':'현지에서 상품을 확보하고 있어요',dom?'물건이 이동하고 있어요':'해외에서 오고 있어요',hold?'세관에서 추가로 확인하고 있어요':'통관 심사를 받고 있어요','국내에서 발송을 준비하고 있어요','고객님께 가고 있어요','배송이 완료됐어요'][st];
  let s=[o.desc,o.desc,'물건이 현지를 출발해 국내로 오고 있어요.',hold?'세관 확인이 끝나면 배송이 이어져요. 필요한 서류가 있으면 따로 연락드려요.':'물건이 국내에 도착해 세관에서 확인하고 있어요. 심사가 끝나면 바로 배송이 이어져요.',cDone&&o.type!=='ready'?'통관을 마치고 배송을 준비하고 있어요.':o.desc,'택배사가 물건을 배송하고 있어요.','받아보신 제품에 궁금한 점이 있으면 편하게 문의해 주세요.'][st]||'';
  if(st===2&&dom)s=o.desc;
  if(st===5&&/배송출발|배달출발|배달중/.test((ev[0]?.kind||'').replace(/\s/g,''))){h='배송 기사님이 출발했어요';s='곧 받아보실 수 있어요.'}
  if(over){s=`도착 예정일이 지나 새 일정을 확인하고 있어요. ${s}`}
  else if(late){if(st<5)h='예정보다 늦어지고 있어요';s=`도착 예정일이 바뀌었어요. ${s} 기다리시게 해 죄송합니다.`}
  return{st,h,s,due,was:late?was:null,late:late||over,isToday,cDone,hold,dom};
}
const lineName=o=>{const l=o.lines;return l.length?l[0].name+(l.length>1?` 외 ${l.length-1}건`:''):'주문'};
const log=a=>`<ol class="log">${a.map(([t,b,s])=>`<li><time>${esc(t)}</time><i></i><div><b>${esc(b)}</b>${s?`<small>${esc(s)}</small>`:''}</div></li>`).join('')}</ol>`;
function order(){
  $('#ask').hidden=!!RES;$('#res').hidden=!RES;$('#goBtn').disabled=BUSY;$('#goBtn').textContent=BUSY?'찾고 있어요':'조회하기';
  if(!RES)return;
  const o=RES.orders[SEL],v=view(o),done=v.st===6,c=o.clear,doneAt=done&&o.track.complete?stamp(o.track.events[0]?.at).split(' ')[0]:'';
  const eta=done?(doneAt?`<span>받으신 날</span><strong>${doneAt.replace('.','월 ')}일</strong>`:''):v.due?`<span>도착 예정${v.was?` · 처음 안내 <s>${md(v.was)}</s>`:''}</span><strong>${v.isToday?'오늘, ':''}${md(v.due)} ${wk(v.due)}</strong>`:'<span>도착 예정</span><strong>일정 확인 중</strong>';
  const cEv=c.events.map(e=>[stamp(e.at),e.step||'',easy(e.step||'')]),tEv=o.track.events.map(e=>[stamp(e.at),e.kind||'',e.where||'']);
  const cs=v.cDone||done?'통관 완료':v.hold?'확인 중':v.st===3?'심사 중':c.found?'진행 중':v.st>3?'통관 완료':'시작 전';
  const ts=done?'배송 완료':tEv.length||v.st===5?'배송 중':'시작 전';
  const stops=v.dom?[['DEBLANC',v.st<5?STEP[v.st]:'출발했어요'],['고객님',done?'도착했어요':v.st===5?'가는 중':'도착 전']]
    :[['현지',v.st<2?STEP[v.st]:'출발했어요'],['세관',v.st<3?'도착 전':v.st===3?'심사 중':'통과했어요'],['고객님',done?'도착했어요':v.st===5?'가는 중':'도착 전']];
  $('#res').innerHTML=`<div class="wrap"><div class="who"><h2>${esc(RES.name)} 님의 주문</h2><button class="btn line" id="again">다른 이름으로 조회</button></div>
  <div class="orders" role="group" aria-label="주문 선택">${RES.orders.map((x,i)=>{const w=view(x);return`<button data-o="${i}" aria-pressed="${i===SEL}">${pic(x.lines[0]?.photo,x.lines[0]?.category)}<span><b>${esc(lineName(x))}</b><small>${STEP[w.st]}${w.late?' · 지연':''}</small></span></button>`}).join('')}</div></div>
  <div class="trip"><div class="wrap"><div class="top"><div><h1>${esc(v.h)}</h1><p class="sub">${esc(v.s)}</p></div><div class="eta">${eta}</div></div>
  <div class="scene">${scene(v.st,v.dom)}<ul class="stops">${stops.map(([a,b],i)=>`<li style="left:${i?60:0}%"><b>${a}</b>${esc(b)}</li>`).join('')}</ul></div></div></div>
  <div class="wrap"><p class="fine ctop" id="live" role="status">${esc(LIVE)}</p><div class="fine">주문번호 ${esc(o.no)} · ${o.lines.map(l=>esc([l.brand,l.name].filter(Boolean).join(' '))+(l.qty>1?` ${+l.qty}개`:'')).join(', ')}</div></div>
  <div class="wrap logs">${v.dom?'':`<section><div class="hd"><h3>통관 조회</h3><span class="tag ${cs==='통관 완료'?'ok':cs==='시작 전'?'wait':''}">${cs}</span></div>${cEv.length?log(cEv):`<p class="empty">${cs==='통관 완료'?'통관을 마쳤어요.':cs==='심사 중'?'세관 진행 내역이 확인되면 여기에 표시돼요.':'물건이 국내에 도착하면 세관 진행 내역이 여기에 표시돼요.'}</p>`}${c.checked&&c.found?`<p class="fine ctop">${esc(c.checked)} 확인</p>`:''}</section>`}
  <section><div class="hd"><h3>배송 조회</h3><span class="tag ${done?'ok':ts==='시작 전'?'wait':''}">${ts}</span></div>${tEv.length?log(tEv):`<p class="empty">${done?'배송을 마쳤어요.':v.st===5?'택배사에 접수됐어요.':'택배사가 물건을 받으면 이동 내역이 여기에 표시돼요.'}</p>`}
  <p class="fine ctop">${tEv.length&&o.track.checked?esc(o.track.checked)+' 확인. ':''}${/^https:\/\//.test(o.url)?`<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.courier||'택배사')}에서 실시간으로 보기</a>`:''}</p></section></div>`;
}
/* 저장된 상태를 먼저 보여주고, 택배사·관세청에서 새로 받아 화면을 바꾼다. 열어 두면 10분마다 다시 확인한다. */
async function live(token){
  if(!token||RES?.token!==token)return;
  const say=t=>{LIVE=t;const el=$('#live');if(el)el.textContent=t};
  say('택배사와 세관에서 최신 상태를 확인하고 있어요');
  let note='최신 상태예요';
  try{
    if(window.SHOP_MOCK)await window.SHOP_MOCK('refresh');
    else{
      const r=await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/${CONFIG.FN}`,{method:'POST',headers:{'Content-Type':'application/json','x-shop':'1',apikey:CONFIG.SUPABASE_KEY},body:JSON.stringify({token})});
      if(r.status===403){if(RES?.token===token)say('');return} // 2시간이 지나면 다시 조회해야 한다
      if(!r.ok)throw 0;
      const n=await rpc('shop_result',{p_token:token});
      if(RES?.token===token&&n.ok&&n.orders){const no=RES.orders[SEL]?.no;RES.orders=cutOrders(n.orders);SEL=Math.max(0,n.orders.findIndex(o=>o.no===no));
        const f=document.activeElement?.dataset?.o;LIVE='';order();if(f!=null)document.querySelector(`[data-o="${SEL}"]`)?.focus({preventScroll:true})}
    }
  }catch(e){note='지금은 새로 확인하지 못해 마지막으로 확인한 상태를 보여드려요'}
  if(RES?.token!==token)return;
  say(note);clearTimeout(LIVE_T);
  LIVE_T=setTimeout(function again(){document.hidden?LIVE_T=setTimeout(again,60000):live(token)},600000);
}
const err=t=>{$('#err').textContent=t;$('#err').hidden=!t};
$('#f').addEventListener('submit',async e=>{
  e.preventDefault();if(BUSY)return;
  const n=$('#nm').value.trim(),p=$('#ph').value.replace(/\D/g,'');
  if(!n||p.length<9)return err('이름과 휴대전화번호를 모두 입력해 주세요.');
  err('');BUSY=true;order();
  let r;try{r=await rpc('shop_lookup',{p_name:n,p_phone:p})}catch(x){r=null}
  BUSY=false;
  if(r?.ok){save();RES={...r,orders:cutOrders(r.orders)};SEL=0;LIVE='';order();
    if(viewOf()==='order'){if(cur.w.length)put({...cur,r:1});else push(location.hash,2);scrollTo(0,0)} // 뒤로 가면 입력 화면으로
    live(r.token);return}
  order();
  err(!r?'조회하지 못했어요. 잠시 후 다시 시도해 주세요.':r.reason==='locked'?'여러 번 맞지 않아 잠시 조회를 막았어요. 10분 뒤에 다시 시도해 주세요.':r.reason==='input'?'이름과 휴대전화번호를 다시 확인해 주세요.':'입력하신 정보와 맞는 주문이 없어요. 주문하실 때 알려주신 이름과 번호인지 확인해 주세요.');
});
$('#ph').addEventListener('input',e=>{const n=e.target.value.replace(/\D/g,'').slice(0,11);e.target.value=n.length>7?`${n.slice(0,3)}-${n.slice(3,-4)}-${n.slice(-4)}`:n.length>3?`${n.slice(0,3)}-${n.slice(3)}`:n});

/* ---------- 뒤로 가기 ----------
   화면을 옮기거나 창을 열 때마다 브라우저 방문 기록을 한 칸씩 쌓아, 휴대폰의 뒤로 가기가 바로 전 화면으로 돌아가게 한다.
   한 칸(cur)에 담는 것: f 검색 조건과 쪽, y 스크롤 위치, w 열린 창들([이름, 값]을 연 순서로), r 주문 조회 결과(0 입력 화면, 1 결과, 2 입력 화면에서 바로 넘어온 결과)
   쓰는 순서: 바꾸기 전에 save(), 바꾼 뒤에 push(). 창은 win()으로 연다. 창을 닫으면 쌓은 칸도 저절로 걷는다. */
let AFTER=null; // 창을 닫느라 한 칸 돌아온 다음에 할 일
const viewOf=(h=location.hash)=>h==='#order'?'order':/^#notice(\/|$)/.test(h)?'notice':'find';
const cond=()=>({q:F.q,cat:F.cat,sub:F.sub,brand:F.brand,sort:F.sort,page:F.page,all:F.all}),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const WIN={
  dlg:detail,
  bag:ids=>{SENT=ids;bagDraw();$('#bag').showModal()},
  paste:pasteOpen,zoom:zoomOpen,
  privacy:()=>$('#privacy').showModal(),
  pop:()=>POP.show()
};
let cur={f:cond(),y:0,w:[],r:0},LEAVING=false,WANT=0; // WANT: 새로고침한 뒤 돌아갈 스크롤 위치
let SEEN=location.hash; // cur의 주소
function put(s,h){cur=s;try{history.replaceState(s,'',h)}catch(e){}SEEN=location.hash}
const save=()=>put({...cur,f:cond(),y:Math.round(scrollY)});
function add(s,h){try{history.pushState(s,'',h);cur=s;SEEN=location.hash}catch(e){if(h&&h!==location.hash)location.hash=h}}
function push(h,r=0){ // 보이는 것이 그대로면 쌓지 않는다
  WANT=0;const f=cond();
  if((location.hash||'#find')===h&&same(f,cur.f)&&r===cur.r)return;
  add({f,y:0,w:[],r},h);
}
const opened=()=>{const i=cur.w.findIndex(([k])=>!$('#'+k).open);return i<0?cur.w:cur.w.slice(0,i)};
function win(k,v){
  if($('#'+k).open)return;
  save();const w=opened();WIN[k](v);
  if($('#'+k).open)add({...cur,w:[...w,[k,v]]});
}
/* 창들을 w와 같게 맞춘다. 이미 맞는 창은 건드리지 않는다 */
function wins(w,now=opened()){
  let i=0;while(i<now.length&&i<w.length&&same(now[i],w[i]))i++;
  now.slice(i).reverse().forEach(([k])=>$('#'+k).close());
  if(CAT)for(const[k,v]of w.slice(i)){WIN[k]?.(v);if(!$('#'+k)?.open)break} // 그 사이 없어진 상품이면 거기까지만
}
/* 닫기 버튼, 바깥 누르기, Esc, 휴대폰의 뒤로 가기 중 무엇으로 닫혀도 여기로 온다 */
Object.keys(WIN).forEach(k=>$('#'+k).addEventListener('close',()=>{
  const n=cur.w.length-opened().length;if(!n||LEAVING||!cur.w.some(x=>x[0]===k))return;
  LEAVING=true;history.go(-n);
}));
function askAgain(){RES=null;clearTimeout(LIVE_T);$('#nm').value=$('#ph').value='';err('');order();$('#nm').focus()}
function setCond(f){
  Object.assign(F,{sub:''},f);F.key=condKey();
}
addEventListener('popstate',e=>{
  LEAVING=false;WANT=0;
  const was=cur,now=opened(),from=SEEN,s=e.state?.f?e.state:{f:cond(),y:0,w:[],r:0}; // 주소를 직접 바꿔 들어온 칸에는 기록이 없다
  const moved=(from||'#find')!==(location.hash||'#find'),list=!same(s.f,cond());
  put(s);
  wins(s.w,now);
  if(list){setCond(s.f);find()}
  if(moved)route();
  if(viewOf()==='order'){
    const back=!moved&&was.r&&!s.r;
    if(back)askAgain();else if(!!s.r!==!!RES)put({...cur,r:RES?1:0});
  }
  if(moved||list||was.r!==s.r)scrollTo(0,s.y);
  openLinked();
  const f=AFTER;AFTER=null;f?.();
});
let SAVE_T=0;
addEventListener('scroll',()=>{clearTimeout(SAVE_T);SAVE_T=setTimeout(()=>{if(!WANT&&!LEAVING)save()},300)},{passive:true});
['wheel','touchstart','keydown'].forEach(t=>addEventListener(t,()=>WANT=0,{passive:true}));
/* 새로고침하면 보던 조건과 자리로 돌아간다 */
function start(){
  try{history.scrollRestoration='manual'}catch(e){}
  const s=history.state;
  if(!s?.f)return put(cur);
  setCond(s.f);WANT=viewOf()==='find'?s.y:0;put({...s,r:0});
}
function land(){if(!WANT||!CAT)return;const y=WANT;scrollTo(0,y);if(Math.abs(scrollY-y)<2)WANT=0}

/* ---------- 공통 ---------- */
/* [검색]이나 엔터를 눌러야 찾는다. 조건 없이 누르면 전체 목록을 보인다 */
const readForm=()=>Object.assign(F,{brand:$('#brand').value,cat:$('#cat').value||'전체',sub:$('#sub').value,q:$('#q').value.trim(),page:1,all:true});
$('#sf').addEventListener('submit',e=>{
  e.preventDefault(); // 목록이 아직 안 왔으면 조건을 적어 두었다가 오는 대로 보인다
  save();readForm();
  document.activeElement?.id==='q'&&$('#q').blur(); // 휴대폰 자판을 내려 결과가 보이게
  find();push('#find');toList();
});
$('#cat').addEventListener('change',()=>{$('#sub').value='';fillSub()});
/* 목록을 내려 보던 중이면 따라다니는 줄 바로 아래에 목록의 처음이 오게 한다 */
function toList(){
  const bar=$('.tools').offsetHeight||$('.find').offsetHeight,y=($('#best').hidden?$('#cnt'):$('#best')).getBoundingClientRect().top-bar-8;
  if(y<0)scrollBy(0,y);
}
/* 화면 폭이 바뀌어 한 줄의 개수가 달라지면, 보던 제품이 있는 쪽으로 다시 나눈다 */
addEventListener('resize',()=>{const s=cols()*ROWS;if(CAT&&F.size&&s!==F.size){F.page=Math.floor((F.page-1)*F.size/s)+1;find()}});
document.addEventListener('click',e=>{
  if(e.target===$('#dlg'))return $('#dlg').close();
  if(e.target===$('#bag'))return $('#bag').close();
  if(e.target===$('#paste'))return $('#paste').close();
  if(e.target===$('#privacy'))return $('#privacy').close();
  if(e.target===$('#zoom'))return $('#zoom').close();
  if(e.target.closest('#zv')){if(Z.moved)Z.moved=false;else if(e.target.id==='zi')zoomToggle(e.clientX,e.clientY);else $('#zoom').close();return}
  if(e.target.matches('#big img'))return win('zoom',$('#dlg')._i);
  const b=e.target.closest('button,a');if(!b)return;const d=b.dataset;
  const h=b.getAttribute('href');
  if(h?.[0]==='#'){ // 사이트 안의 링크
    if(e.ctrlKey||e.metaKey||e.shiftKey)return;
    e.preventDefault();save();if(h==='#find'){toHome();find()}
    push(h,h==='#order'&&RES?1:0);route();
  }
  else if(d.br!=null){save();F.brand=d.br;F.all=true;find();push('#find');$('#listTop').scrollIntoView()}
  else if(d.view!=null){save();Object.assign(F,{q:'',cat:'전체',sub:'',brand:'',page:1,all:d.view==='all'});find();push('#find');toList()}
  else if(d.sort!=null){const home=isHome();save();readForm();F.sort=d.sort;if(home&&!picked())F.all=false;find();push('#find');toList();$(`#sorts [data-sort=${d.sort}]`)?.focus({preventScroll:true})} // 골라 둔 브랜드와 분류도 함께 적용한다
  else if(b.id==='goHome'){save();toHome();find();push('#find');$('#listTop').scrollIntoView()}
  else if(d.page!=null){save();F.page=+d.page;find();push('#find');toList();$('.pages [aria-current]')?.focus({preventScroll:true})}
  else if(d.item!=null)win('dlg',d.item);
  else if(d.opt!=null)optGo(d.opt);
  else if(d.like!=null)like(d.like);
  else if(d.share!=null)share(found(d.share?[d.share]:BAG)); // 빈 값은 담은 상품 모두
  else if(d.add!=null)bagToggle(d.add);
  else if(d.out!=null){bagSet(BAG.filter(x=>x!==d.out));$('#bagAsk,#bagClose')?.focus()}
  else if(b.id==='bagOpen')win('bag',null);
  else if(b.id==='bagAsk')bagAsk();
  else if(b.id==='bagClear'){bagSet([]);$('#bag').close();say('담은 상품을 모두 뺐어요.')}
  else if(b.id==='bagClose')$('#bag').close();
  else if(d.ph!=null)pick(+d.ph);
  else if(b.id==='mag')win('zoom',$('#dlg')._i);
  else if(d.zs!=null)zoomGo(+d.zs);
  else if(b.id==='zk')zoomToggle();
  else if(b.id==='zx')$('#zoom').close();
  else if(d.o!=null){SEL=+d.o;order();document.querySelector(`[data-o="${SEL}"]`).focus({preventScroll:true})}
  else if(b.id==='askNew')ask('안녕하세요, 찾는 제품이 있어 문의드려요.\n브랜드: \n제품 이름: ',[]);
  else if(b.id==='reset'){save();Object.assign(F,{q:'',cat:'전체',sub:'',brand:''});F.all=true;find();push('#find')}
  else if(b.id==='reload')loadCatalog().then(()=>{openLinked();loadLikes()});
  else if(b.id==='again'){if(cur.r===2)history.back();else{put({...cur,r:0});askAgain()}}
  else if(b.id==='pvOpen')win('privacy',null);
  else if(b.id==='pvClose')$('#privacy').close();
  else if(b.id==='close')$('#dlg').close();
  else if(b.id==='copy')ask($('#askTx').textContent,[$('#dlg')._p.id]);
  else if(b.id==='psClose')$('#paste').close();
});
const drawNotice=notices({el:$('#vNotice'),strip:$('#strip'),load:()=>HOME.then(h=>h?.notices||rpc('shop_notices')),photo,esc,ico});
/* ---------- 이벤트 팝업 ----------
   첫 화면에 들어왔을 때 한 번. 상품 링크로 들어왔거나 손님이 벌써 다른 창을 열었으면 그 일을 막지 않게 띄우지 않는다.
   화면을 덮는 팝업은 다른 창처럼 win()으로 열어 뒤로 가기로 닫히고, 아래쪽 작은 창은 방문 기록에 넣지 않는다 */
const LINKED=/^#item\//.test(location.hash);let POPPED=false;
const POP=popups({el:$('#pop'),load:()=>HOME.then(h=>h?.popups||window.SHOP_MOCK?.('shop_popups')),photo,esc,ico,go:popGo});
function popTry(){POP.ready.then(()=>setTimeout(()=>{
  if(POPPED||LINKED||!POP.has()||LEAVING||viewOf()!=='find'||document.querySelector('dialog[open]'))return;
  POPPED=true;
  if(POP.corner()||cur.w.some(x=>x[0]==='pop'))POP.show();else win('pop',null); // 팝업을 띄운 채 새로고침했으면 이미 쌓인 칸을 그대로 쓴다
}))}
/* 팝업을 눌렀을 때. 카카오톡 문의는 팝업 위에 안내 창을 열고, 나머지는 팝업을 닫고 옮겨 간다 */
function popGo(p){
  const i=p.link.indexOf(':'),k=i<0?p.link:p.link.slice(0,i),v=i<0?'':p.link.slice(i+1);
  if(k==='ask')return ask(`안녕하세요, 사이트에서 본 "${p.name}" 문의드려요.\n`,null);
  const nav=h=>{save();push(h,h==='#order'&&RES?1:0);route()};
  const f=()=>{
    if(k==='order')nav('#order');
    else if(k==='notice')nav(v?'#notice/'+encodeURIComponent(v):'#notice');
    else if(k==='item'){put(cur,'#item/'+encodeURIComponent(v));NEED();openLinked()} // 목록을 아직 다 못 받았으면 받은 뒤에 열린다
    else bannerGo(p.link);
  };
  const stacked=cur.w.some(x=>x[0]==='pop');if(stacked)AFTER=f;
  $('#pop').close();if(!stacked)f();
}
function route(){const v=viewOf();$('#vFind').hidden=v!=='find';$('#vOrder').hidden=v!=='order';$('#vNotice').hidden=v!=='notice';if(v==='notice')drawNotice();
  if(v==='find')popTry();else if($('#pop').open&&POP.corner())$('#pop').close();
  document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));bagMarks();scrollTo(0,0)}
start();order();route();loadCatalog().then(()=>{wins(cur.w);openLinked();loadLikes()});
banner({el:$('#bn'),load:()=>HOME.then(h=>h?.banners||rpc('shop_banners')),photo,esc,ico,go:bannerGo});
}
