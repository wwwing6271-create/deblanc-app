/* ================= 고객 ================= */
let CQ='';
function renderCustomers(){
  const q=CQ.trim().toLowerCase();
  let list=DB.customers.map(c=>{const os=DB.orders.filter(o=>o.customerId===c.id&&o.status!=='취소');return{...c,n:os.length,total:os.reduce((s,o)=>s+oSales(o),0),profit:os.reduce((s,o)=>s+oSales(o)-oCost(o),0),last:os.map(o=>o.date).sort().slice(-1)[0]||'',open:os.filter(o=>OPEN_STATUSES.includes(o.status)).length,risk:os.filter(o=>['late','soon'].includes(ews(o).level)).length}});
  if(q)list=list.filter(c=>(c.name+' '+(c.phone||'')+' '+(c.handle||'')+' '+(c.memo||'')).toLowerCase().includes(q));
  list.sort((a,b)=>b.last.localeCompare(a.last)||a.name.localeCompare(b.name));
  $('#main').innerHTML=`<div class="toolbar"><h2 style="margin:0">고객</h2><div class="grow"></div>
  <input placeholder="이름·연락처·SNS 검색" value="${esc(CQ)}" oninput="CQ=this.value;const p=this.selectionStart;renderCustomers();const n=document.querySelector('#main input');n.focus();n.setSelectionRange(p,p)" style="width:200px">
  <button class="primary" onclick="custModal()">+ 고객 등록</button></div>
  <div class="card">${list.length?`<div style="overflow-x:auto"><table><thead><tr><th>이름</th><th>연락처</th><th>채널 / SNS</th><th class="n">구매 건수</th><th class="n">누적 구매액</th><th class="n">누적 이익</th><th>최근 주문</th><th>진행 중</th><th>메모</th><th></th></tr></thead><tbody>
  ${list.map(c=>`<tr><td><b>${esc(c.name)}</b></td><td>${esc(c.phone||'')}</td><td class="small">${esc(c.channel||'')} ${esc(c.handle||'')}</td><td class="n">${c.n}</td><td class="n">${won(c.total)}</td><td class="n">${won(c.profit)}</td><td>${fmtDate(c.last)}</td>
  <td>${c.open?c.open+'건':''} ${c.risk?`<span class="badge b-crit">${c.risk}</span>`:''}</td><td class="small muted">${esc(c.memo||'')}</td>
  <td style="white-space:nowrap"><button class="sm" onclick="custDetail('${c.id}')">주문내역</button> <button class="sm" onclick="custModal('${c.id}')">수정</button> <button class="sm danger" onclick="delCust('${c.id}')">삭제</button></td></tr>`).join('')}
  </tbody></table></div>`:'<div class="empty">고객이 없습니다. 수주를 입력하면 고객도 자동으로 등록돼요.</div>'}</div>`;
}
function custModal(id){
  const c=id?cust(id):{name:'',phone:'',channel:'인스타그램',handle:'',address:'',memo:''};
  openModal(`<h2>${id?'고객 수정':'고객 등록'} <button onclick="closeModal()">닫기</button></h2>
  <div class="grid2">
   <label class="f">이름<input id="cName" value="${esc(c.name)}"></label>
   <label class="f">연락처<input id="cPhone" value="${esc(c.phone||'')}"></label>
   <label class="f">주 채널<select id="cCh">${CHANNELS.map(s=>`<option ${c.channel===s?'selected':''}>${s}</option>`).join('')}</select></label>
   <label class="f">SNS 아이디<input id="cHandle" value="${esc(c.handle||'')}" placeholder="@아이디"></label>
   <label class="f" style="grid-column:span 2">주소<input id="cAddr" value="${esc(c.address||'')}"></label>
   <label class="f" style="grid-column:span 2">메모<textarea id="cMemo" rows="3">${esc(c.memo||'')}</textarea></label>
  </div><div class="foot"><button onclick="closeModal()">취소</button><button class="primary" onclick="saveCust('${id||''}')">저장</button></div>`);
}
function saveCust(id){
  const name=$('#cName').value.trim();if(!name){alert('이름을 입력해주세요');return}
  if(DB.customers.some(c=>c.name===name&&c.id!==id)&&!confirm('같은 이름의 고객이 이미 있어요. 그래도 저장할까요?'))return;
  const v={name,phone:$('#cPhone').value.trim(),channel:$('#cCh').value,handle:$('#cHandle').value.trim(),address:$('#cAddr').value.trim(),memo:$('#cMemo').value.trim()};
  if(id)Object.assign(cust(id),v);else DB.customers.push({id:uid(),createdAt:todayStr(),...v});
  save();closeModal();render();
}
function delCust(id){if(DB.orders.some(o=>o.customerId===id)){alert('이 고객의 주문이 있어 삭제할 수 없어요. 주문을 먼저 삭제해주세요.');return}if(!confirm('고객을 삭제할까요?'))return;DB.customers=DB.customers.filter(c=>c.id!==id);save();render()}
function custDetail(id){
  const c=cust(id);const os=DB.orders.filter(o=>o.customerId===id).sort((a,b)=>b.date.localeCompare(a.date));
  openModal(`<h2>${esc(c.name)} 주문내역 <button onclick="closeModal()">닫기</button></h2>
  <div class="muted">${esc(c.phone||'')} · ${esc(c.channel||'')} ${esc(c.handle||'')} · ${esc(c.address||'')}</div>
  ${os.length?`<table style="margin-top:10px"><thead><tr><th>주문일</th><th>품목</th><th class="n">판매액</th><th class="n">이익</th><th>진행상황</th><th>납기</th><th>안내</th></tr></thead><tbody>
  ${os.map(o=>`<tr style="cursor:pointer" onclick="orderModal('${o.id}')"><td>${fmtDate(o.date)}</td><td>${esc(oItems(o))}</td><td class="n">${won(oSales(o))}</td><td class="n">${won(oSales(o)-oCost(o))}</td><td><span class="st">${o.status}</span></td><td>${ewsBadge(o)}</td><td>${(o.history||[]).length}회</td></tr>`).join('')}</tbody></table>`:'<div class="empty">주문이 없습니다</div>'}
  <div class="foot"><button class="primary" onclick="orderModal(null,'${id}')">이 고객으로 수주 입력</button></div>`);
}
