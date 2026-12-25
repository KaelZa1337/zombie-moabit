/* Mehrspieler 08: ein Raum mit vielen echten Spielseiten über einen lokalen MQTT-Broker. Grafikbefehle werden verworfen und die Bilder kommen aus einem
   Zeitgeber, damit acht Spiele auf einem Rechner gleichzeitig laufen (sonst bekämen nur Seiten im Vordergrund Bilder).
   Aufruf: node tests/multiplayer-8.cjs [Spieler=8] [nur=messen]   (HTTP-Server wie bei den anderen Tests, ZPORT) */
const URL0='http://127.0.0.1:'+(process.env.ZPORT||8765)+'/';
const assert=require('node:assert/strict'),{chromium}=require('playwright'),{expect}=require('@playwright/test'),broker=require('aedes')(),{WebSocketServer,createWebSocketStream}=require('ws');
const N=+process.argv[2]||8,ONLY=process.argv[3]||'',ZF=process.env.CI?3:1;
const poll=(fn,t=30000)=>expect.poll(fn,{timeout:Math.max(t,60000)*ZF,intervals:[200]});
const IN=new Map(),OUT=new Map(),KIND=new Map();let cnt=0;
broker.on('publish',(p,c)=>{if(!c||!cnt)return;const n=p.payload.length;IN.set(c.id,(IN.get(c.id)||0)+n);const k=(String(p.payload.subarray(0,24)).match(/"t":"(\w+)"/)||[])[1]||'?',q=KIND.get(k)||[0,0];q[0]++;q[1]+=n;KIND.set(k,q)});
const server=new WebSocketServer({host:'127.0.0.1',port:0});server.on('connection',(s)=>{const st=createWebSocketStream(s),w=s.send.bind(s);const c=broker.handle(st);s.send=(d,...a)=>{if(cnt){OUT.set(c.id,(OUT.get(c.id)||0)+(d.length||0))}return w(d,...a)}});
(async()=>{await new Promise(r=>server.once('listening',r));const mq='ws://127.0.0.1:'+server.address().port+'/mqtt';
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']}),errors=[],P=[];let fail=1;
 try{
  const open=async(name,i)=>{const c=await browser.newContext(i%2?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1366,height:768}});await c.route(/supabase\.co|stat\.fake\.invalid|fonts\.g/,r=>r.abort());const p=await c.newPage();p.setDefaultTimeout(120000*ZF);p.on('pageerror',e=>errors.push(name+': '+e.message+String(e.stack).split('\n')[1]));
   await p.addInitScript(([mq])=>{window.__MQB=[mq];window.__STAT={url:'https://stat.fake.invalid'};window.__vtOff=1;for(const k of ['za_help','za_setup','za_dbg'])localStorage.setItem(k,'1');localStorage.setItem('za_devopt',JSON.stringify({q:0,aatk:0,aloot:0,aeat:0,snd:0}));
    const G=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','clear'])G[k]=function(){};
    const q=new Map();let id=0;window.requestAnimationFrame=f=>{q.set(++id,f);return id};window.cancelAnimationFrame=i=>q.delete(i);const M=new MessageChannel();window.__fr=0;M.port1.onmessage=()=>{const L=[...q.values()];q.clear();const n=performance.now();for(const f of L)try{f(n)}catch(e){setTimeout(()=>{throw e})}window.__fr++;setTimeout(()=>M.port2.postMessage(0),40)};M.port2.postMessage(0);
    setInterval(()=>{const e=document.querySelector('#day5.on');if(e)e.classList.remove('on')},300)},[mq]);
   await p.goto(URL0,{waitUntil:'commit'});await p.waitForFunction(()=>window.__zdbg&&!document.querySelector('#goMulti').disabled);await p.evaluate(()=>document.querySelector('#goMulti').click());await p.locator('#netName').fill(name);P.push(p);return p};
  const host=await open('Host',0);await host.evaluate(()=>document.querySelector('#netHostB').click());await host.locator('#slotP [data-s="new"]').waitFor();await host.evaluate(()=>document.querySelector('#slotP [data-s="new"]').click());const code=await host.locator('#netStat .code').textContent();
  for(let i=1;i<N;i++){const g=await open('Gast '+i,i);await g.locator('#netCode').fill(code);await g.evaluate(()=>document.querySelector('#netJoinB').click());await expect(g.locator('#lobGo')).toHaveText('Bereit',{timeout:60000*ZF});await g.evaluate(()=>document.querySelector('#lobGo').click())}
  const G=P.slice(1);await expect(host.locator('#lobGo')).toHaveText(/alle bereit/,{timeout:60000*ZF});
  assert.equal(await host.evaluate(()=>document.querySelectorAll('#lobList .pl').length),N,'the lobby lists everybody');for(const g of G)await expect.poll(()=>g.evaluate(()=>document.querySelectorAll('#lobList .pl').length),{timeout:30000*ZF}).toBe(N);
  await host.evaluate(()=>document.querySelector('#lobGo').click());for(const p of P)await expect(p.locator('body')).toHaveClass(/ingame/,{timeout:60000*ZF});
  for(const p of P)await p.evaluate(()=>{window.__hp=setInterval(()=>{const d=__zdbg();d.P.hp=d.S().maxHp;d.P.dead=0},60);__zdbg().dbgSet('hrdT',1e9);document.querySelector('#stOk')?.click()});
  const seen=p=>p.evaluate(()=>[...__zdbg().peers.values()].filter(q=>!q.lob&&q.x>0&&Date.now()-(q.seen||0)<4000).length);
  for(const p of P)await poll(()=>seen(p),60000).toBe(N-1);console.log(N+' players in one room, everybody sees everybody.');
  /* Messung: alle laufen, erst zusammen, dann verteilt über den Kiez */
  const go=(far)=>Promise.all(P.map((p,i)=>p.evaluate(([i,n,far])=>{clearInterval(window.__mv);const d=__zdbg(),a=i/n*6.283,r=far?1500:140,cx=d.BX+(far?Math.cos(a)*r:0),cy=d.BY+(far?Math.sin(a)*r:0);let t=0;window.__mv=setInterval(()=>{t+=.05;const q=__zdbg().P;q.x=cx+Math.cos(t+a)*(far?60:r);q.y=cy+Math.sin(t+a)*(far?60:r)},50)},[i,N,far])));
  const meas=async n=>{await new Promise(r=>setTimeout(r,3000));IN.clear();OUT.clear();KIND.clear();const f0=await Promise.all(P.map(p=>p.evaluate(()=>[__fr,__zdbg().zs.length])));cnt=1;const t0=Date.now();await new Promise(r=>setTimeout(r,10000));cnt=0;const s=(Date.now()-t0)/1000,f1=await Promise.all(P.map(p=>p.evaluate(()=>__fr))),up=[...IN.values()].sort((a,b)=>b-a),dn=[...OUT.values()].sort((a,b)=>b-a);
   const r={szene:n,hostUp:+(up[0]/s/1024).toFixed(1),gastUp:+(up.slice(1).reduce((a,b)=>a+b,0)/Math.max(1,up.length-1)/s/1024).toFixed(1),gastDown:+(dn.slice(0,-1).reduce((a,b)=>a+b,0)/Math.max(1,dn.length-1)/s/1024).toFixed(1),bps:f1.map((v,i)=>Math.round((v-f0[i][0])/s)).join(),z:f0[0][1],art:[...KIND].sort((a,b)=>b[1][1]-a[1][1]).slice(0,5).map(([k,q])=>k+' '+(q[1]/s/1024).toFixed(1)+'KB/s ('+(q[0]/s).toFixed(0)+'/s)').join(', ')};console.log(JSON.stringify(r));return r};
  await go(0);const near=await meas('zusammen');await go(1);const far=await meas('verteilt');
  if(ONLY==='messen'){fail=0;return}
  /*STEPS*/
  assert.deepEqual(errors,[]);fail=0;console.log('Mehrspieler 08: '+N+' players passed.');
 }catch(e){console.error(e);console.error('page errors',errors.slice(0,5))}finally{await browser.close();server.close();broker.close();process.exit(fail)}
})();
