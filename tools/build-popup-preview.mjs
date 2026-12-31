/* 관리 사이트의 "공지·팝업" 미리보기를 파일 하나로 만든다: node tools/build-popup-preview.mjs 나올파일.html
   이벤트 그림과 공지는 모두 지어낸 예시다(tools/sample). */
import{readFileSync,writeFileSync}from'node:fs';
const site=new URL('../site/',import.meta.url),read=p=>readFileSync(new URL(p,site),'utf8');
const pic=n=>'data:image/jpeg;base64,'+readFileSync(new URL('sample/'+n,import.meta.url)).toString('base64');
function demo(P){
  const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
  const N=(id,title,x,popup)=>({id,title,body:'',photo:'',from:day(0),to:'',list:'Y',top:'N',pop:popup?'Y':'N',on:'Y',popup:{...popBlank(),...popup},...x});
  DB.settings.shop.notices=[
    N('n4','설 연휴 배송 안내',{body:'설 연휴에는 배송이 하루 이틀 늦어질 수 있어요.',from:day(20)}),
    N('n1','연말연시 휴무 안내',{body:'12월 31일부터 1월 3일까지 쉬어요. 문의는 1월 4일부터 차례로 답해 드려요.',top:'Y'}),
    N('e3','친구 소개 이벤트',{list:'N',to:day(30)},{photo:P[2],link:'ask'}),
    N('e2','겨울 가방 새로 들어왔어요',{list:'N',to:day(13)},{photo:P[1],link:'cat:가방'}),
    N('e1','새해 첫 주문 이벤트',{to:day(6),photo:P[0],body:'새해 첫 주문을 하신 분께 작은 선물을 드려요.'},{photo:P[0],link:'self'})];
  DB.settings.shop.popup={style:'row',hide:'day',order:['e1','e2','e3']};
  DB.items.slice(0,12).forEach(i=>i.pub='Y');
  go('notice');render();
}
let html=read('index.html').replace(/<link rel="stylesheet" href="(app\/[^"]+)">/g,(_,p)=>`<style>${read(p)}</style>`)
  .replace(/<script src="(app\/[^"]+)"><\/script>/g,(_,p)=>`<script>${(p.endsWith('/main.js')?read(p).replace(/^boot\(\);/m,'startPreview();'):read(p)).replace(/<\/script/g,'<\\/script')}</script>`);
html=html.replace('</body>',()=>`<script>(${demo})(${JSON.stringify(['e1.jpg','e2.jpg','e3.jpg'].map(pic))})</script></body>`);
writeFileSync(process.argv[2],html);
