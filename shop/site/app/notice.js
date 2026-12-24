/* 공지사항: 관리 사이트에서 올린 공지를 목록과 한 건씩 보여주고, 중요한 공지는 맨 위 한 줄에도 보인다.
   보이는 공지가 없거나 서버 설정 전이면 메뉴와 맨 위 한 줄을 보이지 않는다. */
function notices({el,strip,menu,load,photo,esc,ico}){
  let list=null,failed=false,closed=[];
  try{closed=JSON.parse(localStorage.getItem('dbl_notice'))||[]}catch(e){}
  if(!Array.isArray(closed))closed=[];
  const key=n=>n.id+'|'+n.title; // 제목을 고치면 닫았던 고객에게도 다시 보인다
  const href=n=>'#notice/'+encodeURIComponent(n.id),day=s=>String(s||'').replace(/-/g,'.');
  const id=()=>{try{return decodeURIComponent(location.hash.split('/')[1]||'')}catch(e){return''}};
  function top(){
    const n=(list||[]).find(x=>x.top&&!closed.includes(key(x)));strip.hidden=!n;
    strip.innerHTML=n?`<div class="wrap"><a href="${esc(href(n))}"><b>공지</b><span>${esc(n.title)}</span></a><button id="ntClose" aria-label="이 공지 닫기">${ico('M6 6l12 12M18 6L6 18')}</button></div>`:'';
  }
  function draw(){
    const n=(list||[]).find(x=>x.id===id());
    if(n){el.innerHTML=`<article class="wrap nt"><p class="fine">${esc(day(n.date))}</p><h1>${esc(n.title)}</h1>${n.photo?`<img src="${esc(photo(n.photo))}" alt="${n.body?'':esc(n.title)}">`:''}${isRich(n.body)?`<div class="rt">${cleanRich(n.body,photo)}</div>`:n.body?`<p class="tx">${esc(n.body)}</p>`:''}<a class="more" href="#notice">공지 목록 보기</a></article>`;return}
    el.innerHTML=`<div class="wrap nts"><h1>공지사항</h1>${list?.length?`<ul>${list.map(x=>[x,x.photo||richFirst(x.body),richText(x.body)]).map(([x,pic,text])=>`<li><a href="${esc(href(x))}"${pic?'':' class="no"'}>${pic?`<img src="${esc(photo(pic))}" alt="" loading="lazy">`:''}<span><b>${esc(x.title)}</b>${text?`<span class="ex">${esc(text)}</span>`:''}<time>${esc(day(x.date))}</time></span></a></li>`).join('')}</ul>`
      :`<p class="none">${list?'지금은 올라온 공지가 없어요.':failed?'공지를 불러오지 못했어요. 잠시 후 다시 열어 주세요.':'공지를 불러오는 중이에요.'}</p>`}</div>`;
  }
  strip.addEventListener('click',e=>{
    if(!e.target.closest('#ntClose'))return;
    const n=list.find(x=>x.top&&!closed.includes(key(x)));closed=[...closed,key(n)].slice(-50);
    try{localStorage.setItem('dbl_notice',JSON.stringify(closed))}catch(e){}
    top();
  });
  load().then(r=>{list=Array.isArray(r)?r:[]},()=>{failed=true}).then(()=>{menu.hidden=!list?.length;top();draw()});
  draw();
  return draw;
}
