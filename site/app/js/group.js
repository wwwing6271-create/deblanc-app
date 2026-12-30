/* ================= 같은 상품 묶기 =================
   브랜드와 품목명이 같은 품목들을 한 상품으로 보고, 각각을 그 상품의 옵션(색상·소재 등)으로 다룬다.
   - 묶음은 저장하지 않고 볼 때마다 계산한다. 품목 자료는 합치거나 지우지 않으므로 언제든 하나씩 볼 수 있다.
   - 수주는 옵션을 몰라도 상품으로 넣을 수 있다. 그런 줄은 itemId 없이 이름과 브랜드만 갖고, 화면에는 '옵션 미정'으로 보인다.
   - 띄어쓰기, 대소문자, 이름 끝의 괄호 숫자만 다른 것도 같은 상품으로 본다.
   - 이름은 같지만 다른 상품이면 품목에 solo:'Y'를 붙여 묶음에서 뺀다. 옵션 이름(opt)은 적지 않아도 된다. */
const groupName=s=>lc(nfc(cutTail(s))).replace(/\s+/g,'');
const groupKey=x=>groupName(x.name)+'|'+lc(nfc(x.brand||''));
let GROUP_IX=null; // 한 번 그리는 동안만 쓰는 색인
function groupIx(){
  if(!GROUP_IX||GROUP_IX.src!==DB.items||GROUP_IX.n!==DB.items.length){
    const keys=new Map(),names=new Map(),byItem=new Map();
    DB.items.forEach(it=>{const solo=it.solo==='Y',k=solo?'solo:'+it.id:groupKey(it);let g=keys.get(k);
      if(!g){g={items:[]};keys.set(k,g);const n=groupName(it.name);if(!names.has(n))names.set(n,[]);names.get(n).push(g)}
      g.items.push(it);byItem.set(it.id,g)});
    keys.forEach(g=>{const f=g.items[0];g.id='g:'+f.id;g.name=g.items.length>1?cutTail(f.name):f.name;g.brand=f.brand||'';g.many=g.items.length>1});
    GROUP_IX={names,byItem,src:DB.items,n:DB.items.length};queueMicrotask(()=>GROUP_IX=null);
  }
  return GROUP_IX;
}
const groupOf=itemId=>groupIx().byItem.get(itemId);
/* 화면에서 묶음을 가리키는 번호 'g:첫 품목 번호' → 묶음 */
const isGid=id=>/^g:/.test(id||'');
const groupById=id=>{const g=isGid(id)?groupOf(id.slice(2)):null;return g?.many?g:null};
/* 이름(과 적었다면 브랜드)이 맞는 상품들. 옵션이 하나뿐인 상품은 이름이 똑같을 때만 */
function lineGroups(l){const nm=lineNm(l);if(!nm)return[];
  return(groupIx().names.get(groupName(nm))||[]).filter(g=>(!l.brand||lc(nfc(g.brand))===lc(nfc(l.brand)))&&(g.many||lineNm(g.items[0])===nm))}
/* 옵션을 정하지 않고 상품으로만 넣은 줄이면 그 상품 */
function looseGroup(l){if(!l||anyItem(l.itemId)||lineItem(l))return null;const s=lineGroups(l);return s.length===1&&s[0].many?s[0]:null}

const optName=it=>it.opt||'';
const optCount=n=>`옵션 ${n.toLocaleString('ko-KR')}개`;
const pickCostText=a=>{const c=a.map(i=>num(i.cost)).filter(Boolean);if(!c.length)return'';const lo=Math.min(...c),hi=Math.max(...c);return lo===hi?won(lo):`${won(lo)} ~ ${won(hi)}`};
const oneValue=(a,k)=>{const s=new Set(a.map(x=>x[k]||''));return s.size===1?[...s][0]:''};
/* 대표 사진 몇 장을 겹쳐 보여주는 작은 그림 */
const groupPics=a=>`<span class="gp-pics">${[...a].sort((x,y)=>!!y.photos?.length-!!x.photos?.length).slice(0,3).map(i=>`<span class="gp-pic">${thumbBox(i)}</span>`).join('')}</span>`;

/* 상품 전체의 판매: 옵션이 정해진 줄과 옵션 미정인 줄을 함께 센다 */
function groupLines(g){const ids=new Set(g.items.map(i=>i.id)),out=[];
  DB.orders.forEach(o=>o.lines.forEach(l=>{if(ids.has(l.itemId))out.push({o,l,it:anyItem(l.itemId)});else if(!l.itemId&&looseGroup(l)===g)out.push({o,l,it:null})}));
  return out.sort((a,b)=>b.o.date.localeCompare(a.o.date))}

/* 품목 화면: 찾은 품목 줄들을 상품마다 한 줄로 묶는다 */
function groupRows(rows){
  const by=new Map(),loose=new Map();
  DB.orders.forEach(o=>{if(!isCancel(o))o.lines.forEach(l=>{if(l.itemId)return;const g=looseGroup(l);if(!g)return;
    const s=loose.get(g)||{qty:0,sales:0,soldCost:0,last:''};s.qty+=num(l.qty);s.sales+=lineSales(l);s.soldCost+=lineCost(l);if(o.date>s.last)s.last=o.date;loose.set(g,s)})});
  rows.forEach(r=>{const g=r.deleted==='Y'?null:groupOf(r.id),k=g?.many?g:r;if(!by.has(k))by.set(k,[]);by.get(k).push(r)});
  return[...by].map(([g,m])=>{if(!g.many)return m[0];
    const all=[...m,...loose.has(g)?[loose.get(g)]:[]],sum=k=>all.reduce((a,x)=>a+x[k],0),cs=m.map(x=>num(x.cost)).filter(Boolean);
    return{id:g.id,_m:m,_g:g,brand:g.brand,name:g.name,category:oneValue(m,'category'),sub:oneValue(m,'sub'),supplier:oneValue(m,'supplier'),cost:cs.length?Math.min(...cs):0,
      qty:sum('qty'),sales:sum('sales'),soldCost:sum('soldCost'),last:all.reduce((a,x)=>x.last>a?x.last:a,'')}});
}
/* 표에서 고른 것에 묶음이 있으면 그 줄에 들어 있는 품목들로 푼다(검색에서 빠진 옵션은 건드리지 않는다) */
function itemPicks(){const g=GRIDS.items,out=new Set();if(!g)return out;
  g.rows.forEach(r=>{if(g.picks.has(r.id))(r._m||[r]).forEach(x=>out.add(x.id))});return out}
function groupView(){SI.group=SI.group==='N'?'Y':'N';GRIDS.items?.picks.clear();render()}

/* ---------- 상품 창: 옵션을 사진으로 나란히 ---------- */
function groupModal(id){
  const g=groupById(id);if(!g){closeModal();return}
  const hist=groupLines(g),live=hist.filter(h=>!isCancel(h.o)),sales=live.reduce((a,h)=>a+lineSales(h.l),0),cost=live.reduce((a,h)=>a+lineCost(h.l),0),qty=live.reduce((a,h)=>a+num(h.l.qty),0),loose=live.filter(h=>!h.it);
  const sold=new Map();live.forEach(h=>{if(h.it)sold.set(h.it.id,(sold.get(h.it.id)||0)+num(h.l.qty))});
  openModal(`<h2>${esc(itemLabel(g))} <button onclick="closeModal()">닫기</button></h2>
  <div class="row"><span>${optCount(g.items.length)}</span><span class="muted small">원가 ${pickCostText(g.items)||'-'}</span><div class="grow"></div><button class="primary" onclick="itemOrder('${g.id}')">옵션은 나중에 정하고 수주 등록</button></div>
  <div class="gp-grid">${g.items.map(i=>`<div class="gp-card"><button type="button" class="gp-photo" onclick="itemDetail('${i.id}')" aria-label="${esc(optName(i)||i.name)} 상세">${thumbBox(i)||'사진 없음'}</button>
    <input value="${esc(optName(i))}" maxlength="40" placeholder="옵션 이름 (안 적어도 돼요)" aria-label="옵션 이름" onchange="optSet('${i.id}',this.value)">
    <span class="small muted">${num(i.cost)?'원가 '+won(i.cost):'원가 없음'}${sold.get(i.id)?` · 판매 ${sold.get(i.id)}개`:''}</span>
    <span class="gp-btns"><button type="button" class="sm" onclick="itemOrder('${i.id}')">이 옵션으로 수주</button><button type="button" class="sm" title="이름은 같지만 다른 상품일 때" onclick="groupSolo('${i.id}','Y')">묶음에서 빼기</button></span></div>`).join('')}</div>
  <div class="mini-kpis"><div><span>판매 수량</span><b>${qty}개</b></div><div><span>누적 판매액</span><b>${won(sales)}</b></div><div><span>누적 이익</span><b>${won(sales-cost)}</b></div><div><span>옵션 미정</span><b>${loose.length}건</b></div></div>
  <h3>판매 내역 <span class="muted small">행을 ${IS_TOUCH?'누르면':'더블클릭하면'} 수주 상세</span></h3>
  ${hist.length?`<div class="grid-wrap short"><table class="grid"><thead><tr><th>주문일</th><th>고객</th><th>옵션</th><th class="n">수량</th><th class="n">판매가</th><th>진행상황</th></tr></thead><tbody>
  ${hist.map(({o,l,it})=>`<tr ${IS_TOUCH?'onclick':'ondblclick'}="orderModal('${o.id}')"><td>${fmtDate(o.date)}</td><td>${esc(custName(o.customerId))}</td><td>${it?`<span class="gp-opt"><span class="grid-pic">${thumbBox(it)}</span>${esc(optName(it))}</span>`:LOOSE_TAG}</td><td class="n">${l.qty}</td><td class="n">${won(l.price)}</td><td><span class="st">${esc(o.status)}</span></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">아직 판매 내역이 없습니다</div>'}`);
}
const LOOSE_TAG='<span class="gp-tag">옵션 미정</span>';
function optSet(id,v){const i=DB.items.find(x=>x.id===id);if(!i)return;i.opt=v.trim();save();toast('옵션 이름을 저장했어요')}
function groupSolo(id,on){const i=DB.items.find(x=>x.id===id),g=groupOf(id);if(!i)return;
  if(on==='Y'&&!confirm('이 품목을 묶음에서 뺄까요?\n품목과 수주 기록은 그대로 남고, 따로 떨어져 보여요. 품목 상세에서 다시 묶을 수 있어요.'))return;
  const rest=g.items.find(x=>x.id!==id);if(on==='Y')i.solo='Y';else delete i.solo;
  GROUP_IX=null;save();render();
  if(on==='Y'){const r=rest&&groupOf(rest.id);r?.many?groupModal(r.id):closeModal();toast('묶음에서 뺐어요')}else{itemDetail(id);toast('다시 묶었어요')}}
