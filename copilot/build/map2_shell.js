(function(){
  const b=document.createElement('button');b.id='cp-open';b.type='button';b.textContent='مسار Copilot';b.setAttribute('aria-controls','cp');
  const a=document.createElement('aside');a.id='cp';a.dir='rtl';a.lang='ar';a.hidden=true;a.setAttribute('aria-label','Masar Copilot');
  a.innerHTML=`<div class="cp-head"><div><b>مسار Copilot</b><small>الضجيج · الوقود · السكان · مطار جدة</small></div><button id="cp-close" type="button" aria-label="إغلاق">×</button></div>
  <div class="cp-tabs" role="tablist"><button type="button" role="tab" data-t="chat" aria-selected="true">المحادثة</button><button type="button" role="tab" data-t="board" aria-selected="false">النتائج والمختبر <i id="cp-badge" hidden></i></button></div>
  <section id="chat" class="cp-pane" data-p="chat"><div id="log" aria-live="polite"></div><div id="nosample">الشات مع Claude يشتغل في صفحة <a href="https://claude.ai/artifact/XWdA8RxobBZAmcTTZ7CWdW" target="_blank" rel="noopener">Masar Copilot على claude.ai</a>. هنا تشتغل الخريطة ومختبر السيناريو ومقارنة المسارات وسعر القيود في تبويب «النتائج والمختبر».</div><div class="sugg" id="sugg"></div>
   <form id="ask"><textarea id="q" rows="1" placeholder="اسأل عن الضجيج والوقود والمسارات…" aria-label="سؤالك"></textarea><button class="btn" id="send" type="submit">اسأل</button><button class="btn ghost" id="stop" type="button" hidden>إيقاف</button></form></section>
  <div id="board" class="cp-pane" data-p="board" hidden></div>`;
  document.body.append(b,a);
  let unseen=0;
  window.openTab=t=>{a.hidden=false;b.hidden=true;for(const x of a.querySelectorAll('.cp-tabs button'))x.setAttribute('aria-selected',String(x.dataset.t===t));for(const p of a.querySelectorAll('.cp-pane'))p.hidden=p.dataset.p!==t;if(t==='board'){unseen=0;const g=document.getElementById('cp-badge');g.hidden=true}};
  window.cpNotify=()=>{const g=document.getElementById('cp-badge');if(a.querySelector('[data-p="board"]').hidden){unseen++;g.textContent=unseen;g.hidden=false}};
  b.onclick=()=>window.openTab('chat');
  a.querySelector('#cp-close').onclick=()=>{a.hidden=true;b.hidden=false};
  a.querySelector('.cp-tabs').onclick=e=>{const x=e.target.closest('button');if(x)window.openTab(x.dataset.t)};
})();
