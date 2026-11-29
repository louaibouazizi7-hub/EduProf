/* EduProf — globe 3D animé (three.js) */
'use strict';
/* ---------- 3D ---------- */
const G3={};
function cssVar(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim()||'#e2582b'}
function init3D(){
  const cv=$('#bg3d');
  if(!window.THREE){cv.style.display='none';return}
  let r;try{r=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true})}catch(e){cv.style.display='none';return}
  r.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(38,1,.1,100);cam.position.set(0,0,10);
  const grp=new THREE.Group(),globe=new THREE.Group();grp.add(globe);scene.add(grp);
  grp.rotation.z=.18;
  const R=2.2;
  /* globe à points (spirale de Fibonacci) */
  const N=2200,gp=new Float32Array(N*3);
  for(let i=0;i<N;i++){const y=1-(i/(N-1))*2,rr=Math.sqrt(1-y*y),th=i*2.399963;gp.set([Math.cos(th)*rr*R,y*R,Math.sin(th)*rr*R],i*3)}
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.BufferAttribute(gp,3));
  const dotM=new THREE.PointsMaterial({color:cssVar('--acc'),size:.04,transparent:true,opacity:.6});
  globe.add(new THREE.Points(gg,dotM));
  /* sphère intérieure pour la profondeur */
  const occM=new THREE.MeshBasicMaterial({color:bgColor(),transparent:true,opacity:.9});
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(R*.985,48,48),occM));
  /* halo */
  const hc=document.createElement('canvas');hc.width=hc.height=256;const hx=hc.getContext('2d');
  const grd=hx.createRadialGradient(128,128,60,128,128,128);grd.addColorStop(0,'rgba(255,255,255,.55)');grd.addColorStop(1,'rgba(255,255,255,0)');hx.fillStyle=grd;hx.fillRect(0,0,256,256);
  const haloM=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(hc),color:cssVar('--acc'),transparent:true,opacity:.18,depthWrite:false});
  const halo=new THREE.Sprite(haloM);halo.scale.set(R*3.4,R*3.4,1);halo.position.z=-.5;grp.add(halo);
  /* arcs animés entre deux points du globe */
  const rnd=()=>{const u=Math.random()*2-1,t=Math.random()*Math.PI*2,s=Math.sqrt(1-u*u);return new THREE.Vector3(s*Math.cos(t),u,s*Math.sin(t)).multiplyScalar(R)};
  const SEG=64,arcs=[];
  for(let i=0;i<9;i++){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array((SEG+1)*3),3));
    const m=new THREE.LineBasicMaterial({color:i%3?cssVar('--acc2'):cssVar('--acc'),transparent:true,opacity:0});
    const line=new THREE.Line(g,m);globe.add(line);
    const a={line,g,m,t:-i*.55,dur:2.6+Math.random()*1.4};arcs.push(a);setArc(a);
  }
  function setArc(a){
    let p,q;do{p=rnd();q=rnd()}while(p.distanceTo(q)<1.6);
    const mid=p.clone().add(q).multiplyScalar(.5);mid.setLength(R+p.distanceTo(q)*.42);
    const c=new THREE.QuadraticBezierCurve3(p,mid,q),pts=c.getPoints(SEG),arr=a.g.attributes.position.array;
    pts.forEach((v,k)=>arr.set([v.x,v.y,v.z],k*3));a.g.attributes.position.needsUpdate=true;a.g.setDrawRange(0,0);
  }
  /* orbites fines + satellites (une couleur par matière) */
  const ringM=new THREE.LineBasicMaterial({color:cssVar('--acc2'),transparent:true,opacity:.22});
  const tilts=[new THREE.Euler(1.25,.2,0),new THREE.Euler(1.9,-.5,.3)];
  tilts.forEach((e,i)=>{const c=new THREE.EllipseCurve(0,0,R+.75+i*.45,R+.75+i*.45,0,Math.PI*2);const l=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c.getPoints(180)),ringM);l.rotation.copy(e);grp.add(l)});
  const sats=SUBJECTS.map((s,i)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(.075,16,16),new THREE.MeshBasicMaterial({color:s.c}));
    const h=new THREE.Sprite(new THREE.SpriteMaterial({map:haloM.map,color:s.c,transparent:true,opacity:.6,depthWrite:false}));h.scale.set(.55,.55,1);m.add(h);
    m.userData={rad:R+.75+(i%2)*.45,sp:.16+i*.025,ph:i*Math.PI/3,tilt:tilts[i%2]};grp.add(m);return m});
  /* poussière d'étoiles */
  const S2=360,sp=new Float32Array(S2*3);for(let i=0;i<S2;i++){const rr=7+Math.random()*9,t=Math.random()*Math.PI*2,p=Math.acos(2*Math.random()-1);sp.set([rr*Math.sin(p)*Math.cos(t),rr*Math.sin(p)*Math.sin(t),rr*Math.cos(p)-5],i*3)}
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(sp,3));
  const starM=new THREE.PointsMaterial({color:cssVar('--acc2'),size:.035,transparent:true,opacity:.45});const stars=new THREE.Points(sg,starM);scene.add(stars);
  /* ===== Formes 3D flottantes en arrière-plan ===== */
  scene.add(new THREE.AmbientLight(0xffffff,.7));
  const sun=new THREE.DirectionalLight(0xffffff,.9);sun.position.set(4,6,8);scene.add(sun);
  const GEOS=[new THREE.IcosahedronGeometry(.42,0),new THREE.OctahedronGeometry(.42,0),new THREE.TorusGeometry(.32,.11,14,44),
    new THREE.TetrahedronGeometry(.46,0),new THREE.TorusKnotGeometry(.24,.08,80,10),new THREE.DodecahedronGeometry(.38,0),new THREE.BoxGeometry(.52,.52,.52)];
  const shapes=[];
  for(let i=0;i<16;i++){
    const g=GEOS[i%GEOS.length],cv2=i%2?'--acc2':'--acc';
    const fm=new THREE.MeshPhongMaterial({color:cssVar(cv2),flatShading:true,transparent:true,opacity:.28,shininess:80});
    const em=new THREE.LineBasicMaterial({color:cssVar(cv2),transparent:true,opacity:.5});
    const mesh=new THREE.Mesh(g,fm);mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g),em));
    const z=-3-Math.random()*6,spread=5.5+(-z)*.9;
    mesh.userData={x:(Math.random()*2-1)*spread,y:(Math.random()*2-1)*6,z,k:.6+(-z)*.12,
      rx:(Math.random()-.5)*.8,ry:(Math.random()-.5)*.8,ph:Math.random()*6.28,amp:.15+Math.random()*.25,fm,em,cv:cv2};
    mesh.scale.setScalar(.7+Math.random()*.7);mesh.rotation.set(Math.random()*6,Math.random()*6,0);
    scene.add(mesh);shapes.push(mesh);
  }
  /* onde qui part du globe à chaque clic */
  const pulses=[];
  addEventListener('pointerdown',e=>{
    if(RM||e.target.closest('input,textarea,select,.modal'))return;
    const m=new THREE.MeshBasicMaterial({color:cssVar('--acc'),transparent:true,opacity:.4,side:THREE.DoubleSide,depthWrite:false});
    const ring=new THREE.Mesh(new THREE.RingGeometry(R*1.02,R*1.08,96),m);grp.add(ring);pulses.push({ring,m,t:0});
  });
  let lastY=scrollY,spin=0;
  const mouse={x:0,y:0};addEventListener('pointermove',e=>{mouse.x=e.clientX/innerWidth-.5;mouse.y=e.clientY/innerHeight-.5},{passive:true});
  let tx=0,ty=0,ts=1;
  function size(){const w=innerWidth,h=innerHeight;r.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();place()}
  function place(){const wide=innerWidth>980,ph=innerWidth<600;
    if(S.view==='accueil'){tx=wide?3.2:0;ty=wide?-.1:ph?1.9:1.3;ts=wide?1:ph?.62:.8}
    else if(S.view==='connexion'||S.view==='inscription'){tx=wide?-4.4:0;ty=wide?0:2.2;ts=wide?.95:.7}
    else{tx=wide?4:0;ty=wide?-.4:1.5;ts=1.05}}
  G3.place=place;
  G3.recolor=()=>{const a=cssVar('--acc'),b=cssVar('--acc2');dotM.color.set(a);haloM.color.set(a);ringM.color.set(b);starM.color.set(b);occM.color.set(bgColor());
    arcs.forEach((x,i)=>x.m.color.set(i%3?b:a));
    shapes.forEach(s=>{const c=s.userData.cv==='--acc'?a:b;s.userData.fm.color.set(c);s.userData.em.color.set(c)});r.render(scene,cam)};
  addEventListener('resize',size);size();
  const clock=new THREE.Clock();let t=0;
  const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
  function frame(){const dt=Math.min(clock.getDelta(),.05);t+=dt;
    const dy=scrollY-lastY;lastY=scrollY;spin+=(Math.min(Math.abs(dy),80)*.0009-spin)*.08;
    globe.rotation.y+=dt*.07+spin;
    const sc=scrollY/innerHeight;
    shapes.forEach(s=>{const u=s.userData;
      s.rotation.x+=dt*u.rx+spin*.5;s.rotation.y+=dt*u.ry+spin*.5;
      let y=u.y+sc*u.k*1.6+Math.sin(t*.6+u.ph)*u.amp;y=((y+6)%12+12)%12-6;
      s.position.set(u.x+mouse.x*u.k*1.2,y-mouse.y*u.k*.6,u.z)});
    for(let i=pulses.length-1;i>=0;i--){const p=pulses[i];p.t+=dt;const k=p.t/1.4;
      p.ring.scale.setScalar(1+ease(Math.min(k,1))*1.6);p.m.opacity=.4*(1-k);
      if(k>=1){grp.remove(p.ring);p.ring.geometry.dispose();p.m.dispose();pulses.splice(i,1)}}
    arcs.forEach(a=>{a.t+=dt;if(a.t<0)return;const k=a.t/a.dur;
      if(k<.5){a.g.setDrawRange(0,Math.round(ease(k*2)*SEG)+1);a.m.opacity=.85}
      else if(k<1){a.m.opacity=.85*(1-ease((k-.5)*2))}
      else{a.t=-Math.random()*1.2;setArc(a)}});
    sats.forEach(m=>{const u=m.userData,ang=t*u.sp+u.ph;m.position.set(Math.cos(ang)*u.rad,Math.sin(ang)*u.rad,0).applyEuler(u.tilt)});
    stars.rotation.y+=dt*.008;
    grp.position.x+=(tx+mouse.x*.35-grp.position.x)*.035;grp.position.y+=(ty-mouse.y*.3-grp.position.y)*.035;
    const s=grp.scale.x+(ts-grp.scale.x)*.04;grp.scale.setScalar(s);
    grp.rotation.x+=(mouse.y*.18-grp.rotation.x)*.03;
    r.render(scene,cam)}
  shapes.forEach(s=>s.position.set(s.userData.x,s.userData.y,s.userData.z));
  if(RM){place();grp.position.set(tx,ty,0);grp.scale.setScalar(ts);arcs.forEach(a=>{a.g.setDrawRange(0,SEG+1);a.m.opacity=.6});r.render(scene,cam);
    G3.place=()=>{place();grp.position.set(tx,ty,0);grp.scale.setScalar(ts);r.render(scene,cam)};return}
  r.setAnimationLoop(()=>{if(!document.hidden)frame()});
}
function bgColor(){return getComputedStyle(document.body).backgroundColor||'#ffffff'}
