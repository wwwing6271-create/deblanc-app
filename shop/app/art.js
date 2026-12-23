/* 그림: 사진이 없을 때의 자리 그림, 첫 화면 진열대, 배송 여정 */
const D='rgba(20,14,8,.17)',L='rgba(255,255,255,.38)',G='#b8975f';
const SH={
flap:c=>`<path d="M58 92C58 22 142 22 142 92" fill="none" stroke="${G}" stroke-width="4" stroke-dasharray="7 3"/><path d="M38 88h124q6 0 7 6l5 70q0 8-8 8H34q-8 0-8-8l5-70q1-6 7-6z" fill="${c}"/><path d="M130 88h32q6 0 7 6l5 70q0 8-8 8h-36z" fill="${D}"/><path d="M38 88h124q6 0 6 6l1 20q-4 22-30 24H61q-26-2-30-24l1-20q0-6 6-6z" fill="${c}"/><path d="M31 114q4 22 30 24h78q26-2 30-24" fill="none" stroke="${D}" stroke-width="4"/><path d="M38 90h122" stroke="${L}" stroke-width="2"/><rect x="90" y="128" width="20" height="16" rx="3" fill="${G}"/><path d="M92 131h16" stroke="#e8d5ae" stroke-width="2"/>`,
tote:c=>`<path d="M68 82V58q0-26 32-26t32 26v24" fill="none" stroke="${c}" stroke-width="8"/><path d="M68 82V58q0-26 32-26" fill="none" stroke="${L}" stroke-width="2"/><path d="M34 78h132l12 88q0 6-7 6H29q-7 0-7-6z" fill="${c}"/><path d="M138 78h28l12 88q0 6-7 6h-31z" fill="${D}"/><path d="M34 80h131" stroke="${L}" stroke-width="2"/><path d="M34 92h132" stroke="${D}" stroke-width="2"/><rect x="86" y="84" width="28" height="26" rx="2" fill="${D}"/><circle cx="100" cy="103" r="4" fill="${G}"/>`,
hobo:c=>`<path d="M40 106C48 20 152 20 160 106" fill="none" stroke="${c}" stroke-width="11"/><path d="M42 98C54 28 126 24 148 68" fill="none" stroke="${L}" stroke-width="2"/><path d="M32 100q68 34 136 0 18 72-20 72H52q-38 0-20-72z" fill="${c}"/><path d="M168 100q18 72-20 72h-30q34-14 34-65z" fill="${D}"/><path d="M34 102q66 32 132 0" fill="none" stroke="${L}" stroke-width="2"/><circle cx="40" cy="103" r="6" fill="${G}"/><circle cx="160" cy="103" r="6" fill="${G}"/>`,
wallet:c=>`<rect x="36" y="80" width="128" height="92" rx="7" fill="${c}"/><path d="M130 80h27q7 0 7 7v78q0 7-7 7h-27z" fill="${D}"/><path d="M36 87q0-7 7-7h114q7 0 7 7v24l-64 24-64-24z" fill="${c}"/><path d="M36 111l64 24 64-24" fill="none" stroke="${D}" stroke-width="4"/><path d="M42 82h116" stroke="${L}" stroke-width="2"/><circle cx="100" cy="127" r="6" fill="${G}"/>`,
shoe:c=>`<path d="M22 116q24 8 40-6 12 26 48 30 48 4 66 18 6 6 2 14H24q-6-26-2-56z" fill="${c}"/><path d="M24 172q-2-10-2-18 60 10 156 8 1 5 0 10z" fill="#4a3a2b"/><path d="M62 110q12 26 48 30l-16 14q-32-8-44-36z" fill="${D}"/><path d="M84 132l18-10 16 18-20 10z" fill="${c}"/><path d="M88 133l14-7 11 13" fill="none" stroke="${G}" stroke-width="4"/><path d="M118 143q42 4 56 15" fill="none" stroke="${L}" stroke-width="2"/>`,
scarf:c=>`<path d="M30 92l70-34 70 34-70 40z" fill="${c}"/><path d="M30 92l70 40v40L30 130z" fill="${c}"/><path d="M170 92l-70 40v40l70-42z" fill="${c}"/><path d="M170 92l-70 40v40l70-42z" fill="${D}"/><path d="M48 92l52-25 52 25-52 30z" fill="none" stroke="#f3e8d2" stroke-width="3"/><path d="M30 105l70 40 70-40M30 118l70 40 70-41" fill="none" stroke="${D}" stroke-width="3"/><circle cx="100" cy="94" r="11" fill="#f3e8d2"/><circle cx="100" cy="94" r="5" fill="${G}"/>`,
pack:c=>`<path d="M84 46q0-18 16-18t16 18" fill="none" stroke="${c}" stroke-width="7"/><path d="M48 80q0-38 52-38t52 38v84q0 8-8 8H56q-8 0-8-8z" fill="${c}"/><path d="M124 45q28 8 28 35v84q0 8-8 8h-20z" fill="${D}"/><path d="M51 74q4-28 44-30" fill="none" stroke="${L}" stroke-width="2"/><rect x="62" y="112" width="76" height="48" rx="6" fill="${c}" stroke="${D}" stroke-width="4"/><path d="M50 86h100" stroke="${D}" stroke-width="4"/><rect x="92" y="106" width="16" height="12" rx="2" fill="${G}"/>`
};
const art=(k,c,a='')=>`<svg viewBox="0 0 200 200" aria-hidden="true" ${a}><path d="M20 172h172l-26 9H34z" fill="rgba(60,44,24,.16)"/>${SH[k](c)}</svg>`;
const stillArt=()=>`<svg viewBox="0 0 640 430" role="img" aria-label="가방과 스카프, 지갑이 놓인 진열대 그림"><path d="M150 430V190a170 170 0 0 1 340 0v240z" fill="#d8ccb9"/><path d="M440 78a170 170 0 0 1 50 112v240h-50z" fill="#cbbda6"/>
<rect x="30" y="300" width="190" height="130" fill="#f4eee4"/><rect x="180" y="300" width="40" height="130" fill="#d3c6b1"/><rect x="200" y="250" width="250" height="180" fill="#faf6ef"/><rect x="396" y="250" width="54" height="180" fill="#ddd1bd"/><rect x="430" y="330" width="190" height="100" fill="#f0e8db"/><rect x="580" y="330" width="40" height="100" fill="#cfc1aa"/>
${art('scarf','#b4552f','x="40" y="155" width="168" height="168"')}${art('flap','#2d2a28','x="205" y="35" width="250" height="250"')}${art('wallet','#c09a66','x="445" y="195" width="156" height="156"')}</svg>`;

const LEG1='M70 196C150 20 300 20 384 196',LEG2='M384 196C430 96 528 96 574 196';
/* 진행 단계 → [구간, 구간 안의 위치] */
const POS=[[1,0],[1,.1],[1,.52],[1,1],[2,.22],[2,.58],[2,1]];
const mk=d=>{const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);return p};
const M1=mk(LEG1),M2=mk(LEG2);
const lens=[M1.getTotalLength(),M2.getTotalLength()];
const LEG0='M70 196C180 20 464 20 574 196',M0=mk(LEG0),len0=M0.getTotalLength();
const POS0=[0,.08,.08,.12,.16,.56,1];
/* 국내배송: 세관 없이 한 번에 */
function scene(st,dom){
 const[g,t]=dom?[1,POS0[st]]:POS[st],p=dom?M0.getPointAtLength(len0*t):(g===1?M1:M2).getPointAtLength(lens[g-1]*t),d1=g===1?t:1,d2=g===2?t:0;
 const leg=(d,len,f)=>`<path d="${d}" fill="none" stroke="#9c8f7c" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/>${f?`<path d="${d}" fill="none" stroke="#a07c45" stroke-width="4" stroke-linecap="round" stroke-dasharray="${len*f} ${len*2}"/>`:''}`;
 return `<svg viewBox="0 26 640 220" role="img" aria-label="${dom?'DEBLANC에서':'현지에서 세관을 거쳐'} 고객님께 가는 길. 지금 ${STEP[st]} 단계">
 <path d="M0 226Q110 150 230 204T470 196T640 226z" fill="#ded3c1"/><path d="M-2000 226h4640v20H-2000z" fill="#cfc1aa"/>
 <g><rect x="30" y="162" width="80" height="64" fill="#f6f1e8"/><rect x="88" y="162" width="22" height="64" fill="#dfd4c2"/><path d="M24 162h92l-7-15H31z" fill="#7a4b34"/><path d="M38 226v-34a11 11 0 0 1 22 0v34z" fill="#4b4037"/><rect x="66" y="184" width="18" height="24" fill="#c7b594"/></g>
 ${dom?'':`<g><path d="M326 176l58-26 58 26z" fill="#3d3933"/><rect x="332" y="176" width="104" height="50" fill="#f6f1e8"/><rect x="410" y="176" width="26" height="50" fill="#dfd4c2"/><path d="M344 226v-36h12v36zM366 226v-36h12v36zM388 226v-36h12v36z" fill="#b5a58a"/></g>`}
 <g><path d="M528 180l46-34 46 34z" fill="#a4552f"/><path d="M574 146l46 34h-22z" fill="rgba(20,14,8,.2)"/><rect x="537" y="180" width="74" height="46" fill="#f6f1e8"/><rect x="592" y="180" width="19" height="46" fill="#dfd4c2"/><rect x="564" y="194" width="18" height="32" fill="#4b4037"/><rect x="544" y="192" width="13" height="13" fill="#d9b36c"/></g>
 ${dom?leg(LEG0,len0,t):leg(LEG1,lens[0],d1)+leg(LEG2,lens[1],d2)}
 <g transform="translate(${p.x} ${p.y-6})"><circle r="29" fill="#fffdf9"/><circle r="29" fill="none" stroke="#a07c45" stroke-width="2"/><rect x="-14" y="-8" width="28" height="21" fill="#2b2926"/><rect x="6" y="-8" width="8" height="21" fill="#171513"/><rect x="-16" y="-12" width="32" height="7" fill="#3d3933"/><path d="M-2.500-12h5v25h-5z" fill="#cdb083"/><path d="M0-12C-12-22-14-10 0-12 14-10 12-22 0-12z" fill="#cdb083"/></g></svg>`}
const STEP=['주문접수','현지 상품 확보','해외배송','통관','국내입고','발송','배송완료'];
