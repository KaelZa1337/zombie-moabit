/* Messstand (Kühl-Regel in AGENTS.md, Werte in docs/LEISTUNG.md): node tests/bench.cjs <port> <szene,...> [sek] [drossel] [profil handy|pc] [hz]
   GL-Zeichenbefehle werden gezählt und verworfen (Software-Renderer würde sonst alles überdecken); CPU = TaskDuration des Hauptthreads. */
const {chromium}=require('playwright');
const [,,port,scenes='tag,nacht,karte,menue,rucksack,lobby,hinten',secs='12',thr='4',prof='handy',hz='60']=process.argv;
(async()=>{const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--js-flags=--expose-gc','--enable-precise-memory-info','--disable-frame-rate-limit'.slice(0,0)].filter(Boolean)});
const c=await b.newContext(prof==='handy'?{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true}:{viewport:{width:1366,height:768}});
await c.route(/supabase|fonts\.g/,r=>r.abort());const p=await c.newPage();p.setDefaultTimeout(240000);let eN=0;p.on('pageerror',e=>eN++<3&&console.log('FEHLER',e.message.slice(0,200)));
await p.addInitScript(({hz})=>{window.__vtOff=1;for(const k of ['za_help','za_setup','za_dbg'])localStorage.setItem(k,'1');
 const X=window.__gl={d:0,t:0,sh:0,shT:0,f:0,px:0,on:1};const P=WebGL2RenderingContext.prototype,gp=P.getParameter;P.getParameter=function(k){return k===37446?'Adreno (TM) 660':k===37445?'Qualcomm':gp.call(this,k)};
 let shadow=0;const bf=P.bindFramebuffer;P.bindFramebuffer=function(t,f){this.__fb=f;return bf.call(this,t,f)};const vp=P.viewport;P.viewport=function(x,y,w,h){this.__w=w;this.__h=h;return vp.call(this,x,y,w,h)};
 const cnt=(g,m,n,i)=>{const tr=(m===4?n/3:m===5||m===6?n-2:0)*(i||1);if(g.__fb&&g.__w===g.__h){X.sh++;X.shT+=tr}else{X.d++;X.t+=tr}};
 const w=(k,f)=>{const o=P[k];P[k]=function(...a){f(this,a);if(window.__real)return o.apply(this,a)}};
 w('drawElements',(g,a)=>cnt(g,a[0],a[1]));w('drawArrays',(g,a)=>cnt(g,a[0],a[2]));w('drawElementsInstanced',(g,a)=>cnt(g,a[0],a[1],a[4]));w('drawArraysInstanced',(g,a)=>cnt(g,a[0],a[2],a[3]));
 const cl=P.clear;P.clear=function(m){if(!this.__fb){X.f++;X.px+=(this.__w*this.__h)||0}return cl.call(this,m)};
 if(+hz!==60){const q=[];let id=0;window.requestAnimationFrame=f=>{q.push([++id,f]);return id};window.cancelAnimationFrame=i=>{const k=q.findIndex(z=>z[0]===i);if(k>=0)q.splice(k,1)};const ch=new MessageChannel();let nx=performance.now();const step=1000/+hz;ch.port1.onmessage=()=>{const n=performance.now();if(n>=nx){nx=Math.max(nx+step,n-step);const l=q.splice(0);for(const [,f] of l)f(n)}setTimeout(()=>ch.port2.postMessage(0),0)};ch.port2.postMessage(0)}
},{hz});
await p.goto('http://127.0.0.1:'+port+'/');await p.waitForFunction(()=>!document.querySelector('#goSolo').disabled);
const cdp=await c.newCDPSession(p);await cdp.send('Performance.enable');
const met=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
const meas=async n=>{await cdp.send('Emulation.setCPUThrottlingRate',{rate:+thr});await p.waitForTimeout(2500);const a=await met(),g0=await p.evaluate(()=>({...__gl}));await p.waitForTimeout(+secs*1000);const e=await met(),g=await p.evaluate(()=>({...__gl,q:window.__zdbg&&__zdbg().zs.length}));await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});const s=e.Timestamp-a.Timestamp,f=g.f-g0.f||1;
 const o={szene:n,cpu:+((e.TaskDuration-a.TaskDuration)/s*1000).toFixed(0),js:+((e.ScriptDuration-a.ScriptDuration)/s*1000).toFixed(0),bps:+(f/s).toFixed(1),dc:Math.round((g.d-g0.d)/f),dcS:Math.round((g.d-g0.d+g.sh-g0.sh)/s),tri:Math.round((g.t-g0.t)/f),triS:Math.round((g.t-g0.t+g.shT-g0.shT)/s),sh:Math.round((g.sh-g0.sh)/s),mpxS:+((g.px-g0.px)/s/1e6).toFixed(1),heap:+(e.JSHeapUsedSize/1e6).toFixed(0),z:g.q};console.log(JSON.stringify(o));return o};
const S=scenes.split(',');if(S.includes('lobby'))await meas('lobby');
if(S.some(s=>s!=='lobby')){await p.locator('#goSolo').click();await p.locator('#slotP [data-s="new"]').click();await p.waitForFunction(()=>document.body.classList.contains('ingame'));await p.waitForTimeout(3000);
await p.evaluate(()=>{document.querySelector('#story button')?.click();document.querySelector('[data-br="ok"]')?.click();const d=__zdbg();d.me.tut=99;d.me.tips.all=1;d.dbgSet('hrdT',1e9);d.base.nightAt=Date.now()+36e5});
const walk=async(ph,cx,cy)=>p.evaluate(([ph,cx,cy])=>{const d=__zdbg();clearInterval(window.__w);for(const z of d.zs)z.dead=1;let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;d.P.x=cx;d.P.y=cy;let i=0,o=[cx,cy];for(let n=0;n<26&&i<400;i++){const a=rnd()*6.283,r=140+rnd()*700,x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;if(!d.freeC(x,y,14))continue;const z=d.mkZ(['walker','walker','runner','brute'][n%4],x,y,1,false);z.rise=1;z.hp=z.max=1e6;z.dmg=0;d.zs.push(z);n++}
 let k=0;window.__w=setInterval(()=>{const D=__zdbg();D.P.hp=1e6;D.P.dead=0;D.P.grabT=0;D.me.hun=D.me.thi=100;k++;const a=Math.floor(k/50)%4;D.inp.mx=[1,0,-1,0][a];D.inp.my=[0,1,0,-1][a];if(ph==='nacht')D.dbgSet('nightA',.78)},40)},[ph,cx,cy]);
const real=await p.evaluate(()=>{const d=__zdbg();return[d.BX,d.BY]});
for(const s of S){if(s==='lobby')continue;if(s==='tag')await walk('tag',2100,2300);else if(s==='nacht')await walk('nacht',2100,2300);else if(s==='base'){await walk('tag',real[0]+60,real[1]+110)}
 else if(s==='karte'){await walk('tag',2100,2300);await p.evaluate(()=>bigMapOpen())}else if(s==='menue'){await p.evaluate(()=>{document.querySelector('#bmx')?.click();openSheet('opt')})}else if(s==='rucksack'){await p.evaluate(()=>{closeAll();document.querySelector('#bmx')?.click();document.querySelector('#bBag').click()})}
 else if(s==='hinten'){await p.evaluate(()=>{closeAll();document.querySelector('#invP')?.classList.remove('on');Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange',{bubbles:true}))})}
 await meas(s)}}
await b.close()})().catch(e=>{console.log('ABBRUCH',e.message.slice(0,400));process.exit(1)});
