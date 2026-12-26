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
let CLOUD={uid:null,email:'',version:0,exists:false,timer:null,saving:false,pending:false,lastSaved:null,error:null};

/* ---------- 화면 전환 ---------- */
function authView(html){document.body.classList.add('locked');$('#auth').innerHTML=`<div class="auth-box"><div class="auth-brand"><div class="logo">DEBLANC</div><div class="tag">Sales &amp; Delivery</div></div>${html}</div>`}
function authMsg(t){const el=$('#authMsg');if(el){el.textContent=t||'';}}
function busy(b){document.querySelectorAll('#auth button').forEach(x=>x.disabled=b)}

async function boot(){
  // 미리보기: PC에서 파일로 열면(file://) 로그인 없이 예시 데이터로 화면만 확인. 실제 데이터에는 아무것도 저장되지 않음.
  if(location.protocol==='file:')return startPreview();
  if(!CONFIGURED){authView(`<p class="auth-note">아직 클라우드 연결 설정이 안 되어 있어요.<br><b>app/js/config.js</b>에 Supabase 주소와 키를 넣어주세요.</p>`);return}
  const{data:{session}}=await SB.auth.getSession();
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
async function enterApp(){
  const{data:{user}}=await SB.auth.getUser();
  if(!user){showLogin();return}
  CLOUD.uid=user.id;CLOUD.email=user.email;
  authView(`<p class="auth-note muted">불러오는 중...</p>`);
  const ok=await fetchData();
  if(!ok){authView(`<p class="auth-note neg">데이터를 열 권한이 없어요.<br><span class="muted">관리자 계정으로 등록되어 있는지 확인해주세요.</span></p><p class="auth-foot"><a href="#" onclick="logout();return false">로그아웃</a></p>`);return}
  document.body.classList.remove('locked');$('#auth').innerHTML='';
  if(!loginAt())localStorage.setItem(LOGIN_AT_KEY,String(Date.now()));
  renderNav();renderBackupNote();renderCloudNote();render();startIdle();startSync();
  if(BRAND_FIXED){toast(`브랜드 이름 ${BRAND_FIXED}건을 대표 이름으로 맞췄어요`);BRAND_FIXED=0;save()}
  bulkRestore();
}
async function fetchData(){
  const{data,error}=await SB.from('app_data').select('data,version').eq('id','main').maybeSingle();
  if(error)return false;
  // 관리자가 아니면 RLS 때문에 행이 안 보이고, 쓰기도 막힌다 → 권한 확인
  const{data:adm,error:e2}=await SB.rpc('is_admin');
  if(e2||!adm)return false;
  if(data){DB=normalize(data.data);applyCodes();applyShip(Object.values(SYNC.rows));CLOUD.version=data.version;CLOUD.exists=true}
  else{DB=blankDB();applyCodes();CLOUD.version=0;CLOUD.exists=false}
  return true;
}

/* ---------- 저장 ---------- */
function cloudSave(){if(PREVIEW)return;if(!CLOUD.uid)return;CLOUD.pending=true;renderCloudNote();clearTimeout(CLOUD.timer);CLOUD.timer=setTimeout(pushData,700)}
async function pushData(){
  if(CLOUD.saving){CLOUD.timer=setTimeout(pushData,500);return}
  CLOUD.saving=true;CLOUD.pending=false;CLOUD.error=null;renderCloudNote();
  let res;
  if(!CLOUD.exists){
    res=await SB.from('app_data').insert({id:'main',data:DB,version:1,updated_by:CLOUD.uid}).select('version').maybeSingle();
    if(!res.error){CLOUD.exists=true;CLOUD.version=1}
  }else{
    res=await SB.from('app_data').update({data:DB,version:CLOUD.version+1,updated_by:CLOUD.uid}).eq('id','main').eq('version',CLOUD.version).select('version').maybeSingle();
    if(!res.error&&!res.data){CLOUD.saving=false;return conflict()}
    if(!res.error)CLOUD.version=res.data.version;
  }
  CLOUD.saving=false;
  if(res.error){CLOUD.error=res.error.message;if(/JWT|session|aal/i.test(res.error.message))return sessionExpired()}
  else{CLOUD.lastSaved=new Date();CLOUD.saves=(CLOUD.saves||0)+1}
  renderCloudNote();
}
async function conflict(){
  if(BULK_BUSY)toast('다른 기기에서 바뀐 내용을 불러왔어요'); // 폴더째 등록 중에는 알림창이 올리기를 막지 않게 하고, 등록할 상품은 bulkCommit이 다시 넣는다
  else alert('다른 기기(휴대폰 등)에서 먼저 바뀐 내용이 있어요.\n최신 내용을 다시 불러옵니다. 방금 입력한 내용은 다시 한 번 입력해주세요.');
  await fetchData();renderNav();render();renderCloudNote();
}
function renderCloudNote(){
  const el=$('#fileNote');if(!el)return;
  if(CLOUD.error)el.innerHTML=`<button class="sm danger" onclick="pushData()">저장 실패 · 다시 시도</button>`;
  else if(CLOUD.saving||CLOUD.pending)el.innerHTML='<span class="cloud-st">저장 중…</span>';
  else if(CLOUD.lastSaved)el.innerHTML=`<span class="cloud-st ok">클라우드에 저장됨 · ${CLOUD.lastSaved.toTimeString().slice(0,5)}</span>`;
  else el.innerHTML='<span class="cloud-st ok">클라우드 연결됨</span>';
  el.innerHTML+=`<div class="acct">${esc(CLOUD.email)} · <a href="#" onclick="logout();return false">로그아웃</a></div>`;
}
window.addEventListener('beforeunload',e=>{if(CLOUD.pending||CLOUD.saving){e.preventDefault();e.returnValue=''}});
// 다른 기기에서 바뀐 내용 반영: 창으로 돌아올 때 확인
window.addEventListener('focus',async()=>{
  if(!CLOUD.uid||CLOUD.pending||CLOUD.saving||$('#modalBg').classList.contains('on'))return;
  const{data}=await SB.from('app_data').select('version').eq('id','main').maybeSingle();
  if(data&&data.version!==CLOUD.version){await fetchData();renderNav();render();toast('다른 기기에서 바뀐 내용을 불러왔어요')}
});

/* ---------- 로그아웃 · 자동 로그아웃 ---------- */
async function logout(){
  if(CLOUD.pending||CLOUD.saving){clearTimeout(CLOUD.timer);await pushData()}
  await SB.auth.signOut();sessionStorage.clear();localStorage.removeItem(LOGIN_AT_KEY);DB=blankDB();CLOUD.uid=null;location.hash='';location.reload();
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
