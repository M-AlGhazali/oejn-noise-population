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
  const dc=XT().declutter,res=dc?dc(act,{pad:5,step:14,maxShift:200}):act.map(a=>({id:a.id,x:a.x,y:a.y,shifted:false}));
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
attachExtras();
/* cp:ready once load() has filled D (the core awaits the data before it sets D.dist) */
(function waitReady(){if(D.dist&&D.laq){window.dispatchEvent(new Event('cp:ready'));attachExtras()}else setTimeout(waitReady,50)})();
