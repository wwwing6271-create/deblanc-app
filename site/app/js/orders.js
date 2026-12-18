/* ================= 수주 ================= */
let OF={q:'',status:'진행중'};
function renderOrders(){
  const q=OF.q.trim().toLowerCase();
  let list=DB.orders.filter(o=>OF.status==='전체'||(OF.status==='진행중'?OPEN_STATUSES.includes(o.status):o.status===OF.status));
  if(q)list=list.filter(o=>(custName(o.customerId)+' '+o.no+' '+o.lines.map(l=>itemLabel(l)+' '+(l.supplier||'')).join(' ')+' '+(o.memo||'')).toLowerCase().includes(q));
  list.sort((a,b)=>(b.date||'').localeCompare(a.date||'')||b.no.localeCompare(a.no));
  $('#main').innerHTML=`
  <div class="toolbar"><h2 style="margin:0">수주</h2><div class="grow"></div>
    <input placeholder="고객·품목·주문번호 검색" value="${esc(OF.q)}" oninput="OF.q=this.value;renderOrdersKeep(this)" style="width:220px">
    <select onchange="OF.status=this.value;renderOrders()">${['진행중','전체',...STATUSES].map(s=>`<option ${OF.status===s?'selected':''}>${s}</option>`).join('')}</select>
    <button class="primary" onclick="orderModal()">+ 수주 입력</button></div>
  <div class="card">${list.length?`<div style="overflow-x:auto"><table><thead><tr><th>주문번호</th><th>주문일</th><th>고객</th><th>채널</th><th>품목</th><th class="n">원가</th><th class="n">판매액</th><th class="n">이익</th><th>결제</th><th>진행상황</th><th>납기</th><th></th></tr></thead><tbody>
  ${list.map(o=>{const s=oSales(o),c=oCost(o);return`<tr><td class="small">${esc(o.no)}</td><td>${fmtDate(o.date)}</td><td>${esc(custName(o.customerId))}</td><td class="small muted">${esc(o.channel||'')}</td><td>${esc(oItems(o))}</td>
  <td class="n">${won(c)}</td><td class="n">${won(s)}</td><td class="n ${s-c<0?'neg':''}">${won(s-c)}<div class="small muted">${pct(s-c,s)}</div></td><td class="small">${esc(o.pay||'')}</td>
  <td><span class="st">${o.status}</span></td><td>${ewsBadge(o)}<div class="small muted">${fmtDate(o.expectedDate||o.promisedDate)}</div></td>
  <td style="white-space:nowrap"><button class="sm" onclick="orderModal('${o.id}')">수정</button> <button class="sm danger" onclick="delOrder('${o.id}')">삭제</button></td></tr>`}).join('')}
  </tbody></table></div>`:`<div class="empty">수주가 없습니다. 오른쪽 위 [+ 수주 입력]으로 시작하세요.</div>`}</div>`;
}
function renderOrdersKeep(inp){const pos=inp.selectionStart;renderOrders();const n=document.querySelector('#main input');n.focus();n.setSelectionRange(pos,pos)}
function nextOrderNo(date){const p='D'+(date||todayStr()).slice(2).replace(/-/g,'');const n=DB.orders.filter(o=>o.no.startsWith(p)).length+1;return p+'-'+String(n).padStart(2,'0')}
let EDIT=null;
function orderModal(id,presetCustomer){
  const o=id?JSON.parse(JSON.stringify(DB.orders.find(x=>x.id===id))):{id:null,date:todayStr(),customerId:presetCustomer||'',channel:'인스타그램',lines:[{name:'',brand:'',qty:1,cost:'',price:'',supplier:''}],status:'주문접수',pay:'미입금',promisedDate:'',expectedDate:'',courier:'',invoice:'',memo:'',history:[]};
  EDIT=o;
  const c=cust(o.customerId);
  openModal(`<h2>${id?'수주 수정 · '+esc(o.no):'수주 입력'} <button onclick="closeModal()">닫기</button></h2>
  <div class="grid4">
    <label class="f">주문일<input type="date" id="oDate" value="${o.date}"></label>
    <label class="f">고객 (이름 입력 · 없으면 새로 등록)<input id="oCust" list="dlCust" value="${esc(c?.name||'')}" placeholder="고객 이름"><datalist id="dlCust">${DB.customers.map(c=>`<option value="${esc(c.name)}">${esc(c.phone||c.handle||'')}</option>`).join('')}</datalist></label>
    <label class="f">연락처 (새 고객일 때)<input id="oPhone" value="${esc(c?.phone||'')}" placeholder="010-..."></label>
    <label class="f">판매 채널<select id="oChannel">${CHANNELS.map(s=>`<option ${o.channel===s?'selected':''}>${s}</option>`).join('')}</select></label>
  </div>
  <h3 style="margin-top:16px">품목 <span class="muted small">— 등록된 품목은 이름을 고르면 원가·판매가가 자동으로 채워져요${DB.settings.autoRegister?', 새 품목은 저장할 때 품목에 자동 등록됩니다':''}</span></h3>
  <div style="overflow-x:auto"><table class="lines"><thead><tr><th style="width:24%">품목명</th><th>브랜드</th><th style="width:60px">수량</th><th>원가(개당)</th><th>판매가(개당)</th><th>공급처(가져오는 분)</th><th class="n">이익</th><th></th></tr></thead><tbody id="oLines"></tbody></table></div>
  <button class="sm" onclick="addLine()" style="margin-top:6px">+ 품목 추가</button>
  <div class="sum" id="oSum"></div>
  <div class="grid4" style="margin-top:12px">
    <label class="f">진행상황<select id="oStatus">${STATUSES.map(s=>`<option ${o.status===s?'selected':''}>${s}</option>`).join('')}</select></label>
    <label class="f">고객에게 약속한 납기<input type="date" id="oProm" value="${o.promisedDate||''}"></label>
    <label class="f">현재 예상 납기 <span class="small">(비우면 약속 납기 사용)</span><input type="date" id="oExp" value="${o.expectedDate||''}"></label>
    <label class="f">결제<select id="oPay">${PAY.map(s=>`<option ${o.pay===s?'selected':''}>${s}</option>`).join('')}</select></label>
    <label class="f">택배사<select id="oCourier"><option value="">-</option>${COURIERS.map(c=>`<option ${o.courier===c.name?'selected':''}>${c.name}</option>`).join('')}</select></label>
    <label class="f">송장번호<input id="oInv" value="${esc(o.invoice||'')}"></label>
    <label class="f" style="grid-column:span 2">메모<input id="oMemo" value="${esc(o.memo||'')}" placeholder="사이즈, 색상, 요청사항 등"></label>
  </div>
  <div class="foot">${id?`<button onclick="histModal('${id}')">안내 이력</button>`:''}<button onclick="closeModal()">취소</button><button class="primary" onclick="saveOrder()">저장</button></div>`);
  $('#oCust').addEventListener('change',()=>{const m=DB.customers.find(c=>c.name===$('#oCust').value.trim());if(m){$('#oPhone').value=m.phone||'';if(m.channel)$('#oChannel').value=m.channel}});
  renderLines();
}
function renderLines(){
  $('#oLines').innerHTML=EDIT.lines.map((l,i)=>{const p=lineSales(l)-lineCost(l);return`<tr>
   <td><input list="dlItems" value="${esc(l.name)}" oninput="lineSet(${i},'name',this.value)" onchange="lineItemPick(${i})" placeholder="예: 클래식 플랩백 미디움"></td>
   <td><input value="${esc(l.brand||'')}" oninput="lineSet(${i},'brand',this.value)" placeholder="예: CHANEL"></td>
   <td><input type="number" min="1" value="${l.qty}" oninput="lineSet(${i},'qty',this.value)"></td>
   <td><input inputmode="numeric" value="${l.cost===''?'':num(l.cost).toLocaleString('ko-KR')}" oninput="lineSet(${i},'cost',this.value)" onblur="this.value=this.value?num(this.value).toLocaleString('ko-KR'):''"></td>
   <td><input inputmode="numeric" value="${l.price===''?'':num(l.price).toLocaleString('ko-KR')}" oninput="lineSet(${i},'price',this.value)" onblur="this.value=this.value?num(this.value).toLocaleString('ko-KR'):''"></td>
   <td><input list="dlSuppliers" value="${esc(l.supplier||'')}" oninput="lineSet(${i},'supplier',this.value)"></td>
   <td class="n" id="lp${i}"><span class="${p<0?'neg':'pos'}">${won(p)}</span><div class="small muted">${pct(p,lineSales(l))}</div></td>
   <td>${EDIT.lines.length>1?`<button class="sm danger" onclick="EDIT.lines.splice(${i},1);renderLines()">×</button>`:''}</td></tr>`}).join('');
  updSum();
}
function lineSet(i,k,v){EDIT.lines[i][k]=(k==='cost'||k==='price')?(v===''?'':num(v)):v;if(k!=='name'&&k!=='brand'&&k!=='supplier'){const l=EDIT.lines[i],p=lineSales(l)-lineCost(l);$('#lp'+i).innerHTML=`<span class="${p<0?'neg':'pos'}">${won(p)}</span><div class="small muted">${pct(p,lineSales(l))}</div>`;updSum()}}
function lineItemPick(i){const l=EDIT.lines[i];const it=DB.items.find(x=>x.name===l.name.trim()&&(!l.brand||x.brand===l.brand))||DB.items.find(x=>x.name===l.name.trim());
  if(it){l.itemId=it.id;l.brand=it.brand||l.brand;if(l.cost===''||!l.cost)l.cost=num(it.cost);if(l.price===''||!l.price)l.price=num(it.price);if(!l.supplier)l.supplier=it.supplier||'';renderLines()}}
function addLine(){EDIT.lines.push({name:'',brand:'',qty:1,cost:'',price:'',supplier:''});renderLines()}
function updSum(){const s=EDIT.lines.reduce((a,l)=>a+lineSales(l),0),c=EDIT.lines.reduce((a,l)=>a+lineCost(l),0);$('#oSum').innerHTML=`<span>원가 <b>${won(c)}</b></span><span>판매액 <b>${won(s)}</b></span><span>이익 <b class="${s-c<0?'neg':'pos'}">${won(s-c)}</b> (${pct(s-c,s)})</span>`}
function saveOrder(){
  const o=EDIT;const cname=$('#oCust').value.trim();
  if(!cname){alert('고객 이름을 입력해주세요');return}
  o.lines=o.lines.filter(l=>l.name.trim());
  if(!o.lines.length){alert('품목을 하나 이상 입력해주세요');o.lines=[{name:'',brand:'',qty:1,cost:'',price:'',supplier:''}];renderLines();return}
  let c=DB.customers.find(x=>x.name===cname);
  if(!c){c={id:uid(),name:cname,phone:$('#oPhone').value.trim(),channel:$('#oChannel').value,handle:'',address:'',memo:'',createdAt:todayStr()};DB.customers.push(c)}
  else if(!c.phone&&$('#oPhone').value.trim())c.phone=$('#oPhone').value.trim();
  o.customerId=c.id;o.date=$('#oDate').value||todayStr();o.channel=$('#oChannel').value;o.status=$('#oStatus').value;o.promisedDate=$('#oProm').value;o.expectedDate=$('#oExp').value;o.pay=$('#oPay').value;o.courier=$('#oCourier').value;o.invoice=$('#oInv').value.trim();o.memo=$('#oMemo').value.trim();
  let added=0;
  o.lines.forEach(l=>{l.name=l.name.trim();l.brand=(l.brand||'').trim();l.qty=num(l.qty)||1;l.cost=num(l.cost);l.price=num(l.price);
    let it=DB.items.find(x=>x.id===l.itemId)||DB.items.find(x=>x.name===l.name&&(x.brand||'')===l.brand);
    if(!it&&DB.settings.autoRegister){it={id:uid(),name:l.name,brand:l.brand,category:'',cost:l.cost,price:l.price,supplier:l.supplier||'',memo:'',createdAt:todayStr(),auto:true};DB.items.push(it);added++}
    if(it)l.itemId=it.id});
  if(o.id){DB.orders[DB.orders.findIndex(x=>x.id===o.id)]=o}else{o.id=uid();o.no=nextOrderNo(o.date);DB.orders.push(o)}
  save();closeModal();toast('저장했어요'+(added?` · 새 품목 ${added}개 자동 등록`:''));render();
}
function delOrder(id){const o=DB.orders.find(x=>x.id===id);if(!confirm(`${o.no} (${custName(o.customerId)}) 수주를 삭제할까요?\n취소된 주문이면 삭제 대신 진행상황을 '취소'로 바꾸는 걸 추천해요.`))return;DB.orders=DB.orders.filter(x=>x.id!==id);save();render()}
