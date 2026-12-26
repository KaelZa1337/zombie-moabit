/* Port des lokalen Testservers: ZPORT erlaubt eine zweite Prüfung neben der laufenden Entwicklung */const URL0='http://127.0.0.1:'+(process.env.ZPORT||8765)+'/';
/* CI-Rechner sind rund viermal langsamer: dort nur längere Obergrenzen, gleiche Bedingungen */const ZF=process.env.CI?3:1;
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { expect } = require('@playwright/test');
const broker = require('aedes')();
const { WebSocketServer, createWebSocketStream } = require('ws');
const server = new WebSocketServer({host:'127.0.0.1', port:0});
server.on('connection', socket => broker.handle(createWebSocketStream(socket)));
const publishers = new Map();
const guestPositions = new Set();
broker.on('publish',(packet,client)=>{
 if (!client) return;
 try {
  const payload = JSON.parse(packet.payload.toString());
  const m = payload.m ?? payload;
  if (!m?.t) return;
  if (m.t==='pos'&&packet.topic.endsWith('/h')) guestPositions.add(client.id);
  if (!publishers.has(m.t)) publishers.set(m.t,new Set());
  publishers.get(m.t).add(client.id);
 } catch {}
});
(async () => {
 await new Promise((resolve,reject)=>{
  server.once('listening',resolve);
  server.once('error',reject);
 });
 const url = 'ws://127.0.0.1:'+server.address().port+'/mqtt';
 const browser = await chromium.launch({
  executablePath: process.env.ZOMBIE_CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader']
 });
 const errors=[];
 try {
  async function lobby(name,context){
   /* Hochformat 01: der Gast spielt am hochkant gehaltenen Handy, der Host am PC */context??=await browser.newContext(name==='Testgast'?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:800,height:500}});
   await context.route(/supabase\.co/,r=>r.abort());
   const page=await context.newPage();
   page.on('pageerror',e=>errors.push(name+': '+e.message));
   await page.addInitScript(endpoint=>{
    window.__MQB=[endpoint];
    localStorage.setItem('za_help','1');
    localStorage.setItem('za_setup','1');
    localStorage.setItem('za_devopt',JSON.stringify({q:0}));
   },url);
   await page.goto(URL0,{waitUntil:'domcontentloaded',timeout:120000*ZF});
   /* Vordergrund: im Hintergrund lädt der Tab auf langsamen Rechnern kaum weiter */await page.bringToFront();await page.locator('#goMulti').click({timeout:240000*ZF});
   await page.locator('#netName').fill(name);
   return page;
  }
  const guest=await lobby('Testgast');
  const host=await lobby('Testhost');
  await host.locator('#netHostB').click();
  await host.locator('#slotP [data-s="new"]').click();
  const code=await host.locator('#netStat .code').textContent({timeout:30000*ZF});
  console.log('Host lobby ready');
  await guest.bringToFront();
  await guest.locator('#netCode').fill(code);
  await guest.locator('#netJoinB').click();
  await expect(guest.locator('#lobGo')).toHaveText('Bereit',{timeout:45000*ZF});
  const duplicateGuest=await lobby('Zweiter Gast',guest.context());
  await duplicateGuest.locator('#netCode').fill(code);
  await duplicateGuest.locator('#netJoinB').click();
  await expect(duplicateGuest.locator('#netStat')).toContainText('Charakter ist in einem anderen Tab geöffnet',{timeout:45000*ZF});
  await expect(duplicateGuest.locator('#lobGo')).toBeDisabled();
  await guest.bringToFront();

  await guest.locator('#lobGo').click();
  await expect(host.locator('#lobGo')).toHaveText(/alle bereit/,{timeout:45000*ZF});
  await host.bringToFront();
  await host.locator('#lobGo').click();
  await expect(host.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
  await expect(guest.locator('body')).toHaveClass(/ingame/,{timeout:45000*ZF});
  // Lagebesprechung wie ein Spieler beenden („Los geht’s“ beim Host); sonst schließt sie erst nach 180 s und verdeckt die Knöpfe.
  // Das Story-Fenster kann erst kurz nach Spielstart erscheinen und den Knopf verdecken: so lange wegklicken, bis „Los geht’s“ frei klickbar ist.
  {const t0=Date.now();let done=false;while(!done&&Date.now()-t0<30000*ZF){if(await host.locator('#stOk').isVisible()){await host.locator('#stOk').click().catch(()=>{});await host.waitForTimeout(300);continue}
   const go=host.locator('#brief [data-br="go"]');if(await go.isVisible()){done=await go.click({timeout:1500}).then(()=>true,()=>false)}
   // Sind beide schon bereit, endet die Besprechung von selbst und der erste Teamauftrag erscheint unter der Minimap.
   else if(await host.locator('#tmc').isVisible()||!(await host.locator('#brief').isVisible()))done=true;if(!done)await host.waitForTimeout(300)}
   // Wird das Overlay laufend neu aufgebaut (Bereit-Zähler), ist der Knopf nie „stabil“: dann denselben Klick direkt im DOM auslösen.
   if(!done)assert.equal(await host.evaluate(()=>{const b=document.querySelector('#brief [data-br="go"]');if(b)b.click();return !!b||getComputedStyle(document.querySelector('#brief')).display==='none'}),true,'briefing can be closed')}
  await expect(guest.locator('#brief')).toBeHidden({timeout:45000*ZF});
  /* Mehrspieler 08: der Gast meldet seine Position einzeln (pos), der Host schickt alle gebündelt (pl) *//* Kennungen: genau ein Host bündelt, und wer pos sendet, ist nie der Host. Auf langsamen Rechnern kann der Gast sich schon neu verbunden haben, dann hat er zwei Kennungen */await expect.poll(()=>{const p=[...publishers.get('pos')||[]],l=[...publishers.get('pl')||[]];return[p.length>0,l.length,p.some(id=>l.includes(id))].join()},{timeout:45000*ZF}).toBe('true,1,false');
  assert.ok(guestPositions.size>=1);
  const oldGuestId=[...guestPositions].pop(),ids0=guestPositions.size;
  await new Promise(resolve=>broker.clients[oldGuestId].close(resolve));
  await guest.bringToFront();
  /* neue Kennung nach dem Abbruch; langsame CI-Rechner verbinden auch zweimal neu */await expect.poll(()=>guestPositions.size,{timeout:45000*ZF}).toBeGreaterThan(ids0);
  await expect(guest.locator('body')).toHaveClass(/ingame/);
  const slotId=await host.evaluate(()=>JSON.parse(localStorage.getItem('za_slots')).find(s=>s.mode==='multi').id);
  await guest.evaluate(id=>localStorage.setItem('za_base_'+id,JSON.stringify({res:{wood:99999},wave:42})),slotId);
  if(await guest.locator('#stOk').isVisible())await guest.locator('#stOk').click();
  // Beenden: erst wenn das Menü offen und „Beenden“ sichtbar ist; jeden Bestätigungsdialog annehmen, notfalls erneut klicken.
  await guest.bringToFront();
  // Ergebnisorientiert: so lange „Beenden“ auslösen, bis die Seite tatsächlich neu geladen ist. Erkannt wird das an einer Markierung im
  // Fenster, die beim Neuladen verschwindet (das domcontentloaded-Ereignis kommt auf langsamen Rechnern teils erst viel später an).
  let quitDialogs=0;const acceptQuit=dialog=>{quitDialogs++;dialog.accept().catch(()=>{})};guest.on('dialog',acceptQuit);
  await guest.evaluate(()=>{window.__qMark=1});
  const fresh=()=>Promise.race([guest.evaluate(()=>!window.__qMark).catch(()=>true),new Promise(r=>setTimeout(()=>r(false),3000))]);
  let gone=false;
  for(let i=0;i<6&&!gone;i++){
   // Mögliche Overlays wie ein Spieler schließen: Story, „Dein Team“ nach der Besprechung, offenes Popup.
   for(const sel of ['#stOk','#brief [data-br="ok"]','#brief [data-br="go"]'])if(await guest.locator(sel).isVisible().catch(()=>false))await guest.locator(sel).click({timeout:3000}).catch(()=>{});
   if(!await guest.locator('[data-a="quit"]').isVisible().catch(()=>false)){/* HUD 05: am Handy liegen die Einstellungen im Menü */await guest.locator('#bMen').click({timeout:5000}).catch(()=>{});await guest.locator('#tabs [data-t="opt"]').click({timeout:5000}).catch(()=>{})}
   // Ab dem zweiten Versuch denselben Knopf direkt im DOM auslösen (CI-Rechner: Klicksimulation traf ihn teils nicht); der echte Beenden-Handler samt Bestätigung läuft trotzdem.
   const clicked=i===0?await guest.locator('[data-a="quit"]').click({timeout:8000}).then(()=>true,()=>false):await guest.evaluate(()=>{let q=document.querySelector('[data-a="quit"]');if(!q||q.offsetParent===null){openSheet('opt');q=document.querySelector('[data-a="quit"]')}if(!q)return false;setTimeout(()=>q.click(),0);return true}).catch(()=>false);
   const t0=Date.now();while(!(gone=await fresh())&&Date.now()-t0<15000*ZF)await guest.waitForTimeout(300).catch(()=>{});
   if(!gone)console.log('quit attempt',i+1,'clicked',clicked,'dialogs',quitDialogs,await guest.evaluate(()=>{const q=document.querySelector('[data-a="quit"]'),s=document.querySelector('#bMen'),top=e=>{if(!e)return null;const r=e.getBoundingClientRect();const x=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return x?(x.id||x.className||x.tagName)+(x.closest('[id]')?'@'+x.closest('[id]').id:''):'none'};const ov=[...document.querySelectorAll('body>div[id]')].filter(e=>{const c=getComputedStyle(e);return c.display!=='none'&&c.visibility!=='hidden'&&(c.position==='fixed'||c.position==='absolute')&&e.getBoundingClientRect().width>window.innerWidth*.5&&e.getBoundingClientRect().height>window.innerHeight*.5}).map(e=>e.id);return JSON.stringify({quit:!!q,qVis:q&&q.offsetParent!==null,qTop:top(q),set:!!s,setTop:top(s),ov,body:document.body.className})}).catch(e=>'eval '+e.message));
  }
  if(!gone)throw new Error('guest did not reload after quit (dialogs '+quitDialogs+')');
  await guest.waitForLoadState('domcontentloaded',{timeout:120000*ZF});guest.off('dialog',acceptQuit);
  assert.equal(await guest.evaluate(id=>JSON.parse(localStorage.getItem('za_base_'+id)).res.wood,slotId),99999);
  assert.ok(await guest.evaluate(id=>localStorage.getItem('za_me_'+id),slotId));
  assert.deepEqual(errors,[]);
  console.log('Guest quit preserved the existing base and saved the character.');
  await duplicateGuest.bringToFront();
  await duplicateGuest.locator('#netJoinB').click();
  await expect(duplicateGuest.locator('#lobGo')).toHaveText('Ins laufende Spiel',{timeout:45000*ZF});
  await duplicateGuest.locator('#lobGo').click();
  await expect(duplicateGuest.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
  await duplicateGuest.close();
  console.log('A second guest tab could play the character only after the first left.');


  // Echte Browser drosseln den laufenden Spiel-Tab im Hintergrund, Headless-Chromium nicht: Ohne das nimmt das laufende Spiel
  // dem neuen Tab im selben Renderer auf dem CI-Rechner gelegentlich alle Rechenzeit (page.goto > 120 s). Die Tab-Sperre (Web Locks) bleibt dabei bestehen.
  const hostCdp=await host.context().newCDPSession(host);
  await hostCdp.send('Page.setWebLifecycleState',{state:'frozen'});
  let secondHost;
  try{secondHost=await lobby('Zweiter Host',host.context())}
  finally{await hostCdp.send('Page.setWebLifecycleState',{state:'active'})}
  const existingSlot=secondHost.locator('#slotP .slotb[data-s="'+slotId+'"]');
  await secondHost.locator('#netHostB').click();
  await existingSlot.click();
  await expect(secondHost.locator('#netStat')).toContainText('in einem anderen Tab geöffnet',{timeout:30000*ZF});
  await host.close();
  // Die Tab-Sperre des geschlossenen Tabs wird asynchron frei: meldet der Slot noch „anderer Tab“, erneut versuchen.
  for(let k=0;k<4;k++){await secondHost.locator('#netHostB').click();await existingSlot.click();
   try{await expect(secondHost.locator('#netStat .code')).toBeVisible({timeout:k<3?20000:45000});break}catch(e){if(k===3||!/anderen Tab/.test(await secondHost.locator('#netStat').textContent()||''))throw e;await secondHost.waitForTimeout(1500)}}
  const secondCode=await secondHost.locator('#netStat .code').textContent();
  await secondHost.locator('#lobGo').click();
  await expect(secondHost.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
  assert.deepEqual(errors,[]);
  console.log('A second tab could host the same save only after the first tab closed.');

  await guest.bringToFront();
  await guest.locator('#goMulti').click({timeout:120000*ZF});
  await guest.locator('#netCode').fill(secondCode);
  await guest.locator('#netJoinB').click();
  await expect(guest.locator('#lobGo')).toHaveText('Ins laufende Spiel',{timeout:45000*ZF});
  await guest.locator('#lobGo').click();
  await expect(guest.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
  await secondHost.close();
  await expect.poll(()=>guest.evaluate(id=>{
   const saved=JSON.parse(localStorage.getItem('za_base_'+id));
   return saved?.res.wood;
  },slotId),{timeout:60000*ZF}).not.toBe(99999);
  assert.deepEqual(errors,[]);
  console.log('The guest took over the save and became its writer after the host closed.');
  console.log('Guest reconnected after a forced broker disconnect and resumed publishing positions.');
  console.log('Host and guest joined, started, and both published positions via the local broker.');
 } finally {
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
 for(const socket of server.clients)socket.terminate();
 server.close();
 broker.close();
});
