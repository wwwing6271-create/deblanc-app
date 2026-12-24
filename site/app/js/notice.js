/* ================= 고객 사이트 공지 =================
   공지는 DB.settings.shop.notices에 둔다. 대표 이미지는 품목 사진과 같은 보관함의 notice 폴더에 올리고 경로만 저장한다.
   고객용 사이트에는 서버 함수 shop_notices(setup/8_공지_설정.sql)가 '보이기'이고 기간 안인 공지만 내보낸다. */
const NOTICE_PHOTO=1600;
let NT=null,NT_BUSY=false; // NT: 수정 창에서 고치는 중인 공지
/* 최근 공지부터. 시작하는 날이 같으면 나중에 쓴 것이 먼저(shop_notices와 같은 순서) */
const noticeList=()=>DB.settings.shop.notices.map((n,i)=>[n,i]).sort((a,b)=>b[0].from.localeCompare(a[0].from)||b[1]-a[1]).map(x=>x[0]);
const noticeState=n=>n.on!=='Y'?'off':n.from>todayStr()?'wait':n.to&&n.to<todayStr()?'end':'on';
const NOTICE_BADGE={on:['b-good','보이는 중'],wait:['b-warn','시작 전'],end:['b-gray','기간 끝남'],off:['b-gray','숨김']};
function renderNotice(){
  const l=noticeList(),strip=l.find(n=>n.top==='Y'&&noticeState(n)==='on');
  $('#main').innerHTML=`<h2>고객 사이트 공지</h2>
  <div class="card"><div class="row"><p class="small muted" style="margin:0;flex:1 1 320px">휴무나 주문 마감 같은 소식을 고객용 사이트의 공지사항에 올려요. 중요한 공지는 사이트 맨 위 한 줄에도 보이게 할 수 있어요. 바꾸면 고객이 사이트를 새로 열 때부터 보여요.</p>
   <button class="primary" onclick="noticeModal()">+ 공지 추가</button></div></div>
  ${l.length?'':'<div class="card"><p style="margin:0">아직 올린 공지가 없어요. 보이는 공지가 없는 동안에는 고객용 사이트에 공지사항 메뉴가 나오지 않아요.</p></div>'}
  ${l.map(n=>{const s=noticeState(n),[c,t]=NOTICE_BADGE[s];return`<div class="card ntr ${s==='on'?'':'off'}"><div class="ntp">${n.photo?`<img src="${esc(photoUrl(n.photo))}" alt="">`:'<span class="small muted">이미지 없음</span>'}</div><div>
    <div class="row"><b class="ntt">${esc(n.title)}</b><span class="badge ${c}">${t}</span>${n.top==='Y'&&s!=='end'&&s!=='off'?`<span class="small muted">${n===strip?'지금 맨 위 한 줄에 보여요':s==='wait'?'시작하면 맨 위 한 줄에 보여요':'더 최근 공지가 맨 위 한 줄에 있어요'}</span>`:''}</div>
    <p class="small muted">${fmtDate(n.from)}부터 ${n.to?fmtDate(n.to)+'까지':'계속'}</p>${n.body?`<p class="ntb">${esc(n.body)}</p>`:''}
    <div class="row"><button class="sm" onclick="noticeModal('${n.id}')">수정</button><button class="sm" onclick="noticeToggle('${n.id}')">${n.on==='Y'?'숨기기':'보이기'}</button><button class="sm danger" onclick="noticeDel('${n.id}')">삭제</button></div></div></div>`}).join('')}`;
}
function noticeToggle(id){
  const n=DB.settings.shop.notices.find(x=>x.id===id);if(!n)return;n.on=n.on==='Y'?'N':'Y';save();
  toast({on:'고객용 사이트에 보여요',off:'고객용 사이트에서 숨겼어요',wait:'시작하는 날부터 보여요',end:'기간이 끝나 보이지 않아요. 수정에서 날짜를 바꿔주세요'}[noticeState(n)]);renderNotice();
}
function noticeDel(id){if(!confirm('이 공지를 삭제할까요? 되돌릴 수 없어요.\n잠시 안 보이게만 하려면 "숨기기"를 눌러주세요.'))return;DB.settings.shop.notices=DB.settings.shop.notices.filter(n=>n.id!==id);save();toast('공지를 삭제했어요');renderNotice()}
function noticeModal(id){
  const n=DB.settings.shop.notices.find(x=>x.id===id);NT_BUSY=false;
  NT=n?{...n}:{id:'',title:'',body:'',photo:'',from:todayStr(),to:'',top:'N',on:'Y'};
  openModal(`<h2>${n?'공지 수정':'공지 추가'} <button onclick="closeModal()">닫기</button></h2>
  <div class="nte"><div><div class="ntp" id="ntView"></div>
    <div class="row" style="margin-top:12px"><label class="btn">대표 이미지 고르기<input type="file" id="ntFile" accept="image/*" style="display:none" onchange="noticePhoto(this)"></label><button id="ntX" onclick="NT.photo='';noticeDraw('')">이미지 빼기</button></div>
    <div class="hint" id="ntNote" role="status"></div><div class="hint">이미지는 없어도 돼요. 목록에는 가로 4 × 세로 3으로 잘려 보이고, 공지를 열면 전체가 보여요.</div></div>
   <div class="grid2">
    <label class="f full">제목<input id="ntTitle" maxlength="60" value="${esc(NT.title)}" oninput="NT.title=this.value" placeholder="예: 연말연시 휴무 안내"></label>
    <label class="f full">내용 (줄을 바꾸면 그대로 보여요)<textarea rows="9" maxlength="3000" oninput="NT.body=this.value">${esc(NT.body)}</textarea></label>
    <label class="f">보이기 시작하는 날<input type="date" value="${esc(NT.from)}" onchange="NT.from=this.value"></label>
    <label class="f">마지막 날 (비우면 계속 보여요)<input type="date" value="${esc(NT.to)}" onchange="NT.to=this.value"></label>
    <label class="full ntc"><input type="checkbox" ${NT.top==='Y'?'checked':''} onchange="NT.top=this.checked?'Y':'N'"><span>사이트 맨 위 한 줄에도 보이기<small class="muted">제목이 한 줄로 보이고, 누르면 공지가 열려요. 고객이 닫으면 그 고객에게는 다시 안 보여요.</small></span></label>
   </div></div>
  <div class="foot"><button onclick="closeModal()">취소</button><button class="primary" onclick="noticeSave()">저장</button></div>`);
  noticeDraw();
}
function noticeDraw(note){
  $('#ntView').innerHTML=NT.photo?`<img src="${esc(photoUrl(NT.photo))}" alt="대표 이미지">`:'<span class="small muted">대표 이미지 (선택)</span>';
  $('#ntX').hidden=!NT.photo;if(note!=null)$('#ntNote').textContent=note;
}
async function noticePhoto(inp){
  const f=inp.files[0],me=NT;inp.value='';if(!f||NT_BUSY)return;
  NT_BUSY=true;noticeDraw('이미지를 올리는 중이에요...');
  const r=await putNotice(f);
  if(NT!==me)return; // 올리는 사이 다른 창을 열었으면 버린다
  NT_BUSY=false;
  if(r.path)me.photo=r.path;
  if($('#ntView'))noticeDraw(r.bad?'열 수 없는 이미지예요. JPG나 PNG로 올려주세요.':r.error?'이미지를 올리지 못했어요: '+r.error:'');
}
async function putNotice(f){
  let c;try{c=await shrinkPhoto(f,NOTICE_PHOTO)}catch(e){return{bad:true}}
  if(PREVIEW)return{path:c.toDataURL('image/jpeg',.86)};
  const path=`notice/${uid()}.jpg`;
  try{const{error}=await SB.storage.from('item-photos').upload(path,await photoBlob(c,.86),{contentType:'image/jpeg',cacheControl:'31536000'});return error?{error:error.message}:{path}}
  catch(e){return{error:'인터넷 연결을 확인해 주세요'}}
}
function noticeSave(){
  if(NT_BUSY){alert('이미지를 올리는 중이에요. 잠시 후 저장해 주세요.');return}
  const v={...NT,title:NT.title.trim(),body:NT.body.trim()};
  if(!v.title){alert('제목을 입력해주세요');return}
  if(!v.body&&!v.photo){alert('내용을 쓰거나 대표 이미지를 넣어주세요');return}
  if(!v.from){alert('보이기 시작하는 날을 골라주세요');return}
  if(v.to&&v.to<v.from){alert('마지막 날이 시작하는 날보다 빨라요');return}
  const l=DB.settings.shop.notices,i=l.findIndex(n=>n.id===v.id);
  if(i>=0)l[i]=v;else l.push({...v,id:uid()});
  save();closeModal();toast('공지를 저장했어요');renderNotice();
}
