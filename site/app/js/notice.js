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
  const l=noticeList(),strip=l.find(n=>n.top==='Y'&&noticeState(n)==='on'),pops=popList();
  $('#main').innerHTML=`<h2>고객 사이트 공지·팝업</h2>
  <div class="card"><div class="row"><p class="small muted" style="margin:0;flex:1 1 320px">휴무 안내나 이벤트를 고객용 사이트에 올려요. 공지사항, 사이트 맨 위 한 줄, 처음 들어올 때 뜨는 팝업 중에서 보일 곳을 골라요. 바꾸면 고객이 사이트를 새로 열 때부터 보여요.</p>
   <button class="primary" onclick="noticeModal()">+ 공지·팝업 추가</button></div></div>
  ${popupCard()}
  ${l.length?'':'<div class="card"><p style="margin:0">아직 올린 공지가 없어요. 고객용 사이트의 공지사항 메뉴에는 "지금은 올라온 공지가 없어요"라고 보여요.</p></div>'}
  ${l.map(n=>{const s=noticeState(n),[c,t]=NOTICE_BADGE[s],p=n.photo||richFirst(n.body)||n.popup?.photo,at=pops.find(x=>x.id===n.id);return`<div class="card ntr ${s==='on'?'':'off'}"><div class="ntp">${p?`<img src="${esc(photoUrl(p))}" alt="">`:'<span class="small muted">이미지 없음</span>'}</div><div>
    <div class="row"><b class="ntt">${esc(n.title)}</b><span class="badge ${c}">${t}</span>${n.top==='Y'&&s!=='end'&&s!=='off'?`<span class="small muted">${n===strip?'지금 맨 위 한 줄에 보여요':s==='wait'?'시작하면 맨 위 한 줄에 보여요':'더 최근 공지가 맨 위 한 줄에 있어요'}</span>`:''}${at&&popState(at,pops)==='over'?`<span class="small muted">앞의 팝업 ${POP_SHOW}개가 끝나면 팝업이 떠요</span>`:''}</div>
    <p class="ntw2">${[n.list!=='N'&&'공지사항',n.top==='Y'&&'맨 위 한 줄',at&&'팝업'].filter(Boolean).map(x=>`<span>${x}</span>`).join('')}</p>
    <p class="small muted">${fmtDate(n.from)}부터 ${n.to?fmtDate(n.to)+'까지':'계속'}</p>${n.body?`<p class="ntb">${esc(richText(n.body))}</p>`:''}
    <div class="row"><button class="sm" onclick="noticeModal('${n.id}')">수정</button><button class="sm" onclick="noticeToggle('${n.id}')">${n.on==='Y'?'숨기기':'보이기'}</button><button class="sm danger" onclick="noticeDel('${n.id}')">삭제</button></div></div></div>`}).join('')}`;
}
function noticeToggle(id){
  const n=DB.settings.shop.notices.find(x=>x.id===id);if(!n)return;n.on=n.on==='Y'?'N':'Y';save();
  toast({on:'고객용 사이트에 보여요',off:'고객용 사이트에서 숨겼어요',wait:'시작하는 날부터 보여요',end:'기간이 끝나 보이지 않아요. 수정에서 날짜를 바꿔주세요'}[noticeState(n)]);renderNotice();
}
function noticeDel(id){if(!confirm('이 공지를 삭제할까요? 되돌릴 수 없어요.\n잠시 안 보이게만 하려면 "숨기기"를 눌러주세요.'))return;DB.settings.shop.notices=DB.settings.shop.notices.filter(n=>n.id!==id);save();toast('공지를 삭제했어요');renderNotice()}
/* ---------- 작성 창 ----------
   본문은 화면에서 바로 꾸미는 편집기다. 저장할 때 rich.js의 cleanRich로 정한 모양만 남긴다.
   본문 이미지는 넣는 즉시 보관함에 올리고, 올리는 동안에는 흐린 그림(data-u 번호)을 보인다. NT_UP: 번호 → 올린 경로 또는 '' */
const NOTICE_MAX=30000;
let NT_UP={},NT_N=0,NT_WAIT=0,NT_IMG=null,NT_RANGE=null,NT_WAS='',NT_STATE=null,NT_PX=17,NT_COPY='';
const ntEd=()=>$('#ntEd');
const NT_TOOLS=[
  [['h3','제목','제목'],['h4','소제목','소제목'],['p','본문','본문']],
  [['bold','<b>가</b>','굵게 (Ctrl+B)'],['italic','<i>가</i>','기울임 (Ctrl+I)'],['underline','<u>가</u>','밑줄 (Ctrl+U)'],['strikeThrough','<s>가</s>','취소선']],
  [['justifyLeft','왼쪽','왼쪽 정렬'],['justifyCenter','가운데','가운데 정렬']],
  [['insertUnorderedList','• 목록','점 목록'],['insertOrderedList','1. 목록','번호 목록'],['insertHorizontalRule','구분선','구분선 넣기'],['link','링크','링크 넣기']],
  [['undo','되돌리기','되돌리기 (Ctrl+Z)'],['redo','다시','다시 하기 (Ctrl+Y)']]
];
const plainToRich=t=>String(t||'').split(/\r?\n/).map(l=>`<p>${l?esc(l):'<br>'}</p>`).join('');
function noticeModal(id){
  const n=DB.settings.shop.notices.find(x=>x.id===id);NT_BUSY=false;NT_UP={};NT_WAIT=0;NT_IMG=NT_RANGE=null;
  NT=n?{...n,list:n.list||'Y',pop:n.pop||'N',popup:{...popBlank(),...n.popup}}:{id:'',title:'',body:'',photo:'',from:todayStr(),to:'',list:'Y',top:'N',pop:'N',popup:popBlank(),on:'Y'};
  PU_BUSY=PU_MO=false;PU_ALL=true;PU_FIND='';PU_TAB='write';
  const body=isRich(NT.body)?cleanRich(NT.body,photoUrl):plainToRich(NT.body);
  openModal(`<h2>${n?'공지·팝업 수정':'공지·팝업 추가'} <button onclick="closeModal()">닫기</button></h2>
  <div class="nte"><div class="ntw">
    <input id="ntTitle" class="ntti" maxlength="60" value="${esc(NT.title)}" oninput="NT.title=this.value;popupDraw()" placeholder="제목" aria-label="제목">
    <div class="seg nttabs" id="ntTabs" role="group" aria-label="꾸밀 것"><button type="button" data-tab="write" onclick="popupPanes('write')">공지 글</button><button type="button" data-tab="pop" onclick="popupPanes('pop')">팝업</button></div>
    <div id="ntWrite"><div class="ntb2"><div class="ntt2" role="toolbar" aria-label="글 꾸미기"><span><span class="ntz"><button type="button" data-z="-1" aria-label="글자 작게" title="글자 작게">−</button><input id="ntSize" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="글자 크기" title="글자 크기: 숫자를 고르거나 직접 써넣고 Enter"><button type="button" data-z="1" aria-label="글자 크게" title="글자 크게">+</button>
      <span id="ntSizes" role="group" aria-label="글자 크기 고르기" hidden>${[12,14,15,16,17,18,20,22,24,28,32,36,40,48,60].map(n=>`<button type="button" data-px="${n}">${n}</button>`).join('')}</span></span>
      <button type="button" id="ntCol" aria-expanded="false" aria-controls="ntPal">글자색<i></i></button><div id="ntPal" role="group" aria-label="글자색" hidden>${Object.entries(RICH_COLORS).map(([c,n])=>`<button type="button" data-c="c:${c}" title="${n}" aria-label="글자색 ${n}"><span class="dot" style="background:${c}"></span></button>`).join('')}<label>다른 색 직접 고르기<input type="color" id="ntAny" value="#7d6238"></label></div></span>${NT_TOOLS.map(g=>`<span>${g.map(([c,t,l])=>`<button type="button" data-c="${c}" title="${l}" aria-label="${l}">${t}</button>`).join('')}</span>`).join('')}<span><label class="btn">이미지<input type="file" id="ntPics" accept="image/*" multiple style="display:none"></label></span></div>
     <div class="ntt2 im" id="ntIm" role="toolbar" aria-label="고른 이미지" hidden><b>고른 이미지</b><span><button type="button" data-w="40">작게</button><button type="button" data-w="70">중간</button><button type="button" data-w="">크게</button></span><button type="button" data-w="x" class="danger">빼기</button></div></div>
    <div id="ntEd" class="rt" contenteditable="true" role="textbox" aria-multiline="true" aria-label="내용" data-ph="내용을 쓰세요. 이미지는 복사해서 Ctrl+V로 붙여넣거나 끌어다 놓으면 돼요.">${body||'<p><br></p>'}</div>
    <div class="hint" id="ntMsg" role="status"></div></div>
    <div id="ntPop">${popupForm()}</div></div>
   <div class="nts2"><fieldset class="ntat"><legend>보일 곳</legend>
     <label class="ntc"><input type="checkbox" ${NT.list!=='N'?'checked':''} onchange="popupPlace('list',this.checked)"><span>공지사항<small class="muted">공지사항 메뉴의 목록에 올라가요.</small></span></label>
     <label class="ntc" id="ntTopBox"><input type="checkbox" ${NT.top==='Y'?'checked':''} onchange="NT.top=this.checked?'Y':'N'"><span>맨 위 한 줄<small class="muted">모든 화면 맨 위에 제목이 보여요.</small></span></label>
     <label class="ntc"><input type="checkbox" ${NT.pop==='Y'?'checked':''} onchange="popupPlace('pop',this.checked)"><span>팝업<small class="muted">사이트에 처음 들어올 때 창으로 떠요.</small></span></label></fieldset>
    <div id="ntCover"><b class="small">대표 이미지 (선택)</b><div class="ntp" id="ntView"></div>
     <div class="row" style="margin-top:10px"><label class="btn sm">고르기<input type="file" id="ntFile" accept="image/*" style="display:none" onchange="noticePhoto(this)"></label><button class="sm" id="ntX" onclick="NT.photo='';noticeDraw('')">빼기</button></div>
     <div class="hint" id="ntNote" role="status"></div><div class="hint">목록과 공지 맨 위에 보여요. 비워 두면 목록에는 본문의 첫 이미지가 보여요.</div></div>
    <label class="f">보이기 시작하는 날<input type="date" value="${esc(NT.from)}" onchange="NT.from=this.value;popupDraw()"></label>
    <div><label class="f">마지막 날 (비우면 계속 보여요)<input type="date" id="ntTo" value="${esc(NT.to)}" onchange="NT.to=this.value;popupDraw()"></label>
     <div class="row" style="margin-top:8px;gap:4px">${[[3,'3일'],[7,'일주일'],['m','그달 말'],['','계속']].map(([v,t])=>`<button type="button" class="sm" onclick="noticeTerm('${v}')">${t}</button>`).join('')}</div></div>
   </div></div>
  <div class="foot"><button onclick="closeModal()">취소</button><button class="primary" onclick="noticeSave()">저장</button></div>`);
  $('#modal').classList.add('full');popupVal();popupPanes(NT.pop==='Y'&&NT.list==='N'?'pop':'write');popupDraw('');noticeDraw();noticeEditor();NT_WAS=noticeSnap();
  if(!n)$('#ntTitle').focus();
}
const noticeSnap=()=>JSON.stringify([NT,ntEd()?cleanRich(ntEd().innerHTML):'',ntEd()?.querySelectorAll('[data-u]').length]);
/* 쓰던 글이 있으면 닫기 전에 묻는다(closeModal이 부른다) */
function noticeLeave(){
  if(!NT)return true;
  if(ntEd()&&noticeSnap()!==NT_WAS&&!confirm('쓰던 공지를 저장하지 않고 닫을까요?'))return false;
  NT=NT_IMG=NT_RANGE=null;return true;
}
window.addEventListener('beforeunload',e=>{if(NT&&ntEd()&&noticeSnap()!==NT_WAS){e.preventDefault();e.returnValue=''}});
document.addEventListener('selectionchange',()=>{const s=getSelection();if(NT&&ntEd()&&s.rangeCount&&ntEd().contains(s.anchorNode))NT_STATE?.()});
function noticeEditor(){
  const ed=ntEd(),msg=t=>$('#ntMsg').textContent=t;
  document.execCommand('defaultParagraphSeparator',false,'p');
  const at0=()=>{const n=getSelection().anchorNode;return n&&ed.contains(n)?n.nodeType===1?n:n.parentElement:null};
  const palette=v=>{$('#ntPal').hidden=!v;$('#ntCol').setAttribute('aria-expanded',!!v)};
  const color=c=>{noticeFocus();document.execCommand('styleWithCSS',false,true);document.execCommand('foreColor',false,c);document.execCommand('styleWithCSS',false,false);palette(false);$('#ntCol i').style.background=c};
  const now=()=>Math.round(parseFloat(getComputedStyle(at0()||(NT_RANGE&&ed.contains(NT_RANGE.startContainer)?NT_RANGE.startContainer.parentElement:ed)).fontSize));
  const sizes=v=>$('#ntSizes').hidden=!v;
  /* 브라우저의 글자 크기 명령은 1~7단계뿐이라, 7로 바꾼 자리를 바로 원하는 숫자로 고친다 */
  const fixSize=()=>ed.querySelectorAll('font[size="7"]').forEach(f=>{f.removeAttribute('size');f.querySelectorAll('[style]').forEach(x=>x.style.fontSize='');f.style.fontSize=NT_PX+'px'});
  const size=v=>{
    const n=Math.min(RICH_SIZE[1],Math.max(RICH_SIZE[0],Math.round(+v)||now()));
    msg(+v&&n!==+v?`글자 크기는 ${RICH_SIZE[0]}에서 ${RICH_SIZE[1]}까지 쓸 수 있어요.`:'');sizes(false);noticeFocus();
    document.execCommand('styleWithCSS',false,false);
    if([...ed.querySelectorAll('[style]')].some(x=>x.style.fontSize==='48px'))document.execCommand('fontSize',false,1); // 7단계가 48이라 이미 48인 글은 바뀐 것이 없다고 보고 건너뛴다
    NT_PX=n;document.execCommand('fontSize',false,7);fixSize();$('#ntSize').value=n;
  };
  const state=()=>{
    const s=getSelection();if(s.rangeCount&&ed.contains(s.anchorNode))NT_RANGE=s.getRangeAt(0).cloneRange();
    if(at0()&&document.activeElement!==$('#ntSize'))$('#ntSize').value=now();
    if(at0())$('#ntCol i').style.background=richColor(getComputedStyle(at0()).color)||RICH_INK;
    ed.classList.toggle('empty',!ed.textContent.trim()&&!ed.querySelector('img,hr,li,h3,h4')&&ed.children.length<2);
    const at=s.anchorNode&&ed.contains(s.anchorNode)?(s.anchorNode.nodeType===1?s.anchorNode:s.anchorNode.parentElement):null,block=at?.closest('h3,h4')?.tagName.toLowerCase()||'p';
    document.querySelectorAll('.ntt2 [data-c]').forEach(b=>{const c=b.dataset.c;if(/^(undo|redo|link|insertHorizontalRule|c:.*)$/.test(c))return;b.setAttribute('aria-pressed',!!at&&(/^(h3|h4|p)$/.test(c)?block===c:document.queryCommandState(c)))});
  };
  const pick=i=>{NT_IMG?.classList.remove('pick');NT_IMG=i;i?.classList.add('pick');$('#ntIm').hidden=!i;if(i)$('#ntIm').querySelectorAll('[data-w]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.w===(i.dataset.w||'')))};
  NT_STATE=state;
  ed.oninput=e=>{fixSize();if(!e.isComposing&&!ed.firstChild)ed.innerHTML='<p><br></p>';if(NT_IMG&&!ed.contains(NT_IMG))pick(null);state()};
  ed.onclick=e=>{pick(e.target.tagName==='IMG'?e.target:null);if(e.target.closest('a'))e.preventDefault()};
  ed.onkeydown=e=>{if(NT_IMG&&/^(Delete|Backspace)$/.test(e.key)){e.preventDefault();NT_IMG.remove();pick(null);ed.oninput(e)}else if(NT_IMG)pick(null)};
  $('#ntIm').onclick=e=>{const w=e.target.dataset?.w;if(w==null||!NT_IMG)return;if(w==='x'){NT_IMG.remove();pick(null);return state()}if(w)NT_IMG.dataset.w=w;else delete NT_IMG.dataset.w;pick(NT_IMG)};
  const bar=ed.parentElement.querySelector('.ntb2');
  bar.onmousedown=e=>{if(e.target.closest('button'))e.preventDefault()}; // 단추를 눌러도 골라 둔 글이 풀리지 않게
  bar.onclick=e=>{if(e.target.closest('#ntCol')){sizes(false);return palette($('#ntPal').hidden)}
    const z=e.target.closest('[data-z],[data-px]')?.dataset;if(z)return size(z.px||(+$('#ntSize').value||now())+ +z.z);
    const c=e.target.closest('[data-c]')?.dataset.c;if(!c)return;
    noticeFocus();
    if(/^(h3|h4|p)$/.test(c))document.execCommand('formatBlock',false,c);
    else if(c.startsWith('c:'))return color(c.slice(2));
    else if(c==='link'){
      const text=getSelection().toString();let u=(prompt('연결할 주소를 넣어주세요','https://')||'').trim();if(!u||u==='https://')return;
      if(!/^[a-z]+:/i.test(u))u='https://'+u;if(!richLink(u))return alert('열 수 없는 주소예요. https://로 시작하는 주소를 넣어주세요');
      noticeFocus();if(text)document.execCommand('createLink',false,u);else document.execCommand('insertHTML',false,`<a href="${esc(u)}">${esc(u)}</a>&nbsp;`);
    }else document.execCommand(c);
    state()};
  $('#ntAny').onchange=e=>color(e.target.value);
  $('#modal').onmousedown=e=>{ // 판 밖을 누르면 닫는다. 크기를 써넣고 다른 곳을 누르면 써넣은 크기로 바꾼다
    if(!ntEd())return;if(!e.target.closest('#ntPal,#ntCol'))palette(false);
    if(!e.target.closest('.ntz')&&!$('#ntSizes').hidden){if(+zi.value&&+zi.value!==now())size(zi.value);else sizes(false)}
  };
  // 고른 글이 있으면 그 글의 크기를, 없으면 이제부터 쓰는 글의 크기를 바꾼다
  const zi=$('#ntSize');
  zi.onfocus=()=>{palette(false);$('#ntSizes').hidden=false;zi.select()};
  zi.oninput=()=>{zi.value=zi.value.replace(/\D/g,'')};
  zi.onkeydown=e=>{if(/^(Enter|Tab)$/.test(e.key)){e.preventDefault();size(zi.value)}else if(e.key==='Escape'){e.stopPropagation();sizes(false);zi.value=now();noticeFocus()}else if(/^Arrow(Up|Down)$/.test(e.key)){e.preventDefault();zi.value=(+zi.value||now())+(e.key==='ArrowUp'?1:-1)}};
  $('#ntPics').onchange=e=>{const f=[...e.target.files];e.target.value='';noticeFocus();noticePics(f)};
  ed.oncopy=ed.oncut=()=>{NT_COPY=getSelection().toString().trim()};
  ed.onpaste=e=>{
    e.preventDefault();const d=e.clipboardData,html=d.getData('text/html'),pics=[...d.files].filter(f=>/^image\//.test(f.type));
    const doc=html?richDoc(html):null;
    if(pics.length&&(!doc||!doc.body.textContent.trim()))return noticePics(pics); // 그림만 복사한 것
    if(doc){
      const own=new Set([...ed.querySelectorAll('img[data-p]')].map(i=>i.dataset.p));let lost=0;
      doc.querySelectorAll('img').forEach(i=>{const p=i.getAttribute('data-p');if(!(p&&(own.has(p)||RICH_IMG.test(p)))){lost++;i.remove()}});
      // 다른 곳에서 딸려 온 색과 크기는 뺀다. 편집기 안에서 복사한 글은 그대로 둔다
      if(!NT_COPY||d.getData('text/plain').trim()!==NT_COPY)doc.querySelectorAll('[style],font[color]').forEach(x=>{x.style.color=x.style.fontSize='';x.removeAttribute('color')});
      const v=cleanRich(doc.body.innerHTML,photoUrl);
      if(v){const one=/^<p>(?:(?!<p>|<h|<ul|<ol|<img).)*<\/p>$/.test(v);document.execCommand('insertHTML',false,one?v.slice(3,-4):v)}
      msg(lost?'글과 함께 복사한 이미지는 가져올 수 없어요. 이미지만 따로 복사해서 붙여넣어 주세요.':'');
    }else{const t=d.getData('text/plain');if(t)/\n/.test(t)?document.execCommand('insertHTML',false,plainToRich(t)):document.execCommand('insertText',false,t)}
    state();
  };
  ed.ondragover=e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault()};
  ed.ondrop=e=>{
    if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();
    const r=document.caretRangeFromPoint?.(e.clientX,e.clientY);if(r&&ed.contains(r.startContainer)){NT_RANGE=r}
    noticeFocus();noticePics([...e.dataTransfer.files]);
  };
  state();
}
/* 편집기에서 마지막에 있던 자리로 돌아간다. 자리가 없으면 맨 끝 */
function noticeFocus(){
  const ed=ntEd(),s=getSelection();if(s.rangeCount&&ed.contains(s.anchorNode)&&document.activeElement===ed)return;
  let r=NT_RANGE;if(!r||!ed.contains(r.startContainer)){r=document.createRange();r.selectNodeContents(ed.lastElementChild||ed);r.collapse(false)}
  ed.focus();s.removeAllRanges();s.addRange(r);
}
/* 본문에 이미지를 넣는다. 여러 장이면 고른 순서대로 한 장씩 */
async function noticePics(files){
  const me=NT,ed=ntEd(),l=files.filter(f=>/^image\//.test(f.type)),msg=t=>{if(NT===me)$('#ntMsg').textContent=t};
  if(!l.length)return msg('이미지 파일만 넣을 수 있어요.');
  const bad=[];NT_WAIT+=l.length;msg('이미지를 올리는 중이에요...');
  const jobs=[];
  for(const f of l){
    let small;try{small=(await shrinkPhoto(f,500)).toDataURL('image/jpeg',.6)}catch(e){bad.push('열 수 없는 이미지예요. JPG나 PNG로 넣어주세요.');if(NT===me)NT_WAIT--;continue}
    if(NT!==me)return;
    const u=String(++NT_N);NT_UP[u]=null;noticeFocus();
    document.execCommand('insertHTML',false,`<p><img src="${small}" data-u="${u}" alt=""></p><p><br></p>`);
    jobs.push(putNotice(f).then(r=>{
      if(NT!==me)return;NT_WAIT--;NT_UP[u]=r.path||'';const i=ed.querySelector(`img[data-u="${u}"]`);
      if(r.path){if(i){i.dataset.p=r.path;i.src=photoUrl(r.path);i.removeAttribute('data-u')}}
      else{i?.remove();bad.push('이미지를 올리지 못했어요: '+(r.error||'다시 넣어주세요'))}
    }));
  }
  await Promise.all(jobs);if(NT!==me)return;
  ed.dispatchEvent(new Event('input'));msg(NT_WAIT?'이미지를 올리는 중이에요...':bad[0]||'');
}
function noticeDraw(note){
  $('#ntView').innerHTML=NT.photo?`<img src="${esc(photoUrl(NT.photo))}" alt="대표 이미지">`:'<span class="small muted">이미지 없음</span>';
  $('#ntX').hidden=!NT.photo;popupDraw();if(note!=null)$('#ntNote').textContent=note;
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
  const size={w:c.width,h:c.height};
  if(PREVIEW)return{path:c.toDataURL('image/jpeg',.86),...size};
  const path=`notice/${uid()}.jpg`;
  try{const{error}=await SB.storage.from('item-photos').upload(path,await photoBlob(c,.86),{contentType:'image/jpeg',cacheControl:'31536000'});return error?{error:error.message}:{path,...size}}
  catch(e){return{error:'인터넷 연결을 확인해 주세요'}}
}
function noticeSave(){
  if(NT_BUSY||NT_WAIT||PU_BUSY){alert('이미지를 올리는 중이에요. 잠시 후 저장해 주세요.');return}
  const ed=ntEd();ed.querySelectorAll('img[data-u]').forEach(i=>{const p=NT_UP[i.dataset.u];if(p){i.dataset.p=p;i.removeAttribute('data-u')}}); // 되돌리기로 다시 나타난 이미지
  const html=cleanRich(ed.innerHTML),v={...NT,title:NT.title.trim(),body:html?RICH_MARK+html:''};
  if(!v.title){alert('제목을 입력해주세요');$('#ntTitle').focus();return}
  if(v.list==='N'){v.top='N';if(v.pop!=='Y'){alert('보일 곳을 하나 이상 골라주세요');return}}
  else if(!v.body&&!v.photo){popupPanes('write');alert('내용을 쓰거나 대표 이미지를 넣어주세요');return}
  if(v.pop==='Y'){v.popup={...v.popup};const bad=popupCheck(v.popup);if(bad){popupPanes('pop');alert(bad);return}}
  if(!PREVIEW&&v.body.length>NOTICE_MAX){alert('내용이 너무 길어요. 두 개로 나눠서 올려주세요');return}
  if(!v.from){alert('보이기 시작하는 날을 골라주세요');return}
  if(v.to&&v.to<v.from){alert('마지막 날이 시작하는 날보다 빨라요');return}
  const l=DB.settings.shop.notices,i=l.findIndex(n=>n.id===v.id);
  if(i>=0)l[i]=v;else l.push({...v,id:uid()});
  NT=null;save();closeModal();toast('공지를 저장했어요');renderNotice();
}
