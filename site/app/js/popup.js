/* ================= 고객 사이트 팝업 =================
   팝업은 따로 등록하지 않고 공지(notice.js)에 딸려 있다. 공지의 list(공지사항 목록), top(맨 위 한 줄), pop(팝업)이 'Y'인 곳에 보이고, 팝업 모양은 popup에 둔다.
   모든 팝업에 같은 설정(보이는 방식, 보지 않기 기간, 순서)은 DB.settings.shop.popup. 이미지는 공지 이미지처럼 보관함의 notice 폴더에 올린다.
   고객용 사이트에는 서버 함수 shop_live_popups(setup/15_팝업_설정.sql)가 보이는 중인 팝업만 내보낸다. */
const POP_SHOW=3; // 고객에게 한 번에 보이는 수
const POP_BEST=[1000,1250]; // 권장 크기(픽셀)
const POP_SIZE={s:320,m:400,l:500};
const POP_STYLE=[['row','나란히 보이기','화면 가운데에 나란히 놓아요. 휴대폰에서는 한 장씩 옆으로 넘겨 봐요.'],['slide','한 장씩 넘겨 보기','한 자리에 겹쳐 두고 화살표나 손가락으로 넘겨요.'],['corner','아래쪽 작은 창','화면을 가리지 않아서 고객이 바로 둘러볼 수 있어요.']];
const POP_HIDE=[['day','오늘 하루 보지 않기'],['week','일주일 동안 보지 않기']];
const POP_TONE=[['ivory','아이보리'],['dark','차콜'],['gold','골드']];
const popBlank=()=>({kind:'img',photo:'',r:.8,photoM:'',rM:.8,text:'',tone:'ivory',link:'self',btn:'',size:'m',dev:'all'});
let PU_BUSY=false,PU_MO=false,PU_ALL=true,PU_FIND='',PU_TAB='write'; // 고치는 중인 팝업은 NT.popup
const popSet=()=>({style:'row',hide:'day',order:[],...DB.settings.shop.popup});
/* 공지에서 팝업을 꺼낸다. 순서를 정한 것은 그 순서로, 새로 만든 것은 맨 앞에(서버의 shop_live_popups와 같은 순서) */
const popOf=n=>({...popBlank(),...n.popup,id:n.id,name:n.title,from:n.from,to:n.to,on:n.on,list:n.list});
const popList=(l=noticeList())=>{const o=popSet().order,at=n=>o.indexOf(n.id);return l.filter(n=>n.pop==='Y').sort((a,b)=>at(a)-at(b)).map(popOf)};
/* 고객에게 지금 보이는 팝업. 기기마다 앞에서부터 3개(고객용 popup.js와 같은 규칙) */
const popNow=(mo,l=popList())=>l.filter(p=>noticeState(p)==='on'&&p.dev!==(mo?'pc':'mo')).slice(0,POP_SHOW);
const popState=(p,l)=>{const s=noticeState(p);return s==='on'&&!popNow(true,l).includes(p)&&!popNow(false,l).includes(p)?'over':s};
const POP_KINDS=[['self','이 공지 열기'],['','아무 일 없음'],['list','제품 목록'],['item','상품 하나'],['brand','브랜드'],['cat','분류'],['notice','다른 공지'],['ask','카카오톡 문의'],['order','내 주문 조회'],['url','다른 웹 주소']];
const popLink=l=>{const i=String(l||'').indexOf(':');return i<0?[l||'','']:[l.slice(0,i),l.slice(i+1)]};
/* ---------- 고객 화면 모형 ----------
   PC 1280×720, 휴대폰 390×760 화면을 같은 비율로 줄여 그린다(--u가 고객 화면의 1픽셀).
   popFit은 고객용 사이트 popup.js의 popFit과 같은 규칙이라, 두 곳을 함께 고쳐야 한다 */
function popFit(l,vw,vh,style){
  const phone=vw<=640,low=style==='corner',room=vw-(low&&!phone?48:40);
  const w=l.map(p=>Math.max(low?200:240,Math.min(low?360:POP_SIZE[p.size]||400,room,(low?vh*(phone?.42:.6):vh-140)*(p.r||.8))));
  if(style!=='row'||phone||l.length<2)return{row:false,w:[Math.max(...w)]};
  const k=Math.min(1,(room-20*(l.length-1))/w.reduce((a,b)=>a+b,0));
  return k*Math.min(...w)<240?{row:false,w:[Math.max(...w)]}:{row:true,w:w.map(x=>x*k)};
}
function popMock(l,mo,me=null){
  const set=popSet();l=l.map(p=>p.kind==='text'?{...p,r:.8}:({...p,src:mo&&p.photoM||p.photo,r:mo&&p.photoM?p.rM:p.r}));
  const f=l.length?popFit(l,mo?390:1280,mo?760:720,set.style):{w:[]},hide=POP_HIDE.find(h=>h[0]===set.hide)[1];
  const foot=`<div class="pm-f"><span>${hide}</span><span>닫기</span></div>`,at=Math.max(0,l.findIndex(p=>p.id===me));
  const one=(p,w,ft)=>`<div class="pm-p" style="--w:${Math.round(w)}"><div class="pm-i ${p.kind==='text'?'tx '+p.tone:''}" style="aspect-ratio:${p.r||.8}">${p.kind==='text'?`<div><b>${esc(p.name)||'제목'}</b>${p.text?`<p>${esc(p.text)}</p>`:''}</div>`:p.src?`<img src="${esc(photoUrl(p.src))}" alt="">`:'<em>이미지 자리</em>'}${!f.row&&l.length>1?`<u>${at+1} / ${l.length}</u>${mo?'':'<s>‹</s><s>›</s>'}`:''}</div>${p.btn&&(p.link==='self'?p.list!=='N':p.link)?`<div class="pm-b">${esc(p.btn)}</div>`:''}${ft}</div>`;
  return`<div class="pm ${mo?'mo':''} ${set.style==='corner'?'low':''} ${l.length?'':'no'}" role="img" aria-label="${mo?'휴대폰':'PC'} 화면에서 보이는 모습"><div class="pm-top"><span>물품 찾기　내 주문 조회　공지사항</span><b>DEBLANC</b></div><div class="pm-bn"></div><div class="pm-g">${'<i></i>'.repeat(mo?4:12)}</div>
  <div class="pm-o">${l.length?f.row?l.map((p,i)=>one(p,f.w[i],foot)).join(''):one(l[at],f.w[0],foot):`<p>${mo?'휴대폰':'PC'}에서 지금 보이는 팝업이 없어요</p>`}</div></div>`;
}

/* ---------- 공지 화면의 팝업 설정 카드. 팝업을 켠 공지가 있을 때만 보인다 ---------- */
function popupCard(){
  const l=popList(),set=popSet();if(!l.length)return'';
  return`<div class="card pus"><div><h3>팝업이 보이는 방식</h3><div class="puo" role="radiogroup" aria-label="팝업이 보이는 방식">${POP_STYLE.map(([k,t,d])=>`<label class="${set.style===k?'on':''}"><input type="radio" name="puStyle" value="${k}" ${set.style===k?'checked':''} onchange="popupSet('style','${k}')"><span><b>${t}</b><small>${d}</small></span></label>`).join('')}</div>
    <label class="f" style="margin-top:18px">고객이 고를 수 있는 '보지 않기'<select onchange="popupSet('hide',this.value)">${POP_HIDE.map(([k,t])=>`<option value="${k}" ${set.hide===k?'selected':''}>${t}</option>`).join('')}</select></label>
    <p class="hint">[닫기]를 누르면 다음에 사이트를 열 때 또 보이고, [${POP_HIDE.find(h=>h[0]===set.hide)[1]}]를 누르면 ${set.hide==='week'?'7일 동안':'그날 밤 12시까지'} 안 보여요.</p></div>
   <div><div class="pmv"><div><span class="small">PC에서 지금 보이는 모습</span>${popMock(popNow(false,l),false)}</div><div><span class="small">휴대폰</span>${popMock(popNow(true,l),true)}</div></div>
    ${l.length>1?`<h3 style="margin:22px 0 8px">팝업 순서 <span class="small muted">앞에서부터 ${POP_SHOW}개까지 보여요</span></h3><ol class="pul">${l.map((p,i)=>`<li><span>${esc(p.name)}</span><small class="muted">${{on:'',off:'숨김',wait:'시작 전',end:'기간 끝남',over:'차례 기다림'}[popState(p,l)]}</small><button class="sm" onclick="popupMove(${i},-1)" ${i?'':'disabled'} aria-label="${esc(p.name)} 앞으로">앞으로</button><button class="sm" onclick="popupMove(${i},1)" ${i<l.length-1?'':'disabled'} aria-label="${esc(p.name)} 뒤로">뒤로</button></li>`).join('')}</ol>`:''}</div></div>`;
}
function popupSet(k,v){DB.settings.shop.popup={...popSet(),[k]:v};save();renderNotice();toast('바꿨어요');if(k==='style')$(`[name=puStyle][value=${v}]`)?.focus()}
function popupMove(i,d){const l=popList().map(p=>p.id);if(!l[i+d])return;[l[i],l[i+d]]=[l[i+d],l[i]];DB.settings.shop.popup={...popSet(),order:l};save();renderNotice()}

/* ---------- 공지 작성 창의 팝업 꾸미기 ---------- */
const popSeg=(k,o)=>`<div class="seg" role="group">${o.map(([v,t])=>`<button type="button" class="${NT.popup[k]===v?'on':''}" aria-pressed="${NT.popup[k]===v}" onclick="popupPick('${k}','${v}',this)">${t}</button>`).join('')}</div>`;
/* 켜 둔 곳에 맞게 작성 창을 바꾼다: 공지와 팝업을 함께 쓰면 탭 둘, 하나만 쓰면 그것만 */
function popupPanes(tab){
  const list=NT.list!=='N',pop=NT.pop==='Y';if(tab)PU_TAB=tab;
  if(!pop)PU_TAB='write';else if(!list)PU_TAB='pop';
  $('#ntTabs').hidden=!(list&&pop);$('#ntWrite').hidden=PU_TAB!=='write';$('#ntPop').hidden=PU_TAB!=='pop';$('#ntCover').hidden=$('#ntTopBox').hidden=!list;
  document.querySelectorAll('#ntTabs button').forEach(b=>{const on=b.dataset.tab===PU_TAB;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  $('#puSelf')?.toggleAttribute('hidden',!list);
  if(pop&&PU_TAB==='pop')popupDraw();
}
function popupPlace(k,on){
  NT[k]=on?'Y':'N';
  if(k==='list'&&!on&&NT.popup.link==='self')NT.popup.link='';if(k==='list'&&on&&!NT.popup.link)NT.popup.link='self';
  if(k==='pop'&&on||k==='list')$('#ntPop').innerHTML=popupForm();
  popupVal();popupPanes(k==='pop'&&on?'pop':k==='list'&&on?'write':'');if(k==='pop'&&on||PU_TAB==='pop')popupDraw('');
}
function popupForm(){
  const p=NT.popup,k0=popLink(p.link)[0];
  return`<div class="pue"><div class="puv"><div class="row"><div class="seg" role="group" aria-label="미리 볼 화면"><button type="button" id="puPc" onclick="PU_MO=false;popupDraw()">PC 화면</button><button type="button" id="puMob" onclick="PU_MO=true;popupDraw()">휴대폰 화면</button></div>
     <label class="ntc small"><input type="checkbox" ${PU_ALL?'checked':''} onchange="PU_ALL=this.checked;popupDraw()"><span>다른 팝업도 함께 보기</span></label></div>
    <div id="puView"></div><div class="hint" id="puTell"></div></div>
   <div class="puf">
    <div class="f2"><span>모양</span>${popSeg('kind',[['img','이미지'],['text','글로 만들기']])}</div>
    <section id="puImg"><div class="pud"><div data-k="photo"></div><div data-k="photoM"></div></div><button type="button" class="sm" id="puCover" style="margin-top:8px" onclick="popupCover()">대표 이미지를 팝업에 쓰기</button><div class="hint" id="puNote" role="status"></div></section>
    <section id="puText"><label class="f">팝업에 넣을 글 (제목은 저절로 들어가요)<textarea rows="4" maxlength="120" oninput="NT.popup.text=this.value;popupDraw()" placeholder="예: 1월 1일부터 3일까지 쉬어요.">${esc(p.text)}</textarea></label><div class="f2" style="margin-top:10px"><span>바탕색</span>${popSeg('tone',POP_TONE)}</div></section>
    <div class="f2"><span>크기</span>${popSeg('size',[['s','작게'],['m','보통'],['l','크게']])}</div>
    <div class="f2"><span>기기</span>${popSeg('dev',[['all','모두'],['pc','PC만'],['mo','휴대폰만']])}</div>
    <section><label class="f">팝업을 누르면<select id="puKind" onchange="popupKind(this.value)">${POP_KINDS.filter(([k])=>k!=='self'||NT.list!=='N').map(([k,t])=>`<option value="${k}" ${k0===k?'selected':''}>${t}</option>`).join('')}</select></label><div id="puVal"></div></section>
   </div></div>`;
}
const popOpen=()=>!!NT&&!!$('#puView')&&!$('#ntPop').hidden&&$('#modalBg').classList.contains('on');
function popupPick(k,v,b){NT.popup[k]=v;b.parentNode.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});if(k==='dev'&&v!=='all')PU_MO=v==='mo';popupDraw()}
/* 시작하는 날부터 며칠, 그달 말, 또는 계속 */
function noticeTerm(v){
  const d=new Date((NT.from||todayStr())+'T00:00:00');
  if(v==='m')d.setMonth(d.getMonth()+1,0);else d.setDate(d.getDate()+ +v-1);
  NT.to=v===''?'':`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  $('#ntTo').value=NT.to;popupDraw();
}
function popupDraw(note){
  if(!popOpen())return;const PU=popOf({...NT,id:NT.id||'new',on:NT.on});
  $('#puPc').classList.toggle('on',!PU_MO);$('#puMob').classList.toggle('on',PU_MO);$('#puPc').setAttribute('aria-pressed',!PU_MO);$('#puMob').setAttribute('aria-pressed',PU_MO);
  const me=PU,l=popList();let show=[me];$('#puImg').hidden=me.kind==='text';$('#puText').hidden=me.kind!=='text';$('#puCover').hidden=!NT.photo||NT.list==='N'||NT.photo===me.photo;
  if(PU_ALL){const all=l.some(p=>p.id===me.id)?l.map(p=>p.id===me.id?me:p):[me,...l],now=popNow(PU_MO,all);show=now.includes(me)||noticeState(me)!=='on'?now:[me]}
  const skip=PU.dev===(PU_MO?'pc':'mo'),s=noticeState(me);if(!skip&&!show.includes(me))show=[me];if(skip)show=show.filter(p=>p!==me);
  $('#puView').innerHTML=popMock(show,PU_MO,me.id);
  $('#puTell').textContent=skip?`이 팝업은 ${PU.dev==='pc'?'PC':'휴대폰'}에서만 보여요.`:s==='wait'?`${krDate(PU.from)}부터 보여요.`:s==='end'?'마지막 날이 지나서 고객에게 보이지 않아요.':s==='off'?'지금은 숨김 상태예요. 목록에서 [보이기]를 눌러야 고객에게 보여요.':PU_ALL&&show.length===1&&popNow(PU_MO,l).filter(p=>p.id!==PU.id).length>=POP_SHOW?`이미 ${POP_SHOW}개가 보이고 있어서, 그중 하나가 끝나야 보여요. 목록에서 순서를 앞으로 옮길 수도 있어요.`:'';
  document.querySelectorAll('.pud [data-k]').forEach(el=>{const k=el.dataset.k,m=k==='photoM',p=PU[k];
    el.innerHTML=`<label class="pub ${p?'has':''}">${p?`<img src="${esc(photoUrl(p))}" alt="">`:`<span><b>${m?'휴대폰용 (선택)':'이미지 고르기'}</b>${m?'비워 두면 같은 이미지를 써요':'끌어다 놓거나 Ctrl+V로 붙여넣어도 돼요'}</span>`}<input type="file" accept="image/*" aria-label="${m?'휴대폰용 이미지 고르기':'이미지 고르기'}" onchange="popupPhoto('${k}',this.files[0]);this.value=''"></label>${p?`<div class="row"><span class="small muted">${m?'휴대폰용':'이미지'} · 누르면 바꿔요</span>${m?`<button type="button" class="sm" onclick="NT.popup.photoM='';popupDraw('')">빼기</button>`:''}</div>`:''}`});
  if(note!=null||!$('#puNote').textContent)$('#puNote').textContent=note||`가로 ${POP_BEST[0]} × 세로 ${POP_BEST[1]} 픽셀이 알맞아요. 다른 비율도 잘리지 않고 다 보여요.`;
}
/* '누르면'에서 고른 것에 따라 둘째 칸을 바꾼다 */
function popupKind(k){NT.popup.link=k&&['item','brand','cat','url'].includes(k)?k+':':k;PU_FIND='';popupVal();popupDraw()}
function popupVal(){
  const[k,v]=popLink(NT.popup.link),el=$('#puVal');if(!el)return;
  const sel=(o,label)=>{if(v&&!o.some(x=>x[0]===v))o=[...o,[v,v+' (목록에 없음)']];return`<label class="f">${label}<select onchange="NT.popup.link='${k}:'+this.value;popupDraw()">${o.map(([a,t])=>`<option value="${esc(a)}" ${a===v?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`};
  el.innerHTML=(k==='brand'?sel([['','고르세요'],...codeList('brand').filter(b=>b.use!==false).map(b=>[b.name,b.name])],'어떤 브랜드'):k==='cat'?sel([['','고르세요'],...codeNames('category').map(c=>[c,c])],'어떤 분류')
    :k==='notice'?`<label class="f">어떤 공지<select onchange="NT.popup.link=this.value?'notice:'+this.value:'notice'">${[['','공지사항 목록'],...noticeList().filter(n=>n.id!==NT.id&&n.list!=='N').map(n=>[n.id,n.title+(noticeState(n)==='on'?'':' (지금 안 보이는 공지)')])].map(([a,t])=>`<option value="${esc(a)}" ${a===v?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`
    :k==='url'?`<label class="f">웹 주소 (새 창으로 열려요)<input id="puUrl" inputmode="url" maxlength="500" value="${esc(v)}" placeholder="https://" oninput="NT.popup.link='url:'+this.value.trim()"></label>`
    :k==='item'?`<label class="f">상품 찾기 (고객에게 공개한 상품만 나와요)<input id="puFind" type="search" autocomplete="off" value="${esc(PU_FIND)}" placeholder="브랜드나 상품 이름" oninput="PU_FIND=this.value;popupFind()"></label><div id="puHits"></div>`
    :k==='ask'?'<p class="hint">상품 문의와 똑같이, 제목이 들어간 문의 글을 복사해 주고 카카오톡 채팅방을 열어요.</p>':'')
   +(k?`<label class="f">아래쪽 버튼 글 (선택)<input maxlength="16" value="${esc(NT.popup.btn)}" oninput="NT.popup.btn=this.value;popupDraw()" placeholder="예: 이벤트 보러 가기"></label>`:'');
  if(k==='item')popupFind();
}
function popupFind(){
  const id=popLink(NT.popup.link)[1],w=PU_FIND.toLowerCase().split(/\s+/).filter(Boolean),index=brandIndex(codeList('brand')),got=DB.items.find(i=>i.id===id);
  const l=w.length?DB.items.filter(i=>i.pub==='Y'&&w.every(x=>`${brandText(i.brand,index)} ${i.name}`.toLowerCase().includes(x))).slice(0,6):got?[got]:[];
  $('#puHits').innerHTML=l.map(i=>`<button type="button" class="puh ${i.id===id?'on':''}" aria-pressed="${i.id===id}" onclick="NT.popup.link='item:${esc(i.id)}';popupFind()">${i.photos?.[0]?`<img src="${esc(thumbUrl(i.photos[0]))}" alt="">`:'<i></i>'}<span><small>${esc(i.brand)}</small>${esc(cutTail(i.name))}</span>${i.id===id?'<em>고름</em>':''}</button>`).join('')||(w.length?'<p class="hint">찾는 상품이 없어요. 고객에게 공개한 상품인지 확인해 주세요.</p>':'');
}
async function popupPhoto(k,f){
  const me=NT;if(!f||PU_BUSY)return;
  PU_BUSY=true;popupDraw('이미지를 올리는 중이에요...');
  const r=await putNotice(f);
  if(NT!==me)return; // 올리는 사이 다른 창을 열었으면 버린다
  PU_BUSY=false;
  if(r.path){me.popup[k]=r.path;me.popup[k==='photo'?'r':'rM']=Math.round(r.w/r.h*1000)/1000}
  const q=r.w/r.h;
  popupDraw(r.bad?'열 수 없는 이미지예요. JPG나 PNG로 올려주세요.':r.error?'이미지를 올리지 못했어요: '+r.error:q<.45?'세로로 아주 긴 이미지라 작게 보여요. 가로 4 : 세로 5 정도가 읽기 좋아요.':q>2.2?'가로로 아주 긴 이미지라 휴대폰에서 글이 작게 보여요. 휴대폰용을 따로 넣으면 좋아요.':Math.max(r.w,r.h)<700?'이미지가 작아서 흐려 보일 수 있어요. 가로 1000픽셀 정도가 좋아요.':'');
}
/* 대표 이미지를 그대로 쓴다. 가로세로 비율은 이미지를 열어 봐야 안다 */
function popupCover(){
  const me=NT,p=NT.photo,im=new Image();
  im.onload=()=>{if(NT!==me)return;Object.assign(me.popup,{photo:p,r:Math.round(im.naturalWidth/im.naturalHeight*1000)/1000});popupDraw('')};
  im.onerror=()=>{if(NT===me)popupDraw('대표 이미지를 열지 못했어요. 잠시 후 다시 눌러 주세요.')};im.src=photoUrl(p);
}
/* 끌어다 놓기와 붙여넣기. 칸 밖에 놓아도 브라우저가 그 파일을 열어 버리지 않게 막는다 */
document.addEventListener('paste',e=>{if(!popOpen())return;const f=[...e.clipboardData.files].find(x=>/^image\//.test(x.type));if(f){e.preventDefault();popupPhoto('photo',f)}});
document.addEventListener('dragover',e=>{if(!popOpen()||!e.dataTransfer.types.includes('Files'))return;e.preventDefault();document.querySelectorAll('.pub').forEach(x=>x.classList.toggle('over',x===e.target.closest?.('.pub')))});
document.addEventListener('drop',e=>{if(!popOpen()||!e.dataTransfer.types.includes('Files'))return;e.preventDefault();const k=e.target.closest?.('.pud [data-k]')?.dataset.k||'photo';document.querySelectorAll('.pub.over').forEach(x=>x.classList.remove('over'));popupPhoto(k,e.dataTransfer.files[0])});
/* 저장하기 전에 팝업에서 빠진 것을 확인한다. 문제가 있으면 그 말을, 없으면 ''를 돌려준다 */
function popupCheck(p){
  let[k,v]=popLink(p.link);
  if(p.kind!=='text'&&!p.photo)return'팝업에 쓸 이미지를 골라주세요. 이미지가 없으면 "글로 만들기"를 골라도 돼요';
  if(['item','brand','cat'].includes(k)&&!v)return{item:'팝업을 누르면 열 상품을 골라주세요',brand:'팝업을 누르면 보일 브랜드를 골라주세요',cat:'팝업을 누르면 보일 분류를 골라주세요'}[k];
  if(k==='url'){if(v&&!/^[a-z][a-z\d+.-]*:/i.test(v))v='https://'+v;if(!/^https:\/\/[^\s"'<>\\]+\.[^\s"'<>\\]+$/i.test(v))return'웹 주소를 https://로 시작하게 적어주세요';p.link='url:'+v}
  p.text=p.text.trim();p.btn=p.link?p.btn.trim():'';return'';
}
