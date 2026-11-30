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
function tag(o,text,sub,color,pos){
  const f='"IBM Plex Sans Arabic",Inter,system-ui,sans-serif',R=2,c=document.createElement('canvas'),g=c.getContext('2d');
  g.font=`600 ${13*R}px ${f}`;const w1=g.measureText(text).width;g.font=`500 ${11.5*R}px ${f}`;const w2=sub?g.measureText(sub).width:0;
  const W=Math.ceil(Math.max(w1,w2)+26*R),H=Math.ceil((sub?44:26)*R);c.width=W;c.height=H;
  g.fillStyle='rgba(255,255,255,.95)';g.strokeStyle=color;g.lineWidth=2*R;g.beginPath();g.roundRect(R,R,W-2*R,H-2*R,7*R);g.fill();g.stroke();
  g.fillStyle=color;g.beginPath();g.arc(11*R,(sub?14:13)*R,4*R,0,7);g.fill();
  g.direction='ltr';g.textBaseline='middle';g.fillStyle='#1f3b47';g.font=`600 ${13*R}px ${f}`;g.fillText(text,20*R,(sub?14.5:13.5)*R);
  if(sub){g.fillStyle='#45656f';g.font=`500 ${11.5*R}px ${f}`;g.fillText(sub,20*R,31*R)}
  const tex=new o.THREE.CanvasTexture(c);tex.colorSpace=o.THREE.SRGBColorSpace;
  const sp=new o.THREE.Sprite(new o.THREE.SpriteMaterial({map:tex,depthTest:false,transparent:true,sizeAttenuation:false}));
  const k=0.00105;sp.scale.set(W/R*k,H/R*k,1);sp.center.set(0.5,0);sp.position.copy(pos);sp.renderOrder=20;return sp}
function rings(o){
  const T=o.THREE,V=window.map2.three.vertical||3;clear(o.lines);
  // districts: outline + label (name and, for scenarios, the change)
  for(const h of M.hiDist){for(const ring of D.distPoly[h.id]||[]){const pts=ring.map(([x,y])=>{const [a,b]=o.S(x,y);return new T.Vector3(a,0.06,b)});
    const ln=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:h.color||'#c0392b',depthTest:false,transparent:true}));ln.renderOrder=6;o.lines.add(ln)}
    const d=D.dist[h.id];if(d){const [a,b]=o.S(d.x,d.y);o.lines.add(tag(o,dn(h.id),h.t||'',h.color||'#c0392b',new T.Vector3(a,0.08,b)))}}
  // 65 dB footprints of the compared routes
  for(const f of M.foot)for(const r of f.rings){if(!r||r.length<6)continue;const sh=new T.Shape();for(let i=0;i<r.length;i+=2){const [a,b]=o.S(r[i],r[i+1]);i?sh.lineTo(a,-b):sh.moveTo(a,-b)}
    const m=new T.Mesh(new T.ShapeGeometry(sh),new T.MeshBasicMaterial({color:f.color,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.y=0.045;m.renderOrder=4;o.lines.add(m);
    const pts=[];for(let i=0;i<r.length;i+=2){const [a,b]=o.S(r[i],r[i+1]);pts.push(new T.Vector3(a,0.05,b))}
    o.lines.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:f.color,transparent:true,opacity:.8})))}
  // compared routes: 3D tube at the published climb + ground shadow + label at the end
  const solo=M.routes.length===1;
  M.routes.slice(0,4).forEach((r,k)=>{const pts=r.pts.map(([x,y],i)=>{const [a,b]=o.S(x,y);return new T.Vector3(a,(r.alt?r.alt[i]:0)*.0003048*V+.03,b)});if(pts.length<2)return;
    if(!solo){const tube=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),Math.min(400,pts.length*4),.06,6,false),new T.MeshBasicMaterial({color:r.color}));tube.renderOrder=7;o.lines.add(tube);
    o.lines.add(new T.Line(new T.BufferGeometry().setFromPoints(pts.map(p=>new T.Vector3(p.x,0.05,p.z))),new T.LineBasicMaterial({color:r.color,transparent:true,opacity:.55})));}
    if(r.t){const e=pts[Math.min(pts.length-1,Math.round(pts.length*(.12+.07*k)))];o.lines.add(tag(o,r.t,r.t2||'',r.color,new T.Vector3(e.x,.08,e.z)))}});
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
  if(!el){el=document.createElement('div');el.id='cpNoxLeg';el.style.cssText='position:fixed;left:484px;top:164px;z-index:40;background:rgba(255,255,255,.94);border:1px solid #d5e3e8;border-radius:12px;padding:10px 12px;font:12px/1.4 Inter,"IBM Plex Sans Arabic",sans-serif;color:#1f3b47;box-shadow:0 6px 24px rgba(15,40,52,.12);width:230px';document.body.append(el)}
  el.hidden=false;el.innerHTML=`<div style="font-weight:600;margin-bottom:6px">${esc(t('lg_nox'))}</div><div style="height:8px;border-radius:4px;background:linear-gradient(90deg,${NOXR.map(c=>`rgb(${c})`).join(',')})"></div><div style="display:flex;justify-content:space-between;margin-top:4px;color:#547a88"><span>0.1</span><span>1</span><span>10</span><span>100</span></div>`}
function buildGrid(){}function legend(){}function fit(){}function reset(){}function paintLayers(){}
