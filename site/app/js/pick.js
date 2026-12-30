/* ================= 수주에서 품목 고르기 =================
   품목명 칸에 적으면 등록된 품목을 대표 사진과 함께 보여준다. 이름이 같은 품목이 여럿이어도 사진으로 구별해 고른다.
   고른 품목은 줄의 itemId로 이어지고, 줄 앞의 작은 사진은 지금 어느 품목에 이어졌는지를 보여준다. */
const PICK_MAX=60;
let PICK=null; // 열린 목록 {i:줄, list:품목, at:키보드로 가리킨 자리}
const pickInp=i=>$('#oLines').rows[i]?.querySelector('input');
const anyItem=id=>id?DB.items.find(x=>x.id===id)||inTrash('items',id):undefined;
/* 이름(과 적었다면 브랜드)이 같은 품목들. 둘 이상이면 이름만으로는 알 수 없으므로 임의로 고르지 않는다. */
const sameNames=l=>{const nm=lineNm(l);return nm?DB.items.filter(x=>lineNm(x)===nm&&(!l.brand||(x.brand||'')===l.brand)):[]};
/* 같은 이름의 상품이 둘 이상(브랜드가 다르거나 묶음에서 뺀 것)이라 어느 상품인지도 모르는 줄. 한 상품의 옵션을 모르는 것은 괜찮다(looseGroup). */
const isVague=l=>!anyItem(l.itemId)&&!lineItem(l)&&lineGroups(l).length>1;
/* 줄에 이어진 품목. 번호가 없는 예전 줄은 이름과 브랜드가 같은 품목이 하나뿐일 때만 그 품목으로 본다. */
function lineItem(l){const it=anyItem(l.itemId);if(it)return it;
  const s=sameNames(l);
  return s.length===1&&(s[0].brand||'')===(l.brand||'')&&(hasTail(l.name)||!groupOf(s[0].id).many)?s[0]:undefined} // 옵션이 여럿인 상품의 이름만 적은 것은 어느 옵션인지 모른다

const thumbBox=it=>it?.photos?.length?`<img src="${esc(thumbUrl(it.photos[0]))}" alt="" loading="lazy">`:'';
function lineThumb(i){const l=EDIT.lines[i],it=lineItem(l),vague=isVague(l),g=lineGroup(l);
  const tip=vague?'같은 이름의 상품이 여러 개예요. 눌러서 사진으로 골라 주세요':!it&&g?'옵션 미정. 눌러서 사진으로 고를 수 있어요':it?`${itemLabel(it)}${it.photos?.length?'':' (등록된 사진 없음)'}`:'품목 고르기';
  return`<button type="button" class="pk-th${vague?' ask':''}" tabindex="-1" title="${esc(tip)}" aria-label="${esc(tip)}" onmousedown="event.preventDefault()" onclick="pickInp(${i}).focus();${g?`optOpen(${i})`:`pickOpen(${i})`}">${vague?'?':it?thumbBox(it):g?groupPics(g.items):''}</button>`}
function paintThumb(i){const b=$('#oLines').rows[i]?.querySelector('.pk-th');if(b){b.outerHTML=lineThumb(i);$('#oLines').rows[i].querySelector('.pk-note').innerHTML=lineNote(i)}}
/* 줄이 속한 묶음(옵션을 골랐든 아니든) */
const lineGroup=l=>{const it=lineItem(l),g=it?groupOf(it.id):looseGroup(l);return g?.many?g:null};
function lineNote(i){const l=EDIT.lines[i],g=lineGroup(l);if(!g)return'';const it=lineItem(l),text=pickCostText(g.items);
  return`${it?`<span>${esc(optName(it)||'옵션 고름')}</span>`:LOOSE_TAG}<button type="button" onmousedown="event.preventDefault()" onclick="pickInp(${i}).focus();optOpen(${i})">${it?'바꾸기':'사진 보고 고르기'}</button>${!it&&text.includes('~')&&num(l.cost)===groupCost(g)?`<span title="옵션별 원가 ${text}">원가는 옵션 중 가장 높은 값</span>`:''}`}

/* 줄을 품목에 잇고 비어 있는 칸을 채운다. 다른 품목으로 바꿀 때는 먼저 품목에서 채워졌던 값만 새 값으로 바꾸고, 직접 고친 값은 둔다. */
const FILLED=new WeakMap(); // 줄 → 마지막으로 자동으로 채운 값
/* 옵션 미정일 때의 원가: 옵션마다 다르면 이익이 부풀려지지 않게 가장 높은 것. 옵션을 고르면 그 옵션의 원가로 바뀐다 */
const groupCost=g=>Math.max(...g.items.map(i=>num(i.cost)));
/* 옵션을 정하지 않고 상품으로 잇는다 */
const linkGroup=(i,g)=>linkLine(i,{many:true,brand:g.brand,cost:groupCost(g),supplier:oneValue(g.items,'supplier')});
function linkLine(i,it){
  const l=EDIT.lines[i],old=anyItem(l.itemId)||FILLED.get(l),was=(k,v)=>old&&v!==''&&(old[k]||'')===v;
  if(!l.brand||it.brand||was('brand',l.brand))l.brand=it.brand||'';
  if(!num(l.cost)||(old&&num(old.cost)===num(l.cost)))l.cost=num(it.cost)||(it.many?'':0);
  if(!l.supplier||was('supplier',l.supplier))l.supplier=it.supplier||'';
  if(it.many)delete l.itemId;else l.itemId=it.id;
  FILLED.set(l,{brand:it.brand||'',cost:num(it.cost),supplier:it.supplier||''});
  const f=$('#oLines').rows[i].querySelectorAll('input'); // 줄을 다시 그리지 않아야 입력하던 칸과 스크롤 자리가 그대로다
  f[1].value=l.brand;f[3].value=num(l.cost)?num(l.cost).toLocaleString('ko-KR'):it.many?'':'0';f[5].value=l.supplier;
  lineSet(i,'cost',l.cost);paintThumb(i);
}
function pickItem(i,id){
  const g=groupById(id);if(g){EDIT.lines[i].name=pickInp(i).value=g.name;linkGroup(i,g);optOpen(i);return} // 상품을 먼저 넣고, 알면 옵션까지
  const it=DB.items.find(x=>x.id===id);if(!it)return;
  EDIT.lines[i].name=it.name;pickInp(i).value=it.name;linkLine(i,it);pickClose();
  const q=$('#oLines').rows[i].querySelectorAll('input')[2];q.focus();q.select()}
/* 이름을 모두 지우면 새로 고르는 것으로 보고 이어진 품목도 뗀다 */
function lineName(i,v){const l=EDIT.lines[i];l.name=v;if(!v.trim())delete l.itemId;paintThumb(i);pickOpen(i)}
/* 목록에서 고르지 않고 이름만 적고 나왔을 때 */
function lineItemPick(i){const l=EDIT.lines[i];if(!lineNm(l))return;
  const cur=anyItem(l.itemId);if(cur&&(lineNm(cur)===lineNm(l)||groupOf(cur.id)?.many&&groupOf(cur.id)===lineGroups(l)[0]))return;
  const one=sameNames(l);if(one.length===1&&hasTail(l.name)){linkLine(i,one[0]);return}
  let s=lineGroups(l);if(!s.length)s=lineGroups({name:l.name}); // 앞 품목의 브랜드가 남아 있을 수 있다
  if(s.length===1){if(s[0].many){pickInp(i).value=l.name=s[0].name;linkGroup(i,s[0])}else linkLine(i,s[0].items[0])}
  else if(s.length){if(cur&&l.brand===(cur.brand||''))l.brand=$('#oLines').rows[i].querySelectorAll('input')[1].value='';delete l.itemId;paintThumb(i)}
}
function pickUnlink(i){delete EDIT.lines[i].itemId;paintThumb(i);pickClose()}

const KO_SORT=new Intl.Collator('ko',{numeric:true}); // 하나를 만들어 두고 쓰면 localeCompare보다 훨씬 빠르다
function pickFind(q){
  const words=lc(nfc(q)).split(/\s+/).filter(Boolean),index=brandIndex(codeList('brand')),full=lc(nfc(q));
  const rank=x=>{const n=lc(nfc(x.name));return n===full?0:n.startsWith(full)?1:2};
  return DB.items.filter(x=>{const n=lc(nfc(x.name));return words.every(w=>n.includes(w)||brandHas(x.brand,w,index))})
    .map(x=>[rank(x),x]).sort(([p,a],[q,b])=>p-q||KO_SORT.compare(a.name,b.name)||(b.createdAt||'').localeCompare(a.createdAt||'')).map(x=>x[1]);
}
/* 찾은 품목을 상품마다 하나로. 옵션이 여럿인 상품은 묶음 하나로 보인다 */
const pickGroups=a=>[...new Set(a.map(x=>groupOf(x.id)))].map(g=>g.many?g:g.items[0]);
/* 옵션을 사진으로 고르는 목록. 이미 상품으로 들어가 있으므로 모르면 그냥 닫아도 된다 */
function optOpen(i){
  const l=EDIT.lines[i],g=lineGroup(l);if(!g)return pickOpen(i);
  const it=lineItem(l),b=pickBox();PICK={i,list:g.items,at:-1,opt:true};
  b.innerHTML=`<div class="op-head"><span><b>${it?'다른 옵션으로 바꾸기':'어느 것인지 알면 사진을 누르세요'}</b><br>몰라도 상품으로 들어가요. 나중에 수주에서 고를 수 있어요</span><button type="button" class="sm" onclick="optNone(${i})">${it?'옵션 미정으로':'옵션 미정으로 두기'}</button></div>
  <div class="op-grid">${g.items.map((x,n)=>`<div class="op" role="option" id="pk${n}" aria-selected="false" onclick="pickItem(${i},'${x.id}')"><span class="op-img${it?.id===x.id?' on':''}">${thumbBox(x)||'사진 없음'}</span><b>${esc(optName(x))||'&nbsp;'}</b><span>${num(x.cost)?won(x.cost):'&nbsp;'}</span></div>`).join('')}</div>`;
  b.classList.add('on');b.scrollTop=0;pickInp(i).setAttribute('aria-expanded','true');pickPlace();
}
function optNone(i){const g=lineGroup(EDIT.lines[i]);if(g){pickInp(i).value=EDIT.lines[i].name=g.name;linkGroup(i,g)}pickClose()}
function pickBox(){let b=$('#pickBox');if(!b){b=document.createElement('div');b.id='pickBox';b.setAttribute('role','listbox');b.setAttribute('aria-label','등록된 품목');
  b.addEventListener('mousedown',e=>e.preventDefault()); // 목록을 누르거나 스크롤해도 입력 칸을 벗어나지 않게
  document.body.appendChild(b)}return b}
function pickOpen(i){
  const l=EDIT.lines[i],all=pickGroups(pickFind(l.name)),list=all.slice(0,PICK_MAX),b=pickBox(),cur=lineItem(l);
  const dup=new Map();DB.items.forEach(x=>dup.set(lineNm(x),(dup.get(lineNm(x))||0)+1));
  const odd=anyItem(l.itemId)&&lineNm(l)!==lineNm(cur);
  PICK={i,list,at:-1};
  b.innerHTML=(list.length?list.map((x,n)=>`<div class="pk" role="option" id="pk${n}" aria-selected="false" onclick="pickItem(${i},'${x.id}')">
    ${x.many?groupPics(x.items):`<span class="pk-img">${thumbBox(x)||'사진 없음'}</span>`}
    <span class="pk-t"><b>${esc(x.name)}</b><span>${esc([x.brand,x.many?optCount(x.items.length):optName(x),x.many?oneValue(x.items,'category'):x.category,x.many?'':x.supplier].filter(Boolean).join(' · '))||'&nbsp;'}</span><span>${[x.many?(pickCostText(x.items)?'원가 '+pickCostText(x.items):''):num(x.cost)?'원가 '+won(x.cost):'',!x.many&&dup.get(lineNm(x))>1&&x.createdAt?'등록 '+fmtDate(x.createdAt):'',x.memo?esc(x.memo):''].filter(Boolean).join(' · ')}</span></span>
    ${(x.many?lineGroup(l)===x:cur?.id===x.id)?'<span class="pk-on">선택됨</span>':''}</div>`).join('')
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
  const side=PICK?.opt&&{ArrowRight:'ArrowDown',ArrowLeft:'ArrowUp'}[e.key],key=side||e.key; // 옵션은 옆으로 나란히 있다
  if(key==='ArrowDown'||key==='ArrowUp'){
    e.preventDefault();if(!PICK)return pickOpen(i);if(!PICK.list.length)return;
    const n=PICK.list.length;$('#pk'+PICK.at)?.setAttribute('aria-selected','false');
    PICK.at=key==='ArrowDown'?(PICK.at+1)%n:(PICK.at<=0?n:PICK.at)-1;
    const o=$('#pk'+PICK.at);o.setAttribute('aria-selected','true');o.scrollIntoView({block:'nearest'});e.target.setAttribute('aria-activedescendant',o.id);
  }else if(e.key==='Enter'&&PICK){e.preventDefault();
    if(PICK.at>=0)pickItem(i,PICK.list[PICK.at].id);else if(PICK.opt)pickClose();else if(PICK.list.length===1)pickItem(i,PICK.list[0].id)}
  else if(e.key==='Escape'&&PICK){e.stopPropagation();pickClose()} // 수주 창은 닫지 않는다
}
window.addEventListener('scroll',e=>{if(PICK&&e.target!==$('#pickBox'))pickPlace()},true);
window.addEventListener('resize',pickPlace);
