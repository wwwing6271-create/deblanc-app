/* ================= 클라우드 로그인 · 저장 =================
   - 로그인: 이메일 + 비밀번호 → 2단계 인증(인증 앱 6자리 코드)
   - 서버(Supabase)의 행 수준 보안(RLS)이 "관리자 + 2단계 인증 완료" 상태에서만 데이터를 열어준다.
   - 로그인은 이 브라우저(localStorage)에 보관: 브라우저를 닫았다 열어도 유지.
   - 로그인한 때부터 CLOUD_KEEP_HOURS가 지나면 자동 로그아웃(다시 비밀번호 + 6자리 코드).
*/
const CLOUD_KEEP_HOURS=24;
const LOGIN_AT_KEY='dbl_login_at';
const loginAt=()=>Number(localStorage.getItem(LOGIN_AT_KEY)||0);
const loginExpired=()=>!loginAt()||Date.now()-loginAt()>CLOUD_KEEP_HOURS*3600000;
const CONFIGURED=typeof CONFIG==='object'&&/^https:\/\/.+/.test(CONFIG.SUPABASE_URL||'')&&(CONFIG.SUPABASE_KEY||'').length>20;
/* 서버가 답을 주지 않으면 끝없이 기다리지 않고 끊는다(끊긴 요청은 오류로 돌아와 다시 시도하거나 안내할 수 있다). 사진은 용량이 커서 더 기다린다. */
const NET_WAIT={photo:90000,etc:60000};
const netFetch=(u,o={})=>{const t=AbortSignal.timeout(String(u?.url||u).includes('/storage/')?NET_WAIT.photo:NET_WAIT.etc);return fetch(u,{...o,signal:o.signal?AbortSignal.any([o.signal,t]):t})};
const SB=CONFIGURED?supabase.createClient(CONFIG.SUPABASE_URL,CONFIG.SUPABASE_KEY,{auth:{storage:window.localStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false},global:{fetch:netFetch}}):null;
let CLOUD={uid:null,email:'',version:0,exists:false,timer:null,saving:false,pending:false,lastSaved:null,error:null,stale:false,rev:null,at:null,itemsStr:null,base:null};

/* ---------- 화면 전환 ---------- */
function authView(html){document.body.classList.add('locked');$('#auth').innerHTML=`<div class="auth-box"><div class="auth-brand"><div class="logo">DEBLANC</div><div class="tag">Sales &amp; Delivery</div></div>${html}</div>`}
function authMsg(t){const el=$('#authMsg');if(el){el.textContent=t||'';}}
function busy(b){document.querySelectorAll('#auth button').forEach(x=>x.disabled=b)}

async function boot(){
  // 미리보기: PC에서 파일로 열면(file://) 로그인 없이 예시 데이터로 화면만 확인. 실제 데이터에는 아무것도 저장되지 않음.
  if(location.protocol==='file:')return startPreview();
  if(!CONFIGURED){authView(`<p class="auth-note">아직 클라우드 연결 설정이 안 되어 있어요.<br><b>app/js/config.js</b>에 Supabase 주소와 키를 넣어주세요.</p>`);return}
  const{data:{session}}=await SB.auth.getSession();
  if(!session||loginExpired())await itemsForget();
  if(session&&loginExpired()){await SB.auth.signOut().catch(()=>{});localStorage.removeItem(LOGIN_AT_KEY);showLogin();return}
  if(session)await afterPassword();else showLogin();
}

/* ---------- 1단계: 비밀번호 ---------- */
let FAILS=JSON.parse(sessionStorage.getItem('dbl_fails')||'{"n":0,"until":0}');
function showLogin(){
  authView(`<form id="loginForm" autocomplete="on" onsubmit="doLogin(event)">
    <label class="f">이메일<input id="lEmail" type="email" autocomplete="username" required autofocus></label>
    <label class="f">비밀번호<input id="lPw" type="password" autocomplete="current-password" required></label>
    <button class="primary wide" type="submit">로그인</button>
    <div class="auth-msg" id="authMsg"></div></form>
    <p class="auth-foot">관리자 전용 페이지입니다.</p>`);
}
async function doLogin(e){
  e.preventDefault();
  if(Date.now()<FAILS.until){authMsg(`로그인 시도가 많아 잠시 막혔어요. ${Math.ceil((FAILS.until-Date.now())/60000)}분 뒤에 다시 시도해주세요.`);return}
  busy(true);authMsg('');
  const{error}=await SB.auth.signInWithPassword({email:$('#lEmail').value.trim(),password:$('#lPw').value});
  busy(false);
  if(error){
    FAILS.n++;if(FAILS.n>=5){FAILS.until=Date.now()+10*60000;FAILS.n=0}
    sessionStorage.setItem('dbl_fails',JSON.stringify(FAILS));
    authMsg('이메일 또는 비밀번호가 맞지 않아요.');$('#lPw').value='';return;
  }
  FAILS={n:0,until:0};sessionStorage.removeItem('dbl_fails');
  localStorage.setItem(LOGIN_AT_KEY,String(Date.now()));
  await afterPassword();
}

/* ---------- 2단계: 인증 앱 코드 ---------- */
async function afterPassword(){
  const{data:aal}=await SB.auth.mfa.getAuthenticatorAssuranceLevel();
  if(aal?.currentLevel==='aal2')return enterApp();
  const{data:f,error}=await SB.auth.mfa.listFactors();
  if(error){showLogin();return}
  const verified=(f.totp||[]).find(x=>x.status==='verified');
  if(verified)showOtp(verified.id);else showEnroll();
}
function otpField(){return`<label class="f">인증 앱의 6자리 코드<input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required autofocus class="otp"></label>`}
function showOtp(factorId){
  authView(`<form onsubmit="doOtp(event,'${factorId}')">
    <p class="auth-note">2단계 인증<br><span class="muted">휴대폰 인증 앱(Google Authenticator 등)에 표시된 코드를 입력하세요.</span></p>
    ${otpField()}<button class="primary wide" type="submit">확인</button>
    <div class="auth-msg" id="authMsg"></div></form>
    <p class="auth-foot"><a href="#" onclick="logout();return false">다른 계정으로 로그인</a></p>`);
}
async function doOtp(e,factorId){
  e.preventDefault();busy(true);
  const{error}=await SB.auth.mfa.challengeAndVerify({factorId,code:$('#otp').value.trim()});
  busy(false);
  if(error){authMsg('코드가 맞지 않아요. 새 코드로 다시 입력해주세요.');$('#otp').value='';return}
  enterApp();
}
async function showEnroll(){
  // 끝나지 않은 등록이 있으면 정리
  const{data:f}=await SB.auth.mfa.listFactors();
  for(const x of (f?.all||[]).filter(x=>x.status!=='verified'))await SB.auth.mfa.unenroll({factorId:x.id});
  const{data,error}=await SB.auth.mfa.enroll({factorType:'totp',friendlyName:'Deblanc '+new Date().toISOString().slice(0,10)});
  if(error){authView(`<p class="auth-note neg">2단계 인증을 준비하지 못했어요: ${esc(error.message)}</p><p class="auth-foot"><a href="#" onclick="logout();return false">처음으로</a></p>`);return}
  authView(`<form onsubmit="doEnroll(event,'${data.id}')">
    <p class="auth-note">처음 한 번만, 2단계 인증을 설정해요.<br><span class="muted">휴대폰에 Google Authenticator 같은 인증 앱을 설치하고, 아래 QR 코드를 스캔한 뒤 앱에 나온 6자리 코드를 입력하세요.</span></p>
    <div class="qr"><img id="qrImg" alt="2단계 인증 QR 코드"></div>
    <details class="small muted"><summary>QR을 스캔할 수 없을 때</summary><code class="secret">${esc(data.totp.secret)}</code><div>인증 앱에서 '설정 키 입력'을 고르고 위 키를 넣으세요.</div></details>
    ${otpField()}<button class="primary wide" type="submit">설정 완료</button>
    <div class="auth-msg" id="authMsg"></div></form>`);
  $('#qrImg').src=data.totp.qr_code;
}
async function doEnroll(e,factorId){
  e.preventDefault();busy(true);
  const{error}=await SB.auth.mfa.challengeAndVerify({factorId,code:$('#otp').value.trim()});
  busy(false);
  if(error){authMsg('코드가 맞지 않아요. 앱에 나온 새 코드로 다시 입력해주세요.');$('#otp').value='';return}
  toast('2단계 인증을 설정했어요');enterApp();
}

/* ---------- 앱 진입 · 데이터 불러오기 ---------- */
/* 자료는 서버에 한 덩어리로 있고 대부분이 품목이다. 그래서 두 번에 나눠 받는다.
   1) 수주·고객·고정비·설정만 먼저 받아 화면을 띄운다.
   2) 품목은 이 브라우저에 둔 것이 서버와 같으면 그대로 쓰고, 다르면 그때 받는다.
   품목이 다 오기 전(CLOUD.stale)에는 화면을 볼 수만 있고 저장은 하지 않는다. 덜 받은 자료가 서버를 덮어쓰면 안 되기 때문이다. */
async function enterApp(){
  const{data:{session}}=await SB.auth.getSession(),user=session?.user;
  if(!user){showLogin();return}
  CLOUD.uid=user.id;CLOUD.email=user.email;
  authView(`<p class="auth-note muted">불러오는 중...</p>`);
  let painted=false;
  const show=()=>{document.body.classList.remove('locked');$('#auth').innerHTML='';renderNav();renderBackupNote();renderCloudNote();render()};
  const ok=await fetchData(()=>{painted=true;CLOUD.stale=true;itemsWait('품목을 받는 중이에요. 다 받으면 누를 수 있어요.');show()});
  if(!ok&&painted){itemsWait('품목을 받지 못했어요. <button class="sm" onclick="location.reload()">다시 시도</button>');return}
  if(!ok){authView(`<p class="auth-note neg">데이터를 열 권한이 없어요.<br><span class="muted">관리자 계정으로 등록되어 있는지 확인해주세요.</span></p><p class="auth-foot"><a href="#" onclick="logout();return false">로그아웃</a></p>`);return}
  CLOUD.stale=false;itemsWait('');show();
  if(!loginAt())localStorage.setItem(LOGIN_AT_KEY,String(Date.now()));
  startIdle();startSync();
  if(BRAND_FIXED){toast(`브랜드 이름 ${BRAND_FIXED}건을 대표 이름으로 맞췄어요`);BRAND_FIXED=0;save()}
  bulkRestore().finally(purgePhotos); // 지난번에 다 지우지 못한 사진 파일이 있으면 이어서 지운다
  shopRefresh(3000);lightPhotos();
}
function itemsWait(html){
  ['#main','#jvFab','#backupNote','#cartBar'].forEach(q=>{const el=$(q);if(el)el.inert=!!html});
  let b=$('#loadBar');if(!html){b?.remove();return}
  if(!b){b=document.createElement('div');b.id='loadBar';b.setAttribute('role','status');document.body.appendChild(b)}
  b.innerHTML=html;
}
/* 품목을 뺀 나머지. 자료의 맨 위 칸을 새로 만들면 FULL_KEYS와 여기에 함께 넣는다(모르는 칸이 있으면 나눠 받지 않고 통째로 받는다). */
const FULL_KEYS=['customers','items','orders','costs','settings','trash','savedAt','itemsMark'],TRASH_KEYS=['orders','customers','items','costs'];
const PARTS='version,updated_at,mark:data->itemsMark,customers:data->customers,orders:data->orders,costs:data->costs,settings:data->settings,savedAt:data->savedAt,tOrders:data->trash->orders,tCustomers:data->trash->customers,tCosts:data->trash->costs';
const plainKeys=d=>Object.keys(d).every(k=>FULL_KEYS.includes(k))&&Object.keys(d.trash||{}).every(k=>TRASH_KEYS.includes(k));
const itemsOf=d=>JSON.stringify([d.items||[],d.trash?.items||[]]);
/* 품목 표시(itemsMark): 품목이 바뀔 때마다 새 번호(rev)를 붙인다. v는 그 표시를 적은 저장의 version이라,
   표시를 모르는 옛 화면이 저장하면 v가 어긋나 품목을 다시 받게 된다. */
const markOk=(m,version)=>!!m?.rev&&m.ok===true&&m.v===version;
function useData(d,version){CLOUD.base=null;DB=normalize(d);applyCodes();applyShip(Object.values(SYNC.rows));CLOUD.version=version;CLOUD.exists=true}
async function fetchData(paint){
  const[{data:s,error},kept]=await Promise.all([SB.from('app_data').select(PARTS).eq('id','main').maybeSingle(),CLOUD.itemsStr?null:itemsRead()]);
  if(error)return false;
  if(!s){
    // 관리자가 아니면 RLS 때문에 행이 안 보이고, 쓰기도 막힌다 → 권한 확인
    const{data:adm,error:e2}=await SB.rpc('is_admin');
    if(e2||!adm)return false;
    DB=blankDB();applyCodes();CLOUD.version=0;CLOUD.exists=false;return true;
  }
  const held=CLOUD.itemsStr?{rev:CLOUD.rev,at:CLOUD.at,str:CLOUD.itemsStr}:kept,good=markOk(s.mark,s.version);
  const rest=([items,trash])=>({customers:s.customers||[],items,orders:s.orders||[],costs:s.costs||[],settings:s.settings||{},trash:{orders:s.tOrders||[],customers:s.tCustomers||[],items:trash,costs:s.tCosts||[]},...(s.savedAt?{savedAt:s.savedAt}:{})});
  if(held?.str&&((held.at&&held.at===s.updated_at)||(good&&held.rev===s.mark.rev))){
    const rev=good?s.mark.rev:null,d=rest(JSON.parse(held.str)),base=baseOf(d,held.str);
    useData(d,s.version);CLOUD.base=base;
    itemsHold(held.str,rev,s.updated_at,held.at!==s.updated_at||held.rev!==rev);
    return true;
  }
  if(paint){useData(rest([[],[]]),s.version);BRAND_FIXED=0;paint()}
  const{data,error:e3}=await SB.from('app_data').select('data,version,updated_at').eq('id','main').maybeSingle();
  if(e3||!data)return false;
  const d=data.data,str=itemsOf(d),ok=plainKeys(d);
  itemsHold(str,markOk(d.itemsMark,data.version)?d.itemsMark.rev:null,ok?data.updated_at:null);
  if(!ok)CLOUD.rev=null;
  const base=ok?baseOf(d,str):null;
  useData(d,data.version);CLOUD.base=base;
  return true;
}

/* ---------- 품목을 이 브라우저에 두기 ----------
   품목만 두고 고객·수주는 두지 않는다. 로그아웃하거나 로그인이 끝나면 지운다. */
let ITEMS_DB=null;
const itemsDb=()=>ITEMS_DB||=new Promise((ok,no)=>{const q=indexedDB.open('deblanc_items',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
/* 브라우저 저장소가 막혔거나 답이 없으면 기다리지 않고 없는 것으로 본다 */
async function itemsTx(mode,fn){
  try{return await Promise.race([itemsDb().then(db=>new Promise((ok,no)=>{const t=db.transaction('kv',mode),q=fn(t.objectStore('kv'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error)})),new Promise(r=>setTimeout(r,3000,null))])}catch(e){return null}
}
const itemsRead=()=>itemsTx('readonly',s=>s.get('items'));
const itemsForget=()=>{CLOUD.itemsStr=CLOUD.rev=CLOUD.at=null;return itemsTx('readwrite',s=>s.clear())};
/* 지금 서버에 있는 품목으로 기억한다 */
function itemsHold(str,rev,at,write=true){
  CLOUD.itemsStr=str;CLOUD.rev=rev;CLOUD.at=at;
  if(write)itemsTx('readwrite',s=>s.put({str,rev,at},'items'));
}
/* 보내기 직전에 표시를 새로 적는다. 품목이 그대로면 번호도 그대로라 다른 기기가 품목을 다시 받지 않는다. */
function itemsStamp(version){
  const str=itemsOf(DB);
  if(str!==CLOUD.itemsStr||!CLOUD.rev){CLOUD.itemsStr=str;CLOUD.rev=uid();CLOUD.at=null}
  DB.itemsMark={rev:CLOUD.rev,v:version,ok:plainKeys(DB)};
}

/* ---------- 바뀐 부분만 보내기 ----------
   base: 지금 서버에 있는 자료를 칸마다 글자로 적어 둔 것. 보낼 때 이것과 달라진 칸만, 품목은 바뀐 품목만 골라 app_save(setup/11_속도_설정.sql)에 보낸다.
   서버와 똑같다고 확신할 수 없거나(base가 없음) 서버 설정 전이면 예전처럼 전체를 보낸다. */
const PART_KEYS=['customers','orders','costs','settings','trash'];
const baseOf=(d,items)=>({items,...Object.fromEntries(PART_KEYS.map(k=>[k,JSON.stringify(d[k])]))});
function changesOf(now){
  const was=CLOUD.base;if(!was||CLOUD.noPart||!CLOUD.exists||!plainKeys(DB))return null;
  const set={itemsMark:DB.itemsMark,savedAt:DB.savedAt};
  PART_KEYS.forEach(k=>{if(now[k]!==was[k])set[k]=DB[k]});
  if(now.items===was.items)return{p_set:set,p_items:null};
  const old=JSON.parse(was.items)[0],ids=new Set(DB.items.map(i=>i.id)),had=new Map(old.map(i=>[i.id,i]));
  // 번호가 없거나 겹치는 품목이 있으면 품목마다 견줄 수 없다
  if([...ids,...had.keys()].some(k=>typeof k!=='string'||!k)||ids.size!==DB.items.length||had.size!==old.length)return null;
  // 남은 품목의 순서가 그대로이고 새 품목이 맨 뒤에 있을 때만(서버도 그렇게 붙인다)
  const left=old.filter(i=>ids.has(i.id));if(left.some((i,n)=>DB.items[n].id!==i.id))return null;
  return{p_set:set,p_items:{n:DB.items.length,put:DB.items.filter(i=>{const o=had.get(i.id);return!o||JSON.stringify(o)!==JSON.stringify(i)}),del:old.filter(i=>!ids.has(i.id)).map(i=>i.id)}};
}
/* 고객용 사이트가 빨리 읽도록 서버에 미리 뽑아 두게 한다. 저장과 따로 하고, 실패해도 고객용 사이트는 원래 자료를 읽으므로 괜찮다 */
let REFRESH_T=0;
function shopRefresh(wait=400){if(PREVIEW||CLOUD.noRefresh||BULK_BUSY)return;clearTimeout(REFRESH_T);REFRESH_T=setTimeout(async()=>{
  const{error}=await SB.rpc('shop_refresh');if(error?.code==='PGRST202')CLOUD.noRefresh=true},wait)}

/* ---------- 저장 ---------- */
function cloudSave(){if(PREVIEW)return;if(!CLOUD.uid||CLOUD.stale)return;CLOUD.pending=true;renderCloudNote();clearTimeout(CLOUD.timer);CLOUD.timer=setTimeout(pushData,700)}
async function pushData(){
  if(CLOUD.saving){CLOUD.timer=setTimeout(pushData,500);return}
  CLOUD.saving=true;CLOUD.pending=false;CLOUD.error=null;renderCloudNote();
  let res;itemsStamp(CLOUD.exists?CLOUD.version+1:1);let sent=[CLOUD.itemsStr,CLOUD.rev],now=baseOf(DB,CLOUD.itemsStr);const part=changesOf(now);
  if(part){
    res=await SB.rpc('app_save',{p_version:CLOUD.version,...part});
    if(!res.error&&res.data?.conflict){CLOUD.saving=false;return conflict()}
    if(!res.error)CLOUD.version=res.data.version;
    else if(res.error.code==='PGRST202'||res.error.code==='22023'){if(res.error.code==='PGRST202')CLOUD.noPart=true;
      res=null;itemsStamp(CLOUD.version+1);sent=[CLOUD.itemsStr,CLOUD.rev];now=baseOf(DB,CLOUD.itemsStr)} // 서버 설정 전이거나 맞지 않으면, 기다리는 사이 바뀐 것까지 담아 전체를 보낸다
  }
  if(res);
  else if(!CLOUD.exists){
    res=await SB.from('app_data').insert({id:'main',data:DB,version:1,updated_by:CLOUD.uid}).select('version,updated_at').maybeSingle();
    if(!res.error){CLOUD.exists=true;CLOUD.version=1}
  }else{
    res=await SB.from('app_data').update({data:DB,version:CLOUD.version+1,updated_by:CLOUD.uid}).eq('id','main').eq('version',CLOUD.version).select('version,updated_at').maybeSingle();
    if(!res.error&&!res.data){CLOUD.saving=false;return conflict()}
    if(!res.error)CLOUD.version=res.data.version;
  }
  CLOUD.saving=false;
  if(res.error){CLOUD.error=res.error.message||'오류';if(/JWT|session|aal/i.test(res.error.message))return sessionExpired()}
  else{CLOUD.lastSaved=new Date();CLOUD.saves=(CLOUD.saves||0)+1;itemsHold(...sent,res.data?.updated_at||null);CLOUD.base=plainKeys(DB)?now:null;shopRefresh()}
  renderCloudNote();
}
async function conflict(){
  if(BULK_BUSY)toast('다른 기기에서 바뀐 내용을 불러왔어요'); // 폴더째 등록 중에는 알림창이 올리기를 막지 않게 하고, 등록할 상품은 bulkCommit이 다시 넣는다
  else alert('다른 기기(휴대폰 등)에서 먼저 바뀐 내용이 있어요.\n최신 내용을 다시 불러옵니다. 방금 입력한 내용은 다시 한 번 입력해주세요.');
  await fetchData();renderNav();render();renderCloudNote();
}
/* 저장하지 못한 까닭을 쉬운 말로 */
function saveWhy(m=CLOUD.error){
  if(!m)return'다른 기기에서 저장한 내용과 겹쳤어요';
  if(/statement timeout|timed? ?out|aborted/i.test(m))return'서버가 저장을 제때 끝내지 못했어요';
  if(/failed to fetch|networkerror|load failed/i.test(m))return'인터넷 연결이 끊겼어요';
  return`서버가 저장을 받지 않았어요(${m})`;
}
function renderCloudNote(){
  const el=$('#fileNote');if(!el)return;
  if(CLOUD.error)el.innerHTML=`<button class="sm danger" onclick="pushData()">저장 실패 · 다시 시도</button><div class="acct">${esc(saveWhy())}. 다시 시도를 누르기 전에는 창을 닫지 마세요.</div>`;
  else if(CLOUD.saving||CLOUD.pending)el.innerHTML='<span class="cloud-st">저장 중…</span>';
  else if(CLOUD.lastSaved)el.innerHTML=`<span class="cloud-st ok">클라우드에 저장됨 · ${CLOUD.lastSaved.toTimeString().slice(0,5)}</span>`;
  else el.innerHTML='<span class="cloud-st ok">클라우드 연결됨</span>';
  el.innerHTML+=`<div class="acct">${esc(CLOUD.email)} · <a href="#" onclick="logout();return false">로그아웃</a></div>`;
}
window.addEventListener('beforeunload',e=>{if(CLOUD.pending||CLOUD.saving){e.preventDefault();e.returnValue=''}});
// 다른 기기에서 바뀐 내용 반영: 창으로 돌아올 때 확인
window.addEventListener('focus',async()=>{
  if(!CLOUD.uid||CLOUD.stale||CLOUD.pending||CLOUD.saving||$('#modalBg').classList.contains('on'))return;
  const{data}=await SB.from('app_data').select('version').eq('id','main').maybeSingle();
  if(data&&data.version!==CLOUD.version){await fetchData();renderNav();render();toast('다른 기기에서 바뀐 내용을 불러왔어요')}
});

/* ---------- 로그아웃 · 자동 로그아웃 ---------- */
async function logout(){
  if(CLOUD.pending||CLOUD.saving){clearTimeout(CLOUD.timer);await pushData()}
  await SB.auth.signOut();await itemsForget();sessionStorage.clear();localStorage.removeItem(LOGIN_AT_KEY);DB=blankDB();CLOUD.uid=null;location.hash='';location.reload();
}
function sessionExpired(){alert('로그인이 만료되었어요. 다시 로그인해주세요.');logout()}
let IDLE_T=null;
function startIdle(){
  // 로그인한 지 CLOUD_KEEP_HOURS가 지나면 로그아웃. 절전·탭 숨김 뒤에도 맞게 1분마다 확인.
  const check=()=>{if(CLOUD.uid&&loginExpired()){clearInterval(IDLE_T);toast('로그인한 지 하루가 지나 다시 로그인이 필요해요');setTimeout(logout,1200)}};
  clearInterval(IDLE_T);IDLE_T=setInterval(check,60000);document.addEventListener('visibilitychange',check);check();
}

/* ---------- 비밀번호 변경 ---------- */
function pwModal(){
  openModal(`<h2>비밀번호 변경 <button onclick="closeModal()">닫기</button></h2>
  <div class="grid2"><label class="f">새 비밀번호 (12자 이상)<input type="password" id="pw1" autocomplete="new-password"></label>
  <label class="f">새 비밀번호 확인<input type="password" id="pw2" autocomplete="new-password"></label></div>
  <div class="hint">영문 대·소문자, 숫자, 기호를 섞어 12자 이상으로 만들어 주세요. 다른 사이트에서 쓰는 비밀번호는 피해주세요.</div>
  <div class="foot"><button onclick="closeModal()">취소</button><button class="primary" onclick="changePw()">변경</button></div>`);
}
async function changePw(){
  const a=$('#pw1').value,b=$('#pw2').value;
  if(a.length<12){alert('12자 이상으로 입력해주세요');return}
  if(!(/[a-z]/.test(a)&&/[A-Z]/.test(a)&&/[0-9]/.test(a)&&/[^A-Za-z0-9]/.test(a))){alert('영문 대·소문자, 숫자, 기호를 모두 넣어주세요');return}
  if(a!==b){alert('두 비밀번호가 달라요');return}
  const{error}=await SB.auth.updateUser({password:a});
  if(error){alert('변경하지 못했어요: '+error.message);return}
  closeModal();toast('비밀번호를 바꿨어요');
}

/* ---------- 미리보기 모드 ---------- */
let PREVIEW=false;
function startPreview(){
  PREVIEW=true;CLOUD.email='미리보기';const startTab=location.hash.slice(1)||'dash';document.body.classList.add('preview');
  DB=blankDB();applyCodes();
  document.body.classList.remove('locked');$('#auth').innerHTML='';
  document.body.insertAdjacentHTML('afterbegin','<div class="preview-bar">미리보기 · 예시 데이터로 화면만 확인하는 중이에요. 여기서 입력한 내용은 실제 사이트에 저장되지 않아요.</div>');
  const _toast=toast;window.toast=()=>{};loadSample();window.toast=_toast;
  $('#fileNote').innerHTML='<span class="cloud-st">미리보기 (저장 안 됨)</span>';
  go(startTab);
}
