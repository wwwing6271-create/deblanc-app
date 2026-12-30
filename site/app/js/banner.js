/* ================= 고객 사이트 배너 =================
   배너는 DB.settings.shop.banners에 순서대로 둔다. 사진은 품목 사진과 같은 보관함의 banner 폴더에 올리고 경로만 저장한다.
   고객용 사이트에는 서버 함수 shop_banners(setup/6_배너_설정.sql)가 '보이기'인 배너만 내보낸다. */
const BANNER_MAX=6,BANNER_PC=[2400,670],BANNER_MO=[1200,1500];
const bannerSize=mo=>{const[w,h]=mo?BANNER_MO:BANNER_PC;return`가로 ${w} × 세로 ${h}`}; // 권장 사진 크기(픽셀)
let BN=null,BN_BUSY=''; // BN: 수정 창에서 고치는 중인 배너
const bannerList=()=>DB.settings.shop.banners;
const bannerLinks=()=>[['','버튼 없음'],['list','제품 목록'],['order','내 주문 조회'],...codeNames('category').map(c=>['cat:'+c,'분류: '+c]),...codeList('brand').filter(b=>b.use!==false).map(b=>['brand:'+b.name,'브랜드: '+b.name])];
/* pos는 '글 위치'와 '휴대폰에서 보일 부분(왼쪽 0 ~ 오른쪽 100)'을 띄어 쓴 값이다. 예: 'left 70'. 고객용 사이트 banner.js와 같은 규칙.
   보일 부분을 정하지 않았으면 글이 왼쪽일 때 오른쪽으로 조금 치우쳐(70) 보인다. */
const bannerPos=b=>{const[p,x]=String(b.pos||'').split(' '),mid=p==='center';return{pos:mid?'center':'left',mid,set:x||'',x:/^\d{1,3}$/.test(x)&&+x<=100?+x:mid?50:70}};
const bannerText=b=>!!(b.title||b.sub||b.btn&&b.link);
/* 고객 화면과 같은 비율로 줄여 보여준다 */
function bannerView(b,mo){
  const p=mo?b.photoM||b.photo:b.photo;
  return`<div class="bnv ${mo?'mo':''} ${mo&&p&&!b.photoM?bannerText(b)?'crop':'no':''} ${b.tone==='light'?'light':''} ${bannerPos(b).mid?'mid':''}" style="--x:${bannerPos(b).x}%">${p?`<img src="${esc(photoUrl(p))}" alt="">`:`<div class="em"><strong>${bannerSize(mo)}</strong>픽셀 크기의 사진이 알맞아요</div>`}
    ${p&&bannerText(b)?`<div class="tx"><b>${esc(b.title).replace(/\n/g,'<br>')}</b>${b.sub?`<span>${esc(b.sub)}</span>`:''}${b.link&&b.btn?`<i>${esc(b.btn)}</i>`:''}</div>`:''}</div>`;
}
function renderBanner(){
  const l=bannerList(),on=l.filter(b=>b.on==='Y').length;
  $('#main').innerHTML=`<h2>고객 사이트 배너</h2>
  <div class="card"><div class="row"><p class="small muted" style="margin:0;flex:1 1 320px">고객용 사이트 첫 화면 위쪽에서 4초마다 넘어가는 사진이에요. 3장 정도가 알맞고 ${BANNER_MAX}장까지 넣을 수 있어요. 바꾸면 고객이 사이트를 새로 열 때부터 보여요.</p>
   ${l.length<BANNER_MAX?'<button class="primary" onclick="bannerModal()">+ 배너 추가</button>':''}</div></div>
  ${on?'':`<div class="card"><p style="margin:0">${l.length?'보이는 배너가 없어요.':'아직 올린 배너가 없어요.'} 지금 고객용 사이트에는 기본 배너 3장이 보여요. 배너를 하나라도 올려 보이게 하면 기본 배너는 사라져요.</p></div>`}
  ${l.map((b,i)=>`<div class="card bnr ${b.on==='Y'?'':'off'}">${bannerView(b)}<div class="bnr-i"><div class="row"><b>${i+1}번째</b><span class="badge ${b.on==='Y'?'b-good':'b-gray'}">${b.on==='Y'?'보이는 중':'숨김'}</span></div>
    <p>${esc(b.title||b.alt||'글 없음')}</p><p class="small muted">${esc(b.link&&b.btn?`버튼: ${b.btn} → ${bannerLinks().find(x=>x[0]===b.link)?.[1]||'제품 목록'}`:'버튼 없음')}${b.photoM?'':' · 휴대폰용 사진 없음'}</p>
    <div class="row"><button class="sm" onclick="bannerMove(${i},-1)" ${i?'':'disabled'} aria-label="${i+1}번째 배너 앞으로">앞으로</button><button class="sm" onclick="bannerMove(${i},1)" ${i<l.length-1?'':'disabled'} aria-label="${i+1}번째 배너 뒤로">뒤로</button>
    <button class="sm" onclick="bannerModal('${b.id}')">수정</button><button class="sm" onclick="bannerToggle('${b.id}')">${b.on==='Y'?'숨기기':'보이기'}</button><button class="sm danger" onclick="bannerDel('${b.id}')">삭제</button></div></div></div>`).join('')}`;
}
function bannerMove(i,d){const l=bannerList();if(!l[i+d])return;[l[i],l[i+d]]=[l[i+d],l[i]];save();renderBanner()}
function bannerToggle(id){const b=bannerList().find(x=>x.id===id);if(!b)return;b.on=b.on==='Y'?'N':'Y';save();toast(b.on==='Y'?'고객용 사이트에 보여요':'고객용 사이트에서 숨겼어요');renderBanner()}
function bannerDel(id){if(!confirm('이 배너를 삭제할까요? 되돌릴 수 없어요.\n잠시 안 보이게만 하려면 "숨기기"를 눌러주세요.'))return;DB.settings.shop.banners=bannerList().filter(b=>b.id!==id);save();toast('배너를 삭제했어요');renderBanner()}
function bannerModal(id){
  const b=bannerList().find(x=>x.id===id);BN_BUSY='';
  BN=b?{...b}:{id:'',photo:'',photoM:'',title:'',sub:'',btn:'제품 보기',link:'list',pos:'left',tone:'dark',alt:'',on:'Y'};
  const links=bannerLinks();if(!links.some(x=>x[0]===BN.link))links.push([BN.link,BN.link.replace(/^\w+:/,'')+' (목록에 없음)']);
  const sel=(k,o)=>`<select onchange="bannerSet('${k}',this.value)">${o.map(([v,t])=>`<option value="${esc(v)}" ${BN[k]===v?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
  openModal(`<h2>${b?'배너 수정':'배너 추가'} <button onclick="closeModal()">닫기</button></h2>
  <div class="bne" id="bnView"></div>
  <div class="hint" id="bnNote" role="status"></div>
  <div class="row" style="margin:12px 0 18px"><label class="btn">PC용 사진 고르기<input type="file" id="bnPc" accept="image/*" style="display:none" onchange="bannerPhoto('photo',this)"></label>
   <label class="btn">휴대폰용 사진 고르기 (선택)<input type="file" id="bnMo" accept="image/*" style="display:none" onchange="bannerPhoto('photoM',this)"></label><button id="bnMoX" onclick="bannerSet('photoM','')">휴대폰용 빼기</button></div>
  <label class="f" id="bnX" style="max-width:420px;margin-bottom:18px">휴대폰에서 보일 부분 (PC용 사진의 왼쪽 ↔ 오른쪽)<input type="range" min="0" max="100" step="5" value="${bannerPos(BN).x}" oninput="bannerSet('pos',bannerPos(BN).pos+' '+this.value)"></label>
  <div class="grid2">
   <label class="f full">큰 글 (줄을 바꾸면 그대로 보여요)<textarea rows="2" maxlength="60" oninput="bannerSet('title',this.value)">${esc(BN.title)}</textarea></label>
   <label class="f full">작은 글<input maxlength="80" value="${esc(BN.sub)}" oninput="bannerSet('sub',this.value)"></label>
   <label class="f">버튼을 누르면${sel('link',links)}</label>
   <label class="f">버튼 글<input maxlength="16" value="${esc(BN.btn)}" oninput="bannerSet('btn',this.value)"></label>
   <label class="f">글 색${sel('tone',[['dark','어두운 글 (밝은 사진용)'],['light','밝은 글 (어두운 사진용)']])}</label>
   <label class="f">글 위치<select onchange="bannerSet('pos',[this.value,bannerPos(BN).set].join(' ').trim())">${[['left','왼쪽'],['center','가운데']].map(([v,t])=>`<option value="${v}" ${bannerPos(BN).pos===v?'selected':''}>${t}</option>`).join('')}</select></label>
   <label class="f full">사진 설명 (사진에 글이 들어 있을 때, 화면을 읽어 주는 기능용)<input maxlength="100" value="${esc(BN.alt)}" oninput="bannerSet('alt',this.value)" placeholder="예: 연말 감사 이벤트 12월 24일까지"></label>
  </div>
  <div class="hint">사진 안에 이미 글이 들어 있으면 큰 글과 작은 글을 비우고 버튼을 '버튼 없음'으로 두세요. 큰 화면에서는 위아래가 조금 잘릴 수 있으니 중요한 부분은 사진 가운데에 두세요. 휴대폰용을 따로 넣지 않으면 휴대폰에서는 PC용 사진의 일부가 크게 보이고 글은 사진 위에 놓여요. 글을 모두 비운 배너는 자르지 않고 사진 전체를 보여요.</div>
  <div class="foot"><button onclick="closeModal()">취소</button><button class="primary" id="bnSave" onclick="bannerSave()">저장</button></div>`);
  $('#modal').classList.add('wide');bannerDraw();
}
function bannerSet(k,v){BN[k]=v;bannerDraw()}
function bannerDraw(note){
  $('#bnView').innerHTML=`<div><span class="small">PC용${BN.photo?` · 알맞은 크기 ${bannerSize()}`:''}</span>${bannerView(BN)}</div><div><span class="small">휴대폰용 (선택)${BN.photo||BN.photoM?` · ${bannerSize(true)}`:''}</span>${bannerView(BN,true)}</div>`;
  $('#bnMoX').hidden=!BN.photoM;$('#bnX').hidden=!BN.photo||!!BN.photoM||!bannerText(BN);$('#bnX input').value=bannerPos(BN).x;if(note!=null)$('#bnNote').textContent=note;
}
async function bannerPhoto(k,inp){
  const f=inp.files[0],me=BN;inp.value='';if(!f||BN_BUSY)return;
  BN_BUSY=k;bannerDraw('사진을 올리는 중이에요...');
  const r=await putBanner(f,k==='photoM');BN_BUSY='';
  if(BN!==me)return; // 올리는 사이 다른 창을 열었으면 버린다
  if(r.bad)return bannerDraw('열 수 없는 사진이에요. JPG나 PNG로 올려주세요.');
  if(r.error)return bannerDraw('사진을 올리지 못했어요: '+r.error);
  me[k]=r.path;
  const[w,h]=k==='photo'?BANNER_PC:BANNER_MO,q=(r.w/r.h)/(w/h);
  bannerDraw([q>1.15?'사진이 길어서 양옆이 조금 잘려요.':q<.87?'사진이 높아서 위아래가 조금 잘려요.':'',r.w<w*.6?`사진이 작아서 큰 화면에서 흐려 보일 수 있어요. 가로 ${w} 정도가 좋아요.`:''].filter(Boolean).join(' '));
}
/* 배너 사진 한 장을 줄여서 올린다. 이름이 _b.jpg로 끝나는 것은 가벼운 사진을 함께 올린 것이다. 고객용 early.js의 bannerFile과 같은 규칙:
   _b_m.jpg 작은 화면용, _b_p위치.jpg 휴대폰용 사진이 없는 배너에서 휴대폰에 보일 부분(4:5)만 자른 것. 자르기는 위치가 정해지는 저장 때 한다 */
const bannerSmall=(p,t)=>p.replace(/_b\.jpg$/,`_b_${t}.jpg`);
async function bannerUp(path,c,q){
  const{error}=await within(SB.storage.from('item-photos').upload(path,await photoBlob(c,q),{contentType:'image/jpeg',cacheControl:'31536000'}),PHOTO_WAIT.send,'서버가 답하지 않아요').catch(error=>({error}));
  return error&&!/exists/i.test(error.message)?error.message:'';
}
/* 사진(캔버스)을 큰 것과 작은 것으로 올리고 경로를 돌려준다 */
async function bannerPair(c,mo){
  const path=`banner/${uid()}_b.jpg`,m=await shrinkPhoto(c,mo?1000:1600);
  const errs=await Promise.all([bannerUp(path,c,.8),bannerUp(bannerSmall(path,'m'),m,.78)]),error=errs.find(Boolean);
  return error?{error}:{path};
}
async function bannerCrop(b){
  if(PREVIEW||!b.photo||b.photoM||!bannerText(b)||!/_b\.jpg$/.test(b.photo))return'';
  const r=await netFetch(photoUrl(b.photo));if(!r.ok)return'사진을 받지 못했어요';
  const im=await createImageBitmap(await r.blob()),x=bannerPos(b).x,w=Math.min(im.width,Math.round(im.height*.8)),h=Math.min(im.height,Math.round(w/.8)),k=Math.min(1,1000/w);
  const c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);
  c.getContext('2d').drawImage(im,(im.width-w)*x/100,(im.height-h)/2,w,h,0,0,c.width,c.height);im.close();
  return bannerUp(bannerSmall(b.photo,'p'+x),c,.8);
}
/* 예전에 올린 배너를 가벼운 사진으로 바꾼다. 관리 사이트를 열 때 한 번만 하고, 원래 사진 파일은 지우지 않는다 */
async function bannerLighten(){
  for(const id of bannerList().filter(b=>b.photo&&(!/_b\.jpg$/.test(b.photo)||b.photoM&&!/_b\.jpg$/.test(b.photoM))).map(b=>b.id)){
    const b=bannerList().find(x=>x.id===id),old={photo:b.photo,photoM:b.photoM},v={};
    for(const k of['photo','photoM']){if(!b[k]||/_b\.jpg$/.test(b[k]))continue;
      const r=await netFetch(photoUrl(b[k]));if(!r.ok)return;
      const p=await bannerPair(await shrinkPhoto(await r.blob(),BANNER_PC[0]),k==='photoM');if(p.error)return;v[k]=p.path}
    if(await bannerCrop({...b,...v}))return;
    const now=bannerList().find(x=>x.id===id); // 그 사이 고쳤으면 건드리지 않는다
    if(!now||now.photo!==old.photo||now.photoM!==old.photoM||BN?.id===id&&$('#modalBg').classList.contains('on'))continue;
    Object.assign(now,v);save();
  }
}
/* 보관함은 한 장에 2MB까지라 넘으면 화질을 조금씩 낮춘다(photoBlob). */
async function putBanner(f,mo){
  let c;try{c=await shrinkPhoto(f,BANNER_PC[0])}catch(e){return{bad:true}}
  const size={w:c.width,h:c.height};
  if(PREVIEW)return{path:c.toDataURL('image/jpeg',.86),...size};
  try{return{...await bannerPair(c,mo),...size}}catch(e){return{error:e.message}}
}
async function bannerSave(){
  if(BN_BUSY){alert('사진을 올리는 중이에요. 잠시 후 저장해 주세요.');return}
  if(!BN.photo){alert('PC용 사진을 골라주세요');return}
  if(BN.link&&!BN.btn.trim()){alert('버튼 글을 입력하거나, 버튼을 누르면 칸을 "버튼 없음"으로 바꿔주세요');return}
  const v={...BN,title:BN.title.trim(),sub:BN.sub.trim(),btn:BN.link?BN.btn.trim():'',alt:BN.alt.trim()};
  const me=BN;BN_BUSY='crop';$('#bnSave').disabled=true;await within(bannerCrop(v),20000,'').catch(()=>{});BN_BUSY=''; // 못 잘라도 고객용 사이트는 PC용 사진을 쓴다
  if(BN!==me||!$('#bnSave')||!$('#modalBg').classList.contains('on'))return;$('#bnSave').disabled=false;
  const l=bannerList(),i=l.findIndex(b=>b.id===v.id);
  if(i>=0)l[i]=v;else if(l.length>=BANNER_MAX){alert(`배너는 ${BANNER_MAX}장까지 넣을 수 있어요`);return}else l.push({...v,id:uid()});
  save();closeModal();toast('배너를 저장했어요');renderBanner();
}
