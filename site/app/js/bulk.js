/* ================= 품목 폴더째 등록 =================
   PC에서 '상품마다 폴더 하나'로 정리한 폴더를 통째로 골라 한 번에 등록한다. 폴더 이름이 품목명이 된다.
   - 상품 하나의 사진이 다 올라가면 바로 이 브라우저에 적어 두고, 50개나 3분마다 서버에 모아 저장한다.
     저장할 때마다 전체 자료의 이전 본이 하나씩 쌓여(최근 60개) 상품마다 저장하면 되돌릴 본이 금방 밀려나기 때문이다.
     창이 닫혀 서버에 못 간 상품은 다음에 관리 사이트를 열 때 bulkRestore가 저장한다.
   - 올리는 사이 다른 기기에서 바뀐 내용은 먼저 받아서 합친다.
   - 못 올린 상품은 목록에 남아 다시 시도할 수 있고, 이미 있는 품목은 처음에 선택이 꺼져 있다.
*/
let BULK=null,BULK_BUSY=false;
const BULK_IMG=/\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
const BULK_KEYS=['brand','category','sub','supplier','lead','pub','best']; // 위쪽 칸에서 한꺼번에 넣는 값
const nfc=s=>String(s??'').normalize('NFC').trim(); // 맥에서 만든 폴더 이름은 한글 자모가 풀려 있다
const blankBulk=()=>({rows:[],loose:0,common:{brand:'',category:'',sub:'',supplier:'',lead:'',pub:false,best:false},msg:''});

/* 고른 폴더의 파일 목록 → 상품별 묶음. 사진이 바로 들어 있는 가장 바깥 폴더가 상품 하나이고, 그 안쪽 폴더의 사진도 같은 상품으로 본다. */
function bulkGroups(files){
  const pics=[...files].map(f=>({f,dir:(f.webkitRelativePath||f.name).split('/').slice(0,-1).map(nfc)}))
    .filter(x=>BULK_IMG.test(x.f.name)&&!x.f.name.startsWith('.')&&!x.dir.some(d=>d.startsWith('.')||d==='__MACOSX'));
  const holds=new Set(pics.map(x=>x.dir.join('/'))),only1=pics.every(x=>x.dir.length<=1),m=new Map();let loose=0;
  for(const{f,dir}of pics){
    let n=only1?1:2;while(n<dir.length&&!holds.has(dir.slice(0,n).join('/')))n++;
    if(dir.length<n){loose++;continue} // 상품 폴더에 넣지 않은 사진
    const key=dir.slice(0,n).join('/');
    if(!m.has(key))m.set(key,{src:key,name:dir[n-1],parent:dir[n-2]||'',files:[]});
    m.get(key).files.push(f);
  }
  const by=(a,b)=>a.localeCompare(b,'ko',{numeric:true});
  const depth=f=>f.webkitRelativePath.split('/').length; // 상품 폴더에 바로 넣은 사진이 안쪽 폴더의 사진보다 앞
  const list=[...m.values()].sort((a,b)=>by(a.parent,b.parent)||by(a.name,b.name));
  list.forEach(g=>g.files.sort((a,b)=>depth(a)-depth(b)||by(a.webkitRelativePath||a.name,b.webkitRelativePath||b.name)));
  return{list,loose};
}
/* 이름으로 찾는 표. 상품이 수천 개면 줄마다 전체를 훑을 수 없어, 한 번 만들어 같은 작업 안에서만 쓰고 버린다. */
const nameKey=x=>lc(nfc(x.name));
const nameMap=list=>{const m=new Map();list.forEach(x=>{const k=nameKey(x);m.has(k)?m.get(k).push(x):m.set(k,[x])});return m};
let BULK_IX=null;
function bulkIx(){
  if(!BULK_IX){BULK_IX={items:nameMap(DB.items),src:new Map(DB.items.filter(i=>i.src).map(i=>[i.src,i.id])),rows:nameMap(BULK.rows)};queueMicrotask(()=>BULK_IX=null)}
  return BULK_IX;
}
/* 이미 있는 품목인지: 같은 폴더에서 등록했거나(이름을 고쳤어도), 이름이 같은 품목. 이 상품 자신(저장만 남은 것)은 빼고 본다. */
const bulkSame=r=>!!(r.src&&bulkIx().src.has(r.src)&&bulkIx().src.get(r.src)!==r.id)||(bulkIx().items.get(nameKey(r))||[]).some(i=>i.id!==r.id&&sameItem(i,r));
/* 이름 끝 괄호 숫자를 빼면 등록된 품목이나 함께 등록할 다른 상품과 이름이 같아지는지 */
const bulkTailClash=r=>{const t={id:r.id,name:cutTail(r.name),brand:r.brand};return bulkSame(t)||(bulkIx().rows.get(nameKey(t))||[]).some(x=>x!==r&&x.on&&sameItem(x,t))};
/* 폴더 이름에 붙은 "(1)" 같은 숫자를 올리기 전에 뺀다. 이름이 겹치게 되는 상품은 구별할 수 있게 숫자를 남긴다. */
function bulkTail(){
  const todo=BULK.rows.filter(r=>r.on&&hasTail(r.name)),was=new Map(todo.map(r=>[r,r.name])),keep=[],cut=[];
  if(!todo.length){toast('선택한 상품 중에 이름 끝에 괄호 숫자가 있는 상품이 없어요');return}
  todo.forEach(r=>{if(bulkTailClash(r))keep.push(r);else{r.name=cutTail(r.name);cut.push(r);const m=bulkIx().rows,k=nameKey(r);m.has(k)?m.get(k).push(r):m.set(k,[r])}});
  const list=(a,f)=>a.slice(0,8).map(r=>'· '+f(r)).join('\n')+(a.length>8?`\n· 외 ${a.length-8}개`:'');
  const kept=keep.length?`숫자를 빼면 다른 상품과 이름이 같아지는 ${keep.length}개는 그대로 둬요. 표에서 이름을 직접 고칠 수 있어요.\n${list(keep,r=>r.name)}`:'';
  if(!cut.length){alert(kept);return}
  if(!confirm([`상품 ${cut.length}개의 이름에서 끝의 괄호 숫자를 뺄까요?\n${list(cut,r=>`${was.get(r)} → ${r.name}`)}`,kept].filter(Boolean).join('\n\n'))){cut.forEach(r=>r.name=was.get(r));return}
  renderBulk();toast(`상품 ${cut.length}개의 이름에서 괄호 숫자를 뺐어요`);
}
function bulkPick(files){
  const{list,loose}=bulkGroups(files),b=BULK;
  b.loose=loose;b.msg=list.length?'':'이 폴더에서 상품 사진을 찾지 못했어요. 상품마다 폴더를 만들어 사진을 넣었는지 확인해 주세요.';
  b.rows=list.map(g=>{const r={id:uid(),src:g.src,name:g.name,brand:brandCode(g.parent)?.name||'',category:'',sub:'',supplier:'',lead:'',pub:false,best:false,files:g.files,thumb:null,err:''};r.on=!bulkSame(r);if(r.on)bulkFill(r);return r});
  const had=b.rows.filter(r=>!r.on).length;b.msgOk=had>0;if(had)b.msg=`이미 등록된 상품 ${had.toLocaleString('ko-KR')}개는 선택을 껐어요. 나머지 ${(b.rows.length-had).toLocaleString('ko-KR')}개만 올라가요.`;b.keep=false;
  renderBulk();bulkThumbs(b);
}
/* 대표 사진을 작게 그려 보여준다. 사이트 보안 규칙이 blob: 그림을 막으므로 data: 로 만든다. */
async function bulkThumbs(b){
  for(const r of [...b.rows]){
    if(BULK!==b||!b.rows.includes(r))continue;
    while(BULK_BUSY)await new Promise(r=>setTimeout(r,1000)); // 올리는 동안에는 올리기에 힘을 쓴다
    if(BULK!==b||!b.rows.includes(r))continue;
    try{r.thumb=(await within(shrinkPhoto(r.files[0],112),PHOTO_WAIT.read,'')).toDataURL('image/jpeg',.7)}catch(e){r.thumb=''}
    const el=$('#blkT_'+r.id);if(el)el.innerHTML=bulkThumb(r);
  }
}
const bulkThumb=r=>r.thumb?`<img src="${r.thumb}" alt="">`:`<span class="small muted">${r.thumb===''?'열 수 없는 사진':'...'}</span>`;

function bulkModal(){if(!BULK_BUSY&&!(BULK?.keep&&BULK.rows.length))BULK=blankBulk();openModal('<div id="blk"></div>');$('#modal').classList.add('wide');renderBulk()}
const bulkRow=id=>BULK.rows.find(r=>r.id===id);
const bulkVal=(k,v)=>k==='brand'?brandName(v):typeof v==='string'?v.trim():v;
/* 비어 있는 칸만 위쪽 값으로 채운다 (폴더에서 읽은 브랜드나 직접 고친 값은 그대로) */
function bulkFill(r){BULK_KEYS.forEach(k=>{if(!r[k])r[k]=k==='sub'?subFit(r.category,BULK.common.sub):BULK.common[k]})}
/* 위쪽 칸을 고치면 선택한 상품 모두에 넣는다. 선택을 바꿔 가며 묶음마다 다른 값을 넣을 수도 있다. */
function bulkCommon(k,v,inp){
  BULK.common[k]=v=bulkVal(k,v);if(typeof v==='string')inp.value=v;
  if(k==='category'){BULK.common.sub=subFit(v,BULK.common.sub);subSync($('#blkC_sub'),v)}
  BULK.rows.filter(r=>r.on).forEach(r=>{if(k==='sub'&&v&&!subFit(r.category,v))return; // 그 상세분류가 없는 분류의 상품은 그대로 둔다
    r[k]=v;if(k==='category')r.sub=subFit(v,r.sub);bulkSync(r)});
}
/* 고친 줄과 버튼만 새로 쓴다. 표를 다시 그리면 다음 칸으로 옮기던 커서나 [등록] 클릭이 사라진다. */
function bulkSet(id,k,v){
  const r=bulkRow(id);r[k]=bulkVal(k,v);if(k==='category')r.sub=subFit(r.category,r.sub);if(k==='on'&&v)bulkFill(r);bulkSync(r);
  const n=bulkCount(),go=$('#blkGo');go.textContent=`${n}개 상품 등록`;go.disabled=!n;$('#blkAll').checked=n===BULK.rows.length;
}
function bulkSync(r){
  const tr=$('#blkR_'+r.id);if(!tr)return;tr.classList.toggle('off',!r.on);
  tr.querySelectorAll('[data-k]').forEach(el=>{const v=r[el.dataset.k];if(el.dataset.k==='sub')subSync(el,r.category,v);else if(el.type==='checkbox')el.checked=!!v;else if(el.value!==v)el.value=v});
  $('#blkN_'+r.id).innerHTML=bulkNote(r);
}
const bulkCount=()=>BULK.rows.filter(r=>r.on).length;
const bulkNote=r=>[r.err?`<span class="neg">${esc(r.err)}</span>`:'',bulkSame(r)?'<span class="badge b-warn">이미 있는 품목</span>':hasTail(r.name)&&bulkTailClash(r)?'<span class="small muted">숫자를 빼면 같은 이름이 있어요</span>':'',r.files.length>PHOTO_MAX?`<span class="small muted">앞의 ${PHOTO_MAX}장만 올려요</span>`:''].filter(Boolean).join(' ');
function bulkAll(on){BULK.rows.forEach(r=>{r.on=on;if(on)bulkFill(r)});renderBulk()}
function renderBulk(){
  const el=$('#blk');if(!el)return;
  const b=BULK,dis=BULK_BUSY?'disabled':'',n=bulkCount(),c=b.common;
  const max=k=>k==='lead'?'maxlength="30"':'';
  const top=(k,label,ph,list)=>`<label class="f">${label}<input id="blkC_${k}" ${list?`list="${list}"`:''} value="${esc(c[k])}" placeholder="${ph}" ${max(k)} autocomplete="off" onchange="bulkCommon('${k}',this.value,this)" ${dis}></label>`;
  const inp=(r,k,label,list)=>`<input data-k="${k}" aria-label="${label}" ${list?`list="${list}"`:''} value="${esc(r[k])}" ${max(k)} autocomplete="off" onchange="bulkSet('${r.id}','${k}',this.value)" ${dis}>`;
  const chk=(r,k,label)=>`<input type="checkbox" data-k="${k}" aria-label="${label}" ${r[k]?'checked':''} onchange="bulkSet('${r.id}','${k}',this.checked)" ${dis}>`;
  el.innerHTML=`<h2>폴더째 등록 <button onclick="closeModal()">닫기</button></h2>
  ${b.rows.length?'':`<p style="margin-top:0">상품마다 폴더를 하나씩 만들어 사진을 넣고, 그 폴더들이 들어 있는 바깥 폴더를 골라 주세요. 폴더 이름이 품목명이 돼요.</p>
  <pre class="blk-tree">내 상품 사진              ← 이 폴더를 고르기
  ├ 흰색 반팔 티셔츠      ← 폴더 이름 = 품목명
  │   ├ 1.jpg
  │   └ 2.jpg
  └ 검정 후드 집업
      └ 1.jpg</pre>
  <div class="hint">사진은 상품마다 ${PHOTO_MAX}장까지, 파일 이름 순서로 올라가고 첫 장이 대표 사진이 돼요. 브랜드 이름 폴더 안에 상품 폴더를 넣으면 브랜드도 채워져요.</div>`}
  ${b.msg?`<p class="${b.msgOk?'pos':'neg'}">${esc(b.msg)}</p>`:''}
  ${b.rows.length?`<div class="blk-bar"><b>선택한 상품에 한꺼번에 넣기</b><div class="blk-common">
   ${top('brand','브랜드','목록에서 고르기','dlBrands')}${top('category','분류','의류, 가방...','dlCategories')}<label class="f">상세분류<select id="blkC_sub" onchange="bulkCommon('sub',this.value,this)" ${dis||(subNames(c.category).length?'':'disabled')}>${subOptions(c.category,c.sub)}</select></label>${top('supplier','공급처','','dlSuppliers')}${top('lead','예상 납기 (고객 화면에는 안 보임)','예: 2~3주')}
   <label class="row"><input type="checkbox" id="blkC_pub" ${c.pub?'checked':''} onchange="bulkCommon('pub',this.checked,this)" ${dis}> 고객에게 공개</label>
   <label class="row"><input type="checkbox" id="blkC_best" ${c.best?'checked':''} onchange="bulkCommon('best',this.checked,this)" ${dis}> 베스트</label></div></div>
  ${b.rows.some(r=>hasTail(r.name))?`<div class="row" style="margin-top:14px"><button class="sm" onclick="bulkTail()" ${dis}>이름 끝 괄호 숫자 빼기</button><span class="small muted">예: 티셔츠(1) → 티셔츠</span></div>`:''}
  ${b.loose?`<div class="hint">상품 폴더에 들어 있지 않은 사진 ${b.loose}장은 뺐어요.</div>`:''}
  <div class="grid-wrap" style="margin-top:18px"><table class="grid blk-grid"><thead><tr><th style="width:40px"><input type="checkbox" id="blkAll" aria-label="모두 선택" ${n===b.rows.length?'checked':''} onchange="bulkAll(this.checked)" ${dis}></th><th style="width:76px">대표 사진</th><th>품목명</th><th style="width:150px">브랜드</th><th style="width:110px">분류</th><th style="width:124px">상세분류</th><th style="width:140px">공급처</th><th style="width:110px">예상 납기</th><th style="width:60px">공개</th><th style="width:66px">베스트</th><th class="n" style="width:56px">사진</th></tr></thead><tbody>
  ${b.rows.map(r=>`<tr id="blkR_${r.id}" class="${r.on?'':'off'}"><td>${chk(r,'on','등록')}</td>
    <td><div class="blk-th" id="blkT_${r.id}">${bulkThumb(r)}</div></td>
    <td>${inp(r,'name','품목명')}<div class="blk-note" id="blkN_${r.id}">${bulkNote(r)}</div></td>
    <td>${inp(r,'brand','브랜드','dlBrands')}</td><td>${inp(r,'category','분류','dlCategories')}</td><td><select data-k="sub" aria-label="상세분류" onchange="bulkSet('${r.id}','sub',this.value)" ${dis||(subNames(r.category).length?'':'disabled')}>${subOptions(r.category,r.sub)}</select></td><td>${inp(r,'supplier','공급처','dlSuppliers')}</td><td>${inp(r,'lead','예상 납기')}</td>
    <td>${chk(r,'pub','고객에게 공개')}</td><td>${chk(r,'best','베스트')}</td><td class="n">${r.files.length}장</td></tr>`).join('')}</tbody></table></div>
  ${BULK_BUSY?'<div class="hint">이 창을 닫고 다른 화면을 봐도 계속 올라가요. 브라우저나 PC를 끄면 멈추지만, 끝난 상품은 저장돼요. 다음에 같은 폴더를 다시 고르면 나머지부터 올려요.</div>':''}
  <div class="hint">기본 원가와 메모는 등록한 뒤 품목마다 넣을 수 있어요.</div>`:''}
  <div class="foot"><span class="muted" id="blkProg" role="status">${esc(BULK_BUSY?b.prog||'':'')}</span><div class="grow"></div>
   <label class="btn" ${BULK_BUSY?'hidden':''}>${b.rows.length?'다른 폴더 고르기':'폴더 고르기'}<input type="file" id="blkFile" webkitdirectory multiple style="display:none" onchange="bulkPick(this.files)"></label>
   ${BULK_BUSY?`<button onclick="bulkHalt()" ${b.halt?'disabled':''}>${b.halt?'멈추는 중...':'멈추기'}</button>`:''}
   ${b.rows.length?`<button class="primary" id="blkGo" onclick="bulkSave()" ${BULK_BUSY||!n?'disabled':''}>${BULK_BUSY?'올리는 중...':`${n}개 상품 등록`}</button>`:''}</div>`;
}
function bulkProg(t){BULK.prog=t;const el=$('#blkProg');if(el)el.textContent=t}

async function bulkSave(){
  if(BULK_BUSY)return;
  const b=BULK,todo=b.rows.filter(r=>r.on);if(!todo.length)return;
  if(todo.some(r=>!r.name)){alert('품목명이 비어 있는 상품이 있어요. 이름을 적거나 선택을 꺼 주세요.');return}
  const same=todo.filter(bulkSame).length;
  if(same&&!confirm(`이미 있는 품목과 이름이 같은 상품이 ${same}개 있어요. 새 품목으로 또 등록할까요?`))return;
  for(const v of new Set(todo.map(r=>r.brand))){const name=askBrand(v);if(name===null)return;todo.forEach(r=>{if(r.brand===v)r.brand=name})}
  BULK_BUSY=true;Object.assign(b,{msg:'',msgOk:false,keep:true,halt:false});b.rows.forEach(r=>r.err='');bulkProg('');renderBulk();
  const queue=[...todo],ready=[],tries=new Map(),now=new Set(),N=n=>n.toLocaleString('ko-KR');
  let stop='',saved=0,skipped=0,fails=0,lost=0,last=Date.now(),flushing=null,awake=null,again=0;
  navigator.wakeLock?.request('screen').then(w=>{awake=w;if(!BULK_BUSY)w.release()}).catch(()=>{}); // 올리는 동안 PC 화면이 저절로 꺼져 잠들지 않게
  const show=(t='')=>bulkProg(`${again?`저장이 늦어지고 있어요: ${b.why}. 사진은 계속 올리면서 저장도 다시 해요. · `:''}`+`${N(todo.length)}개 중 ${N(saved+ready.length)}개 끝 · 저장됨 ${N(saved)}개${t||(now.size?` · 올리는 중: ${[...now].map(r=>r.name).join(', ')}`:'')}`);
  /* 끝난 상품을 모아 서버에 저장하고 목록에서 뺀다. 한 번에 하나씩만 한다. */
  const flush=async()=>{
    while(flushing)await flushing;
    const take=ready.slice();if(!take.length)return true;last=Date.now();
    flushing=bulkCommit(take.map(x=>x.item),w=>b.why=w).catch(()=>false);const ok=await flushing;flushing=null;
    if(!ok&&!b.why)b.why=saveWhy();again=ok?0:Date.now()+BULK_T.again;
    if(ok){ready.splice(0,take.length);saved+=take.length;const ids=new Set(take.map(x=>x.r));b.rows=b.rows.filter(r=>!ids.has(r));ids.forEach(r=>$('#blkR_'+r.id)?.remove());show()}
    else show();
    return ok;
  };
  const work=async()=>{
    while(queue.length&&!stop&&!b.halt){
      const r=queue.shift();now.add(r);show();
      const files=r.files.slice(0,PHOTO_MAX);
      const{paths:photos,bad,error}=await putPhotos(r.id,files,()=>{},r.up??=new Map()); // 다시 할 때 올린 사진은 건너뛴다
      now.delete(r);
      if(error){
        const n=(tries.get(r)||0)+1;tries.set(r,n);fails++;
        if(NO_RIGHT.test(error)||fails>=BULK_T.giveUp){stop=error;r.err='아직 다 올리지 못했어요';break}
        if(n<3)queue.push(r);else{r.err=`올리지 못했어요 (${error})`;lost++} // 이 상품만 안 되는 것이면 건너뛰고 계속한다
        show(' · 연결이 불안정해서 다시 시도하는 중');
        await new Promise(k=>setTimeout(k,Math.min(BULK_T.rest*fails,60000)));continue;
      }
      fails=0;
      if(!photos.length){r.err='사진을 열 수 없어요. JPG나 PNG로 바꿔 주세요.';lost++;continue}
      skipped+=bad.length;
      const item={id:r.id,createdAt:todayStr(),src:r.src,name:r.name,brand:r.brand,category:r.category,sub:r.sub,cost:0,supplier:r.supplier,memo:'',auto:false,pub:r.pub?'Y':'N',lead:r.lead,pubDesc:'',photos,...(r.pub?{pubAt:nowStamp()}:{}),best:r.best?'Y':'N',...(r.best?{bestAt:nowStamp()}:{})};
      ready.push({r,item});bulkLogAdd(item);show();
      if(!flushing&&Date.now()>again&&(ready.length>=BULK_T.every||Date.now()-last>BULK_T.ms))await flush();
    }
  };
  let ok=false;
  try{await Promise.all([work(),work()]);show(' · 저장하는 중');ok=await flush()}catch(e){stop=stop||e.message}
  finally{BULK_BUSY=false;shopRefresh();awake?.release().catch(()=>{})}
  if(!ok)ready.forEach(({r})=>r.err='사진은 올렸고 저장만 남았어요');
  const text=[saved?`${N(saved)}개 상품을 등록했어요.`:'',!ok&&ready.length?`${N(ready.length)}개는 사진은 다 올렸지만 저장을 마치지 못했어요. 까닭: ${b.why||saveWhy()}. ${bulkLogged(ready.map(x=>x.item))?'이 브라우저에 적어 두었으니 다시 등록을 누르거나, 관리 사이트를 다시 열면 저장돼요.':'이 창을 닫지 말고 다시 등록을 눌러 주세요. 닫으면 이 상품들은 처음부터 올려야 해요.'}`:'',
    skipped?`열 수 없는 사진 ${N(skipped)}장은 뺐어요.`:'',lost?`${N(lost)}개는 올리지 못해 남겨 두었어요.`:'',stop?(NO_RIGHT.test(stop)?'로그인이 풀려서 멈췄어요. 새로고침해서 다시 로그인한 뒤 같은 폴더를 골라 주세요.':`연결이 계속 안 돼서 멈췄어요(${stop}). 인터넷을 확인하고 다시 등록을 눌러 주세요.`):b.halt?'나머지는 등록을 누르면 이어서 올려요.':''].filter(Boolean).join(' ');
  if(ok&&!stop&&!lost&&!b.halt)b.keep=false;
  if(ok&&!stop&&!lost&&!skipped&&!b.halt){if($('#blk'))closeModal();toast(text)}
  else{b.msg=text;b.msgOk=ok&&!stop&&!lost;if($('#blk')&&$('#modalBg').classList.contains('on'))renderBulk();else alert(text)}
  if(TAB==='items')render();
}
function bulkHalt(){BULK.halt=true;renderBulk()}
/* every개나 ms마다 서버에 저장. 잇따라 giveUp번 실패하면 멈춘다(쉬는 시간이 점점 늘어 10분쯤 버틴다). */
const BULK_T={again:60000,every:50,ms:180000,rest:5000,giveUp:16};

/* 사진은 다 올렸지만 아직 서버에 저장하지 못한 상품을 이 브라우저에 적어 둔다 */
const BULK_LOG='dbl_bulk_ready';
const bulkLog=()=>{try{return JSON.parse(localStorage.getItem(BULK_LOG))||[]}catch(e){return[]}};
const bulkLogPut=l=>{try{l.length?localStorage.setItem(BULK_LOG,JSON.stringify(l)):localStorage.removeItem(BULK_LOG)}catch(e){}};
const bulkLogAdd=item=>{if(!PREVIEW)bulkLogPut([...bulkLog().filter(x=>x.id!==item.id),item])};
/* 이 상품들이 정말 적혀 있는지(브라우저 저장 공간이 꽉 차면 못 적는다) */
const bulkLogged=l=>{const s=new Set(bulkLog().map(i=>i.id));return l.every(i=>s.has(i.id))};
/* 상품들을 품목에 넣고 서버에 저장될 때까지 확인한다. 다른 기기와 부딪히거나 잠깐 끊기면 다시 한다. 저장되면 true. */
async function bulkCommit(items,why=()=>{}){
  const missing=()=>{const have=new Set([...DB.items,...DB.trash.items].map(i=>i.id));return items.filter(i=>!have.has(i.id))};
  const add=()=>{const l=missing();
    l.forEach(i=>{if(i.brand&&!brandCode(i.brand))codeList('brand').push({name:i.brand,alias:'',use:true});addCode('supplier',i.supplier);addCode('category',i.category);DB.items.push(i)});
    return l.length;
  };
  if(PREVIEW){add();return true}
  const done=()=>{const ids=new Set(items.map(i=>i.id));bulkLogPut(bulkLog().filter(i=>!ids.has(i.id)));return true};
  for(let n=0,sent=false;n<4;n++){
    if(n)await new Promise(r=>setTimeout(r,BULK_T.rest*n));
    const fresh=await bulkFresh(),was=CLOUD.saves||0;
    // 답은 못 받았지만 서버에는 이미 저장된 때: 방금 받은 자료에 다 들어 있으면 또 보내지 않는다
    if(fresh&&sent&&!missing().length){CLOUD.error=null;renderCloudNote();return done()}
    if(add()||sent||CLOUD.error){save();sent=true}
    for(let t=Date.now();(CLOUD.pending||CLOUD.saving)&&Date.now()-t<NET_WAIT.etc*2;)await new Promise(r=>setTimeout(r,200));
    if((!sent||(CLOUD.saves||0)>was)&&!CLOUD.pending&&!CLOUD.saving&&!CLOUD.error&&!missing().length)return done();
    why(CLOUD.pending||CLOUD.saving?'서버가 저장을 제때 끝내지 못했어요':saveWhy());
  }
  return false;
}
/* 지난번에 창이 닫혀 저장하지 못한 상품이 있으면 저장한다 (관리 사이트에 들어올 때) */
async function bulkRestore(){
  const l=bulkLog();if(PREVIEW||!l.length)return;
  const had=new Set([...DB.items,...DB.trash.items].map(i=>i.id)),n=l.filter(i=>!had.has(i.id)).length;
  if(await bulkCommit(l)&&n){toast(`지난번에 올리다 만 상품 ${n}개를 저장했어요`);if(canRedraw())render()}
}
/* 사진을 올리는 몇 분 사이 다른 기기에서 저장했으면, 저장이 부딪혀 방금 올린 상품이 사라지지 않게 먼저 받아 온다. 새로 받았으면 true. */
async function bulkFresh(){
  if(PREVIEW)return;
  for(let i=0;i<40&&(CLOUD.pending||CLOUD.saving);i++)await new Promise(r=>setTimeout(r,250));
  if(CLOUD.pending||CLOUD.saving)return;
  const{data}=await SB.from('app_data').select('version').eq('id','main').maybeSingle();
  return!!data&&data.version!==CLOUD.version&&await fetchData();
}
window.addEventListener('beforeunload',e=>{if(BULK_BUSY){e.preventDefault();e.returnValue=''}});
