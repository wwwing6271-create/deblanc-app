/* ================= 중복 품목 찾기 =================
   품목명과 브랜드가 같고 사진까지 같은 품목을 찾아 보여주고, 사람이 고른 것만 삭제 표시한다(복원 가능).
   - 사진은 이 브라우저에서 작게 줄여 색을 비교한다. 다른 곳으로 보내지 않는다. 색만 다른 상품은 같은 사진으로 보지 않는다.
   - 처음에는 품목마다 앞의 두 장만 비교하고(대표 사진을 바꿨으면 원래 대표가 두 번째에 있다), 겹치는 품목만 모든 사진을 비교한다.
   - 지우는 품목의 수주는 남기는 품목으로 잇고, 공개·베스트·옵션 이름도 물려준다.
   - '중복 아님'으로 표시한 품목끼리는 다시 묻지 않는다(notDup: 상대 품목 번호). */
const DUP_N=24,DUP_SIG=new Map(); // 사진 경로 → 줄인 색(못 읽은 사진은 저장하지 않는다)
let DUP=null; // {run, sets:[{keep, ids, on:Set, same:Map(id→Map(id→같은 사진 수))}], fail, none}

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
    const px=draw(draw(im,DUP_N*4),DUP_N).getContext('2d').getImageData(0,0,DUP_N,DUP_N).data;im.close?.();
    const s={r:w/h,px};DUP_SIG.set(p,s);return s;
  }catch(e){return null}
}
/* 저장 크기나 화질이 달라 생기는 작은 차이만 허용한다. 한 군데라도 색이 뚜렷이 다르면 다른 사진이다. */
function dupSame(a,b){
  if(!a||!b||Math.abs(a.r-b.r)>.02)return false;
  let sum=0;for(let i=0;i<a.px.length;i++){const d=Math.abs(a.px[i]-b.px[i]);if(d>22)return false;sum+=d}
  return sum/a.px.length<2.5;
}
/* a의 사진 중 b에도 있는 장수(같은 사진이 두 번 있으면 짝을 지어 센다) */
function dupShared(a,b){const left=b.map(p=>DUP_SIG.get(p));let n=0;
  a.forEach(p=>{const s=DUP_SIG.get(p),k=left.findIndex(x=>dupSame(s,x));if(k>=0){left.splice(k,1);n++}});return n}
async function dupLoad(paths,run,label){
  const todo=[...new Set(paths)].filter(p=>!DUP_SIG.has(p));let at=0,done=0;const t0=Date.now(),nf=n=>n.toLocaleString('ko-KR');
  /* 남은 시간은 지금까지의 빠르기로 어림한다 */
  const left=()=>{if(done<50)return'';const m=Math.ceil((Date.now()-t0)/done*(todo.length-done)/60000);return m>1?` · 약 ${m}분 남음`:' · 1분 안에 끝나요'};
  const work=async()=>{while(at<todo.length&&DUP?.run===run){await dupSig(todo[at++]);done++;
    const el=$('#dupProg');if(el)el.innerHTML=`${label}<br>사진 ${nf(todo.length)}장 중 <b>${nf(done)}</b>장 확인${left()}`}};
  await Promise.all(Array.from({length:8},work));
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
const dupIn=(s,id)=>s.same.get(id)?.get(s.keep)===dupItem(id)?.photos.length; // 이 품목의 사진이 남길 품목에 모두 있다
/* 확실한 중복: 사진이 모두 있고, 장수나 대표 사진도 같다. 여러 색을 함께 찍어 올린 상품에 한 색만 올린 품목이 딸려 지워지지 않게 한다. */
const dupAll=(s,id)=>{const a=dupItem(id),k=dupItem(s.keep);return dupIn(s,id)&&(a.photos.length===k.photos.length||dupSame(DUP_SIG.get(a.photos[0]),DUP_SIG.get(k.photos[0])))};
const dupPreset=s=>{s.on=new Set(s.ids.filter(id=>id!==s.keep&&dupAll(s,id)))}; // 확실한 중복만 미리 체크

async function dupModal(){
  const run=Symbol();DUP={run,sets:[],fail:0,none:0};
  openModal(`<h2>중복 품목 찾기 <button onclick="dupClose()">닫기</button></h2><div class="empty"><div id="dupProg">이름이 같은 품목을 찾는 중</div><div class="hint">끝날 때까지 이 창을 닫거나 새로고침하지 마세요.</div></div>`);
  $('#modal').classList.add('wide');
  const names=new Map();DB.items.forEach(i=>{const k=groupName(i.name);if(!names.has(k))names.set(k,[]);names.get(k).push(i)});
  const groups=[...names.values()].filter(a=>a.length>1);
  DUP.none=groups.flat().filter(i=>!i.photos?.length).length;
  const lists=groups.map(a=>a.filter(i=>i.photos?.length)).filter(a=>a.length>1);
  await dupLoad(lists.flat().flatMap(i=>i.photos.slice(0,2)),run,`1단계: 이름이 같은 품목 ${lists.flat().length.toLocaleString('ko-KR')}개의 앞 사진을 2장씩 비교하는 중`);if(DUP?.run!==run)return;
  const pairs=[];
  for(const a of lists){
    for(let x=0;x<a.length;x++)for(let y=x+1;y<a.length;y++){const p=a[x],q=a[y];
      if(p.brand&&q.brand&&lc(nfc(p.brand))!==lc(nfc(q.brand)))continue;
      if(p.notDup?.includes(q.id)||q.notDup?.includes(p.id))continue;
      if(dupShared(p.photos.slice(0,2),q.photos.slice(0,2)))pairs.push([p,q])}
    await new Promise(r=>setTimeout(r)); // 화면이 멈추지 않게
    if(DUP?.run!==run)return;
  }
  const paths=pairs.flat().flatMap(i=>i.photos);
  await dupLoad(paths,run,'2단계: 겹치는 품목의 나머지 사진을 비교하는 중');if(DUP?.run!==run)return;
  DUP.fail=new Set([...lists.flat().flatMap(i=>i.photos.slice(0,2)),...paths].filter(p=>!DUP_SIG.has(p))).size;
  /* 사진이 절반 넘게 겹치는 품목끼리 한 묶음으로 */
  const box=new Map();
  pairs.forEach(([p,q])=>{const n=dupShared(p.photos,q.photos);if(n*2<Math.min(p.photos.length,q.photos.length))return;
    const a=box.get(p.id)||{ids:[p.id]},b=box.get(q.id)||{ids:[q.id]};
    if(a!==b)a.ids.push(...b.ids);a.ids.forEach(id=>box.set(id,a))});
  DUP.sets=[...new Set(box.values())].map(({ids})=>{
    ids=ids.filter(dupItem);if(ids.length<2)return null; // 비교하는 사이 다른 기기에서 삭제된 품목
    const it=ids.map(dupItem),s={ids,same:new Map(it.map(a=>[a.id,new Map(it.map(b=>[b.id,a===b?a.photos.length:dupShared(a.photos,b.photos)]))]))};
    s.keep=dupBest(it).id;dupPreset(s);return s}).filter(Boolean)
    .sort((a,b)=>itemLabel(dupItem(a.keep)).localeCompare(itemLabel(dupItem(b.keep)),'ko',{numeric:true}));
  dupDraw();
}
function dupClose(){DUP=null;closeModal()}
function dupDraw(){
  if(!DUP)return;
  DUP.sets.forEach(s=>{s.ids=s.ids.filter(dupItem);[...s.on].forEach(id=>{if(!s.ids.includes(id))s.on.delete(id)});if(s.ids.length>1&&!s.ids.includes(s.keep)){s.keep=dupBest(s.ids.map(dupItem)).id;dupPreset(s)}});
  DUP.sets=DUP.sets.filter(s=>s.ids.length>1);
  const note=[DUP.none?`사진이 없는 품목 ${DUP.none}개는 비교하지 못했어요.`:'',DUP.fail?`읽지 못한 사진이 ${DUP.fail}장 있어요. 인터넷 연결을 확인하고 다시 찾아 주세요.`:''].filter(Boolean).join(' ');
  const top=$('#dupList')?.scrollTop||0;
  $('#modal').innerHTML=`<h2>중복 품목 찾기 <button onclick="dupClose()">닫기</button></h2>
  ${DUP.sets.length?`<p style="margin-top:0">이름과 사진이 겹치는 상품 <b>${DUP.sets.length}</b>가지를 찾았어요. 아래 단추를 누르면 상품마다 하나만 남기고 체크된 품목을 한 번에 삭제해요. 확실하지 않은 품목은 체크하지 않았으니 사진을 보고 정해 주세요.</p>
  <div class="dup-list" id="dupList">${DUP.sets.map(dupSet).join('')}</div>`:'<div class="empty">이름과 사진이 모두 겹치는 품목이 없어요</div>'}
  ${note?`<div class="hint">${note}</div>`:''}
  <div class="foot">${DUP.sets.length?`<button onclick="dupCheck(true)">확실한 중복 모두 체크</button><button onclick="dupCheck(false)">체크 모두 해제</button><div class="grow"></div>`:''}<button onclick="dupClose()">닫기</button>${DUP.sets.length?`<button class="primary" id="dupGo" onclick="dupDelete()"></button>`:''}</div>`;
  if($('#dupList'))$('#dupList').scrollTop=top;dupCount();
}
function dupSet(s,n){const k=dupItem(s.keep);
  return`<section class="dup-set" id="dup${n}"><div class="row"><b>${esc(itemLabel(k))}</b><span class="small muted">${s.ids.length}개</span><div class="grow"></div><button type="button" class="sm" onclick="dupNot(${n})">중복 아님</button></div>
  <div class="dup-row">${[s.keep,...s.ids.filter(id=>id!==s.keep)].map(id=>{const i=dupItem(id),keep=id===s.keep,same=s.same.get(id).get(s.keep),all=dupAll(s,id),used=dupUsed(id);
    return`<div class="dup-card${keep?' keep':s.on.has(id)?' del':''}"><div class="dup-pics">${i.photos.slice(0,4).map(p=>`<a href="${esc(photoUrl(p))}" target="_blank" rel="noopener"><img src="${esc(thumbUrl(p))}" alt="품목 사진" loading="lazy"></a>`).join('')}</div>
    <div class="dup-t"><b>${esc(i.name)}</b>${optName(i)?`<span>${esc(optName(i))}</span>`:''}
    <span>${keep?`사진 ${i.photos.length}장`:all?`사진 ${i.photos.length}장이 모두 같아요`:dupIn(s,id)?`<span class="neg">사진은 들어 있지만 대표 사진이 달라요</span>`:`<span class="neg">사진 ${i.photos.length}장 중 ${same}장만 같아요</span>`}</span>
    <span>원가 ${won(i.cost)}${!keep&&num(i.cost)!==num(k.cost)?' <span class="neg">(다름)</span>':''} · ${esc(i.supplier||'공급처 없음')}</span>
    <span>${i.createdAt?'등록 '+fmtDate(i.createdAt)+' · ':''}${used?`수주 ${used}건`:'수주 없음'}${i.pub==='Y'?' · 공개':''}</span></div>
    ${keep?'<span class="gp-tag">남길 품목</span>':`<div class="dup-act"><label class="chk"><input type="checkbox" ${s.on.has(id)?'checked':''} onchange="dupSet1(${n},'${esc(id)}',this)"> 삭제</label><button type="button" class="sm" onclick="dupKeep(${n},'${esc(id)}')">이걸 남기기</button></div>`}</div>`}).join('')}</div></section>`}
function dupRedraw(n){$('#dup'+n).outerHTML=dupSet(DUP.sets[n],n);dupCount()}
function dupSet1(n,id,el){const s=DUP.sets[n];s.on[el.checked?'add':'delete'](id);el.closest('.dup-card').classList.toggle('del',el.checked);dupCount()}
function dupKeep(n,id){const s=DUP.sets[n];s.keep=id;dupPreset(s);dupRedraw(n)}
function dupCheck(on){DUP.sets.forEach(s=>on?dupPreset(s):s.on.clear());dupDraw()}
function dupCount(){const go=$('#dupGo');if(!go)return;const n=DUP.sets.reduce((a,s)=>a+s.on.size,0);go.disabled=!n;go.textContent=n?`하나씩만 남기고 중복 ${n}개 모두 삭제`:'삭제할 품목을 체크하세요'}
function dupNot(n){const s=DUP.sets[n];
  s.ids.map(dupItem).filter(Boolean).forEach(i=>{i.notDup=[...new Set([...i.notDup||[],...s.ids.filter(x=>x!==i.id)])]});
  DUP.sets.splice(n,1);save();dupDraw();toast('다음부터 중복으로 보여주지 않아요')}
function dupDelete(){
  const todo=DUP.sets.map(s=>({k:dupItem(s.keep),del:[...s.on].map(dupItem).filter(Boolean)})).filter(t=>t.k&&t.del.length),n=todo.reduce((a,t)=>a+t.del.length,0);
  if(!n){dupDraw();return}
  const orders=[...DB.orders,...DB.trash.orders],ids=new Set(todo.flatMap(t=>t.del.map(i=>i.id))),used=DB.orders.filter(o=>o.lines.some(l=>ids.has(l.itemId))).length;
  if(!confirm(`체크한 품목 ${n}개를 삭제할까요?\n상품마다 '남길 품목'은 그대로 있어요.${used?`\n삭제하는 품목으로 입력한 수주 ${used}건은 남길 품목으로 이어져요.`:''}\n\n삭제한 품목은 '삭제 여부 Y'로 조회해서 복원할 수 있어요.`))return;
  todo.forEach(({k,del})=>del.forEach(i=>{
    orders.forEach(o=>o.lines.forEach(l=>{if(l.itemId!==i.id)return;if(lineNm(l)===lineNm(i))l.name=k.name;l.itemId=k.id}));
    if(i.pub==='Y'&&k.pub!=='Y'){k.pub='Y';k.pubAt=i.pubAt||nowStamp()}
    if(i.best==='Y'&&k.best!=='Y'){k.best='Y';k.bestAt=i.bestAt||nowStamp()}
    if(i.opt&&!k.opt)k.opt=i.opt;
    softDelete('items',i.id)}));
  save();render();dupDraw();toast(`중복 품목 ${n}개를 삭제했어요`);
}
