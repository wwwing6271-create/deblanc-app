/* ================= 품목 ================= */
function itemModal(id){
  const i=id?DB.items.find(x=>x.id===id):{name:'',brand:'',category:'',cost:'',price:'',supplier:'',memo:''};
  openModal(`<h2>${id?'품목 수정':'품목 등록'} <button onclick="closeModal()">닫기</button></h2>
  <div class="grid3">
   <label class="f">브랜드<input id="iBrand" value="${esc(i.brand||'')}" placeholder="예: HERMES"></label>
   <label class="f">품목명<input id="iName" value="${esc(i.name)}"></label>
   <label class="f">분류<input id="iCat" list="dlCategories" value="${esc(i.category||'')}" placeholder="가방, 지갑, 신발..."></label>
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
  addCode('supplier',v.supplier);addCode('category',v.category);
  if(id)Object.assign(DB.items.find(x=>x.id===id),v);else DB.items.push({id:uid(),createdAt:todayStr(),...v});
  save();closeModal();render();
}
function delItem(id){if(!DB.items.some(x=>x.id===id)){toast('이미 삭제된 품목이에요');return}if(!confirm("품목을 삭제할까요? (이미 입력한 수주 기록은 그대로 남아요)\n삭제한 품목은 '삭제 여부 Y'로 조회해서 복원할 수 있어요."))return;softDelete('items',id);closeModal();save();render()}
