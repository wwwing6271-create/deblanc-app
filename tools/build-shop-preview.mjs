// 고객용 사이트를 예시 자료와 함께 HTML 파일 하나로 만든다: node tools/build-shop-preview.mjs <저장할 파일>
import {readFileSync as r,writeFileSync as w} from 'node:fs';
const root=new URL('../',import.meta.url),f=p=>r(new URL(p,root),'utf8');
const js=p=>()=>`<script>\n${f(p)}</script>`;
let h=f('shop/site/index.html')
 .replace('<title>DEBLANC</title>','<title>DEBLANC 고객용 사이트</title>\n<meta name="claude:search" content="명품 구매대행 고객이 쓰는 사이트의 미리보기. 물품 찾기에서 제품을 검색하고, 내 주문 조회에서 이름과 휴대전화번호로 배송과 통관 상태를 확인한다. 아이보리, 차콜, 샴페인 골드 톤. 모두 예시 데이터.">')
 .replace('<link rel="stylesheet" href="app/style.css">',()=>`<style>\n${f('shop/site/app/style.css')}</style>`)
 .replace('<body>','<body>\n<div class="pv">미리보기 · 제품과 주문은 모두 예시예요</div>')
 .replace('<script src="app/config.js"></script>',js('shop/site/app/config.js'))
 .replace('<script src="app/early.js"></script>',()=>'<script>window.NO_EARLY=1</script>\n'+js('shop/site/app/early.js')()+'\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500&family=Noto+Serif+KR:wght@400;500&display=swap">\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">')
 .replace('<script src="app/art.js"></script>',()=>js('shop/site/app/art.js')()+'\n'+js('tools/shop-sample.js')())
 .replace('<script src="app/brands.js"></script>',js('shop/site/app/brands.js'))
 .replace('<script src="app/banner.js"></script>',js('shop/site/app/banner.js'))
 .replace('<script src="app/best.js"></script>',js('shop/site/app/best.js'))
 .replace('<script src="app/rich.js"></script>',js('shop/site/app/rich.js'))
 .replace('<script src="app/notice.js"></script>',js('shop/site/app/notice.js'))
 .replace('<script src="app/shop.js"></script>',js('shop/site/app/shop.js'));
// 사진은 파일 안에 넣는다
const data=p=>`data:image/jpeg;base64,${r(new URL(p,root)).toString('base64')}`;
h=h.replace(/(?:app\/)?(img\/(?:b\dm?|order)\.jpg)/g,(_,p)=>data('shop/site/app/'+p)).replace(/sample\/(p\d\.jpg)/g,(_,p)=>data('tools/sample/'+p));
w(process.argv[2],h);
