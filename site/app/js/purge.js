/* ================= 삭제된 품목 영구 삭제 =================
   삭제된 품목을 목록에서 완전히 지우고, 저장 공간(item-photos)에 있는 그 품목의 사진 파일도 지운다. 되돌릴 수 없다.
   - 사진 파일은 품목이 지워진 것이 서버에 저장된 뒤에만 지운다. 저장이 다른 기기와 부딪혀 품목이 되살아났으면 사진도 그대로 둔다.
   - 중복 정리로 다른 품목이 물려받은 사진처럼 어딘가에서 쓰고 있는 사진은 지우지 않는다.
   - 지울 것은 이 브라우저에 적어 두어, 창이 닫히거나 실패하면 다음에 관리 사이트를 열 때 이어서 한다.
   - 파일을 지우려면 setup/10_사진삭제_설정.sql을 한 번 실행해야 한다. */
function purgeItems(ids){
  const go=new Set(ids),list=DB.trash.items.filter(x=>go.has(x.id)),n=list.length;
  if(!n){toast('이미 지워진 품목이에요');return}
  const gone=new Set(list.map(x=>x.id)),used=DB.orders.filter(o=>o.lines.some(l=>gone.has(l.itemId))).length;
  if(!confirm(`삭제된 품목 ${n}개를 영구 삭제할까요?\n\n${list.slice(0,5).map(x=>'· '+itemLabel(x)).join('\n')}${n>5?`\n· 외 ${n-5}개`:''}\n\n${used?`이 품목으로 입력한 수주 ${used}건의 기록은 그대로 남아요.\n`:''}사진 파일도 함께 지워지고, 되돌리거나 복원할 수 없어요.`))return;
  DB.trash.items=DB.trash.items.filter(x=>!gone.has(x.id));
  bulkLogPut(bulkLog().filter(x=>!gone.has(x.id))); // 폴더째 등록 기록에 남아 있으면 다음에 열 때 되살아난다
  if(!PREVIEW){const q=purgeLog();purgeLogPut({ids:[...q.ids,...gone],paths:[...q.paths,...list.flatMap(x=>x.photos||[])]})}
  closeModal();save();render();toast(`품목 ${n}개를 영구 삭제했어요`);
  purgePhotos();
}

const PURGE_LOG='dbl_photo_purge',PURGE_WAIT=600000;
const purgeLog=()=>{try{const q=JSON.parse(localStorage.getItem(PURGE_LOG));return{ids:q?.ids||[],paths:q?.paths||[]}}catch(e){return{ids:[],paths:[]}}};
const purgeLogPut=q=>{try{q.ids.length||q.paths.length?localStorage.setItem(PURGE_LOG,JSON.stringify(q)):localStorage.removeItem(PURGE_LOG)}catch(e){}};
const photoDir=p=>String(p).split('/')[0];
const photoBase=p=>String(p).replace(/(_[tmsc])?\.jpg$/,''); // 한 사진의 여러 크기를 하나로 본다
const purgeDir=d=>/^[\w-]+$/.test(d)&&d!=='banner'&&d!=='notice';
/* 지금 자료 어딘가에서 쓰고 있는 사진 */
function photosUsed(){
  const items=[...DB.items,...DB.trash.items,...bulkLog()],used=new Set(items.flatMap(i=>i.photos||[]).map(photoBase));
  for(const m of JSON.stringify([DB,bulkLog()]).matchAll(/[\w-]+\/[\w-]+\.jpg/g))used.add(photoBase(m[0]));
  return{used,ids:new Set(items.map(i=>i.id))};
}
/* 서버에 저장된 것과 같은 최신 자료를 갖고 있으면 true */
async function purgeReady(){
  const t=Date.now(),busy=()=>CLOUD.pending||CLOUD.saving||CLOUD.error||CLOUD.stale;
  for(;;){
    while(busy()){if(Date.now()-t>PURGE_WAIT||!CLOUD.uid)return false;await new Promise(r=>setTimeout(r,300))}
    const{data,error}=await SB.from('app_data').select('version').eq('id','main').maybeSingle();
    if(error||!data)return false;
    if(busy())continue;
    if(data.version===CLOUD.version)return true;
    if(!await fetchData())return false;
    if(canRedraw())render();
  }
}
/* 폴더 하나(품목 하나의 사진들)를 정리하고 지운 파일 수를 돌려준다 */
async function purgeFolder(dir,paths,{used,ids}){
  const box=SB.storage.from('item-photos'),mine=new Set(paths.map(photoBase)),names=[];
  for(let offset=0;;offset+=1000){
    const{data,error}=await box.list(dir,{limit:1000,offset,sortBy:{column:'name',order:'asc'}});if(error)throw error;
    names.push(...data.filter(f=>f.id).map(f=>`${dir}/${f.name}`));if(data.length<1000)break;
  }
  // 폴더 주인인 품목이 아직 있으면 영구 삭제한 품목이 쓰던 사진만 지운다(수정 창에서 막 올린 사진일 수 있다)
  const del=names.filter(p=>!used.has(photoBase(p))&&(!ids.has(dir)||mine.has(photoBase(p))));let n=0;
  for(let i=0;i<del.length;i+=500){
    const part=del.slice(i,i+500),{data,error}=await box.remove(part);if(error)throw error;
    n+=data.length;
    if(data.length<part.length)throw Object.assign(new Error('사진 파일을 지울 권한이 없어요'),{setup:!data.length}); // 권한이 없으면 오류 없이 0개를 돌려준다
  }
  return n;
}
let PURGING=null,PURGE_AGAIN=false;
/* 이미 지우는 중이면 끝난 뒤 새로 적힌 것까지 한 번 더 한다 */
function purgePhotos(){
  if(PREVIEW)return;
  if(PURGING){PURGE_AGAIN=true;return PURGING}
  return PURGING=(async()=>{let n=0,bad=null;
    try{do{PURGE_AGAIN=false;const r=await purgeRun();n+=r.n;bad=r.bad}while(PURGE_AGAIN)}catch(e){bad=e}
    PURGING=null;
    if(bad?.setup)toast('품목은 지워졌지만 사진 파일은 아직 남아 있어요. Supabase에서 사진 삭제 설정을 한 번 해 주세요');
    else if(bad)toast('사진 파일을 다 지우지 못했어요. 다음에 관리 사이트를 열 때 이어서 지울게요');
    else if(n)toast(`사진 파일 ${n.toLocaleString('ko-KR')}개를 저장 공간에서 지웠어요`);
  })();
}
async function purgeRun(){
  const q=purgeLog();if(!q.ids.length&&!q.paths.length)return{n:0};
  if(!await purgeReady())return{n:0,bad:new Error('저장을 확인하지 못했어요')};
  const now=photosUsed(),dirs=[...new Set([...q.ids,...q.paths.map(photoDir)])];let n=0,bad=null,next=0;
  await Promise.all([1,2,3,4].map(async()=>{while(next<dirs.length&&!bad){const d=dirs[next++];
    try{if(purgeDir(d)){const k=await purgeFolder(d,q.paths.filter(p=>photoDir(p)===d),now);n+=k}}catch(e){bad=e;return}
    const l=purgeLog();purgeLogPut({ids:l.ids.filter(x=>x!==d),paths:l.paths.filter(p=>photoDir(p)!==d)});
  }}));
  return{n,bad};
}
