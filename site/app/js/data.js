/* ================= 데이터 ================= */
const KEY='deblanc_db_v1';
const STATUSES=['주문접수','해외발주','해외배송중','통관중','국내입고','발송완료','배송완료','취소'];
const OPEN_STATUSES=['주문접수','해외발주','해외배송중','통관중','국내입고'];
const CHANNELS=['인스타그램','스레드','블로그','지인/기타'];
const PAY=['미입금','예약금','완납'];
const STATUS_DESC={
  '주문접수':'주문이 접수되어 현지 상품 확보를 준비하고 있습니다.',
  '해외발주':'현지에서 상품 확보 및 발주가 진행 중입니다.',
  '해외배송중':'상품이 현지에서 출발하여 국내로 배송 중입니다.',
  '통관중':'상품이 국내에 도착하여 세관 통관 절차를 진행하고 있습니다.',
  '국내입고':'상품이 국내에 입고되어 검수 후 발송 준비 중입니다.',
  '발송완료':'상품이 발송되었습니다.',
  '배송완료':'배송이 완료되었습니다.',
  '취소':'주문이 취소되었습니다.'
};
/* 택배사: 조회 링크 + 스마트택배(스윗트래커) 코드 */
const COURIERS=[
  {name:'CJ대한통운',code:'04',url:'https://trace.cjlogistics.com/next/tracking.html?wblNo={no}'},
  {name:'우체국택배',code:'01',url:'https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1={no}'},
  {name:'한진택배',code:'05',url:'https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2={no}'},
  {name:'롯데택배',code:'08',url:'https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo={no}'},
  {name:'로젠택배',code:'06',url:'https://www.ilogen.com/web/personal/trace/{no}'},
  {name:'경동택배',code:'23',url:'https://kdexp.com/service/delivery/etc/delivery.do?barcode={no}'},
  {name:'대신택배',code:'22',url:'https://www.ds3211.co.kr/freight/internalFreightSearch.ht?billno={no}'},
  {name:'CU편의점택배',code:'46',url:'https://www.cupost.co.kr/postbox/delivery/localResult.cupost?invoice_no={no}'},
  {name:'GS편의점택배',code:'24',url:'https://www.cvsnet.co.kr/invoice/tracking.do?invoice_no={no}'},
  {name:'EMS(국제우편)',code:'12',url:'https://service.epost.go.kr/trace.RetrieveEmsRigiTraceList.comm?POST_CODE={no}'},
  {name:'DHL',code:'13',url:'https://www.dhl.com/kr-ko/home/tracking.html?tracking-id={no}'},
  {name:'FedEx',code:'21',url:'https://www.fedex.com/fedextrack/?trknbr={no}'},
  {name:'UPS',code:'14',url:'https://www.ups.com/track?tracknum={no}'}
];
const DEFAULT_TEMPLATES=[
  {name:'납기 지연 사과',text:`안녕하세요 {고객명}님, DEBLANC입니다.

주문해주신 {품목} 관련하여 안내드립니다.
현재 {진행상황}

처음 안내드린 {원래납기}보다 일정이 늦어지게 되어 정말 죄송합니다.
해외 현지 사정과 통관 일정으로 지연이 발생했으며, 현재 기준 {새납기}까지 받아보실 수 있도록 최선을 다하겠습니다.

진행 상황이 바뀌면 바로 다시 연락드리겠습니다.
기다려주셔서 진심으로 감사드립니다.`},
  {name:'진행 상황 안내',text:`안녕하세요 {고객명}님, DEBLANC입니다.

주문해주신 {품목} 진행 상황 안내드립니다.
현재 {진행상황}

예상 수령일은 {새납기}입니다.
궁금하신 점 있으시면 언제든 편하게 문의 주세요. 감사합니다.`},
  {name:'발송 안내',text:`안녕하세요 {고객명}님, DEBLANC입니다.

기다려주신 {품목} 오늘 발송되었습니다.
택배사: {택배사}
송장번호: {송장번호}

오래 기다려주셔서 감사합니다. 받아보시고 문의사항 있으시면 연락 주세요.`}
];
function blankDB(){return{customers:[],items:[],orders:[],settings:{warnDays:7,autoRegister:true,trackerKey:'',templates:JSON.parse(JSON.stringify(DEFAULT_TEMPLATES)),lastBackup:null}}}
let DB=load();
function normalize(d){const b=blankDB();d.settings=Object.assign(b.settings,d.settings||{});d.customers=d.customers||[];d.items=d.items||[];d.orders=d.orders||[];return d}
function load(){return blankDB()} /* 클라우드 버전: 로그인 후 cloud.js가 채운다 */
function save(){DB.savedAt=new Date().toISOString();cloudSave();renderNav();renderBackupNote()}
