/* 관리 사이트의 "AI 베스트 추천" 미리보기를 파일 하나로 만든다: node tools/build-bestai-preview.mjs 나올파일.html
   품목, 수주, 문의, 하트, 유행은 모두 지어낸 예시이고 사진은 직접 만든 가방 그림이다(tools/sample). */
import{readFileSync,writeFileSync}from'node:fs';
const site=new URL('../site/',import.meta.url),read=p=>readFileSync(new URL(p,site),'utf8');
const pic=n=>'data:image/jpeg;base64,'+readFileSync(new URL(`sample/p${n}.jpg`,import.meta.url)).toString('base64');
function demo(P){
  DB.items.forEach((i,k)=>{i.photos=[P[k%8]];i.pub='Y'});
  const names=['플랩백 스몰','플랩백 미디움','탑핸들 백','체인 숄더백','미니 크로스백','호보백','버킷백','쇼퍼 토트','클러치','베니티 백','반지갑','카드지갑'];
  ['CHANEL','DIOR','CELINE'].forEach((brand,b)=>names.forEach((name,k)=>{
    for(let o=0;o<(k===0?3:1);o++)DB.items.push({id:`ba${b}_${k}_${o}`,name,brand,category:k>9?'지갑':'가방',cost:400000+k*90000,supplier:'파리 바이어 A',memo:'',auto:false,sample:true,createdAt:'2026-12-0'+(k%9+1),pub:k===4||k===7?'N':'Y',best:k===9||k===2?'Y':'N',photos:[P[(k+b*3+o*2)%8]]})}));
  const os=DB.orders.filter(o=>!isCancel(o)).slice(-45),ids=DB.items.filter(i=>/^ba/.test(i.id));
  os.forEach((o,x)=>{const it=ids[(x*x*3+x)%ids.length];o.lines=[{itemId:it.id,brand:it.brand,name:it.name,qty:1,cost:it.cost,price:it.cost*1.3,supplier:it.supplier}]});
  SI.brand='CHANEL';go('items');SI.brand='CHANEL';SI.asked=true;render();baModal();
}
let html=read('index.html').replace(/<link rel="stylesheet" href="(app\/[^"]+)">/g,(_,p)=>`<style>${read(p)}</style>`)
  .replace(/<script src="(app\/[^"]+)"><\/script>/g,(_,p)=>`<script>${(p.endsWith('/main.js')?read(p).replace(/^boot\(\);/m,'startPreview();'):read(p)).replace(/<\/script/g,'<\\/script')}</script>`);
html=html.replace('</body>',()=>`<script>(${demo})(${JSON.stringify([1,2,3,4,5,6,7,8].map(pic))})</script></body>`);
writeFileSync(process.argv[2],html);
