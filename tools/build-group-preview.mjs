/* 관리 사이트의 "같은 상품 묶기" 미리보기를 파일 하나로 만든다: node tools/build-group-preview.mjs 나올파일.html
   사진은 옵션이 구별되게 색만 바꿔 그린 가방 그림이고, 자료는 모두 지어낸 예시다. */
import{readFileSync,writeFileSync}from'node:fs';
const site=new URL('../site/',import.meta.url),read=p=>readFileSync(new URL(p,site),'utf8');
function demo(){
  const bag=(body,strap,metal,kind)=>{const t=kind==='quilt'?`<path d="M60 170L240 330M60 230L180 335M120 160L240 270M240 170L60 330M240 230L120 335M180 160L60 270" stroke="#000" stroke-opacity=".18" stroke-width="2"/>`:kind==='grain'?`<g fill="#000" fill-opacity=".13">${Array.from({length:150},(_,i)=>`<circle cx="${64+i*37%174}" cy="${164+i*53%170}" r="2"/>`).join('')}</g>`:'';
    return'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 375"><rect width="300" height="375" fill="#efebe4"/><ellipse cx="150" cy="345" rx="110" ry="9" fill="#000" fill-opacity=".1"/><path d="M85 165C85 40 215 40 215 165" fill="none" stroke="${strap}" stroke-width="9"/><rect x="52" y="155" width="196" height="185" rx="14" fill="${body}"/>${t}<path d="M52 169a14 14 0 0 1 14-14h168a14 14 0 0 1 14 14v58q-98 46-196 0z" fill="${body}"/><path d="M52 227q98 46 196 0" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="2.5"/><rect x="134" y="232" width="32" height="24" rx="4" fill="${metal}"/></svg>`)};
  const gold='#c9a765',silver='#c3c6c9';
  const add=(brand,name,supplier,rows)=>rows.forEach(([cost,body,strap,metal,kind,opt],i)=>DB.items.push({id:'demo'+DB.items.length,name,brand,category:'가방',cost,supplier,memo:'',auto:false,sample:true,createdAt:'2026-12-2'+i%8,opt:opt||'',photos:[bag(body,strap,metal,kind)]}));
  add('CHANEL','플랩백 스몰','파리 바이어 A',[[850000,'#26241f','#26241f',gold,'quilt','블랙 골드장식'],[850000,'#2b2b2d','#2b2b2d',silver,'grain','블랙 은장식'],[850000,'#d8c4a4','#d8c4a4',gold,'quilt','베이지'],[850000,'#f4f0e8','#f4f0e8',gold,'grain'],[850000,'#7d2630','#7d2630',gold,'quilt'],[850000,'#2f3f5c','#2f3f5c',silver,'grain'],[850000,'#dba9ad','#dba9ad',gold,'quilt'],[850000,'#7b7a75','#7b7a75',silver,'grain']]);
  add('DIOR','레더 토트백','국내 수입처 C',[[210000,'#1f1f21','#6b4a2e',gold,''],[225000,'#8a5a35','#4c3220',gold,'grain'],[240000,'#cbb491','#8a5a35',gold,'']]);
  add('CELINE','미니 숄더백','파리 바이어 A',[[430000,'#5b3a26','#5b3a26',gold,''],[430000,'#c9beab','#5b3a26',gold,''],[430000,'#3d4a3b','#3d4a3b',gold,'grain'],[430000,'#1d1c1a','#1d1c1a',gold,'']]);
  /* 중복 예시: 사진은 실제로 다시 올린 것처럼 크기와 화질을 다르게 저장한다 */
  const again=(from,o)=>{const it={...from,id:'demo'+DB.items.length,photos:[...from.photos],opt:'',...o};DB.items.push(it);return it};
  const jpg=(p,w,q)=>{const im=new Image();return new Promise(r=>{im.onload=()=>{const c=document.createElement('canvas');c.width=w;c.height=Math.round(w*1.25);c.getContext('2d').drawImage(im,0,0,c.width,c.height);r(c.toDataURL('image/jpeg',q))};im.src=p})};
  const F=DB.items.filter(i=>i.name==='플랩백 스몰'),T=DB.items.filter(i=>i.name==='레더 토트백'),M=DB.items.filter(i=>i.name==='미니 숄더백');
  F[0].photos.push(F[1].photos[0]);
  T[0].photos.push(T[1].photos[0],T[2].photos[0]);
  const dups=[again(F[0],{createdAt:'2026-12-27'}),again(F[2],{name:'플랩백 스몰 (2)',createdAt:'2026-12-27'}),again(M[1],{createdAt:'2026-12-27',cost:455000}),again(T[0],{createdAt:'2026-12-27',photos:[T[0].photos[0],M[2].photos[0]]})];
  /* 다시 올리면서 17장 중 2장만 달라진 품목 */
  const shot=(c,n)=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 375"><rect width="300" height="375" fill="#e9e4dc"/><rect x="${20+n*37%130}" y="${30+n*53%190}" width="${110+n*17%60}" height="120" rx="12" fill="${c}"/><circle cx="${60+n*61%190}" cy="${60+n*43%260}" r="22" fill="#c9a765"/></svg>`);
  const seventeen=[bag('#3b2f52','#3b2f52',gold,'quilt'),...Array.from({length:16},(_,n)=>shot('#3b2f52',n))];
  add('LOEWE','퍼즐 크로스백','파리 바이어 A',[[620000,'#3b2f52','#3b2f52',gold,'quilt']]);const Z=DB.items.at(-1);Z.photos=seventeen;
  dups.push(again(Z,{createdAt:'2026-12-27',photos:[...seventeen.slice(0,15),shot('#3b2f52',40),shot('#3b2f52',41)]}));
  /* 이름이 살짝 다른 중복, 상세 사진 한 장만 함께 쓰는 다른 색 */
  add('PRADA','리에디션 호보백','밀라노 바이어 B',[[510000,'#4b5d52','#4b5d52',silver,'']]);const R=DB.items.at(-1);R.photos=[...R.photos,...[20,21,22,23].map(n=>shot('#4b5d52',n))];
  dups.push(again(R,{name:'리에디션 호보 백 미니',createdAt:'2026-12-27',photos:[...R.photos]}));
  add('PRADA','리에디션 호보백 로즈','밀라노 바이어 B',[[510000,'#c98f95','#c98f95',silver,'']]);const Q=DB.items.at(-1);Q.photos=[...Q.photos,...[20,21,22].map(n=>shot('#c98f95',n)),R.photos[4]];
  dups.forEach(d=>Promise.all(d.photos.map(p=>jpg(p,900,.7))).then(a=>{d.photos=a;if(TAB==='items'&&!$('#modalBg').classList.contains('on'))render()}));
  const old=F,os=DB.orders.filter(o=>!isCancel(o)).slice(-9);
  os.slice(0,4).forEach((o,i)=>{const it=old[[0,2,0,4][i]];o.lines=[{itemId:it.id,brand:it.brand,name:it.name,qty:1,cost:it.cost,price:1190000,supplier:it.supplier}]});
  os.slice(4,6).forEach(o=>{o.lines=[{brand:'CHANEL',name:'플랩백 스몰',qty:1,cost:850000,price:1190000,supplier:'파리 바이어 A'}]});
  go('items');SI.asked=true;SI.name='백';render();
}
let html=read('index.html').replace(/<link rel="stylesheet" href="(app\/[^"]+)">/g,(_,p)=>`<style>${read(p)}</style>`)
  .replace(/<script src="(app\/[^"]+)"><\/script>/g,(_,p)=>`<script>${(p.endsWith('/config.js')?read(p):p.endsWith('/main.js')?read(p).replace(/^boot\(\);/m,'startPreview();'):read(p)).replace(/<\/script/g,'<\\/script')}</script>`);
html=html.replace('</body>',()=>`<script>(${demo})()</script></body>`);
writeFileSync(process.argv[2],html);
