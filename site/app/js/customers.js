/* ================= 고객 ================= */
function custModal(id){
  const c=id?cust(id):{name:'',phone:'',channel:'인스타그램',handle:'',address:'',memo:''};
  openModal(`<h2>${id?'고객 수정':'고객 등록'} <button onclick="closeModal()">닫기</button></h2>
  <div class="grid2">
   <label class="f">이름<input id="cName" value="${esc(c.name)}"></label>
   <label class="f">연락처<input id="cPhone" value="${esc(c.phone||'')}"></label>
   <label class="f">주 채널<select id="cCh">${CHANNELS.map(s=>`<option ${c.channel===s?'selected':''}>${s}</option>`).join('')}</select></label>
   <label class="f">SNS 아이디<input id="cHandle" value="${esc(c.handle||'')}" placeholder="@아이디"></label>
   <label class="f">개인통관고유부호<input id="cCustoms" value="${esc(c.customs||'')}" placeholder="P로 시작하는 13자리" maxlength="13" autocomplete="off" style="text-transform:uppercase"></label>
   <label class="f" style="grid-column:span 2">주소<input id="cAddr" value="${esc(c.address||'')}"></label>
   <label class="f" style="grid-column:span 2">메모<textarea id="cMemo" rows="3">${esc(c.memo||'')}</textarea></label>
  </div><div class="foot"><button onclick="closeModal()">취소</button><button class="primary" onclick="saveCust('${id||''}')">저장</button></div>`);
}
function saveCust(id){
  const name=$('#cName').value.trim();if(!name){alert('이름을 입력해주세요');return}
  if(DB.customers.some(c=>c.name===name&&c.id!==id)&&!confirm('같은 이름의 고객이 이미 있어요. 그래도 저장할까요?'))return;
  const customs=$('#cCustoms').value.replace(/\s/g,'').toUpperCase();
  if(customs&&!/^P\d{12}$/.test(customs)&&!confirm('통관부호는 보통 P와 숫자 12자리예요. 이대로 저장할까요?'))return;
  const v={customs,name,phone:$('#cPhone').value.trim(),channel:$('#cCh').value,handle:$('#cHandle').value.trim(),address:$('#cAddr').value.trim(),memo:$('#cMemo').value.trim()};
  if(id)Object.assign(cust(id),v);else DB.customers.push({id:uid(),createdAt:todayStr(),...v});
  save();closeModal();render();
}
function delCust(id){if(DB.orders.some(o=>o.customerId===id)){alert('이 고객의 주문이 있어 삭제할 수 없어요. 주문을 먼저 삭제해주세요.');return}if(!DB.customers.some(c=>c.id===id)){toast('이미 삭제된 고객이에요');return}if(!confirm("고객을 삭제할까요?\n삭제한 고객은 '삭제 여부 Y'로 조회해서 복원할 수 있어요."))return;softDelete('customers',id);closeModal();save();render()}
