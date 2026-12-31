/* ================= 품목 ================= */
/* 사진은 Supabase 보관함(item-photos)에 올리고 품목에는 파일 경로만 저장한다. 미리보기에서는 올리지 않고 화면에만 둔다. */
let ITEM_PHOTOS=[],ITEM_NEW_ID='',PHOTO_BUSY=0;
const PHOTO_MAX=50;
const photoUrl=p=>/^data:/.test(p)?p:`${CONFIG.SUPABASE_URL}/storage/v1/object/public/item-photos/${p}`;
/* 작은 사진: 작은 사진을 함께 올린 것(_t.jpg)만 있고, 예전에 올린 사진은 큰 사진을 그대로 쓴다 */
const thumbUrl=p=>photoUrl(p.replace(/_t\.jpg$/,'_s.jpg'));
function renderPhotos(){
  const el=$('#iPhotos');if(!el)return;
  el.innerHTML=ITEM_PHOTOS.map((p,i)=>`<div class="ph"><button type="button" class="ph-open" onclick="photoZoom(ITEM_PHOTOS,${i},$('#iName')?.value)" aria-label="사진 ${i+1} 크게 보기"><img src="${esc(thumbUrl(p))}" alt="" loading="lazy"></button>
    <div class="row">${i?`<button class="sm" onclick="ITEM_PHOTOS.unshift(ITEM_PHOTOS.splice(${i},1)[0]);renderPhotos()">대표로</button>`:'<span class="small muted">대표 사진</span>'}<button class="sm danger" onclick="ITEM_PHOTOS.splice(${i},1);renderPhotos()">빼기</button></div></div>`).join('')
    +(ITEM_PHOTOS.length<PHOTO_MAX?`<label class="btn"><span id="iProg">${PHOTO_BUSY?'올리는 중...':'+ 사진 추가'}</span><input type="file" id="iFile" accept="image/*" multiple style="display:none" onchange="addPhotos(this.files)" ${PHOTO_BUSY?'disabled':''}></label>`:'');
}
async function shrinkPhoto(f,max){
  const b=await createImageBitmap(f);const k=Math.min(1,max/Math.max(b.width,b.height));
  const c=document.createElement('canvas');c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);b.close();
  return c; // 새로 그리면서 촬영 위치 같은 사진 속 정보도 함께 빠진다
}
/* 사진 한 장을 네 크기로 줄여서 올린다. 품목에는 큰 사진 경로만 저장한다.
   큰 사진(_2k_t.jpg, 확대해서 볼 때) · 중간 사진(_2k_m.jpg, 고객용 목록과 상품 창) · 작은 사진(_2k_s.jpg) · 카드 사진(_2k_c.jpg, 고객용 목록)
   결과: {path} 올림 / {bad} 열 수 없는 사진 / {error} 올리기 실패 */
const NO_RIGHT=/jwt|unauthorized|row-level|security policy/i; // 로그인이 풀린 경우라 다시 해도 소용없다
const PHOTO_BIG=2000,PHOTO_MID=1200,PHOTO_SMALL=240,PHOTO_CARD=560;
/* 보관함은 한 장에 2MB까지라, 무늬가 복잡해서 넘는 사진만 화질을 조금씩 낮춘다 */
async function photoBlob(c,q){let b;for(const k of[1,.92,.82,.7,.5]){b=await new Promise(r=>c.toBlob(r,'image/jpeg',q*k));if(!b)throw new Error('사진을 줄이지 못했어요');if(b.size<2e6)break}return b}
/* 답이 오지 않는 일을 끝없이 기다리지 않는다 */
const within=(p,ms,msg)=>{let t;return Promise.race([p,new Promise((_,no)=>t=setTimeout(()=>no(Object.assign(new Error(msg),{late:true})),ms))]).finally(()=>clearTimeout(t))};
const PHOTO_WAIT={read:60000,send:120000,again:[1000,4000,15000]}; // again: 올리기에 실패했을 때 다시 해 보기까지 쉬는 시간
async function putPhoto(id,f){try{return await putPhotoNow(id,f)}catch(e){return{error:e.message}}}
async function putPhotoNow(id,f){
  let big,mid,small,card;try{big=await within(shrinkPhoto(f,PHOTO_BIG),PHOTO_WAIT.read,'PC에서 사진 파일을 읽지 못했어요');if(!PREVIEW){mid=await shrinkPhoto(big,PHOTO_MID);small=await shrinkPhoto(mid,PHOTO_SMALL);card=await shrinkPhoto(mid,PHOTO_CARD)}}catch(e){if(e.late)throw e;return{bad:true}}
  if(PREVIEW)return{path:big.toDataURL('image/jpeg',.85)};
  const base=`${id}/${uid()}_2k`;
  const up=async(c,path,q)=>{
    const blob=await photoBlob(c,q);
    for(let n=0;;n++){
      const{error}=await within(SB.storage.from('item-photos').upload(path,blob,{contentType:'image/jpeg',cacheControl:'31536000'}),PHOTO_WAIT.send,'서버가 답하지 않아요').catch(error=>({error}));
      if(!error||(n&&/exists/i.test(error.message)))return''; // 다시 시도했더니 이미 있으면 처음에 올라간 것
      if(n>=PHOTO_WAIT.again.length||NO_RIGHT.test(error.message))return error.message;
      await new Promise(r=>setTimeout(r,PHOTO_WAIT.again[n])); // 잠깐 끊긴 것일 수 있어 다시
    }
  };
  const errs=await Promise.all([up(big,base+'_t.jpg',.85),up(mid,base+'_m.jpg',.85),up(small,base+'_s.jpg',.75),up(card,base+'_c.jpg',.8)]),error=errs.find(Boolean);
  return error?{error}:{path:base+'_t.jpg'};
}
/* 여러 장을 4장씩 동시에 올리고 고른 순서대로 결과를 돌려준다. 하나라도 올리기에 실패하면 새로 시작하지 않는다.
   done(파일 → 결과)을 넘기면 이미 올린 사진은 건너뛴다. */
async function putPhotos(id,files,onStep=()=>{},done=new Map()){
  const out=files.map(f=>done.get(f));let next=0,stop=false;
  const work=async()=>{while(next<files.length&&!stop){const i=next++;if(out[i])continue;
    const p=await putPhoto(id,files[i]);out[i]=p;if(p.error)stop=true;else done.set(files[i],p);onStep(out.filter(x=>x&&!x.error).length)}};
  await Promise.all([1,2,3,4].map(work));
  return{paths:out.filter(p=>p?.path).map(p=>p.path),bad:files.filter((f,i)=>out[i]?.bad),error:out.find(p=>p?.error)?.error||''};
}
async function addPhotos(files){
  const list=ITEM_PHOTOS,id=ITEM_NEW_ID; // 올리는 사이 다른 품목 창을 열어도 섞이지 않게
  const room=PHOTO_MAX-list.length,picked=[...files].slice(0,room),over=files.length-picked.length;
  PHOTO_BUSY=1;renderPhotos();
  const r=await putPhotos(id,picked,n=>{const el=$('#iProg');if(el)el.textContent=`올리는 중 ${n}/${picked.length}`});
  list.push(...r.paths);PHOTO_BUSY=0;renderPhotos();
  const msg=[r.bad.length?`열 수 없는 사진 ${r.bad.length}장은 뺐어요. JPG나 PNG로 올려주세요.\n${r.bad.slice(0,5).map(f=>f.name).join(', ')}`:'',r.error?'사진을 모두 올리지 못했어요: '+r.error:'',over?`사진은 ${PHOTO_MAX}장까지라 ${over}장은 뺐어요.`:''].filter(Boolean).join('\n\n');
  if(msg)alert(msg);
}
/* 고객이 누른 하트 수: 품목 번호 → {n:지금까지, m:최근 30일}. 서버(setup/5_하트_설정.sql)에서 읽기만 하고 품목 자료에는 저장하지 않는다.
   아직 못 읽었으면 null이고 화면에는 '-'로 보인다. */
let LIKES=null,LIKES_AT=0;
const likeN=id=>LIKES?.[id]?.n||0;
const likeText=id=>LIKES?`${likeN(id).toLocaleString('ko-KR')}개 (최근 30일 ${(LIKES[id]?.m||0).toLocaleString('ko-KR')}개)`:'';
async function loadLikes(){ // 품목 화면을 열 때 읽고, 1분 안에는 다시 읽지 않는다
  if(Date.now()-LIKES_AT<60000)return;LIKES_AT=Date.now();
  if(PREVIEW){LIKES=Object.fromEntries(DB.items.map((i,x)=>[i.id,{n:x*7%23,m:x*7%23>>1}]));return}
  const{data,error}=await SB.rpc('like_stats');if(error)return;
  const changed=JSON.stringify(data)!==JSON.stringify(LIKES);LIKES=data;
  if(changed&&TAB==='items'&&canRedraw())render();
}
/* 고객 공개·숨김: 품목 하나는 바로 바꾸고, 여러 개(묶인 옵션 포함)는 공개할지 숨길지 물어본 뒤 한꺼번에 바꾼다.
   공개와 비공개가 섞여 있을 때 뜻하지 않게 고객에게 공개되지 않도록 버튼을 둘로 나눈다. */
let PUBS=null; // 바꿀 품목 번호
function pubModal(){
  const picks=itemPicks(),list=DB.items.filter(i=>picks.has(i.id)),n=x=>x.toLocaleString('ko-KR');
  if(!list.length){toast(picks.size?'삭제된 품목은 공개할 수 없어요':'먼저 표에서 품목을 선택하세요');return}
  PUBS=new Set(list.map(i=>i.id));
  if(list.length===1)return pubSet(list[0].pub!=='Y');
  const open=list.filter(i=>i.pub==='Y').length,hid=list.length-open,bare=list.filter(i=>i.pub!=='Y'&&!i.photos?.length).length;
  openModal(`<h2>고객 공개·숨김 <button onclick="closeModal()">닫기</button></h2>
  <p style="margin-top:0">선택한 품목 <b>${n(list.length)}개</b>를 한꺼번에 바꿔요. 지금 공개 ${n(open)}개, 비공개 ${n(hid)}개예요.</p>
  ${bare?`<div class="hint">비공개 품목 중 ${n(bare)}개는 사진이 없어요.</div>`:''}
  <div class="foot"><button onclick="closeModal()">취소</button><button onclick="pubSet(false)" ${open?'':'disabled'}>모두 숨기기</button><button class="primary" onclick="pubSet(true)" ${hid?'':'disabled'}>모두 공개</button></div>`);
}
function pubSet(on){
  const list=DB.items.filter(i=>PUBS.has(i.id)),todo=list.filter(i=>(i.pub==='Y')!==on),many=PUBS.size>1;
  todo.forEach(i=>{i.pub=on?'Y':'N';if(on)i.pubAt=nowStamp()});
  if(todo.length)save();if(many)closeModal();render();
  toast(!todo.length?'바뀐 품목이 없어요':(many?`품목 ${todo.length.toLocaleString('ko-KR')}개를 `:'')+(on?'고객용 사이트에 공개했어요':'고객용 사이트에서 숨겼어요'));
}
/* 베스트: 고객용 사이트 목록 위의 슬라이드에 나온다(최근에 지정한 것부터). 표에서 여러 개를 골라 한꺼번에 지정하거나 뺀다. */
function toggleBest(){
  const picks=itemPicks(),list=DB.items.filter(i=>picks.has(i.id));
  if(!list.length){toast(picks.size?'삭제된 품목은 베스트로 지정할 수 없어요':'먼저 표에서 품목을 선택하세요');return}
  const on=list.some(i=>i.best!=='Y'),todo=list.filter(i=>(i.best==='Y')!==on); // 하나라도 베스트가 아니면 모두 지정, 모두 베스트면 뺀다
  todo.forEach(i=>{i.best=on?'Y':'N';if(on)i.bestAt=nowStamp()});
  const hid=on?todo.filter(i=>i.pub!=='Y').length:0;
  save();render();toast(on?`${todo.length}개를 베스트로 지정했어요${hid?`. 비공개인 ${hid}개는 공개해야 고객에게 보여요`:''}`:`${todo.length}개를 베스트에서 뺐어요`);
}
/* ---------- 품목명 바꾸기: 수주에 적힌 이름도 함께 ----------
   수주의 품목 줄은 품목 번호(itemId)와 이름을 함께 갖고 있고, 고객용 주문 조회는 그 이름을 그대로 읽는다. 그래서 품목명을 바꿀 때 연결된 줄의 이름도 바꾼다.
   - 번호가 없는 예전 줄은 이름과 브랜드가 같은 품목이 하나뿐일 때만 같은 품목으로 보고, 이때 번호도 채운다.
   - 수주에서 직접 다르게 고쳐 적은 이름은 두고, 품목 상세에서 맞출 수 있게 한다(itemOdd). */
const lineNm=l=>String(l.name||'').trim();
function itemLines(i,orders){
  const nm=lineNm(i),br=i.brand||'',only=!groupOf(i.id)?.many&&[...DB.items,...DB.trash.items].filter(x=>lineNm(x)===nm&&(x.brand||'')===br).length===1;
  return orders.flatMap(o=>o.lines||[]).filter(l=>lineNm(l)===nm&&(l.itemId?l.itemId===i.id:only&&(l.brand||'')===br));
}
function renameItem(i,name){if(i.name===name)return;
  itemLines(i,[...DB.orders,...DB.trash.orders]).forEach(l=>{l.name=name;l.itemId=i.id});i.name=name}
const itemOdd=i=>[...DB.orders,...DB.trash.orders].flatMap(o=>o.lines||[]).filter(l=>l.itemId===i.id&&lineNm(l)!==lineNm(i));
function fixOdd(id){const i=DB.items.find(x=>x.id===id);if(!i)return;const odd=itemOdd(i);
  if(!odd.length||!confirm(`수주에 적힌 이름 ${odd.length}곳을 '${i.name}'(으)로 맞출까요?`))return;
  odd.forEach(l=>l.name=i.name);save();render();itemDetail(id);toast('수주에 적힌 이름을 맞췄어요')}
/* ---------- 품목명 끝의 괄호 숫자 정리: "아르기닌티셔츠(1)" → "아르기닌티셔츠" ----------
   바뀔 이름을 먼저 보여주고 고른 것만 바꾼다. */
const cutTail=s=>{s=String(s??'').trim();return s.replace(/(?:\s*[(（]\s*\d+\s*[)）])+$/,'').trim()||s}; // 괄호 숫자뿐인 이름은 그대로 둔다
const hasTail=s=>cutTail(s)!==String(s??'').trim();
const sameItem=(a,b)=>lc(nfc(a.name))===lc(nfc(b.name))&&(!a.brand||!b.brand||brandName(a.brand)===brandName(b.brand));
let TAILS=[]; // {id,old,name(새 이름),brand,on}
/* 지금 고른 대로 바꿨을 때 이름이 같아지는 다른 품목이 있는지 */
function tailClash(r){const to=new Map(TAILS.filter(t=>t.on).map(t=>[t.id,t.name]));
  return DB.items.some(i=>i.id!==r.id&&sameItem({name:to.get(i.id)??i.name,brand:i.brand},r))}
function tailModal(){
  TAILS=DB.items.filter(i=>hasTail(i.name)).map(i=>({id:i.id,old:i.name,name:cutTail(i.name),brand:i.brand||'',on:false}))
    .sort((a,b)=>a.old.localeCompare(b.old,'ko',{numeric:true}));
  if(!TAILS.length){toast('이름 끝에 괄호 숫자가 있는 품목이 없어요');return}
  TAILS.forEach(r=>{r.on=!tailClash(r);const i=DB.items.find(x=>x.id===r.id),ls=new Set(itemLines(i,DB.orders));r.used=DB.orders.filter(o=>o.lines.some(l=>ls.has(l))).length}); // 이름이 겹치면 앞의 하나만 고르고 나머지는 꺼 둔다
  openModal(`<h2>품목명 끝 괄호 숫자 정리 <button onclick="closeModal()">닫기</button></h2>
  <p style="margin-top:0">체크한 품목만 새 이름으로 바뀌어요. 새 이름은 직접 고칠 수도 있어요.</p>
  <div class="grid-wrap"><table class="grid tail-grid"><thead><tr><th style="width:40px"><input type="checkbox" id="tlAll" aria-label="모두 선택" onchange="tailAll(this.checked)"></th><th style="width:130px">브랜드</th><th>지금 이름</th><th>새 이름</th><th class="n" style="width:80px">수주</th></tr></thead><tbody>
  ${TAILS.map(r=>`<tr id="tlR_${r.id}"><td><input type="checkbox" aria-label="바꾸기" onchange="tailSet('${r.id}','on',this.checked)"></td><td>${esc(r.brand)}</td><td>${esc(r.old)}</td>
    <td><input aria-label="새 이름" value="${esc(r.name)}" autocomplete="off" onchange="tailSet('${r.id}','name',this.value.trim())"><div class="blk-note"></div></td><td class="n">${r.used?r.used+'건':'-'}</td></tr>`).join('')}</tbody></table></div>
  <div class="hint">이미 입력한 수주에 적힌 품목명도 함께 바뀌어요. 금액과 판매 기록은 그대로예요. 공개한 품목은 고객용 사이트에서도 새 이름으로 보여요.</div>
  <div class="foot"><button onclick="closeModal()">취소</button><button class="primary" id="tlGo" onclick="tailSave()"></button></div>`);
  tailSync();
}
/* 한 줄을 바꾸면 다른 줄의 겹침 표시도 달라지므로 표시만 모두 새로 쓴다(입력 칸은 다시 그리지 않는다) */
function tailSync(){
  TAILS.forEach(r=>{const tr=$('#tlR_'+r.id);tr.classList.toggle('off',!r.on);tr.querySelector('[type=checkbox]').checked=r.on;
    tr.querySelector('.blk-note').innerHTML=!r.name?'<span class="neg">새 이름을 적어 주세요</span>':tailClash(r)?`<span class="badge b-warn">${r.on?'같은 이름의 품목이 있어요':'바꾸면 다른 품목과 이름이 같아져요'}</span>`:''});
  const n=TAILS.filter(r=>r.on).length,go=$('#tlGo');go.textContent=`${n}개 이름 바꾸기`;go.disabled=!n;$('#tlAll').checked=n===TAILS.length;
}
function tailSet(id,k,v){const r=TAILS.find(x=>x.id===id);r[k]=v;if(k==='name')r.on=!!v;tailSync()}
function tailAll(on){TAILS.forEach(r=>r.on=on);tailSync()}
function tailSave(){
  const todo=TAILS.filter(r=>r.on);if(!todo.length)return;
  if(todo.some(r=>!r.name)){alert('새 이름이 비어 있는 품목이 있어요. 이름을 적거나 체크를 꺼 주세요.');return}
  const same=todo.filter(tailClash).length;
  if(same&&!confirm(`다른 품목과 이름이 같아지는 품목이 ${same}개 있어요.\n품목은 합쳐지지 않고 따로 남지만, 수주를 입력할 때 이름만으로 구별할 수 없어요.\n\n그래도 바꿀까요?`))return;
  let n=0;
  todo.forEach(r=>{const i=DB.items.find(x=>x.id===r.id);if(!i||i.name!==r.old||r.name===r.old)return; // 창을 열어 둔 사이 다른 기기에서 바뀌거나 삭제된 품목은 건드리지 않는다
    renameItem(i,r.name);n++});
  closeModal();if(n)save();render();toast(n?`품목 ${n}개의 이름을 바꿨어요`:'바뀐 이름이 없어요');
}
/* ---------- 여러 품목의 분류와 상세분류를 한꺼번에 ----------
   표에서 고른 품목에, 고른 것이 없으면 조회한 품목 모두에 넣는다. 이미 등록한 품목이 많아 하나씩 고칠 수 없기 때문이다. */
let CATS=null; // {ids:바꿀 품목 번호, all:조회한 것 모두인지}
function catModal(){
  const picks=itemPicks(),all=!picks.size,ids=all?new Set((GRIDS.items?.rows||[]).flatMap(r=>(r._m||[r]).map(x=>x.id))):picks;
  const list=DB.items.filter(i=>ids.has(i.id));
  if(!list.length){toast(picks.size?'삭제된 품목은 분류를 바꿀 수 없어요':'먼저 품목을 조회하거나 표에서 선택하세요');return}
  CATS={ids:new Set(list.map(i=>i.id)),all};
  const cat=oneValue(list,'category'),names=codeNames('category');if(cat&&!names.includes(cat))names.push(cat);
  openModal(`<h2>분류 지정 <button onclick="closeModal()">닫기</button></h2>
  <p style="margin-top:0">${all?'조회한':'선택한'} 품목 <b>${list.length.toLocaleString('ko-KR')}개</b>${all?' 모두':''}에 넣어요.${all?' 일부만 바꾸려면 닫고 표에서 먼저 선택해 주세요.':''}</p>
  <div class="grid2"><label class="f">분류<select id="ctCat" onchange="subSync($('#ctSub'),this.value)"><option value="">고르기</option>${names.map(n=>`<option value="${esc(n)}" ${n===cat?'selected':''}>${esc(n)}</option>`).join('')}</select></label>
  <label class="f">상세분류<select id="ctSub"></select></label></div>
  <div class="hint">상세분류 이름은 공통코드의 품목 분류에서 추가해요.</div>
  <div class="foot"><button onclick="closeModal()">취소</button><button class="primary" onclick="catSave()">저장</button></div>`);
  subSync($('#ctSub'),cat,cat?oneValue(list,'sub'):'');
}
function catSave(){
  const category=$('#ctCat').value,sub=$('#ctSub').value;if(!category){alert('분류를 골라 주세요');return}
  const list=DB.items.filter(i=>CATS.ids.has(i.id)),todo=list.filter(i=>(i.category||'')!==category||(i.sub||'')!==sub);
  if(CATS.all&&todo.length&&!confirm(`조회한 품목 ${list.length.toLocaleString('ko-KR')}개를 모두 '${catText({category,sub})}'(으)로 바꿀까요?`))return;
  todo.forEach(i=>{i.category=category;i.sub=sub});
  if(todo.length)save();closeModal();render();toast(todo.length?`품목 ${todo.length.toLocaleString('ko-KR')}개의 분류를 바꿨어요`:'바뀐 품목이 없어요');
}
function itemModal(id){
  const i=id?DB.items.find(x=>x.id===id):{name:'',brand:'',category:'',cost:'',supplier:'',memo:''};
  ITEM_PHOTOS=[...(i.photos||[])];ITEM_NEW_ID=id||uid();
  openModal(`<h2>${id?'품목 수정':'품목 등록'} <button onclick="closeModal()">닫기</button></h2>
  <div class="grid3">
   <label class="f">브랜드<input id="iBrand" list="dlBrands" value="${esc(i.brand||'')}" placeholder="목록에서 고르기" onchange="this.value=brandName(this.value)" autocomplete="off"></label>
   <label class="f">품목명<input id="iName" value="${esc(i.name)}"></label>
   <label class="f">분류<input id="iCat" list="dlCategories" value="${esc(i.category||'')}" placeholder="가방, 지갑, 신발..." oninput="subSync($('#iSub'),this.value.trim())"></label>
   <label class="f">상세분류<select id="iSub"></select></label>
   <label class="f">기본 원가<input id="iCost" inputmode="numeric" value="${i.cost===''?'':num(i.cost).toLocaleString('ko-KR')}"></label>
   <label class="f">공급처 (가져오는 분)<input id="iSup" list="dlSuppliers" value="${esc(i.supplier||'')}"></label>
   <label class="f">예상 납기 (고객 화면에는 안 보임)<input id="iLead" value="${esc(i.lead||'')}" placeholder="예: 2~3주" maxlength="30"></label>
   <label class="f" style="grid-column:span 2">메모<input id="iMemo" value="${esc(i.memo||'')}"></label>
  </div><div class="hint">${id?'품목명을 바꾸면 이미 입력한 수주에도 바뀐 이름으로 나와요. ':''}기본 원가는 수주 입력 때 자동으로 채워지는 값이에요. 판매가는 주문마다 수주에서 입력하고, 집계도 수주에 입력한 금액으로 계산됩니다.</div>
  <h3 style="margin-top:22px">고객용 사이트</h3>
  <label class="row"><input type="checkbox" id="iPub" ${i.pub==='Y'?'checked':''}> 고객에게 공개 (물품 찾기에 나와요)</label>
  <label class="row" style="margin-top:10px"><input type="checkbox" id="iBest" ${i.best==='Y'?'checked':''}> 베스트 (제품 목록 위의 슬라이드에 나와요. 공개한 품목만 보여요)</label>
  <div class="grid3" style="margin-top:14px">
   <label class="f" style="grid-column:span 3">고객용 설명<input id="iPubDesc" value="${esc(i.pubDesc||'')}" placeholder="색상, 소재, 크기 등" maxlength="300"></label>
  </div>
  <div class="photos" id="iPhotos"></div>
  <div class="hint">원가, 공급처, 메모는 고객용 사이트로 나가지 않아요. 가격은 '가격 문의'로 표시돼요.</div>
  <div class="foot"><button onclick="closeModal()">취소</button><button class="primary" onclick="saveItem('${id||''}')">저장</button></div>`);
  subSync($('#iSub'),i.category||'',i.sub||'');renderPhotos();
}
function saveItem(id){
  if(PHOTO_BUSY){alert('사진을 올리는 중이에요. 잠시 후 저장해 주세요.');return}
  const name=$('#iName').value.trim();if(!name){alert('품목명을 입력해주세요');return}
  const brand=askBrand($('#iBrand').value);if(brand===null)return;
  const v={name,brand,category:$('#iCat').value.trim(),sub:$('#iSub').value,cost:num($('#iCost').value),supplier:$('#iSup').value.trim(),memo:$('#iMemo').value.trim(),auto:false,
    pub:$('#iPub').checked?'Y':'N',best:$('#iBest').checked?'Y':'N',lead:$('#iLead').value.trim(),pubDesc:$('#iPubDesc').value.trim(),photos:ITEM_PHOTOS};
  if(v.pub==='Y'&&DB.items.find(x=>x.id===id)?.pub!=='Y')v.pubAt=nowStamp();
  if(v.best==='Y'&&DB.items.find(x=>x.id===id)?.best!=='Y')v.bestAt=nowStamp();
  addCode('supplier',v.supplier);addCode('category',v.category);
  const cur=DB.items.find(x=>x.id===id);if(cur)renameItem(cur,name); // 브랜드를 바꾸기 전 값으로 수주를 찾는다
  if(id)Object.assign(cur,v);else DB.items.push({id:ITEM_NEW_ID,createdAt:todayStr(),...v});
  save();closeModal();render();toast(id?'품목을 수정했어요':'품목을 등록했어요');
}
function delItem(id){if(!DB.items.some(x=>x.id===id)){toast('이미 삭제된 품목이에요');return}if(!confirm("품목을 삭제할까요? (이미 입력한 수주 기록은 그대로 남아요)\n삭제한 품목은 '삭제 여부 Y'로 조회해서 복원할 수 있어요."))return;softDelete('items',id);closeModal();save();render()}