/* ============ 3D adapter: the Copilot draws on Map 2's three.js scene ============ */
// Scene frame of Map 2: x = km east of data.origin.utm, z = km south of it (see map-2/noise-layer.mjs).
const M={layer:'lden',grid:null,routes:[],foot:[],hiDist:[],labels:[],scenario:null,useScenario:false,cat:null};
let OV=null;
const NOXR=[[244,235,199],[236,190,120],[214,128,72],[163,72,96],[96,42,110]];
function noxAt(k){const x=k*(NOXR.length-1),i=Math.min(NOXR.length-2,Math.floor(x)),f=x-i;return NOXR[i].map((a,j)=>Math.round(a+(NOXR[i+1][j]-a)*f))}
function gridColor(layer,v){if(layer==='nox'){if(!(v>=0.1))return null;const k=Math.min(1,(Math.log10(v)+1)/3);return [...noxAt(k),Math.min(215,60+k*170)]}if(!isFinite(v)||Math.abs(v)<0.3)return null;const k=Math.min(1,Math.abs(v)/4);return v<0?[26,138,74,60+k*170]:[214,38,28,60+k*170]}
function ov(){
  const T=window.map2&&window.map2.three;if(!T||!D.pop)return null;if(OV)return OV;
  const {THREE,scene,origin}=T,dx=(D.pop.arp_utm[0]-origin[0])/1000,dy=(D.pop.arp_utm[1]-origin[1])/1000,S=(x,y)=>[x+dx,-(y+dy)];
  const n=D.n,hw=D.pop.half_width_km+D.pop.spacing_km/2,cvs=document.createElement('canvas');cvs.width=n;cvs.height=n;
  const tex=new THREE.CanvasTexture(cvs);tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=THREE.LinearFilter;
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(2*hw,2*hw),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
  const [cx,cz]=S(0,0);plane.rotation.x=-Math.PI/2;plane.position.set(cx,0.034,cz);plane.renderOrder=-1;plane.visible=false;scene.add(plane);
  const lines=new THREE.Group();lines.renderOrder=5;scene.add(lines);
  return (OV={THREE,S,cvs,tex,plane,lines});
}
function paintDiff(o,layer,arr){const n=D.n,g=o.cvs.getContext('2d'),im=g.createImageData(n,n);
  for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){const c=gridColor(layer,arr[iy*n+ix]);if(!c)continue;const k=((n-1-iy)*n+ix)*4;im.data[k]=c[0];im.data[k+1]=c[1];im.data[k+2]=c[2];im.data[k+3]=c[3]}
  g.putImageData(im,0,0);o.tex.needsUpdate=true}
function clear(g){for(const c of [...g.children]){g.remove(c);c.traverse?.(x=>{x.geometry?.dispose();if(x.material){x.material.map?.dispose();x.material.dispose()}})}}
/* Labels are HTML chips in #cpLabels (crisp thin text), placed in screen space by masarExtras.declutter on every camera change. */
const LBL={host:null,svg:null,items:[],raf:0,wired:false};
const XT=()=>window.masarExtras||{};
const runwayColor=(r,fallback)=>{const X=XT();try{const rw=X.runwayOf&&X.runwayOf(r.name||r.id||r.t);const c=rw&&X.RUNWAY_COLORS&&X.RUNWAY_COLORS[rw];if(c)return c}catch(e){}return fallback};
function attachExtras(){const X=window.masarExtras=window.masarExtras||{};X.debugLabelRects=()=>LBL.items.filter(i=>i.vis).map(i=>{const r=i.el.getBoundingClientRect();return {id:i.id,x:Math.round(r.left*10)/10,y:Math.round(r.top*10)/10,w:Math.round(r.width*10)/10,h:Math.round(r.height*10)/10}})}
function lblHost(){
  if(LBL.host&&LBL.host.isConnected)return LBL.host;const lab=document.getElementById('labels');if(!lab)return null;
  const h=document.createElement('div');h.id='cpLabels';h.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden';
  h.innerHTML='<svg style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"></svg>';lab.after(h);LBL.host=h;LBL.svg=h.firstChild;
  if(!document.getElementById('cpLabelsCss')){const st=document.createElement('style');st.id='cpLabelsCss';
    st.textContent='.cp-chip{position:absolute;left:0;top:0;white-space:nowrap;padding:3px 8px 4px;border:1px solid var(--c);border-radius:4px;background:rgba(246,248,244,.92);box-shadow:0 2px 7px rgba(36,67,81,.1);font:500 10px/1.3 "IBM Plex Sans Arabic",Inter,system-ui,sans-serif;color:#1f3b47}.cp-chip small{display:block;font:400 9px/1.3 "IBM Plex Sans Arabic",Inter,system-ui,sans-serif;color:#45656f}';document.head.append(st)}
  if(!LBL.wired){LBL.wired=true;const sched=()=>{if(!LBL.raf)LBL.raf=requestAnimationFrame(layoutLabels)};LBL.sched=sched;window.addEventListener('resize',sched);
    const hook=()=>{const c=window.map2&&window.map2.three&&window.map2.three.controls;if(c)c.addEventListener('change',sched);else window.addEventListener('map2ready',hook,{once:true})};hook()}
  return h}
function clearChips(){for(const i of LBL.items)i.el.remove();LBL.items=[];if(LBL.svg)LBL.svg.replaceChildren()}
function tag(o,text,sub,color,pos,id,priority){
  const h=lblHost();if(!h)return;const el=document.createElement('div');el.className='cp-chip';el.style.setProperty('--c',color);el.style.display='none';
  const b=document.createElement('span');b.textContent=text;el.append(b);if(sub){const s=document.createElement('small');s.textContent=sub;el.append(s)}h.append(el);
  const NS='http://www.w3.org/2000/svg',ln=document.createElementNS(NS,'line'),dot=document.createElementNS(NS,'circle');
  ln.setAttribute('stroke',color);ln.setAttribute('stroke-width','1');ln.setAttribute('opacity','.7');dot.setAttribute('r','2');dot.setAttribute('fill',color);ln.style.display=dot.style.display='none';LBL.svg.append(ln,dot);
  LBL.items.push({id:id||text,el,ln,dot,pos,priority:priority||0,vis:false});
}
function layoutLabels(){
  LBL.raf=0;const T=window.map2&&window.map2.three,h=LBL.host;if(!T||!h||!LBL.items.length)return;
  const W=h.clientWidth,H=h.clientHeight,v=new T.THREE.Vector3();T.camera.updateMatrixWorld();
  const act=[];
  for(const i of LBL.items){v.copy(i.pos).project(T.camera);i.vis=v.z>-1&&v.z<1&&Math.abs(v.x)<1.02&&Math.abs(v.y)<1.02;
    i.el.style.display=i.vis?'':'none';if(!i.vis){i.ln.style.display=i.dot.style.display='none';continue}
    i.sx=(v.x*.5+.5)*W;i.sy=(-v.y*.5+.5)*H;i.w=i.el.offsetWidth;i.h=i.el.offsetHeight;act.push({id:i.id,x:i.sx-i.w/2,y:i.sy-i.h-6,w:i.w,h:i.h,priority:i.priority,it:i})}
  // the Copilot bar, its panels and the map's own cards are fixed obstacles: labels move off them where they can (leader line back)
  const hr=h.getBoundingClientRect(),obs=[...document.querySelectorAll('#cp .box,#cp #log,#cp .bpane,#cp .settings,.scenario-card,.scenario-hud,.scenario-legend,#cpNoxLeg')].filter(e=>e.offsetParent&&!e.hidden).map((e,k)=>{const r=e.getBoundingClientRect();return {id:'cp'+k,x:r.left-hr.left,y:r.top-hr.top,w:r.width,h:r.height,priority:1e9}}).filter(o=>o.w&&o.h);
  const bar=document.querySelector('#cp .box');if(bar&&bar.offsetParent){const y=bar.getBoundingClientRect().top-hr.top;obs.push({id:'cp-row',x:0,y,w:W,h:H-y,priority:1e9})} // the bottom row (pills, bar, attribution)
  const dc=XT().declutter,res=dc?dc([...obs,...act],{pad:5,step:14,maxShift:200}).slice(obs.length):act.map(a=>({id:a.id,x:a.x,y:a.y,shifted:false}));
  act.forEach((a,k)=>{const r=res[k],i=a.it;i.el.style.transform=`translate(${Math.round(r.x)}px,${Math.round(r.y)}px)`;
    const on=!!r.shifted;i.ln.style.display=i.dot.style.display=on?'':'none';
    if(on){const px=Math.min(Math.max(i.sx,r.x),r.x+i.w),py=Math.min(Math.max(i.sy,r.y),r.y+i.h);
      i.ln.setAttribute('x1',i.sx);i.ln.setAttribute('y1',i.sy);i.ln.setAttribute('x2',px);i.ln.setAttribute('y2',py);i.dot.setAttribute('cx',i.sx);i.dot.setAttribute('cy',i.sy)}})
}
function rings(o){
  const T=o.THREE,V=window.map2.three.vertical||3;clear(o.lines);clearChips();
  // districts: outline + label (name and, for scenarios, the change)
  for(const h of M.hiDist){for(const ring of D.distPoly[h.id]||[]){const pts=ring.map(([x,y])=>{const [a,b]=o.S(x,y);return new T.Vector3(a,0.06,b)});
    const ln=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:h.color||'#c0392b',depthTest:false,transparent:true,opacity:.5}));ln.renderOrder=6;o.lines.add(ln)}
    const d=D.dist[h.id];if(d){const [a,b]=o.S(d.x,d.y);tag(o,dn(h.id),h.t||'',h.color||'#c0392b',new T.Vector3(a,0.08,b),'dist:'+dn(h.id),50-M.hiDist.indexOf(h))}}
  // 65 dB footprints of the compared routes
  M.foot.forEach((f,fi)=>{const fc=M.routes[fi]?runwayColor(M.routes[fi],f.color):f.color;for(const r of f.rings){if(!r||r.length<6)continue;const sh=new T.Shape();for(let i=0;i<r.length;i+=2){const [a,b]=o.S(r[i],r[i+1]);i?sh.lineTo(a,-b):sh.moveTo(a,-b)}
    const m=new T.Mesh(new T.ShapeGeometry(sh),new T.MeshBasicMaterial({color:fc,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.y=0.045;m.renderOrder=4;o.lines.add(m);
    const pts=[];for(let i=0;i<r.length;i+=2){const [a,b]=o.S(r[i],r[i+1]);pts.push(new T.Vector3(a,0.05,b))}
    o.lines.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:fc,transparent:true,opacity:.8})))}});
  // compared routes: 3D tube at the published climb + ground shadow + label at the end
  const solo=M.routes.length===1;
  M.routes.slice(0,4).forEach((r,k)=>{const col=runwayColor(r,r.color),pts=r.pts.map(([x,y],i)=>{const [a,b]=o.S(x,y);return new T.Vector3(a,(r.alt?r.alt[i]:0)*.0003048*V+.03,b)});if(pts.length<2)return;
    if(!solo){const tube=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),Math.min(400,pts.length*4),.03,6,false),new T.MeshBasicMaterial({color:col}));tube.renderOrder=7;o.lines.add(tube);
    o.lines.add(new T.Line(new T.BufferGeometry().setFromPoints(pts.map(p=>new T.Vector3(p.x,0.05,p.z))),new T.LineBasicMaterial({color:col,transparent:true,opacity:.35})));}
    if(r.t){const e=pts[Math.min(pts.length-1,Math.round(pts.length*(.12+.07*k)))];tag(o,r.t,r.t2||'',col,new T.Vector3(e.x,.08,e.z),'route:'+r.t,100-k)}});
  attachExtras();layoutLabels();
}
let pending=false;
function draw(){
  const o=ov();if(!o){if(!pending){pending=true;window.addEventListener('map2ready',()=>{pending=false;draw()},{once:true});setTimeout(()=>{pending=false;draw()},1500)}return}
  const m2=window.map2;
  if(M.layer==='diff'&&M.grid){paintDiff(o,'diff',M.grid);o.plane.visible=true;m2.noise.setVisible(false)}
  else if(M.layer==='nox'){paintDiff(o,'nox',M.aq||baseline().C);o.plane.visible=true;m2.noise.setVisible(false)}
  else{o.plane.visible=false;if(['lden','lnight','n70'].includes(M.layer)){m2.noise.setVisible(true);m2.noise.setMetric(M.layer)}else m2.noise.setVisible(false)}
  rings(o);
  // Never switch the flight mode while the presenter is on the Dashboard; the drawing above stays and shows when they leave it.
  if(document.querySelector('.observed-mode select')?.value==='dashboard')return;
  const multi=M.routes.length>1;
  if(multi){M.catShown=null;try{m2.scenario.setMode(false)}catch(e){}}
  else if(M.cat&&M.cat!==M.catShown){M.catShown=M.cat;try{m2.scenario.setMode(true);m2.scenario.select(M.cat.runway,M.cat.sid,M.cat.aircraft).catch(()=>{})}catch(e){}}
}
function setLayer(l){M.layer=l;draw();let el=document.getElementById('cpNoxLeg');
  if(l!=='nox'){if(el)el.hidden=true;return}
  if(!el){el=document.createElement('div');el.id='cpNoxLeg';el.style.cssText='position:absolute;z-index:6;background:rgba(255,255,255,.94);border:1px solid #d5e3e8;border-radius:12px;padding:10px 12px;font:12px/1.4 Inter,"IBM Plex Sans Arabic",sans-serif;color:#1f3b47;box-shadow:0 6px 24px rgba(15,40,52,.12);width:230px';(document.getElementById('viewport')||document.body).append(el);watchLegend()}
  el.hidden=false;el.innerHTML=`<div style="font-weight:600;margin-bottom:6px">${esc(t('lg_nox'))}</div><div style="height:8px;border-radius:4px;background:linear-gradient(90deg,${NOXR.map(c=>`rgb(${c})`).join(',')})"></div><div style="display:flex;justify-content:space-between;margin-top:4px;color:#547a88"><span>0.1</span><span>1</span><span>10</span><span>100</span></div>`;placeLegend()}
function buildGrid(){}function legend(){}function fit(){}function reset(){}function paintLayers(){}

/* NOx legend: right-aligned in the map, below the header (or below the scenario HUD when that is visible); never over the title, view buttons or sidebar. */
function placeLegend(){
  const el=document.getElementById('cpNoxLeg'),vp=document.getElementById('viewport');if(!el||el.hidden||!vp)return;
  const vr=vp.getBoundingClientRect(),W=el.offsetWidth,H=el.offsetHeight;
  const rect=q=>{const e=vp.querySelector(q);if(!e||!e.offsetParent)return null;const b=e.getBoundingClientRect();return {l:b.left-vr.left,t:b.top-vr.top,r:b.right-vr.left,b:b.bottom-vr.top}};
  const busy=['header','.view-guide','.view-controls','.scene-title','.scenario-hud','.scenario-card','.scenario-legend','.flight-card','.legend','.transport','.mx-pill','.altitude-control'].map(rect).filter(Boolean);
  const hit=(x,y)=>busy.some(k=>x<k.r+8&&k.l<x+W+8&&y<k.b+8&&k.t<y+H+8);
  const top0=Math.max(...['header','.view-guide'].map(q=>(rect(q)||{b:0}).b))+12,hud=rect('.scenario-hud');
  const right=vr.width-22-W,cand=[[right,top0]];
  if(hud){cand.push([right,hud.b+12],[hud.l-12-W,top0])}
  for(const [x,y] of cand)if(!hit(x,y)){el.style.left=Math.round(x)+'px';el.style.right='auto';el.style.top=Math.round(y)+'px';return}
  const [x,y]=cand[cand.length-1];el.style.left=Math.round(x)+'px';el.style.right='auto';el.style.top=Math.round(y)+'px'}
let legWatch=false;
function watchLegend(){if(legWatch)return;legWatch=true;window.addEventListener('resize',placeLegend);
  const hud=()=>{const h=document.querySelector('.scenario-hud');if(h)new MutationObserver(placeLegend).observe(h,{attributes:true,attributeFilter:['hidden','class','style']});else setTimeout(hud,1000)};hud()}
/* Test / automation hooks: run one Copilot tool exactly as a chat turn does (map + board); expose the scenario engine. */
window.cpEngine={runScenario:(spec,name)=>runScenario(spec,name),
  tool(name,args){if(!TOOLS[name])throw new Error('unknown tool '+name+'; tools: '+Object.keys(TOOLS).join(', '));SECCAP=[];try{return TOOLS[name](args||{})}finally{SECCAP=null}}};
/* TEST / DEMO HOOK (no LLM): runs the given tools like a chat turn (map + board), then renders `text` as the final
   answer with the same markup ask() uses (evidence chips, number tracing, verification line). tools: ['name'] or [['name',{args}]]. */
window.cpEngine.demoAnswer=(text,tools=[],question)=>{
  const log=$('#log');log.querySelector('.empty')?.remove();log.querySelectorAll('.fu').forEach(x=>x.remove());
  if(question){const u=document.createElement('div');u.className='mu';u.textContent=question;u.dir='auto';log.append(u)}
  const a=document.createElement('div');a.className='ma';a.innerHTML=`<span class="av">${ic('mark',19)}</span><div class="col"><div class="ans"></div></div>`;
  const col=a.querySelector('.col'),QL=/[؀-ۿ]/.test(text)?'ar':'en',calls=[],res=[];col.dir=QL==='ar'?'rtl':'ltr';
  for(const x of tools){const [name,args]=Array.isArray(x)?x:[x,{}],d=DEFS.find(d=>d.name===name),c={name,label:d?d.label:name,input:args,ok:true,secs:[]};calls.push(c);SECCAP=c.secs;
    try{const r=TOOLS[name](args);c.res=r;res.push(r)}catch(e){c.ok=false;c.err=e.message}finally{SECCAP=null}}
  const ok=calls.filter(c=>c.ok),[full,fu]=splitFU(text),{body,tradeoff}=ok.length?splitTradeoff(full):{body:full,tradeoff:''};
  const src=[...numsIn(rules('auto','concise',QL)),...numsIn(question||''),...collect(res,[])],r=md(body,src),rt=md(tradeoff,src);r.tot+=rt.tot;r.untr+=rt.untr;col.querySelector('.ans').innerHTML=r.h;
  if(calls.length){const ev=document.createElement('div');ev.className='ev';ev.innerHTML=calls.map((c,i)=>`<button type="button" class="evc${c.ok?'':' err'}" data-i="${i}">${ic(TICON[c.name]||'tool',13)}${esc(c.label)}${c.ok&&c.secs.length?ic('ext',12):''}</button>`).join('');
    ev.onclick=e=>{const b=e.target.closest('.evc'),c=b&&calls[+b.dataset.i];if(!c||!c.ok||!c.secs.length)return;openTab('board');c.secs[0].scrollIntoView({behavior:'smooth',block:'start'})};col.append(ev)}
  const meta=document.createElement('div');meta.className='meta';
  meta.innerHTML=`${r.tot?(r.untr?`<span class="vf warn">${ic('alert',14)}${esc(t('v_warn',{u:r.untr,n:r.tot}))}</span>`:`<span class="vf">${ic('check',14)}${esc(r.tot===1?t('v_ok1'):t('v_ok',{n:r.tot}))}</span>`):''}<span class="sp"></span><button class="mb" type="button" title="${esc(t('copy'))}" aria-label="${esc(t('copy'))}">${ic('copy',14)}</button>`;
  col.append(meta);const dec=decisionStrip(ok,tradeoff?inlineH(rt.h):'');if(dec)col.insertAdjacentHTML('beforeend',dec);
  if(fu.length){const f=document.createElement('div');f.className='fu';f.innerHTML=fu.map(x=>`<button type="button">${esc(x)}</button>`).join('');f.onclick=e=>{const b=e.target.closest('button');if(b)ask(b.textContent)};col.append(f)}
  log.append(a);return {traced:r.tot-r.untr,total:r.tot}}; // not added to hist: a console demo answer is never sent to the model

/* ============ Map 2 Copilot bar (spec 6.2): a glass input bar at the bottom centre of #viewport, between the player and
   speed pills (extras/bottom-row.js). The answer card, the evidence board ("Details") and the settings rise above it. ============ */
const BX={en:{det:'Details',back:'Back to the answer',brd:'Evidence board',show:'Show the answer',hide:'Hide the answer',ph:'Ask Masar about noise, fuel or a route…'},
  ar:{det:'التفاصيل',back:'رجوع للجواب',brd:'لوحة الأدلة',show:'اعرض الجواب',hide:'أخفِ الجواب',ph:'اسأل مسار عن الضجيج أو الوقود أو مسار…'}};
const bx=k=>(BX[LANG]||BX.en)[k];
TX.en.ph=BX.en.ph;TX.ar.ph=BX.ar.ph;
(function cpBar(){
  const c=document.getElementById('cp'),vp=document.getElementById('viewport');if(!c||!vp)return;
  vp.append(c);c.hidden=false;c.classList.add('cp-bar');c.setAttribute('role','region');
  const $c=s=>c.querySelector(s),log=$c('#log'),bp=$c('.bpane'),chat=$c('.pane[data-p=chat]'),setP=$c('#settings'),is=k=>c.classList.contains(k);
  // bar: [mark + status dot] [question] [hide/show answer] [new chat] [settings] [send]
  const mk=document.createElement('span');mk.className='cp-mk';mk.innerHTML=ic('mark',20);mk.append($c('#cpSt'));$c('.box').prepend(mk);
  const chev=document.createElement('button');chev.type='button';chev.className='hb cp-chev';chev.id='cpFold';chev.innerHTML='<svg class="i" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  $c('#send').before(chev,$c('#cpNew'),$c('#cpSet'));
  // board panel: header with a close button back to the answer
  const bh=document.createElement('div');bh.className='cp-bhd';bh.innerHTML=`<b></b><button type="button" class="hb">${ic('x',16)}</button>`;bp.prepend(bh);
  const back=bh.querySelector('button');back.onclick=()=>openTab('chat');
  const open0=window.openTab;window.openTab=tab=>{open0(tab);chat.hidden=false;c.hidden=false;c.classList.toggle('cp-board',tab==='board');if(tab==='board'){setP.hidden=true;c.classList.remove('cp-folded')}sched()};
  chev.onclick=()=>{if(is('cp-board'))openTab('chat');else c.classList.toggle('cp-folded');paint();sched()};
  log.addEventListener('mousedown',e=>{if(e.target.closest('.starter'))e.preventDefault()}); // keep #q focused so the chips stay up until the click lands
  c.addEventListener('keydown',e=>{if(e.key!=='Escape')return;setTimeout(()=>{c.hidden=false;if(is('cp-board'))openTab('chat');else if(is('cp-has'))c.classList.add('cp-folded');paint();sched()})});
  $c('#cpSet').addEventListener('click',()=>sched());
  const paint=()=>{chev.title=bx(is('cp-folded')?'show':'hide');chev.setAttribute('aria-label',chev.title);chev.setAttribute('aria-expanded',String(!is('cp-folded')));
    bh.querySelector('b').textContent=bx('brd');back.title=bx('back');back.setAttribute('aria-label',back.title);for(const s of c.querySelectorAll('.cp-det span'))if(s.textContent!==bx('det'))s.textContent=bx('det')}; // guarded: #log is observed
  // every finished answer gets a Details button (opens the board); a new answer opens the card and shows its question at the top
  let nMa=0;
  const sync=()=>{const ma=log.querySelectorAll('.ma').length;if(ma>nMa){c.classList.remove('cp-folded');if(!setP.hidden){setP.hidden=true;$c('#cpSet').setAttribute('aria-expanded','false')}}nMa=ma;
    c.classList.toggle('cp-has',!!log.querySelector('.mu,.ma'));
    for(const m of log.querySelectorAll('.ma .meta:not(.cp-dx)')){m.classList.add('cp-dx');const b=document.createElement('button');b.type='button';b.className='cp-det';b.innerHTML=`<span></span>${ic('ext',12)}`;b.onclick=()=>openTab('board');m.querySelector('.sp').after(b);
      const head=m.closest('.ma').previousElementSibling;log.scrollTop=(head&&head.classList.contains('mu')?head:m.closest('.ma')).offsetTop-parseFloat(getComputedStyle(log).paddingTop)}
    paint();sched()};
  new MutationObserver(sync).observe(log,{childList:true,subtree:true});
  new MutationObserver(paint).observe(c,{attributes:true,attributeFilter:['lang']});
  // Room above the bar: the card/board top stays below the scenario HUD and the NOx legend when they share its columns.
  // In Scenario mode the right-hand scenario card is collapsed (its own button) and narrowed while a panel is open, restored after.
  let mode='illustrative',sc0=null,raf=0,lastKey='';
  const sched=()=>{if(!raf)raf=requestAnimationFrame(fit)};
  function fit(){raf=0;if(is('cp-off'))return;
    const cr=c.getBoundingClientRect(),bottom=$c('#ask').getBoundingClientRect().top-8;let top=0;
    for(const s of ['.scenario-hud','#cpNoxLeg']){const e=document.querySelector(s);if(!e||e.hidden||!e.offsetParent)continue;const r=e.getBoundingClientRect();if(r.right>cr.left&&r.left<cr.right&&r.bottom<bottom)top=Math.max(top,r.bottom)}
    c.style.setProperty('--cp-room',top?Math.max(160,Math.floor(bottom-top-12))+'px':'100vh');
    const sc=document.querySelector('.scenario-card'),tall=is('cp-board')||!setP.hidden||(is('cp-has')&&!is('cp-folded'));
    if(mode==='scenario'&&tall&&sc&&sc.offsetParent){if(!sc0){const r=sc.getBoundingClientRect();if(r.left<cr.right+12&&r.right>cr.left){
        sc0={el:sc,clicked:!sc.classList.contains('collapsed'),width:sc.style.width};if(sc0.clicked)sc.querySelector('.scenario-collapse')?.click();
        const room=Math.floor(r.right-cr.right-16);if(room<r.width)sc.style.width=Math.max(200,room)+'px'}}}
    else if(sc0){if(sc0.clicked&&sc0.el.classList.contains('collapsed'))sc0.el.querySelector('.scenario-collapse')?.click();sc0.el.style.width=sc0.width;sc0=null}
    const key=[c,...['.scenario-card','.scenario-hud','#cpNoxLeg'].map(s=>document.querySelector(s))].map(e=>{if(!e||!e.offsetParent||e.hidden)return '-';const r=e.getBoundingClientRect();return [r.left,r.top,r.width].map(Math.round).join()}).join('|');if(key!==lastKey){lastKey=key;LBL.sched&&LBL.sched()}} // map labels step off the panels
  window.addEventListener('resize',sched);setInterval(sched,500); // the HUD, legend and scenario card come and go with the map
  (function hookMode(t0){const X=window.masarExtras;
    if(X&&X.onMode)return X.onMode(m=>{mode=m;c.classList.toggle('cp-off',m==='dashboard');sched()});
    if(performance.now()-t0<60000)setTimeout(()=>hookMode(t0),100);else console.warn('Masar copilot: masarExtras.onMode not found; the bar stays visible in every mode')})(performance.now());
  paint();
})();
attachExtras();
/* cp:ready once load() has filled D (the core awaits the data before it sets D.dist); gives up after 60 s */
(function waitReady(t0){if(D.dist&&D.laq){window.dispatchEvent(new Event('cp:ready'));attachExtras()}else if(performance.now()-t0<60000)setTimeout(()=>waitReady(t0),50);else console.warn('Masar copilot: data not loaded after 60 s; cp:ready not sent')})(performance.now());
