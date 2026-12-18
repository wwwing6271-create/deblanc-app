/* ================= 시작 ================= */
$('#modalBg').addEventListener('mousedown',e=>{if(e.target.id==='modalBg')closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});
window.addEventListener('hashchange',()=>{const t=location.hash.slice(1);if(t&&t!==TAB){TAB=t;renderNav();render()}});
boot();
