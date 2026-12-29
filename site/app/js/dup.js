/* ================= 중복 품목 찾기 =================
   사진이 같은 품목을 찾아 보여주고, 사람이 고른 것만 삭제 표시한다(복원 가능).
   - 품목 화면에서 조회한 목록이 있으면 그 안에서만 찾는다(DUP.ids). 조회 전이거나 전체를 고르면 등록된 품목 모두(ids가 null).
   - 비교 방식(DUP.all): 이름이 같은 품목끼리만 빠르게, 또는 이름이 달라도 모든 품목의 모든 사진을 서로.
   - 사진은 이 브라우저에서 작게 줄여 색을 비교한다. 다른 곳으로 보내지 않는다. 색만 다른 상품은 같은 사진으로 보지 않는다.
     줄인 결과는 이 브라우저(IndexedDB)에 적어 두어, 도중에 닫거나 다음에 다시 찾을 때 이어서 한다.
   - 지우는 품목의 수주는 남기는 품목으로 잇고, 공개·베스트·옵션 이름도 물려준다. 거의 같은 품목이면 남길 품목에 없는 사진도 옮긴다.
   - '중복 아님'으로 표시한 품목끼리는 다시 묻지 않는다(notDup: 상대 품목 번호). */
const DUP_N=24,DUP_SIG=new Map(); // 사진 경로 → {r:가로세로 비율, px:줄인 색(RGB)}. 못 읽은 사진은 넣지 않는다
const DUP_COMMON=30; // 이보다 많은 품목에 있는 사진은 사이즈표 같은 공용 사진으로 보고, 그것만으로는 중복으로 잇지 않는다
let DUP=null; // {run, ids:찾을 품목 번호, all, level:한 번에 체크하는 단계(0 확실한 것, 1 거의 같은 것까지, 2 한 장이라도 같은 것까지), cl:Map(사진→같은 사진 번호), sets:[{keep, ids, on:Set}], fail, none, common}

/* ---------- 줄인 색을 이 브라우저에 적어 두기. 안 되는 환경이면 그냥 매번 새로 읽는다 ---------- */
let DUP_DB=null;
const dupDb=()=>DUP_DB||=new Promise((ok,no)=>{const q=indexedDB.open('deblanc_dup',1);q.onupgradeneeded=()=>q.result.createObjectStore('sig',{autoIncrement:true});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}).catch(()=>null);
let DUP_READ=false,DUP_NEW=[];
async function dupRead(){
  if(DUP_READ)return;DUP_READ=true;const db=await dupDb();if(!db)return;
  await new Promise(done=>{const t=db.transaction('sig').objectStore('sig').openCursor(),size=DUP_N*DUP_N*3;
    t.onsuccess=()=>{const c=t.result;if(!c)return done();const v=c.value;v.p.forEach((p,i)=>DUP_SIG.set(p,{r:v.r[i],px:v.px.subarray(i*size,i*size+size)}));c.continue()};t.onerror=()=>done()});
}
async function dupWrite(){
  const list=DUP_NEW.splice(0);if(!list.length)return;const db=await dupDb();if(!db)return;
  const size=DUP_N*DUP_N*3,px=new Uint8Array(list.length*size);list.forEach((p,i)=>px.set(DUP_SIG.get(p).px,i*size));
  try{db.transaction('sig','readwrite').objectStore('sig').add({p:list,r:list.map(p=>DUP_SIG.get(p).r),px})}catch(e){}
}

async function dupImage(p){
  const url=thumbUrl(p);
  if(/^data:/.test(url)){const im=new Image();im.src=url;await im.decode();return im}
  const get=async cache=>{const r=await within(fetch(url,{cache}),30000,'사진을 읽지 못했어요');if(!r.ok)throw new Error('사진을 읽지 못했어요');return createImageBitmap(await r.blob())};
  return get('default').catch(()=>get('reload')); // 화면에 보이면서 저장된 사본은 비교에 못 쓰는 경우가 있다
}
async function dupSig(p){
  if(DUP_SIG.has(p))return DUP_SIG.get(p);
  try{
    const im=await dupImage(p),w=im.naturalWidth||im.width,h=im.naturalHeight||im.height;
    const draw=(src,n)=>{const c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,n,n);x.drawImage(src,0,0,n,n);return c};
    const d=draw(draw(im,DUP_N*4),DUP_N).getContext('2d').getImageData(0,0,DUP_N,DUP_N).data,px=new Uint8Array(DUP_N*DUP_N*3);im.close?.();
    for(let i=0,j=0;i<d.length;i+=4){px[j++]=d[i];px[j++]=d[i+1];px[j++]=d[i+2]}
    const s={r:w/h,px};DUP_SIG.set(p,s);if(!/^data:/.test(p)&&DUP_NEW.push(p)>=200)dupWrite();return s;
  }catch(e){return null}
}
/* 저장 크기나 화질이 달라 생기는 작은 차이만 허용한다. 한 군데라도 색이 뚜렷이 다르면 다른 사진이다. */
const DUP_AVG=3.3;
function dupSame(a,b,max=22,avg=DUP_AVG){
  if(!a||!b||Math.abs(a.r-b.r)>.02)return false;
  let sum=0;for(let i=0;i<a.px.length;i++){const d=Math.abs(a.px[i]-b.px[i]);if(d>max)return false;sum+=d}
  return sum/a.px.length<avg;
}
const dupAlike=(a,b)=>dupSame(a,b,60,10.6); // 사진을 옮겨 담을 때: 눈으로 보아 거의 같은 사진이 두 장 생기지 않게 넉넉하게 본다
/* 사진들에 번호를 붙인다. 같은 사진은 같은 번호. 사진이 10만 장이어도 되게, 전체 밝기가 비슷한 것끼리만 비교한다.
   평균 차이가 DUP_AVG보다 작은 두 사진은 전체 평균도 그 안에 있고, 네 구역·세 색의 평균 차이를 더해도 12배를 넘지 못한다. */
async function dupCluster(paths,run){
  const list=[...new Set(paths)],known=list.filter(p=>DUP_SIG.has(p)),n=known.length,half=DUP_N/2,per=half*half,out=new Map();
  const raw=known.map(p=>{const{px}=DUP_SIG.get(p),f=new Float32Array(13);
    for(let i=0,k=0;k<px.length;i++)for(let c=0;c<3;c++,k++)f[1+c+3*((i%DUP_N<half?0:1)+(i<DUP_N*half?0:2))]+=px[k]/per;
    for(let c=1;c<13;c++)f[0]+=f[c]/12;return f});
  const at=[...raw.keys()].sort((a,b)=>raw[a][0]-raw[b][0]),F=new Float32Array(n*13),S=at.map(i=>DUP_SIG.get(known[i])),up=Int32Array.from({length:n},(_,i)=>i);
  at.forEach((i,k)=>F.set(raw[i],k*13));
  const top=i=>{while(up[i]!==i){up[i]=up[up[i]];i=up[i]}return i};let t=performance.now();
  for(let i=0;i<n;i++){
    const a=i*13;
    next:for(let j=i+1;j<n&&F[j*13]-F[a]<=DUP_AVG;j++){const b=j*13;let d=0;
      for(let c=1;c<13;c++){d+=Math.abs(F[a+c]-F[b+c]);if(d>DUP_AVG*12)continue next}
      const x=top(i),y=top(j);if(x!==y&&dupSame(S[i],S[j]))up[y]=x}
    if(!(i&63)&&performance.now()-t>60){await dupRest();if(DUP?.run!==run)return null;t=performance.now()}
  }
  at.forEach((i,k)=>out.set(known[i],top(k)));let no=-1;list.forEach(p=>{if(!out.has(p))out.set(p,no--)}); // 못 읽은 사진은 아무것과도 같지 않다
  return out;
}
const dupRest=()=>new Promise(r=>setTimeout(r)); // 화면이 멈추지 않게
/* 두 품목에 함께 있는 사진 수(같은 사진이 두 번 있으면 짝을 지어 센다) */
function dupN(a,b){const left=new Map();b.photos.forEach(p=>{const c=DUP.cl.get(p);left.set(c,(left.get(c)||0)+1)});
  let n=0;a.photos.forEach(p=>{const c=DUP.cl.get(p),k=left.get(c);if(c!==undefined&&k){left.set(c,k-1);n++}});return n}
const dupBrand=(a,b)=>!a.brand||!b.brand||lc(nfc(a.brand))===lc(nfc(b.brand));
const dupNo=(a,b)=>!!(a.notDup?.includes(b.id)||b.notDup?.includes(a.id));
/* 같은 사진(공용 사진 제외)이 하나라도 있는 품목끼리 잇는다 → [품목 번호 묶음] */
function dupLink(items,photosOf,ok){
  const by=new Map(),box=new Map();DUP.common=0;
  items.forEach(i=>new Set(photosOf(i).map(p=>DUP.cl.get(p))).forEach(c=>{if(c===undefined||c<0)return;if(!by.has(c))by.set(c,[]);by.get(c).push(i)}));
  by.forEach(l=>{if(l.length<2)return;if(l.length>DUP_COMMON&&DUP.all){DUP.common++;return}
    for(let x=0;x<l.length;x++)for(let y=x+1;y<l.length;y++){const p=l[x],q=l[y];if(!ok(p,q)||dupNo(p,q))continue;
      const a=box.get(p.id)||[p.id],b=box.get(q.id)||[q.id];if(a===b&&a.length>1)continue;
      const[big,small]=a.length>=b.length?[a,b]:[b,a];big.push(...small);big.forEach(id=>{if(box.get(id)!==big)box.set(id,big)})}});
  return[...new Set(box.values())];
}
async function dupLoad(paths,run,label){
  await dupRead();const todo=[...new Set(paths)].filter(p=>!DUP_SIG.has(p));let at=0,done=0;const t0=Date.now(),nf=n=>n.toLocaleString('ko-KR');
  /* 남은 시간은 지금까지의 빠르기로 어림한다 */
  const left=()=>{if(done<50)return'';const m=Math.ceil((Date.now()-t0)/done*(todo.length-done)/60000);return m>1?` · 약 ${m}분 남음`:' · 1분 안에 끝나요'};
  const work=async()=>{while(at<todo.length&&DUP?.run===run){await dupSig(todo[at++]);done++;
    const el=$('#dupProg');if(el)el.innerHTML=`${label}<br>사진 ${nf(todo.length)}장 중 <b>${nf(done)}</b>장 확인${left()}`}};
  await Promise.all(Array.from({length:24},work));await dupWrite();
}
/* 품목이 1만 개가 넘어도 빠르게 찾게, 한 번 그리는 동안 쓰는 색인 */
let DUP_IX=null;
function dupIx(){
  if(!DUP_IX||DUP_IX.src!==DB.items||DUP_IX.n!==DB.items.length){
    const used=new Map();DB.orders.forEach(o=>{if(!isCancel(o))new Set(o.lines.map(l=>l.itemId)).forEach(id=>{if(id)used.set(id,(used.get(id)||0)+1)})});
    DUP_IX={src:DB.items,n:DB.items.length,items:new Map(DB.items.map(i=>[i.id,i])),used};queueMicrotask(()=>DUP_IX=null);
  }
  return DUP_IX;
}
const dupItem=id=>dupIx().items.get(id),dupUsed=id=>dupIx().used.get(id)||0; // dupUsed: 취소·반품을 뺀 수주 수
/* 남길 품목으로 먼저 권하는 순서: 수주가 있는 것, 공개한 것, 사진이 많은 것, 먼저 등록한 것 */
function dupBest(items){
  return[...items].sort((a,b)=>dupUsed(b.id)-dupUsed(a.id)||(b.pub==='Y')-(a.pub==='Y')||b.photos.length-a.photos.length||(a.createdAt||'').localeCompare(b.createdAt||''))[0]}
const dupPair=(s,id)=>{const a=dupItem(id),k=dupItem(s.keep);return{a,k,n:dupN(a,k),cover:DUP.cl.get(a.photos[0])===DUP.cl.get(k.photos[0]),ok:dupBrand(a,k)&&!dupNo(a,k)}};
/* 남길 품목과 얼마나 같은지. 브랜드가 다르거나 중복이 아니라고 표시한 것은 한 번에 고르지 않는다.
   3 확실한 중복: 사진이 모두 남길 품목에 있고, 장수나 대표 사진도 같다. 여러 색을 함께 찍어 올린 상품에 한 색만 올린 품목이 딸려 지워지지 않게 한다.
   2 거의 같은 것: 대표 사진이 같고 사진의 80% 이상이 남길 품목에 있다. 같은 상품을 다시 올리며 몇 장만 달라진 경우다.
   1 한 장이라도 같은 것: 색만 다른 상품이 상세 사진을 함께 쓰는 경우도 있어 따로 단추를 눌러야 체크된다.
   0 고를 수 없음 */
const DUP_NEAR=.8;
function dupKind(s,id){const{a,k,n,cover,ok}=dupPair(s,id);if(!ok||!n)return 0;
  return n===a.photos.length&&(cover||a.photos.length===k.photos.length)?3:cover&&n>=a.photos.length*DUP_NEAR?2:1}
const dupOthers=s=>s.ids.filter(id=>id!==s.keep);
const dupPreset=s=>{s.on=new Set(dupOthers(s).filter(id=>dupKind(s,id)>=3-DUP.level))};
/* 서로 겹치는 품목들을 '남길 품목 하나와 그 중복'으로 나눈다. 많이 같은 것부터 짝을 지어, 색이 다른 두 상품이 사진 몇 장을 함께 써도 각각의 중복을 먼저 찾는다. */
function dupSplit(ids){
  const out=[];
  const take=(rest,min)=>{rest=[...rest].map(dupItem);const alone=[];
    while(rest.length){const k=dupBest(rest),s={keep:k.id},hit=rest.filter(i=>i!==k&&(min?dupKind(s,i.id)>=min:dupN(i,k)&&!dupNo(i,k)));
      if(hit.length)out.push({keep:k.id,ids:[k.id,...hit.map(i=>i.id)]});else alone.push(k.id);
      const gone=new Set([k,...hit]);rest=rest.filter(i=>!gone.has(i))}
    return alone};
  let alone=take(ids,2);
  alone=alone.filter(id=>{const best=out.map(s=>({s,n:dupPair(s,id).n*!dupNo(dupItem(id),dupItem(s.keep))})).sort((a,b)=>b.n-a.n)[0];if(!best?.n)return true;best.s.ids.push(id)});
  take(alone,0);
  return out;
}

/* 표에 나온 품목(묶인 줄은 그 안의 품목들). 아직 조회하지 않았으면 null */
const dupListed=()=>TAB==='items'&&SI.asked&&GRIDS.items?new Set(GRIDS.items.rows.flatMap(r=>(r._m||[r]).map(x=>x.id))):null;
const dupScope=()=>DUP.ids?DB.items.filter(i=>DUP.ids.has(i.id)):DB.items;
function dupModal(whole){
  const ids=dupListed();
  DUP={sets:[],ids:whole?null:ids};const items=dupScope(),part=DUP.ids&&items.length<DB.items.length,n=items.length.toLocaleString('ko-KR'),many=items.reduce((a,i)=>a+(i.photos?.length||0),0).toLocaleString('ko-KR');
  openModal(`<h2>중복 품목 찾기 <button onclick="dupClose()">닫기</button></h2>
  <div class="row" style="margin-bottom:16px"><span>${part?`지금 조회된 품목 <b>${n}</b>개 안에서만 찾아요.`:`등록된 품목 전체 <b>${n}</b>개에서 찾아요.${ids?'':' 브랜드나 품목명으로 먼저 조회하면 그 목록 안에서만 찾아요.'}`}</span><div class="grow"></div>${part?'<button type="button" class="sm" onclick="dupModal(true)">전체 품목에서 찾기</button>':whole&&ids?'<button type="button" class="sm" onclick="dupModal()">조회된 목록에서만 찾기</button>':''}</div>
  <div class="dup-tip"><span><b>이름이 달라도 사진이 같으면 찾기</b><br>품목 ${n}개의 사진 ${many}장을 모두 비교해요. 처음에는 오래 걸리고, 다음부터는 새로 올린 사진만 읽어서 빨라요.</span><button class="primary" onclick="dupFind(true)">찾기</button></div>
  <div class="dup-tip"><span><b>이름이 같은 품목에서만 찾기</b><br>이름과 사진이 모두 겹치는 품목만 빠르게 찾아요.</span><button onclick="dupFind(false)">찾기</button></div>`);
  $('#modal').classList.add('wide');
}
async function dupFind(all){
  const run=Symbol(),stop=()=>DUP?.run!==run;DUP={run,ids:DUP.ids,all,level:0,cl:new Map(),sets:[],fail:0,none:0,common:0};
  $('#modal').innerHTML=`<h2>중복 품목 찾기 <button onclick="dupClose()">닫기</button></h2><div class="empty"><div id="dupProg">준비하는 중</div><div class="hint">이 창을 열어 두세요. 도중에 닫아도 읽은 사진은 이 PC에 남아서, 다시 찾으면 이어서 해요.</div></div>`;
  const say=t=>{const el=$('#dupProg');if(el)el.textContent=t},nf=n=>n.toLocaleString('ko-KR');
  let items=dupScope(),ok=()=>true,first=i=>i.photos;const key=new Map();
  if(!all){
    const names=new Map();items.forEach(i=>{const k=groupName(i.name);key.set(i.id,k);if(!names.has(k))names.set(k,[]);names.get(k).push(i)});
    items=[...names.values()].filter(a=>a.length>1).flat();ok=(p,q)=>key.get(p.id)===key.get(q.id)&&dupBrand(p,q);
    first=i=>i.photos.slice(0,2); // 대표 사진을 바꿨으면 원래 대표가 두 번째에 있다
  }
  DUP.none=items.filter(i=>!i.photos?.length).length;items=items.filter(i=>i.photos?.length);
  await dupLoad(items.flatMap(first),run,all?`품목 ${nf(items.length)}개의 사진을 읽는 중`:`1단계: 이름이 같은 품목 ${nf(items.length)}개의 앞 사진을 2장씩 비교하는 중`);if(stop())return;
  say('같은 사진을 찾는 중');DUP.cl=await dupCluster(items.flatMap(first),run);if(stop())return;
  let boxes=dupLink(items,first,ok);
  if(!all){
    const ids=new Set(boxes.flat());items=items.filter(i=>ids.has(i.id));
    await dupLoad(items.flatMap(i=>i.photos),run,'2단계: 겹치는 품목의 나머지 사진을 비교하는 중');if(stop())return;
    DUP.cl=await dupCluster(items.flatMap(i=>i.photos),run);if(stop())return;
  }
  DUP.fail=[...DUP.cl.values()].filter(c=>c<0).length;
  let t=performance.now();
  for(const ids of boxes){DUP.sets.push(...dupSplit(ids.filter(dupItem))); // 비교하는 사이 다른 기기에서 삭제된 품목은 뺀다
    if(performance.now()-t>60){await dupRest();if(stop())return;t=performance.now()}}
  const label=new Map(DUP.sets.map(s=>[s,itemLabel(dupItem(s.keep)||{})]));
  DUP.sets.sort((a,b)=>label.get(a).localeCompare(label.get(b),'ko',{numeric:true}));
  DUP.sets.forEach(s=>s.on=new Set());DUP.fresh=true;dupDraw();
}
function dupClose(){DUP=null;closeModal()}
function dupDraw(){
  if(!DUP)return;
  DUP.sets.forEach(s=>{s.ids=s.ids.filter(dupItem);s.on.forEach(id=>{if(!s.ids.includes(id))s.on.delete(id)});if(s.ids.length>1&&!s.ids.includes(s.keep)){s.keep=dupBest(s.ids.map(dupItem)).id;dupPreset(s)}});
  DUP.sets=DUP.sets.filter(s=>s.ids.length>1);
  if(DUP.fresh){DUP.fresh=false;DUP.sets.forEach(dupPreset)} // 처음에는 확실한 중복만 체크
  const left=[0,0,0,0],rank=new Map(DUP.sets.map(s=>{const k=dupOthers(s).map(id=>{const k=dupKind(s,id);if(!s.on.has(id))left[k]++;return k});return[s,s.on.size?0:4-Math.max(...k)]}));
  DUP.sets.sort((a,b)=>rank.get(a)-rank.get(b)); // 고를 것이 있는 상품을 위로
  const nf=n=>n.toLocaleString('ko-KR'),gone=dupScope().filter(i=>i.notDup?.length).length;
  const note=[DUP.none?`사진이 없는 품목 ${nf(DUP.none)}개는 비교하지 못했어요.`:'',DUP.fail?`읽지 못한 사진이 ${nf(DUP.fail)}장 있어요. 인터넷 연결을 확인하고 다시 찾아 주세요.`:'',
    DUP.common?`품목 ${DUP_COMMON}개가 넘게 함께 쓰는 사진 ${nf(DUP.common)}가지는 사이즈표 같은 공용 사진으로 보고, 그 사진만 같은 품목은 보여주지 않았어요.`:'',
    gone?`전에 '중복 아님'으로 뺀 품목 ${nf(gone)}개는 서로 중복으로 보지 않아요. <button type="button" class="sm" onclick="dupUndoNot()">뺀 것도 다시 보기</button>`:''].filter(Boolean).join('<br>');
  const top=$('#dupList')?.scrollTop||0,tip=(t,d,b)=>`<div class="dup-tip"><span><b>${t}</b><br>${d}</span><span class="dup-tip-b">${b}</span></div>`;
  $('#modal').innerHTML=`<h2>중복 품목 찾기 <button onclick="dupClose()">닫기</button></h2>
  ${DUP.sets.length?`<p style="margin-top:0">${DUP.all?'사진이':'이름과 사진이'} 겹치는 상품 <b>${nf(DUP.sets.length)}</b>가지를 ${DUP.ids&&DUP.ids.size<DB.items.length?'조회된 목록에서 ':''}찾았어요. 아래 단추를 누르면 상품마다 하나만 남기고 체크된 품목을 한 번에 삭제해요.</p>
  ${left[2]?tip(`사진이 거의 같은 품목 ${nf(left[2])}개`,'대표 사진이 같고 사진의 80% 이상이 같아요. 남길 품목에 없는 사진은 옮겨 담고 삭제해요.','<button onclick="dupCheck(1)">거의 같은 것도 모두 체크</button>'):''}
  ${left[1]?tip(`사진이 1장 이상 같은 품목 ${nf(left[1])}개`,'색상만 다른 상품이 상세 사진을 함께 쓰는 경우도 있어요. 금색 테두리가 같은 사진이니 훑어보고 눌러 주세요.','<button onclick="dupCheck(2)">1장이라도 같으면 모두 체크</button><button onclick="dupNotAll()">모두 중복 아님</button>'):''}
  <div class="dup-list" id="dupList">${DUP.sets.map(dupSet).join('')}</div>`:`<div class="empty">${DUP.all?'사진이':'이름과 사진이 모두'} 겹치는 품목이 없어요</div>`}
  ${note?`<div class="hint">${note}</div>`:''}
  <div class="foot">${DUP.sets.length?`<button onclick="dupCheck(0)">확실한 중복만 체크</button><button onclick="dupCheck(-1)">체크 모두 해제</button><div class="grow"></div>`:''}<button onclick="dupClose()">닫기</button>${DUP.sets.length?`<button class="primary" id="dupGo" onclick="dupDelete()"></button>`:''}</div>`;
  if($('#dupList'))$('#dupList').scrollTop=top;dupCount();
}
function dupSet(s,n){const k=dupItem(s.keep),with_=ids=>new Set(ids.flatMap(id=>dupItem(id).photos.map(p=>DUP.cl.get(p)))),kp=with_([s.keep]),op=with_(dupOthers(s));
  return`<section class="dup-set" id="dup${n}"><div class="row"><b>${esc(itemLabel(k))}</b><span class="small muted">${s.ids.length}개</span><div class="grow"></div><button type="button" class="sm" onclick="dupNot(${n})">중복 아님</button></div>
  <div class="dup-row">${[s.keep,...dupOthers(s)].map(id=>{const i=dupItem(id),keep=id===s.keep,kind=keep?0:dupKind(s,id),same=keep?0:dupN(i,k),len=i.photos.length,used=dupUsed(id),hit=p=>(keep?op:kp).has(DUP.cl.get(p));
    const pics=[...i.photos.filter(hit),...i.photos.filter(p=>!hit(p))].slice(0,4); // 같은 사진을 앞에
    const text=keep?`사진 ${len}장`:kind===3?`사진 ${len}장이 모두 같아요`:kind===2?`대표 사진이 같고, 사진 ${len}장 중 ${same}장이 같아요`:`<span class="neg">${same===len?'사진은 들어 있지만 대표 사진이 달라요':`사진 ${len}장 중 ${same}장만 같아요`}</span>`;
    return`<div class="dup-card${keep?' keep':s.on.has(id)?' del':''}"><div class="dup-pics">${pics.map(p=>`<a href="${esc(photoUrl(p))}" target="_blank" rel="noopener"${hit(p)?' class="same" title="같은 사진"':''}><img src="${esc(thumbUrl(p))}" alt="품목 사진" loading="lazy"></a>`).join('')}</div>
    <div class="dup-t"><b>${esc(i.name)}</b>${optName(i)?`<span>${esc(optName(i))}</span>`:''}${dupBrand(i,k)?'':`<span class="neg">브랜드가 달라요: ${esc(i.brand)}</span>`}
    <span>${text}</span>
    <span>원가 ${won(i.cost)}${!keep&&num(i.cost)!==num(k.cost)?' <span class="neg">(다름)</span>':''} · ${esc(i.supplier||'공급처 없음')}</span>
    <span>${i.createdAt?'등록 '+fmtDate(i.createdAt)+' · ':''}${used?`수주 ${used}건`:'수주 없음'}${i.pub==='Y'?' · 공개':''}</span></div>
    ${keep?'<span class="gp-tag">남길 품목</span>':`<div class="dup-act"><label class="chk"><input type="checkbox" ${s.on.has(id)?'checked':''} onchange="dupSet1(${n},'${esc(id)}',this)"> 삭제</label><button type="button" class="sm" onclick="dupKeep(${n},'${esc(id)}')">이걸 남기기</button></div>`}</div>`}).join('')}</div></section>`}
function dupRedraw(n){$('#dup'+n).outerHTML=dupSet(DUP.sets[n],n);dupCount()}
function dupSet1(n,id,el){const s=DUP.sets[n];s.on[el.checked?'add':'delete'](id);el.closest('.dup-card').classList.toggle('del',el.checked);dupCount()}
function dupKeep(n,id){const s=DUP.sets[n];s.keep=id;dupPreset(s);dupRedraw(n)}
function dupCheck(level){DUP.level=Math.max(0,level);DUP.sets.forEach(s=>level<0?s.on.clear():dupPreset(s));dupDraw()}
function dupCount(){const go=$('#dupGo');if(!go)return;const n=DUP.sets.reduce((a,s)=>a+s.on.size,0);go.disabled=!n;go.textContent=n?`하나씩만 남기고 중복 ${n}개 모두 삭제`:'삭제할 품목을 체크하세요'}
function dupMark(s){s.ids.map(dupItem).filter(Boolean).forEach(i=>{i.notDup=[...new Set([...i.notDup||[],...s.ids.filter(x=>x!==i.id)])]})}
/* 사진이 조금만 겹치고 체크하지 않은 품목을 남길 품목과 떼어 놓는다 */
function dupNotAll(){
  const a=DUP.sets.map(s=>({s,ids:dupOthers(s).filter(id=>!s.on.has(id)&&dupKind(s,id)<2)})).filter(x=>x.ids.length),n=a.reduce((t,x)=>t+x.ids.length,0);
  if(!n||!confirm(`사진이 조금만 겹치는 품목 ${n}개를 목록에서 뺄까요?\n품목은 지워지지 않고, 다음부터 중복으로 보여주지 않아요.`))return;
  a.forEach(({s,ids})=>{dupMark({ids:[s.keep,...ids]});s.ids=s.ids.filter(id=>!ids.includes(id))});save();dupDraw();toast(`${n}개를 목록에서 뺐어요`)}
function dupUndoNot(){if(!confirm("전에 '중복 아님'으로 뺀 품목도 다시 찾을까요?"))return;dupScope().forEach(i=>{delete i.notDup});save();dupFind(DUP.all)}
function dupNot(n){dupMark(DUP.sets[n]);
  DUP.sets.splice(n,1);save();dupDraw();toast('다음부터 중복으로 보여주지 않아요')}
function dupDelete(){
  const todo=DUP.sets.map(s=>({k:dupItem(s.keep),del:[...s.on].map(dupItem).filter(Boolean),few:new Set([...s.on].filter(id=>dupItem(id)&&dupItem(s.keep)&&dupKind(s,id)<2))})).filter(t=>t.k&&t.del.length),n=todo.reduce((a,t)=>a+t.del.length,0),few=todo.reduce((a,t)=>a+t.few.size,0);
  if(!n){dupDraw();return}
  const orders=[...DB.orders,...DB.trash.orders],ids=new Set(todo.flatMap(t=>t.del.map(i=>i.id))),used=DB.orders.filter(o=>o.lines.some(l=>ids.has(l.itemId))).length;
  if(!confirm(`체크한 품목 ${n}개를 삭제할까요?\n상품마다 '남길 품목'은 그대로 있어요.${few?`\n이 중 ${few}개는 사진이 일부만 같은 품목이에요. 색상만 다른 상품이 섞여 있지 않은지 확인해 주세요.`:''}${used?`\n삭제하는 품목으로 입력한 수주 ${used}건은 남길 품목으로 이어져요.`:''}\n\n삭제한 품목은 '삭제 여부 Y'로 조회해서 복원할 수 있어요.`))return;
  todo.forEach(({k,del,few})=>del.forEach(i=>{
    orders.forEach(o=>o.lines.forEach(l=>{if(l.itemId!==i.id)return;if(lineNm(l)===lineNm(i))l.name=k.name;l.itemId=k.id}));
    if(!few.has(i.id))i.photos.forEach(p=>{if(k.photos.length<PHOTO_MAX&&!k.photos.some(q=>q===p||dupAlike(DUP_SIG.get(p),DUP_SIG.get(q))))k.photos.push(p)});
    if(i.pub==='Y'&&k.pub!=='Y'){k.pub='Y';k.pubAt=i.pubAt||nowStamp()}
    if(i.best==='Y'&&k.best!=='Y'){k.best='Y';k.bestAt=i.bestAt||nowStamp()}
    if(i.opt&&!k.opt)k.opt=i.opt;
    softDelete('items',i.id)}));
  save();render();dupDraw();toast(`중복 품목 ${n}개를 삭제했어요`);
}
