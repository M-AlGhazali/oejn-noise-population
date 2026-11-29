(function(){
  let L='en';try{L=JSON.parse(localStorage.getItem('masar.lang'))||'en'}catch(e){}
  const W={en:{open:'Masar Copilot',chat:'Copilot',board:'Board & lab',close:'Close'},ar:{open:'مسار Copilot',chat:'Copilot',board:'النتائج والمختبر',close:'إغلاق'}};
  const IC='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const b=document.createElement('button');b.id='cp-open';b.type='button';b.setAttribute('aria-controls','cp');
  const a=document.createElement('aside');a.id='cp';a.hidden=true;a.setAttribute('aria-label','Masar Copilot');
  a.innerHTML=`<div class="cp-head"><span class="cp-mark">${IC}<path d="M4 19 13 5"/><path d="M9 19l7-11"/><path d="M14 19l5-8"/></svg></span><div class="cp-tt"><b>MASAR <span>· مسار</span></b><small>COPILOT · JEDDAH OEJN</small></div>
   <div class="cp-tabs" role="tablist"><button type="button" role="tab" data-t="chat" aria-selected="true"></button><button type="button" role="tab" data-t="board" aria-selected="false"><span></span><i id="cp-badge" hidden></i></button></div>
   <button id="cp-close" type="button">${IC}<path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
  <div class="cp-pane" data-p="chat" id="chatHost"></div><div class="cp-pane" data-p="board" hidden><div id="board"></div></div>`;
  document.body.append(b,a);
  window.cpRelabel=l=>{L=l;const w=W[L]||W.en;a.dir=L==='ar'?'rtl':'ltr';a.lang=L;b.innerHTML=`${IC}<path d="M4 19 13 5"/><path d="M9 19l7-11"/><path d="M14 19l5-8"/></svg><span>${w.open}</span>`;
    a.querySelector('[data-t=chat]').textContent=w.chat;a.querySelector('[data-t=board] span').textContent=w.board;a.querySelector('#cp-close').setAttribute('aria-label',w.close)};
  window.cpRelabel(L);
  let unseen=0;
  window.openTab=t=>{a.hidden=false;b.hidden=true;for(const x of a.querySelectorAll('.cp-tabs button'))x.setAttribute('aria-selected',String(x.dataset.t===t));for(const p of a.querySelectorAll('.cp-pane'))p.hidden=p.dataset.p!==t;if(t==='board'){unseen=0;document.getElementById('cp-badge').hidden=true}};
  window.cpNotify=()=>{const g=document.getElementById('cp-badge');if(a.querySelector('[data-p="board"]').hidden){unseen++;g.textContent=unseen;g.hidden=false}};
  b.onclick=()=>window.openTab('chat');
  a.querySelector('#cp-close').onclick=()=>{a.hidden=true;b.hidden=false};
  a.querySelector('.cp-tabs').onclick=e=>{const x=e.target.closest('button');if(x)window.openTab(x.dataset.t)};
})();
