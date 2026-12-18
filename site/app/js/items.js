/* ================= 품목 ================= */
let IQ='';
function renderItems(){
  const q=IQ.trim().toLowerCase();
  const stat={};DB.orders.filter(o=>o.status!=='취소').forEach(o=>o.lines.forEach(l=>{if(!l.itemId)return;const s=stat[l.itemId]||(stat[l.itemId]={qty:0,sales:0,cost:0});s.qty+=num(l.qty);s.sales+=lineSales(l);s.cost+=lineCost(l)}));
  let list=DB.items.filter(i=>!q||(i.name+' '+(i.brand||'')+' '+(i.category||'')+' '+(i.supplier||'')).toLowerCase().includes(q));
  list.sort((a,b)=>(a.brand||'').localeCompare(b.brand||'')||a.name.localeCompare(b.name));
  $('#main').innerHTML=`<div class="toolbar"><h2 style="margin:0">품목</h2><div class="grow"></div>
  <input placeholder="품목·브랜드·공급처 검색" value="${esc(IQ)}" oninput="IQ=this.value;const p=this.selectionStart;renderItems();const n=document.querySelector('#main input');n.focus();n.setSelectionRange(p,p)" style="width:200px">
  <button class="primary" onclick="itemModal()">+ 품목 등록</button></div>
  <div class="card">${list.length?`<div style="overflow-x:auto"><table><thead><tr><th>브랜드</th><th>품목명</th><th>분류</th><th>공급처</th><th class="n">기본 원가</th><th class="n">기본 판매가</th><th class="n">기본 마진</th><th class="n">판매 수량</th><th class="n">누적 이익</th><th></th></tr></thead><tbody>
  ${list.map(i=>{const s=stat[i.id]||{qty:0,sales:0,cost:0};return`<tr><td>${esc(i.brand||'')}</td><td><b>${esc(i.name)}</b>${i.auto?' <span class="badge b-gray" title="수주 입력 때 자동 등록됨">자동</span>':''}</td><td class="small">${esc(i.category||'')}</td><td class="small">${esc(i.supplier||'')}</td>
  <td class="n">${won(i.cost)}</td><td class="n">${won(i.price)}</td><td class="n">${won(num(i.price)-num(i.cost))}<div class="small muted">${pct(num(i.price)-num(i.cost),num(i.price))}</div></td><td class="n">${s.qty}</td><td class="n">${won(s.sales-s.cost)}</td>
  <td style="white-space:nowrap"><button class="sm" onclick="itemModal('${i.id}')">수정</button> <button class="sm danger" onclick="delItem('${i.id}')">삭제</button></td></tr>`}).join('')}
  </tbody></table></div>`:'<div class="empty">품목이 없습니다. 직접 등록하거나, 수주를 입력하면 자동으로 등록돼요.</div>'}</div>`;
}
function itemModal(id){
  const i=id?DB.items.find(x=>x.id===id):{name:'',brand:'',category:'',cost:'',price:'',supplier:'',memo:''};
  openModal(`<h2>${id?'품목 수정':'품목 등록'} <button onclick="closeModal()">닫기</button></h2>
  <div class="grid3">
   <label class="f">브랜드<input id="iBrand" value="${esc(i.brand||'')}" placeholder="예: HERMES"></label>
   <label class="f">품목명<input id="iName" value="${esc(i.name)}"></label>
   <label class="f">분류<input id="iCat" value="${esc(i.category||'')}" placeholder="가방, 지갑, 신발..."></label>
   <label class="f">기본 원가<input id="iCost" inputmode="numeric" value="${i.cost===''?'':num(i.cost).toLocaleString('ko-KR')}"></label>
   <label class="f">기본 판매가<input id="iPrice" inputmode="numeric" value="${i.price===''?'':num(i.price).toLocaleString('ko-KR')}"></label>
   <label class="f">공급처 (가져오는 분)<input id="iSup" list="dlSuppliers" value="${esc(i.supplier||'')}"></label>
   <label class="f" style="grid-column:span 3">메모<input id="iMemo" value="${esc(i.memo||'')}"></label>
  </div><div class="hint">기본 원가·판매가는 수주 입력 때 자동으로 채워지는 값이에요. 실제 집계는 수주마다 입력한 금액으로 계산됩니다.</div>
  <div class="foot"><button onclick="closeModal()">취소</button><button class="primary" onclick="saveItem('${id||''}')">저장</button></div>`);
}
function saveItem(id){
  const name=$('#iName').value.trim();if(!name){alert('품목명을 입력해주세요');return}
  const v={name,brand:$('#iBrand').value.trim(),category:$('#iCat').value.trim(),cost:num($('#iCost').value),price:num($('#iPrice').value),supplier:$('#iSup').value.trim(),memo:$('#iMemo').value.trim(),auto:false};
  if(id)Object.assign(DB.items.find(x=>x.id===id),v);else DB.items.push({id:uid(),createdAt:todayStr(),...v});
  save();closeModal();render();
}
function delItem(id){if(!confirm('품목을 삭제할까요? (이미 입력한 수주 기록은 그대로 남아요)'))return;DB.items=DB.items.filter(x=>x.id!==id);DB.orders.forEach(o=>o.lines.forEach(l=>{if(l.itemId===id)delete l.itemId}));save();render()}
