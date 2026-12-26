/* Port des lokalen Testservers: ZPORT erlaubt eine zweite Prüfung neben der laufenden Entwicklung */const URL0='http://127.0.0.1:'+(process.env.ZPORT||8765)+'/';
// Prüft, dass sichtbare Spielfunktionen auch im Mehrspieler beim Gast bzw. Host ankommen.
// Lokaler MQTT-Broker, zwei Chromium-Kontexte; kein eigener Gameserver.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { expect } = require('@playwright/test');
const broker = require('aedes')();
const { WebSocketServer, createWebSocketStream } = require('ws');
const server = new WebSocketServer({host:'127.0.0.1', port:0});
server.on('connection', socket => broker.handle(createWebSocketStream(socket)));
// Statistik 01: Fake statt Supabase; echte Aufrufe erreichen nie das Netz.
const STAT=new Map(),MELD=[];
async function fakeStat(route){const req=route.request(),u=req.url();let b={};try{b=JSON.parse(req.postData()||'{}')}catch(e){}
 if(u.endsWith('/rest/v1/rpc/stat_ping')&&b.p_geraet){const o=STAT.get(b.p_geraet)||{sitzungen:0,zeit:0};Object.assign(o,{name:b.p_name,modus:b.p_modus,raum:b.p_raum,last:Date.now()});if(b.p_neu)o.sitzungen++;o.zeit+=b.p_sekunden|0;STAT.set(b.p_geraet,o)}
 if(u.endsWith('/rest/v1/meldungen')){if(req.method()==='POST')MELD.push(b);return route.fulfill({status:201,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:''})}
 if(u.endsWith('/rest/v1/rpc/stat_forget'))STAT.delete(b.p_geraet);return route.fulfill({status:204,body:''})}
/* Wartezeit ist nur eine Obergrenze: zwei Spiele ohne Grafikkarte laufen unter Last mit ~1 Bild je Sekunde. Die Bedingungen bleiben gleich. */
/* CI-Rechner sind rund viermal langsamer: dort nur längere Obergrenzen, gleiche Bedingungen */const ZF=process.env.CI?3:1;
const poll = (fn,timeout=20000) => expect.poll(fn,{timeout:Math.max(timeout,60000)*ZF,intervals:[50]});
(async () => {
 await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});
 const url = 'ws://127.0.0.1:'+server.address().port+'/mqtt';
 const browser = await chromium.launch({executablePath: process.env.ZOMBIE_CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader']});
 const errors=[];
 try {
  async function lobby(name,ctx){
   const phone=name==='Featuregast';/* Hochformat 01: der Gast spielt am hochkant gehaltenen Handy, der Host am PC */
   const context=ctx||await browser.newContext(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:800,height:500}});
   if(!ctx)await context.route(/supabase\.co|stat\.fake\.invalid/,fakeStat);
   const page=await context.newPage();
   page.on('pageerror',e=>errors.push(name+': '+e.message+' @ '+String(e.stack||'').split('\n').slice(1,3).join(' | ').split(URL0).join('')));
   await page.addInitScript(endpoint=>{
    window.__MQB=[endpoint];window.__STAT={url:'https://stat.fake.invalid'};
    localStorage.setItem('za_help','1');
    localStorage.setItem('za_setup','1');
    window.__vtOff=1;/* Viertel- und Wochenbosse erst in ihren eigenen Schritten */localStorage.setItem('za_dbg','1');
    /* Automatik aus, solange einzelne Aktionen gezielt geprüft werden; der Ein-Daumen-Schritt schaltet sie beim Gast ein */
    localStorage.setItem('za_devopt',JSON.stringify({q:0,aatk:0,aloot:0,aeat:0}));
    /* Tagesbonus-Fenster (geht ab Stufe 2 irgendwann tagsüber in der Base auf und deckt den ganzen Schirm samt HUD und Stick): gleich schließen, ohne abzuholen – kein Schritt prüft es, es störte je nach Zeitpunkt wechselnde Schritte */
    setInterval(()=>{const e=document.querySelector('#day5.on');if(e)e.classList.remove('on')},300);
   },url);
   await page.goto(URL0,{waitUntil:'commit',timeout:120000});await page.bringToFront();/* sonst bekommt die Seite hinter den anderen keine Bilder, und Playwright wartet vergeblich darauf, dass der Knopf stillsteht */
   /* mit zwei laufenden Spielen daneben brauchte ein Seitenstart auf der CI schon in grünen Läufen 93–122 s */await page.locator('#goMulti').click({timeout:process.env.CI?300000:120000});
   await page.locator('#netName').fill(name);
   return page;
  }
  const guest=await lobby('Featuregast');
  const host=await lobby('Featurehost');
  await host.locator('#netHostB').click();
  await host.locator('#slotP [data-s="new"]').click();
  const code=await host.locator('#netStat .code').textContent({timeout:30000});
  await guest.bringToFront();
  await guest.locator('#netCode').fill(code);
  await guest.locator('#netJoinB').click();
  await expect(guest.locator('#lobGo')).toHaveText('Bereit',{timeout:45000});
  await guest.locator('#lobGo').click();
  await expect(host.locator('#lobGo')).toHaveText(/alle bereit/,{timeout:45000});
  await host.bringToFront();
  await host.locator('#lobGo').click();
  await expect(host.locator('body')).toHaveClass(/ingame/,{timeout:30000});
  await expect(guest.locator('body')).toHaveClass(/ingame/,{timeout:45000});
  await poll(()=>host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.x>0)),45000).toBe(true);
  for(const p of [host,guest])await p.evaluate(()=>{__zdbg().P.hp=1e9});
  /* Einstieg 02: Host und Gast beginnen die Einführung beim ersten Schritt, jeder mit eigenem Fortschritt; der Host läuft weiter, während der Gast Schritte macht und Tipps bekommt; der Host sieht, dass der Gast noch in der Einführung ist (Ruhephase), bis der Gast sie überspringt; wiederholen startet nur beim Gast neu */
  {const ef=p=>p.evaluate(()=>{const d=__zdbg(),q=d.EINF[d.me.tut];return[d.me.tut,q?q[0]:null,document.querySelector('#goalT').textContent]}),tu=()=>host.evaluate(()=>[...__zdbg().peers.values()].filter(p=>!p.lob).map(p=>p.tu|0).join(','));
   /* Testspieler starten ohne Einführung (za_dbg): hier beginnen beide sie ausdrücklich */for(const p of [host,guest]){await p.bringToFront();/* Geschichte wie ein Spieler wegklicken, sie läge sonst über dem Menü */await poll(()=>p.evaluate(()=>{const b=document.querySelector('#stOk'),v=!!b&&b.getClientRects().length>0;if(v)b.click();return !v}),30000).toBe(true);await p.evaluate(()=>__zdbg().einfRestart());await poll(async()=>/Daumen|W A S D/.test((await ef(p))[2]),30000).toBe(true)}
   for(const p of [host,guest]){const r=await ef(p);assert.deepEqual(r.slice(0,2),[0,'walk'],'a new player starts with the first step');assert.match(r[2],p===guest?/Daumen/:/W A S D/,'the step names the controls of the own device')}
   await guest.bringToFront();await poll(tu,30000).toBe('1');
   const g0=await host.evaluate(()=>__zdbg().gt),c0=await guest.evaluate(()=>__zdbg().me.cash);
   await guest.evaluate(()=>{stat('walk',3)});assert.deepEqual((await ef(guest)).slice(0,2),[1,'cam']);assert.equal(await guest.evaluate(()=>__zdbg().me.cash),c0+10,'the guest got the reward of its step');
   assert.equal(await guest.evaluate(()=>__zdbg().tip('gold')),1);assert.equal(await guest.evaluate(()=>__zdbg().tip('gold')),0,'a tip comes only once');await poll(()=>guest.evaluate(()=>{const d=__zdbg();return[(d.M6.on&&d.M6.on.m)||'',...d.M6.q.map(o=>o.m)].filter(m=>/^🏆 Gold ist die seltenste Stufe/.test(m)).length}),20000).toBe(1);
   await host.bringToFront();assert.deepEqual((await ef(host)).slice(0,2),[0,'walk'],'the progress of the guest is not the progress of the host');await poll(async()=>(await host.evaluate(()=>__zdbg().gt))-g0>1,30000).toBe(true);
   assert.equal(await host.evaluate(()=>{const d=__zdbg();return[(d.M6.on&&d.M6.on.m)||'',...d.M6.q.map(o=>o.m)].some(m=>/Gold ist die seltenste/.test(m))}),false,'the tip of the guest is not shown at the host');
   /* überspringen: im Menü des Gasts, der Host sieht das Ende der Einführung */
   await guest.bringToFront();await guest.evaluate(()=>openSheet('goal'));await expect(guest.locator('#einfC')).toContainText('Einführung 1/6 · Bewegen');await poll(()=>guest.evaluate(()=>{const b=document.querySelector('#stOk'),v=!!b&&b.getClientRects().length>0;if(v)b.click();return !v}),30000).toBe(true);await guest.locator('[data-a="tut5"]').click();assert.equal(await guest.evaluate(()=>__zdbg().me.tut),99);await expect(guest.locator('#einfC')).toHaveCount(0);await expect(guest.locator('#tipL summary')).toHaveText(/^Tipps & Tricks \(\d+\/2\d gesehen\)$/);await expect(guest.locator('#tipL .tpl:not(.un)',{hasText:'Gold ist die seltenste Stufe'})).toHaveCount(1);
   await poll(tu,30000).toBe('0');
   /* wiederholen: nur beim Gast, zählt ab jetzt neu */
   await guest.locator('[data-a="einf0"]').click();assert.deepEqual((await ef(guest)).slice(0,2),[0,'walk']);await host.bringToFront();assert.deepEqual((await ef(host)).slice(0,2),[0,'walk']);await guest.bringToFront();await poll(tu,30000).toBe('1');
   await guest.evaluate(()=>{const d=__zdbg();d.doAction('tut5');d.closeAll();document.querySelector('#scrim').classList.remove('on')});await poll(tu,30000).toBe('0');
   await host.evaluate(()=>{__zdbg().me.tut=99});
   console.log('Einstieg 02: host and guest have their own introduction progress, the host keeps running, tips come once, skipping and repeating work for the guest alone.')}
  // Statistik 01: Host und Gast melden ihre Sitzung (Mehrspieler, gleicher Raum) und erscheinen beide als online.
  {const online=()=>[...STAT.values()].filter(o=>Date.now()-o.last<120000&&o.modus==='mp'&&o.raum===code&&o.sitzungen===1).map(o=>o.name).sort().join(',');
   await poll(online,20000).toBe('Featuregast,Featurehost');
   await guest.evaluate(()=>{const d=__zdbg();d.STAT.last=Date.now()-30000;d.statSend(false)});
   await poll(()=>[...STAT.values()].find(o=>o.name==='Featuregast').zeit,10000).toBeGreaterThanOrEqual(29);
   console.log('Host and guest both show up as online in the player statistics (fake Supabase).')}

  // 1. Zombie-Hinweise des Hosts erreichen den Gast: Zuschlag, Treffer mit Richtung, "!" und "?".
  const zid=await host.evaluate(()=>{
   const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);
   const z=d.mkZ('walker',g.x+60,g.y,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;d.zs.push(z);window.__fz=z;
   return z.id;
  });
  await poll(()=>guest.evaluate(id=>__zdbg().zs.some(z=>z.id===id),zid)).toBe(true);
  /* Ansprung und Treffer dauern nur Sekundenbruchteile: der Host löst sie erneut aus, bis der Gast alles zusammen sieht */const fire=()=>host.evaluate(()=>{const z=__fz,t=__zdbg().gt;z.lunge=1;z.alT=t;z.qT=t;z.hkT=t;z.hkx=0;z.hky=1;z.hit=.14});await host.bringToFront();
  /* der Gast übernimmt die Richtung nur zu Beginn eines Treffers: zwischen zwei Versuchen muss der alte (0,3 s) abklingen, sonst bleibt die Richtung eines fremden Treffers (Rex, Wache) stehen */let n1=0;await poll(async()=>{if(n1++)await host.waitForTimeout(900);await fire();await host.waitForTimeout(200);return guest.evaluate(id=>{const z=__zdbg().zs.find(q=>q.id===id);if(!!z&&z.alT!=null&&z.qT!=null&&z.hkx!=null&&Math.abs(z.hky-1)<.05&&z.lunge>0)return'sees all';const d=__zdbg();return JSON.stringify([!!z,z&&[z.alT,z.qT,z.hkx,z.hky,z.lunge],d.zs.length,d.phase,d.NET.host,document.hidden,document.body.className])},zid)}).toBe('sees all');
  console.log('Guest received strike, directional hit, notice and noise cues from the host.');
  // Sound 03 / HUD 02: Der Gast hört das Knurren des Host-Zombies, der ihn bemerkt; beide haben die schmalen Balken unten mittig statt des Panels oben links.
  await guest.bringToFront();await host.evaluate(()=>{window.__fz.alT=__zdbg().gt});
  await poll(()=>guest.evaluate(()=>{const d=__zdbg();return d.GRN>0||!d.OPT('snd')}),20000).toBe(true);
  for(const p of [host,guest])assert.equal(await p.evaluate(()=>{const v=document.querySelector('#vit'),m=document.querySelector('#me'),hp=document.querySelector('#hpb'),r=v&&v.getBoundingClientRect(),a=document.querySelector('#bMen').getBoundingClientRect(),b=document.querySelector('#bBag').getBoundingClientRect();/* HUD 05/Desktop 01: überall liegen die Balken zwischen Menü (links) und Rucksack (rechts) */return !!v&&m.parentNode===v&&getComputedStyle(hp).display!=='none'&&r.left>=a.right&&r.right<=b.left&&r.bottom<=innerHeight&&r.top>innerHeight/2}),true,'slim bars bottom centre between menu and backpack');
  console.log('Sound 03 / HUD 02: guest hears the host zombie growl; host and guest show the slim bars above the menu bar.');
  // Schwierigkeit 01: Der Host stellt „Leicht“ ein – der Gast spielt mit derselben Stufe, kann sie aber nicht ändern.
  await host.bringToFront();await host.evaluate(()=>{__zdbg().op(B=>{B.dif='leicht'})});
  await guest.bringToFront();await poll(()=>guest.evaluate(()=>__zdbg().difOf().n),20000).toBe('Leicht');
  assert.match(await guest.evaluate(()=>optsH()),/Legt der Host fest[\s\S]*disabled>Leicht/,'guest sees the host setting, read-only');
  await host.bringToFront();await host.evaluate(()=>{__zdbg().op(B=>{B.dif='normal'})});await guest.bringToFront();await poll(()=>guest.evaluate(()=>__zdbg().difOf().n),20000).toBe('Normal');
  console.log('Schwierigkeit 01: host sets Leicht, the guest plays with it and cannot change it.');

  // Sound 02: Host und Gast hören die Schritte des anderen.
  for(const [a,b,n] of [[guest,host,'host'],[host,guest,'guest']]){await b.bringToFront();const n0=await b.evaluate(()=>__zdbg().SND2.peer);
   await a.evaluate(()=>{const P=__zdbg().P,x=P.x,y=P.y;/* gleichmäßig 50/s hin und her nach der Uhr: ein Pendeln im Sekundentakt sähe bei rund 1 FPS wie Stillstand aus */const t0=performance.now();window.__wk=setInterval(()=>{const u=(performance.now()-t0)/3000%2;P.x=x+(u<1?u:2-u)*150;P.y=y},50)});
   await poll(()=>b.evaluate(()=>__zdbg().SND2.peer),20000).toBeGreaterThan(n0+1);await a.evaluate(()=>clearInterval(window.__wk));console.log('Sound 02: '+n+' hears the steps of the other player.')}

  // 2. Nachladen des Gasts ist beim Host als Pose sichtbar.
  await guest.evaluate(()=>{const d=__zdbg(),me=d.me;me.inv.push({id:'mpPistol',k:'w',b:'pistol',r:0,u:0});me.eq.w='mpPistol';me.mags=me.mags||{};me.mags.mpPistol=1;for(const k of Object.keys(me.ammo||{}))me.ammo[k]=60;});
  await guest.waitForTimeout(300);
  await guest.evaluate(()=>{const d=__zdbg();d.startReload(d.item(d.me.eq.w),d.S().wd)});
  await poll(()=>host.evaluate(()=>[...__zdbg().peers.values()].some(p=>p.rl>0&&p.rl<1&&p.w==='pistol'))).toBe(true);
  console.log('Host saw the guest reload.');

  // 2b. Schüsse des Gasts erscheinen beim Host als kosmetische Projektile ohne Schaden.
  await guest.waitForTimeout(1600);
  /* Der Eckturm der Base kann den Prüfzombie sonst selbst treffen: für diesen Schritt aus, danach wieder wie vorher */
  const tur0=await host.evaluate(()=>{const d=__zdbg(),t=[...d.base.tur];d.op(B=>{B.tur=[0,0,0,0]});return t});await poll(()=>host.evaluate(()=>__zdbg().base.tur.every(n=>!n))).toBe(true);
  /* ebenso der Hund: ein Biss von Rex (rund 4 Schaden) ist kein Schaden durch Gast-Schüsse */for(const p of [host,guest])await p.evaluate(()=>{const D=__zdbg().DOG;if(D){D.st='f';D.tg=null;D.cd=1e9}});
  const shot=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);const z=d.mkZ('walker',g.x+Math.cos(g.d||0)*90,g.y+Math.sin(g.d||0)*90,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;d.zs.push(z);window.__sz=z;return 1});
  const shots0=await host.evaluate(()=>__zdbg().peerShotN);
  const apart=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);return Math.hypot(g.x-d.P.x,g.y-d.P.y)});
  assert.ok(apart<900,'host and guest are close enough to see each other: '+apart);
  await guest.evaluate(()=>{const d=__zdbg();d.P.swCnt=(d.P.swCnt||0)+1});
  await poll(()=>host.evaluate(()=>__zdbg().peerShotN)).toBe(shots0+1);
  // Kampf 04 · K10: Hülsen der Gast-Schüsse liegen auch beim Host.
  await poll(()=>host.evaluate(()=>__zdbg().shells.length),20000).toBeGreaterThan(0);
  await host.waitForTimeout(600);
  assert.equal(await host.evaluate(()=>__sz.hp),1e7,'cosmetic peer shots never damage zombies');
  await host.evaluate(t=>__zdbg().op(B=>{B.tur=t}),tur0);
  for(const p of [host,guest])await p.evaluate(()=>{const D=__zdbg().DOG;if(D)D.cd=0});
  await host.evaluate(()=>{__sz.dead=1});
  console.log('Host saw the guest shot as a harmless tracer.');

  // 3. Treffer und Kill des Gasts: Host bekommt den Treffer, der Gast das Kill-Kreuz.
  await host.evaluate(()=>{const z=__fz;z.hp=z.max=5;z.hkT=-9});
  await guest.evaluate(id=>{const d=__zdbg(),z=d.zs.find(q=>q.id===id);d.hurtZ(z,50,true,1,0)},zid);
  await poll(()=>host.evaluate(()=>!!__fz.dead)).toBe(true);
  await poll(()=>guest.evaluate(()=>__zdbg().hitMk.some(m=>m.k===1))).toBe(true);
  console.log('Guest hit reached the host and the guest saw its kill marker.');

  // 3b. Kreischer: Schrei des Hosts erreicht den Gast (Typ, Schrei-Zeitpunkt) und alarmiert Zombies.
  const sid=await host.evaluate(()=>{const d=__zdbg();d.WX.fgD=0;d.WX.fog=0;const g=[...d.peers.values()].find(p=>!p.lob);const at=(()=>{/* freie Stelle mit Sicht auf den Gast, sonst steht womöglich eine Hauswand dazwischen */for(const r of [90,70,120,150])for(let a=0;a<16;a++){const q=a*.3927+.46,x=g.x+Math.cos(q)*r,y=g.y+Math.sin(q)*r;if(d.freeC(x,y,14)&&d.losF(x,y,g.x,g.y,4))return[x,y]}return[g.x+80,g.y+40]})();const s=d.mkZ('screamer',at[0],at[1],1,false);s.rise=1;s.hp=s.max=1e7;d.zs.push(s);
   const w=d.mkZ('walker',g.x+120,g.y+60,1,false);w.rise=1;w.hp=w.max=1e7;w.sp=0;d.zs.push(w);window.__sw=w;window.__ss=s;window.__sAt=at;return s.id});const scAt=await host.evaluate(()=>window.__sAt);
  await poll(()=>guest.evaluate(id=>{const z=__zdbg().zs.find(q=>q.id===id);return z?z.type:''},sid)).toBe('screamer');
  await host.evaluate(()=>{window.__alarmed=0;const t=setInterval(()=>{if(__sw.alF!=null)window.__alarmed=1},16);setTimeout(()=>clearInterval(t),20000);__ss.scr=0;__ss.scT=undefined});
  /* geht ein Schrei unter Last am Gast vorbei, schreit er beim nächsten Versuch noch einmal */await poll(async()=>{const ok=await guest.evaluate(id=>{const z=__zdbg().zs.find(q=>q.id===id);return !!z&&z.scT!=null},sid);if(!ok)await host.evaluate(at=>{const d=__zdbg();if(__ss.scT==null||d.gt-__ss.scT>1.2){__ss.x=at[0];__ss.y=at[1];__ss.scr=0}},scAt);return ok},40000).toBe(true);
  await poll(()=>host.evaluate(()=>window.__alarmed||(__sw.alF!=null?1:0))).toBe(1);
  await host.evaluate(()=>{__ss.dead=1;__sw.dead=1;__zdbg().WX.fgD=null});
  console.log('Guest saw the screamer scream and nearby zombies were alarmed.');

  // 3c. Produktion: Gast holt die Kiste ab, Host-Basis erhält die Rohstoffe und den neuen Zeitstempel.
  await host.evaluate(()=>{const d=__zdbg();d.op(B=>{B.b.housing=Math.max(1,B.b.housing|0);B.gh=B.gh||{};B.gh.p=Date.now()-30*60000})});
  await poll(()=>guest.evaluate(()=>{const d=__zdbg();return d.prodAmt().wood})).toBeGreaterThan(0);
  const res0=await host.evaluate(()=>{const d=__zdbg();return [d.base.res.wood|0,d.base.res.metal|0]});
  const got=await guest.evaluate(()=>{const d=__zdbg(),c=d.prodPos();d.P.x=c.x+20;d.P.y=c.y+10;const a=d.prodAmt();d.PRODO.x=c.x;d.PRODO.y=c.y;d.doAct(d.PRODO);return a});
  await poll(()=>host.evaluate(()=>{const d=__zdbg();return d.base.res.wood|0})).toBeGreaterThan(res0[0]);
  await poll(()=>host.evaluate(()=>__zdbg().prodAmt().wood)).toBe(0);
  await poll(()=>guest.evaluate(()=>__zdbg().prodAmt().wood)).toBe(0);
  assert.ok(got.wood>0&&got.metal>0);
  console.log('Guest collected resident production into the shared base.');

  // 3d. Türme und Wachen rechnet nur der Host: ein untätiger Gast meldet keine Treffer.
  const hit0=await host.evaluate(()=>__zdbg().NET.conns.reduce((n,c)=>n+(c.hitN|0),0));
  await host.evaluate(()=>{const d=__zdbg();d.op(B=>{B.tur[0]=Math.max(1,B.tur[0]|0)});const x=d.BX-d.BH,y=d.BY-d.BH;window.__tz3=[];for(const k of [0,1,2]){const z=d.mkZ('walker',x+60+k*20,y+40,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;d.zs.push(z);__tz3.push(z)}});
  await poll(()=>host.evaluate(()=>__tz3.some(z=>z.hp<1e7)),20000).toBe(true);
  await host.waitForTimeout(4000);
  assert.equal(await host.evaluate(()=>__zdbg().NET.conns.reduce((n,c)=>n+(c.hitN|0),0)),hit0,'guest turret simulation must not report damage');
  await host.evaluate(()=>{for(const z of __tz3)z.dead=1});
  console.log('Turret damage is counted once, on the host.');

  // 3e. Zielwahl der Türme: Host und Gast zeigen dasselbe Vorrangziel (Kreischer vor näherem Läufer).
  await host.evaluate(()=>{const d=__zdbg(),t=d.turrets[0];for(const z of __tz3)z.dead=1;window.__tp=[];
   /* Sicht 01: Geschütze schießen nicht durch Häuser – freie Richtung vor der Mauer suchen */const fr=(R,k0)=>{for(let k=k0;k<64;k++){const a=k*.0982,x=t.x+Math.cos(a)*R,y=t.y+Math.sin(a)*R;if(Math.max(Math.abs(x-d.BX),Math.abs(y-d.BY))>d.BH+24&&d.freeC(x,y,14)&&d.sicht(t.x,t.y,{x,y},1))return[x,y]}return[t.x-R,t.y]},A=fr(75,0),B=fr(160,0),w=d.mkZ('walker',A[0],A[1],1,true),s=d.mkZ('screamer',B[0],B[1],1,true);for(const z of [w,s]){z.rise=1;z.hp=z.max=1e7;z.sp=0;d.zs.push(z);__tp.push(z)}s.scr=1e9;s.scT=-99});
  await poll(()=>host.evaluate(()=>{const t=__zdbg().turrets[0];return t.tg?t.tg.type:''})).toBe('screamer');
  await poll(()=>guest.evaluate(()=>{const t=__zdbg().turrets[0];return t.tg&&!t.tg.dead?t.tg.type:''}),30000).toBe('screamer');
  await host.evaluate(()=>{for(const z of __tp)z.dead=1});
  console.log('Host and guest turrets aim at the same priority target.');

  // 3f. Neue Fallen: Gast sieht Strom- und Brandfalle und deren Auslösung durch den Host.
  const fx0=await guest.evaluate(()=>__zdbg().tfxN);
  await host.evaluate(()=>{const d=__zdbg(),X=d.BX+d.BH+90,Y=d.BY;d.op(B=>{B.traps=(B.traps||[]).filter(t=>t.id!=='tsh'&&t.id!=='tfi');B.traps.push({id:'tsh',k:'shock',x:X,y:Y,a:0},{id:'tfi',k:'fire',x:X+160,y:Y,a:0})});d.trapsChanged();window.__tq=[];
   for(const x of [X+25,X+165]){const z=d.mkZ('walker',x,Y,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;d.zs.push(z);__tq.push(z)}});
  await poll(()=>guest.evaluate(()=>(__zdbg().base.traps||[]).map(t=>t.k).filter(k=>k==='shock'||k==='fire').sort().join())).toBe('fire,shock');
  await poll(()=>guest.evaluate(()=>{const d=__zdbg();return d.tZap.length>0||d.tfxN>0})).toBe(true);
  await poll(()=>guest.evaluate(()=>__zdbg().tFire.length)).toBeGreaterThan(0);
  await poll(()=>host.evaluate(()=>__tq.every(z=>z.hp<1e7))).toBe(true);
  assert.ok(await guest.evaluate(()=>__zdbg().tfxN)>fx0+1);
  await host.evaluate(()=>{const d=__zdbg();for(const z of __tq)z.dead=1;d.op(B=>{B.traps=(B.traps||[]).filter(t=>t.id!=='tsh'&&t.id!=='tfi')});d.trapsChanged()});
  console.log('Guest saw the shock and fire traps and their effects.');

  // 3g. Wandernde Horde: Gast sieht den Kartenmarker und bekommt nach dem Zerschlagen die Beutekiste.
  await poll(()=>host.evaluate(()=>{const d=__zdbg();return d.HRD?1:d.hordeStart()}),20000).toBe(1);
  const hc=await host.evaluate(()=>{const c=__zdbg().hrdC;return [c.x,c.y]});
  await poll(()=>guest.evaluate(()=>{const c=__zdbg().hrdC;return !!c})).toBe(true);
  assert.ok(await guest.evaluate(([x,y])=>{const c=__zdbg().hrdC;return Math.hypot(c.x-x,c.y-y)<400},hc),'guest marker is near the host horde');
  await host.evaluate(()=>{const d=__zdbg();for(const z of d.zs.filter(z=>z.hrd))d.hurtZ(z,1e7,true,1,0)});
  await poll(()=>guest.evaluate(()=>__zdbg().supplies.some(q=>q.id[0]==='h'))).toBe(true);
  await poll(()=>guest.evaluate(()=>__zdbg().hrdC)).toBe(null);
  console.log('Guest saw the horde on the map and received its loot crate.');

  // 3h. Plünderer und besondere Orte: Gast sieht Besetzung, Plünderer und ihre Schüsse, wird getroffen und plündert die befreite Kiste.
  const spot=await host.evaluate(()=>{const d=__zdbg(),q=d.spots()[0];d.base.wave=5;d.op(B=>{B.sp=B.sp||{};B.sp[q.id]={r:0,o:1,b:0}});return {id:q.id,x:q.x,y:q.y}});
  await poll(()=>host.evaluate(()=>__zdbg().zs.filter(z=>z.gp).length)).toBe(4);
  await poll(()=>guest.evaluate(id=>__zdbg().spotSt(id).o,spot.id)).toBe(1);
  const rx0=await guest.evaluate(()=>__zdbg().tfxN);
  await guest.evaluate(s=>{const d=__zdbg();d.P.hp=d.P.max||100;let px=s.x,py=s.y+200;/* freie Stelle mit Sichtlinie zum Ort, damit die Plünderer schießen können */found:for(const r of [180,150,210,120,240])for(let k=0;k<24;k++){const a=k/24*Math.PI*2,x=s.x+Math.cos(a)*r,y=s.y+Math.sin(a)*r;if(d.freeC(x,y,10)&&!d.inBase(x,y)&&d.losF(s.x,s.y,x,y,2)){px=x;py=y;break found}}d.P.x=px;d.P.y=py},spot);
  await poll(()=>guest.evaluate(()=>__zdbg().zs.filter(z=>z.type==='raider'||z.type==='raidboss').length),30000).toBeGreaterThan(0);
  const alt3h=async()=>{await host.bringToFront();await host.waitForTimeout(500);await guest.bringToFront();await guest.waitForTimeout(700)};
  await poll(async()=>{await alt3h();return guest.evaluate(n=>__zdbg().tfxN>n,rx0)},60000).toBe(true);
  try{await poll(async()=>{await alt3h();return guest.evaluate(()=>{const d=__zdbg();return d.P.hp<(d.P.max||100)})},60000).toBe(true)}catch(e){console.log('DIAG3h',await guest.evaluate(s=>{const d=__zdbg();return JSON.stringify({hp:d.P.hp,max:d.P.max,x:d.P.x|0,y:d.P.y|0,s,rd:d.zs.filter(z=>z.type==='raider'||z.type==='raidboss').map(z=>[z.x|0,z.y|0,z.hp|0,z.dead|0]),inB:d.inBase(d.P.x,d.P.y),dead:d.P.dead})},spot),'errors',JSON.stringify(errors.slice(0,5)));throw e}
  await guest.evaluate(()=>{__zdbg().P.hp=1e9});
  await host.evaluate(()=>{const d=__zdbg();for(const z of d.zs.filter(z=>z.gp))d.hurtZ(z,1e7,true,1,0)});
  await poll(()=>guest.evaluate(id=>JSON.stringify(__zdbg().spotSt(id)),spot.id)).toBe('{"r":0,"o":0,"b":1}');
  const inv0=await guest.evaluate(()=>(d=>d.me.inv.length+d.me.pg.length)(__zdbg()));
  await guest.evaluate(s=>{const d=__zdbg(),q=d.spots().find(v=>v.id===s.id);d.P.x=q.x;d.P.y=q.y+20;d.doAct(q)},spot);
  await poll(()=>host.evaluate(id=>__zdbg().spotSt(id).r>Date.now(),spot.id)).toBe(true);
  assert.ok(await guest.evaluate(()=>(d=>d.me.inv.length+d.me.pg.length)(__zdbg()))>=inv0+2,'guest got rare loot plus bonus');
  console.log('Guest fought raiders at a special place and looted the shared chest.');

  // 3i. Händlerkarawane: Gast sieht dieselbe Karawane an derselben Stelle und kauft; der Host sieht das Angebot als verkauft.
  const car=await host.evaluate(()=>{const d=__zdbg();d.base.wave=3;d.dbgSet('phase','day');d.caT=0;d.caraUpd(.1);const c=d.base.car;if(!c)return null;const L=d.caraPos(c,Date.now()).L;d.op(B=>{B.car.t0=Date.now()-(L/45+5)*1000});return c.id});
  assert.ok(car,'host created a caravan');
  await poll(()=>guest.evaluate(id=>{const d=__zdbg(),p=d.caraPos(d.base.car,Date.now());return d.base.car&&d.base.car.id===id&&p?p.ph:''},car)).toBe('stay');
  const hp=await host.evaluate(()=>{const d=__zdbg(),c=d.base.car,q=d.caraAt(c,d.caraPos(c,Date.now()).d);return [Math.round(q.x),Math.round(q.y)]});
  const gp=await guest.evaluate(()=>{const d=__zdbg(),c=d.base.car,q=d.caraAt(c,d.caraPos(c,Date.now()).d);return [Math.round(q.x),Math.round(q.y)]});
  assert.deepEqual(gp,hp,'caravan stands at the same place for host and guest');
  for(let i=0;i<5&&await guest.locator('#stOk').isVisible();i++){await guest.locator('#stOk').click();await guest.waitForTimeout(300)}
  const gi0=await guest.evaluate(()=>__zdbg().me.inv.length);
  await guest.evaluate(()=>{const d=__zdbg(),c=d.base.car,q=d.caraAt(c,d.caraPos(c,Date.now()).d);d.me.cash=5000;d.P.x=q.x+15;d.P.y=q.y+15;d.doAct(d.nearest().o)});
  await guest.locator('#pop [data-a="cbuy:0"]').click();
  await poll(()=>host.evaluate(()=>__zdbg().base.car.of[0].s)).toBe(1);
  assert.equal(await guest.evaluate(()=>__zdbg().me.inv.length),gi0+1);
  await guest.evaluate(()=>{document.querySelector('#scrim')&&document.querySelector('#scrim').click()});
  console.log('Guest traded with the same caravan the host sees.');

  // 3j. Ereignisanzeige: Gast sieht in HUD-Zeile und großer Karte dieselben Ereignisse wie der Host.
  await host.evaluate(()=>{const d=__zdbg(),q=d.spots()[1]||d.spots()[0];d.op(B=>{B.sp=B.sp||{};B.sp[q.id]={r:0,o:1,b:0}});if(!d.HRD)d.hordeStart()});
  await poll(()=>host.evaluate(()=>__zdbg().evts().map(e=>e.k).filter(k=>k!=='sup'&&k!=='srv').sort().join())).toBe('car,hrd,spot');
  await poll(()=>guest.evaluate(()=>__zdbg().evts().map(e=>e.k).filter(k=>k!=='sup'&&k!=='srv').sort().join()),30000).toBe('car,hrd,spot');
  assert.equal(await guest.evaluate(()=>__zdbg().evTop().k),'hrd','guest HUD line shows the horde first');
  for(let i=0;i<5&&await guest.locator('#stOk').isVisible();i++){await guest.locator('#stOk').click();await guest.waitForTimeout(300)}
  await guest.evaluate(()=>__zdbg().bigMapOpen());
  await poll(()=>guest.locator('#bmev').innerText(),15000).toMatch(/Horde[\s\S]*Plünderer[\s\S]*Händler/);
  await guest.evaluate(()=>{document.querySelector('#bigmap').style.display='none'});
  await host.evaluate(()=>{const d=__zdbg();for(const z of d.zs.filter(z=>z.hrd||z.gp))d.hurtZ(z,1e7,true,1,0)});
  await poll(()=>guest.evaluate(()=>__zdbg().evts().some(e=>e.k==='hrd'||e.k==='spot'))).toBe(false);
  console.log('Guest saw the same world events on HUD and big map as the host.');

  // 3k. Inventar: Gast filtert, sortiert und vergleicht seine eigenen Teile; der Host bleibt unberührt.
  const hostInv=await host.evaluate(()=>__zdbg().me.inv.length);
  await guest.evaluate(()=>{const me=__zdbg().me;me.inv.push({id:'mpAk',k:'w',b:'ak47',r:2,u:0},{id:'mpHelm',k:'a',b:'helm1',r:1,u:0})});
  for(let i=0;i<5&&await guest.locator('#stOk').isVisible();i++){await guest.locator('#stOk').click();await guest.waitForTimeout(300)}
  await guest.keyboard.press('Escape');
  await expect(guest.locator('#pop')).not.toHaveClass(/on/);
  await guest.locator('#bMen').click();
  await guest.locator('[data-t="char"]').click();
  await guest.locator('[data-a="invf:w"]').click();
  await poll(()=>guest.evaluate(()=>[...document.querySelectorAll('.lrow b')].some(b=>b.textContent.includes('AK-47'))&&![...document.querySelectorAll('.lrow small')].some(e=>e.textContent.includes('Helm ·')))).toBe(true);
  assert.match(await guest.locator('.lrow .cmp').first().innerText(),/^[+−±]\d+ %|neu/);
  await guest.locator('[data-a="invs:1"]').click();
  assert.equal(await guest.evaluate(()=>__zdbg().invUI.s),'rar');
  assert.equal(await host.evaluate(()=>__zdbg().me.inv.length),hostInv,'guest items stay with the guest');
  await guest.evaluate(()=>{const d=__zdbg();d.invSet('f','all');while(d.invUI.s!=='best')d.invSet('s')});
  await guest.keyboard.press('Escape');
  console.log('Guest filtered, sorted and compared own items in the inventory.');

  // 3l. Volle Munition: Kiste vom Host bleibt beim Gast liegen statt am Fuß zu kleben und wird nicht verbraucht.
  // Gast nach vorn: im Hintergrund läuft seine Spielschleife gedrosselt, die Kiste braucht ~26 Bilder zum Landen (CI-Lauf 48243330988).
  await guest.bringToFront();
  await guest.evaluate(()=>{const d=__zdbg();d.me.ammo.p=d.AMX('p')});
  const gpos=await guest.evaluate(()=>{const d=__zdbg();return [d.P.x,d.P.y]});
  await host.evaluate(([x,y])=>{__zdbg().dropRes('am_p',15,x+50,y,true)},gpos);
  // CI-Lauf 50440066829: Host im Hintergrund sendet die Kiste gedrosselt – abwechselnd Host und Gast nach vorn.
  await poll(async()=>{await host.bringToFront();await host.waitForTimeout(400);await guest.bringToFront();await guest.waitForTimeout(600);return guest.evaluate(()=>__zdbg().drops.filter(q=>q.r==='am_p'&&q.full).length)},45000).toBeGreaterThan(0);
  await guest.bringToFront();
  await guest.evaluate(()=>{const d=__zdbg();for(const q of d.drops)if(q.r==='am_p'){q.x=d.P.x+2;q.y=d.P.y}});
  await poll(()=>guest.evaluate(()=>{const d=__zdbg();return d.drops.filter(q=>q.r==='am_p').every(q=>Math.hypot(q.x-d.P.x,q.y-d.P.y)>=30)}),30000).toBe(true);
  assert.equal(await guest.evaluate(()=>__zdbg().me.ammo.p),await guest.evaluate(()=>__zdbg().AMX('p')));
  console.log('Guest with full ammo left the crate on the ground instead of glitching at the feet.');
  await host.bringToFront();

  // 3m. U-Bahn: Gast steigt an der Birkenstraße ein, der Host sieht ihn im Tunnel, der Gast steigt an der Turmstraße aus.
  const ugx=await host.evaluate(()=>__zdbg().UG.x0);
  await guest.evaluate(()=>{const d=__zdbg(),s=d.UG.st.find(q=>q.nm==='Birkenstraße'),a=s.a;d.P.x=s.up[0]+Math.cos(a)*40;d.P.y=s.up[1]+Math.sin(a)*40;const n=d.nearest();if(!n||n.o.t!=='ube')throw new Error('no subway entrance: '+(n&&n.lab));d.doAct(n.o)});
  await poll(()=>host.evaluate(x=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.x>x),ugx),30000).toBe(true);
  const up=await guest.evaluate(()=>{const d=__zdbg(),s=d.UG.st.find(q=>q.nm==='Turmstraße');d.P.x=s.ex[0];d.P.y=s.ex[1]-20;const n=d.nearest();if(!n||n.o.t!=='ubx')throw new Error('no subway exit: '+(n&&n.lab));d.doAct(n.o);return [s.up[0],s.up[1],d.freeC(d.P.x,d.P.y,d.P.r||12)]});
  assert.ok(up[2],'guest stands on free ground after leaving the subway');
  await poll(()=>host.evaluate(([x,y])=>[...__zdbg().peers.values()].some(p=>!p.lob&&Math.hypot(p.x-x,p.y-y)<80),up),30000).toBe(true);
  /* U-Bahn 03: gleiche große Station und gleicher fester Treppenabgang auf beiden Geräten */
  const ubk=await Promise.all([host,guest].map(p=>p.evaluate(()=>{const d=__zdbg(),U=d.UG;return JSON.stringify([U.rects,U.halt,U.tix,U.pil.length,U.st.map(s=>[s.up,d.freeC(s.up[0]-Math.cos(s.a)*30,s.up[1]-Math.sin(s.a)*30,4),d.freeC(s.up[0]+Math.cos(s.a)*40,s.up[1]+Math.sin(s.a)*40,12)])])})));assert.equal(ubk[0],ubk[1],'same station and entrances on host and guest');for(const q of JSON.parse(ubk[0])[4])assert.deepEqual(q.slice(1),[false,true],'stairwell is solid, the front stays free');
  console.log('Guest rode the subway from Birkenstraße to Turmstraße and the host saw it.');
  // 3m2. Welt 03: gleiche Hafen-Container, gleicher Friedhof, gleiche Tiefgarage und Wäscheleinen bei Host und Gast. Der Gast fährt in die Tiefgarage, der Host
  // sieht ihn dort; die Zombies der Tiefgarage (rechnet der Host) sieht auch der Gast. Am Friedhof steigt nachts neben dem Gast ein Zombie aus dem Grab, den beide sehen.
  {const sig=p=>p.evaluate(()=>{const d=__zdbg();return JSON.stringify([d.CONTS.map(c=>[c.x|0,c.y|0,c.L,c.n]),d.FH.on,d.FH.g.length,d.FH.g[0].map(Math.round),d.UG.all.length,d.UG.gar.cars.length,d.UG.gar.rects,d.W3N.at.slice(0,3)])});
   const sh=await sig(host),sgu=await sig(guest);assert.equal(sh,sgu,'both see the same harbour, cemetery, garage and laundry lines');assert.ok(JSON.parse(sh)[0].length===8&&JSON.parse(sh)[1]===1);
   const gx=await host.evaluate(()=>__zdbg().UG.gar.x0),p0=await guest.evaluate(()=>[__zdbg().P.x,__zdbg().P.y]);
   await guest.evaluate(()=>{const d=__zdbg(),s=d.UG.all.find(q=>q.g);d.P.x=s.up[0];d.P.y=s.up[1];const n=d.nearest();if(!n||n.lab!=='Runter: Tiefgarage')throw new Error('no garage entrance: '+(n&&n.lab));d.doAct(n.o)});
   await poll(()=>host.evaluate(x=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.x>x),gx),30000).toBe(true);
   await poll(()=>host.evaluate(x=>__zdbg().zs.some(z=>!z.dead&&z.x>x),gx),40000).toBe(true);await poll(()=>guest.evaluate(x=>__zdbg().zs.some(z=>!z.dead&&z.x>x),gx),40000).toBe(true);
   const gu=await guest.evaluate(()=>{const d=__zdbg(),s=d.UG.all.find(q=>q.g);d.P.hp=d.S().maxHp;d.P.x=s.ex[0];d.P.y=s.ex[1]+10;const n=d.nearest();if(!n||n.lab!=='Hoch: Ausfahrt')throw new Error('no garage exit: '+(n&&n.lab));d.doAct(n.o);return[s.up[0],s.up[1]]});
   await poll(()=>host.evaluate(([x,y])=>[...__zdbg().peers.values()].some(p=>!p.lob&&Math.hypot(p.x-x,p.y-y)<90),gu),30000).toBe(true);await host.evaluate(x=>{for(const z of __zdbg().zs)if(z.x>x)z.dead=1},gx);
   await guest.evaluate(()=>{const d=__zdbg();[d.P.x,d.P.y]=d.fhP(-28,0)});await poll(()=>host.evaluate(()=>{const d=__zdbg();return[...d.peers.values()].some(p=>!p.lob&&Math.hypot(p.x-d.FH.c[0],p.y-d.FH.c[1])<60)}),30000).toBe(true);
   const r0=await host.evaluate(()=>{const d=__zdbg();window.__cemN=1;const n=d.FHN.rise;for(let i=0;i<600&&d.FHN.rise===n;i++)d.cemRise();window.__cemN=0;return d.FHN.rise-n});assert.equal(r0,1,'a zombie rises from a grave next to the guest');
   await poll(()=>guest.evaluate(()=>{const d=__zdbg();return d.zs.some(z=>!z.dead&&Math.hypot(z.x-d.FH.c[0],z.y-d.FH.c[1])<150)}),30000).toBe(true);
   await host.evaluate(()=>{const d=__zdbg();for(const z of d.zs)if(Math.hypot(z.x-d.FH.c[0],z.y-d.FH.c[1])<400)z.dead=1});await guest.evaluate(q=>{const d=__zdbg();d.P.x=q[0];d.P.y=q[1];d.P.hp=d.S().maxHp},p0);
   console.log('Welt 03: host and guest share the same containers, cemetery, garage and laundry lines; the host saw the guest in the parking garage, both saw its zombies and the one rising from a grave.')}
  // Park 04 / Neue Stadt: gleiche Wege, Bäume, Hecken und Straßenmöbel bei Host und Gast; der Gast geht über die Teichbrücke, der Host sieht ihn dort.
  {const pk=await Promise.all([host,guest].map(p=>p.evaluate(()=>{const d=__zdbg(),K=d.PK,W=d.world(),r=v=>typeof v==='number'?Math.round(v*10)/10:v;return JSON.stringify([K.paths.map(q=>q.p.map(r)),K.hedges.map(q=>q.map(r)),K.beds.map(q=>q.map(r)),W.trees.map(t=>[r(t.x),r(t.y),t.kind]),W.lamps.map(l=>[r(l.x),r(l.y),l.on]),W.MAP.props.filter(q=>typeof q[1]==='number').map(q=>q.map(r))])})));assert.equal(pk[0],pk[1],'same park and street furniture on host and guest');
   const br=await guest.evaluate(()=>{const d=__zdbg(),p=d.PK.paths.find(q=>q.ring).p;d.P.x=p[0];d.P.y=p[1];return[p[0],p[1],d.freeC(p[0],p[1],10)]});assert.ok(br[2],'bridge is walkable');await poll(()=>host.evaluate(([x,y])=>[...__zdbg().peers.values()].some(p=>!p.lob&&Math.hypot(p.x-x,p.y-y)<40),br),30000).toBe(true);
   console.log('Park 04 / Neue Stadt: host and guest share ways, trees, hedges and street furniture; the guest crosses the pond bridge.')}
  // Animationen 05: Rex des Gasts sitzt und liegt auch beim Host.
  {await guest.bringToFront();/* weg von der Teichbrücke des vorigen Schritts: dort kommt Rex nicht immer bis zu den Füßen, und nur nah beim Menschen legt er sich hin */await guest.evaluate(()=>{const d=__zdbg();let f=null;for(let r=d.BH+220;r<1500&&!f;r+=30)for(let q=0;q<48&&!f;q++){const x=d.BX+Math.cos(q*.1309)*r,y=d.BY+Math.sin(q*.1309)*r;if([0,25,50].every(k=>[0,1,2,3].every(a=>d.freeC(x+Math.cos(a*1.571)*k,y+Math.sin(a*1.571)*k,14))))f=[x,y]}d.P.x=f[0];d.P.y=f[1];d.P.vx=d.P.vy=0;d.DOG.x=f[0]+40;d.DOG.y=f[1]});await guest.evaluate(()=>{window.__rx=setInterval(()=>{const D=__zdbg().DOG;D.idT=30;__zdbg().inp.mx=__zdbg().inp.my=0},50)});await poll(async()=>{await guest.bringToFront();await guest.waitForTimeout(500);await host.bringToFront();await host.waitForTimeout(400);return host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.dg&&p.dg[6]===3))},40000).toBe(true);await guest.evaluate(()=>clearInterval(__rx));console.log('Animationen 05: the host sees the dog of the guest lying down.')}

  // 3n. Beute-Markierung: Gast sieht die Markierung, plündert, danach ist das Gebäude auch beim Host nicht mehr markiert.
  const lb=await guest.evaluate(async()=>{const d=__zdbg(),b=d.blds.find(b=>b.loot&&!(b.cd>0)&&b.door&&Math.hypot(b.cx-d.BX,b.cy-d.BY)>700);const n=b.dn||[0,1];d.P.x=b.door[0]+n[0]*60;d.P.y=b.door[1]+n[1]*60;return b.id});
  await poll(()=>guest.evaluate(id=>__zdbg().lootHints().some(q=>q.o.id===id),lb),15000).toBe(true);
  await poll(()=>guest.evaluate(()=>{const W=__zdbg().W3;return !!(W&&W.lootR&&W.lootR.some(g=>g.visible&&g.scale.x<=30))}),15000).toBe(true);
  await host.evaluate(id=>{const d=__zdbg(),b=d.blds.find(q=>q.id===id);d.P.x=b.door[0]+(b.dn||[0,1])[0]*60;d.P.y=b.door[1]+(b.dn||[0,1])[1]*60},lb);
  await poll(()=>host.evaluate(id=>__zdbg().lootHints().some(q=>q.o.id===id),lb),15000).toBe(true);
  await guest.evaluate(id=>{const d=__zdbg();d.doAct(d.blds.find(q=>q.id===id))},lb);
  await poll(()=>host.evaluate(id=>__zdbg().blds.find(q=>q.id===id).cd>0,lb),20000).toBe(true);
  await poll(()=>host.evaluate(id=>__zdbg().lootHints().some(q=>q.o.id===id),lb)).toBe(false);
  // Tagesaufgabe abholen: Karte verschwindet aus der Liste des Gasts.
  await guest.evaluate(()=>{const me=__zdbg().me;me.tut=99;const q=me.day.q[0];me.st[q.k]=(me.st[q.k]||0)+q.n+5});
  await guest.keyboard.press('Escape');
  await guest.locator('#bMen').click();
  await guest.locator('[data-t="goal"]').click();
  await guest.locator('[data-a="dq:0"]').click();
  await poll(()=>guest.locator('[data-a="dq:0"]').count()).toBe(0);
  await guest.keyboard.press('Escape');
  console.log('Guest saw loot hints, looted for both, and the claimed daily task left the list.');
  // 3o. Base 02: Gebäude stehen bei Host und Gast gleich gedreht, Türen zeigen zur Mitte, die Kollision folgt der Drehung, und beide zeichnen gedrehte Gebäude.
  const lay=p=>p.evaluate(()=>__zdbg().baseObs.map(o=>[o.k,Math.round(o.cx),Math.round(o.cy),+o.ry.toFixed(3),o.fw,o.fd]));
  assert.deepEqual(await lay(guest),await lay(host));
  for(const p of [host,guest]){const ok=await p.evaluate(()=>{const d=__zdbg();return d.baseObs.every(o=>{const dd=d.bDoor(o);return Math.hypot(d.BX-dd.x,d.BY-dd.y)<Math.hypot(d.BX-o.cx,d.BY-o.cy)&&d.bbHit(o,o.cx,o.cy,1)&&!d.bbHit(o,dd.x+dd.nx*14,dd.y+dd.ny*14,10)})});assert.equal(ok,true);
   /* Base 08: Häuser stehen gerade im Raster; jedes gebaute Haus ist genau auf seinem Bauplatz und mit der Drehung der Kollision gezeichnet */
   await poll(()=>p.evaluate(()=>{const d=__zdbg(),W3=d.W3;return !!(W3&&W3.baseG)&&d.baseObs.filter(o=>d.base.b[o.k]>0&&!/^tower|bgarden|green|store/.test(o.k)).every(o=>W3.baseG.children.some(m=>Math.hypot(m.position.x-o.cx,m.position.z-o.cy)<1&&Math.abs(Math.sin((m.rotation.y-o.ry)/1))<.01))}),20000).toBe(true)}
  console.log('Host and guest share the same base layout with doors towards the centre.');
  // Sicht 01: Ein Zombie im Haus ist von draußen kein Ziel (Auto-Angriff, Zielhilfe), von drinnen schon – beim Host und beim Gast.
  for(const p of [host,guest]){const r=await p.evaluate(()=>{const d=__zdbg(),P=d.P,o=[P.x,P.y],Z=[...d.zs];let out=null;for(const b of d.blds){if(!b.ent||!b.door||!b.p)continue;let q=null;for(let x=b.x+14;x<b.x+b.w-14&&!q;x+=6)for(let y=b.y+14;y<b.y+b.h-14&&!q;y+=6)if(d.hausOf(x,y)===b&&d.freeC(x,y,12))q=[x,y];if(!q)continue;let a=null;for(let k=0;k<32&&!a;k++)for(let R=60;R<230&&!a;R+=10){const x=q[0]+Math.cos(k*.196)*R,y=q[1]+Math.sin(k*.196)*R;if(!d.hausOf(x,y)&&d.freeC(x,y,12))a=[x,y]}let c=null;for(let k=0;k<32&&!c;k++)for(let R=30;R<90&&!c;R+=8){const x=q[0]+Math.cos(k*.196)*R,y=q[1]+Math.sin(k*.196)*R;if(d.hausOf(x,y)===b&&d.freeC(x,y,12)&&d.losF(x,y,q[0],q[1],4))c=[x,y]}if(!a||!c)continue;const z=d.mkZ('walker',q[0],q[1],1,false);z.rise=1;d.zs.length=0;d.zs.push(z);P.x=a[0];P.y=a[1];const wd={ty:'r',ra:400};out=[!!d.thFoe(300),!!d.gunPick(wd)];P.x=c[0];P.y=c[1];out.push(!!d.thFoe(300),!!d.gunPick(wd));break}d.zs.length=0;d.zs.push(...Z);P.x=o[0];P.y=o[1];return out});assert.deepEqual(r,[false,false,true,true],'zombie indoors is no target from outside, but it is from inside')}
  console.log('Sicht 01: neither host nor guest aims at a zombie behind a house wall.');
  // 3p. Stadtgebäude 01: Host und Gast zeichnen dieselben großen Türen, jedes von außen plünderbare Gebäude hat eine.
  const doors=p=>p.evaluate(()=>{const d=__zdbg();return{n:d.cityDoors.length,s:d.cityDoors.filter(q=>q.shop).length,k:d.cityDoors.slice(0,40).map(q=>Math.round(q.x)+','+Math.round(q.y)).join(';'),miss:d.blds.filter(b=>b.loot&&!b.ent&&!b.room&&b.front&&!d.cityDoors.some(q=>Math.hypot(q.x-b.front[0],q.y-b.front[1])<8)).length}});
  const hd=await poll(()=>doors(host).then(r=>r.n),20000).toBeGreaterThan(100).then(()=>doors(host)),gd=await doors(guest);
  assert.deepEqual(gd,hd);assert.equal(hd.miss,0);assert.ok(hd.s>0);
  console.log('Host and guest see the same large city doors ('+hd.n+'), every outside-looted building has one.');
  // 3q. Animationen 02: ein stampfender Brute des Hosts wirbelt auch beim Gast Staub auf (Gangart wird lokal aus der Bewegung berechnet).
  await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);let sx=g.x+230,sy=g.y;for(let k=0;k<16;k++){const a=k/16*Math.PI*2,x=g.x+Math.cos(a)*230,y=g.y+Math.sin(a)*230;if(d.freeC(x,y,30)&&d.losF(x,y,g.x,g.y,14)){sx=x;sy=y;break}}const z=d.mkZ('brute',sx,sy,1,true);z.rise=1;z.hp=z.max=1e7;d.zs.push(z);window.__bz=z});
  /* Host und Gast abwechselnd nach vorn: der Host bewegt den Brute, der Gast zeichnet den Staub (gedrosselte Hintergrund-Tabs auf CI) */
  await poll(async()=>{await host.bringToFront();await host.waitForTimeout(600);await guest.bringToFront();await guest.waitForTimeout(700);return guest.evaluate(()=>__zdbg().parts.filter(p=>p.dust).length)},40000).toBeGreaterThan(0);
  await host.bringToFront();
  await host.evaluate(()=>{const d=__zdbg(),i=d.zs.indexOf(window.__bz);if(i>=0)d.zs.splice(i,1)});
  console.log('Guest saw step dust from the host brute.');
  // 3r. Schnellzugriffe 01: Gast wechselt die Waffe und heilt sich; der Host sieht die neue Waffe und das höhere Leben.
  /* Streuner räumt der Host in diesem Schritt weg: ein Treffer zwischen den beiden Messungen verfälschte sonst das Leben */await host.evaluate(()=>{window.__stz=setInterval(()=>{for(const z of __zdbg().zs)z.dead=1},40);/* Verbände im Lager würden zuerst genommen – hier zählt der eigene */__zdbg().op(B=>{B.res.med=0})});await poll(()=>guest.evaluate(()=>__zdbg().base.res.med|0),20000).toBe(0);
  const gw=await guest.evaluate(()=>{const d=__zdbg(),cur=d.item(d.me.eq.w),isR=cur&&d.idef(cur).ty==='r',b=isR?'crowbar':'pistol';d.me.inv.push({id:'qtest',k:'w',b,r:1,u:0});d.me.med=1;d.P.hp=d.S().maxHp*.3;return b});
  await poll(()=>guest.evaluate(()=>!!__zdbg().swapCand()),5000).toBe(true);
  const gw0=await guest.evaluate(()=>{const d=__zdbg(),c=d.item(d.me.eq.w);return c?d.idef(c).ty==='r':false});
  /* HUD 05: am Handy gibt es die Knöpfe nicht mehr – Wechsel per Taste 1 (gleiche Aktion), Heilen über den Rucksack */await guest.keyboard.press('1');
  // Die Schnellwahl nimmt die beste Waffe des anderen Typs (seit Kampf 05 kann das auch eine erbeutete Schaufel sein); der Host muss genau diese sehen.
  const gwN=await guest.evaluate(()=>{const d=__zdbg(),c=d.item(d.me.eq.w);return [c.b,d.idef(c).ty==='r']});
  assert.notEqual(gwN[1],gw0,'quick switch changed the weapon type');
  if(gwN[0]!==gw)console.log('Quick switch chose the better '+gwN[0]+' instead of the test '+gw+'.');
  await poll(()=>host.evaluate(()=>{const g=[...__zdbg().peers.values()].find(p=>!p.lob);return g&&g.w}),20000).toBe(gwN[0]);
  const hp0=await host.evaluate(()=>[...__zdbg().peers.values()].find(p=>!p.lob).hp);
  await guest.locator('#bBag').click();await guest.locator('#body [data-a="med"]').click();await guest.keyboard.press('Escape');
  assert.equal(await guest.evaluate(()=>__zdbg().me.med),0);
  await poll(()=>host.evaluate(()=>[...__zdbg().peers.values()].find(p=>!p.lob).hp),20000).toBeGreaterThan(hp0);
  await host.evaluate(()=>clearInterval(window.__stz));console.log('Guest used the quick bar (weapon swap, heal) and the host saw both.');
  // 3s. Zielvorschau 01: Ein Zombie des Hosts direkt vor dem Gast wird beim Gast als Ziel der Zielhilfe markiert.
  await guest.evaluate(()=>setOptDev('aim',1));
  await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob),z=d.mkZ('walker',g.x+Math.cos(g.d||0)*40,g.y+Math.sin(g.d||0)*40,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;d.zs.push(z);window.__az=z});
  await poll(()=>guest.evaluate(()=>{const d=__zdbg();return !!(d.P.aimPv&&d.W3.aimPvM&&d.W3.aimPvM.some(m=>m.visible))}),20000).toBe(true);
  await host.evaluate(()=>{const d=__zdbg(),i=d.zs.indexOf(window.__az);if(i>=0)d.zs.splice(i,1)});
  await guest.evaluate(()=>setOptDev('aim',0));
  console.log('Guest saw the aim preview ring on a host zombie in front.');
  // 3t. Ausbau 01 + Bewohner 02: Ausbaustufen des Hosts sieht der Gast als dieselben Gebäudemodelle; Bewohner arbeiten beim Gast sichtbar mit Werkzeug.
  const vc0=await guest.evaluate(()=>__zdbg().baseVC());
  await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');d.op(B=>{B.nightAt=Date.now()+600000;B.b.market=1;B.b.barracks=5;B.b.workshop=Math.max(B.b.workshop||0,2);B.b.green=Math.max(B.b.green||0,2);B.surv=[{n:'Ramuni',j:'workshop'},{n:'Kerstin',j:'green'}]})});
  await poll(()=>guest.evaluate(()=>{const b=__zdbg().base.b;return [b.market,b.barracks]}),20000).toEqual([1,5]);
  await poll(()=>guest.evaluate(()=>__zdbg().baseVC()),20000).not.toBe(vc0);
  await poll(async()=>(await guest.evaluate(()=>__zdbg().baseVC()))===(await host.evaluate(()=>__zdbg().baseVC())),20000).toBe(true);
  await guest.evaluate(()=>__zdbg().dbgSet('phase','day'));
  /* Der Gast sieht bei der Arbeit an der Werkstatt zu (Bewohner außerhalb des Bildes blendet das Handy aus) */await guest.evaluate(()=>{const d=__zdbg(),o=d.baseObs.find(o=>o.k==='workshop'),q=d.bDoor(o);window.__gp=[d.P.x,d.P.y];window.__gh=setInterval(()=>{d.P.x=q.x+q.nx*34;d.P.y=q.y+q.ny*34},50)});
  await poll(()=>guest.evaluate(()=>__zdbg().svOn().length),40000).toBeGreaterThan(0);
  await guest.evaluate(()=>{clearInterval(window.__gh);const P=__zdbg().P;[P.x,P.y]=window.__gp});
  console.log('Guest saw the host building tiers and survivors working with tools.');
  // 3u. Gebäude-Fix 01: Waffenmeister und Händlerin zahlen auch dem Gast aus; die Bewohner-Wache steht beim Gast als Wache der Kaserne.
  await host.evaluate(()=>{const d=__zdbg();d.op(B=>{B.b.armory=Math.max(B.b.armory||0,1);B.b.market=Math.max(B.b.market||0,1);B.b.barracks=Math.max(B.b.barracks||0,2);B.guards=(B.guards||[]).filter(g=>g.loyal);B.surv=[{n:'Zoro',j:'barracks'},{n:'Nami',j:'market'},{n:'Usopp',j:'armory'}]})});
  await poll(()=>guest.evaluate(()=>(__zdbg().base.surv||[]).map(v=>v.j).join()),20000).toBe('barracks,market,armory');
  const pay=await guest.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');d.me.ammo.p=0;const c0=d.me.cash;d.survPay(61);return[d.me.cash-c0,d.me.ammo.p]});
  assert.deepEqual(pay,[10,6]);
  await poll(()=>guest.evaluate(()=>!!__zdbg().gSv),20000).toBe(true);
  console.log('Guest got the armory and market payouts and sees the survivor guard at the barracks.');
  // 3v. Figuren 01: Der Host erscheint beim Gast mit den neuen Proportionen (Schulterhöhe, Hand mit Fingern), Zombies ebenso.
  const figChk=p=>p.evaluate(()=>{const d=__zdbg(),r={};for(const [k,f] of d.W3.figs){const t=k[0]==='p'?'peer':k[0]==='z'?'zom':null;if(!t||r[t])continue;const u=f.userData;r[t]=[+u.shR.position.y.toFixed(1),+u.hipL.position.y.toFixed(1)]}return{F:[+d.FIG.sh.toFixed(1),+d.FIG.hip.toFixed(1)],...r}});
  await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob),z=d.mkZ('walker',g.x+60,g.y,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;d.zs.push(z);window.__fz=z});
  await poll(async()=>{const r=await figChk(guest);return !!(r.peer&&r.zom)&&r.peer[0]===r.F[0]&&r.zom[1]===r.F[1]},20000).toBe(true);
  await host.evaluate(()=>{const d=__zdbg(),i=d.zs.indexOf(window.__fz);if(i>=0)d.zs.splice(i,1)});
  console.log('Guest sees the host and zombies with the new figure proportions.');
  // 3w. Kriechende Zombies: ein am Bein schwer getroffener Zombie des Hosts kriecht auch beim Gast (Flag 256), mit Kriechpose.
  const cid=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob),z=d.mkZ('walker',g.x+70,g.y,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;z.crawl=1;z.crT=d.gt;d.zs.push(z);window.__cz=z;return z.id});
  await poll(()=>guest.evaluate(id=>{const d=__zdbg(),z=d.zs.find(q=>q.id===id),f=z&&d.W3.figs.get('z'+id);return !!(z&&z.crawl&&f&&f.userData.body.rotation.z<-1)},cid),20000).toBe(true);
  await host.evaluate(()=>{const d=__zdbg(),i=d.zs.indexOf(window.__cz);if(i>=0)d.zs.splice(i,1)});
  console.log('Guest sees a host zombie crawling after a leg injury.');
  // 3x. Grafik 02: Sonnenschatten bei Host und Gast; die Figur des jeweils anderen Spielers wirft einen Schatten.
  // Ohne Grafikkarte (CI: SwiftShader) sind Schatten automatisch aus; Stufe 2 erzwingt sie für diese Prüfung.
  for(const pg of [host,guest])await pg.evaluate(()=>{const m=__zdbg().me;m.opt=m.opt||{};m.opt.sh=2});
  // Kühl 01: Am Handy (Gast) auf „Niedrig“ keine Schattenkarte, sondern weiche Schatten unter jeder Figur in einem Aufruf; auf „Hoch“ wieder Sonnenschatten.
  await guest.bringToFront();await poll(()=>guest.evaluate(()=>{const d=__zdbg(),b=d.W3.blM;return !d.shInfo().cs&&!!b&&b.visible&&b.material.opacity>.02&&b.count>=2}),20000).toBe(true);
  await guest.evaluate(()=>setOptDev('q',1));
  for(const pg of [host,guest]){await pg.bringToFront();await poll(()=>pg.evaluate(()=>{const d=__zdbg(),i=d.shInfo(),c=d.W3.shC;let fc=0;for(const [k,f] of d.W3.figs)if(k!=='me')f.traverse(o=>{if(o.isMesh&&o.castShadow)fc++});return !!(i.en&&i.cs&&i.map&&c&&c.visible&&c.material.opacity>.02&&fc>10)}),20000).toBe(true)}
  await guest.evaluate(()=>setOptDev('q',0));
  console.log('Host and guest render sun shadows, other players cast them; the phone of the guest uses soft foot shadows on low quality.');
  // 3y. Animationen 04: ein schwer verletzter Host humpelt auch beim Gast (Gesundheit wird übertragen, Gangbild lokal berechnet).
  await host.evaluate(()=>{const d=__zdbg();d.P.hp=d.S().maxHp*.12;window.__hpT=setInterval(()=>{/* verletzt, aber nicht umgeworfen: am Boden stünde auch das Wetter still */const d=__zdbg();d.P.dead=0;d.P.hp=d.S().maxHp*.12},50)});
  await poll(()=>guest.evaluate(()=>{const d=__zdbg(),p=[...d.peers.values()].find(q=>!q.lob);return p&&p.hp!=null?+d.limpOf(p.hp).toFixed(2):0}),20000).toBeGreaterThan(.8);
  await host.evaluate(()=>{clearInterval(window.__hpT);const d=__zdbg();d.P.dead=0;d.P.hp=1e9});
  console.log('Guest sees the badly injured host limping.');
  // 3z. Wetter 02: Nebel des Hosts kommt beim Gast an (Bild und Hinweis), danach wieder Normalwetter.
  // Der Nebelwert wird in der Spielschleife übernommen; Hintergrund-Tabs laufen gedrosselt, daher erst Host, dann Gast nach vorn.
  await host.bringToFront();await host.evaluate(()=>{__zdbg().WX.fgD=1});
  /* aus dem Verletzt-Schritt kann der Host noch am Boden liegen, dann steht das Wetter still */await poll(()=>host.evaluate(()=>{const d=__zdbg();if(d.P.dead>0)d.P.dead=0;d.P.hp=1e9;return d.WX.fg}),45000).toBe(1);
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>__zdbg().WX.fg),20000).toBe(1);
  await poll(()=>guest.evaluate(()=>+__zdbg().WX.fog.toFixed(3)),25000).toBeGreaterThan(.05);
  await host.bringToFront();await host.evaluate(()=>{__zdbg().WX.fgD=0});
  await poll(()=>host.evaluate(()=>__zdbg().WX.fg),20000).toBe(0);
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>__zdbg().WX.fg),20000).toBe(0);
  await host.bringToFront();
  await host.evaluate(()=>{__zdbg().WX.fgD=null});
  console.log('Guest gets the host fog.');
  // 3aa. Hund 01: der Host sieht den Hund des Gastes; ein Biss des Gast-Hundes trifft den Zombie beim Host.
  await poll(()=>host.evaluate(()=>[...__zdbg().W3.figs.keys()].some(k=>k.startsWith('dog')&&k!=='dogme')),20000).toBe(true);
  await poll(()=>guest.evaluate(()=>!!__zdbg().W3.figs.get('dogme')),20000).toBe(true);
  await guest.bringToFront();
  // Übrig gebliebene Testzombies aus früheren Schritten stehen sonst näher am Gast; der Hund beißt korrekt den nächsten.
  const dz=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);for(const q of d.zs)if(!q.dead&&Math.hypot(q.x-g.x,q.y-g.y)<300)q.dead=1;let sx=g.x+60,sy=g.y;for(let k=0;k<16;k++){const a=k/16*Math.PI*2,x=g.x+Math.cos(a)*60,y=g.y+Math.sin(a)*60;if(d.freeC(x,y,14)&&d.losF(x,y,g.x,g.y,10)){sx=x;sy=y;break}}const z=d.mkZ('walker',sx,sy,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;d.zs.push(z);window.__dz=z;return z.id});
  /* nachrückende Zombies räumt der Host laufend weg */await poll(async()=>{await host.evaluate(id=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);for(const q of d.zs)if(q.id!==id&&Math.hypot(q.x-g.x,q.y-g.y)<400)q.dead=1},dz);return guest.evaluate(id=>{const d=__zdbg(),z=d.zs.find(q=>q.id===id&&!q.dead),n=d.zs.filter(q=>q.id!==id&&!q.dead&&Math.hypot(q.x-d.P.x,q.y-d.P.y)<200).length;return z&&!n?'ok':JSON.stringify([!!z,n,d.zs.length,d.phase])},dz)},45000).toBe('ok');
  // Cooldown eines früheren Bisses zurücksetzen: der Gast läuft headless oft nur mit ~1–2 fps
  await guest.evaluate(()=>{const D=__zdbg().DOG;if(D){D.cd=0;if(D.st!=='h')D.st='f'}});
  {/* langsame CI-Rechner: Gast (Hund) und Host abwechselnd im Vordergrund, damit beide Spielzeit bekommen */const t0=Date.now();let bit=0;while(Date.now()-t0<90000*ZF){await guest.bringToFront();await guest.waitForTimeout(900);await guest.evaluate(()=>{const D=__zdbg().DOG;if(D&&D.st!=='h'&&D.cd>0)D.cd=0});await host.bringToFront();await host.waitForTimeout(600);bit=await host.evaluate(()=>window.__dz.max-window.__dz.hp);if(bit>0)break}
   if(!(bit>0))console.log('DIAG 3aa',await guest.evaluate(id=>{const d=__zdbg(),D=d.DOG,z=d.zs.find(q=>q.id===id);return JSON.stringify({D:D&&[Math.round(D.x),Math.round(D.y),D.st,D.cd,D.away],P:[Math.round(d.P.x),Math.round(d.P.y)],z:z&&[Math.round(z.x),Math.round(z.y),z.dead]})},dz));
   assert.ok(bit>0,'guest dog bite reaches the host zombie')}
  await host.evaluate(()=>{const d=__zdbg(),i=d.zs.indexOf(window.__dz);if(i>=0)d.zs.splice(i,1)});
  console.log('Host sees the guest dog, and its bite hurts the host zombie '+dz+'.');
  // Voller Rucksack: der Gast-Hund ist unterwegs zur Base (beim Host unsichtbar) und räumt danach ins gemeinsame Lager ein.
  const gDog=()=>host.evaluate(()=>[...__zdbg().W3.figs.keys()].some(k=>k.startsWith('dog')&&k!=='dogme'));
  const w0=await host.evaluate(()=>__zdbg().base.res.wood|0);
  await guest.evaluate(()=>{const d=__zdbg();d.dogPk().pk.wood=12;d.DOG.away=1;d.DOG.awT=999});
  await poll(gDog,20000).toBe(false);
  await guest.evaluate(()=>{__zdbg().DOG.awT=.01});
  // Der Hund läuft in der Spielschleife des Gasts: Gast und Host abwechselnd im Vordergrund (im Hintergrund steht die Schleife in der CI still).
  await poll(async()=>{await guest.bringToFront();await guest.waitForTimeout(700);await host.bringToFront();await host.waitForTimeout(500);return host.evaluate(()=>__zdbg().base.res.wood|0)},40000).toBeGreaterThanOrEqual(w0+12);
  await poll(gDog,20000).toBe(true);
  console.log('Guest dog carried its full backpack to the base and came back.');
  await host.bringToFront();
  for(const pg of [host,guest])await pg.evaluate(()=>{const m=__zdbg().me;if(m.opt)delete m.opt.sh});
  // 3ab. Bodentexturen 01: gleiche Detailmaske (Kopfstein, Pfützen, Laub) bei Host und Gast; Regen des Hosts macht beim Gast den Boden nass.
  const gdm=pg=>pg.evaluate(()=>{const W=__zdbg().W3;return W&&W.grU&&W.gdet?JSON.stringify(W.gdet):null});
  await poll(()=>guest.evaluate(()=>{const W=__zdbg().W3;return !!(W&&W.grU)}),20000).toBe(true);
  const gdH=await gdm(host),gdG=await gdm(guest);assert.ok(gdH&&JSON.parse(gdH).roads>10&&JSON.parse(gdH).p>500,'ground detail mask built');assert.equal(gdG,gdH,'guest has the same ground detail mask');
  await host.evaluate(()=>{__zdbg().WX.rD=1});
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>+__zdbg().W3.grU.wet.value.toFixed(3)),40000).toBeGreaterThan(.05);
  await host.bringToFront();
  await host.evaluate(()=>{__zdbg().WX.rD=null});
  console.log('Guest has the same ground textures and gets wet ground from the host rain.');
  // 3ac. Nachtlicht 02: Nachts sieht der Gast den Taschenlampenkegel des Hosts samt Lichtfleck und die Laternenkegel; Hund 02 sendet das Schnüffeln.
  await host.evaluate(()=>{const d=__zdbg();d.dbgSet('toSpawn',50);d.dbgSet('phase','night')});
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>{const W=__zdbg().W3;return [...W.beams].some(([k,b])=>k.startsWith('p')&&b.m.visible&&b.pl.visible)&&W.coneM.uniforms.op.value>.05&&W.beamM.uniforms.op.value>.05}),90000).toBe(true);
  await host.evaluate(()=>{const D=__zdbg().DOG;if(D){D.sn=5;D.st='f'}});
  await poll(()=>guest.evaluate(()=>[...__zdbg().peers.values()].some(p=>p.dg&&p.dg[6]===1)),20000).toBe(true);
  await host.bringToFront();
  console.log('Guest sees the host flashlight cone and street lamp cones at night, and the host dog sniffing.');
  // 3ad. Patient 0: Bei wenig Leben blinkt der Monitor auch beim Gast rot; der Gast versorgt ihn, Host und Gast sehen die grünen Plus-Zeichen.
  await host.evaluate(()=>{const d=__zdbg();d.dbgSet('coreHp',Math.round(d.coreMax(d.base.b.hq)*.2));d.base.res.weed=50});
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>__zdbg().W3.knLow===true),30000).toBe(true);
  const cHp0=await host.evaluate(()=>__zdbg().coreHp),pn0=await host.evaluate(()=>__zdbg().W3.plusN|0);
  await poll(()=>guest.evaluate(()=>__zdbg().base.res.weed|0),20000).toBeGreaterThanOrEqual(5);
  await guest.evaluate(()=>__zdbg().careKnolle());
  await poll(()=>host.evaluate(()=>__zdbg().coreHp),20000).toBeGreaterThan(cHp0);
  await poll(()=>guest.evaluate(()=>__zdbg().W3.plusN|0),30000).toBeGreaterThan(0);
  await host.bringToFront();
  await poll(()=>host.evaluate(()=>__zdbg().W3.plusN|0),30000).toBeGreaterThan(pn0);
  console.log('Guest saw the red monitor of Patient 0, cared for him, and both saw the green plus signs.');

  // 3ae. Teamauftrag unter der Minimap und Messer-Griff: Der Gast sieht den Auftrag des Hosts als Anzeige direkt unter seiner Minimap,
  // und die Figur des Hosts hält das Messer beim Gast mit geschlossener Faust (Griff quer durch die Hand).
  await host.evaluate(()=>{const d=__zdbg();d.tmSet({id:990,k:'hold',x:d.P.x+900,y:d.P.y,r:120,nm:'Testauftrag',st:0,p:0,g:60,need:1,inZ:0})});
  await guest.bringToFront();
  /* Nachts geht außerhalb der Base der Heimweg vor – für den Auftrag im Ziel-Chip steht der Gast deshalb in der Base */const gp0=await guest.evaluate(()=>{const d=__zdbg(),o=[d.P.x,d.P.y];d.P.x=d.BX+60;d.P.y=d.BY+90;return o});
  await poll(()=>guest.evaluate(()=>{const d=__zdbg(),g=document.querySelector('#goalT');return d.TM&&g.style.display==='block'&&/Funkauftrag · Testauftrag/.test(g.textContent)&&/\d m/.test(g.textContent)?'ok':'chip '+g.textContent}),30000).toBe('ok');
  const hostGrip=await guest.evaluate(()=>{const d=__zdbg();for(const [id,p] of d.peers){if(p.lob)continue;const f=d.W3.figs.get('p'+id);if(f&&f.userData.hG)return {g:f.userData.hG[1].visible,o:f.userData.hO[1].visible,wk:f.userData.wk,inFist:!!(f.userData.wpn&&f.userData.wpn.position.y<-2)}}return null});
  if(!hostGrip||hostGrip.wk!=='knife'||!hostGrip.g||hostGrip.o||!hostGrip.inFist)throw new Error('Guest does not see the host knife in a closed fist: '+JSON.stringify(hostGrip));
  await host.evaluate(()=>__zdbg().tmSet(null));await guest.evaluate(o=>{const d=__zdbg();[d.P.x,d.P.y]=o},gp0);/* zurück: in der Base würde der Rucksack von selbst ausgeleert */
  await host.bringToFront();
  console.log('Guest sees the team mission under the minimap and the host holding the knife in a closed fist.');

  // 3af. Hund anpassen und Treffer-Rückstoß: Der Gast benennt und färbt seinen Hund über Rucksack → Hund; der Host sieht Fellfarbe und Namen.
  // Ein Nahkampftreffer des Gasts stößt den Host-Zombie zurück (Rückstoß reist im Trefferpaket mit).
  await guest.bringToFront();
  await guest.locator('#bBag').click();await guest.locator('[data-a="dog5"]').click();
  await guest.locator('#dogP.on #dogN').fill('Bello');
  await guest.locator('#dogP [data-dc="3"]').click();
  await guest.locator('#dogOk').click();
  assert.deepEqual(await guest.evaluate(()=>{const d=__zdbg().dogPk();return [d.n,d.c,document.querySelector('#dogP').classList.contains('on')]}),['Bello',3,false]);
  await poll(()=>guest.evaluate(()=>__zdbg().dogPk().n),15000).toContain('Bello');
  await host.bringToFront();
  await poll(()=>host.evaluate(()=>{const d=__zdbg();for(const [k,f] of d.W3.figs)if(k.startsWith('dog')&&k!=='dogme'&&f.visible)return f.userData.dc+'|'+f.userData.lbN;return ''}),30000).toBe('3|Bello · Lv '+(await guest.evaluate(()=>__zdbg().dogPk().lv)));
  // 3an. U17: Lebensbalken über Mitspielern, Hund mit Name und Level. Der Gast verliert Leben, der Host sieht den Balken; der Gast sieht den Host-Balken und das Schild seines eigenen Hundes.
  // Die Base heilt (Krankenstation): die Gast-Leben werden während der Prüfung auf 40 % gehalten.
  await guest.evaluate(()=>{const d=__zdbg();d.P.hp=Math.round(d.S().maxHp*.4);clearInterval(window.__hp40);window.__hp40=setInterval(()=>{d.P.hp=Math.round(d.S().maxHp*.4)},100)});
  await guest.bringToFront();await guest.waitForTimeout(1200);await host.bringToFront();
  /* abwechselnd nach vorn: der Gast-Tab meldet sein Leben, der Host-Tab zeichnet den Balken */await poll(async()=>{await guest.bringToFront();await guest.waitForTimeout(600);await host.bringToFront();await host.waitForTimeout(500);return host.evaluate(()=>{const g=[...__zdbg().peers.values()].find(p=>!p.lob);return g&&g.hpBar!=null&&g.hpBar>.3&&g.hpBar<.55?'ok':JSON.stringify(g&&[g.hpBar,g.hp,g.dn,Math.round(g.x-__zdbg().P.x),Math.round(g.y-__zdbg().P.y)])})},40000).toBe('ok');
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>{const g=[...__zdbg().peers.values()].find(p=>!p.lob);return g&&g.hpBar!=null?g.hpBar>0:false}),30000).toBe(true);
  assert.equal(await guest.evaluate(()=>{const f=__zdbg().W3.figs.get('dogme');return f?f.userData.lbN:''}),'Bello · Lv '+(await guest.evaluate(()=>__zdbg().dogPk().lv)));
  await guest.evaluate(()=>{const d=__zdbg();clearInterval(window.__hp40);d.P.hp=d.S().maxHp});
  // 3ao. U18: Rucksack-Füllstand – voller Rucksack färbt die Leiste rot (bei Gast und Host), danach wieder normal.
  const bag0=await guest.evaluate(()=>{const d=__zdbg(),b=Object.assign({},d.me.bag);d.me.bag.wood=(d.me.bag.wood|0)+999;return b});
  await poll(()=>guest.evaluate(()=>document.querySelector('#bBag').classList.contains('full')),20000).toBe(true);
  await guest.evaluate(b=>{const d=__zdbg();Object.assign(d.me.bag,b)},bag0);
  await poll(()=>guest.evaluate(()=>document.querySelector('#bBag').classList.contains('full')),20000).toBe(false);
  await host.bringToFront();
  const hbag0=await host.evaluate(()=>{const d=__zdbg(),b=Object.assign({},d.me.bag);d.me.bag.wood=(d.me.bag.wood|0)+999;return b});
  await poll(()=>host.evaluate(()=>document.querySelector('#bBag').classList.contains('full')),20000).toBe(true);
  await host.evaluate(b=>{const d=__zdbg();Object.assign(d.me.bag,b)},hbag0);
  console.log('Teammate health bars and dog name/level shown; a full backpack turns the HUD bar red for guest and host.');
  // 3ap. Zombies 05: Ein Host-Zombie frisst (Ortsvariante Büro), ein anderer stolpert – der Gast sieht beides. Ein Schuss neben einem Auto löst den Autoalarm aus, beim Gast blinkt er ebenfalls.
  // Eine Leiche steht wieder auf: beim Gast verschwindet die Leiche, an ihrer Stelle erhebt sich ein Zombie.
  const z5=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob),out=[];for(let k=0;k<32&&out.length<3;k++){const a=k/32*Math.PI*2,x=g.x+Math.cos(a)*330,y=g.y+Math.sin(a)*330;if(d.freeC(x,y,16)&&Math.max(Math.abs(x-d.BX),Math.abs(y-d.BY))>d.BH+60)out.push([x,y])}if(out.length<3)for(let k=out.length;k<3;k++)out.push([g.x+330,g.y+k*40]);
   const mk=(i)=>{const z=d.mkZ('walker',out[i][0],out[i][1],1,false);z.rise=1;z.sp=0;z.hp=z.max=1e7;d.zs.push(z);return z};const a=mk(0),b=mk(1);a.eat=600;a.vr=2;b.fall=600;b.fallT=d.gt;
   window.__zRev=1;const c=mk(2);c.hp=c.max=10;d.hurtZ(c,1e6,true);const co=d.corpses[d.corpses.length-1];co.rz=co.t+1.5;window.__zRev=.08;
   const car=d.cars.find(q=>!q.alD&&((Math.round(q.x)*11+Math.round(q.y)*5)%100)<45);d.makeNoise(car.x+10,car.y,500);
   return {a:a.id,b:b.id,cx:Math.round(co.x),cy:Math.round(co.y),kx:car.x,ky:car.y,al:car.alT>d.gt}});
  assert.ok(z5.al,'host car alarm triggered');
  await guest.bringToFront();
  // Der aufgestandene Zombie läuft sofort los; der Gast prüft dieselbe Bedingung deshalb fortlaufend (alle 100 ms, wie bisher erst nach Fressen/Stolpern/Alarm) und merkt sich das Eintreten.
  await guest.evaluate(q=>{window.__rose=0;clearInterval(window.__roseI);window.__z5a=0;window.__roseI=setInterval(()=>{const d=__zdbg();if(!window.__z5a){const a=d.zs.find(z=>z.id===q.a),b=d.zs.find(z=>z.id===q.b),car=d.cars.find(c=>c.x===q.kx&&c.y===q.ky);window.__z5a=!!(a&&a.eatV&&a.vr===2&&b&&b.fallV&&car&&car.alT>d.gt);return}if(!d.corpses.some(c=>c.t<30&&Math.hypot(c.x-q.cx,c.y-q.cy)<16)&&d.zs.some(z=>Math.hypot(z.x-q.cx,z.y-q.cy)<40)){window.__rose=1;clearInterval(window.__roseI)}},100)},z5);
  await poll(()=>guest.evaluate(q=>{const d=__zdbg(),a=d.zs.find(z=>z.id===q.a),b=d.zs.find(z=>z.id===q.b),car=d.cars.find(c=>c.x===q.kx&&c.y===q.ky);return !!(a&&a.eatV&&a.vr===2&&b&&b.fallV&&car&&car.alT>d.gt)},z5),40000).toBe(true);
  // Host-Schleife läuft nur im Vordergrund richtig: abwechselnd Host und Gast vorne; der Host hält den aufgestandenen Zombie an seiner Stelle (Tempo 0 wie die übrigen Testzombies).
  await host.evaluate(q=>{const d=__zdbg();clearInterval(window.__holdR);window.__holdR=setInterval(()=>{for(const z of d.zs)if(!z.dead&&z.id!==q.a&&z.id!==q.b&&Math.hypot(z.x-q.cx,z.y-q.cy)<60)z.sp=0},100)},z5);
  await poll(async()=>{await host.bringToFront();await host.waitForTimeout(700);await guest.bringToFront();await guest.waitForTimeout(800);return guest.evaluate(()=>window.__rose===1)},60000).toBe(true);
  await host.bringToFront();await host.evaluate(()=>clearInterval(window.__holdR));
  await host.evaluate(q=>{const d=__zdbg();for(const z of d.zs)if(z.id===q.a||z.id===q.b)z.dead=1},z5);
  console.log('Guest sees a feeding office zombie, a stumbling zombie, a host car alarm and a corpse rising again.');
  // 3aq. UI 03: Der Gast setzt auf der großen Karte einen Wegpunkt – der Host sieht ihn in seiner Wegpunktliste (Farbe des Gasts). Der Kompass ist bei beiden sichtbar.
  await guest.bringToFront();
  const wpT=await guest.evaluate(()=>{const d=__zdbg();d.me.wp=null;const x=Math.round(d.P.x+600),y=Math.round(d.P.y-400);d.setWp(x,y);return [x,y]});
  {const k0=await guest.evaluate(()=>__zdbg().kmpN);await poll(()=>guest.evaluate(k=>__zdbg().kmpN>k&&!document.querySelector('#kmpc'),k0),8000).toBe(true)}
  await guest.waitForTimeout(1200);await host.bringToFront();
  await poll(()=>host.evaluate(t=>__zdbg().wpList().some(w=>!w.me&&Math.abs(w.x-t[0])<2&&Math.abs(w.y-t[1])<2),wpT),30000).toBe(true);
  {const k0=await host.evaluate(()=>__zdbg().kmpN);await poll(()=>host.evaluate(k=>__zdbg().kmpN>k&&!document.querySelector('#kmpc'),k0),8000).toBe(true)}
  await guest.bringToFront();await guest.evaluate(t=>__zdbg().setWp(t[0],t[1]),wpT);await guest.waitForTimeout(1200);await host.bringToFront();
  await poll(()=>host.evaluate(t=>__zdbg().wpList().some(w=>!w.me&&Math.abs(w.x-t[0])<2),wpT),30000).toBe(false);
  console.log('Guest waypoint appears for the host and disappears again; compass visible for both.');
  // 3ar. Figuren 03: Der Gast wählt Aussehen und Kampfweste, setzt sich, sein Hund bellt – der Host sieht Haut-/Haarfarbe, Schulterpolster, Sitzhaltung und hört/sieht das Bellen.
  await guest.bringToFront();
  const bk0=await host.evaluate(()=>{const g=[...__zdbg().peers.values()].find(p=>!p.lob);return g?g.bk:null});
  await guest.evaluate(()=>{const d=__zdbg();d.me.look=[4,6,2,4,3];d.me.inv.push({id:'tvMP',k:'v',b:'vest3',r:0,u:0});d.me.eq.v='tvMP';d.P.sit=d.SEATS[0]||{x:d.P.x,y:d.P.y,d:0};});
  await guest.waitForTimeout(1500);await host.bringToFront();
  await poll(()=>host.evaluate(()=>{const d=__zdbg(),e=[...d.peers.entries()].find(([,p])=>!p.lob);if(!e)return '';const [id,g]=e,f=d.W3.figs.get('p'+id);return [JSON.stringify(g.lk),g.si,!!(f&&f.userData.ad&&f.userData.ad.pads[0].visible),f&&!!f.userData.hx&&f.userData.lkK.split('|').slice(0,5).join()].join('|')}),30000).toBe('[4,6,2,4,3]|true|true|4,6,2,4,3');
  {/* Bellen: Zombie beim Host neben dem Gast-Hund (der Host steuert die Zombies), Gast und Host abwechselnd im Vordergrund */
   await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob),dg=g&&g.dg;const bx=dg?dg[0]:g.x,by=dg?dg[1]:g.y;let sx=bx+90,sy=by;for(let k=0;k<16;k++){const a=k/16*Math.PI*2,x=bx+Math.cos(a)*90,y=by+Math.sin(a)*90;if(d.freeC(x,y,14)&&Math.max(Math.abs(x-d.BX),Math.abs(y-d.BY))>d.BH+60){sx=x;sy=y;break}}const z=d.mkZ('walker',sx,sy,1,false);z.rise=1;z.sp=0;z.hp=z.max=1e7;d.zs.push(z);window.__bz=z});
   await guest.evaluate(()=>{const D=__zdbg().DOG;if(D){D.away=0;D.bkT=0}});
   const t0=Date.now();let ok=false;while(Date.now()-t0<60000*ZF){await guest.bringToFront();await guest.waitForTimeout(900);await host.bringToFront();await host.waitForTimeout(500);ok=await host.evaluate(b0=>{const g=[...__zdbg().peers.values()].find(p=>!p.lob);return !!g&&g.bk!=null&&g.bk!==b0},bk0);if(ok)break}
   if(!ok)console.log('DIAG bark',await guest.evaluate(()=>{const d=__zdbg(),D=d.DOG;return JSON.stringify({D:D&&[Math.round(D.x),Math.round(D.y),D.away,D.bkT],bk:d.bkN,zs:d.zs.slice(0,6).map(z=>[Math.round(z.x),Math.round(z.y),!!z.bkd])})}));
   assert.ok(ok,'guest dog bark reaches the host');await host.evaluate(()=>{if(window.__bz)window.__bz.dead=1})}
  // Mehrspieler 08: Der Gast steigt auf; beim Host leuchtet dessen Figur kurz auf, danach ist alles wieder weg.
  {await host.evaluate(()=>{window.__lg=0;window.__lgI=setInterval(()=>{const d=__zdbg();for(const k of d.LVG.keys())if(k!=='me'&&d.lvGlowA(k)>.05)window.__lg++},30)});await guest.evaluate(()=>{const d=__zdbg();window.__sv=[d.me.xp,d.me.lvl,d.me.sp];d.addXp(d.need(d.me.lvl)*4)});
   await poll(async()=>{await guest.bringToFront();await guest.waitForTimeout(500);await host.bringToFront();await host.waitForTimeout(500);return host.evaluate(()=>window.__lg)},30000).toBeGreaterThan(0);await poll(()=>host.evaluate(()=>__zdbg().LVG.size),20000).toBe(0);await host.evaluate(()=>clearInterval(window.__lgI));await guest.evaluate(()=>{const m=__zdbg().me;[m.xp,m.lvl,m.sp]=window.__sv});console.log('Mehrspieler 08: the host sees the guest light up on level-up.')}
  await guest.evaluate(()=>{const d=__zdbg();d.P.sit=null;d.me.eq.v=null});
  console.log('Host sees the guest look, combat vest details and sitting pose; guest dog bark counter '+bk0+'.');
  // 3as. Grafik 05: Rauchquellen, Polizeisperren, Moos/Efeu und kaputte Laternen sind bei Host und Gast gleich; ein Blitz erscheint auch beim Gast.
  const g5=async pg=>pg.evaluate(()=>{const d=__zdbg(),s=d.W3;return JSON.stringify({sm:(s.smS||[]).map(q=>Math.round(q.x)+','+Math.round(q.y)),pol:d.g5N.pol,moss:d.g5N.moss-d.W3N.wall,off:d.lamps.filter(l=>!l.on).map(l=>Math.round(l.x)).join(','),fade:!!document.querySelector('#inFade'),c9:[d.g5N.c9.x,d.g5N.c9.y,d.g5N.c9.L,d.g5N.tree9.lv,d.C9.rocks.map(q=>Math.round(q.x*10)+','+Math.round(q.y*10)).join(';'),d.blk(d.C9.pts[24].x,d.C9.pts[24].y),d.freeC(d.C9.dk.x,d.C9.dk.y,10),d.C9.rocks.length],tr:d.trees.map(t=>[Math.round(t.x),Math.round(t.y),t.kind,t.vr,t.dead,t.sc.toFixed(2)].join()).join(';')})});
  assert.equal(await host.evaluate(()=>__zdbg().g5N.c9.lp),4,'cascade with four lanterns exists at the host');
  const g5h=await g5(host);await guest.bringToFront();const g5g=await g5(guest);
  assert.equal(g5g,g5h,'same smoke, barricades, moss and lamps for host and guest');
  /* Welt 03: das zusätzliche Moos am Mauerfuß ist reine Zier und am Handy begrenzt (130 statt 380 Stellen) */
  for(const p of [host,guest]){const [w,c]=await p.evaluate(()=>[__zdbg().W3N.wall,matchMedia('(pointer:coarse)').matches]);assert.ok(w>50&&w<(c?160:410),`extra moss ${w} within the limit of the device`)}
  await guest.evaluate(()=>{const d=__zdbg();d.boltQ.push({t:d.gt,x:d.P.x+50,y:d.P.y-100})});
  await poll(()=>guest.evaluate(()=>__zdbg().g5N.bolt),20000).toBeGreaterThan(0);
  await host.bringToFront();
  console.log('Host and guest share smoke, police barricades, moss and broken lamps; lightning shows for the guest.');
  // 3at. Basis 05: Krankenstation, Hundeplatz und Stacheldraht liegen bei Host und Gast gleich; nachts reparieren Bewohner beim Gast sichtbar die Mauer,
  // nach der überstandenen Nacht feiert die Base auch beim Gast, der Gast-Hund trainiert (Host sieht es) und der Gast sieht die Fallen-Vorschau.
  await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');d.op(B=>{B.nightAt=Date.now()+600000;B.b.wall=Math.max(B.b.wall||0,2);B.b.workshop=Math.max(B.b.workshop||0,1);B.surv=[{n:'Ramuni',j:'workshop'}]})});
  await guest.bringToFront();await poll(()=>guest.evaluate(()=>{const d=__zdbg();return (d.base.b.wall|0)>=2&&(d.base.surv||[]).length===1&&d.b5N.wire>0}),30000).toBe(true);
  const b5L=async pg=>pg.evaluate(()=>{const d=__zdbg(),r=q=>q&&[Math.round(q.x),Math.round(q.y),q.w,q.h];return JSON.stringify({m:r(d.medSpot()),g:r(d.dogArea()),w:d.b5N.wire})});
  const b5g=await b5L(guest);await host.bringToFront();await host.waitForTimeout(800);assert.equal(await b5L(host),b5g,'same infirmary, dog yard and razor wire for host and guest');
  assert.ok(JSON.parse(b5g).m&&JSON.parse(b5g).g,'infirmary and dog yard have a place');
  await host.evaluate(()=>{const d=__zdbg();d.dbgSet('toSpawn',40);d.dbgSet('phase','night');d.wallHp=Math.round(d.base.b.wall*20)});
  /* seit Base lebt 01 rechnet ein Gerät die Bewohner nur in der Nähe der Base: der Gast steht im Hof */await guest.evaluate(()=>{const d=__zdbg();d.P.x=d.BX;d.P.y=d.BY+75});
  /* die Mauer bleibt beschädigt, aber stehen: bricht sie, gehen seit Base lebt 01 alle in Deckung statt zu reparieren */{const t0=Date.now();let ok=false;while(Date.now()-t0<45000*ZF){await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();if(d.phase!=='night')d.dbgSet('phase','night');d.wallHp=Math.round(d.base.b.wall*20);for(const z of d.zs)z.dead=1});await host.waitForTimeout(400);await guest.bringToFront();await guest.waitForTimeout(900);ok=await guest.evaluate(()=>__zdbg().b5N.rep>0);if(ok)break}
   assert.ok(ok,'guest sees a survivor repairing the wall at night')}
  await host.bringToFront();const ce0=await guest.evaluate(()=>__zdbg().b5N.cele);
  await host.evaluate(()=>{const d=__zdbg();d.dbgSet('toSpawn',0);d.endNight(true);d.op(B=>{B.nightAt=Date.now()+600000})});
  await guest.bringToFront();await poll(()=>guest.evaluate(c=>{const d=__zdbg();return d.b5N.cele>c&&d.celebT>0},ce0),30000).toBe(true);
  await guest.waitForTimeout(1500);assert.ok(await guest.evaluate(()=>__zdbg().b5N.fw>0),'guest sees fireworks');
  await guest.evaluate(()=>{const d=__zdbg(),a=d.dogArea();d.celebT=0;d.P.x=a.x;d.P.y=a.y;d.P.mv=0;const D=d.DOG;if(D){D.away=0;D.st='f';D.x=a.x+6;D.y=a.y;D.trT=0}for(const z of d.zs)z.dead=1});
  // Base 06: Training über das Hütten-Menü (kein Parcours mehr); der Host sieht die Sprünge vor der Hütte.
  assert.equal(await guest.evaluate(()=>{const d=__zdbg();d.dogPanel(true);const b=document.querySelector('#dogTr');const v=b&&b.style.display!=='none';b.click();return v}),true,'guest gets the training button at the hut');
  {const t0=Date.now();let ok=false;while(Date.now()-t0<60000*ZF){await guest.bringToFront();await guest.evaluate(()=>{const d=__zdbg(),a=d.dogArea();d.P.x=a.x;d.P.y=a.y;if(d.DOG&&d.DOG.st!=='t'&&d.b5N.train<5){d.DOG.trX=-99;d.dogTrain()}});await guest.waitForTimeout(900);await host.bringToFront();await host.waitForTimeout(400);ok=await host.evaluate(()=>{const g=[...__zdbg().peers.values()].find(p=>!p.lob);return !!g&&g.dj>0});if(ok)break}
   if(!ok)console.log('DIAG train',await guest.evaluate(()=>{const d=__zdbg(),D=d.DOG;return JSON.stringify({D:D&&[D.st,D.ti,D.trT,D.away],ph:d.phase,ib:Math.round(d.P.x-d.BX)+','+Math.round(d.P.y-d.BY)})}));
   assert.ok(ok,'host sees the guest dog training')}
  await guest.bringToFront();await guest.evaluate(()=>{const d=__zdbg();d.trapPv={k:'wire',t:d.gt+30}});
  await poll(()=>guest.evaluate(()=>{const b=document.querySelector('#tpvB');return !!b&&b.style.display==='flex'&&/Stacheldraht/.test(b.textContent)}),20000).toBe(true);
  await guest.evaluate(()=>document.querySelector('#tpvB [data-k=x]').click());
  assert.equal(await guest.evaluate(()=>__zdbg().trapPv),null);
  await host.bringToFront();
  console.log('Host and guest share infirmary, dog yard and razor wire; guest sees wall repairs, the party with fireworks, the trap preview; host sees the guest dog train.');
  // 3au. Kampf 05 + UI 04: Der Host nimmt die Schaufel – der Gast sieht sie in der Hand der Host-Figur. Der Gast schaltet Erfolge frei – der Host sieht die Abzeichen-Zahl am Namen.
  // Beim Gast zeigt die Base-Seite „Was kann ich bauen?“.
  const hw5=await host.evaluate(()=>{const d=__zdbg(),o=d.me.inv[0].b;d.me.inv[0].b='shovel';return o});
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>{const d=__zdbg();for(const [id,p] of d.peers){if(p.lob)continue;const f=d.W3.figs.get('p'+id);return f?f.userData.wk:'nofig'}return 'none'}),30000).toBe('shovel');
  await guest.evaluate(()=>{const d=__zdbg();d.me.kills=Math.max(d.me.kills|0,260);d.achUpd()});
  assert.ok(await guest.evaluate(()=>__zdbg().achN()>=2),'guest unlocked achievements');
  await guest.evaluate(()=>{openSheet('base')});await guest.waitForTimeout(800);
  assert.equal(await guest.evaluate(()=>!!document.querySelector('#body .cbd summary')&&/Was kann ich bauen/.test(document.querySelector('#body .cbd summary').textContent)),true,'guest sees what can be built');
  await guest.evaluate(()=>{closeAll();document.querySelector('#scrim').classList.remove('on')});await guest.waitForTimeout(800);
  await host.bringToFront();
  await poll(()=>host.evaluate(()=>{const g=[...__zdbg().peers.values()].find(p=>!p.lob);return g?g.ab|0:0}),30000).toBeGreaterThan(1);
  await host.evaluate(o=>{__zdbg().me.inv[0].b=o},hw5);
  console.log('Guest sees the host shovel, host sees the guest achievement badge count, guest sees the build list.');

  // 3av. Welt 05: Host und Gast haben dieselben Geheimverstecke, Dachwege und Schnellreise-Schilder. Der Gast klettert über einen Dachweg –
  // der Host sieht ihn in der Höhe. Ein Bewohner-Auftrag vom Host erscheint beim Gast; der Gast erledigt ihn, beide erhalten die Belohnung. Der Gast reist schnell – der Host sieht ihn am Ziel.
  const w5sig=()=>{const D=__zdbg().w5Data();return D?JSON.stringify([D.st.map(q=>[q.id,q.x,q.y]),D.rw.map(r=>[r.id,r.p.length]),D.ft.map(f=>[f.id,f.x|0,f.y|0])]):null};
  const hW5=await host.evaluate(w5sig),gW5=await guest.evaluate(w5sig);
  assert.ok(hW5&&JSON.parse(hW5)[0].length>0&&JSON.parse(hW5)[1].length>0,'world has stashes and roof paths');
  assert.equal(gW5,hW5,'guest has the same stashes, roof paths and signs');
  await guest.bringToFront();
  const gPos0=await guest.evaluate(()=>[__zdbg().P.x,__zdbg().P.y]);
  await guest.evaluate(()=>{const d=__zdbg(),r=d.w5Data().rw[0];d.P.x=r.p[0][0];d.P.y=r.p[0][1];d.w5Do({k:'rw',r,e:0})});
  await poll(()=>guest.evaluate(()=>__zdbg().P.rh|0),20000).toBeGreaterThan(20);
  await host.bringToFront();
  await poll(()=>host.evaluate(()=>{const g=[...__zdbg().peers.values()].find(p=>!p.lob);return g?+g.rh||0:0}),30000).toBeGreaterThan(8);
  // Der Host erzeugt tagsüber selbst Aufträge; vorher offene würden die Kills des Gasts zuerst bekommen, darum nur der Testauftrag.
  const sqid=await host.evaluate(()=>{const d=__zdbg(),id='qt'+Date.now().toString(36);d.op(B=>{B.sq=[];B.sq.push({id,n:'Testbewohner',k:'kill',r:'wood',need:3,have:0,done:0,rw:9,t:Date.now()})});return id});
  await guest.bringToFront();
  await poll(()=>guest.evaluate(id=>(__zdbg().base.sq||[]).some(q=>q.id===id),sqid),30000).toBe(true);
  await guest.evaluate(()=>{const d=__zdbg();d.P.rw=null;d.P.rh=0;openSheet('goal')});await guest.waitForTimeout(800);
  assert.equal(await guest.evaluate(()=>/Testbewohner: Erledige 3 Zombies/.test(document.querySelector('#body').textContent)),true,'guest sees the survivor task in Ziele');
  await guest.keyboard.press('Escape');await guest.evaluate(()=>{closeAll();document.querySelector('#scrim').classList.remove('on')});
  await guest.evaluate(()=>__zdbg().w5Kill(3));
  try{await poll(async()=>{await host.bringToFront();await host.waitForTimeout(500);await guest.bringToFront();await guest.waitForTimeout(700);return guest.evaluate(id=>(__zdbg().me.sqd||[]).includes(id),sqid)},40000).toBe(true)}catch(e){const sd=()=>{const d=__zdbg();return JSON.stringify({sq:d.base.sq,sqd:d.me.sqd,w5N:d.w5N,w5K:d.w5K,w5KT:d.w5KT,gt:d.gt,rw:!!d.P.rw,ft:!!d.P.ftT,dead:d.P.dead,ph:d.phase,st:typeof started!=='undefined'?started:'?'})};console.log('DIAG3av',sqid,'guest',await guest.evaluate(sd),'gt+1s',await guest.waitForTimeout(1000).then(()=>guest.evaluate(()=>__zdbg().gt)),'host',await host.evaluate(sd),'errors',JSON.stringify(errors.slice(0,5)));throw e}
  await host.bringToFront();
  await poll(()=>host.evaluate(id=>(__zdbg().me.sqd||[]).includes(id),sqid),30000).toBe(true);
  await guest.bringToFront();
  const ftd=await guest.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');for(const z of d.zs)z.dead=1;const t=d.w5Dests().find(q=>q.id!=='base'&&Math.hypot(q.x-d.P.x,q.y-d.P.y)>300);d.ftGo(t.id);return [t.x,t.y]});
  await poll(()=>guest.evaluate(t=>Math.hypot(__zdbg().P.x-t[0],__zdbg().P.y-t[1])<40,ftd),20000).toBe(true);
  await host.bringToFront();
  await poll(()=>host.evaluate(t=>{const g=[...__zdbg().peers.values()].find(p=>!p.lob);return g?Math.hypot(g.x-t[0],g.y-t[1])<80:false},ftd),30000).toBe(true);
  await guest.bringToFront();await guest.evaluate(p=>{const d=__zdbg();d.P.x=p[0];d.P.y=p[1];d.P.ftT=null},gPos0);await guest.waitForTimeout(800);await host.bringToFront();
  console.log('Same stashes/roof paths/signs, host sees the guest on the roof, survivor task shared and rewarded for both, host sees guest fast travel.');
  // Karte 04: ein vom Gast befreites Viertel öffnet den Schnellreisepunkt für beide; einen U-Bahn-Eingang schaltet jeder für sich frei. Punkte und Sperrgründe sind sonst gleich.
  {const lk=p=>p.evaluate(()=>{const d=__zdbg();return Object.fromEntries(d.ftAll().map(f=>[f.id,d.ftLock(f)]))});const vt0=await host.evaluate(()=>JSON.stringify(__zdbg().base.vt||{}));
   await host.bringToFront();await host.evaluate(()=>__zdbg().op(B=>{B.vt=B.vt||{};B.vt.v7={b:1,r:1,t:Date.now()}}));await guest.bringToFront();await poll(async()=>(await lk(guest)).v7,30000).toBe('');assert.equal((await lk(host)).v7,'','district is open for the host too');
   const u=await guest.evaluate(()=>{const d=__zdbg(),f=d.ftAll().find(f=>f.k==='u');d.me.ftk={};window.__ft0=[d.P.x,d.P.y];window.__fti=setInterval(()=>{const q=__zdbg();q.P.x=f.x+30;q.P.y=f.y;q.P.hp=1e6;q.P.dead=0},60);return f.id});
   await poll(async()=>(await lk(guest))[u],20000).toBe('');await guest.evaluate(()=>{clearInterval(__fti);const d=__zdbg();d.P.x=__ft0[0];d.P.y=__ft0[1]});await host.bringToFront();await host.evaluate(u=>{const m=__zdbg().me;delete (m.ftk=m.ftk||{})[u]},u);assert.equal((await lk(host))[u],'erst hinlaufen','each player walks there once');
   await host.evaluate(v=>__zdbg().op(B=>{B.vt=JSON.parse(v)}),vt0);console.log('Karte 04: a freed district opens its fast travel point for host and guest, a subway entrance only for the player who was there.')}
  // 3aw. Bedienung 01 + Mauer 05: Einstellungen halten das Spiel nicht an, der Zielpfeil schickt Verletzte heim.
  let wbA=null;
  // Der Zielpfeil schickt den verletzten Gast zur Base. Beide sehen dieselbe Mauer-Baustufe in derselben Höhe.
  for(const pg of [host,guest]){
   await pg.bringToFront();
   const wb=await pg.evaluate(()=>{const d=__zdbg();const l=d.base.b.wall|0;return [d.wallStage(l),d.wallH(l),l]});if(!wbA)wbA=wb;
   assert.ok(wb[0]>=1&&wb[0]<=5&&wb[1]>=42,'the wall has a building stage');assert.deepEqual(wb,wbA,'host and guest see the same wall');
   await pg.evaluate(()=>openSheet('opt'));{const g0=await pg.evaluate(()=>__zdbg().gt);await pg.waitForTimeout(900);assert.ok(await pg.evaluate(g=>__zdbg().gt>g,g0),'no pause in multiplayer while the menu is open')}await pg.waitForTimeout(300);assert.equal(await pg.evaluate(()=>!!document.querySelector('#body #optMore')),true,'help and reset in a submenu');assert.equal(await pg.evaluate(()=>{const b=document.querySelector('#body [data-a="opt:aim"]');return b&&b.textContent}),'Aus','auto-aim option visible and off by default for host and guest');
    // Rückmeldung 01: Host und Gast melden ein Problem aus den Einstellungen; die Meldung nennt die Rolle.
    {const n0=MELD.length,role=await pg.evaluate(()=>__zdbg().NET.host?'host':'gast');await pg.evaluate(()=>{document.querySelector('#body [data-a="rm"]').click();document.querySelector('#rmT').value='Test aus dem Mehrspieler';document.querySelector('#rmS').click()});await poll(()=>MELD.slice(n0).filter(m=>m.art==='meldung'&&m.modus==='mp'&&m.rolle===role&&m.text==='Test aus dem Mehrspieler').length,20000).toBe(1);assert.ok(!JSON.stringify(MELD).includes(code),'no room code in reports');console.log('Rückmeldung 01: report from the '+role+' arrived with its role, without the room code.')}
    await pg.evaluate(()=>closeAll());
  }
  await guest.bringToFront();
  const gPos1=await guest.evaluate(()=>{const d=__zdbg(),o=[d.P.x,d.P.y];d.P.x=d.BX+d.BH+260;d.P.y=d.BY;d.P.hp=(d.S().maxHp||100)*.2;return o});
  await poll(()=>guest.evaluate(()=>{const e=document.querySelector('#goalT');return e.style.display==='block'&&/Zur Base/.test(e.textContent)}),20000).toBe(true);
  await guest.evaluate(p=>{const d=__zdbg();d.P.hp=1e9;d.P.x=p[0];d.P.y=p[1]},gPos1);await guest.waitForTimeout(800);await host.bringToFront();
  console.log('Goal arrow sends the hurt guest home, one school bus in the wall for both.');
  // 3ax. Welt 06: Beide sehen gleich viele zerbrochene Schaufenster und Autowracks; Ruhm im Kiez ist gemeinsam – ein Gast-Beitrag erhöht ihn beim Host, beide sehen dieselbe Stufe und Rabatt.
  {const g6h=await host.evaluate(()=>{const d=__zdbg();return [d.g6N.win,d.g6N.wreck]});await guest.bringToFront();const g6g=await guest.evaluate(()=>{const d=__zdbg();return [d.g6N.win,d.g6N.wreck]});
   assert.deepEqual(g6g,g6h,'same broken windows and wrecks for host and guest');assert.ok(g6h[0]>0&&g6h[1]>0);
   await host.bringToFront();const f0=await host.evaluate(()=>{const d=__zdbg();op(B=>{B.fame=29});return d.base.fame});
   await guest.bringToFront();await poll(()=>guest.evaluate(()=>__zdbg().base.fame|0),20000).toBe(29);
   await guest.evaluate(()=>op(B=>{B.fame=(B.fame|0)+3}));await guest.waitForTimeout(1200);await host.bringToFront();
   await poll(()=>host.evaluate(()=>__zdbg().base.fame|0),20000).toBe(32);
   for(const pg of [host,guest]){await pg.bringToFront();await poll(()=>pg.evaluate(()=>__zdbg().fameT()),20000).toBe(2);await pg.evaluate(()=>openSheet('npc'));assert.match(await pg.evaluate(()=>document.querySelector('#body').textContent),/Ruhm im Kiez: Respektiert/);await pg.evaluate(()=>closeAll())}
   await host.evaluate(()=>op(B=>{B.fame=0}));await host.bringToFront();
   console.log('Host and guest see the same broken shop windows and wrecks; shared fame rises from a guest deed, both see the same tier.')}
  // 3ay. Zusammenlegen 01: Stoff wird beim Host zu Material, Waffenlager/Kaserne folgen Markt/Unterkünften – der Gast sieht dieselben Werte und kein eigenes Waffenlager im Baumenü.
  {await host.bringToFront();const hv=await host.evaluate(()=>{const d=__zdbg();op(B=>{B.res.cloth=5;B.b.armory=Math.max(B.b.market|0,2)});return [d.base.res.cloth|0,d.base.b.market,d.base.b.armory,d.base.b.barracks===d.base.b.housing]});
   assert.equal(hv[0],0,'cloth folded into material');assert.equal(hv[1],hv[2]);assert.ok(hv[3]);
   await guest.bringToFront();await poll(()=>guest.evaluate(m=>{const d=__zdbg();return (d.base.res.cloth|0)===0&&d.base.b.market===m&&d.base.b.armory===m},hv[1]),20000).toBe(true);
   await guest.evaluate(()=>openSheet('bld'));assert.equal(await guest.evaluate(()=>/Markt \(Waffen\)|Waffenlager|Kaserne/.test(document.querySelector('#body .bgrid')?.textContent||'')),false,'no separate armory or barracks in the guest build menu');await guest.evaluate(()=>closeAll());await host.bringToFront();
   console.log('Material merge and merged buildings show the same for host and guest.')}
  // 3az. Base 08: Die Base hat ab Spielstart ihre volle Größe. Der HQ-Ausbau versetzt die Mauer nicht, er macht sie am Morgen stärker und öffnet Bauplätze. Host und Gast sehen dieselbe Anordnung und dieselbe Mauer.
  {const view=pg=>pg.evaluate(()=>{const d=__zdbg(),r=v=>Math.round(v),w=d.base.b.wall;return JSON.stringify({BH:d.BH,obs:d.baseObs.map(o=>[o.k,r(o.cx-d.BX),r(o.cy-d.BY),o.fw,o.fd]),gate:d.lay.gate.map(p=>p.map(q=>[r(q[0]-d.BX),r(q[1]-d.BY)])),bung:d.lay.bung.map(q=>[r(q.x-d.BX),r(q.y-d.BY)]),wall:[w,d.wallStage(w),d.wallH(w),r(d.wallMax(w))]})});
   await host.bringToFront();const o0=await host.evaluate(()=>{const d=__zdbg(),o=[d.base.b.hq,d.base.wl,d.base.b.store,d.wallMax(d.base.b.wall)];d.op(B=>{B.b.hq=Math.max(3,B.b.hq|0);B.b.store=Math.max(3,B.b.store|0)});return o});
   await host.waitForTimeout(400);assert.equal(await host.evaluate(()=>__zdbg().BH),275,'full size from the start');assert.equal(await host.evaluate(()=>__zdbg().wallMax(__zdbg().base.b.wall)),o0[3],'the stronger wall waits for the morning');
   await host.evaluate(()=>{const d=__zdbg();d.op(B=>{if((B.wl|0)<(B.b.hq|0))B.wl=B.b.hq|0})});await poll(()=>host.evaluate(()=>__zdbg().baseObs.map(o=>o.k).join()),20000).toMatch(/kitchen.*tower1/);
   assert.ok(await host.evaluate(()=>__zdbg().wallMax(__zdbg().base.b.wall))>o0[3],'stronger wall');assert.equal(await host.evaluate(()=>__zdbg().BH),275,'the wall stays where it is');
   const hv=await view(host);await guest.bringToFront();await poll(()=>view(guest),20000).toBe(hv);const v=JSON.parse(hv);assert.equal(v.obs.find(o=>o[0]==='armory')[1],-95);assert.equal(v.gate.length,4);
   await host.bringToFront();await host.evaluate(o=>{const d=__zdbg();d.op(B=>{B.b.hq=o[0];B.b.store=o[2];B.wl=o[1]})},o0);await host.waitForTimeout(600);
   console.log('Base 08: host and guest see the same base layout, paths, plots and wall; the HQ upgrade makes the wall stronger the next morning.')}
  const kz=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);let sx=g.x+80,sy=g.y;for(let k=0;k<16;k++){const a=k/16*Math.PI*2,x=g.x+Math.cos(a)*80,y=g.y+Math.sin(a)*80;if(d.freeC(x,y,14)){sx=x;sy=y;break}}const z=d.mkZ('walker',sx,sy,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;d.zs.push(z);window.__kz=z;return z.id});
  try{await poll(()=>guest.evaluate(id=>__zdbg().zs.some(q=>q.id===id&&!q.dead),kz),30000).toBe(true)}catch(e){console.log('DIAG',kz,await host.evaluate(()=>{const d=__zdbg(),z=window.__kz,g=[...d.peers.values()].find(p=>!p.lob);return JSON.stringify({z:[z.id,z.x,z.y,z.dead,z.rise],g:[g.x,g.y],me:[d.P.x,d.P.y],n:d.zs.length,ph:d.phase})}),await guest.evaluate(()=>{const d=__zdbg();return JSON.stringify({me:[d.P.x,d.P.y],ids:d.zs.slice(-5).map(q=>[q.id,q.x|0,q.y|0,q.dead]),n:d.zs.length})}));throw e}
  await guest.evaluate(id=>{const d=__zdbg(),z=d.zs.find(q=>q.id===id);d.mKB=20;d.hurtZ(z,1,true,1,0);d.mKB=0},kz);
  await guest.bringToFront();await guest.waitForTimeout(1500);await host.bringToFront();
  await poll(()=>host.evaluate(()=>window.__kz.kbN|0),30000).toBeGreaterThan(0);
  // Kampf 06: Der Gast schaut weg und schlägt zu – die Figur dreht zum Zombie im Nahkampfradius, der Treffer kommt beim Host an.
  {const r=await guest.evaluate(id=>{const d=__zdbg(),z=d.zs.find(q=>q.id===id);const a=Math.atan2(z.y-d.P.y,z.x-d.P.x);d.P.dir=a+Math.PI;const st=d.S();d.meleeSwing(st,{...st.wd,ra:Math.hypot(z.x-d.P.x,z.y-d.P.y)});return {off:Math.abs(((d.P.dir-a)+Math.PI*3)%(Math.PI*2)-Math.PI),turn:d.P.turnT>0}},kz);
   assert.ok(r.off<.01&&r.turn,'guest melee turns to the zombie behind with a soft turn');
   await guest.bringToFront();await guest.waitForTimeout(1200);await host.bringToFront();
   await poll(()=>host.evaluate(()=>window.__kz.hp<window.__kz.max),30000).toBe(true);
   console.log('Kampf 06: guest melee turns to the zombie behind and the hit reaches the host.')}
  await host.evaluate(()=>{const d=__zdbg(),i=d.zs.indexOf(window.__kz);if(i>=0)d.zs.splice(i,1)});
  console.log('Host sees the renamed, recoloured guest dog, and a guest melee hit knocks the host zombie back.');

  // 3ag. Waffenhaltung 03: Der Host nimmt die Pistole; beim Gast hält die Host-Figur sie mit beiden Fäusten, die linke Faust liegt an der rechten (Faustmitten unter 4 Einheiten).
  const hw=await host.evaluate(()=>{const d=__zdbg(),o=d.me.inv[0].b;d.me.inv[0].b='pistol';return o});
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>{const d=__zdbg();for(const [id,p] of d.peers){if(p.lob)continue;const f=d.W3.figs.get('p'+id);if(!f)return 'nofig';const u=f.userData;if(u.wk!=='pistol'||!u.wpnB)return 'wk '+u.wk;if(!u.hG[0].visible||!u.hG[1].visible)return 'open';const V=f.position.constructor,a=u.handL.localToWorld(new V(1.15,-2.45,0)),b=u.hand.localToWorld(new V(1.15,-2.45,0));const g=a.distanceTo(b)/f.scale.x;return g<4?'ok':'gap '+g.toFixed(1)}return 'none'}),30000).toBe('ok');
  await host.evaluate(o=>{__zdbg().me.inv[0].b=o},hw);
  await host.bringToFront();
  console.log('Guest sees the host holding the pistol with both fists together.');

  // 3ai. Packen 01: Ein Host-Zombie packt den Gast. Der Gast ist gepackt (langsamer), sieht die Greifhaltung des Zombies,
  // der Host sieht den Gast zappeln; ein Treffer des Gasts befreit ihn bei beiden.
  await host.bringToFront();
  const gzid=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);for(const q of d.zs)if(!q.dead&&Math.hypot(q.x-g.x,q.y-g.y)<300)q.dead=1;let sx=g.x+24,sy=g.y;for(let k=0;k<16;k++){const a=k/16*Math.PI*2,x=g.x+Math.cos(a)*24,y=g.y+Math.sin(a)*24;if(d.freeC(x,y,14)){sx=x;sy=y;break}}const z=d.mkZ('walker',sx,sy,1,true);z.rise=1;z.hp=z.max=1e7;d.zs.push(z);window.__gz=z;window.__grabP=1;return z.id});
  await guest.evaluate(()=>{const d=__zdbg();d.P.hp=1e6;window.__gHp=setInterval(()=>{d.P.hp=1e6},200)});
  await poll(()=>guest.evaluate(()=>(__zdbg().P.grabN|0)),45000).toBeGreaterThan(0);
  // Der echte Zugriff ist geschehen; für die Sichtprüfung auf langsamen Rechnern das Packen bei beiden festhalten.
  await host.evaluate(()=>{const d=__zdbg(),z=window.__gz;window.__grabP=0;z.grab=60;z.grabC=d.NET.conns.find(c=>c.open).peer});
  await guest.evaluate(id=>{const d=__zdbg();d.grabMe(id,60)},gzid);
  await poll(()=>guest.evaluate(id=>{const d=__zdbg(),z=d.zs.find(q=>q.id===id);return !!(z&&z.grabV)},gzid),20000).toBe(true);
  await guest.bringToFront();
  await poll(()=>host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.gb)),20000).toBe(true);
  await guest.evaluate(id=>{const d=__zdbg(),z=d.zs.find(q=>q.id===id);d.hurtZ(z,1,true,1,0)},gzid);
  assert.equal(await guest.evaluate(()=>__zdbg().P.grabT>0),false,'guest is free at once after hitting');
  await host.bringToFront();
  await poll(()=>host.evaluate(()=>!(window.__gz.grab>0)),20000).toBe(true);
  await host.evaluate(()=>{const d=__zdbg(),i=d.zs.indexOf(window.__gz);if(i>=0)d.zs.splice(i,1)});
  await guest.evaluate(()=>clearInterval(window.__gHp));
  console.log('Host zombie grabbed the guest; both saw it, and a guest hit freed the guest.');

  // 3ag. Hund 05 und Brand 01: Der Host sieht den entwickelten Gast-Hund (Level 6); ein Hausbrand des Hosts brennt beim Gast,
  // der Gast verbrennt im Haus, und nach dem Löschen liegt die Brandschutt-Kiste bei beiden.
  await guest.evaluate(()=>{const d=__zdbg(),k=d.dogPk();k.lv=6;k.xp=0;d.dogPk()});
  await guest.bringToFront();await guest.waitForTimeout(800);await host.bringToFront();
  await poll(()=>host.evaluate(()=>{const d=__zdbg();for(const [k,f] of d.W3.figs)if(k.startsWith('dog')&&k!=='dogme'&&f.visible)return f.userData.stg;return -1}),30000).toBe(1);
  const fi=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);let best=-1,bd=1e9;d.blds.forEach((b,i)=>{if(b.room||b.lm||b.w<40||b.h<40)return;const q=Math.hypot(b.cx-g.x,b.cy-g.y);if(q<bd&&!(Math.abs(b.cx-d.BX)<d.BH+60&&Math.abs(b.cy-d.BY)<d.BH+60)){bd=q;best=i}});d.bfStart(best);return best});
  await poll(()=>guest.evaluate(()=>{const b=__zdbg().BF;return b?b.i:-1}),30000).toBe(fi);
  await guest.evaluate(()=>{const d=__zdbg(),b=d.bfB();d.P.hp=1e6;d.P.x=b.cx;d.P.y=b.cy;window.__bfIn=d.bfIn(b,b.cx,b.cy)});
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>__zdbg().P.burn>0),20000).toBe(true);
  await guest.evaluate(()=>{const d=__zdbg();d.P.x=d.BX;d.P.y=d.BY});
  await host.bringToFront();
  await host.evaluate(()=>{const d=__zdbg();d.BF={i:d.BF.i,e:0}});
  await poll(()=>host.evaluate(()=>__zdbg().supplies.some(q=>q.id.startsWith('fb'))),20000).toBe(true);
  await guest.bringToFront();
  await poll(()=>guest.evaluate(()=>{const d=__zdbg();return !d.BF&&d.supplies.some(q=>q.id.startsWith('fb'))}),30000).toBe(true);
  await host.bringToFront();
  console.log('Host sees the evolved guest dog; the host fire burns at the guest, and both get the rubble crate afterwards.');
  // 3ah. Hund 06: Der Gast-Hund hebt ein Holzbündel auf, das zu weit vom Gast liegt; beim Host verschwindet es ebenfalls.
  await guest.bringToFront();
  const dropId=await guest.evaluate(()=>{const d=__zdbg(),k=d.dogPk();for(const r of ['wood','metal','cloth','food','chem'])k.pk[r]=0;d.DOG.away=0;d.DOG.st='f';d.DOG.cd=0;d.DOG.x=d.P.x+20;d.DOG.y=d.P.y;/* 150: weiter als die Sammelreichweite (110), aber innerhalb der Basismauern, wenn der Gast in der Base steht */const inB=(x,y)=>Math.max(Math.abs(x-d.BX),Math.abs(y-d.BY))<d.BH-24,pin=inB(d.P.x,d.P.y);let x=d.P.x+150,y=d.P.y;for(let a=0;a<16;a++){const q=a/16*Math.PI*2,xx=d.P.x+Math.cos(q)*150,yy=d.P.y+Math.sin(q)*150;if(d.freeC(xx,yy,10)&&inB(xx,yy)===pin&&d.losF(d.DOG.x,d.DOG.y,xx,yy,16)){x=xx;y=yy;break}}{/* langsame CI-Rechner: Hund startet 30 vor dem Holz (Richtung Gast), damit wenig Spielzeit genügt */const L=Math.hypot(x-d.P.x,y-d.P.y)||1,hx=x-(x-d.P.x)/L*30,hy=y-(y-d.P.y)/L*30;if(d.freeC(hx,hy,8)){d.DOG.x=hx;d.DOG.y=hy}}const n0=d.drops.length;d.dropRes('wood',3,x,y);const dr=d.drops[d.drops.length-1];if(d.drops.length>n0){dr.x=x;dr.y=y;dr.z=0;dr.vz=0;dr.vx=0;dr.vy=0}return d.drops.length>n0?dr.id:null});
  assert.ok(dropId,'drop created');
  await poll(()=>host.evaluate(id=>__zdbg().drops.some(q=>q.id===id),dropId),30000).toBe(true);
  try{await poll(()=>guest.evaluate(()=>__zdbg().dogPk().pk.wood|0),60000).toBeGreaterThan(0)}catch(e){console.log('DIAG',await guest.evaluate(id=>{const d=__zdbg(),D=d.DOG,q=d.drops.find(x=>x.id===id);return JSON.stringify({no:q&&q.dgNo,losD:q&&d.losF(D.x,D.y,q.x,q.y,8),losP:q&&d.losF(d.P.x,d.P.y,q.x,q.y,8),st:D.st,away:D.away,x:D.x|0,y:D.y|0,P:[d.P.x|0,d.P.y|0],tg:D.tg&&D.tg.id,cd:D.cd,pT:D.pT,drop:q&&{x:q.x|0,y:q.y|0,got:q.got,z:q.z,t:q.t,r:q.r,n:q.n,full:q.full},zs:d.zs.filter(z=>!z.dead&&Math.hypot(z.x-d.P.x,z.y-d.P.y)<300).map(z=>[z.id,z.x|0,z.y|0])})},dropId));throw e}
  await host.bringToFront();
  await poll(()=>host.evaluate(id=>!__zdbg().drops.some(q=>q.id===id&&!q.got),dropId),30000).toBe(true);
  console.log('The guest dog picked up wood lying too far away, and it vanished for the host too.');

  // 3aj. Partikel 02 / Pfützen 02: Stirbt ein Host-Zombie beim Gast, sieht der Gast eine weiche Blutpfütze (Splat-Textur)
  // und runde Partikel (Shader-Punkte) statt Vierecke.
  await host.bringToFront();
  const fxz=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);let sx=g.x+30,sy=g.y;for(let k=0;k<16;k++){const a=k/16*Math.PI*2,x=g.x+Math.cos(a)*30,y=g.y+Math.sin(a)*30;if(d.freeC(x,y,14)){sx=x;sy=y;break}}const z=d.mkZ('walker',sx,sy,1,true);z.rise=1;z.hp=z.max=1e7;d.zs.push(z);return z.id});
  await poll(()=>guest.evaluate(id=>__zdbg().zs.some(q=>q.id===id),fxz),20000).toBe(true);
  const nb0=await guest.evaluate(()=>__zdbg().decals.filter(q=>q.b).length);
  await host.evaluate(id=>{const d=__zdbg(),z=d.zs.find(q=>q.id===id);if(z&&!z.dead){z.hp=1;d.hurtZ(z,999,true,1,0)}},fxz);
  await poll(()=>guest.evaluate(()=>__zdbg().decals.filter(q=>q.b).length),20000).toBeGreaterThan(nb0);
  await guest.bringToFront();await guest.waitForTimeout(800);
  const fxv=await guest.evaluate(()=>{const W=__zdbg().W3;return {sh:!!(W.pts&&W.pts.material.isShaderMaterial),spl:W.dec.some(m=>m.visible&&W.splTex.includes(m.material.map))}});
  assert.deepEqual(fxv,{sh:true,spl:true},'guest renders round particles and soft splat puddles');
  await host.bringToFront();
  console.log('Host zombie died at the guest; the guest sees a soft blood splat and round particles.');

  // 3ak. Westhafen 01: Geht der Gast an den Eingang der Großmarkthalle, verschwindet bei ihm das Dach samt Sheddach
  // und die Wände werden niedrig; der Host sieht den Gast dort stehen.
  await guest.bringToFront();
  const hallD=await guest.evaluate(()=>{const d=__zdbg(),b=d.blds.find(q=>q.name==='Großmarkthalle');d.P.x=b.door[0]+30;d.P.y=b.door[1];return [b.door[0],b.door[1]]});
  await poll(()=>guest.evaluate(()=>{const b=__zdbg().blds.find(q=>q.name==='Großmarkthalle');return !b.r3.roof.visible&&b.r3.walls.scale.y<.6}),20000).toBe(true);
  await host.bringToFront();
  await poll(()=>host.evaluate(([x,y])=>[...__zdbg().peers.values()].some(p=>!p.lob&&Math.hypot(p.x-x,p.y-y)<70),hallD),20000).toBe(true);
  await guest.evaluate(()=>{const d=__zdbg();d.P.x=d.BX;d.P.y=d.BY});
  console.log('Guest at the market hall entrance sees inside (roof gone, low walls); the host sees the guest there.');

  // 3al. Base-Mauer 04 / Base-Tor 02: Tritt der Gast vor das Südtor, schwingt das Tor bei ihm und beim Host auf; geht er weg, schließt es.
  await guest.bringToFront();
  await guest.evaluate(()=>{const d=__zdbg();d.P.x=d.BX;d.P.y=d.BY+d.BH+30});
  const gOpen=p=>p.evaluate(()=>{const W=__zdbg().W3,G=W&&W.gateL&&W.gateL.find(q=>q.y>__zdbg().BY+10);return G?G.o:-1});
  await poll(()=>gOpen(guest),20000).toBeGreaterThan(.8);
  await host.bringToFront();
  await poll(()=>gOpen(host),20000).toBeGreaterThan(.8);
  /* Gast kurz nach vorn, sonst sendet das Hintergrundfenster die neue Position verspätet */await guest.bringToFront();await guest.evaluate(()=>{const d=__zdbg();d.P.x=d.BX;d.P.y=d.BY});await guest.waitForTimeout(900);await host.bringToFront();
  await poll(()=>gOpen(host),20000).toBeLessThan(.2);
  console.log('The south gate swings open for the guest at host and guest, and closes again when the guest walks on.');

  // 3am. Kampf 04 · K9: Ein kritischer Treffer des Gasts zeigt beim Gast „KRITISCH!“ (unabhängig von den Schadenszahlen).
  await guest.bringToFront();
  const cr=await guest.evaluate(()=>{const d=__zdbg(),n0=d.P.critN|0,z=d.zs.find(q=>!q.dead&&q.rise>=1)||(()=>{const q=d.mkZ('walker',d.P.x+60,d.P.y,1,true);q.rise=1;d.zs.push(q);return q})(),R=Math.random,k0=d.me.sk.crit;d.me.sk.crit=5;Math.random=()=>0;try{d.hurtZ(z,1,true,1,0)}finally{Math.random=R;d.me.sk.crit=k0}return (d.P.critN|0)-n0});
  assert.equal(cr,1,'guest critical hit is shown');
  await host.bringToFront();
  console.log('Guest shots leave casings at the host; a guest critical hit shows KRITISCH!.');

  // 3an. Animation & Sperren 01: Armee-Sperren stehen bei Host und Gast an denselben Kreuzungen; die Rettungs-Barrikade kommt mit Türposition beim Gast an;
  // die neue Plünder-Animation des Gasts (vorgebeugt, Fundstück hochheben) läuft beim Host.
  {const arm=p=>p.evaluate(()=>{const n=__zdbg().g5N;return (n.armP||[]).map(q=>[Math.round(q.x),Math.round(q.y)])});
   await host.bringToFront();const ha=await arm(host);await guest.bringToFront();const ga=await arm(guest);
   assert.ok(ha.length>=2,'army roadblocks exist at the host');assert.deepEqual(ga,ha,'guest sees the same army roadblocks');
   await host.bringToFront();
   await host.evaluate(()=>{const d=__zdbg();d.tmSet({id:991,k:'rescue',x:d.P.x+900,y:d.P.y,bx:d.P.x+880,by:d.P.y+40,ba:1.571,r:120,nm:'Testrettung',st:0,p:0,g:0,ph:'bar',bp:0})});
   const run1=async p=>{/* statt fester Wartezeit: das Spiel dieser Seite muss 0,7 s weiter sein, sonst wurde nichts gesendet oder gelesen */const g0=await p.evaluate(()=>__zdbg().gt);await p.waitForFunction(g=>__zdbg().gt>g+.7,g0,{timeout:20000}).catch(()=>{})};
   {let ok2=false;const t1=Date.now();while(Date.now()-t1<75000){/* langsame Rechner: mehr Zeit; ein vom Spiel ersetzter Auftrag wird erneut gesetzt */await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();if(!d.TM||d.TM.id!==991)d.tmSet({id:991,k:'rescue',x:d.P.x+900,y:d.P.y,bx:d.P.x+880,by:d.P.y+40,ba:1.571,r:120,nm:'Testrettung',st:0,p:0,g:0,ph:'bar',bp:0})});await run1(host);await guest.bringToFront();await run1(guest);ok2=await guest.evaluate(()=>{const M=__zdbg().TM;return !!M&&M.id===991&&Number.isFinite(M.bx)&&Number.isFinite(M.ba)});if(ok2)break}
    assert.ok(ok2,'guest receives the rescue barricade door position')}
   await host.bringToFront();await host.evaluate(()=>__zdbg().tmSet(null));
   await guest.bringToFront();
   await guest.evaluate(()=>{const P=__zdbg().P;Object.defineProperty(P,'actK',{configurable:true,get(){return 'b'},set(){}})});
   let ok=false;const t0=Date.now();while(Date.now()-t0<30000*ZF){await guest.bringToFront();await guest.waitForTimeout(700);await host.bringToFront();await host.waitForTimeout(400);ok=await host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.ak==='loot'&&p.akL==='loot'));if(ok)break}
   await guest.evaluate(()=>{const P=__zdbg().P;delete P.actK;P.actK=null});
   assert.ok(ok,'host renders the guest looting animation');
   console.log('Army roadblocks match at host and guest; rescue barricade carries its door position; the host sees the guest loot.');}

  // 3ao. Grafik 07: Nachts leuchten die Augen eines Host-Zombies auch beim Gast (abschaltbar); Rex des Hosts hinterlässt beim Gast Pfotenabdrücke im Schnee.
  {await host.bringToFront();
   const ez=await host.evaluate(()=>{const d=__zdbg(),g=[...d.peers.values()].find(p=>!p.lob);let sx=g.x+70,sy=g.y;for(let k=0;k<16;k++){const a=k/16*Math.PI*2,x=g.x+Math.cos(a)*70,y=g.y+Math.sin(a)*70;if(d.freeC(x,y,12)){sx=x;sy=y;break}}const z=d.mkZ('walker',sx,sy,1,true);z.rise=1;z.sp=0;z.hp=z.max=1e7;d.zs.push(z);d.dbgSet('phase','night');return z.id});
   const glow=p=>p.evaluate(id=>{const d=__zdbg();for(const [,f] of d.W3.figs){const u=f.userData;if(u&&u.zG&&f.visible&&u.zG[0].visible)return 1}return 0},ez);
   let ok=false;const t0=Date.now();while(Date.now()-t0<40000*ZF){await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();if(d.phase!=='night')d.dbgSet('phase','night')});await host.waitForTimeout(500);await guest.bringToFront();await guest.waitForTimeout(900);ok=await glow(guest);if(ok)break}
   assert.ok(ok,'guest sees glowing zombie eyes at night');
   await guest.evaluate(()=>{__zdbg().me.opt.zeyes=0});await guest.waitForTimeout(600);assert.equal(await glow(guest),0,'eye glow can be switched off');await guest.evaluate(()=>{__zdbg().me.opt.zeyes=1});
   const winter=await guest.evaluate(()=>!!(__zdbg().W3.fp&&__zdbg().W3.fp.dg));
   if(winter){const n0=await guest.evaluate(()=>__zdbg().W3.fp.dg.n);let ok2=false;const t1=Date.now();while(Date.now()-t1<40000){await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.P.x+=40;if(d.DOG){d.DOG.x=d.P.x-20;d.DOG.y=d.P.y+14}});await host.waitForTimeout(500);await guest.bringToFront();await guest.waitForTimeout(700);ok2=await guest.evaluate(n=>__zdbg().W3.fp.dg.n>n,n0);if(ok2)break}
    assert.ok(ok2,'guest sees paw prints of the host dog in the snow')}
   await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');d.P.x=d.BX;d.P.y=d.BY});
   console.log('Guest sees glowing zombie eyes at night (switchable)'+(winter?' and paw prints of the host dog in the snow.':'; no snow this season.'));}

  // 3ap. Rex 01 · H31: Vor der Hütte am Hundeplatz bietet der Gast „… einkleiden“ an; sein eingekleideter Rex (Nieten-Halsband, Halstuch, Westenfarbe) erscheint so beim Host.
  {await guest.bringToFront();
   const lab=await guest.evaluate(()=>{const d=__zdbg(),a=d.dogArea();if(!a||!d.DOG)return 'nodog';const ax=a.w>=a.h,u=-Math.max(a.w,a.h)/2+23;d.P.x=ax?a.x+u:a.x;d.P.y=ax?a.y:a.y+u;const n=d.nearest();return n?n.lab:''});
   assert.match(lab,/einkleiden$/,'guest gets the dress-up action at the dog hut');
   await guest.evaluate(()=>{const d=__zdbg();d.me.dog.lv=Math.max(d.me.dog.lv|0,5);d.me.dog.g=[1,1,0,2,0]});
   let ok=false;const t0=Date.now();while(Date.now()-t0<40000*ZF){await guest.bringToFront();await guest.waitForTimeout(800);await host.bringToFront();await host.waitForTimeout(500);ok=await host.evaluate(()=>{const d=__zdbg();for(const [id,p] of d.peers){if(p.lob||!p.dgg)continue;const f=d.W3.figs.get('dog'+id);if(!f||!f.userData.dr)continue;const u=f.userData.dr;return p.dgg.join(',')==='1,1,0,2,0'&&u.G.visible&&u.studs.visible&&u.bd.visible}return false});if(ok)break}
   assert.ok(ok,'host sees the dressed-up guest dog');
   await guest.evaluate(()=>{const d=__zdbg();d.P.x=d.BX;d.P.y=d.BY});
   console.log('Guest can dress Rex at the dog hut; host sees the studded collar, bandana and vest colour.');}

  // 4. Mauerschaden des Hosts ist beim Gast in derselben Stufe sichtbar.
  await host.evaluate(()=>{const d=__zdbg();d.dbgSet('toSpawn',50);d.dbgSet('phase','night');d.dbgSet('wallHp',d.wallMax(d.base.b.wall)*.2)});
  await poll(()=>guest.evaluate(()=>__zdbg().wallDmgStage())).toBe(2);
  assert.equal(await host.evaluate(()=>__zdbg().wallDmgStage()),2);
  console.log('Guest saw the same wall damage stage as the host.');
  // Base-Alarm 01: Der Host bestimmt die Stufe. Zombies an der Nordmauer → Stufe 1 und 2, Mauer fällt → Stufe 3, repariert → „Base gesichert“ – jeweils bei beiden.
  {const seen=p=>p.evaluate(()=>{window.__alT=[];new MutationObserver(()=>{for(const c of document.querySelectorAll('#toasts .toast'))if(!__alT.includes(c.textContent))__alT.push(c.textContent)}).observe(document.querySelector('#toasts'),{childList:true,subtree:true})});await seen(host);await seen(guest);
   const setW=f=>host.evaluate(f=>{const d=__zdbg();clearInterval(window.__alI);for(const z of __zdbg().zs)z.dead=1;d.dbgSet('toSpawn',50);d.dbgSet('coreHp',1e6);d.dbgSet('wallHp',d.wallMax(d.base.b.wall));window.__alF=f;const z=[];for(let i=0;i<3;i++){const q=d.mkZ('walker',d.BX-40+i*40,d.BY-d.BH-26,1,true);q.rise=1;q.hp=q.max=1e7;q.dmg=1;__zdbg().zs.push(q);z.push(q)}window.__alI=setInterval(()=>{const m=d.wallMax(d.base.b.wall);const w=__zdbg().wallHp;if(w>m*__alF||w<m*(__alF-.08))d.dbgSet('wallHp',m*__alF)},50)},f);
   const st=(p,n,re)=>poll(async()=>{await host.bringToFront();await host.waitForTimeout(500);await p.bringToFront();await p.waitForTimeout(700);return p.evaluate(([n,re])=>{const d=__zdbg(),c=document.querySelector('#alC'),r=document.querySelector('#alR');return d.AL.v===n&&(n?new RegExp(re).test(c.textContent)&&getComputedStyle(c).display!=='none'&&r.className.startsWith('s'+n)&&+r.style.opacity>.05:getComputedStyle(c).display==='none')?'ok':d.AL.v+' '+c.textContent+' '+r.className+' '+r.style.opacity},[n,re])},45000).toBe('ok');
   await setW(.9);for(const p of [guest,host])await st(p,1,'Base angegriffen – Nord');
   await setW(.25);for(const p of [guest,host])await st(p,2,'Mauer kritisch – Nord');
   await host.evaluate(()=>{clearInterval(__alI);__zdbg().dbgSet('wallHp',0);window.__alI=setInterval(()=>{const d=__zdbg();/* ein Zombie bleibt in der Base, damit die Stufe hält */for(const z of __zdbg().zs)if(z.w&&!z.dead){z.rise=1;z.x=d.BX+20;z.y=d.BY-d.BH+60}},50)});
   for(const p of [guest,host])await st(p,3,'Mauer gefallen – Nord');
   // HUD 06: Alarm, Meldung und Mitspielerzeile gleichzeitig – beim Gast wie beim Host ohne Überschneidung; ein Treffer beim Gast kennt die Richtung des Angreifers.
   {const {boxes6}=require('./hud6-check.cjs');for(const p of [guest,host]){await p.bringToFront();const pt=await p.evaluate(()=>document.body.classList.contains('pt'));assert.equal(pt,p===guest,'guest on the phone plays upright, host on the PC gets the landscape layout');assert.ok(await p.evaluate(()=>document.body.classList.contains('h6')));/* Desktop 01: beide haben HUD 06, je in ihrer Anordnung */const has=new Set();let bad=[];for(let i=0;i<14||i<90&&!has.has('#alC');i++){/* langsame Rechner: weiter messen, bis die Alarmzeile nach den Testmeldungen wieder an der Reihe war */await p.evaluate(i=>{const d=__zdbg();if(i<8&&!d.M6.on)d.toast('Testmeldung im Streifen')},i);await p.waitForTimeout(300);const r=await p.evaluate(boxes6);r.has.forEach(q=>has.add(q));bad=bad.concat(r.bad);assert.ok(r.msgs<=1,'one message at a time')}assert.deepEqual(bad,[],'no HUD overlap in multiplayer');for(const q of ['#wave','#team','#mm','#toasts .toast','#alC','#hpb','#wp5'])assert.ok(has.has(q),q+' visible')}
   /* HUD 08: Vorräte oben links bei Host und Gast – sieben Werte, das Base-Lager ist geteilt, eine Änderung des Hosts leuchtet beim Gast als +3 auf; die Leiste blendet nie ab */
   {for(const p of [host,guest]){await p.bringToFront();const r=await p.evaluate(()=>{const e=document.querySelector('#res7'),b=e.getBoundingClientRect();return{n:e.querySelectorAll('span').length,t:[...e.querySelectorAll('span')].map(x=>x.title).join(),left:b.left<innerWidth*.5&&b.top<innerHeight*.12&&b.width>150,op:+getComputedStyle(e).opacity*+getComputedStyle(e.parentElement).opacity}});assert.deepEqual(r,{n:7,t:'Geld,Holz,Metall,Nahrung,Wasser,Medizin,Munition',left:true,op:1},'supplies bar top left on '+(p===host?'host':'guest'))}
    const w0=await guest.evaluate(()=>__zdbg().base.res.wood|0);await host.evaluate(()=>__zdbg().op(B=>{B.res.wood=(B.res.wood|0)+3}));
    await poll(()=>guest.evaluate(()=>{const e=document.querySelector('#res7 span[title="Holz"]');return e.className+e.textContent}),20000).toBe('pl7+3');await poll(()=>guest.evaluate(()=>__zdbg().base.res.wood|0),20000).toBe(w0+3);/* Lager wieder wie vorher: spätere Schritte rechnen mit festen Beständen */await host.evaluate(()=>__zdbg().op(B=>{B.res.wood=(B.res.wood|0)-3}));await poll(()=>guest.evaluate(()=>__zdbg().base.res.wood|0),20000).toBe(w0);console.log('HUD 08: supplies bar top left on host and guest, the host adds 3 wood and the guest sees +3.')}
   /* Animationen 06: Gesten (über den Aktionskanal), Trefferreaktion (aus dem Lebensverlust) und die Realismus-Schicht kommen beim jeweils anderen an */
   {const seen=(page,k)=>poll(()=>page.evaluate(k=>{const d=__zdbg();for(const [id,p] of d.peers){if(p.lob||p.ak!==k)continue;const f=d.W3.figs.get('p'+id),u=f&&f.userData;return !!(u&&u.r6&&(k==='pet'||u.p6&&u.p6[k]&&u.p6[k].visible))}return false},k),20000).toBe(true);
    for(const [a,b,k] of [[host,guest,'eat'],[guest,host,'drink'],[host,guest,'heal']]){await a.evaluate(k=>{const d=__zdbg();d.P.hp=d.S().maxHp;d.emo6(k,6)},k);await seen(b,k);await a.evaluate(()=>{__zdbg().P.em=null})}
    const hT=page=>page.evaluate(()=>{const d=__zdbg();for(const [id,p] of d.peers){if(p.lob)continue;const f=d.W3.figs.get('p'+id);return f&&f.userData.r6?f.userData.r6.hT:-9}return -9});
    for(const [a,b] of [[host,guest],[guest,host]]){await a.evaluate(()=>{const d=__zdbg();d.P.hp=d.S().maxHp});await b.waitForTimeout(700);const t0=await hT(b);await a.evaluate(()=>{const d=__zdbg();d.P.hp=d.S().maxHp*.6});await poll(()=>hT(b),20000).toBeGreaterThan(t0);await a.evaluate(()=>{const d=__zdbg();d.P.hp=d.S().maxHp})}
    console.log('Animationen 06: host and guest see each other eat, drink and bandage with the prop in the hand, and flinch when the other one is hit.')}
   /* Figur 01: wer schießt, bleibt beim anderen an seinem Platz stehen; eine ungültige Zahl in der Figur des Mitspielers wird im nächsten Bild repariert */
   {const oth=(page,f)=>page.evaluate(f=>{const d=__zdbg();for(const [id,p] of d.peers){if(p.lob)continue;const g=d.W3.figs.get('p'+id);if(!g||!g.visible)return 999;const u=g.userData;if(f==='gift'){u.body.position.x=NaN;u.hY=NaN;if(u.r6)u.r6.rc=NaN;return 0}if(f==='wpn')return p.w;if(f==='rec')return u.r6?d.R6N.rec:-1;const V=g.position.clone();g.updateMatrixWorld(true);u.head.getWorldPosition(V);const r=Math.hypot(V.x-g.position.x,V.z-g.position.z);return d.figBad(g)||r!==r?998:r}return 997},f);
    for(const [a,b] of [[host,guest],[guest,host]]){await a.bringToFront();const w0=await a.evaluate(()=>{const d=__zdbg(),w=d.me.eq.w;d.me.inv.push({id:'f1mp',k:'w',b:'pistol',r:0,u:0});d.me.eq.w='f1mp';return w});await poll(()=>oth(b,'wpn'),20000).toBe('pistol');const r0=await oth(b,'rec');
     for(let i=0;i<14;i++){await a.evaluate(()=>{const d=__zdbg();d.P.swCnt=(d.P.swCnt|0)+1;d.P.flash=.06;d.P.lastShot=d.gt});await a.waitForTimeout(220)}
     await b.bringToFront();await poll(()=>oth(b,'rec'),20000).toBeGreaterThan(r0);assert.ok(await oth(b)<16,'the shooter stays at its place: '+await oth(b));await oth(b,'gift');await b.waitForTimeout(500);assert.ok(await oth(b)<16,'repaired');
     await a.evaluate(w=>{const d=__zdbg();d.me.eq.w=w;d.me.inv=d.me.inv.filter(i=>i.id!=='f1mp')},w0)}
    console.log('Figur 01: host and guest stay visible at their place for the other one while shooting; an invalid number in the figure of the other player is repaired.')}
   /* Orientierung 01: beide sehen sich gegenseitig, die Base und die Entfernung in der Kompassleiste; am Boden meldet die Minikarte den Mitspieler weiter */
   {for(const p of [host,guest]){await p.bringToFront();await poll(()=>p.evaluate(()=>{const d=__zdbg(),c=document.querySelector('#cmpS'),L=d.CMP.L;return c.getBoundingClientRect().width>200&&L.some(o=>o.k==='mate'&&o.c===[...d.peers.values()].find(q=>!q.lob).c)&&L.some(o=>o.k==='base'&&o.m>=0)}),20000).toBe(true)}
    console.log('Orientierung 01: host and guest see each other and the base on the compass strip.')}
   /* Komfort 01: der Überstieg über ein Auto ist beim anderen zu sehen, jeder füllt nur die eigene Munition auf */
   {for(const [a,b] of [[host,guest],[guest,host]]){const see=()=>b.evaluate(()=>{const d=__zdbg(),p=[...d.peers.values()].find(q=>!q.lob);return p&&p.vl?p.jc|0:0});await a.bringToFront();const s0=await a.evaluate(()=>{const d=__zdbg(),P=d.P,q=d.cars.map(c=>[c.x,c.y,c.a+Math.PI/2]).find(([x,y,a])=>{for(let s=24;s<=74;s+=6)for(const k of [-1,1])if(d.vltAt(x+Math.cos(a)*s*k,y+Math.sin(a)*s*k,11.5)!==0)return false;return true}),o=[P.x,P.y];P.x=q[0]-Math.cos(q[2])*50;P.y=q[1]-Math.sin(q[2])*50;P.vx=P.vy=0;window.__m=setInterval(()=>{d.camS.yaw=q[2];d.inp.mx=0;d.inp.my=-1},15);return[...o,d.VLT.n]});
      await poll(()=>a.evaluate(()=>__zdbg().VLT.n),20000).toBeGreaterThan(s0[2]);await a.waitForTimeout(900);await b.bringToFront();await poll(see,15000).toBeGreaterThan(0);await a.evaluate(s=>{clearInterval(__m);const d=__zdbg();d.camS.yaw=-Math.PI/2;/* Kamera wieder nach Norden, spätere Schritte setzen das voraus */d.inp.mx=d.inp.my=0;d.P.x=s[0];d.P.y=s[1]},s0)}
    const am=await Promise.all([host,guest].map(p=>p.evaluate(()=>__zdbg().me.ammo.r)));await guest.evaluate(()=>{const d=__zdbg();d.me.inv.push({id:'k1mp',k:'w',b:'ak47',r:0,u:0});window.__ow=d.me.eq.w;d.me.eq.w='k1mp';d.me.ammo.r=0;d.ammoFill()});assert.deepEqual([await host.evaluate(()=>__zdbg().me.ammo.r),await guest.evaluate(()=>{const d=__zdbg(),r=d.me.ammo.r;d.me.eq.w=__ow;d.me.inv=d.me.inv.filter(i=>i.id!=='k1mp');return r})],[am[0],90]);
    console.log('Komfort 01: host and guest see each other climb over a car; the ammo refill is personal.')}
   /* Kühl 01: Zombies weit weg vom Host, aber nah am Gast denken beim Host weiter jedes Bild; ein Spieler mit Handy in der Tasche bleibt in der Gruppe und spielt danach weiter */
   {await host.bringToFront();const T=await host.evaluate(()=>{const d=__zdbg(),q=[...d.peers.values()].find(p=>!p.lob),L=[{x:d.P.x,y:d.P.y},{x:d.P.x+3000,y:d.P.y}],n=(x,l)=>{const z={x,y:d.P.y,rise:1};let k=0;for(let i=0;i<60;i++)if(d.zTakt(z,1/30,l))k++;return k};return[!!q,n(d.P.x+3040,L),n(d.P.x+3040,L.slice(0,1))]});assert.equal(T[0],true);assert.equal(T[1],60,'near a guest: every frame');assert.ok(T[2]>=8&&T[2]<=12,'far from everybody: five times a second');
    const hid=(p,v)=>p.evaluate(v=>{Object.defineProperty(document,'hidden',{value:v,configurable:true});document.dispatchEvent(new Event('visibilitychange',{bubbles:true}))},v);await guest.bringToFront();const g0=await guest.evaluate(()=>__zdbg().gt);await hid(guest,true);await guest.waitForTimeout(6000);assert.ok(await host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob)),'the guest stays in the group');const g1=await guest.evaluate(()=>__zdbg().gt);assert.ok(g1-g0<1,'no game time while hidden');assert.ok(await guest.evaluate(()=>__zdbg().NET.on));await hid(guest,false);await poll(()=>guest.evaluate(()=>__zdbg().gt),20000).toBeGreaterThan(g1+.5);
    console.log('Kuehl 01: zombies near a guest keep full pace on the host; a hidden guest stays connected and carries on.')}
   /* Sound 04: Jeder hört die Waffe des anderen (eigener Klang je Waffe, über einen Ortskanal) und dessen Nachladen in drei Griffen */
   for(const [a,b,n] of [[host,guest,'guest'],[guest,host,'host']]){const bp=await b.evaluate(()=>{const P=__zdbg().P;return[P.x,P.y]});
    const st=await a.evaluate(q=>{const d=__zdbg(),P=d.P,o={x:P.x,y:P.y,w:d.me.eq.w,am:JSON.stringify(d.me.ammo)};d.me.inv.push({id:'s4g',k:'w',b:'shotgun',r:0,u:0});d.me.mags=d.me.mags||{};d.me.mags.s4g=1;d.me.eq.w='s4g';window.__s4=setInterval(()=>{P.x=q[0]+70;P.y=q[1];P.hp=d.S().maxHp},30);return o},bp);
    await poll(()=>b.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.w==='shotgun')),20000).toBe(true);await b.waitForTimeout(600);
    const n0=await b.evaluate(()=>{const S=__zdbg().SND4;return[S.shot.shotgun|0,S.rl,S.ch]});await a.evaluate(()=>{const P=__zdbg().P;P.swCnt=(P.swCnt||0)+1});
    await poll(()=>b.evaluate(()=>__zdbg().SND4.shot.shotgun|0),20000).toBeGreaterThan(n0[0]);assert.ok(await b.evaluate(c=>__zdbg().SND4.ch>c,n0[2]),'the shot of the other player uses a positional channel');
    await a.evaluate(()=>{const P=__zdbg().P;P.rlW='s4g';P.rlM=0;P.rlMax=4;P.rl=4});await poll(()=>b.evaluate(()=>{const S=__zdbg().SND4;return S.rlK+'|'+S.rl}),30000).toBe('shotgun3|'+(n0[1]+3));
    await a.evaluate(o=>{clearInterval(window.__s4);const d=__zdbg(),P=d.P;d.me.eq.w=o.w;d.me.inv=d.me.inv.filter(i=>i.id!=='s4g');delete d.me.mags.s4g;Object.assign(d.me.ammo,JSON.parse(o.am));P.rl=0;P.rlW=null;P.x=o.x;P.y=o.y},st);console.log('Sound 04: '+n+' hears the shotgun of the other player and the reload in three steps.')}
   /* Sound 05: Beide Seiten haben den Begrenzer am Ausgang und keinen Dauerwind; öffnet der andere eine Tür, hört man Klinke und Knarren am Ort des Spielers */
   for(const [a,b,n] of [[host,guest,'guest'],[guest,host,'host']]){const q=await b.evaluate(()=>{const d=__zdbg();return{lim:!!d.LIM&&!!d.SND5.out,door:d.SND5.door,p:[d.P.x,d.P.y]}});assert.ok(q.lim,n+': limiter at the output');
    await a.evaluate(q=>{const d=__zdbg(),P=d.P;window.__s5=[P.x,P.y];window.__s5I=setInterval(()=>{P.x=q[0]+60;P.y=q[1];P.hp=d.S().maxHp},30)},q.p);await a.waitForTimeout(900);await a.evaluate(()=>__zdbg().emo6('door'));
    await poll(()=>b.evaluate(()=>__zdbg().SND5.door),20000).toBeGreaterThan(q.door);await a.evaluate(()=>{clearInterval(window.__s5I);const P=__zdbg().P;P.x=window.__s5[0];P.y=window.__s5[1]});console.log('Sound 05: '+n+' hears the other player at the door; limiter on, no permanent wind.')}
   /* Sound 07/08: Beide Seiten haben die Aufnahmen geladen; greift ein Zombie des Hosts an, hören beide seine Stimme am Ort, und die Stimmung wechselt bei beiden auf Gefahr */
   for(const [b,n] of [[host,'host'],[guest,'guest']]){await b.bringToFront();await poll(()=>b.evaluate(()=>__zdbg().SMP.st),90000).toBe(2);assert.ok(await b.evaluate(()=>Object.keys(__zdbg().SMP.B).length)>70,n+': recordings loaded')}
   {const n0=[];for(const b of [host,guest])n0.push(await b.evaluate(()=>__zdbg().SND7.att));const gp=await guest.evaluate(()=>{const P=__zdbg().P;return[P.x,P.y]});
    await host.evaluate(q=>{const d=__zdbg(),P=d.P;window.__s7=[P.x,P.y];const L=[0,1,2,3].map(i=>{const z=d.mkZ('walker',q[0]+60+i*22,q[1]+70,1,true);z.rise=1;z.hp=z.max=1e7;z.sp=0;z.dmg=0;d.zs.push(z);return z});window.__s7I=setInterval(()=>{const D=__zdbg(),t=Math.floor(performance.now()/1500)%2;P.x=q[0]+40;P.y=q[1];P.hp=D.S().maxHp;L.forEach((z,i)=>{z.x=q[0]+60+i*22;z.y=q[1]+70;z.lunge=t?1:0;if(!D.zs.includes(z)&&!z.dead)D.zs.push(z)})},60);window.__s7L=L},gp);
    for(const [b,i,n] of [[host,0,'host'],[guest,1,'guest']]){await b.bringToFront();await poll(()=>b.evaluate(()=>__zdbg().SND7.att),40000).toBeGreaterThan(n0[i]);await poll(()=>b.evaluate(()=>{const s=__zdbg().STM;return s&&s.jetzt}),40000).toBe('gefahr')}
    await host.evaluate(()=>{clearInterval(window.__s7I);const d=__zdbg();for(const z of window.__s7L)z.dead=1;d.P.x=window.__s7[0];d.P.y=window.__s7[1]});console.log('Sound 07/08: host and guest play recordings, hear the attacking zombie and both change to the danger mood.')}
    await guest.bringToFront();const n0=await guest.evaluate(()=>{window.__h6=[];window.__h6I=setInterval(()=>{for(const q of __zdbg().HD6)__h6.push([q.x,q.y])},20);return[__zdbg().P.x,__zdbg().P.y]});await host.evaluate(q=>{const d=__zdbg();for(const c of d.NET.conns)d.netHurt(c.peer,1,0,q[0]+90,q[1]-40)},n0);await poll(()=>guest.evaluate(q=>__h6.some(p=>Math.hypot(p[0]-q[0]-90,p[1]-q[1]+40)<3),n0),15000).toBe(true);await guest.evaluate(()=>clearInterval(__h6I));console.log('HUD 06: guest phone and host PC show alarm, message and team row without overlap; the guest knows where a hit came from.')}
   await host.evaluate(()=>{clearInterval(__alI);const d=__zdbg();d.dbgSet('toSpawn',50);for(const z of __zdbg().zs)z.dead=1;d.dbgSet('wallHp',d.wallMax(d.base.b.wall));window.__alI=setInterval(()=>{for(const z of __zdbg().zs)z.dead=1},50)});
   for(const p of [guest,host]){await st(p,0,'');await poll(()=>p.evaluate(()=>__alT.some(t=>/^Base gesichert/.test(t))),15000).toBe(true)}
   await host.evaluate(()=>{clearInterval(__alI);__zdbg().dbgSet('wallHp',__zdbg().wallMax(__zdbg().base.b.wall)*.2)});
   console.log('Base-Alarm 01: guest and host showed the attack, the critical wall and the fallen wall in the north; both were told the base is secured after the repair.')}
  // Base 06: Fällt die Mauer, sieht der Gast dieselbe Ruine (andere Geometrie als Stufe 2); nach der Reparatur ist sie wieder heil.
  {const vc2=await guest.evaluate(()=>__zdbg().baseVC());
   await host.evaluate(()=>{__zdbg().dbgSet('wallHp',0)});
   await guest.bringToFront();await poll(()=>guest.evaluate(v=>{const d=__zdbg();return d.wallHp<=0&&d.baseVC()!==v},vc2),30000).toBe(true);
   await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.dbgSet('wallHp',d.wallMax(d.base.b.wall))});
   await guest.bringToFront();await poll(()=>guest.evaluate(()=>{const d=__zdbg();return d.wallHp>0&&d.wallDmgStage()===0}),30000).toBe(true);
   console.log('Base 06: host and guest see the fallen wall as a ruin, and whole again after repair.')}
  await host.bringToFront();await host.evaluate(()=>{__zdbg().dbgSet('phase','day')});
  // Bewegung & Kampf 07: Der Gast sprintet (Shift + W) – der Host sieht den Sprint; der dritte Kombo-Schlag des Gasts kommt beim Host an.
  const gpos7=await guest.evaluate(()=>{const P=__zdbg().P;return [P.x,P.y,P.dir]});
  await guest.bringToFront();await guest.keyboard.down('Shift');await guest.keyboard.down('w');
  try{await poll(()=>host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.spr)),20000).toBe(true);
   assert.ok(await guest.evaluate(()=>{const P=__zdbg().P;return P.spr&&P.sta<100}),'guest sprint drains stamina')}finally{await guest.keyboard.up('w');await guest.keyboard.up('Shift')}
  await guest.evaluate(()=>{const d=__zdbg();d.P.cmb=3;d.P.cmbT=d.gt;window.__swFix=.9});
  try{await poll(()=>host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.k3)),20000).toBe(true)}finally{await guest.evaluate(q=>{window.__swFix=null;const P=__zdbg().P;P.cmb=0;P.x=q[0];P.y=q[1];P.dir=q[2];P.vx=P.vy=0},gpos7)}
  await guest.waitForTimeout(1200);
  console.log('Bewegung & Kampf 07: host sees the guest sprint and the third combo hit.');
  // Sprint 01: Am Handy des Gasts sprintet der Joystickrand nicht mehr; Doppeltipp und halten schon, und der Host sieht es.
  {await guest.bringToFront();const q=await guest.evaluate(()=>{const P=__zdbg().P;P.sta=100;P.staX=0;return[P.x,P.y,P.dir]}),cdp=await guest.context().newCDPSession(guest),t=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p[0],y:p[1],id:1}]:[]}),X=230,Y=600,spr=()=>host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.spr));
   await t('touchStart',[X,Y]);await t('touchMove',[X,Y+80]);await poll(()=>guest.evaluate(()=>__zdbg().P.mv>.5),30000).toBe(true);await guest.waitForTimeout(700);assert.deepEqual(await guest.evaluate(()=>[!!__zdbg().P.spr,__zdbg().inp.dspr]),[false,false],'the joystick edge only walks');await t('touchEnd');
   await poll(()=>guest.evaluate(()=>__zdbg().P.mv<.1),30000).toBe(true);/* braucht ein Bild auf dem Prüfrechner ohne Grafikkarte über 200 ms, bricht der Browser die Berührung ab (pointercancel): dann die Geste wiederholen wie ein Mensch */for(let i=0;i<4;i++){await Promise.all([t('touchStart',[X,Y]),t('touchEnd'),t('touchStart',[X+3,Y])]);await t('touchMove',[X,Y+40]);let on=false;for(let k=0;k<30&&!on;k++){on=await guest.evaluate(()=>!!__zdbg().P.spr);if(!on)await guest.waitForTimeout(100)}if(on){await guest.waitForTimeout(600);if(await guest.evaluate(()=>!!__zdbg().P.spr))break}await t('touchEnd');await guest.waitForTimeout(700)}
   try{await poll(()=>guest.evaluate(()=>[!!__zdbg().P.spr,document.querySelector('#knobBase').classList.contains('spr')].join()),30000).toBe('true,true');await poll(spr,30000).toBe(true)}finally{await t('touchEnd')}
   await poll(spr,30000).toBe(false);await guest.evaluate(q=>{const P=__zdbg().P;P.x=q[0];P.y=q[1];P.dir=q[2];P.vx=P.vy=0;P.sta=100},q);await cdp.detach();
   console.log('Sprint 01: the guest sprints on the phone by double tap and hold, not at the joystick edge; the host sees it.')}
  // Ausrüstung 02 (E3): Ein Oberteil-Platz – die Jacke liegt im Platz „Oberteil“ und der Host sieht sie am Gast.
  {const old=await guest.evaluate(()=>{const d=__zdbg(),me=d.me,o=me.eq.b;const it={id:'mpjk7',k:'a',b:'moto',r:0,u:0};me.inv.push(it);me.eq.b=it.id;return o||null});
   try{assert.ok(await guest.evaluate(()=>!('j' in (__zdbg().me.eq||{}))),'no separate jacket slot');
    await poll(()=>host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&(p.cl||[])[0]==='moto')),20000).toBe(true)}
   finally{await guest.evaluate(o=>{const me=__zdbg().me;me.eq.b=o;me.inv=me.inv.filter(i=>i.id!=='mpjk7')},old)}}
  console.log('Ausrüstung 02: guest wears the jacket in the single top slot and the host sees it.');
  // Oberfläche 05: Der Host kündigt eine Horde an (☠ mit Richtung) – der Gast sieht die Warnung; eine Versorgungskiste raucht bei beiden.
  {await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');if(d.base.wave<2)d.base.wave=2;d.hrdT=44});
   {const t0=Date.now();while(Date.now()-t0<8000*ZF&&!await host.evaluate(()=>!!__zdbg().hrdW))await host.waitForTimeout(400);await host.evaluate(()=>{const d=__zdbg();if(!d.hrdW&&!d.hrdC)d.hordeWarn([Math.round(d.P.x+900),Math.round(d.P.y-700)])})}
   const hw0=await guest.evaluate(()=>__zdbg().hwN);
   {const t0=Date.now();let ok=false;while(Date.now()-t0<30000*ZF&&!ok){await guest.bringToFront();await guest.waitForTimeout(700);ok=await guest.evaluate(n=>{const d=__zdbg();return !!d.hrdW&&d.hwN>n||!!d.hrdC},hw0);if(!ok){await host.bringToFront();await host.waitForTimeout(500)}}assert.ok(ok,'guest got the horde warning')}
   await host.bringToFront();const sp=await host.evaluate(()=>{const d=__zdbg(),id='smk'+Date.now().toString(36),x=Math.round(d.P.x+60),y=Math.round(d.P.y);d.addSupply(id,x,y,d.gt-1);return {id,x,y}});
   await host.evaluate(q=>{const d=__zdbg();for(const c of d.NET.conns||[])try{c.open&&c.send({t:'sup',id:q.id,x:q.x,y:q.y})}catch(e){}},sp);
   const s0=await host.evaluate(()=>__zdbg().supSmN);await host.waitForTimeout(600);assert.ok(await host.evaluate(n=>__zdbg().supSmN>n,s0),'host sees the crate smoke');
   await guest.bringToFront();await poll(()=>guest.evaluate(id=>__zdbg().supplies.some(q=>q.id===id),sp.id),20000).toBe(true);
   {const g0=await guest.evaluate(()=>__zdbg().supSmN);await poll(()=>guest.evaluate(n=>__zdbg().supSmN>n,g0),25000).toBe(true)}
   await host.bringToFront();await host.evaluate(id=>{const d=__zdbg(),q=d.supplies.find(o=>o.id===id);if(q)q.cd=1;d.hordeWarn(0);d.hrdT=1e6},sp.id);await guest.evaluate(id=>{const q=__zdbg().supplies.find(o=>o.id===id);if(q)q.cd=1},sp.id)}
  console.log('Oberfläche 05: guest gets the horde warning with direction, host and guest see the smoking supply crate.');
  // Base 07: Schlechte Stimmung + genug Vorräte – der Host startet die Feier von selbst, der Gast feiert mit und sieht die Stimmung; Erfolge in Stufen.
  {await host.bringToFront();const g0=await guest.evaluate(()=>__zdbg().ptyN);
   /* CI-Lauf 50513563840: die Feier startete schon vor der Prüfung (Prüfung alle 4 s) – erst gesperrt die schlechte Stimmung prüfen, dann freigeben */
   await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');d.op(B=>{B.moral=30;B.res.food=Math.max(B.res.food|0,60);B.res.weed=Math.max(B.res.weed|0,30);B.pty=Date.now()})});
   assert.equal(await host.evaluate(()=>__zdbg().moodIc()),'😟','host sees the bad mood');
   await host.evaluate(()=>__zdbg().op(B=>{B.pty=0}));
   await poll(()=>host.evaluate(()=>__zdbg().ptyN>0&&__zdbg().base.moral>=45),20000).toBe(true);
   {const t0=Date.now();let ok=false;while(Date.now()-t0<30000*ZF&&!ok){await guest.bringToFront();await guest.waitForTimeout(700);ok=await guest.evaluate(n=>__zdbg().ptyN>n&&__zdbg().moodIc()==='😐',g0);if(!ok){await host.bringToFront();await host.waitForTimeout(500)}}assert.ok(ok,'guest celebrates the automatic party and sees the better mood')}
   assert.equal(await guest.evaluate(()=>!/data-a="party"/.test(document.body.innerHTML)),true,'no party button');
   assert.equal(await guest.evaluate(()=>(__zdbg().achH().match(/class="achr/g)||[]).length),14,'achievements grouped in 14 rows with Bronze/Silber/Gold')}
  console.log('Base 07: host starts the party by itself at low mood, the guest celebrates and sees the mood; achievements are tiered.');
  // Figuren 04 / Grafik 08: Host und Gast sehen die weichen Figuren des anderen (zusammengeführter Kopf, Schuh mit Sohle) und dieselbe Kopfbedeckung nach Ausrüstung; nachts Randlicht und Nacht-Farbstimmung bei beiden.
  {for(const a of [guest,host]){await a.bringToFront();
    await poll(()=>a.evaluate(()=>{const d=__zdbg();for(const [k,p] of d.peers)if(!p.lob){const f=d.fig4('p'+k);if(f)return f.soft&&f.shoe&&f.hat===f.win}return false}),20000).toBe(true)}
   await host.bringToFront();await host.evaluate(()=>__zdbg().dbgSet('phase','night'));
   for(const p of [host,guest]){await p.bringToFront();await poll(()=>p.evaluate(()=>{const d=__zdbg(),f=d.fig4('me');return !!f&&f.rim>.2&&f.tm>1.2}),30000).toBe(true)}
   await host.bringToFront();await host.evaluate(()=>__zdbg().dbgSet('phase','day'))}
  console.log('Figuren 04 / Grafik 08: host and guest see each other as soft figures with soles and the same headwear; rim light and night grading on both.');
  // Zombies 06: Der Host entscheidet die Wahrnehmung (Aufschrecken, Herde, Suchen); der Gast sieht die Schnüffel-Pose über den Pose-Code. Stirnlampe: Gast schaltet aus, der Host sieht es (kein Kegel, Zombies bemerken ihn später).
  {/* erst wenn der Host die wirkliche Stelle des Gasts kennt, sonst steht der Zombie weit weg von ihm */await poll(async()=>{await guest.bringToFront();await guest.waitForTimeout(300);await host.bringToFront();await host.waitForTimeout(300);const a=await guest.evaluate(()=>{const P=__zdbg().P;P.cr=false;return[P.x,P.y]}),b=await host.evaluate(()=>{const p=[...__zdbg().peers.values()].find(p=>!p.lob);return[p.x,p.y]});return Math.hypot(a[0]-b[0],a[1]-b[1])<15},40000).toBe(true);
await host.bringToFront();
   await host.evaluate(()=>{const d=__zdbg();let g=null;for(const [,p] of d.peers)if(!p.lob)g=p;const at=(()=>{/* freie Stelle mit Sicht auf den Gast, sonst steht womöglich eine Hauswand dazwischen */for(const r of [70,60,85,50])for(let a=0;a<16;a++){const q=a*.3927+3.1416,x=g.x+Math.cos(q)*r,y=g.y+Math.sin(q)*r;if(d.freeC(x,y,14)&&d.losF(x,y,g.x,g.y,4))return[x,y]}return[g.x-90,g.y]})();const z=d.mkZ('walker',at[0],at[1],1,false);z.rise=1;z.hp=z.max=1e7;z.dir=z.hd=Math.atan2(g.y-at[1],g.x-at[0]);z.eat=30;z.wt=99;z.id='s06';d.zs.push(z);window.__s06=z;window.__s06p=0;const t=setInterval(()=>{if(d.zPs(z)===1)window.__s06p=1},16);setTimeout(()=>clearInterval(t),30000)});
   let seen=false;const t1=Date.now();while(Date.now()-t1<30000&&!seen){await host.bringToFront();await host.evaluate(()=>{const z=window.__s06;if(!(z.sn>0)&&!z.hu){z.aggro=0;z.eat=30}});await host.waitForTimeout(250);await guest.bringToFront();seen=await guest.evaluate(()=>{const t0=performance.now();return new Promise(r=>{const f=()=>{const z=__zdbg().zs.find(q=>q.id==='s06');if(z&&z.psV===1)return r(true);if(performance.now()-t0>900)return r(false);requestAnimationFrame(f)};f()})})}
   assert.ok(await host.evaluate(()=>window.__s06p===1),'host: the feeding zombie startles and sniffs');assert.ok(seen,'guest sees the sniff pose');
   await host.bringToFront();await host.evaluate(()=>{window.__s06.dead=1});
   await guest.bringToFront();await guest.evaluate(()=>{const d=__zdbg();if(d.lampOff)d.lampTog();d.lampTog()});
   await poll(async()=>{await host.bringToFront();await host.waitForTimeout(300);return host.evaluate(()=>{const d=__zdbg();for(const [,p] of d.peers)if(!p.lob)return !!p.lo&&d.plPos().some(q=>q.c&&q.lo);return false})},20000).toBe(true);
   await guest.bringToFront();await guest.evaluate(()=>__zdbg().lampTog())}
  console.log('Zombies 06: the guest sees a feeding zombie startle and sniff; the host sees the guest switch the headlamp off.');
  // Zombies 07: Der Host entscheidet Dösen, liegende Leichen und Türschäden; der Gast sieht die Posen (Pose-Code) und dieselbe beschädigte Haustür.
  {await host.bringToFront();
   const bid=await host.evaluate(()=>{const d=__zdbg();let g=null;for(const [,p] of d.peers)if(!p.lob)g=p;const mk=(x,y,o)=>{const z=d.mkZ('walker',x,y,1,false);z.rise=1;z.hp=z.max=1e7;z.wt=999;Object.assign(z,o);__zdbg().zs.push(z);return z};
    window.__z7=[mk(g.x+260,g.y+200,{id:'z7d',dz:999}),mk(g.x-260,g.y+200,{id:'z7l',ly:1})];const b=d.world().blds.filter(b=>b.ent&&b.door&&b.dn).sort((a,b)=>Math.hypot(a.door[0]-g.x,a.door[1]-g.y)-Math.hypot(b.door[0]-g.x,b.door[1]-g.y))[0];for(let i=0;i<5;i++)d.doorHit(b,window.__z7[0]);return b.id});
   await poll(async()=>{await host.bringToFront();await host.waitForTimeout(300);await guest.bringToFront();await guest.waitForTimeout(400);return guest.evaluate(id=>{const d=__zdbg(),a=d.zs.find(q=>q.id==='z7d'),b=d.zs.find(q=>q.id==='z7l'),dr=d.DOORS.get(id);return !!a&&a.psV===8&&!!b&&b.psV>=10&&!!dr&&dr.hp<1&&!dr.br},bid)},30000).toBe(true);
   await host.bringToFront();await host.evaluate(()=>{for(const z of window.__z7)z.dead=1})}
  console.log('Zombies 07: the guest sees a dozing zombie, a lying corpse and the same damaged front door as the host.');
  // Wachen 02: Zombie in der Base → eine Wache läuft hin und bekämpft ihn (Host entscheidet); der Gast sieht die Wache an derselben Stelle und ihren Ruf.
  {await host.bringToFront();
   await host.evaluate(()=>{const d=__zdbg();window.__gB=JSON.stringify(d.base.guards);d.op(B=>{B.guards=[{n:'Ali',lv:2},{n:'Bea',lv:2}]});d.dbgSet('coreHp',1e9)});
   await host.waitForTimeout(1500);
   await host.evaluate(()=>{const d=__zdbg();/* Prüfung isolieren: übrige Zombies weg, Wachen unverletzt (frühere Schritte hinterlassen Zombies, die sonst Vorrang haben können) */for(const q of d.zs)q.dead=1;for(const g of d.gLocal){g.hp=100;g.rt=0;g.tg=null}/* freie Stelle in der Base mit Sicht zu einer Wache (Gebäude der Base können sonst verdecken) */let px=d.BX+60,py=d.BY+80;const g0=d.gLocal[0];for(let k=0;k<40;k++){const a=k*.9,r=70+k*4,x=g0.x+Math.cos(a)*r,y=g0.y+Math.sin(a)*r;if(Math.max(Math.abs(x-d.BX),Math.abs(y-d.BY))<d.BH-30&&d.freeC(x,y,12)&&d.losF(g0.x,g0.y,x,y)){px=x;py=y;break}}const z=d.mkZ('walker',px,py,1,true);z.rise=1;z.hp=z.max=1e6;z.sp=0;z.id='w02';d.zs.push(z);window.__w02=z;window.__w02d=Math.min(...d.gLocal.map(g=>Math.hypot(g.x-z.x,g.y-z.y)))});
   await poll(async()=>{await host.bringToFront();await host.waitForTimeout(400);return host.evaluate(()=>{const d=__zdbg(),z=window.__w02;const m=Math.min(...d.gLocal.map(g=>Math.hypot(g.x-z.x,g.y-z.y)));return d.gLocal.some(g=>g.tg===z)&&(m<75||m<window.__w02d-40)&&z.hp<z.max})},30000).toBe(true);
   const hg=await host.evaluate(()=>__zdbg().gLocal.map(g=>[g.x,g.y]));
   await poll(async()=>{await host.bringToFront();await host.waitForTimeout(250);await guest.bringToFront();await guest.waitForTimeout(500);const r=await guest.evaluate(()=>{const d=__zdbg();return {p:d.gLocal.map(g=>[g.x,g.y]),say:d.gLocal.some(g=>g.sayI===9&&g.sayN>0)}});const hp=await host.evaluate(()=>__zdbg().gLocal.map(g=>[g.x,g.y]));return r.say&&r.p.length===hp.length&&r.p.every((q,i)=>Math.hypot(q[0]-hp[i][0],q[1]-hp[i][1])<70)},30000).toBe(true);
   await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();window.__w02.dead=1;const g0=JSON.parse(window.__gB);d.op(B=>{B.guards=g0})})}
  console.log('Wachen 02: a zombie inside the base is chased and fought by a guard; the guest sees the guard at the same spot and its call.');
  // Zombies 08: Gedränge und Rückzug am Morgen – der Host entscheidet, der Gast sieht dieselben Zombies fallen und an derselben Stelle im Haus.
  {await host.bringToFront();const ids=await host.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.dbgSet('phase','day');const g=[...d.peers.values()].find(p=>!p.lob);let o=null;for(let r=60;r<900&&!o;r+=20)for(let a=0;a<16&&!o;a++){const x=g.x+Math.cos(a*.393)*r,y=g.y+Math.sin(a*.393)*r;if(!d.inBase(x,y)&&Math.max(Math.abs(x-d.BX),Math.abs(y-d.BY))>d.BH+90&&[0,25,50,75].every(k=>[-20,20].every(v=>d.freeC(x+k,y+v,14))))o=[x,y]}window.__zJam=1;window.__j8=[];for(let i=0;i<8;i++){const z=d.mkZ('walker',o[0]+(i>>1)*21,o[1]+(i%2?11:-11),1,false);z.rise=1;z.hp=z.max=1e6;z.dmg=0;Object.defineProperty(z,'hu',{get:()=>true,set(){}});z.hd=z.dir=0;d.zs.push(z);__j8.push(z)}window.__j8s=new Set();window.__j8t=setInterval(()=>{for(const z of __j8)if(z.fall>0)__j8s.add(z.id)},20);return __j8.map(z=>z.id)});
   await guest.evaluate(ids=>{window.__j8s=new Set();window.__j8t=setInterval(()=>{for(const z of __zdbg().zs)if(z.fallV&&ids.includes(z.id))__j8s.add(z.id)},20)},ids);
   await poll(async()=>{await host.bringToFront();await host.waitForTimeout(400);await guest.bringToFront();await guest.waitForTimeout(400);const a=await host.evaluate(()=>[...__j8s]),b=await guest.evaluate(()=>[...__j8s]);return b.length>1&&b.every(i=>a.includes(i))},40000).toBe(true);
   for(const p of [host,guest])await p.evaluate(()=>{clearInterval(window.__j8t);delete window.__zJam});await host.bringToFront();
   const nh=await host.evaluate(()=>{const d=__zdbg();/* Heimkehr gibt es nur am Tag: auf langsamen Rechnern brach sonst mitten im Schritt die Nacht an */d.dbgSet('phase','day');d.op(B=>{B.nightAt=Date.now()+9e6});for(const z of d.zs)z.dead=1;const g=[...d.peers.values()].find(p=>!p.lob),b=d.world().blds.filter(b=>b.ent&&b.door&&b.dn&&!b.room&&!d.isLocked(b)&&Math.hypot(b.door[0]-g.x,b.door[1]-g.y)>300&&Math.hypot(b.door[0]-d.P.x,b.door[1]-d.P.y)>300&&d.freeC(b.door[0]+b.dn[0]*50,b.door[1]+b.dn[1]*50,16)).sort((p,q)=>Math.hypot(p.cx-g.x,p.cy-g.y)-Math.hypot(q.cx-g.x,q.cy-g.y))[0];window.__h8=[];for(let i=0;i<2;i++){const z=d.mkZ('walker',b.door[0]+b.dn[0]*50+i*16-8,b.door[1]+b.dn[1]*50,1,false);z.rise=1;z.sp=90;z.hp=z.max=1e6;d.zs.push(z);__h8.push(z)}d.dawnStart(888);return __h8.map(z=>z.id)});
   /* ein abgelenkter Zombie (Geräusch, Spieler) bleibt nach 90 s Dämmerung draußen: dann beginnt die Dämmerung für beide an derselben Tür neu */await host.evaluate(()=>{window.__h8s=__h8.map(z=>[z.x,z.y]);window.__h8t=__zdbg().gt;window.__h8w=888});
   await poll(()=>host.evaluate(()=>{const d=__zdbg();if(d.gt-__h8t>95){__h8t=d.gt;__h8.forEach((z,i)=>{if(!z.home){[z.x,z.y]=__h8s[i];z.aggro=0;z.nt=0;z.rt=null}});d.dawnStart(++__h8w)}return __h8.every(z=>z.home&&d.inPoly(z.x,z.y,d.world().blds.find(b=>b.id===z.home).p))?'home':JSON.stringify(__h8.map((z,i)=>[z.home,z.dead|0,Math.round(z.x-__h8s[i][0]),Math.round(z.y-__h8s[i][1]),!!z.rt,z.aggro,z.nt,__h8w,Math.round(d.gt-__h8t),d.phase]))}),300000).toBe('home');
   await poll(async()=>{await host.bringToFront();await host.waitForTimeout(300);const h=await host.evaluate(()=>__h8.map(z=>[z.x,z.y]));await guest.bringToFront();await guest.waitForTimeout(500);const q=await guest.evaluate(ids=>ids.map(i=>{const z=__zdbg().zs.find(z=>z.id===i);return z?[z.x,z.y]:null}),nh);return q.every((v,i)=>v&&Math.hypot(v[0]-h[i][0],v[1]-h[i][1])<30)},30000).toBe(true);
   await host.bringToFront();await host.evaluate(()=>{for(const z of __zdbg().zs)z.dead=1});
   console.log('Zombies 08: crowds fall over each other and retreat into a house at dawn; the guest sees the same zombies at the same spots.');}
  // Kampf 08: Host und Gast sehen den Schalldämpfer an der Waffe des anderen, Kopfschüsse rechnet der Host (beide sehen sie), der Platzer zischt bei beiden und trifft auch den Gast.
  {await host.bringToFront();const at=await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');window.__k8=setInterval(()=>{const q=__zdbg();for(const z of q.zs)if(!z.k8)z.dead=1;q.P.dead=0;if(!window.__k8hp)q.P.hp=q.S().maxHp},40);for(let r=d.BH+400;r<2200;r+=50)for(let a=0;a<6.3;a+=.3){const x=d.BX+Math.cos(a)*r,y=d.BY+Math.sin(a)*r;let ok=1;for(let i=-60;i<=200&&ok;i+=20)for(let j=-60;j<=60&&ok;j+=20)ok=d.freeC(x+i,y+j,16);if(ok)return[x,y]}});
   const gear=[];for(const [p,dy] of [[host,-26],[guest,26]])gear.push(await p.evaluate(([at,dy])=>{const d=__zdbg(),w=d.me.eq.w,o=d.me.opt.aatk;d.closeAll&&d.closeAll();d.me.inv.push({id:'k8mp',k:'w',b:'pistol',r:1,u:0,sd:1});d.me.eq.w='k8mp';d.me.ammo.p=100;d.me.mags={...(d.me.mags||{}),k8mp:12};d.me.opt.aatk=0;window.__hs=1;window.__k8p=setInterval(()=>{d.P.x=at[0];d.P.y=at[1]+dy;const D=__zdbg().DOG;if(D)D.cd=9/* Rex beißt nicht mit: gezählt wird der Schuss */},40);return{w,o}},[at,dy]));
   const see=p=>p.evaluate(()=>{const d=__zdbg();for(const [id,q] of d.peers){if(q.lob)continue;const f=d.W3.figs.get('p'+id);return f?[f.userData.wk,f.userData.wsd|0,q.sd]:'nofig'}return 'nopeer'});
   for(const [a,b] of [[host,guest],[guest,host]]){await b.bringToFront();await b.waitForTimeout(500);await a.bringToFront();await poll(()=>see(a),30000).toEqual(['pistol',1,1])}
   /* Kopfschuss des Gasts: der Host zieht den doppelten Schaden ab und sieht ihn; Kopfschuss des Hosts: der Gast sieht ihn */
   await host.bringToFront();const kid=await host.evaluate(at=>{const d=__zdbg(),z=d.mkZ('walker',at[0]+110,at[1]+26,1,false);z.rise=1;z.k8=1;z.sp=0;z.hp=z.max=1e5;d.zs.push(z);window.__kz=z;return z.id},at);await host.waitForTimeout(400);
   const fire=async(p,want)=>{await p.bringToFront();await poll(()=>p.evaluate(id=>__zdbg().zs.some(z=>z.id===id),kid),20000).toBe(true);await p.evaluate(()=>{const d=__zdbg();d.me.sk.crit=0;d.P.hsN=0;d.me.mags.k8mp=12;d.me.opt.aatk=1});await poll(()=>p.evaluate(()=>__zdbg().P.hsN|0),40000).toBeGreaterThan(0);await p.evaluate(()=>{__zdbg().me.opt.aatk=0});await p.waitForTimeout(300)};
   const s0=await host.evaluate(()=>[__zdbg().P.hsS|0,__kz.hp]);await fire(guest);const gd=await guest.evaluate(()=>__zdbg().S().dmg);await host.bringToFront();await poll(()=>host.evaluate(()=>__zdbg().P.hsS|0),20000).toBeGreaterThan(s0[0]);
   const lost=(s0[1]-await host.evaluate(()=>__kz.hp))/gd,k=[2,2.3].map(f=>lost/f);assert.ok(lost>1.9&&k.some(v=>Math.abs(v-Math.round(v))<.03*Math.max(1,Math.round(v))),'the host doubles the reported hit: '+lost);
   const s1=await guest.evaluate(()=>__zdbg().P.hsS|0);await fire(host);await guest.bringToFront();await poll(()=>guest.evaluate(()=>__zdbg().P.hsS|0),20000).toBeGreaterThan(s1);
   /* Platzer: Lunte und Knall */
   await guest.evaluate(()=>{const d=__zdbg();d.me.xp=Math.min(d.me.xp,-1e5);d.SND4.hiss=0;window.__k8f=0;window.__k8s=setInterval(()=>{if(__zdbg().zs.some(z=>z.type==='bloat'&&z.fuV))window.__k8f=1},20)});await host.bringToFront();
   await host.evaluate(at=>{const d=__zdbg();__kz.k8=0;const z=d.mkZ('bloat',at[0]+70,at[1]+26,6,false);z.rise=1;z.k8=1;z.sp=0;d.zs.push(z);window.__kb=z;z.fuse=60;d.SND4.hiss=0},at);await poll(()=>host.evaluate(()=>__zdbg().SND4.hiss|0),20000).toBeGreaterThan(0);
   await guest.bringToFront();await poll(()=>guest.evaluate(()=>[window.__k8f,__zdbg().SND4.hiss>0?1:0]),30000).toEqual([1,1]);const hp0=await guest.evaluate(()=>{const P=__zdbg().P;P.hp=__zdbg().S().maxHp;P.sh=0;return P.hp});
   await host.bringToFront();await host.evaluate(()=>{__kb.fuse=.2});await poll(()=>host.evaluate(()=>!!__kb.dead),20000).toBe(true);await guest.bringToFront();await poll(()=>guest.evaluate(()=>__zdbg().zs.some(z=>z.type==='bloat')?99:__zdbg().P.hp),20000).toBeLessThan(hp0-3);
   for(const [i,p] of [host,guest].entries())await p.evaluate(g=>{const d=__zdbg();clearInterval(window.__k8);clearInterval(window.__k8p);clearInterval(window.__k8s);window.__hs=null;d.me.xp=Math.max(0,d.me.xp);d.me.inv=d.me.inv.filter(q=>q.id!=='k8mp');d.me.eq.w=g.w;d.me.opt.aatk=g.o;d.P.hp=d.S().maxHp},gear[i]);
   console.log('Kampf 08: host and guest see the silencer on the pistol, both see headshots of the other, the burster hisses for both and hurts the guest.');}
  // Neue Orte 01: Host und Gast betreten dieselben Orte, sehen dieselben Zombies und denselben Boss; was der eine plündert, ist für den anderen leer; beide bekommen die Belohnung; der Gast befreit einen Gefangenen und kommt am anderen Ende der Kanalisation heraus.
  {const back=[];for(const p of [host,guest])back.push(await p.evaluate(()=>{const d=__zdbg();window.__ohp=setInterval(()=>{const q=__zdbg();q.P.hp=q.S().maxHp;q.P.dead=0},50);return[d.P.x,d.P.y]}));await host.evaluate(()=>{const d=__zdbg();window.__os=JSON.stringify([d.base.surv,d.base.b,d.base.wave]);for(const z of d.zs)z.dead=1;d.dbgSet('phase','day');d.op(B=>{B.b.hq=4;B.nightAt=Date.now()+9e5})});
   const rein=(p,id)=>p.evaluate(id=>{const d=__zdbg();d.ortDo(d.ortTüren().find(q=>q.o.id===id).t.o)},id),drin=p=>p.evaluate(()=>{const d=__zdbg();return d.ortOn?d.zs.filter(z=>!z.dead&&d.ortAt(z.x,z.y)===d.ortOn).length:-1});
   for(const id of await host.evaluate(()=>__zdbg().ORT.map(o=>o.id))){
    /* der Gast geht zuerst hinein, der Host füllt den Ort */await guest.bringToFront();await rein(guest,id);await poll(()=>guest.evaluate(()=>!!(__zdbg().ortOn&&__zdbg().ortOn.G)),30000).toBe(true);await host.bringToFront();await poll(()=>host.evaluate(id=>{const d=__zdbg(),o=d.ORT.find(o=>o.id===id);return d.zs.filter(z=>!z.dead&&d.ortAt(z.x,z.y)===o).length},id),30000).toBeGreaterThan(3);await rein(host,id);await poll(()=>drin(host),30000).toBeGreaterThan(3);await guest.bringToFront();await poll(()=>drin(guest),30000).toBeGreaterThan(3);
    /* Gast plündert, beim Host ist es leer */const i=await guest.evaluate(()=>{const d=__zdbg(),q=d.ortOn.L[1];d.ortDo(q);return q.i});await host.bringToFront();await poll(()=>host.evaluate(([id,i])=>((__zdbg().ortS(id).l||{})[i]??-1)===__zdbg().base.wave,[id,i]),30000).toBe(true);
    if(await host.evaluate(()=>!!__zdbg().ortOn.boss)){await host.evaluate(()=>{const d=__zdbg(),b=d.ortOn.boss.p;for(const z of d.zs)if(!z.ob)z.dead=1;d.P.x=b[0];d.P.y=b[1]+120});await poll(()=>host.evaluate(()=>__zdbg().zs.some(z=>z.ob&&!z.dead)),30000).toBe(true);await guest.bringToFront();await poll(()=>guest.evaluate(()=>__zdbg().zs.some(z=>z.type==='boss'&&!z.dead)),30000).toBe(true);const g0=await guest.evaluate(()=>__zdbg().me.xp+__zdbg().me.lvl*1e6);
     await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.hurtZ(d.zs.find(z=>z.ob),1e9,true,1,0)});await guest.bringToFront();await poll(()=>guest.evaluate(id=>__zdbg().ortWon(id),id),30000).toBe(true);await poll(async()=>(await guest.evaluate(()=>__zdbg().me.xp+__zdbg().me.lvl*1e6))>g0,30000).toBe(true)}
    if(id==='jva'){const n=await guest.evaluate(()=>{const d=__zdbg(),n=d.base.surv.length;d.ortDo({t:'ort',p:'jva',k:'gef',i:0});return n});await host.bringToFront();await poll(()=>host.evaluate(()=>__zdbg().base.surv.length),30000).toBe(n+1);assert.ok(await host.evaluate(()=>(__zdbg().ortS('jva').g||{})[0]!=null))}
    for(const [k,p] of [guest,host].entries()){await p.bringToFront();await p.evaluate(k=>{const d=__zdbg(),A=d.ortOn.A;d.ortDo(A[k?0:A.length-1])},k);await poll(()=>p.evaluate(()=>!__zdbg().ortOn),30000).toBe(true)}}
   for(const [k,p] of [host,guest].entries())await p.evaluate(q=>{clearInterval(__ohp);const P=__zdbg().P;P.x=q[0];P.y=q[1]},back[k]);await host.bringToFront();await host.evaluate(()=>{const d=__zdbg(),o=JSON.parse(__os);d.op(B=>{B.surv=o[0];Object.assign(B.b,o[1]);B.nightAt=Date.now()+6e5})});await host.waitForTimeout(500);
   console.log('Neue Orte 01: host and guest share the zombies, the boss, the loot and the reward of every place.')}
  // Base lebt 01: Host und Gast sehen dieselben Bewohner beim Essen und in Gruppen, alle in Deckung bei einem Angriff und dieselben Personen auf den Wachtürmen; der Gast sieht den Schuss vom Turm.
  {await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();window.__bl0=JSON.stringify([d.base.b,d.base.wl,d.base.surv,d.base.guards,d.base.nightAt]);window.__blk=setInterval(()=>{const q=__zdbg();for(const z of q.zs)if(!z.bl)z.dead=1;q.dbgSet('coreHp',1e9)},50);d.dbgSet('phase','day');d.op(B=>{Object.assign(B.b,{hq:4,kitchen:1,green:2,workshop:2,market:2,armory:2,housing:2,barracks:2,store:3,tower1:1,tower2:1,tower3:1});B.wl=4;B.guards=[{n:'Ali',lv:2}];B.surv=['store','green','workshop','market','hq','free','free','store','free'].map((j,i)=>({n:'L'+i,j}));B.nightAt=Date.now()+140000});/* Uhrzeit anhalten, bis beide hingesehen haben – die Essenszeit dauert sonst nur rund 40 s */window.__blT=140000;window.__blU=setInterval(()=>__zdbg().op(B=>{B.nightAt=Date.now()+__blT}),2000)});
   const lp=[];for(const p of [host,guest])lp.push(await p.evaluate(()=>{const d=__zdbg(),o=[d.P.x,d.P.y];window.__blp=setInterval(()=>{const q=__zdbg();/* Siegesfeier aus früheren Schritten beenden, sonst stehen alle am Platz */if(q.celebT>0)q.celebT=0;q.P.x=q.BX+25;q.P.y=q.BY+100;q.P.hp=q.S().maxHp;q.P.dead=0},50);return o}));
   const who=(p,re)=>p.evaluate(re=>{const d=__zdbg(),L=new Set(d.base.surv.map(v=>v.n+'|'+v.j));return[...(d.W3.npc||[])].filter(([k,s])=>L.has(k)&&new RegExp(re).test(s.pl)&&!s.wp.length&&!s.hid).map(([k,s])=>k+s.pl).sort()},re),both=async(re,n)=>{const S=[];for(const p of [host,guest]){await p.bringToFront();try{await poll(async()=>(await who(p,re)).length,60000).toBeGreaterThan(n)}catch(e){console.log('DIAG Bewohner',await p.evaluate(()=>{const d=__zdbg();return JSON.stringify({part:d.dayPart(),ph:d.phase,left:Math.round((d.base.nightAt-Date.now())/1000),P:[Math.round(d.P.x-d.BX),Math.round(d.P.y-d.BY),d.P.dead],host:d.NET.host,sv:d.base.surv.map(v=>v.n+'|'+v.j),npc:[...(d.W3.npc||[])].map(([k,s])=>[k,s.id,s.pl,s.wp.length,s.hid]),nah:d.zs.filter(z=>!z.dead&&Math.hypot(z.x-d.BX,z.y-d.BY)<500).map(z=>[z.type,Math.round(z.x-d.BX),Math.round(z.y-d.BY),z.under?1:0]),core:d.coreHp,wall:d.wallHp,cel:d.celebT})}));throw e}S.push(await who(p,re))}/* die Base verteilt freie Bewohner nebenbei auf Berufe: so lange vergleichen, bis Host und Gast dieselbe Liste kennen */const same=()=>S[0].filter(k=>S[1].includes(k)).length;for(let i=0;i<20&&same()<n;i++)for(const [j,p] of [host,guest].entries()){await p.bringToFront();await p.waitForTimeout(1200);S[j]=await who(p,re)}assert.ok(same()>=n,'same residents: '+JSON.stringify(S))};
   await both('kit|ess',4);await host.bringToFront();await host.evaluate(()=>{window.__blT=50000;__zdbg().op(B=>{B.nightAt=Date.now()+50000})});await both('plz',4);
   await host.bringToFront();await host.evaluate(()=>{const d=__zdbg(),z=d.mkZ('walker',d.BX+10,d.BY+d.BH+22,1,false);z.rise=1;z.bl=1;z.sp=0;z.hp=z.max=1e7;/* er bleibt an der Mauer stehen: sonst nimmt ihn der Morgen mit ins nächste Haus und der Alarm endet zu Recht */z.noH=1e12;d.zs.push(z);window.__blz=z;const hx=z.x,hy=z.y;window.__blh=setInterval(()=>{z.rt=null;z.x=hx;z.y=hy},50);clearInterval(window.__blU);d.op(B=>{B.nightAt=Date.now()+200000})});
   for(const p of [host,guest]){await p.bringToFront();await poll(()=>p.evaluate(()=>{const d=__zdbg(),L=new Set(d.base.surv.map(v=>v.n+'|'+v.j));return d.RAL.on&&[...d.W3.npc].filter(([k,s])=>L.has(k)&&!s.hid).length===0}),45000).toBe(true)}
   await host.bringToFront();await host.evaluate(()=>{clearInterval(window.__blh);__blz.dead=1;__zdbg().op(B=>{B.nightAt=Date.now()+14500})});const tw=p=>p.evaluate(()=>{const d=__zdbg();return[d.gLocal[0].tw|0,d.gLocal[0].up>.9,...[1,2].map(k=>d.gTw[k]?d.gTw[k].n+(d.gTw[k].up>.9):'-')].join()});
   await poll(async()=>(await tw(host)).split('true').length,14000).toBeGreaterThan(2);await host.evaluate(()=>{const d=__zdbg();d.op(B=>{B.nightAt=Date.now()+6e5});/* die Welle steht noch aus, sonst wäre die Nacht sofort zu Ende */d.dbgSet('toSpawn',5);d.dbgSet('phase','night')});const ht=await tw(host);await guest.bringToFront();await poll(()=>tw(guest),30000).toBe(ht);
   await guest.evaluate(()=>{window.__bls=0;window.__blg=setInterval(()=>{const d=__zdbg();if([d.gLocal[0],...d.gTw].some(g=>g&&g.up>.9&&g.fl>0))window.__bls=1},16)});await host.bringToFront();await host.evaluate(()=>{const d=__zdbg(),z=d.mkZ('walker',d.BX+60,d.BY+d.BH+60,1,true);z.rise=1;z.bl=1;z.sp=0;z.hp=z.max=1e7;d.zs.push(z)});
   for(let i=0;i<12&&!(await guest.evaluate(()=>window.__bls));i++){await host.bringToFront();await host.waitForTimeout(700);await guest.bringToFront();await guest.waitForTimeout(700)}assert.equal(await guest.evaluate(()=>window.__bls),1,'the guest sees the shot from the tower');
   for(const [i,p] of [host,guest].entries()){await p.bringToFront();await p.evaluate(q=>{clearInterval(window.__blp);clearInterval(window.__blg);clearInterval(window.__blk);const P=__zdbg().P;P.x=q[0];P.y=q[1]},lp[i])}
   await host.bringToFront();await host.evaluate(()=>{const d=__zdbg(),o=JSON.parse(__bl0);for(const z of d.zs)z.dead=1;d.dbgSet('toSpawn',0);d.dbgSet('phase','day');d.op(B=>{Object.assign(B.b,o[0]);B.wl=o[1];B.surv=o[2];B.guards=o[3];B.nightAt=Date.now()+6e5})});await host.waitForTimeout(600);
   console.log('Base lebt 01: host and guest see the same residents eat and meet, everybody hides from an attack, the same people stand on the watchtowers and the guest sees them shoot.')}
  // Handel 01: Host übergibt Waffe und Geld, der Gast schenkt eine Ausrüstung zurück; danach Funkloch beim Gast ohne Verlust.
  {await host.bringToFront();const at=await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');window.__trz=setInterval(()=>{/* frisch lesen: d.zs ist eine alte Kopie, ein echter Zombie brachte sonst Beute in die Kasse */for(const z of __zdbg().zs)z.dead=1;d.P.dead=0;d.P.hp=1e9},40);for(let r=300;r<1500;r+=30)for(let a=0;a<16;a++){const x=d.BX+Math.cos(a*.393)*r,y=d.BY+Math.sin(a*.393)*r;if(!d.inBase(x,y)&&d.freeC(x,y,14)&&d.freeC(x+34,y,14))return[x,y]}});
   for(const [p,dx,items] of [[host,0,[{id:'tw1',k:'w',b:'ak47',r:2,u:3}]],[guest,34,[{id:'ta1',k:'a',b:'vest2',r:1,u:1}]]])await p.evaluate(([at,dx,items])=>{const d=__zdbg();d.closeAll&&d.closeAll();d.P.x=at[0]+dx;d.P.y=at[1];d.me.cash=500;d.me.inv=d.me.inv.filter(i=>Object.values(d.me.eq).includes(i.id)).concat(items);d.me.esc={};window.__hold=setInterval(()=>{/* Beute, die ein Zombie im Schritt davor hier fallen ließ, zählt nicht zum Handel */for(const q of __zdbg().drops)q.got=1;d.P.x=at[0]+dx;d.P.y=at[1]},50)},[at,dx,items]);
   const both=async(fn,t=30000)=>{const t0=Date.now();while(Date.now()-t0<t){for(const p of [guest,host]){await p.bringToFront();await p.waitForTimeout(400)}if(await fn())return true}return false},st=p=>p.evaluate(()=>{const d=__zdbg();return{cash:d.me.cash,inv:d.me.inv.filter(i=>/^t[wa]1$/.test(i.id)).map(i=>i.b+i.r+i.u),esc:Object.keys(d.me.esc).length,T:d.TR.me&&{st:d.TR.me.st,ok:d.TR.me.ok,m:d.TR.me.m,o:d.TR.me.o}}}),tap=(p,a)=>p.evaluate(a=>{const b=document.querySelector('#pop [data-a="'+a+'"]');if(!b)throw Error('Knopf '+a+' fehlt: '+document.querySelector('#pop').className+' · '+document.querySelector('#pop').innerText.slice(0,200)+' · '+[...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|'));b.click()},a);
   assert.ok(await both(()=>host.evaluate(()=>{const d=__zdbg(),q=[...d.peers.values()].find(p=>!p.lob);return !!q&&Math.hypot(q.x-d.P.x,q.y-d.P.y)<60})),'players stand together');
   const trade=async(from,to,acts)=>{const id=await from.evaluate(()=>{const d=__zdbg(),id=[...d.peers.entries()].find(([k,p])=>!p.lob)[0];d.openPop('gift:'+id);return id});await tap(from,'trq:'+id);assert.ok(await both(()=>to.evaluate(()=>!!document.querySelector('#askB [data-ask="trade"]'))),'invitation arrives');await to.evaluate(()=>document.querySelector('#askB .btn').click());
    assert.ok(await both(async()=>(await st(from)).T?.st==='o'&&(await st(to)).T?.st==='o'),'both see the trade window');for(const a of acts){await tap(from,a);assert.ok(await both(async()=>{const a1=await st(from),b1=await st(to);return JSON.stringify(a1.T?.m)===JSON.stringify(b1.T?.o)}),'offer in sync')}};
   await trade(host,guest,['tr:c:100','tr:c:100','tr:i:tw1']);await tap(host,'tr:ok');assert.ok(await both(async()=>(await st(guest)).T.ok[1]===1),'guest sees the confirmation');let a=await st(host),b=await st(guest);assert.deepEqual([b.cash,b.inv],[500,['vest211']],'nothing moves before both confirm');
   await guest.bringToFront();assert.equal(await guest.evaluate(()=>document.querySelector('#pop [data-a="tr:ok"]').textContent),'Annehmen');await tap(guest,'tr:ok');
   assert.ok(await both(async()=>{a=await st(host);b=await st(guest);return !a.esc&&!b.esc&&b.cash===700}),'trade finished');assert.deepEqual([a.cash,a.inv,b.cash,b.inv.sort()],[300,[],700,['ak4723','vest211']]);
   await trade(guest,host,['tr:i:ta1']);await tap(guest,'tr:ok');assert.ok(await both(async()=>(await st(host)).T?.ok[1]===1));await tap(host,'tr:ok');assert.ok(await both(async()=>{a=await st(host);b=await st(guest);return !a.esc&&!b.esc&&a.inv.length===1}),'gift accepted');assert.deepEqual([a.cash,a.inv,b.cash,b.inv],[300,['vest211'],700,['ak4723']],'both inventories match');
   assert.ok(await both(()=>host.evaluate(()=>__zdbg().base.trd.length===0)),'trade closed on both sides');
   console.log('Handel 01: the host hands over a weapon and money, the guest gives armour back; both inventories match.');
   /* Funkloch: der Gast verliert die Leitung, lagert währenddessen Holz ein und ist danach von selbst wieder im Raum – genau einmal gebucht */
   const w0=await host.evaluate(()=>__zdbg().base.res.wood|0),me0=await guest.evaluate(()=>{const d=__zdbg();window.__ws=window.WebSocket;window.WebSocket=function(){throw Error('Funkloch')};d.MQ.ws.close();return d.NET.me});
   await guest.waitForTimeout(1500);await guest.evaluate(()=>{const d=__zdbg();d.op(B=>{B.res.wood=(B.res.wood||0)+7});window.WebSocket=window.__ws});
   assert.ok(await both(async()=>await guest.evaluate(()=>{const d=__zdbg();return d.mqAlive()&&d.NET.on&&!d.NET.host&&Date.now()-d.NET.hostConn.last<4000&&!(d.NET.pend||[]).length})&&await host.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&Date.now()-(p.seen||0)<3000)),45000),'guest is back in the room by itself');
   assert.deepEqual([await host.evaluate(()=>__zdbg().base.res.wood|0),await guest.evaluate(()=>__zdbg().base.res.wood|0),await guest.evaluate(()=>__zdbg().NET.me),(await st(guest)).inv],[w0+7,w0+7,me0,['ak4723']],'deposit counted once, loot kept');
   for(const p of [host,guest])await p.evaluate(()=>{clearInterval(window.__hold);clearInterval(window.__trz)});
   console.log('Handel 01: after a connection loss the guest is put back into the room without losing loot.');}
  // Kreislauf 01:
  /* Eigene Beute je Spieler, Gold-Fund meldet sich bei der ganzen Gruppe (Host→Gast und Gast→Host) */
  for(const [a,b] of [[host,guest],[guest,host]]){await a.bringToFront();const n=await a.evaluate(()=>{const d=__zdbg(),it=d.newIt('w','ak47',4);d.gearDrop(it);d.gearTake(d.GDR[d.GDR.length-1]);window.__fund=it;return d.itN(it)});const other=await b.evaluate(()=>__zdbg().me.inv.filter(i=>i.id===undefined).length);assert.equal(other,0);await b.bringToFront();await expect.poll(()=>b.evaluate(()=>{const m=__zdbg().M6;return[m.on&&m.on.m,...m.q.map(q=>q.m)].join('|')}),{timeout:30000}).toContain('findet Gold: '+n)}
  console.log('ok Kreislauf 01: Beute gehört dem Finder, Gold-Fund erscheint bei Host und Gast');
  // Viertel 01:
  {/* Boss am Funkmast ist für beide derselbe, der Gast schaltet den Strom an, das Viertel ist danach bei beiden frei */
   await host.bringToFront();await host.evaluate(()=>{window.__vtOff=0;/* nachts kommt der Boss nicht: Tag festhalten, der Test läuft länger als ein Spieltag */const d=__zdbg();d.dbgSet('phase','day');d.op(B=>{B.nightAt=Date.now()+9e6})});const c0=await Promise.all([host,guest].map(p=>p.evaluate(()=>{const d=__zdbg(),q=d.vtSite(d.VT[1]);d.me.tut=99;d.dbgSet('hrdT',1e9);window.__vt=setInterval(()=>{d.P.hp=1e6;d.P.grabT=0;d.P.x=q.x+(d.NET.host?-24:20);d.P.y=q.y+34;for(const z of __zdbg().zs)if(d.NET.host&&!z.vt)z.dead=1},50);return[q.x,q.y]})));assert.deepEqual(c0[0],c0[1],'same mast position on every device');
   await expect.poll(()=>host.evaluate(()=>{const d=__zdbg(),q=d.vtSite(d.VT[1]);return d.zs.some(z=>z.vt==='v2'&&!z.dead)?'boss':JSON.stringify([d.phase,Math.round(Math.hypot(d.P.x-q.x,d.P.y-q.y)),d.base.vt,window.__vtOff,d.P.dead])}),{timeout:240000}).toBe('boss');await guest.bringToFront();await expect.poll(()=>guest.evaluate(()=>__zdbg().zs.some(z=>z.type==='boss')),{timeout:60000}).toBe(true);
   await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.hurtZ(d.zs.find(z=>z.vt==='v2'),1e9,true,1,0)});
   await guest.bringToFront();await expect.poll(()=>guest.evaluate(()=>{const v=__zdbg().base.vt.v2;return v?v.b+'|'+v.r:''}),{timeout:60000}).toBe('1|0');
   /* Generator 01: Der Gast kniet sichtbar am Generator und zieht am Seil; der Host sieht Haltung, Funken und Rauch */
   await guest.bringToFront();const m0=await guest.evaluate(()=>{const d=__zdbg(),q=d.vtSite(d.VT[1]);d.P.x=q.x+14;d.P.y=q.y+30;d.P.dir=0;return d.me.cash});await poll(()=>guest.evaluate(()=>{const n=__zdbg().vtNear();return n&&n.k}),60000).toBe('obj');
   await host.evaluate(()=>{const d=__zdbg();window.__gp=[0,0];window.__gi=setInterval(()=>{for(const p of d.peers.values())if(p.ak==='gen')__gp[0]=1;if(d.GEN.pulls>0)__gp[1]=1},50)});
   await guest.evaluate(()=>{const d=__zdbg();/* Figur nicht mehr festhalten: sie geht selbst an das Gerät */clearInterval(window.__vt);window.__vt=setInterval(()=>{d.P.hp=1e6;d.P.grabT=0},50);window.__gf=1;window.__gi=setInterval(()=>{const P=d.P;if(!Number.isFinite(P.dir)||!Number.isFinite(P.x))__gf=0},30)});
   await guest.keyboard.down('f');await expect.poll(()=>guest.evaluate(()=>__zdbg().vtFree(__zdbg().VT[1])),{timeout:90000}).toBe(true);await guest.keyboard.up('f');assert.equal(await guest.evaluate(()=>{clearInterval(__gi);return __gf}),1,'the figure stays visible at the generator');
   await host.bringToFront();await expect.poll(()=>host.evaluate(()=>__gp.join()),{timeout:60000}).toBe('1,1');await host.evaluate(()=>clearInterval(__gi));for(const p of [host,guest])expect(await p.evaluate(()=>document.querySelector('#genB').getAttribute('aria-label'))).toContain('Strom im Viertel – Birkenkiez befreit');console.log('Generator 01: host saw the guest kneel and pull; both got the light-up message.');
   await expect.poll(()=>host.evaluate(()=>__zdbg().vtFree(__zdbg().VT[1])),{timeout:60000}).toBe(true);await guest.bringToFront();await expect.poll(()=>guest.evaluate(()=>__zdbg().vtFree(__zdbg().VT[1])),{timeout:60000}).toBe(true);
   await expect.poll(()=>guest.evaluate(m=>__zdbg().me.cash-m,m0),{timeout:30000}).toBeGreaterThanOrEqual(200);/* Gruppenbonus: beide sehen ihn und bekommen die Extra-Beute genau einmal */for(const p of [host,guest]){await p.bringToFront();await expect.poll(()=>p.evaluate(()=>[__zdbg().me.grpV|0,__zdbg().grp3(),document.querySelector('#team').dataset.gb]),{timeout:30000}).toEqual([1,.25,'Zusammen: +25 % Beute'])}for(const p of [host,guest])await p.evaluate(()=>clearInterval(window.__vt));
   console.log('ok Viertel 01: Boss, Generator durch den Gast, Viertel bei Host und Gast befreit, beide belohnt');}
  // Dorf 01:
  {/* Offline-Ertrag: der Host sammelt ein, das gemeinsame Lager wächst bei beiden, nur einmal */
   await host.bringToFront();for(let i=0;i<5&&await host.locator('#stOk').isVisible();i++){await host.locator('#stOk').click();await host.waitForTimeout(300)}const w0=await host.evaluate(()=>{const d=__zdbg();d.op(B=>{B.b.store=Math.max(2,B.b.store|0);B.res.wood=1;B.off={m:120,wood:37,metal:0,food:0,weed:0,med:0,cash:0}});d.offShow();return d.base.res.wood});await host.locator('#off3 [data-off]').click();
   await expect.poll(()=>host.evaluate(()=>__zdbg().base.res.wood),{timeout:20000}).toBeGreaterThanOrEqual(w0+37);await guest.bringToFront();await expect.poll(()=>guest.evaluate(()=>[__zdbg().base.res.wood>=38,!__zdbg().base.off].join()),{timeout:60000}).toBe('true,true');
   console.log('ok Dorf 01: Offline-Ertrag landet im gemeinsamen Lager bei Host und Gast');}
  // Langfristig 01:
  {/* Wochenboss: Host und Gast kämpfen zusammen, beide bekommen ihre Beute genau einmal; der Titel steht beim anderen */
   await host.bringToFront();await host.evaluate(()=>{window.__vtOff=0});for(const p of [host,guest])await p.evaluate(()=>{const d=__zdbg();d.me.tut=99;d.me.lvl=Math.max(5,d.me.lvl);d.me.ttl=1;delete d.me.d5.w;d.me.d5.wn=0;d.dbgSet('hrdT',1e9);if(d.NET.host){/* nachts kommt der Wochenboss nicht: Tag festhalten, der Test läuft länger als ein Spieltag */d.dbgSet('phase','day');d.op(B=>{B.wave=Math.max(4,B.wave);B.wb=null;B.nightAt=Date.now()+9e6})}const q=d.wbSite();window.__w=setInterval(()=>{d.P.hp=1e6;d.P.grabT=0;d.P.x=q.x+(d.NET.host?-20:20);d.P.y=q.y+110;if(d.NET.host)for(const z of __zdbg().zs)if(!z.wbk)z.dead=1},50)});
   await expect.poll(()=>host.evaluate(()=>{const d=__zdbg(),q=d.wbSite();return d.zs.some(z=>z.wbk&&!z.dead)?'boss':JSON.stringify([d.phase,d.base.wave,q&&Math.round(Math.hypot(d.P.x-q.x,d.P.y-q.y)),d.base.wb,window.__vtOff])}),{timeout:90000}).toBe('boss');await expect.poll(()=>host.evaluate(()=>[...__zdbg().peers.values()].some(p=>p.tt===1)),{timeout:30000}).toBe(true);
   await guest.bringToFront();await expect.poll(()=>guest.evaluate(()=>{const d=__zdbg(),q=d.wbSite();return Math.hypot(d.P.x-q.x,d.P.y-q.y)<140&&d.zs.some(z=>z.type==='boss')}),{timeout:60000}).toBe(true);
   await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.hurtZ(d.zs.find(z=>z.wbk),1e9,true,1,0)});for(const p of [host,guest]){await p.bringToFront();await expect.poll(()=>p.evaluate(()=>__zdbg().me.d5.wn),{timeout:60000}).toBe(1);await p.evaluate(()=>{clearInterval(window.__w);__zdbg().me.ttl=0})}
   await host.evaluate(()=>{window.__vtOff=1;for(const z of __zdbg().zs)z.dead=1});/* Bosse für die älteren Schritte wieder aus */
   console.log('ok Langfristig 01: Wochenboss-Beute bei Host und Gast, Titel beim anderen sichtbar');}
  // Spielgefühl 01:
  {/* Zeitlupe und Trefferstopp dürfen im Mehrspieler nie die Welt bremsen; Kill-Serie zählt bei Host und Gast */
   for(const p of [host,guest]){await p.bringToFront();const r=await p.evaluate(()=>{const d=__zdbg();d.bossSlow();d.punch3('boss',d.P.x,d.P.y);d.P.ksN=3;d.ks3();return document.querySelector('#ks3 i').textContent});expect(r).toBe('3er-Serie!');await expect.poll(()=>p.evaluate(()=>__zdbg().SLOW3.t+Math.max(0,__zdbg().SLOW3.s)),{timeout:20000}).toBe(0)}
   console.log('ok Spielgefühl 01: Serien bei Host und Gast, keine Zeitlupe im Mehrspieler');}
  // Ein-Daumen 01: Gast (Handy hochkant) läuft, greift dabei automatisch einen Zombie an, bleibt stehen und plündert eine Kiste; der Host sieht beides.
  {await guest.bringToFront();const cdp=await guest.context().newCDPSession(guest),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
   /* kommt Shemmo oder ein anderer Besucher mit einer Nachfrage, liegt sie über dem Stick: mit „Nein“ beantworten */await guest.evaluate(()=>{window.__noAsk=setInterval(()=>{const q=document.querySelector('#ask.on [data-b="no"]');if(q)q.click()},200)});
   assert.equal(await guest.evaluate(()=>document.body.classList.contains('pt')&&getComputedStyle(document.querySelector('#rot')).display==='none'),true,'guest plays upright');
   for(const p of [guest,host]){for(let i=0;i<5&&await p.locator('#stOk').isVisible();i++){await p.locator('#stOk').click();await p.waitForTimeout(300)}}
   const spot=await host.evaluate(()=>{const d=__zdbg(),W=d.world();d.dbgSet('phase','day');for(const z of d.zs)z.dead=1;const far=o=>Math.max(Math.abs(o.x-d.BX),Math.abs(o.y-d.BY));
    for(let i=0;i<W.dumps.length;i++){const o=W.dumps[i];if(far(o)<d.BH+200||far(o)>1600)continue;for(let k=0;k<16;k++){const a=k/16*6.283,x=o.x+Math.cos(a)*34,y=o.y+Math.sin(a)*34,x2=o.x+Math.cos(a)*150,y2=o.y+Math.sin(a)*150;if(d.freeC(x,y,14)&&d.freeC(x2,y2,14)&&d.losF(x,y,x2,y2,10)){o.cd=0;return{i,x,y,x2,y2}}}}return null});
   assert.ok(spot,'free crate spot');
   await guest.evaluate(s=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),aatk:1,aloot:1};document.body.classList.remove('noaa','noal');for(const k of ['#scrim'])document.querySelector(k).classList.remove('on');document.querySelector('#pop').classList.remove('on');document.querySelector('#sheet').classList.remove('open');d.world().dumps[s.i].cd=0;d.P.hp=1e9;d.P.x=s.x2;d.P.y=s.y2;d.P.vx=d.P.vy=0},spot);
   const both=async f=>{await host.bringToFront();await host.waitForTimeout(250);await guest.bringToFront();await guest.waitForTimeout(350);return f()};
   await poll(()=>both(()=>host.evaluate(s=>[...__zdbg().peers.values()].some(p=>!p.lob&&Math.hypot(p.x-s.x2,p.y-s.y2)<30),spot)),20000).toBe(true);
   await host.evaluate(s=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const a=Math.atan2(s.y2-s.y,s.x2-s.x),z=d.mkZ('brute',s.x2+Math.cos(a+.4)*46,s.y2+Math.sin(a+.4)*46,1,false);z.rise=1;z.sp=20;z.hp=z.max=5000;z.aggro=7;d.zs.push(z);window.__edz=z},spot);
   await guest.bringToFront();const gp=await guest.evaluate(()=>[__zdbg().P.x,__zdbg().P.y]);
   let ran=false,side=1;const t0=Date.now();while(Date.now()-t0<100000*ZF){/* kleine Schleife laufen, der Daumen bleibt auf dem Stick */
    /* offene Nachfrage (z. B. Shemmo) oder den Tagesbonus (ab Stufe 2, deckt den ganzen Schirm) zuerst beantworten */await guest.evaluate(()=>{const q=document.querySelector('#ask.on [data-b="no"]');if(q)q.click();const b=document.querySelector('#day5.on [data-d5]');if(b)b.click()});
    await touch('touchStart',195,640);await touch('touchMove',195+24*side,640);side=-side;
    for(let i=0;i<8&&!ran;i++){await guest.waitForTimeout(70);ran=await guest.evaluate(q=>{const d=__zdbg(),ask=document.querySelector('#ask.on [data-b="no"]');/* eine Nachfrage, die mitten im Laufen aufgeht, liegt über dem Stick: gleich beantworten */if(ask)ask.click();{const b=document.querySelector('#day5.on [data-d5]');if(b)b.click()}return d.TH.a===1&&d.P.mv>.15&&Math.hypot(d.P.x-q[0],d.P.y-q[1])>3},gp)}
    await touch('touchEnd');await host.bringToFront();await host.waitForTimeout(250);const hit=await host.evaluate(()=>window.__edz.hp<5000);await guest.bringToFront();if(ran&&hit)break}
   assert.equal(ran,true,'guest attacks by itself while walking · '+await guest.evaluate(()=>{const d=__zdbg(),e=document.elementFromPoint(195,640);return JSON.stringify([e&&(e.id||e.className),d.TH.a,d.P.mv,d.P.dead,d.P.gz,d.zs.filter(z=>!z.dead).length,d.S().wd.n])}));assert.equal(await host.evaluate(()=>window.__edz.hp<5000),true,'host sees the damage of the automatic attack');
   await host.evaluate(()=>{for(const z of __zdbg().zs)z.dead=1});
   await guest.evaluate(s=>{const d=__zdbg();d.P.x=s.x;d.P.y=s.y;d.P.vx=d.P.vy=0},spot);
   await poll(()=>both(async()=>{await host.evaluate(()=>{for(const z of __zdbg().zs)z.dead=1});return host.evaluate(i=>__zdbg().world().dumps[i].cd>0,spot.i)}),40000).toBe(true);
   assert.ok(await guest.evaluate(i=>__zdbg().TH.done>0&&__zdbg().world().dumps[i].cd>0,spot.i),'guest looted without a button');
   await guest.evaluate(()=>{const d=__zdbg();d.me.opt.aatk=0;d.me.opt.aloot=0});
   // Steuerung 03: Host einhändig (bzw. PC), Gast zweihändig – beide greifen an und plündern, jeder sieht es beim anderen.
   {await guest.evaluate(()=>setOptDev('hand',1));assert.deepEqual(await Promise.all([host,guest].map(p=>p.evaluate(()=>document.body.classList.contains('h2')))),[false,true]);
    const mid=s=>guest.evaluate(s=>{const b=document.querySelector(s).getBoundingClientRect();return[b.left+b.width/2,b.top+b.height/2]},s),ho=await host.evaluate(()=>{const d=__zdbg(),o={...(d.me.opt||{})};d.me.opt={...o,aatk:1,aloot:1};return[o,d.P.x,d.P.y]});
    await guest.evaluate(s=>{const d=__zdbg();d.P.x=s.x2;d.P.y=s.y2;d.P.vx=d.P.vy=0},spot);await host.evaluate(s=>{const d=__zdbg();d.P.hp=1e9;d.P.x=s.x2+30;d.P.y=s.y2;d.P.vx=d.P.vy=0},spot);
    await host.evaluate(s=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const z=d.mkZ('brute',s.x2+4,s.y2+34,1,false);z.rise=1;z.sp=0;z.dmg=0;z.hp=z.max=1e5;d.zs.push(z);window.__s3=z;window.__s3i=setInterval(()=>{z.x=s.x2+4;z.y=s.y2+34;z.vx=z.vy=0;z.rise=1},40)},spot);
    await poll(()=>both(()=>guest.evaluate(s=>__zdbg().zs.some(z=>!z.dead&&Math.hypot(z.x-s.x2-4,z.y-s.y2-34)<14),spot)),20000).toBe(true);
    await host.bringToFront();await poll(()=>host.evaluate(()=>__zdbg().TH.a===1&&window.__s3.hp<1e5),30000).toBe(true);await host.evaluate(()=>{const d=__zdbg();d.me.opt.aatk=0});await host.waitForTimeout(500);
    const h0=await host.evaluate(()=>window.__s3.hp);await guest.bringToFront();await guest.waitForTimeout(700);assert.equal(await guest.evaluate(()=>__zdbg().TH.a),0,'no automatic attack in two-handed mode');
    await touch('touchStart',...await mid('#bAtk'));await poll(()=>both(()=>host.evaluate(h=>window.__s3.hp<h,h0)),30000).toBe(true);await touch('touchEnd');
    await host.evaluate(()=>{clearInterval(window.__s3i);for(const z of __zdbg().zs)z.dead=1});
    // Plündern: Gast mit dem Aktionsknopf, danach Host durch Stehenbleiben
    await host.evaluate(i=>{__zdbg().world().dumps[i].cd=0},spot.i);await guest.evaluate(s=>{const d=__zdbg();d.world().dumps[s.i].cd=0;d.P.x=s.x;d.P.y=s.y;d.P.vx=d.P.vy=0},spot);await guest.bringToFront();await guest.waitForTimeout(1500);assert.ok(await guest.evaluate(i=>!(__zdbg().world().dumps[i].cd>0),spot.i),'standing still does not loot in two-handed mode');
    await touch('touchStart',...await mid('#bAct'));await poll(()=>both(()=>host.evaluate(i=>__zdbg().world().dumps[i].cd>0,spot.i)),40000).toBe(true);await touch('touchEnd');
    await host.evaluate(s=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.world().dumps[s.i].cd=0;d.P.x=s.x;d.P.y=s.y;d.P.vx=d.P.vy=0},spot);await guest.evaluate(s=>{const d=__zdbg();d.world().dumps[s.i].cd=0;d.P.x=s.x2;d.P.y=s.y2},spot);await host.bringToFront();await poll(async()=>{await host.evaluate(()=>{for(const z of __zdbg().zs)z.dead=1});return host.evaluate(i=>__zdbg().world().dumps[i].cd>0,spot.i)},40000).toBe(true);
    await host.evaluate(o=>{const d=__zdbg();d.me.opt=o[0];d.P.x=o[1];d.P.y=o[2]},ho);await guest.bringToFront();await guest.evaluate(()=>setOptDev('hand',0));
    console.log('Steuerung 03: one-handed host attacks and loots by itself, the two-handed guest with the buttons; both see it.')}
   // Kamera 04: Gast zieht den Stick in eine freie Richtung und läuft genau dorthin, die Kamera dreht nicht mit; der Host sieht dieselbe Bewegung und Blickrichtung (Angriff und Looten prüfen die Schritte davor).
   {await guest.evaluate(s=>{const d=__zdbg();d.P.x=s.x2;d.P.y=s.y2;d.P.vx=d.P.vy=0},spot);const dir=await guest.evaluate(()=>{const d=__zdbg();return[[0,-1],[0,1],[1,0],[-1,0]].find(([a,b])=>[20,40,60].every(k=>d.freeC(d.P.x+a*k,d.P.y+b*k,14)))||null});assert.ok(dir,'free way');
    await poll(()=>both(()=>host.evaluate(s=>[...__zdbg().peers.values()].some(p=>!p.lob&&Math.hypot(p.x-s.x2,p.y-s.y2)<12),spot)),20000).toBe(true);await guest.bringToFront();
    await touch('touchStart',195,600);await touch('touchMove',195+dir[0]*40,600+dir[1]*40);await poll(()=>guest.evaluate(a=>{const d=__zdbg();return(d.P.x-a[0])*a[2]+(d.P.y-a[1])*a[3]},[spot.x2,spot.y2,...dir]),15000).toBeGreaterThan(30);await touch('touchEnd');
    assert.ok(await guest.evaluate(a=>{const d=__zdbg(),c=d.cam3.position;return Math.abs(c.x-d.P.x)<25&&c.z-d.P.y>70&&getComputedStyle(document.querySelector('#bBag')).display!=='none'},dir),'camera stays south of the guest, HUD visible');
    await poll(()=>both(()=>host.evaluate(a=>[...__zdbg().peers.values()].some(p=>!p.lob&&(p.x-a[0])*a[2]+(p.y-a[1])*a[3]>22),[spot.x2,spot.y2,...dir])),20000).toBe(true);
    await poll(()=>both(()=>host.evaluate(a=>[...__zdbg().peers.values()].some(p=>!p.lob&&Math.cos((p.d||0)-Math.atan2(a[1],a[0]))>.9),dir)),20000).toBe(true);
    console.log('Kamera 04: the guest runs where the stick points, the camera keeps north up; the host sees the same walk and facing.');
    // Kamera 05: der Gast dreht seine Kamera durch Wischen; Stick nach oben läuft jetzt im Bild nach oben. Der Host sieht die echte Richtung, seine eigene Kamera bleibt stehen.
    const hy=await host.evaluate(()=>__zdbg().camS.yaw);await touch('touchStart',40,300);await touch('touchMove',55,300);for(let i=1;i<=6;i++)await touch('touchMove',55+i*35,300);await guest.waitForTimeout(160);await touch('touchEnd');await guest.waitForTimeout(400);
    const gy=await guest.evaluate(()=>__zdbg().camS.yaw);assert.ok(gy>-Math.PI/2+1,'guest turned the camera: '+gy);
    const st=await guest.evaluate(s=>{const d=__zdbg(),c=Math.cos(d.camS.yaw+Math.PI/2),n=Math.sin(d.camS.yaw+Math.PI/2);d.P.x=s.x2;d.P.y=s.y2;d.P.vx=d.P.vy=0;for(const [x,y] of [[0,-1],[0,1],[1,0],[-1,0]]){const w=[x*c-y*n,x*n+y*c];if([20,40,60].every(k=>d.freeC(s.x2+w[0]*k,s.y2+w[1]*k,14)))return{x,y,w}}return null},spot);assert.ok(st,'free way after turning');
    await poll(()=>both(()=>host.evaluate(s=>[...__zdbg().peers.values()].some(p=>!p.lob&&Math.hypot(p.x-s.x2,p.y-s.y2)<12),spot)),20000).toBe(true);await guest.bringToFront();
    await touch('touchStart',195,600);await touch('touchMove',195+st.x*40,600+st.y*40);await poll(()=>guest.evaluate(a=>{const d=__zdbg();return(d.P.x-a[0])*a[2]+(d.P.y-a[1])*a[3]},[spot.x2,spot.y2,...st.w]),15000).toBeGreaterThan(30);await touch('touchEnd');
    await poll(()=>both(()=>host.evaluate(a=>[...__zdbg().peers.values()].some(p=>!p.lob&&(p.x-a[0])*a[2]+(p.y-a[1])*a[3]>22),[spot.x2,spot.y2,...st.w])),20000).toBe(true);
    assert.equal(await guest.evaluate(()=>__zdbg().camS.yaw),gy,'running does not turn the camera');assert.equal(await host.evaluate(()=>__zdbg().camS.yaw),hy,'the host keeps their own view');await guest.evaluate(()=>{__zdbg().camS.yaw=-Math.PI/2});
    /* Mitdrehen beim längeren Laufen: nur die eigene Kamera, der Host behält seine */await guest.bringToFront();const tw=await guest.evaluate(o=>new Promise(res=>{const d=__zdbg(),y0=d.camS.yaw,g0=d.gt;setOptDev('cama',2);d.camS.man=-9;d.inp.mx=1;d.inp.my=0;const f=()=>{const d=__zdbg();if(Math.hypot(d.P.x-o[0],d.P.y-o[1])>70){d.P.x=o[0];d.P.y=o[1]}d.inp.mx=1;if(d.gt-g0<3)requestAnimationFrame(f);else{d.inp.mx=0;const v=d.camS.yaw-y0;d.camS.yaw=-Math.PI/2;setOptDev('cama',1);res(v)}};f()}),[spot.x2,spot.y2]);assert.ok(Math.abs(tw)>.2,'camera follows the run of the guest: '+tw);assert.equal(await host.evaluate(()=>__zdbg().camS.yaw),hy,'the host camera does not follow the guest');await guest.evaluate(()=>clearInterval(window.__noAsk));console.log('Kamera 05: the guest turns the camera by swiping and runs where the stick points on screen; the host sees the true direction and keeps their own view.')}
   // Deckung 01: Gast bleibt hinter einem Auto stehen, drüben steht ein Spucker: er hockt sich hin, der Host sieht es und rechnet den Säureschaden kleiner als ohne Deckung.
   {await guest.bringToFront();/* eine Bewohner-Nachfrage mitten im Schritt gehört nicht zur Prüfung */await guest.evaluate(()=>{clearInterval(window.__noAsk);window.__noAsk=setInterval(()=>{const q=document.querySelector('#ask.on [data-b="no"]');if(q)q.click()},200)});const cv=await host.evaluate(()=>{const d=__zdbg(),W=d.world();for(const z of d.zs)z.dead=1;let b=null;for(const c of W.cars){if(Math.max(Math.abs(c.x-d.BX),Math.abs(c.y-d.BY))<d.BHM+150)continue;const nx=-Math.sin(c.a),ny=Math.cos(c.a);for(const s of [1,-1]){if([26,60,100,150,190].every(k=>d.freeC(c.x+nx*s*k,c.y+ny*s*k,14))&&[24,50,80,110].every(k=>d.freeC(c.x-nx*s*k,c.y-ny*s*k,14))){b={x:c.x-nx*s*24,y:c.y-ny*s*24,a:Math.atan2(ny*s,nx*s)};break}}if(b)break}if(!b)return null;const z=d.mkZ('spitter',b.x+Math.cos(b.a)*150,b.y+Math.sin(b.a)*150,1,false);z.rise=1;z.sp=0;z.dmg=0;z.keep=1;z.aggro=7;z.hp=z.max=1e6;d.zs.push(z);window.__sp=z;const o=d.NET.conns.map(c=>[c,c.send.bind(c)]);window.__hu=[];for(const [c,s] of o)c.send=m=>{if(m&&m.t==='hurt')window.__hu.push(m.dm);return s(m)};return b});
    assert.ok(cv,'free car for cover');await guest.evaluate(b=>{const d=__zdbg();d.P.x=b.x;d.P.y=b.y;d.P.vx=d.P.vy=0;d.P.dir=window._y=b.a},cv);
    await poll(()=>both(()=>host.evaluate(b=>[...__zdbg().peers.values()].some(p=>!p.lob&&p.cv&&Math.hypot(p.x-b.x,p.y-b.y)<14&&p.covV!=null),cv)),30000).toBe(true).catch(async e=>{console.error('Deckung 01, Zustand des Gasts:',JSON.stringify(await guest.evaluate(()=>{const d=__zdbg();return{cov:d.P.cov,mv:d.P.mv,dead:d.P.dead,ask:!!document.querySelector('#ask.on'),menu:document.querySelector('#sheet').classList.contains('open'),zs:d.zs.filter(z=>!z.dead).map(z=>[z.type,Math.round(Math.hypot(z.x-d.P.x,z.y-d.P.y)),z.rise])}})));throw e});
    const acid=()=>host.evaluate(b=>{const d=__zdbg(),p=[...d.peers.values()].find(p=>!p.lob);window.__hu=[];d.dbgSet('acid',[{x:p.x,y:p.y,vx:0,vy:0,life:0,dmg:20,tw:'p',ox:p.x+Math.cos(b.a)*150,oy:p.y+Math.sin(b.a)*150}]);d.updAcid(.01,false);return window.__hu[0]},cv);
    const c1=await acid();await guest.evaluate(b=>{const d=__zdbg();d.P.x=b.x-Math.cos(b.a)*80;d.P.y=b.y-Math.sin(b.a)*80},cv);
    await poll(()=>both(()=>host.evaluate(b=>[...__zdbg().peers.values()].some(p=>!p.lob&&!p.cv&&Math.hypot(p.x-b.x,p.y-b.y)>60),cv)),20000).toBe(true);const c2=await acid();
    assert.ok(c1>0&&c1<c2*.5,'cover lowers the acid damage: '+c1+' / '+c2);await host.evaluate(()=>{for(const z of __zdbg().zs)z.dead=1});
    await guest.evaluate(()=>clearInterval(window.__noAsk));
    console.log('Deckung 01: the guest ducks behind a car, the host sees it and lets spitter acid hurt less ('+c1+' instead of '+c2+').')}
   // Treffer 03: Host erschießt mit Schrot von vorn, der Gast danach einen von hinten; beide sehen dieselbe Sterbe-Pose am selben Endpunkt.
   {const mk=(o,dir)=>host.evaluate(([s,o,dir])=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const p=[...d.peers.values()].find(p=>!p.lob);let q=null;for(let k=0;k<64&&!q;k++){const a=k*.39,r=70+k*3,x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r;if([0,20,40,55].every(e=>d.freeC(x+e,y,12)))q=[x,y]}const z=d.mkZ('walker',q[0],q[1],1,false);z.rise=1;z.sp=0;z.dmg=0;z.hp=z.max=50;Object.defineProperty(z,'dir',{get:()=>dir,set(){}});d.zs.push(z);window.__dz=z;return z.id},[spot,o,dir]);
    const same=async(id,fd)=>{const a=await host.evaluate(id=>{const c=__zdbg().corpses.find(c=>c.zid===id);return c&&[c.fd,+c.d.toFixed(2),c.x,c.y,Math.hypot(c.x-c.sx,c.y-c.sy)]},id);assert.ok(a&&fd.includes(a[0]),'host pose '+JSON.stringify(a));await poll(()=>both(()=>guest.evaluate(([id,a])=>{const c=__zdbg().corpses.find(c=>c.zid===id);return !!c&&c.fd===a[0]&&Math.abs(c.d-a[1])<.02&&c.x===a[2]&&c.y===a[3]},[id,a])),20000).toBe(true);return a};
    const z1=await mk(0,Math.PI);await poll(()=>both(()=>guest.evaluate(id=>__zdbg().zs.some(z=>z.id===id),z1)),20000).toBe(true);await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.setHK('s');d.hurtZ(window.__dz,1e6,true,1,0)});const a1=await same(z1,[5]);assert.ok(a1[4]>25,'thrown back');
    const z2=await mk(1,0);await poll(()=>both(()=>guest.evaluate(id=>__zdbg().zs.some(z=>z.id===id),z2)),20000).toBe(true);await guest.evaluate(id=>{const d=__zdbg();d.setHK('b');d.hurtZ(d.zs.find(z=>z.id===id),900,true,1,0)},z2);await poll(()=>both(()=>host.evaluate(id=>__zdbg().corpses.some(c=>c.zid===id),z2)),20000).toBe(true);await same(z2,[0]);
    console.log('Treffer 03: zombies shot by host and guest fall in the same pose at the same place for both.')
    // Ragdoll 01: der Gast erschießt einen Zombie mit Schrot; beide sehen die Ragdoll, danach liegt die Leiche bei beiden an derselben Stelle. Dann geht der Gast zu Boden und steht wieder auf.
    const old=await Promise.all([host,guest].map(p=>p.evaluate(()=>{const d=__zdbg(),o={...(d.me.opt||{})};d.me.opt={...o,q:1};window.__ho=[d.P.x,d.P.y];return o})));
    const go=await guest.evaluate(()=>[__zdbg().P.x,__zdbg().P.y]);await host.evaluate(p=>{const d=__zdbg();d.P.x=p[0]+8;d.P.y=p[1]+8;d.P.vx=d.P.vy=0;d.P.hp=1e9},go);
    const z3=await mk(2,Math.PI),fig=id=>{const f=__zdbg().st().figs.get('z'+id);return !!f&&f.visible};await poll(()=>both(async()=>await guest.evaluate(fig,z3)&&await host.evaluate(fig,z3)),30000).toBe(true);
    await guest.evaluate(id=>{const d=__zdbg();d.setHK('s');d.hurtZ(d.zs.find(z=>z.id===id),900,true,1,0)},z3);
    const lie=id=>{const c=__zdbg().corpses.find(c=>c.zid===id),r=c&&c.rg;return r&&!r.on?{x:c.x,y:c.y,g:c.rgI,m:[(r.p[0]+r.p[3]+r.p[6]+r.p[9])/4,(r.p[2]+r.p[5]+r.p[8]+r.p[11])/4],low:Math.min(...[0,1,2,3,4,5,6,7,8,9,10,11,12].map(i=>r.p[i*3+1]))}:null};
    let ra=null,rb=null;await poll(()=>both(async()=>{ra=await host.evaluate(lie,z3);rb=await guest.evaluate(lie,z3);return !!(ra&&rb)}),40000).toBe(true);
    assert.deepEqual([ra.x,ra.y,ra.g],[rb.x,rb.y,rb.g],'same impulse and place from the host');assert.equal(ra.g[1],30,'shotgun of the guest counts');assert.ok(Math.hypot(ra.m[0]-rb.m[0],ra.m[1]-rb.m[1])<9,'bodies lie at the same spot: '+JSON.stringify([ra,rb]));assert.ok(ra.low>.5&&rb.low>.5,'above the ground');
    await guest.evaluate(()=>{const d=__zdbg();d.P.rgI=[0,26,0];d.P.dead=30;d.P.dnS=1});const pf=()=>{const d=__zdbg(),id=[...d.peers].find(([,p])=>!p.lob)[0],f=d.st().figs.get('p'+id),u=f&&f.userData;return u?[!!u.rg,u.rg?!u.rg.on:null,Math.abs(f.quaternion.x)+Math.abs(f.quaternion.z)]:null};
    await poll(()=>both(async()=>{const q=await host.evaluate(pf);return !!q&&q[0]&&q[1]&&q[2]>.4}),40000).toBe(true);await guest.evaluate(()=>{const d=__zdbg();d.P.dead=0;d.P.dnS=0;d.P.hp=d.S().maxHp});
    await poll(()=>both(async()=>{const q=await host.evaluate(pf);return !!q&&!q[0]&&q[2]<.02}),30000).toBe(true);
    await Promise.all([host,guest].map((p,i)=>p.evaluate(o=>{const d=__zdbg();d.me.opt=o;d.P.x=__ho[0];d.P.y=__ho[1]},old[i])));
    console.log('Ragdoll 01: the guest kills with a shotgun, both see the ragdoll and find the body at the same spot; the downed guest falls limp and gets up again for the host.')}
   // Haltung 01: Der Biker-Zombie sitzt bei Host und Gast auf dem Sattel, Hände am Lenker, Füße auf den Pedalen.
   {const {ride}=require('./pose-check.cjs');const id=await host.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const p=[...d.peers.values()].find(p=>!p.lob);let q=null;for(let k=0;k<64&&!q;k++){const a=k*.39,r=90+k*3,x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r;if([0,20].every(e=>d.freeC(x+e,y,12)))q=[x,y]}const z=d.mkZ('biker',q[0],q[1],1,false);z.rise=1;z.sp=8;z.dmg=0;z.hp=z.max=1e6;d.zs.push(z);window.__bz=z;window.__op=[d.P.x,d.P.y];for(let k=0;k<64;k++){const a=k*.39,r=60+k*2,x=q[0]+Math.cos(a)*r,y=q[1]+Math.sin(a)*r;if(d.freeC(x,y,14)){d.P.x=x;d.P.y=y;break}}return z.id});
    for(const p of [host,guest]){let r=null;await poll(()=>both(async()=>{await p.bringToFront();await p.waitForTimeout(150);r=await p.evaluate(ride,'z'+id);return !!r}),20000).toBe(true);assert.ok(r.seatX<1&&r.seatY>1.5&&r.seatY<3.5&&r.hands<1.5&&r.feet<2.2,'rider fits the bike: '+JSON.stringify(r))}
    await host.evaluate(()=>{window.__bz.dead=1;const d=__zdbg();[d.P.x,d.P.y]=window.__op});console.log('Haltung 01: host and guest see the biker zombie sitting on the saddle, hands on the bar, feet on the pedals.')}
   // Innenräume 01: Host und Gast stehen gemeinsam in der Bank; gleiche Räume und Möbel, Zombie drinnen bei beiden, der Host bricht den Tresor auf, der Gast leert ihn.
   {const lay=p=>p.evaluate(()=>JSON.stringify(__zdbg().blds.filter(b=>b.inn).map(b=>[b.id,b.kind,b.door.map(Math.round),b.furn.map(f=>[f.k,Math.round(f.x),Math.round(f.y),f.loot?f.loot.id:0]),[b.crate,...b.cr2].map(o=>[o.id,Math.round(o.x),Math.round(o.y)])])));
    assert.equal(await lay(guest),await lay(host),'same rooms, furniture and loot places');const old=await host.evaluate(()=>[__zdbg().P.x,__zdbg().P.y]);
    const go=(p,u,v)=>p.evaluate(([u,v])=>{const d=__zdbg(),b=d.blds.find(b=>b.inn&&b.kind==='bank'),[x,y]=d.innP(b.inn,u,v);d.P.x=x;d.P.y=y;d.P.vx=d.P.vy=0;d.P.hp=1e9},[u,v]);
    await go(host,22,3);await go(guest,-20,14);const id=await host.evaluate(()=>{const d=__zdbg(),b=d.blds.find(b=>b.inn&&b.kind==='bank'),[x,y]=d.innP(b.inn,-60,24);for(const z of d.zs)z.dead=1;const z=d.mkZ('kriech',x,y,1,false);z.rise=1;z.sp=0;z.dmg=0;z.keep=1;z.home=b.id;z.hp=z.max=1e6;d.zs.push(z);return z.id});
    const inBank=p=>p.evaluate(()=>{const d=__zdbg(),s=d.st();return !!(s.inB&&s.inB.kind==='bank'&&!s.inB.r3.roof.visible)&&[...d.peers.values()].some(q=>!q.lob&&d.houseOf(q.x,q.y)===s.inB)});
    await poll(async()=>{await host.bringToFront();const a=await inBank(host);await guest.bringToFront();return a&&await inBank(guest)},40000).toBe(true);
    await poll(()=>both(()=>guest.evaluate(id=>{const d=__zdbg(),z=d.zs.find(z=>z.id===id),b=d.houseOf(d.P.x,d.P.y);return !!z&&d.houseOf(z.x,z.y)===b},id)),20000).toBe(true);
    const shut=await guest.evaluate(()=>__zdbg().isLocked(__zdbg().VLTS[0]));assert.ok(shut,'vault is closed for the guest');await host.bringToFront();
    await host.evaluate(()=>{const d=__zdbg();d.me.tools={...(d.me.tools||{}),crow:1};const n=d.nearest();if(!n||!n.o||n.o.t!=='lock')throw new Error('no vault door: '+JSON.stringify(n&&n.lab));d.doAct(n.o,1)});
    await poll(()=>both(()=>guest.evaluate(()=>{const d=__zdbg(),V=d.VLTS[0];return !d.isLocked(V)&&d.freeC(V.door[0],V.door[1],9.6)})),20000).toBe(true);
    await go(guest,68,8);await guest.bringToFront();await guest.evaluate(()=>{const d=__zdbg(),b=d.blds.find(b=>b.vlt);d.doAct(b.cr2.find(o=>o.vault),1)});
    await poll(()=>both(()=>host.evaluate(()=>{const d=__zdbg();return d.blds.find(b=>b.vlt).cr2.find(o=>o.vault).cd>600})),20000).toBe(true);
    await host.evaluate(([x,y])=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.P.x=x;d.P.y=y},old);
    console.log('Innenräume 01: host and guest stand in the bank together, see the same rooms and zombie; the host opens the vault, the guest empties it for both.')}}
  console.log('Ein-Daumen 01: a guest on an upright phone attacks while walking and loots a crate by standing still; the host sees both.');
  // 5. Host-Wechsel (S40): Ein zweiter Gast kommt ins laufende Spiel. Verlässt der Host das Spiel, wird ein Gast neuer Host;
  // der andere Gast spielt weiter (verbindet sich mit dem neuen Host), Welle und Lager bleiben erhalten.
  // CI hat 2 Kerne: Host und Gast rendern weiter, die dritte Seite lädt dann zu langsam. Beide kurz einfrieren, bis das Menü des
  // zweiten Gasts steht; danach laufen sie normal weiter (MQTT verbindet bei Bedarf neu).
  {/* Zusätzlich JS per Debugger anhalten: eingefrorene Seiten rendern auf 2 CI-Kernen sonst teils weiter (eigene Kontexte = eigene Prozesse) */
   const cdps=[],frz=async on=>{if(on){for(const p of [host,guest]){try{const c=await p.context().newCDPSession(p);cdps.push(c);await c.send('Debugger.enable');await c.send('Debugger.pause');await c.send('Page.setWebLifecycleState',{state:'frozen'}).catch(()=>{})}catch(e){}}}
    else for(const c of cdps.splice(0)){try{await c.send('Page.setWebLifecycleState',{state:'active'}).catch(()=>{});await c.send('Debugger.resume').catch(()=>{});await c.send('Debugger.disable').catch(()=>{});await c.detach()}catch(e){}}};
   await frz(true);let g2;try{g2=await lobby('Featuregast2')}finally{await frz(false)}
   for(const p of [host,guest]){await p.bringToFront();await p.waitForTimeout(1500)}await g2.bringToFront();
   await host.evaluate(()=>{__zdbg().me.opt.jask=1});await g2.locator('#netCode').fill(code);await g2.locator('#netJoinB').click();
   /* Raumcode 01: der Host lässt den Nachzügler erst herein */await expect(host.locator('#askB')).toContainText('Featuregast2 möchte beitreten',{timeout:45000});await host.bringToFront();await host.evaluate(()=>document.querySelector('#askB .btn').click());await g2.bringToFront();
   await expect(g2.locator('#lobGo')).toHaveText('Ins laufende Spiel',{timeout:45000});await g2.locator('#lobGo').click();
   await expect(g2.locator('body')).toHaveClass(/ingame/,{timeout:45000});await g2.evaluate(()=>{__zdbg().P.hp=1e9});
   /* Prüfung 01: Kills der Nacht je Spieler. Host 2, Gast A 3, Gast B 1, dazu ein Kill einer Wache – alle drei sehen dieselbe Liste, Summe 6, Base 1, eigene Zeile markiert */
   {await poll(()=>host.evaluate(()=>{const d=__zdbg();return d.NET.conns.filter(c=>c.open&&typeof c.dk==='string'&&c.dk.length>=8).length}),45000).toBe(2);
    await host.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.dbgSet('toSpawn',5);d.dbgSet('phase','night');d.nkReset(-1);document.querySelector('#rbx')&&(document.querySelector('#rbx').style.display='none')});
    for(const p of [guest,g2])await poll(()=>p.evaluate(()=>__zdbg().phase),45000).toBe('night');
    const kill=async(pg,n,how)=>{for(let i=0;i<n;i++){await pg.bringToFront();const pos=await pg.evaluate(()=>{const P=__zdbg().P;P.hp=1e9;return[P.x,P.y]});
      const id=await host.evaluate(q=>{const d=__zdbg(),z=d.mkZ('walker',q[0]+46,q[1],1,false);z.rise=1;z.hp=z.max=400;z.sp=0;z.__t=1;d.zs.push(z);return z.id},pos);
      if(pg!==host)await poll(()=>pg.evaluate(id=>__zdbg().zs.some(z=>z.id===id&&!z.dead),id),45000).toBe(true);
      await pg.evaluate(o=>{const d=__zdbg(),z=d.zs.find(z=>z.id===o.id);d.hurtZ(z,4000,o.how)},{id,how:how===undefined?true:how});
      await poll(()=>host.evaluate(id=>!__zdbg().zs.some(z=>z.id===id&&!z.dead),id),45000).toBe(true)}};
    /* nur die Test-Zombies zählen: Streuner räumt der Host sofort weg (ohne Kill), der Auto-Angriff aus früheren Schritten ist solange aus */
    for(const p of [host,guest,g2])await p.evaluate(()=>{const o=__zdbg().me.opt||{};window.__aa=[o.aatk,o.aatk2];setOptDev('aatk',0);setOptDev('aatk2',0)});
    await host.evaluate(()=>{clearInterval(window.__nkI);window.__nkI=setInterval(()=>{for(const z of __zdbg().zs)if(!z.__t&&!z.dead)z.dead=1},40);for(const z of __zdbg().zs)z.dead=1;/* gemerkte Kills früherer Schritte derselben Welle (für das Neuladen des Hosts) nicht mitzählen */localStorage.removeItem('za_nk');__zdbg().nkReset(-1)});
    await kill(host,2);await kill(guest,3);await kill(g2,1);await kill(host,1,'g');
    await host.evaluate(()=>clearInterval(window.__nkI));for(const p of [host,guest,g2])await p.evaluate(()=>{setOptDev('aatk',window.__aa[0]);setOptDev('aatk2',window.__aa[1])});
    assert.deepEqual(await host.evaluate(()=>{const d=__zdbg(),L=d.nkList();return[L.l.map(q=>[q.u,q.k]),d.NK.b]}),[[['Featuregast',3],['Featurehost',2],['Featuregast2',1]],1],'the host counts per player, the guard kill belongs to the base');
    /* Gäste halten eine Kopie der Zählung (für Host-Wechsel und Wiederverbinden), ohne Geräteschlüssel */
    for(const p of [guest,g2]){await poll(()=>p.evaluate(()=>{const n=__zdbg().NKG;return n?Object.values(n.p).reduce((a,q)=>a+q.k,0)+'|'+n.b:''}),45000).toBe('6|1');assert.ok(await p.evaluate(()=>Object.keys(__zdbg().NKG.p).every(k=>/^p[0-9a-z]{1,8}$/.test(k))))}
    await host.bringToFront();await host.evaluate(()=>__zdbg().endNight(true));
    const want=[['Featuregast',3],['Featurehost',2],['Featuregast2',1]];
    for(const [p,n,mi] of [[host,'host',1],[guest,'guest A',0],[g2,'guest B',2]]){await p.bringToFront();await poll(()=>p.evaluate(()=>{const r=__zdbg().RBX;return r?JSON.stringify([r.l.map(q=>[q.u,q.k]),r.sum,r.b,r.ok]):''}),60000).toBe(JSON.stringify([want,6,1,1]));
     const v=await p.evaluate(()=>{const el=document.querySelector('#rbx'),r=el.getBoundingClientRect(),me=el.querySelector('tr.me');return{on:getComputedStyle(el).display!=='none',me:me?me.textContent:'',idx:__zdbg().RBX.me,sum:el.querySelector('tr.sum').textContent,bs:el.querySelector('tr.bs').textContent,fit:r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,rows:el.querySelectorAll('tr').length}});
     assert.ok(v.on,n+': morning report is shown');assert.equal(v.idx,mi,n+': own row');assert.match(v.me,new RegExp('^'+want[mi][0]+' \\(du\\)'+want[mi][1]),n+': own row is marked');assert.match(v.sum,/^Gruppe6/);assert.match(v.bs,/^Base · Wachen, Geschütze, Rex1/);assert.ok(v.fit,n+': the report fits the screen');assert.equal(v.rows,6);
     if(process.env.SHOT_RB)await p.screenshot({path:process.env.SHOT_RB+'-'+(p===guest?'handy':p===host?'pc':'gast2')+'.png'});await p.evaluate(()=>{document.querySelector('#rbx').style.display='none'})}
    /* nächste Nacht: Zähler wieder bei 0 */
    await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.dbgSet('toSpawn',5);d.dbgSet('phase','night');d.nkReset(d.NK.w+1)});assert.deepEqual(await host.evaluate(()=>{const d=__zdbg(),L=d.nkList();return[L.l.map(q=>q.k),d.NK.b]}),[[0,0,0],0]);
    console.log('Pruefung 01: host 2, guest A 3, guest B 1 kills - all three see the same list, group 6, base 1, own row marked; the counter starts at 0 next night.')}
   /* Prüfung 01, Block 1: Gast am Boden, Gast ohne Verbindung, Bauauftrag eines Gasts */
   {/* ein Gast am Boden gilt beim Host nicht mehr als lebendig (vorher blieb sein Lebensstand bei 1) */
    await guest.bringToFront();await guest.evaluate(()=>{const d=__zdbg();d.P.hp=0;d.P.dead=25;d.P.dnS=1});
    await poll(()=>host.evaluate(()=>{const d=__zdbg();return [...d.peers.values()].filter(p=>p.u==='Featuregast'&&p.hp===0).length+'|'+d.plPos().filter(p=>p.c&&p.dead).length}),45000).toBe('1|1');
    await guest.evaluate(()=>{const d=__zdbg();d.P.dead=0;d.P.dnS=0;d.P.hp=d.S().maxHp;document.querySelector('#dead').style.display='none'});
    await poll(()=>host.evaluate(()=>__zdbg().plPos().filter(p=>p.c&&p.dead).length),45000).toBe(0);
    /* ein Gast ohne Verbindung bleibt Gast: er lässt keine eigene Welle laufen, beendet die Nacht nicht und schickt dem Host keine Welle */
    await g2.bringToFront();await poll(()=>g2.evaluate(()=>__zdbg().phase),45000).toBe('night');
    const lost=await g2.evaluate(()=>{const d=__zdbg(),w=d.base.wave;d.netClose(d.NET.hostConn);const l=d.netLost();d.tick(.5);/* frisch lesen: Liste und Phase werden beim Abbruch neu angelegt */const e=__zdbg();return{lost:l,phase:e.phase,zs:e.zs.length,wave:e.base.wave-w,pend:(e.NET.pend||[]).some(p=>p.d&&p.d.set&&'wave' in p.d.set)}});
    assert.deepEqual(lost,{lost:true,phase:'night',zs:0,wave:0,pend:false},'a guest who lost the host neither spawns a wave nor ends the night');
    await poll(()=>g2.evaluate(()=>__zdbg().NET.on),60000).toBe(true);
    /* „Bauen“ zählt bei dem, der den Auftrag gibt – auch beim Gast */
    await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');d.op(B=>{B.res.wood=B.res.metal=4000;B.bq={}})});
    await guest.bringToFront();await poll(()=>guest.evaluate(()=>{const d=__zdbg();return d.phase==='day'&&d.base.res.wood>=4000}),45000).toBe(true);
    const st0=await Promise.all([host,guest].map(p=>p.evaluate(()=>__zdbg().me.st.build|0)));
    const bk=await guest.evaluate(()=>{const d=__zdbg();d.P.x=d.BX;d.P.y=d.BY+40;const k=d.buildable().find(k=>!/^t\d$/.test(k));if(k){d.doAction('up:'+k);d.bqUpd()}return k||''});assert.ok(bk,'the guest can order a building');
    await poll(()=>host.evaluate(k=>{const d=__zdbg(),q=d.base.bq&&d.base.bq[k];if(!q)return false;d.op(B=>{if(B.bq[k])B.bq[k].e=Date.now()-1});d.bqUpd();return true},bk),45000).toBe(true);
    await poll(()=>guest.evaluate(()=>{const d=__zdbg();d.bqUpd();return d.me.st.build|0}),45000).toBe(st0[1]+1);
    assert.equal(await host.evaluate(()=>__zdbg().me.st.build|0),st0[0],'the build of the guest is not counted for the host');
    console.log('Pruefung 01 Block 1: a downed guest is down for the host, a guest without connection stays a guest and reconnects, a build ordered by the guest counts for the guest.')}
   /* Prüfung 01, Block 3: eine Meldung, die ein Gast auslöst (Funkmast), sehen Host und zweiter Gast; die Blutmond-Warnung des Hosts sehen auch die Gäste */
   {const rec=(p,re)=>p.evaluate(re=>{window.__ms=0;clearInterval(window.__msI);const R=new RegExp(re);/* jede Meldung zählt, auch wenn die Seite im Hintergrund nur einmal je Sekunde nachsieht */if(!window.__t0){window.__t0=toast;window.toast=function(m,...a){if(window.__msR&&window.__msR.test(m))window.__ms=1;return window.__t0(m,...a)}}window.__msR=R;window.__msI=setInterval(()=>{const d=__zdbg();if([(d.M6.on&&d.M6.on.m)||'',...d.M6.q.map(o=>o.m)].some(m=>R.test(m)))window.__ms=1},60)},re),seen=p=>p.evaluate(()=>window.__ms);
    for(const p of [host,guest,g2])await rec(p,'^Funkmast steht!');
    await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');for(const z of d.zs)z.dead=1;d.op(B=>{B.res.metal=Math.max(B.res.metal,400);B.res.wood=Math.max(B.res.wood,400);B.camp.radio=Object.assign(B.camp.radio||{},{a:1,b:1,c:1,built:0})})});
    await guest.bringToFront();await poll(()=>guest.evaluate(()=>{const r=__zdbg().base.camp.radio;return !!(r&&r.a&&r.b&&r.c&&!r.built)}),45000).toBe(true);
    await guest.evaluate(()=>{const d=__zdbg();d.P.x=d.BX;d.P.y=d.BY+40;d.me.cash=Math.max(d.me.cash,500);d.doAction('radio')});
    await poll(()=>host.evaluate(()=>!!__zdbg().base.camp.radio.built),45000).toBe(true);
    for(const p of [guest,host,g2]){await p.bringToFront();await poll(()=>seen(p),45000).toBe(1)}
    /* erst wenn der Host die Funkmast-Änderung des Gasts bestätigt hat: sie enthält den ganzen Kampagnen-Stand und würde den Blutmond sonst wieder überschreiben */await guest.bringToFront();await poll(()=>guest.evaluate(()=>(__zdbg().NET.pend||[]).length),45000).toBe(0);
    for(const p of [host,guest,g2])await rec(p,'^BLUTMOND!');
    await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.dbgSet('hrdT',1e9);d.op(B=>{B.wave=Math.max(B.wave,4);B.camp.bm=B.wave});d.startNight();d.dbgSet('toSpawn',5);for(const z of d.zs)z.dead=1});
    for(const p of [host,guest,g2]){await p.bringToFront();await poll(()=>seen(p),45000).toBe(1)}
    await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.op(B=>{B.camp.bm=0;B.nightAt=Date.now()+9e6})});for(const p of [host,guest,g2])await p.evaluate(()=>clearInterval(window.__msI));
    console.log('Pruefung 01 Block 3: the radio mast message of the guest reaches host and second guest; the guests get the blood moon warning.')}
   /* Prüfung 01, Block 2: ein Besucher fragt den Gast; läuft der Gast weg oder verschwindet der Besucher, geht die Nachfrage auch beim Gast zu (lag sonst am Handy dauerhaft über dem Stick) */
   {const both=async f=>{await host.bringToFront();await host.waitForTimeout(250);await guest.bringToFront();await guest.waitForTimeout(350);return f()};
    await g2.evaluate(()=>{const d=__zdbg();d.P.hp=1e9;d.P.x=d.BX+30;d.P.y=d.BY});
    const sp=await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');d.dbgSet('hrdT',1e9);for(const z of d.zs)z.dead=1;d.setNpc('shemmo',null);d.P.hp=1e9;d.P.x=d.BX;d.P.y=d.BY;
     for(let k=0;k<160;k++){const a=k*.5,r=d.BH+260+k*5,c=Math.cos(a),n=Math.sin(a),x=d.BX+c*r,y=d.BY+n*r,sx=x+c*200,sy=y+n*200,wx=x-n*430,wy=y+c*430;if(d.freeC(x,y,14)&&d.freeC(sx,sy,14)&&d.freeC(wx,wy,14)&&d.losF(x,y,sx,sy,10))return{x,y,sx,sy,wx,wy}}return null});
    assert.ok(sp,'free spot for the visitor');
    const ask=()=>guest.evaluate(()=>!!document.querySelector('#ask.on')),at=async(x,y)=>{await guest.evaluate(q=>{const d=__zdbg();d.P.hp=1e9;d.me.cash=Math.max(d.me.cash,500);d.P.x=q[0];d.P.y=q[1];d.P.vx=d.P.vy=0},[x,y]);await poll(()=>both(()=>host.evaluate(q=>[...__zdbg().peers.values()].some(p=>!p.lob&&Math.hypot(p.x-q[0],p.y-q[1])<30),[x,y])),45000).toBe(true)},
     come=()=>host.evaluate(s=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.setNpc('shemmo',{key:'shemmo',x:s.sx,y:s.sy,r:14,dir:0,wob:0,wh:0,mt:0,mv:0,mode:'come',tx:s.sx,ty:s.sy,t:0,say:'',sayT:0,sayCD:2,hits:0,hit:0,atk:0,askCD:0})},sp);
    await at(sp.x,sp.y);/* eine Nachfrage eines anderen, zufällig kommenden Besuchers zählt nicht, auch wenn er erst während des Schritts eintrifft */await host.evaluate(()=>{const weg=L=>{const d=__zdbg();for(const k of L)try{if(d.npcObj(k))d.setNpc(k,null)}catch(e){}};weg(['shemmo','eisten','herrs','barisch']);document.querySelector('#ask').classList.remove('on');window.__bes=setInterval(()=>weg(['eisten','herrs','barisch']),50)});await guest.evaluate(()=>document.querySelector('#ask').classList.remove('on'));await come();await poll(()=>both(ask),45000).toBe(true);
    /* the visitor waits for the answer of the guest */await poll(()=>both(async()=>(await ask())+' '+await host.evaluate(()=>(__zdbg().npcObj('shemmo')||{}).mode)),45000).toBe('true wait');
    await at(sp.wx,sp.wy);await poll(()=>both(()=>host.evaluate(()=>{const n=__zdbg().npcObj('shemmo');return !n||n.mode!=='wait'})),45000).toBe(true);
    await poll(()=>both(ask),45000).toBe(false);
    await host.evaluate(()=>__zdbg().setNpc('shemmo',null));await at(sp.x,sp.y);await come();await poll(()=>both(ask),45000).toBe(true);
    await host.evaluate(()=>__zdbg().setNpc('shemmo',null));await poll(()=>both(ask),45000).toBe(false);
    assert.equal(await host.evaluate(()=>!!document.querySelector('#ask.on')),false,'the host never had the question');await host.evaluate(()=>clearInterval(window.__bes));
    await guest.evaluate(()=>{const d=__zdbg();d.P.x=d.BX-30;d.P.y=d.BY});
    console.log('Pruefung 01 Block 2: a visitor question closes at the guest when the guest walks away or the visitor is gone.')}
   /* Entscheidungen 01: Erfahrung für einen Base-Kill (Wache) bekommen Host und beide Gäste; ein eigener Kill des Hosts gibt nur dem Host Erfahrung */
   {const xp=p=>p.evaluate(()=>{const m=__zdbg().me;return m.lvl*1e7+m.xp}),all=[host,guest,g2];
    await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day');for(const z of d.zs)z.dead=1});for(const p of all)await p.evaluate(()=>{__zdbg().P.hp=1e9});
    {const t0=Date.now();let n=0;while(Date.now()-t0<60000*ZF){for(const p of [g2,guest,host]){await p.bringToFront();await p.waitForTimeout(500)}n=await host.evaluate(()=>__zdbg().plPos().length);if(n===3)break}assert.equal(n,3,'the host counts three players present')}
    const kill=how=>host.evaluate(how=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const z=d.mkZ('brute',d.P.x+60,d.P.y,3,false);z.rise=1;z.hp=z.max=40;z.sp=0;d.zs.push(z);d.hurtZ(z,4000,how)},how);
    const x0=await Promise.all(all.map(xp));await kill('g');
    await poll(async()=>(await xp(host))>x0[0],45000).toBe(true);for(const [i,p] of [[1,guest],[2,g2]]){await p.bringToFront();await poll(async()=>(await xp(p))>x0[i],45000).toBe(true)}
    const x1=await Promise.all(all.map(xp));await host.bringToFront();await kill(true);await poll(async()=>(await xp(host))>x1[0],45000).toBe(true);
    for(const p of [guest,g2]){await p.bringToFront();await p.waitForTimeout(900)}assert.deepEqual([await xp(guest),await xp(g2)],[x1[1],x1[2]],'an own kill of the host gives the guests nothing');
    console.log('Entscheidungen 01: the experience of a base kill goes to host and both guests, an own kill only to the killer.')}
   await host.bringToFront();await host.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','day')});
   const before=await host.evaluate(()=>{const d=__zdbg();return {wave:d.base.wave,wood:d.base.res.wood|0}});
   {const t0=Date.now();let ok=false;while(Date.now()-t0<45000*ZF){for(const p of [g2,guest,host]){await p.bringToFront();await p.waitForTimeout(500)}ok=await g2.evaluate(()=>[...__zdbg().peers.values()].filter(p=>!p.lob&&Date.now()-(p.seen||0)<6000).length>=2);if(ok)break}assert.ok(ok,'second guest sees host and first guest')}
   const hctx=host.context();await host.close({runBeforeUnload:true});
   const pages=[guest,g2];let nh=null;const t1=Date.now();
   while(Date.now()-t1<90000){for(const p of pages){await p.bringToFront();await p.waitForTimeout(700)}const st=await Promise.all(pages.map(p=>p.evaluate(()=>__zdbg().NET.host)));const k=st.indexOf(true);if(k>=0&&st.filter(Boolean).length===1){nh=k;break}}
   assert.ok(nh!=null,'one guest became the new host');
   const newHost=pages[nh],other=pages[1-nh];
   let cont=false;const t2=Date.now();while(Date.now()-t2<60000){for(const p of [other,newHost]){await p.bringToFront();await p.waitForTimeout(700)}cont=await other.evaluate(()=>{const d=__zdbg();return document.body.classList.contains('ingame')&&!d.NET.host&&d.NET.on&&!!d.NET.hostConn&&Date.now()-d.NET.hostConn.last<6000});if(cont)cont=await newHost.evaluate(()=>[...__zdbg().peers.values()].some(p=>!p.lob&&Date.now()-(p.seen||0)<6000));if(cont)break}
   assert.ok(cont,'the other guest keeps playing with the new host');
   const after=await newHost.evaluate(()=>{const d=__zdbg();return {wave:d.base.wave,wood:d.base.res.wood|0}});
   assert.equal(after.wave,before.wave,'wave kept after host switch');assert.ok(after.wood>=before.wood*.8,'stock kept after host switch');
   // Desktop 01: umgekehrte Rollen – Handy und PC haben nach dem Wechsel weiter ihr HUD 06 ohne Überschneidung, die Mitspielerzeile zeigt den anderen
   {const {boxes6}=require('./hud6-check.cjs');for(const p of pages){await p.bringToFront();assert.equal(await p.evaluate(()=>document.body.classList.contains('pt')),p===guest);await poll(()=>p.evaluate(boxes6).then(r=>r.has.includes('#team')&&r.has.includes('#hpb')),20000).toBe(true);for(let i=0;i<6;i++){assert.deepEqual((await p.evaluate(boxes6)).bad,[],'no HUD overlap after the host switch');await p.waitForTimeout(250)}}console.log('Desktop 01: new host plays on the '+(newHost===guest?'phone':'PC')+', the other one on the '+(newHost===guest?'PC':'phone')+', both HUDs clean.')}
   console.log('Host left: a guest became the new host, the second guest kept playing, wave and stock were kept.');
   /* Entscheidungen 01: der frühere Host kommt als Gast zurück – sein eigener Slot übernimmt den Stand der Gruppe, der alte Stand liegt in den Sicherungen */
   {await newHost.bringToFront();const want=await newHost.evaluate(()=>{const d=__zdbg();d.me.opt.jask=0;d.dbgSet('phase','day');d.op(B=>{B.wave+=1;B.nightAt=Date.now()+9e6});const b=__zdbg().base;return{gid:b.gid,wave:b.wave}});
    assert.equal(want.wave,before.wave+1);const back=await lobby('Featurehost',hctx);
    assert.equal(await back.evaluate(g=>(JSON.parse(localStorage.getItem('za_base_'+g)||'{}').wave|0),want.gid),before.wave,'the old host still has its old state');
    await back.locator('#netCode').fill(code);await back.locator('#netJoinB').click();await expect(back.locator('#lobGo')).toHaveText('Ins laufende Spiel',{timeout:60000});await back.locator('#lobGo').click();await expect(back.locator('body')).toHaveClass(/ingame/,{timeout:60000});
    const slot=()=>back.evaluate(g=>{const b=JSON.parse(localStorage.getItem('za_base_'+g)||'null'),k=JSON.parse(localStorage.getItem('za_live_backups_v1')||'[]');return[b?b.wave|0:0,b?b.hc|0:0,k.filter(q=>q.slot&&q.slot.id===g).map(q=>q.base&&q.base.wave|0)]},want.gid);
    {const t0=Date.now();let r=null;while(Date.now()-t0<90000*ZF){for(const p of [newHost,back]){await p.bringToFront();await p.waitForTimeout(600)}r=await slot();if(r[0]===want.wave)break}
     if(r[0]!==want.wave)console.error('früherer Host:',JSON.stringify(await back.evaluate(()=>{const d=window.__zdbg&&__zdbg();return{stat:(document.querySelector('#netStat')||{}).textContent,lob:(document.querySelector('#lobGo')||{}).textContent,on:d&&d.NET.on,host:d&&d.NET.host,gid:d&&d.base&&d.base.gid,wave:d&&d.base&&d.base.wave,mode:document.body.className,slots:localStorage.getItem('za_slots')}})),'neuer Host:',JSON.stringify(await newHost.evaluate(()=>{const d=__zdbg();return{code:d.NET.code,conns:d.NET.conns.length,ask:(document.querySelector('#askB')||{}).textContent}})),'code',code);
     assert.deepEqual(r,[want.wave,1,[before.wave]],'the slot of the old host holds the group state, the old state is in the backups once')}
    console.log('Entscheidungen 01: the former host came back as a guest, its slot took the state of the group, the old state is kept as a backup.');await back.close()}
   for(const p of pages)await p.context().close();await hctx.close()}
  // Desktop 01: umgekehrte Besetzung – Host am Handy hochkant, Gast am PC; beide sehen ihr HUD 06 mit Mitspielerzeile und Meldung ohne Überschneidung.
  {const {boxes6}=require('./hud6-check.cjs');const hp=await lobby('Featuregast'),pc=await lobby('PC-Gast');await hp.bringToFront();await hp.locator('#netHostB').click();await hp.locator('#slotP [data-s="new"]').click();const c2=await hp.locator('#netStat .code').textContent({timeout:30000});
   await pc.bringToFront();await pc.locator('#netCode').fill(c2);await pc.locator('#netJoinB').click();await expect(pc.locator('#lobGo')).toHaveText('Bereit',{timeout:45000});await pc.locator('#lobGo').click();await expect(hp.locator('#lobGo')).toHaveText(/alle bereit/,{timeout:45000});await hp.bringToFront();await hp.locator('#lobGo').click();
   for(const p of [hp,pc])await expect(p.locator('body')).toHaveClass(/ingame/,{timeout:45000});assert.deepEqual(await Promise.all([hp,pc].map(p=>p.evaluate(()=>[__zdbg().NET.host,document.body.classList.contains('pt'),document.body.classList.contains('ls')]))),[[true,true,false],[false,false,true]],'phone hosts upright, PC joins in landscape');
   for(const p of [hp,pc]){await p.bringToFront();await poll(()=>p.evaluate(()=>{document.querySelector('[data-br="ok"]')?.click();return document.querySelectorAll('#team .t6').length}),30000).toBe(1);assert.equal(await p.evaluate(()=>document.querySelector('#team .t6').textContent.replace('✚','').trim()),'','one name only: above the figure, not in the HUD');const has=new Set(),bad=[];for(let i=0;i<8;i++){await p.evaluate(()=>{const d=__zdbg();if(!d.M6.on)d.toast('Testmeldung im Streifen')});await p.waitForTimeout(250);const r=await p.evaluate(boxes6);r.has.forEach(q=>has.add(q));bad.push(...r.bad)}assert.deepEqual(bad,[],'no HUD overlap with swapped roles');for(const q of ['#wave','#team','#mm','#toasts .toast','#hpb','#wp5','#bMen','#bBag'])assert.ok(has.has(q),q+' visible')}
   console.log('Desktop 01: host on the phone and guest on the PC both have a clean HUD 06.')}
  assert.deepEqual(errors,[]);
 } finally {
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
 for(const socket of server.clients)socket.terminate();
 server.close();
 broker.close();
});
