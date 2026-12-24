/* ================= 꾸민 글 =================
   공지 본문을 저장하고 보여줄 때 쓰는 규칙. 이 파일은 관리 사이트의 site/app/js/rich.js와 고객용 사이트의 shop/site/app/rich.js가 같아야 한다.
   - 꾸민 글은 맨 앞에 RICH_MARK를 붙여 저장한다. 표시가 없으면 예전 방식의 그냥 글이다.
   - cleanRich는 받은 글을 그대로 쓰지 않고, 아래에 정한 태그만으로 새로 만든다. 스크립트나 모르는 태그·속성은 남을 수 없다.
     남는 것: 문단, 제목(h3)·소제목(h4), 목록, 구분선, 줄바꿈, 굵게·기울임·밑줄·취소선, 정한 글자색, 링크(https, 전화, 메일), 보관함 이미지
   - 이미지는 주소가 아니라 보관함 경로(data-p)로만 저장하고, 보여줄 때 src 함수로 주소를 만든다. */
const RICH_MARK='<!--rich-->';
const RICH_COLORS={'#7d6238':'골드','#9b3b32':'빨강'};
const isRich=s=>String(s||'').startsWith(RICH_MARK);
const RICH_IMG=/^(notice\/[0-9A-Za-z_-]+\.jpg|data:image\/jpeg;base64,[0-9A-Za-z+/=]+)$/; // data:는 미리보기에서만 쓴다
const richDoc=s=>new DOMParser().parseFromString(String(s||'').replace(RICH_MARK,''),'text/html'); // 화면에 붙지 않아 코드가 실행되거나 사진을 받지 않는다
function richColor(v){
  const m=String(v||'').match(/^rgba?\((\d+), ?(\d+), ?(\d+)/),h=m?'#'+m.slice(1,4).map(x=>(+x).toString(16).padStart(2,'0')).join(''):String(v||'').toLowerCase();
  return RICH_COLORS[h]?h:'';
}
function richLink(v){v=String(v||'').trim();try{return/^(https?|mailto|tel):$/.test(new URL(v).protocol)?v:''}catch(e){return''}}
const RICH_BLOCK=/^(P|DIV|H[1-6]|BLOCKQUOTE|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|NAV|FIGURE|FIGCAPTION|TABLE|TBODY|THEAD|TFOOT|TR|PRE|DL|DT|DD|ADDRESS|CENTER|FORM|FIELDSET|DETAILS|SUMMARY)$/;
const RICH_DROP=/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|IFRAME|OBJECT|EMBED|SVG|MATH|HEAD|TITLE|META|LINK|TEXTAREA|SELECT|INPUT|BUTTON|VIDEO|AUDIO|CANVAS)$/;
/* src를 주면 보여줄 글(이미지 주소 포함), 안 주면 저장할 글 */
function cleanRich(html,src){
  const from=richDoc(html).body,doc=document.implementation.createHTMLDocument(''),out=doc.createElement('div');
  let cur=null,list=null;
  const open=(tag,align)=>{cur=doc.createElement(tag);if(align)cur.style.textAlign=align;(list||out).append(cur)};
  const put=(n,m)=>{ // 꾸밈을 겹쳐서 넣는다
    if(!cur)open(list?'li':m.tag||'p',list?'':m.align);
    const wrap=(t,f)=>{const e=doc.createElement(t);f?.(e);e.append(n);n=e};
    if(n.nodeType===3){
      if(m.color)wrap('span',e=>e.style.color=m.color);
      if(m.s)wrap('s');if(m.u)wrap('u');if(m.i)wrap('i');if(m.b&&!m.tag)wrap('b');
      if(m.href)wrap('a',e=>{e.setAttribute('href',m.href);e.setAttribute('target','_blank');e.setAttribute('rel','noopener')});
    }
    cur.append(n);
  };
  const walk=(node,m)=>{for(const c of node.childNodes){
    if(c.nodeType===3){
      const t=c.data.replace(/[ \t\r\n]+/g,' ').replace(/(\S)\u00a0(?=\S)/g,'$1 ');
      if(t.trim()||t.includes('\u00a0')||(t&&cur?.childNodes.length))put(doc.createTextNode(t),m);
      continue;
    }
    if(c.nodeType!==1)continue;
    const T=c.tagName.toUpperCase();if(RICH_DROP.test(T))continue;
    if(T==='BR'){put(doc.createElement('br'),m);continue}
    if(T==='HR'){cur=null;if(!list)out.append(doc.createElement('hr'));continue}
    if(T==='IMG'){
      const p=c.getAttribute('data-p')||'';if(!RICH_IMG.test(p))continue;
      const i=doc.createElement('img');i.setAttribute('data-p',p);i.setAttribute('alt',(c.getAttribute('alt')||'').slice(0,100));
      const w=c.getAttribute('data-w');if(w==='40'||w==='70')i.setAttribute('data-w',w);
      if(src){i.setAttribute('src',src(p));i.setAttribute('loading','lazy')}
      put(i,m);continue;
    }
    const st=c.style,n={...m};
    if(st){
      const w=st.fontWeight;if(w)n.b=w==='bold'||w==='bolder'||+w>=600;else if(/^(B|STRONG)$/.test(T))n.b=true;
      if(st.fontStyle)n.i=st.fontStyle==='italic';else if(/^(I|EM)$/.test(T))n.i=true;
      const d=`${st.textDecoration} ${st.textDecorationLine}`;
      if(T==='U'||T==='INS'||/underline/.test(d))n.u=true;if(/^(S|STRIKE|DEL)$/.test(T)||/line-through/.test(d))n.s=true;
      const k=st.color||(T==='FONT'&&c.getAttribute('color'));if(k)n.color=richColor(k);
    }
    if(T==='A'){n.href=richLink(c.getAttribute('href'));if(n.href)n.u=false}
    if(T==='UL'||T==='OL'){const was=list;cur=null;if(!list){list=doc.createElement(T.toLowerCase());out.append(list)}walk(c,{...n,tag:''});cur=null;list=was;continue}
    if(T==='LI'&&list){cur=null;walk(c,n);cur=null;continue}
    if(RICH_BLOCK.test(T)||T==='LI'){
      const a=st?.textAlign||c.getAttribute('align')||(T==='CENTER'?'center':'');if(a)n.align=/^(center|right)$/.test(a)?a:'';
      const h=/^H([1-6])$/.exec(T);if(h){n.tag=+h[1]<4?'h3':'h4';n.b=false}
      if(!(list&&cur&&!cur.childNodes.length))cur=null;
      walk(c,n);cur=null;continue;
    }
    walk(c,n);
    if(/^T[DH]$/.test(T)&&cur&&c.nextElementSibling)cur.append(' '); // 표는 한 줄씩 글로 바꾼다
  }};
  walk(from,{});
  const blank=e=>!e.querySelector('img')&&!e.textContent.trim();
  out.querySelectorAll('li').forEach(e=>{if(blank(e))e.remove()});out.querySelectorAll('ul,ol').forEach(e=>{if(!e.children.length)e.remove()});
  out.querySelectorAll('p,h3,h4').forEach(e=>{if(!blank(e))return;if(e.querySelector('br')){const p=doc.createElement('p');p.append(doc.createElement('br'));e.replaceWith(p)}else e.remove()});
  while(out.lastElementChild&&out.lastElementChild.tagName==='P'&&blank(out.lastElementChild))out.lastElementChild.remove();
  return out.innerHTML;
}
/* 목록에 보일 글자만 */
function richText(s){
  if(!isRich(s))return String(s||'');
  const b=richDoc(s).body;b.querySelectorAll('p,h3,h4,li,br').forEach(e=>e.after(' '));return b.textContent.replace(/\s+/g,' ').trim();
}
/* 본문의 첫 이미지. 대표 이미지가 없을 때 목록에 쓴다 */
function richFirst(s){if(!isRich(s))return'';const p=richDoc(s).querySelector('img[data-p]')?.getAttribute('data-p')||'';return RICH_IMG.test(p)?p:''}
