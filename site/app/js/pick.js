/* ================= 수주에서 품목 고르기 =================
   품목명 칸에 적으면 등록된 품목을 대표 사진과 함께 보여준다. 이름이 같은 품목이 여럿이어도 사진으로 구별해 고른다.
   고른 품목은 줄의 itemId로 이어지고, 줄 앞의 작은 사진은 지금 어느 품목에 이어졌는지를 보여준다. */
const PICK_MAX=60;
let PICK=null; // 열린 목록 {i:줄, list:품목, at:키보드로 가리킨 자리}
const pickInp=i=>$('#oLines').rows[i]?.querySelector('input');
const anyItem=id=>id?DB.items.find(x=>x.id===id)||inTrash('items',id):undefined;
/* 이름(과 적었다면 브랜드)이 같은 품목들. 둘 이상이면 이름만으로는 알 수 없으므로 임의로 고르지 않는다. */
const sameNames=l=>{const nm=lineNm(l);return nm?DB.items.filter(x=>lineNm(x)===nm&&(!l.brand||(x.brand||'')===l.brand)):[]};
const isVague=l=>!anyItem(l.itemId)&&sameNames(l).length>1;
/* 줄에 이어진 품목. 번호가 없는 예전 줄은 이름과 브랜드가 같은 품목이 하나뿐일 때만 그 품목으로 본다. */
function lineItem(l){const it=anyItem(l.itemId);if(it)return it;const s=sameNames(l);return s.length===1&&(s[0].brand||'')===(l.brand||'')?s[0]:undefined}

const thumbBox=it=>it?.photos?.length?`<img src="${esc(thumbUrl(it.photos[0]))}" alt="" loading="lazy">`:'';
function lineThumb(i){const l=EDIT.lines[i],it=lineItem(l),vague=isVague(l);
  const tip=vague?'같은 이름의 품목이 여러 개예요. 눌러서 사진으로 골라 주세요':it?`${itemLabel(it)}${it.photos?.length?'':' (등록된 사진 없음)'}`:'품목 고르기';
  return`<button type="button" class="pk-th${vague?' ask':''}" tabindex="-1" title="${esc(tip)}" aria-label="${esc(tip)}" onmousedown="event.preventDefault()" onclick="pickInp(${i}).focus();pickOpen(${i})">${vague?'?':thumbBox(it)}</button>`}
function paintThumb(i){const b=$('#oLines').rows[i]?.querySelector('.pk-th');if(b)b.outerHTML=lineThumb(i)}

/* 줄을 품목에 잇고 비어 있는 칸을 채운다. 다른 품목으로 바꿀 때는 먼저 품목에서 채워졌던 값만 새 값으로 바꾸고, 직접 고친 값은 둔다. */
function linkLine(i,it){
  const l=EDIT.lines[i],old=anyItem(l.itemId),was=(k,v)=>old&&v!==''&&(old[k]||'')===v;
  if(!l.brand||it.brand||was('brand',l.brand))l.brand=it.brand||'';
  if(!num(l.cost)||(old&&num(old.cost)===num(l.cost)))l.cost=num(it.cost);
  if(!l.supplier||was('supplier',l.supplier))l.supplier=it.supplier||'';
  l.itemId=it.id;
  const f=$('#oLines').rows[i].querySelectorAll('input'); // 줄을 다시 그리지 않아야 입력하던 칸과 스크롤 자리가 그대로다
  f[1].value=l.brand;f[3].value=num(l.cost).toLocaleString('ko-KR');f[5].value=l.supplier;
  lineSet(i,'cost',l.cost);paintThumb(i);
}
function pickItem(i,id){const it=DB.items.find(x=>x.id===id);if(!it)return;
  EDIT.lines[i].name=it.name;pickInp(i).value=it.name;linkLine(i,it);pickClose();
  const q=$('#oLines').rows[i].querySelectorAll('input')[2];q.focus();q.select()}
/* 이름을 모두 지우면 새로 고르는 것으로 보고 이어진 품목도 뗀다 */
function lineName(i,v){const l=EDIT.lines[i];l.name=v;if(!v.trim())delete l.itemId;paintThumb(i);pickOpen(i)}
/* 목록에서 고르지 않고 이름만 적고 나왔을 때 */
function lineItemPick(i){const l=EDIT.lines[i];if(!lineNm(l))return;
  const cur=anyItem(l.itemId);if(cur&&lineNm(cur)===lineNm(l))return;
  let s=sameNames(l);if(!s.length)s=sameNames({name:l.name}); // 앞 품목의 브랜드가 남아 있을 수 있다
  if(s.length===1)linkLine(i,s[0]);
  else if(s.length){if(cur&&l.brand===(cur.brand||''))l.brand=$('#oLines').rows[i].querySelectorAll('input')[1].value='';delete l.itemId;paintThumb(i)}
}
function pickUnlink(i){delete EDIT.lines[i].itemId;paintThumb(i);pickClose()}

function pickFind(q){
  const words=lc(nfc(q)).split(/\s+/).filter(Boolean),index=brandIndex(codeList('brand')),full=lc(nfc(q));
  const rank=x=>{const n=lc(nfc(x.name));return n===full?0:n.startsWith(full)?1:2};
  return DB.items.filter(x=>{const n=lc(nfc(x.name));return words.every(w=>n.includes(w)||brandHas(x.brand,w,index))})
    .sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name,'ko',{numeric:true})||(b.createdAt||'').localeCompare(a.createdAt||''));
}
function pickBox(){let b=$('#pickBox');if(!b){b=document.createElement('div');b.id='pickBox';b.setAttribute('role','listbox');b.setAttribute('aria-label','등록된 품목');
  b.addEventListener('mousedown',e=>e.preventDefault()); // 목록을 누르거나 스크롤해도 입력 칸을 벗어나지 않게
  document.body.appendChild(b)}return b}
function pickOpen(i){
  const l=EDIT.lines[i],all=pickFind(l.name),list=all.slice(0,PICK_MAX),b=pickBox(),cur=lineItem(l);
  const dup=new Map();DB.items.forEach(x=>dup.set(lineNm(x),(dup.get(lineNm(x))||0)+1));
  const odd=anyItem(l.itemId)&&lineNm(l)!==lineNm(cur);
  PICK={i,list,at:-1};
  b.innerHTML=(list.length?list.map((x,n)=>`<div class="pk" role="option" id="pk${n}" aria-selected="false" onclick="pickItem(${i},'${x.id}')">
    <span class="pk-img">${thumbBox(x)||'사진 없음'}</span>
    <span class="pk-t"><b>${esc(x.name)}</b><span>${esc([x.brand,x.category,x.supplier].filter(Boolean).join(' · '))||'&nbsp;'}</span><span>${[num(x.cost)?'원가 '+won(x.cost):'',dup.get(lineNm(x))>1&&x.createdAt?'등록 '+fmtDate(x.createdAt):'',x.memo?esc(x.memo):''].filter(Boolean).join(' · ')}</span></span>
    ${cur?.id===x.id?'<span class="pk-on">선택됨</span>':''}</div>`).join('')
    :`<div class="pk-none">${DB.items.length?'등록된 품목 중에 맞는 이름이 없어요':'등록된 품목이 없어요'}</div>`)
    +(all.length>list.length?`<div class="pk-none">${all.length-list.length}개가 더 있어요. 이름을 더 적으면 좁혀져요</div>`:'')
    +(odd?`<div class="pk-foot"><button type="button" class="sm" onclick="pickUnlink(${i})">이 사진의 품목이 아니에요</button></div>`:'');
  b.classList.add('on');b.scrollTop=0;pickInp(i).setAttribute('aria-expanded','true');pickPlace();
}
function pickClose(){if(!PICK)return;const e=pickInp(PICK.i);e?.setAttribute('aria-expanded','false');e?.removeAttribute('aria-activedescendant');PICK=null;$('#pickBox').classList.remove('on')}
/* 품목 영역이 스크롤되므로 목록은 화면 위에 따로 띄우고 입력 칸에 맞춘다. 아래가 좁으면 위로 연다. */
function pickPlace(){
  if(!PICK)return;const e=pickInp(PICK.i);if(!e)return pickClose();
  const r=e.getBoundingClientRect(),w=$('#oLinesWrap').getBoundingClientRect(),b=$('#pickBox');
  if(r.bottom<=w.top||r.top>=w.bottom||r.bottom<0||r.top>innerHeight)return pickClose();
  const wd=Math.min(Math.max(r.width,440),innerWidth-24),down=innerHeight-r.bottom-16,up=r.top-16,below=down>=300||down>=up;
  b.style.width=wd+'px';b.style.left=Math.max(12,Math.min(r.left,innerWidth-wd-12))+'px';
  b.style.maxHeight=Math.min(400,below?down:up)+'px';
  b.style.top=below?r.bottom+4+'px':'auto';b.style.bottom=below?'auto':innerHeight-r.top+4+'px';
}
function pickKey(e,i){
  if(e.isComposing)return; // 한글을 조합하는 중
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();if(!PICK)return pickOpen(i);if(!PICK.list.length)return;
    const n=PICK.list.length;$('#pk'+PICK.at)?.setAttribute('aria-selected','false');
    PICK.at=e.key==='ArrowDown'?(PICK.at+1)%n:(PICK.at<=0?n:PICK.at)-1;
    const o=$('#pk'+PICK.at);o.setAttribute('aria-selected','true');o.scrollIntoView({block:'nearest'});e.target.setAttribute('aria-activedescendant',o.id);
  }else if(e.key==='Enter'&&PICK){e.preventDefault();
    if(PICK.at>=0)pickItem(i,PICK.list[PICK.at].id);else if(PICK.list.length===1)pickItem(i,PICK.list[0].id)}
  else if(e.key==='Escape'&&PICK){e.stopPropagation();pickClose()} // 수주 창은 닫지 않는다
}
window.addEventListener('scroll',e=>{if(PICK&&e.target!==$('#pickBox'))pickPlace()},true);
window.addEventListener('resize',pickPlace);
