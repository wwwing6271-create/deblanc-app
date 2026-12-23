/* ================= 품목 ================= */
/* 사진은 Supabase 보관함(item-photos)에 올리고 품목에는 파일 경로만 저장한다. 미리보기에서는 올리지 않고 화면에만 둔다. */
let ITEM_PHOTOS=[],ITEM_NEW_ID='',PHOTO_BUSY=0;
const PHOTO_MAX=10;
const photoUrl=p=>/^data:/.test(p)?p:`${CONFIG.SUPABASE_URL}/storage/v1/object/public/item-photos/${p}`;
function renderPhotos(){
  const el=$('#iPhotos');if(!el)return;
  el.innerHTML=ITEM_PHOTOS.map((p,i)=>`<div class="ph"><img src="${esc(photoUrl(p))}" alt="사진 ${i+1}">
    <div class="row">${i?`<button class="sm" onclick="ITEM_PHOTOS.unshift(ITEM_PHOTOS.splice(${i},1)[0]);renderPhotos()">대표로</button>`:'<span class="small muted">대표 사진</span>'}<button class="sm danger" onclick="ITEM_PHOTOS.splice(${i},1);renderPhotos()">빼기</button></div></div>`).join('')
    +(ITEM_PHOTOS.length<PHOTO_MAX?`<label class="btn">${PHOTO_BUSY?'올리는 중...':'+ 사진 추가'}<input type="file" id="iFile" accept="image/*" multiple style="display:none" onchange="addPhotos(this.files)" ${PHOTO_BUSY?'disabled':''}></label>`:'');
}
async function shrinkPhoto(f,max=1200){
  const b=await createImageBitmap(f);const k=Math.min(1,max/Math.max(b.width,b.height));
  const c=document.createElement('canvas');c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);
  return c; // 새로 그리면서 촬영 위치 같은 사진 속 정보도 함께 빠진다
}
/* 사진 한 장을 줄여서 올린다. 결과: {path} 올림 / {bad} 열 수 없는 사진 / {error} 올리기 실패 */
async function putPhoto(id,f){
  let c;try{c=await shrinkPhoto(f)}catch(e){return{bad:true}}
  if(PREVIEW)return{path:c.toDataURL('image/jpeg',.85)};
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));const path=`${id}/${uid()}.jpg`;
  const{error}=await SB.storage.from('item-photos').upload(path,blob,{contentType:'image/jpeg',cacheControl:'31536000'});
  return error?{error:error.message}:{path};
}
async function addPhotos(files){
  const list=ITEM_PHOTOS,id=ITEM_NEW_ID; // 올리는 사이 다른 품목 창을 열어도 섞이지 않게
  PHOTO_BUSY=1;const picked=[...files].slice(0,PHOTO_MAX-list.length);renderPhotos();
  for(const f of picked){
    const p=await putPhoto(id,f);
    if(p.bad){alert(`${f.name}: 이 사진 형식은 열 수 없어요. JPG나 PNG로 올려주세요.`);continue}
    if(p.error){alert('사진을 올리지 못했어요: '+p.error);break}
    list.push(p.path);
  }
  PHOTO_BUSY=0;renderPhotos();
}
function togglePub(id){const i=DB.items.find(x=>x.id===id);if(!i)return;
  if(i.pub==='Y')i.pub='N';else{i.pub='Y';i.pubAt=nowStamp()}
  save();toast(i.pub==='Y'?'고객용 사이트에 공개했어요':'고객용 사이트에서 숨겼어요');render()}
function itemModal(id){
  const i=id?DB.items.find(x=>x.id===id):{name:'',brand:'',category:'',cost:'',supplier:'',memo:''};
  ITEM_PHOTOS=[...(i.photos||[])];ITEM_NEW_ID=id||uid();
  openModal(`<h2>${id?'품목 수정':'품목 등록'} <button onclick="closeModal()">닫기</button></h2>
  <div class="grid3">
   <label class="f">브랜드<input id="iBrand" list="dlBrands" value="${esc(i.brand||'')}" placeholder="목록에서 고르기" onchange="this.value=brandName(this.value)" autocomplete="off"></label>
   <label class="f">품목명<input id="iName" value="${esc(i.name)}"></label>
   <label class="f">분류<input id="iCat" list="dlCategories" value="${esc(i.category||'')}" placeholder="가방, 지갑, 신발..."></label>
   <label class="f">기본 원가<input id="iCost" inputmode="numeric" value="${i.cost===''?'':num(i.cost).toLocaleString('ko-KR')}"></label>
   <label class="f">공급처 (가져오는 분)<input id="iSup" list="dlSuppliers" value="${esc(i.supplier||'')}"></label>
   <label class="f" style="grid-column:span 3">메모<input id="iMemo" value="${esc(i.memo||'')}"></label>
  </div><div class="hint">기본 원가는 수주 입력 때 자동으로 채워지는 값이에요. 판매가는 주문마다 수주에서 입력하고, 집계도 수주에 입력한 금액으로 계산됩니다.</div>
  <h3 style="margin-top:22px">고객용 사이트</h3>
  <label class="row"><input type="checkbox" id="iPub" ${i.pub==='Y'?'checked':''}> 고객에게 공개 (물품 찾기에 나와요)</label>
  <div class="grid3" style="margin-top:14px">
   <label class="f">예상 납기 (고객에게 보임)<input id="iLead" value="${esc(i.lead||'')}" placeholder="예: 2~3주" maxlength="30"></label>
   <label class="f" style="grid-column:span 2">고객용 설명<input id="iPubDesc" value="${esc(i.pubDesc||'')}" placeholder="색상, 소재, 크기 등" maxlength="300"></label>
  </div>
  <div class="photos" id="iPhotos"></div>
  <div class="hint">원가, 공급처, 메모는 고객용 사이트로 나가지 않아요. 가격은 '가격 문의'로 표시돼요.</div>
  <div class="foot"><button onclick="closeModal()">취소</button><button class="primary" onclick="saveItem('${id||''}')">저장</button></div>`);
  renderPhotos();
}
function saveItem(id){
  if(PHOTO_BUSY){alert('사진을 올리는 중이에요. 잠시 후 저장해 주세요.');return}
  const name=$('#iName').value.trim();if(!name){alert('품목명을 입력해주세요');return}
  const brand=askBrand($('#iBrand').value);if(brand===null)return;
  const v={name,brand,category:$('#iCat').value.trim(),cost:num($('#iCost').value),supplier:$('#iSup').value.trim(),memo:$('#iMemo').value.trim(),auto:false,
    pub:$('#iPub').checked?'Y':'N',lead:$('#iLead').value.trim(),pubDesc:$('#iPubDesc').value.trim(),photos:ITEM_PHOTOS};
  if(v.pub==='Y'&&DB.items.find(x=>x.id===id)?.pub!=='Y')v.pubAt=nowStamp();
  addCode('supplier',v.supplier);addCode('category',v.category);
  if(id)Object.assign(DB.items.find(x=>x.id===id),v);else DB.items.push({id:ITEM_NEW_ID,createdAt:todayStr(),...v});
  save();closeModal();render();
}
function delItem(id){if(!DB.items.some(x=>x.id===id)){toast('이미 삭제된 품목이에요');return}if(!confirm("품목을 삭제할까요? (이미 입력한 수주 기록은 그대로 남아요)\n삭제한 품목은 '삭제 여부 Y'로 조회해서 복원할 수 있어요."))return;softDelete('items',id);closeModal();save();render()}
