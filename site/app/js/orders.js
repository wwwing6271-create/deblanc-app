/* ================= 수주 ================= */
function nextOrderNo(date){const p='D'+(date||todayStr()).slice(2).replace(/-/g,'');const n=[...DB.orders,...DB.trash.orders].filter(o=>(o.no||'').startsWith(p)).length+1;return p+'-'+String(n).padStart(2,'0')}
let EDIT=null;
/* 새 수주의 배송 구분은 해외배송이 기본. 공통코드에서 이름을 바꿔도 '해외'가 들어간 것을 찾고, 없으면 첫 번째 값 */
const defaultShip=()=>SHIPS.find(s=>s.includes('해외'))||SHIPS[0]||'';
function orderModal(id,presetCustomer,lines){
  const o=id?JSON.parse(JSON.stringify(DB.orders.find(x=>x.id===id))):{id:null,date:todayStr(),customerId:presetCustomer||'',channel:CHANNELS[0]||'',lines:lines||[{name:'',brand:'',qty:1,cost:'',price:'',supplier:''}],status:STATUSES[0]||'',pay:PAY[0]||'',ship:defaultShip(),promisedDate:'',expectedDate:'',courier:'',invoice:'',memo:'',history:[]};
  EDIT=o;
  const c=cust(o.customerId);
  openModal(`<h2>${id?'수주 상세 · '+esc(o.no):'수주 입력'} <button onclick="closeModal()">닫기</button></h2>
  ${o.ret?`<div class="hint" style="margin:0 0 14px">${fmtDate(o.ret.at)}에 반품 처리한 수주예요. 매출과 이익에는 들어가지 않아요.</div>`:''}
  <div class="grid4">
    <label class="f">주문일<input type="date" id="oDate" value="${o.date}"></label>
    <label class="f">고객 (이름 입력 · 없으면 새로 등록)<input id="oCust" list="dlCust" value="${esc(c?.name||'')}" placeholder="고객 이름"><datalist id="dlCust">${DB.customers.map(c=>`<option value="${esc(c.name)}">${esc(c.phone||c.handle||'')}</option>`).join('')}</datalist></label>
    <label class="f">연락처 (새 고객일 때)<input id="oPhone" value="${esc(c?.phone||'')}" placeholder="010-..."></label>
    <label class="f">판매 채널<select id="oChannel">${CHANNELS.map(s=>`<option ${o.channel===s?'selected':''}>${s}</option>`).join('')}</select></label>
  </div>
  <h3 style="margin-top:16px">품목 <span class="muted small">— 등록된 품목은 사진을 보고 고르면 원가가 자동으로 채워져요. 판매가는 주문마다 입력해 주세요${DB.settings.autoRegister?', 새 품목은 저장할 때 품목에 자동 등록됩니다':''}</span></h3>
  <div class="lines-wrap" id="oLinesWrap"><table class="lines"><thead><tr><th style="width:27%">품목명</th><th style="width:12%">브랜드</th><th style="width:60px">수량</th><th>원가(개당)</th><th>판매가(개당)</th><th>공급처(가져오는 분)</th><th class="n">이익</th><th></th></tr></thead><tbody id="oLines"></tbody></table></div>
  <button class="sm" onclick="addLine()" style="margin-top:6px">+ 품목 추가</button>
  <div class="sum" id="oSum"></div>
  <div class="grid4" style="margin-top:12px">
    <label class="f">진행상황<select id="oStatus">${STATUSES.map(s=>`<option ${o.status===s?'selected':''}>${s}</option>`).join('')}</select></label>
    <label class="f">고객에게 약속한 납기<input type="date" id="oProm" value="${o.promisedDate||''}"></label>
    <label class="f">현재 예상 납기<input type="date" id="oExp" value="${o.expectedDate||''}" title="비우면 약속한 납기를 사용해요"><span class="f-note">비우면 약속 납기 사용</span></label>
    <label class="f">결제<select id="oPay">${PAY.map(s=>`<option ${o.pay===s?'selected':''}>${s}</option>`).join('')}</select></label>
    <label class="f">배송 구분<select id="oShip">${(o.ship&&!SHIPS.includes(o.ship)?[o.ship,...SHIPS]:o.ship?SHIPS:['',...SHIPS]).map(s=>`<option value="${esc(s)}" ${o.ship===s?'selected':''}>${s?esc(s):'-'}</option>`).join('')}</select></label>
    <label class="f">고객 통관부호<input id="oCustoms" value="${esc(c?.customs||'')}" placeholder="P로 시작하는 13자리" maxlength="13" autocomplete="off" style="text-transform:uppercase"></label>
    <label class="f">택배사<select id="oCourier"><option value="">-</option>${COURIERS.map(c=>`<option ${o.courier===c.name?'selected':''}>${c.name}</option>`).join('')}</select></label>
    <label class="f">송장번호<input id="oInv" value="${esc(o.invoice||'')}"></label>
    <label class="f" style="grid-column:1/-1">메모<input id="oMemo" value="${esc(o.memo||'')}" placeholder="사이즈, 색상, 요청사항 등"></label>
  </div>
  <div class="foot">${id?(isReturn(o)?`<button onclick="undoReturn('${id}')">반품 되돌리기</button>`:isCancel(o)?'':`<button class="danger" onclick="returnFromModal()">반품</button>`)+`<div class="grow"></div><button onclick="histModal('${id}')">안내 이력</button>`:''}<button onclick="closeModal()">취소</button><button class="primary" onclick="saveOrder()">저장</button></div>`);
  $('#oCust').addEventListener('change',()=>{const m=DB.customers.find(c=>c.name===$('#oCust').value.trim());if(m){$('#oPhone').value=m.phone||'';$('#oCustoms').value=m.customs||'';if(m.channel)$('#oChannel').value=m.channel}});
  renderLines();
}
function renderLines(){
  pickClose();
  EDIT.lines.forEach(l=>{const g=looseGroup(l);if(g&&!FILLED.has(l))FILLED.set(l,{brand:g.brand,cost:groupCost(g),supplier:oneValue(g.items,'supplier')})}); // 다른 상품으로 바꿀 때 이 상품에서 온 값인지 알 수 있게
  $('#oLines').innerHTML=EDIT.lines.map((l,i)=>{const p=lineSales(l)-lineCost(l);return`<tr>
   <td><div class="pk-cell">${lineThumb(i)}<input value="${esc(l.name)}" role="combobox" aria-label="품목명" aria-expanded="false" aria-controls="pickBox" autocomplete="off" oninput="lineName(${i},this.value)" onfocus="pickOpen(${i})" onclick="PICK||pickOpen(${i})" onkeydown="pickKey(event,${i})" onchange="lineItemPick(${i})" onblur="pickClose()" placeholder="예: 클래식 플랩백 미디움"></div><div class="pk-note">${lineNote(i)}</div></td>
   <td><input value="${esc(l.brand||'')}" list="dlBrands" oninput="lineSet(${i},'brand',this.value)" onchange="this.value=brandName(this.value);lineSet(${i},'brand',this.value);paintThumb(${i})" placeholder="예: DIOR" autocomplete="off"></td>
   <td><input type="number" min="1" value="${l.qty}" oninput="lineSet(${i},'qty',this.value)"></td>
   <td><input inputmode="numeric" value="${l.cost===''?'':num(l.cost).toLocaleString('ko-KR')}" oninput="lineSet(${i},'cost',this.value)" onblur="this.value=this.value?num(this.value).toLocaleString('ko-KR'):''"></td>
   <td><input inputmode="numeric" value="${l.price===''?'':num(l.price).toLocaleString('ko-KR')}" oninput="lineSet(${i},'price',this.value)" onblur="this.value=this.value?num(this.value).toLocaleString('ko-KR'):''"></td>
   <td><input list="dlSuppliers" value="${esc(l.supplier||'')}" oninput="lineSet(${i},'supplier',this.value)"></td>
   <td class="n" id="lp${i}"><span class="${p<0?'neg':'pos'}">${won(p)}</span><div class="small muted">${pct(p,lineSales(l))}</div></td>
   <td>${EDIT.lines.length>1?`<button class="sm danger" onclick="EDIT.lines.splice(${i},1);renderLines()">×</button>`:''}</td></tr>`}).join('');
  fitLines();updSum();
}
/* 품목이 5칸을 넘으면 창이 길어지지 않게 품목 영역을 5칸 높이로 두고 그 안에서 스크롤한다 */
const LINES_MAX=5;
function fitLines(){const w=$('#oLinesWrap'),r=$('#oLines').rows[LINES_MAX],top=w.scrollTop;w.style.maxHeight='';w.classList.toggle('scroll',!!r);
  if(!r)return;
  w.style.maxHeight=Math.ceil(r.getBoundingClientRect().top-w.getBoundingClientRect().top+w.offsetHeight-w.clientHeight)+'px';
  w.scrollTop=top} // 줄을 지우거나 품목을 골라 다시 그려도 보던 자리를 지킨다
function lineSet(i,k,v){EDIT.lines[i][k]=(k==='cost'||k==='price')?(v===''?'':num(v)):v;if(k!=='name'&&k!=='brand'&&k!=='supplier'){const l=EDIT.lines[i],p=lineSales(l)-lineCost(l);$('#lp'+i).innerHTML=`<span class="${p<0?'neg':'pos'}">${won(p)}</span><div class="small muted">${pct(p,lineSales(l))}</div>`;updSum()}}
function addLine(){EDIT.lines.push({name:'',brand:'',qty:1,cost:'',price:'',supplier:''});renderLines();const w=$('#oLinesWrap');w.scrollTop=w.scrollHeight}
function updSum(){const s=EDIT.lines.reduce((a,l)=>a+lineSales(l),0),c=EDIT.lines.reduce((a,l)=>a+lineCost(l),0);$('#oSum').innerHTML=`<span>원가 <b>${won(c)}</b></span><span>판매액 <b>${won(s)}</b></span><span>이익 <b class="${s-c<0?'neg':'pos'}">${won(s-c)}</b> (${pct(s-c,s)})</span>`}
function saveOrder(){
  const o=EDIT;const cname=$('#oCust').value.trim();
  if(!cname){alert('고객 이름을 입력해주세요');return}
  o.lines=o.lines.filter(l=>l.name.trim());
  if(!o.lines.length){alert('품목을 하나 이상 입력해주세요');o.lines=[{name:'',brand:'',qty:1,cost:'',price:'',supplier:''}];renderLines();return}
  for(const l of o.lines){const b=askBrand(l.brand);if(b===null){renderLines();return}l.brand=b}
  const vague=o.lines.findIndex(isVague);
  if(vague>=0&&!confirm(`'${o.lines[vague].name.trim()}' 이름의 상품이 ${lineGroups(o.lines[vague]).length}가지 있어서 어느 것인지 알 수 없어요.\n\n확인: 품목과 잇지 않고 이름만 저장\n취소: 돌아가서 사진을 보고 고르기`)){renderLines();$('#oLines').rows[vague].scrollIntoView({block:'nearest'});pickInp(vague).focus();return}
  // 이름이 같아도 연락처가 다르면 다른 사람일 수 있다. 고객용 사이트에서 남의 주문이 보이지 않게 확인한다.
  const phone=$('#oPhone').value.trim(),dg=s=>(s||'').replace(/\D/g,'');
  const same=DB.customers.filter(x=>x.name===cname);
  let c=same.find(x=>dg(phone)&&dg(x.phone)===dg(phone))||same.find(x=>x.id===o.customerId&&!dg(phone))||same.find(x=>!dg(x.phone)||!dg(phone));
  if(!c&&same.length){
    if(confirm(`${cname} 고객이 이미 있는데 연락처가 달라요 (${same[0].phone}).\n\n확인: 같은 이름의 새 고객으로 등록\n취소: 저장하지 않고 돌아가기`))c=undefined;else return;
  }
  if(!c){c={id:uid(),name:cname,phone:$('#oPhone').value.trim(),channel:$('#oChannel').value,handle:'',address:'',memo:'',createdAt:todayStr()};DB.customers.push(c)}
  else if(!c.phone&&$('#oPhone').value.trim())c.phone=$('#oPhone').value.trim();
  {const cu=$('#oCustoms').value.replace(/\s/g,'').toUpperCase();if(cu&&cu!==c.customs){if(c.customs&&!confirm(`${c.name} 고객의 통관부호를 ${cu}(으)로 바꿀까요?`)){}else c.customs=cu}}
  const old=DB.orders.find(x=>x.id===o.id);
  o.customerId=c.id;o.date=$('#oDate').value||todayStr();o.channel=$('#oChannel').value;o.promisedDate=$('#oProm').value;o.expectedDate=$('#oExp').value;o.pay=$('#oPay').value;o.ship=$('#oShip').value;o.courier=$('#oCourier').value;o.invoice=$('#oInv').value.trim();o.memo=$('#oMemo').value.trim();
  if(old){o.track=old.track;o.clear=old.clear;o.auto=old.auto;o.shippedAt=old.shippedAt} // 창을 열어 둔 사이 자동 조회된 내용을 살린다
  if(old&&(old.invoice||'')!==o.invoice){delete o.track;delete o.clear;delete o.auto}else if(old&&old.courier!==o.courier){delete o.track;delete o.auto} // 다른 송장의 내역이 남지 않게
  const st=$('#oStatus');
  if(!old||!st.selectedOptions[0]?.defaultSelected){o.status=st.value;if(old)manualStatus(o)}else o.status=old.status; // 직접 고르지 않았으면 그 사이 자동으로 바뀐 값을 쓴다
  markReturn(o,old?.status);
  let added=0;o.lines.forEach(l=>addCode('supplier',l.supplier));
  o.lines.forEach(l=>{l.name=l.name.trim();l.qty=num(l.qty)||1;l.cost=num(l.cost);l.price=num(l.price);
    if(isVague(l)){delete l.itemId;return} // 같은 이름이 여럿인데 고르지 않은 줄
    if(looseGroup(l)){delete l.itemId;return} // 옵션을 정하지 않고 상품으로만 넣은 줄
    let it=lineItem(l);
    if(!it&&l.itemId&&old?.lines.some(x=>x.itemId===l.itemId&&lineNm(x)===l.name))return; // 영구 삭제한 품목의 줄. 수주를 고쳐 저장할 때 새 품목으로 되살리지 않는다
    if(!it&&DB.settings.autoRegister){it={id:uid(),name:l.name,brand:l.brand,category:'',cost:l.cost,supplier:l.supplier||'',memo:'',createdAt:todayStr(),auto:true};DB.items.push(it);added++}
    if(it)l.itemId=it.id});
  if(o.id){DB.orders[DB.orders.findIndex(x=>x.id===o.id)]=o}else{o.id=uid();o.no=nextOrderNo(o.date);DB.orders.push(o)}
  cartSaved(o);save();closeModal();toast('저장했어요'+(added?` · 새 품목 ${added}개 자동 등록`:''));render();
  if(o.invoice)setTimeout(()=>shipSync(),2500);
}
function delOrder(id){const o=DB.orders.find(x=>x.id===id);if(!o){toast('이미 삭제된 수주예요');return}if(!confirm(`${o.no} (${custName(o.customerId)}) 수주를 삭제할까요?\n삭제한 수주는 '삭제 여부 Y'로 조회해서 복원할 수 있어요.`))return;softDelete('orders',id);closeModal();save();render()}

/* ---------- 반품: 확인 한 번으로 끝. 되돌리면 반품 전 단계로 돌아간다 ---------- */
const askReturn=o=>confirm(`${o.no} (${custName(o.customerId)}) 수주를 반품 처리할까요?\n매출·이익에서 빠지고, 납기 경보와 배송조회에도 나오지 않아요.\n수주를 열어 언제든 되돌릴 수 있어요.`);
function returnOrder(id){const o=DB.orders.find(x=>x.id===id);if(!o)return;
  if(isCancel(o)){toast(isReturn(o)?'이미 반품 처리된 수주예요':'취소된 수주는 반품할 수 없어요');return}
  if(!askReturn(o))return;
  const from=o.status;o.status=retStatus();markReturn(o,from);save();render();toast('반품 처리했어요')}
/* 수주 창에서는 고치던 내용(반품 사유 메모 등)까지 함께 저장한다 */
function returnFromModal(){if(!askReturn(EDIT))return;$('#oStatus').value=retStatus();saveOrder()}
function undoReturn(id){const o=DB.orders.find(x=>x.id===id);if(!o)return;
  const to=STATUSES.includes(o.ret?.from)?o.ret.from:ST('delivered')||STATUSES[0];
  if(!confirm(`반품을 되돌려 '${to}' 단계로 바꿀까요?\n매출과 이익에 다시 들어가요.`))return;
  o.status=to;markReturn(o);save();closeModal();render();toast('반품을 되돌렸어요')}
