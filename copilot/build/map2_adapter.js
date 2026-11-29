/* ============ 3D adapter: the Copilot draws on Map 2's three.js scene ============ */
// Scene frame of Map 2: x = km east of data.origin.utm, z = km south of it (see map-2/noise-layer.mjs).
const M={layer:'lden',grid:null,routes:[],foot:[],hiDist:[],labels:[],scenario:null,useScenario:false,cat:null};
let OV=null;
function gridColor(layer,v){if(!isFinite(v)||Math.abs(v)<0.3)return null;const k=Math.min(1,Math.abs(v)/4);return v<0?[26,138,74,60+k*170]:[214,38,28,60+k*170]}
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
function paintDiff(o){const n=D.n,g=o.cvs.getContext('2d'),im=g.createImageData(n,n);
  for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){const c=gridColor('diff',M.grid[iy*n+ix]);if(!c)continue;const k=((n-1-iy)*n+ix)*4;im.data[k]=c[0];im.data[k+1]=c[1];im.data[k+2]=c[2];im.data[k+3]=c[3]}
  g.putImageData(im,0,0);o.tex.needsUpdate=true}
function rings(o){
  for(const c of [...o.lines.children]){o.lines.remove(c);c.geometry.dispose();c.material.dispose()}
  for(const h of M.hiDist)for(const ring of D.distPoly[h.id]||[]){const pts=ring.map(([x,y])=>{const [a,b]=o.S(x,y);return new o.THREE.Vector3(a,0.06,b)});
    const ln=new o.THREE.LineLoop(new o.THREE.BufferGeometry().setFromPoints(pts),new o.THREE.LineBasicMaterial({color:h.color||'#c0392b',depthTest:false,transparent:true}));ln.renderOrder=6;o.lines.add(ln)}
}
let pending=false;
function draw(){
  const o=ov();if(!o){if(!pending){pending=true;window.addEventListener('map2ready',()=>{pending=false;draw()},{once:true});setTimeout(()=>{pending=false;draw()},1500)}return}
  const m2=window.map2;
  if(M.layer==='diff'&&M.grid){paintDiff(o);o.plane.visible=true;m2.noise.setVisible(false)}
  else{o.plane.visible=false;if(['lden','lnight','n70'].includes(M.layer)){m2.noise.setVisible(true);m2.noise.setMetric(M.layer)}else m2.noise.setVisible(false)}
  rings(o);
  if(M.cat&&M.cat!==M.catShown){M.catShown=M.cat;try{m2.scenario.setMode(true);m2.scenario.select(M.cat.runway,M.cat.sid,M.cat.aircraft).catch(()=>{})}catch(e){}}
}
function setLayer(l){M.layer=l;draw()}
function buildGrid(){}function legend(){}function fit(){}function reset(){}function paintLayers(){}
