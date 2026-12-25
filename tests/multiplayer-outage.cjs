/* M2 (25.12.2026): Der Host ist 60 s weg, Gäste looten und bauen weiter – nichts geht verloren, nichts zählt doppelt.
   Teil 1: der Host sendet noch, empfängt aber 40 s nichts (Leitung hängt in eine Richtung). Teil 2: der Host ist 60 s ganz weg, ein Gast übernimmt, der alte Host kommt als Gast zurück.
   Aufruf wie die anderen Mehrspieler-Tests (HTTP-Server auf ZPORT oder 8765). */
const URL0='http://127.0.0.1:'+(process.env.ZPORT||8765)+'/',ZF=process.env.CI?3:1;
const assert=require('node:assert/strict'),{chromium}=require('playwright'),broker=require('aedes')(),{WebSocketServer,createWebSocketStream}=require('ws');
const server=new WebSocketServer({host:'127.0.0.1',port:0});server.on('connection',s=>{const t=createWebSocketStream(s);t.on('error',()=>{});broker.handle(t)});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms,what){const t0=Date.now();let v;while(Date.now()-t0<ms*ZF){v=await fn();if(v===true)return;await wait(300)}throw new Error(what+' – zuletzt: '+JSON.stringify(v))}
(async()=>{
 await new Promise((a,b)=>{server.once('listening',a);server.once('error',b)});
 const browser=await chromium.launch({executablePath:process.env.ZOMBIE_CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']}),errors=[];
 try{
  const open=async name=>{const c=await browser.newContext({viewport:{width:480,height:320}});await c.route(/supabase|fonts\.g/,r=>r.abort());const p=await c.newPage();p.on('pageerror',e=>errors.push(name+': '+e.message));
   await p.addInitScript(u=>{window.__MQB=[u];window.__vtOff=1;for(const k of ['za_help','za_setup','za_dbg'])localStorage.setItem(k,'1');localStorage.setItem('za_devopt',JSON.stringify({q:0,aatk:0,aloot:0,aeat:0}));
    /* Ausfall: solange __off gesetzt ist, scheitert jeder Verbindungsaufbau */const W=window.WebSocket;window.WebSocket=new Proxy(W,{construct(T,a){if(window.__off)throw new Error('offline');return new T(...a)}})},'ws://127.0.0.1:'+server.address().port+'/mqtt');
   await p.goto(URL0,{waitUntil:'commit',timeout:120000});await p.bringToFront();await p.locator('#goMulti').click({timeout:120000});await p.locator('#netName').fill(name);return p};
  const host=await open('Host');await host.locator('#netHostB').click();await host.locator('#slotP [data-s="new"]').click();const code=await host.locator('#netStat .code').textContent({timeout:30000*ZF});
  const A=await open('GastA'),B=await open('GastB');for(const g of [A,B]){await g.bringToFront();await g.locator('#netCode').fill(code);await g.locator('#netJoinB').click();await until(async()=>(await g.locator('#lobGo').textContent())==='Bereit',45000,'Lobby');await g.locator('#lobGo').click()}
  await host.bringToFront();await until(async()=>/alle bereit/.test(await host.locator('#lobGo').textContent()),45000,'alle bereit');await host.locator('#lobGo').click();
  const all=[host,A,B],front=async()=>{for(const p of all){await p.bringToFront();await wait(250)}};
  for(const p of all)await until(()=>p.evaluate(()=>document.body.classList.contains('ingame')),60000,'Spielstart');
  await host.evaluate(()=>{const d=__zdbg();d.op(b=>{b.nightAt=Date.now()+9e6;b.res.wood=60;b.res.metal=200;b.b.store=3})});
  for(const p of all)await p.evaluate(()=>{const d=__zdbg();d.P.hp=1e9;d.me.cash=5000;d.me.opt.jask=0});
  const st=p=>p.evaluate(()=>{const b=__zdbg().base;return{w:b.res.wood,m:b.res.metal,t:b.traps.length,g:b.guards.map(g=>g.n).sort().join(),q:Object.keys(b.bq).sort().join()}});
  await until(async()=>{await front();return (await st(A)).w===60&&(await st(B)).w===60},30000,'gleicher Ausgangsstand');
  /* bauen und einzahlen wie im Spiel: über doAction, das eine Base-Änderung (op) auslöst */
  const trap=(p,i)=>p.evaluate(i=>{const d=__zdbg();d.P.x=d.BX+(i-3)*60;d.P.y=d.BY+d.BH+120;const n=d.base.traps.length;d.doAction('trap:wire');return d.base.traps.length-n},i),give=(p,n)=>p.evaluate(n=>__zdbg().op(b=>{b.res.wood+=n}),n);
  /* looten: Auto in der Stadt, wird für alle als leer gemeldet */
  const loot=p=>p.evaluate(()=>{const d=__zdbg(),c=d.cars.find(c=>!(c.cd>0)&&c.id);d.doAct(c);return[c.id,c.cd>0]}),cd=(p,id)=>p.evaluate(id=>{const c=__zdbg().cars.find(c=>c.id===id);return c.cd>0},id);
  const cost=await A.evaluate(()=>{const d=__zdbg(),b=JSON.parse(JSON.stringify(d.base.res));return b.wood});
  /* Teil 1: Host hört 40 s nichts */
  /* gezählt wird ab dem Verstummen: nach 30 s gibt der Host die Gäste auf, 15 s später übernähme einer – auf langsamen Rechnern dauerten Bauen und Seitenwechsel sonst bis dahin */await host.evaluate(()=>{const M=__zdbg().MQ;window.__on=M.onMsg;M.onMsg=()=>{}});const off=Date.now();
  assert.equal(await trap(A,0),1,'trap placed');assert.equal(await trap(B,1),1);await give(A,7);await give(B,5);const l1=await loot(A);assert.equal(l1[1],true);const w1=await st(A);
  {let d=0;while(Date.now()-off+d<40000){const a=Date.now();await front();d=Date.now()-a}await wait(Math.max(0,40000-(Date.now()-off)))}
  assert.equal((await st(host)).t,0,'the host knows nothing yet');assert.equal((await st(A)).t,1,'the guest keeps its own trap in view');
  await host.evaluate(()=>{__zdbg().MQ.onMsg=window.__on});
  await until(async()=>{await front();const s=await Promise.all(all.map(st));return s.every(q=>q.t===2&&JSON.stringify(q)===JSON.stringify(s[0]))&&await cd(host,l1[0])||s},60000,'nach der Störung überall derselbe Stand');
  const s1=await st(host),per=(60+7-w1.w);/* Holz je Falle */assert.equal(s1.w,60+7+5-2*per,'both traps paid once, both gifts counted once');
  for(let i=0;i<4;i++){await front();await wait(500)}assert.deepEqual(await st(host),s1,'nothing is applied a second time');
  console.log('M2 part 1: the host missed 40 s of messages; both traps, the wood of both guests and the looted car arrived once.');
  /* Teil 2: Host 60 s ganz weg, ein Gast übernimmt */
  await host.evaluate(()=>{window.__off=1;__zdbg().MQ.ws.close()});const t0=Date.now();
  await trap(A,2);await trap(B,3);await give(A,4);await give(B,3);const l2=await loot(B);
  while(Date.now()-t0<25000)await front();await trap(A,4);await give(B,2);
  while(Date.now()-t0<60000)await front();
  const hs=await Promise.all([A,B].map(p=>p.evaluate(()=>__zdbg().NET.host)));assert.equal(hs.filter(Boolean).length,1,'one guest took over');
  await host.evaluate(()=>{window.__off=0});
  await until(async()=>{await front();const s=await Promise.all(all.map(st)),h=await host.evaluate(()=>__zdbg().NET.host);return !h&&s.every(q=>q.t===5&&JSON.stringify(q)===JSON.stringify(s[0]))&&await cd(A,l2[0])||[h,...s]},120000,'nach dem Host-Wechsel überall derselbe Stand');
  const s2=await st(A);assert.equal(s2.w,s1.w-3*per+4+3+2,'every change counted exactly once after the host change');
  for(let i=0;i<4;i++){await front();await wait(500)}for(const p of all)assert.deepEqual(await st(p),s2);
  /* bestätigt wird mit dem nächsten regelmäßigen Stand: nichts darf offen bleiben */await until(async()=>{await front();const o=await Promise.all(all.map(p=>p.evaluate(()=>(__zdbg().NET.pend||[]).map(q=>[q.q,q.d]))));return o.every(q=>!q.length)||o},20000,'nothing left open');
  console.log('M2 part 2: host away for 60 s, a guest took over; three traps, all wood and the looted car are there exactly once for all three.');
  /* Teil 3: Der Host hört wieder nichts, beide Gäste ändern etwas und übernehmen gleichzeitig: genau einer bleibt Host, die Änderungen beider sind genau einmal da */
  {const H=await Promise.all(all.map(p=>p.evaluate(()=>__zdbg().NET.host))),h=all[H.indexOf(true)],[g1,g2]=all.filter(p=>p!==h);assert.ok(h,'a host exists');
   await h.evaluate(()=>{const M=__zdbg().MQ;window.__on=M.onMsg;M.onMsg=()=>{}});await give(g1,6);await give(g2,8);const u=await trap(g2,5);assert.equal(u,1);
   for(const p of [g1,g2])await p.evaluate(()=>{const M=__zdbg().MQ;window.__on=M.onMsg;M.onMsg=()=>{}});assert.deepEqual(await Promise.all([g1,g2].map(p=>p.evaluate(async()=>{const d=__zdbg();await d.netTakeover();return d.NET.host}))),[true,true],'both guests think they are the host');
   /* wieder Empfang: die Übernahme hat onMsg neu gesetzt */await h.evaluate(()=>{__zdbg().MQ.onMsg=window.__on});
   await until(async()=>{await front();const s=await Promise.all(all.map(st)),k=await Promise.all(all.map(p=>p.evaluate(()=>__zdbg().NET.host)));return k.filter(Boolean).length===1&&s.every(q=>q.t===6&&JSON.stringify(q)===JSON.stringify(s[0]))||[k,...s]},120000,'nach doppelter Übernahme überall derselbe Stand');
   const s3=await st(A);assert.equal(s3.w,s2.w+6+8-per,'nothing lost, nothing doubled');for(let i=0;i<6;i++){await front();await wait(500)}for(const p of all)assert.deepEqual(await st(p),s3);
   console.log('M2 part 3: both guests took over at the same time; one host remains and the changes of both are there exactly once.')}
  assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close();broker.close()}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
