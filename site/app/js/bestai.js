/* ================= AI 베스트 추천 =================
   브랜드를 고르면 그 브랜드 품목 중에서 베스트 후보를 뽑아 이유와 함께 보여준다. 체크한 것만 [베스트로 지정]을 눌러야 바뀐다.
   - 사이트 반응: 최근 30일의 수주, 문의, 하트를 세어 점수를 낸다. AI를 부르지 않고 직접 센다.
   - 요즘 유행: 서버 기능(rapid-task, kind:'trend')이 Gemini로 웹을 검색해 인기 모델을 찾고, 보낸 품목명 중에서 맞는 것을 고른다.
     브랜드 이름, 품목명, 분류만 보낸다. 고객 정보와 금액, 판매 숫자는 보내지 않는다.
   - 이름이 같아 묶인 옵션은 한 상품으로 보고, 베스트는 그중 하나(공개된 것, 반응이 많은 것)에만 지정한다. */
const BA_DAYS=30,BA_SEND=1500,BA_W={order:5,ask:3,like:1,site:.6,trend:.4}; // BA_SEND: 유행을 볼 때 보내는 품목 이름 수
const BA_MODES=[['both','함께 보기'],['site','사이트 반응'],['trend','요즘 유행']];
const BA={brand:'',mode:'both',n:10,run:0,busy:false,site:null,trend:null,err:'',on:new Set(),drop:false,cache:{}};
const baN=x=>x.toLocaleString('ko-KR');
function baBrandOf(){const bi=brandIndex(codeList('brand')),memo=new Map();
  return i=>{const b=i.brand||'';if(!memo.has(b))memo.set(b,b&&(brandFind(b,bi)?.name||b));return memo.get(b)}}
/* 브랜드마다 상품 묶음들 */
function baGroups(){const of=baBrandOf(),m=new Map(),seen=new Set();
  DB.items.forEach(i=>{const b=of(i),g=groupOf(i.id);if(!b||seen.has(g))return;seen.add(g);m.has(b)?m.get(b).push(g):m.set(b,[g])});return m}
function baModal(){
  const all=baGroups();if(!all.size){toast('브랜드가 적힌 품목이 아직 없어요');return}
  const bi=brandIndex(codeList('brand')),want=SI.brand&&(brandFind(SI.brand,bi)?.name||SI.brand);
  const b=all.has(want)?want:all.has(BA.brand)?BA.brand:[...all].sort((a,b)=>b[1].length-a[1].length)[0][0];
  baClear();BA.brand=b;baDraw();
}
function baClear(){BA.run++;Object.assign(BA,{busy:false,site:null,trend:null,err:'',on:new Set(),drop:false})}
function baSet(k,v){
  if(k==='brand'){baClear();BA.brand=v}
  else{BA[k]=k==='n'?+v:v;
    if(k==='mode'&&BA.busy)baClear();
    else if(BA.site){if(k==='mode'&&v!=='site'&&!BA.trend)return baRun();baPick()}}
  baDraw();
}

/* ---------- 사이트 반응 ---------- */
async function baSite(brand){
  const t=todayStr(),from=dayAdd(t,1-BA_DAYS),before=dayAdd(from,-BA_DAYS);
  let asks=null;
  const [r]=await Promise.all([PREVIEW?{data:askSample(before,t)}:SB.rpc('ask_stats',{p_from:before,p_to:t}).then(x=>x,()=>({})),loadLikes()]);
  if(r.data)asks=r.data;
  const rows=(baGroups().get(brand)||[]).map(g=>({id:g.id,g,order:0,order0:0,ask:0,ask0:0,like:0,each:new Map()})),by=new Map(rows.map(r=>[r.g,r]));
  const plus=(r,id,v)=>{if(id)r.each.set(id,(r.each.get(id)||0)+v)};
  DB.orders.forEach(o=>{if(isCancel(o)||o.date<before||o.date>t)return;
    o.lines.forEach(l=>{const r=by.get(l.itemId?groupOf(l.itemId):looseGroup(l));if(!r)return;
      const q=num(l.qty||1);if(o.date>=from){r.order+=q;plus(r,l.itemId,q*BA_W.order)}else r.order0+=q})});
  const cmp=!!asks?.since&&asks.since<=before; // 지난 30일 기록이 다 있을 때만 견준다
  asks?.rows.forEach(a=>{const hit=new Set();a.i.forEach(id=>{const r=by.get(groupOf(id));if(!r)return;if(a.d>=from)plus(r,id,BA_W.ask);
    if(hit.has(r))return;hit.add(r);a.d>=from?r.ask++:r.ask0++})}); // 한 번에 옵션 여러 개를 문의해도 상품으로는 한 건
  rows.forEach(r=>{
    r.g.items.forEach(i=>{const m=LIKES?.[i.id]?.m||0;r.like+=m;plus(r,i.id,m*BA_W.like)});
    const up=Math.max(0,r.order-r.order0)*BA_W.order+(cmp?Math.max(0,r.ask-r.ask0)*BA_W.ask:0);
    r.score=r.order*BA_W.order+r.ask*BA_W.ask+r.like*BA_W.like+up/2;
  });
  const max=Math.max(0,...rows.map(r=>r.score));rows.forEach(r=>r.site=max?r.score/max:0);
  return{rows,cmp,noAsk:!asks,noLike:!LIKES};
}
/* ---------- 요즘 유행 ---------- */
const baPub=g=>g.items.some(i=>i.pub==='Y');
async function baTrend(brand,rows){
  const hit=BA.cache[brand];if(hit&&Date.now()-hit.at<36e5)return hit; // 한 시간 안에는 다시 검색하지 않는다
  const last=g=>g.items.reduce((a,i)=>(i.createdAt||'')>a?i.createdAt:a,'');
  const list=[...rows].sort((a,b)=>b.score-a.score||baPub(b.g)-baPub(a.g)||last(b.g).localeCompare(last(a.g))).slice(0,BA_SEND);
  let r;
  if(PREVIEW){await new Promise(ok=>setTimeout(ok,700));r=baTrendSample(list)}
  else{
    const{data:{session}}=await SB.auth.getSession();if(!session){sessionExpired();throw new Error('login')}
    const b=codeList('brand').find(x=>x.name===brand);
    const res=await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/${AI_FN}`,{method:'POST',signal:AbortSignal.timeout(150000),headers:{'Content-Type':'application/json',apikey:CONFIG.SUPABASE_KEY,Authorization:'Bearer '+session.access_token},
      body:JSON.stringify({kind:'trend',data:{today:todayStr(),brand,alias:b?.alias||'',items:list.map(x=>[cutTail(x.g.name).slice(0,80),oneValue(x.g.items,'category')])}})});
    r=await res.json().catch(()=>({}));
    if(!res.ok)throw Object.assign(new Error(r.error||String(res.status)),{status:res.status,detail:r.message||''});
  }
  const picks=new Map();(r.picks||[]).forEach(p=>{const x=list[p.n-1];if(!x||picks.has(x.id))return; // 보낸 목록에 없는 번호는 버린다
    picks.set(x.id,{model:String(p.model||''),reason:String(p.reason||''),level:Math.min(3,Math.max(1,Math.round(p.level)||1))})});
  return BA.cache[brand]={at:Date.now(),picks,missing:(r.missing||[]).filter(m=>m?.model).slice(0,6),sources:(r.sources||[]).filter(s=>/^https:\/\//.test(s.uri)).slice(0,8),entry:r.entry||'',cut:rows.length-list.length,model:r.model||''};
}
const baErr=e=>e.message==='bad_kind'?'유행을 검색하는 서버 기능이 아직 켜지지 않았어요. Supabase의 rapid-task 코드를 새 코드로 바꿔야 해요.':
  e.message==='no_search'?'이번에는 AI가 웹 검색 결과를 가져오지 못했어요. 잠시 뒤 다시 해 주세요.':
  e.message==='no_key'?'Gemini 키가 아직 등록되지 않았어요.':e.message==='gemini'?`Gemini 호출이 실패했어요. ${e.detail||''}`:
  e.name==='TimeoutError'?'검색이 너무 오래 걸려 멈췄어요. 다시 해 주세요.':
  e.status===401?'로그인 확인에 실패했어요. 다시 로그인해 주세요.':e.status===403?'관리자 2단계 인증 상태에서만 쓸 수 있어요.':`유행을 가져오지 못했어요. (${e.message})`;

/* ---------- 고르기 ---------- */
async function baRun(force){
  const run=++BA.run,brand=BA.brand;if(force)delete BA.cache[brand];
  Object.assign(BA,{busy:true,err:'',trend:null});baDraw();
  const gone=()=>{if(run===BA.run&&!($('#baRoot')&&$('#modalBg').classList.contains('on')))baClear();return run!==BA.run}; // 기다리는 사이 창을 닫았으면 다시 띄우지 않는다
  const site=await baSite(brand);if(gone())return;
  let trend=null,err='';
  if(BA.mode!=='site')try{trend=await baTrend(brand,site.rows)}catch(e){err=baErr(e)}
  if(gone())return;
  Object.assign(BA,{busy:false,site,trend,err});baPick();baDraw();
}
function baList(){
  if(!BA.site)return[];
  const w=BA.mode==='site'?[1,0]:BA.mode==='trend'?[0,1]:BA.trend?[BA_W.site,BA_W.trend]:[1,0];
  return BA.site.rows.map(r=>{const t=BA.trend?.picks.get(r.id);return{...r,t,total:r.site*w[0]+(t?t.level/3:0)*w[1]}}).filter(r=>r.total>0)
    .sort((a,b)=>b.total-a.total||b.score-a.score||baPub(b.g)-baPub(a.g)).slice(0,BA.n);
}
const baIsBest=g=>g.items.some(i=>i.best==='Y');
/* 처음에는 고객에게 공개된 것만 체크해 둔다. 숨긴 품목은 베스트로 지정해도 고객에게 보이지 않는다 */
function baPick(){BA.on=new Set(baList().filter(r=>!baIsBest(r.g)&&baPub(r.g)).map(r=>r.id))}
function baCheck(id,on){on?BA.on.add(id):BA.on.delete(id);baFoot()}
/* 묶인 옵션 중 베스트로 지정할 하나 */
const baRep=r=>[...r.g.items].sort((a,b)=>(b.pub==='Y')-(a.pub==='Y')||(r.each.get(b.id)||0)-(r.each.get(a.id)||0)||!!b.photos?.length-!!a.photos?.length)[0];
const baOld=list=>{const ids=new Set(list.map(r=>r.id));return BA.site.rows.filter(r=>baIsBest(r.g)&&!ids.has(r.id))};
function baSave(){
  const list=baList(),add=list.filter(r=>BA.on.has(r.id)&&!baIsBest(r.g)),out=BA.drop?baOld(list):[],now=Date.now()-new Date().getTimezoneOffset()*6e4;
  const live=new Map(DB.items.map(i=>[i.id,i]));let n=0,hid=0,cut=0; // 창을 열어 둔 사이 바뀌거나 삭제된 품목은 건드리지 않는다
  add.forEach((r,k)=>{const i=live.get(baRep(r).id);if(!i)return;i.best='Y';i.bestAt=new Date(now-k*1000).toISOString().slice(0,19);n++;if(i.pub!=='Y')hid++}); // 고객 사이트는 늦게 지정한 것부터 보이므로 1위가 맨 앞에 오게
  out.forEach(r=>{let any=false;r.g.items.forEach(x=>{const i=live.get(x.id);if(i?.best==='Y'){i.best='N';any=true}});if(any)cut++});
  if(!n&&!cut)return;
  save();closeModal();render();
  toast([n?`${n}개를 베스트로 지정했어요`:'',cut?`${cut}개를 베스트에서 뺐어요`:'',hid?`비공개인 ${hid}개는 공개해야 고객에게 보여요`:''].filter(Boolean).join('. '));
}

/* ---------- 화면 ---------- */
function baWhy(r){
  const d=(a,b,ok)=>!ok||a===b?'':`<em class="${a>b?'up':''}">${a>b?'+':''}${baN(a-b)}</em>`;
  const s=[r.order?`수주 ${baN(r.order)}개${d(r.order,r.order0,true)}`:'',r.ask?`문의 ${baN(r.ask)}건${d(r.ask,r.ask0,BA.site.cmp)}`:'',r.like?`하트 ${baN(r.like)}개`:''].filter(Boolean);
  const site=`<div><span class="ba-k">사이트 반응</span>${s.length?`<span class="ba-v">${s.join('<i>·</i>')}</span>`:'<span class="muted">최근 30일 반응 없음</span>'}</div>`;
  const trend=`<div><span class="ba-k">요즘 유행</span>${r.t?`<span class="ba-v"><b>${['','조금 보임','인기','아주 인기'][r.t.level]}</b> ${esc(r.t.reason)}${r.t.model&&groupName(r.t.model)!==groupName(r.g.name)?` <span class="muted">(찾은 모델: ${esc(r.t.model)})</span>`:''}</span>`:'<span class="muted">검색에서 찾지 못함</span>'}</div>`;
  return(BA.mode==='trend'?'':site)+(BA.mode==='site'||!BA.trend?'':trend);
}
function baRow(r,k){
  const best=baIsBest(r.g),pub=baPub(r.g),name=esc(r.g.name);
  return`<label class="ba-row ${best?'is':''}"><input type="checkbox" aria-label="${name} 베스트로 지정" ${best?'checked disabled':BA.on.has(r.id)?'checked':''} onchange="baCheck('${esc(r.id)}',this.checked)"><span class="ba-no">${k+1}</span>
  <span class="ba-pic">${thumbBox(baRep(r))}</span><span class="ba-t"><b>${name}</b><span>${r.g.many?`<span class="gp-tag">${optCount(r.g.items.length)}</span>`:''}${best?'<span class="st">지금 베스트</span>':''}${pub?'':'<span class="badge b-gray">비공개</span>'}</span></span><span class="ba-why">${baWhy(r)}</span></label>`;
}
function baDraw(){
  const all=[...baGroups()].sort((a,b)=>a[0].localeCompare(b[0],'ko')),cnt=all.find(x=>x[0]===BA.brand)?.[1].length||0;
  const head=`<div class="ba-top"><label class="f">브랜드<select onchange="baSet('brand',this.value)">${all.map(([b,g])=>`<option value="${esc(b)}" ${b===BA.brand?'selected':''}>${esc(b)} (${baN(g.length)})</option>`).join('')}</select></label>
    <div class="ba-f"><span>고르는 기준</span><div class="seg">${BA_MODES.map(([k,l])=>`<button type="button" class="${BA.mode===k?'on':''}" aria-pressed="${BA.mode===k}" onclick="baSet('mode','${k}')">${l}</button>`).join('')}</div></div>
    <label class="f">추천 개수<select onchange="baSet('n',this.value)">${[6,10,20,30].map(n=>`<option value="${n}" ${n===BA.n?'selected':''}>${n}개</option>`).join('')}</select></label>
    <button type="button" class="primary" onclick="baRun(${!!BA.site})" ${BA.busy?'disabled':''}>${BA.busy?'고르는 중':BA.site?'다시 고르기':'추천받기'}</button></div>`;
  let body;
  if(BA.busy)body=`<div class="ba-wait"><p>${esc(BA.brand)} 상품 ${baN(cnt)}개를 살펴보는 중이에요.${BA.mode==='site'?'':' 웹 검색이 들어가면 1분쯤 걸릴 수 있어요.'}</p><div class="sk"></div><div class="sk"></div><div class="sk short"></div></div>`;
  else if(!BA.site)body=`<div class="empty">${{both:'최근 30일의 수주·문의·하트와, 웹에서 찾은 요즘 인기 모델을 함께 보고 골라요.',site:'최근 30일의 수주·문의·하트가 많고 늘어난 상품을 골라요.',trend:'웹에서 요즘 인기 모델을 찾아 등록된 품목과 맞춰 봐요.'}[BA.mode]}<br>추천만 보여주고, 체크한 것만 베스트로 지정돼요.</div>`;
  else{
    const list=baList(),old=baOld(list),t=BA.mode==='site'?null:BA.trend,S=BA.site;
    const warn=[BA.mode==='site'?'':BA.err&&esc(BA.err)+(BA.mode==='both'?' 아래는 사이트 반응만으로 고른 결과예요.':''),BA.mode!=='trend'&&S.noAsk?'문의 기록을 읽지 못해 수주와 하트로만 셌어요.':'',BA.mode!=='trend'&&S.noLike?'하트 수를 읽지 못해 빼고 셌어요.':''].filter(Boolean);
    body=`${warn.map(w=>`<div class="ba-warn">${w}</div>`).join('')}${PREVIEW&&t?'<div class="ba-warn">미리보기라 요즘 유행은 지어낸 예시예요. 실제 사이트에서는 Gemini가 웹을 검색해요.</div>':''}
    ${list.length?`<div class="ba-list">${list.map(baRow).join('')}</div>${list.length<BA.n?`<div class="hint">근거가 있는 상품이 ${list.length}개뿐이라 그만큼만 추천했어요.</div>`:''}`:`<div class="empty">${BA.mode==='trend'&&!t?'추천을 만들지 못했어요.':'추천할 만한 근거가 있는 상품이 없어요.'}</div>`}
    ${list.length&&old.length?`<label class="chk ba-old"><input type="checkbox" ${BA.drop?'checked':''} onchange="BA.drop=this.checked;baFoot()"><span>추천에 없는 지금 베스트 ${baN(old.length)}개는 베스트에서 빼기 <span class="muted">${esc(old.slice(0,4).map(r=>r.g.name).join(', '))}${old.length>4?` 외 ${old.length-4}개`:''}</span></span></label>`:''}
    ${t?.missing.length?`<div class="ba-miss"><h3>인기인데 우리 목록에서 못 찾은 모델</h3><ul>${t.missing.map(m=>`<li><b>${esc(m.model)}</b> ${esc(m.reason||'')}</li>`).join('')}</ul></div>`:''}
    ${t?.sources.length?`<div class="ba-src"><span>찾아본 곳</span>${t.sources.map(s=>`<a href="${esc(s.uri)}" target="_blank" rel="noopener noreferrer">${esc(s.title||'출처')}</a>`).join('')}</div>`:''}<div id="baEntry"></div>
    <div class="hint">${BA.mode==='trend'?'':`사이트 반응은 최근 ${BA_DAYS}일을 세고, 수주 1개 ${BA_W.order}점, 문의 1건 ${BA_W.ask}점, 하트 1개 ${BA_W.like}점이에요. 그 전 ${BA_DAYS}일보다 늘어난 만큼 점수를 더해요. `}${BA.mode==='both'&&t?'함께 보기는 사이트 반응 60%, 유행 40%로 합쳐요. ':''}${t?`유행은 AI가 웹에서 찾은 것이라 틀릴 수 있어요. AI에는 브랜드와 품목명, 분류만 보내요.${t.cut?` 상품이 많아 ${baN(BA_SEND)}개까지만 견줬어요.`:''}`:''}</div>`;
  }
  const at=$('#modalBg').scrollTop;
  openModal(`<h2>AI 베스트 추천 <button onclick="baClose()">닫기</button></h2><div id="baRoot">${head}${body}</div><div class="foot" id="baFt"></div>`);
  $('#modal').classList.add('wide');$('#modalBg').scrollTop=at;baFoot();
  const e=BA.mode!=='site'&&!BA.busy&&BA.site&&BA.trend?.entry; // 구글 검색을 쓰면 함께 보여줘야 하는 검색어 줄. 밖에서 온 HTML이라 스크립트를 막은 틀 안에 둔다
  if(e){const f=document.createElement('iframe');f.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox');f.title='구글 검색어';f.srcdoc='<base target="_blank">'+e;$('#baEntry').append(f)}
}
function baClose(){baClear();closeModal()}
function baFoot(){
  const el=$('#baFt');if(!el)return;const list=BA.busy?[]:baList(),n=list.filter(r=>BA.on.has(r.id)&&!baIsBest(r.g)).length,m=BA.drop&&BA.site?baOld(list).length:0;
  el.hidden=!list.length;
  el.innerHTML=`<button onclick="baClose()">취소</button><button class="primary" onclick="baSave()" ${n||m?'':'disabled'}>${n||!m?`체크한 ${n}개 베스트로 지정`:`${m}개 베스트에서 빼기`}${n&&m?`, ${m}개 빼기`:''}</button>`;
}
/* 미리보기용 지어낸 유행 */
function baTrendSample(list){
  const why=['최근 화보와 SNS 후기에 자주 보이는 모델로 나와요.','새 시즌 색상이 나오면서 찾는 사람이 늘었다고 해요.','작은 크기의 가방이 유행하면서 함께 언급돼요.','오래 들 수 있는 기본 모델로 꾸준히 추천돼요.','연예인 착용 사진이 퍼지며 관심이 늘었다고 해요.'];
  const at=[...new Set([list.length-1,1,3,4,list.length-2].filter(k=>k>=0&&k<list.length))];
  return{picks:at.map((k,x)=>({n:k+1,model:list[k].g.name,reason:why[x],level:[3,3,2,1,2][x]})),missing:[{model:'예시 모델 가',reason:'여러 기사에서 인기 모델로 꼽지만 등록된 품목이 없어요.'},{model:'예시 모델 나',reason:'최근 재출시 소식이 있는 모델이에요.'}],sources:[]};
}
