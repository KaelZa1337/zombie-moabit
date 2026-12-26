/* RIG3 – Figurenmodelle für Zombie Moabit (Beta), Spieler und Zombies aus den eigenen Entwürfen. Klassisches Skript ohne Abhängigkeiten, nutzt das globale THREE (r149).
   Idee: Die vorhandenen Gelenk-Gruppen der Figur (userData.body, head, hipL …) SIND die Knochen des Skeletts.
   Jede Pose des Spiels wirkt dadurch ohne Umrechnung; drive() setzt nur Hände, Farben und Haare. */
(function(){'use strict';
let T=window.THREE;const K={},LIST=['mann','frau','mann2','zwalk','zrun','zbrute','rex','weste','ueberlebender','ueberlebender-rucksack'];
const HB=['body','head','hipL','hipR','knL','knR','shL','shR','elL','elR','paL','paR','faL','faR','fbL','fbR','thL','thR'];
const DB=['body','head','jaw','tail','leg0','leg1','leg2','leg3','kn0','kn1','kn2','kn3'];
const H=Math.PI/2;
let base='models/',prom=null;
function parse(ab,name){
  const d=new DataView(ab);if(d.getUint32(0,true)!==0x33474952)throw new Error('RIG3: falsches Format '+name);
  const hl=d.getUint32(4,true),j=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,8,hl)));let o=8+hl;const n=j.v,m=j.t*3;
  const q=new Int16Array(ab,o,n*3);o+=n*6;o+=(4-o%4)%4;
  const c=new Uint8Array(ab,o,n*4);o+=n*4;const si=new Uint8Array(ab,o,n*4);o+=n*4;const sw=new Uint8Array(ab,o,n*4);o+=n*4;let uv=null;if(j.uv){uv=new Uint16Array(ab,o,n*2);o+=n*4}const ix=new Uint16Array(ab,o,m);
  const p=new Float32Array(n*3);for(let i=0;i<n*3;i++)p[i]=q[i]/j.q;
  /* Normalen über gleiche Positionen hinweg gemittelt (weich, auch an Farbgrenzen) */
  const nr=new Float32Array(n*3),mp=new Map(),id=new Uint32Array(n);for(let i=0;i<n;i++){const k=q[i*3]+'_'+q[i*3+1]+'_'+q[i*3+2];let a=mp.get(k);if(a===undefined){a=i;mp.set(k,i)}id[i]=a}
  for(let i=0;i<m;i+=3){const a=ix[i]*3,b=ix[i+1]*3,e=ix[i+2]*3,ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[e]-p[a],vy=p[e+1]-p[a+1],vz=p[e+2]-p[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    for(let k=0;k<3;k++){const t=id[ix[i+k]]*3;nr[t]+=x;nr[t+1]+=y;nr[t+2]+=z}}
  for(let i=0;i<n;i++){const a=id[i]*3,l=Math.hypot(nr[a],nr[a+1],nr[a+2])||1,x=nr[a]/l,y=nr[a+1]/l,z=nr[a+2]/l;if(id[i]===i){nr[a]=x;nr[a+1]=y;nr[a+2]=z}else{nr[i*3]=nr[a];nr[i*3+1]=nr[a+1];nr[i*3+2]=nr[a+2]}}
  if(name.startsWith('ueberlebender')&&!name.includes('rucksack')){const b=new Set();for(let i=0;i<n;i++)if(c[i*4]===6)b.add(id[i]);for(let i=0;i<n;i++)c[i*4+3]=c[i*4]!==6&&b.has(id[i])?1:0}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(nr,3));g.setAttribute('aG',new T.BufferAttribute(c,4));g.setAttribute('skinIndex',new T.BufferAttribute(si,4));g.setAttribute('skinWeight',new T.BufferAttribute(sw,4,true));if(uv)g.setAttribute('uv',new T.BufferAttribute(uv,2,true));g.setIndex(new T.BufferAttribute(ix,1));
  g.boundingSphere=new T.Sphere(new T.Vector3(0,j.d?14:18,0),j.d?26:46);g.boundingBox=new T.Box3(new T.Vector3(-46,-12,-46),new T.Vector3(46,62,46));
  return{g,j,inv:j.r?null:j.d?dogInv(j):humInv(j)}}
const M4=()=>new T.Matrix4(),tr=(x,y,z)=>M4().makeTranslation(x,y,z);
/* Bindepose: T-Haltung in Figurkoordinaten (x vorn, y oben, z rechts) */
function humInv(j){const I=[M4(),tr(-.3,-35,0)],J=j.j;
  I.push(tr(0,-17.4,2.35),tr(0,-17.4,-2.35),tr(0,-9,2.35),tr(0,-9,-2.35));
  const arm=(s,x,y,z)=>M4().makeRotationX(s*H).multiply(tr(-x,-y,-z)),z0=6.7,z1=6.7+8.6,z2=z1+6.5;
  I.push(arm(-1,.2,28.8,-z0),arm(1,.2,28.8,z0),arm(-1,.2,28.8,-z1),arm(1,.2,28.8,z1),arm(-1,.2,28.8,-z2),arm(1,.2,28.8,z2));
  for(const k of ['faL','faR','fbL','fbR','thL','thR'])I.push(arm(k[2]==='L'?-1:1,J[k][0],J[k][1],J[k][2]));return I}
function dogInv(j){return j.j.map(q=>{const m=M4();if(q.length>3)m.makeRotationZ(-q[3]);return m.multiply(tr(-q[0],-q[1],-q[2]))})}
function load(url){if(url)base=url.replace(/\/?$/,'/');if(!prom)prom=Promise.all(LIST.map(n=>fetch(base+n+'.bin').then(r=>{if(!r.ok)throw new Error('RIG3: '+n+' '+r.status);return r.arrayBuffer()}))).then(async L=>{if(!window.THREE)await new Promise(r=>addEventListener('DOMContentLoaded',r));T=window.THREE;LIST.forEach((n,i)=>{K[n]=parse(L[i],n)});RIG3.ready=true;for(const q of wait.splice(0))auto(q[0],q[1],q[2]);return RIG3},e=>{prom=null;throw e});return prom}

/* Bart und Brauen des Überlebenden (Gruppe 6 am Kopf): Haarfarbe, wo der Bart steht, sonst Haut (dort sinkt der Bart bündig in die Wange). uBart -1 = andere Figuren */
const BART='vBt=vec4(0.);if(gi==6&&uBart>-.5&&position.y>31.2){float w=bartW(position);vRc.rgb=HAAR;vBt=vec4(uPal[0],1.-w);transformed-=normal*.09*(1.-w);}';
const BARTF='float bartW(vec3 p){if(p.y>34.9||uBart>3.5)return 1.;if(uBart<.5)return 0.;if(uBart<1.5)return .42;if(uBart<2.5)return p.y>32.75&&p.x>1.2?1.:0.;return p.x>1.55?1.:0.;}';
/* Ohne Bart: Kante des Bartes weich schattieren, auch an den Hautpunkten daneben (aG.w) */
const BARTN='#include <beginnormal_vertex>\nif(uBart>-.5&&position.y>31.2&&(aG.x>5.5&&aG.x<6.5||aG.w>.5))objectNormal=normalize(mix(objectNormal,normalize(vec3(position.x-.2,(position.y-33.8)*.6,position.z*1.2)),.9*(1.-bartW(position))));';
const VS0='#include <common>\nattribute vec4 aG;uniform vec3 uPal[8];uniform float uHair;uniform float uBart;varying vec4 vRc;varying vec4 vBt;varying vec3 vRg;'+BARTF;
/* Feine Modelle (Kopf-Feld uv): Farbe aus dem Bild, umgefärbt im Verhältnis Spielfarbe zu Entwurfsfarbe (uRef) */
const VS0T=VS0.replace('uniform float uHair;','uniform vec3 uRef[8];uniform float uHair;');
const VS1T='#include <begin_vertex>\n{int gi=int(aG.x+.5);vRc=vec4(min(uPal[gi]/max(uRef[gi],vec3(.02)),vec3(4.)),gi==7?1.:0.);'+BART.replace('HAAR','min(uPal[3]/max(uRef[3],vec3(.02)),vec3(4.))')+'vRg=position;if(gi==3&&uHair<.5)transformed=mix(vec3(.2,34.6,0.),transformed,uHair<-.5?.2:.84+uHair*.3);}';
const VS1='#include <begin_vertex>\n{int gi=int(aG.x+.5);float bl=aG.z/255.;vRc=vec4(mix(uPal[gi]*(aG.y/200.),vec3(.2,.02,.015),bl),gi==7?1.:0.);'+BART.replace('HAAR','uPal[3]*(aG.y/200.)')+'vRg=position;if(gi==3&&uHair<.5)transformed=mix(vec3(.2,34.6,0.),transformed,uHair<-.5?.2:.84+uHair*.3);}';
const FS0='#include <common>\nvarying vec4 vRc;varying vec4 vBt;varying vec3 vRg;uniform vec3 uGlow;';
const FS1='#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb*vRc.rgb,vBt.rgb,vBt.a);';
const FS2='#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uGlow*vRc.a;';
function patch(sh){const r=this.userData.r3;sh.uniforms.uPal={value:r.pal};sh.uniforms.uHair=r.hair;sh.uniforms.uBart=r.bart||{value:-1};sh.uniforms.uGlow={value:r.glow};if(this.map)sh.uniforms.uRef={value:r.ref};
  sh.vertexShader=sh.vertexShader.replace('#include <common>',this.map?VS0T:VS0).replace('#include <beginnormal_vertex>',BARTN).replace('#include <begin_vertex>',this.map?VS1T:VS1);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',FS0).replace('#include <color_fragment>',FS1).replace('#include <emissivemap_fragment>',FS2)}
/* ---- Eigene Figuren: Überlebender (Spieler) und Zombie. Entwurfsfarben je Farbgruppe, zugleich Bezug für die feinen Bilder ---- */
const UCOL={skin:'#c48f6e',shirt:'#7a6444',pants:'#4e5346',hair:'#3a281c',shoe:'#4a3222',fore:'#8a3b2c',detail:'#35302b',eye:'#cdbf9f'},UPACK={skin:'#5d5a3c',shirt:'#5d5a3c',pants:'#6f7b6a',hair:'#5d5a3c',shoe:'#2f2a24',fore:'#3b3a34',detail:'#5d5a3c',eye:'#7d8f98'},
 ZCOL={skin:'#8a9276',shirt:'#8c969b',pants:'#4b4238',hair:'#2e2a22',shoe:'#33261e',fore:'#5a2a27',detail:'#cfc3a0',eye:'#e6d9a0'},REF={},palOf=o=>SL.map(k=>new T.Color(o[k]));
/* Feine Fassung: eigenes Netz und Bild, gleiches Skelett. Wird erst geladen, wenn sie zum ersten Mal gebraucht wird; ohne Netz bleibt die einfache */
const FEIN={ueberlebender:['ueberlebender-fein','ueberlebender.jpg','ueberlebender-fein-rucksack'],zwalk:['zwalk-fein','zwalk.jpg'],zrun:['zrun-fein','zrun.jpg'],zbrute:['zbrute-fein','zbrute.jpg']},FP={},FT={};
function fine(kind){const d=FEIN[kind];if(!d)return null;if(FT[kind])return FT[kind];if(!FP[kind]){const bin=n=>fetch(base+n+'.bin').then(r=>{if(!r.ok)throw new Error('RIG3: '+n+' '+r.status);return r.arrayBuffer()}).then(a=>{K[n]=parse(a,n)});
  FP[kind]=Promise.all([bin(d[0]),d[2]?bin(d[2]):0,new T.TextureLoader().loadAsync(base+d[1])]).then(L=>{const t=L[2];t.flipY=false;t.anisotropy=2;FT[kind]={g:K[d[0]].g,p:d[2]?K[d[2]].g:null,t}},e=>{console.warn('RIG3 fein',e)})}return null}
/* Zwischen feiner und einfacher Fassung wechseln: tauscht nur Netz und Material, Skelett und Pose bleiben. true = fein ist zu sehen */
function setFine(o,v){if(!FEIN[o.kind])return false;v=!!v;if(o.fine===v)return v;const F=v?fine(o.kind):null;if(v&&!F)return false;
  const sw=(m,geo,M0,key)=>{if(!m)return;if(v){if(!m.userData.mf){const q=mkMat(M0.userData.r3,o.wrap,F.t,'');m.userData.ms=m.material;m.userData.mf=q}m.geometry=geo;m.material=m.userData.mf}else{m.geometry=m.userData.gs;m.material=m.userData.ms}};
  if(v){o.mesh.userData.gs=o.mesh.userData.gs||o.mesh.geometry;if(o.pack)o.pack.userData.gs=o.pack.userData.gs||o.pack.geometry}
  sw(o.mesh,F&&F.g,o.mat);if(o.pack)sw(o.pack,F&&F.p,o.pmat);o.fine=v;o.cur=o.mesh.material;return v}
/* Je Bildfolge aufrufen: L = [[Abstand², Figur], …]; die n nächsten innerhalb von R werden fein, alle anderen einfach */
function lod(L,n,R){if(!RIG3.ready)return 0;L.sort((a,b)=>a[0]-b[0]);let c=0;for(const [d,f] of L){const o=f.userData.r3;if(!o||!FEIN[o.kind])continue;const r=o.fine?R*1.12:R;if(c<n&&d<r*r){if(setFine(o,1))c++}else if(o.fine)setFine(o,0)}return c}
/* Spieler: Rucksack als eigenes Teil am Rumpf, Kasten und Rolle des alten Rucksacks sowie Kapuzenwulst ausblenden */
function packMesh(o){const u=o.u,R=K['ueberlebender-rucksack'],m=mkMat({pal:palOf(UPACK),ref:REF.p||(REF.p=palOf(UPACK)),hair:{value:1},glow:new T.Color(0)},o.wrap,null,''),q=new T.Mesh(R.g,m);q.castShadow=true;q.userData.rig3=1;q.onBeforeRender=()=>{const M=q.material;M.emissive.copy(o.mesh.material.emissive);M.emissiveIntensity=o.mesh.material.emissiveIntensity};
  for(const c of u.body.children)if(c.isMesh&&c.position.x===-5.4&&c!==u.wpnB&&c.layers.mask===1){c.layers.mask=1<<31;c.castShadow=false;o.old.push(c)}if(u.hood){u.hood.layers.mask=1<<31;u.hood.castShadow=false;o.old.push(u.hood)}
  u.body.add(q);o.pack=q;o.pmat=m;o.nc=u.body.children.length}
function packOn(o,v){if(o.pack)o.pack.visible=!!v}
function mkMat(r3,wrap,map,key){const m=new T.MeshPhongMaterial({color:0xffffff,specular:0x0c0c0c,shininess:8});m.userData.r3=r3;m.onBeforeCompile=patch.bind(m);if(wrap)wrap(m);if(map)m.map=map;const k='rig3'+(map?'t':'')+(wrap?'w':'')+(key||'');m.customProgramCacheKey=()=>k;return m}
/* mittlere Farbe einer Stoff-Textur (einmal je Textur) */
const TC=new WeakMap();let cv=null;
function texCol(t){let c=TC.get(t);if(c)return c;c=[1,1,1];try{const im=t.image;if(!cv){cv=document.createElement('canvas');cv.width=cv.height=8}const g=cv.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,8,8);const d=g.getImageData(0,0,8,8).data;let r=0,q=0,b=0;for(let i=0;i<256;i+=4){r+=d[i];q+=d[i+1];b+=d[i+2]}c=[r/16320,q/16320,b/16320]}catch(e){}TC.set(t,c);return c}
const DEF={skin:'#d9a77f',shirt:'#6a6b55',pants:'#373c3c',hair:'#2a1d14',shoe:'#2a2624',fore:'#d9a77f',detail:'#4a4038',eye:'#1a120e'},SL=['skin','shirt','pants','hair','shoe','fore','detail','eye'];
const ZOM={_soft:1,shoe:'#2a2420',detail:'#cfc3a0',eye:'#e6d9a0'},DOG={skin:'#b8803f',shirt:'#d2a467',pants:'#1d1814',hair:'#0c0a08',shoe:'#d2a467',fore:'#3a2a1c',detail:'#c98a7a',eye:'#0c0a08'};
function make(kind,opts){opts=opts||{};const R=K[kind],u=opts.u;if(!R)throw new Error('RIG3: Modell '+kind+' nicht geladen');if(!u)throw new Error('RIG3: opts.u (userData der Figur) fehlt');
  const dog=!!R.j.d,zom=kind[0]==='z',ueb=kind==='ueberlebender',pal=SL.map(k=>new T.Color(DEF[k])),r3={pal,ref:ueb?REF.u||(REF.u=palOf(UCOL)):REF.z||(REF.z=palOf(ZCOL)),hair:{value:1},bart:{value:ueb?4:-1},glow:new T.Color(0)};
  const m=mkMat(r3,opts.wrap,null,opts.key);if(opts.flat)m.flatShading=true;
  const bones=[];let own=null;
  if(dog){own={};const tl=new T.Group();tl.position.copy(u.tail.position);u.body.add(tl);own.tl=tl;bones.push(u.body,u.head,u.head,tl,u.legs[0],u.legs[1],u.legs[2],u.legs[3]);const J=R.j.j;for(let i=0;i<4;i++){const a=J[4+i],b=J[8+i],c=Math.cos(a[3]||0),s=Math.sin(a[3]||0),x=b[0]-a[0],y=b[1]-a[1],G=new T.Group();G.position.set(x*c+y*s,-x*s+y*c,b[2]-a[2]);u.legs[i].add(G);own['k'+i]=G;bones.push(G)}}
  else{own={};const J=R.j.j,z2=21.8;for(const s of ['L','R']){const sg=s==='L'?-1:1,P=new T.Group();(s==='L'?u.handL:u.hand).add(P);own['pa'+s]=P;const loc=k=>{const q=J[k+s];return[q[0]-.2,-(q[2]*sg-z2),(q[1]-28.8)*sg]};
      const a=loc('fa'),b=loc('fb'),t=loc('th'),A=new T.Group(),B=new T.Group(),C=new T.Group();A.position.set(a[0],a[1],a[2]);P.add(A);B.position.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);A.add(B);C.position.set(t[0],t[1],t[2]);P.add(C);own['fa'+s]=A;own['fb'+s]=B;own['th'+s]=C;own['g'+s]=-1}
    for(const k of HB)bones.push(own[k]||u[k])}
  const mesh=new T.SkinnedMesh(R.g,m);mesh.castShadow=opts.shadow!==false;mesh.userData.rig3=1;mesh.bind(new T.Skeleton(bones,R.inv),mesh.matrixWorld);mesh.bindMatrix.identity();
  const o={kind,mesh,mat:m,wrap:opts.wrap,fine:false,dog,zom,ueb,u,own,fix:{},shT:null,shC:null,hv:-1,drive:dog?driveDog:driveHum,setColors,dispose};
  if(dog)setColors.call(o,DOG);else if(zom){setColors.call(o,ZOM);setColors.call(o,{fore:ZCOL.fore,hair:ZCOL.hair})}else if(ueb)setColors.call(o,{shoe:UCOL.shoe,fore:UCOL.fore,detail:UCOL.detail,eye:UCOL.eye});if(zom)o.glow=opts.glow==null?.3:opts.glow;if(opts.colors)setColors.call(o,opts.colors);if(own&&zom){grip(o,'L',2);grip(o,'R',2)}o.drive(u);if(opts.auto!==false)mesh.onBeforeRender=()=>o.drive(u);return o}
/* feste Farben (überschreiben die automatische Übernahme aus userData.M); null gibt den Platz wieder frei */
function setColors(c){for(const k in c){const i=SL.indexOf(k);if(i<0)continue;/* _soft: nur Vorgabe, Spiel darf überschreiben */if(c[k]==null){delete this.fix[k];continue}this.mat.userData.r3.pal[i].set(c[k]);if(!c._soft)this.fix[k]=1}return this}
/* Hand: 0 offen (Handfläche zum Körper), 1 Faust um Griff (Handfläche +x, Griffachse z), 2 Zombie-Klaue (Handfläche nach unten bei vorgestreckten Armen) */
const GR=[[0,.22,.3,.1,0],[-H,1.5,1.8,.6,.6],[H,.42,.75,.2,0]];
function grip(o,s,g){if(o.own['g'+s]===g)return;o.own['g'+s]=g;const q=GR[g],k=s==='R'?1:-1,w=o.own;w['pa'+s].rotation.y=q[0]*k;w['pa'+s].position.x=g===1?.15:0;w['fa'+s].rotation.x=q[1]*k;w['fb'+s].rotation.x=q[2]*k;w['th'+s].rotation.set(q[3]*k,0,q[4]*-1)}
/* Schulterpolster, Platte und Taschen (armDet) an den schmaleren Rumpf anpassen – einmal, sobald sie entstehen */
function gear(u){const a=u.ad;a.pads.forEach((m,i)=>{m.scale.set(.86,.6,.8);m.position.set(.1,30.7,(i?1:-1)*5.9);m.rotation.x=(i?1:-1)*.42});a.plate.scale.set(.8,.8,.72);a.plate.position.set(4.25,25,0);for(const m of a.pou){m.scale.set(.8,.8,.8);m.position.x=4.1;m.position.y=21.2;m.position.z*=.8}}
function driveHum(u){const M=u.M,r=this.mat.userData.r3,p=r.pal,f=this.fix;
  if(this.nc!==undefined&&this.nc!==u.body.children.length)lateHide(this,u);if(u.ad&&!this.gr){this.gr=1;gear(u)}
  if(!this.zom&&u.hG){grip(this,'L',u.hG[0].visible?1:0);grip(this,'R',u.hG[1].visible?1:0)}
  if(!f.skin)p[0].copy(M.skin.color);
  if(!f.shirt){const t=M.shirt.map,c=M.shirt.color;if(t!==this.shT){this.shT=t;this.shC=t?texCol(t):null}const q=this.shC;if(q)p[1].setRGB(q[0]*c.r,q[1]*c.g,q[2]*c.b);else p[1].copy(c)}
  if(!f.pants){const c=M.pants.color;p[2].setRGB(c.r*.8,c.g*.8,c.b*.8)}
  if(!f.hair)p[3].copy(M.hair.color);
  if(!f.shoe&&M.shoe.color.r<.995)p[4].copy(M.shoe.color);
  if(!f.fore)p[5].copy(u.fores&&u.fores[0].material===M.shirt?p[1]:p[0]);
  /* Überlebender: ohne Rüstung die Farben des Entwurfs, mit Rüstung deren Farbe an Jacke und Hose; Hautton im Verhältnis zur Grundhaut */
  if(this.ueb){const k=(u.dk||'||').split('|');/* T-Shirt und nackte Unterarme: Jacke bleibt wie im Entwurf */if(!f.shirt&&!(u.fores&&u.fores[0].material===M.shirt))p[1].set(UCOL.shirt);if(!f.pants&&!k[1])p[2].set(UCOL.pants);if(!f.skin){p[0].r*=.863;p[0].g*=.813;p[0].b*=.797}}
  /* Bart aus dem Figuren-Menü (0 ohne … 4 voll); ohne eigene Wahl trägt der Überlebende seinen Vollbart */if(this.ueb)r.bart.value=u.bart==null?4:u.bart;
  r.hair.value=u.bald?-1:!u.hairM||u.hairM.visible?(u.kurz?.3:1):(u.helm&&u.helm.visible)||(u.hat&&u.hat.visible)?0:-1;
  const e=M.skin.emissive,m=this.mesh.material;m.emissive.copy(e);m.emissiveIntensity=M.skin.emissiveIntensity*(u.burn?1:.6);
  if(this.zom){const g=this.glow;r.glow.setRGB(g,g*.82,g*.23)}}
/* Hunde: Vorderläufe knicken am Handwurzelgelenk nach hinten, Hinterläufe am Sprunggelenk nach vorn */
function driveDog(u){const w=this.own;w.tl.rotation.set(u.tail.rotation.x,u.tail.rotation.y,-1.1-u.tail.rotation.z);/* Rute hebt sich im Lauf nach hinten */for(let i=0;i<4;i++){const q=u.knees[i],k=q.rotation.z-(q.userData.b||0);(i===0?w.k0:i===1?w.k1:i===2?w.k2:w.k3).rotation.z=i<2?k:-k*.7}const p=this.mat.userData.r3.pal,f=this.fix;if(u.dm){p[0].copy(u.dm[0].color);p[1].copy(u.dm[1].color);p[2].copy(u.dm[2].color);p[4].copy(u.dm[1].color)}}
function dispose(){const m=this.mesh;if(m.parent)m.parent.remove(m);m.skeleton.dispose();this.mat.dispose();if(m.userData.mf)m.userData.mf.dispose();const q=this.pack;if(q){if(q.parent)q.parent.remove(q);this.pmat.dispose();if(q.userData.mf)q.userData.mf.dispose();this.pack=null}if(this.own)for(const k of ['paL','paR','tl','k0','k1','k2','k3'])if(this.own[k]&&this.own[k].parent)this.own[k].parent.remove(this.own[k])}
/* Bequem: Modell an eine Figur aus mkFig/mkDog hängen und deren alte Körperteile unsichtbar machen (Ebene 31, visible bleibt für das Spiel lesbar).
   Zubehör (Helm, Weste, Mütze, Rucksack, Waffen, Bart, Leuchtaugen …) bleibt sichtbar. */
function attach(f,kind,opts){const u=f.userData;if(u.r3)return u.r3;opts=Object.assign({},opts,{u});const o=make(kind,opts);f.add(o.mesh);o.old=[];const hide=q=>{if(q&&q.isMesh&&q!==o.mesh){q.layers.mask=1<<31;q.castShadow=false;o.old.push(q)}};
  if(o.dog){const keep=new Set();for(const g of [u.pack,u.s1,u.s2,u.n1&&u.n1.parent,u.dr&&u.dr.G,u.ld&&u.ld[0].parent])if(g)g.traverse(c=>keep.add(c));if(u.lamp)keep.add(u.lamp);if(u.n1){const N=u.n1.parent;N.position.set(9.7,2.6,0);N.scale.setScalar(1.06)}if(u.s1)u.s1.scale.z=u.s2.scale.z=1;[u.body].forEach(b=>b.traverse(c=>{if(!keep.has(c))hide(c)}))}
  else{const M=u.M,S=new Set([M.skin,M.shirt,M.pants,M.hair,M.shoe,M.eyeW,M.eyeP,M.lip,M.dark]);u.body.traverse(c=>{if(c.isMesh&&S.has(c.material)&&c!==u.hood)hide(c)});for(const b of u.brows||[])hide(b);
    if(u.vest&&K.weste){o.vg=u.vest.geometry;o.vp=u.vest.position.clone();u.vest.geometry=K.weste.g;u.vest.position.set(0,0,0);/* Schnitt an die eigenen Figuren anpassen */if(o.zom){u.vest.scale.set(.9,1,.95)}else if(o.ueb){u.vest.scale.set(1.14,1,1.04);u.vest.position.x=.1}}
    for(const c of u.body.children)if(c.isMesh&&!S.has(c.material)&&Math.abs(c.position.y-19.7)<.06&&c.position.x===0&&c!==u.vest)hide(c)}
  o.nc=u.body.children.length;u.r3=o;if(o.ueb)packMesh(o);/* Leuchtaugen an die Augen des neuen Kopfes setzen */if(o.zom&&u.zG)u.zG.forEach((g,i)=>g.position.set(3.35,-.06,i?.93:-.93));return o}
/* Teile, die das Spiel nach dem Anhängen aus Figurenmaterial ergänzt (Bauch des Brutes), ebenfalls ausblenden */
function lateHide(o,u){o.nc=u.body.children.length;const M=u.M;for(const c of u.body.children)if(c.isMesh&&c!==u.hood&&(c.material===M.shirt||c.material===M.skin||c.material===M.pants)&&c.layers.mask===1){c.layers.mask=1<<31;c.castShadow=false;o.old.push(c)}}
/* Einbau in mkFig/mkDog: RIG3.auto(figur,{rk:'zrun',zom:1,…},rimMat). Vor Ende des Ladens gebaute Figuren werden nachgerüstet. */
const wait=[];
function auto(f,o,wrap){o=o||{};f.userData.r3w=wrap;if(!RIG3.on)return null;if(!RIG3.ready){wait.push([f,o,wrap]);return null}const u=f.userData,k=o.rk&&K[o.rk]?o.rk:u.dog?'rex':o.zom?'zwalk':o.ueb?'ueberlebender':'mann';try{return attach(f,k,{wrap})}catch(e){console.warn('RIG3',e);return null}}
function detach(f){const o=f.userData.r3;if(!o)return;for(const q of o.old){q.layers.mask=1;q.castShadow=true}if(o.vg){f.userData.vest.geometry=o.vg;f.userData.vest.position.copy(o.vp);f.userData.vest.scale.setScalar(1)}o.dispose();f.userData.r3=null}
const RIG3=window.RIG3={v:1,on:true,ready:false,auto,kinds:LIST,load,make,attach,detach,lod,fein:(f,v)=>f.userData.r3?setFine(f.userData.r3,v):false,rucksack:(f,v)=>{const r=f.userData.r3;if(r)packOn(r,v)},has:k=>!!K[k],info:()=>LIST.filter(k=>K[k]).map(k=>[k,K[k].j.v,K[k].j.t])};
})();
