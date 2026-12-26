/* Port des lokalen Testservers: ZPORT erlaubt eine zweite Prüfung neben der laufenden Entwicklung *//* CI-Rechner sind rund viermal langsamer: dort nur längere Obergrenzen, gleiche Bedingungen */const ZF=process.env.CI?2.5:1;
const URL0='http://127.0.0.1:'+(process.env.ZPORT||8765)+'/';
const {test,expect}=require('@playwright/test');
// Statistik 01: echte Supabase-Aufrufe sind in Tests gesperrt (Abbruch = "nicht erreichbar"); das Spiel muss trotzdem normal laufen.
const STATRX=/supabase\.co|stat\.fake\.invalid/,statHits=[];
test.beforeEach(async({context})=>{await context.route(STATRX,r=>{statHits.push(r.request().url());return r.abort()})});
for(const mobile of [false,true])test('menu and save slot smoke '+(mobile?'mobile':'desktop'),async({browser})=>{
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile});
 await context.route(STATRX,r=>r.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(URL0,{waitUntil:'domcontentloaded'});
 await expect(page.locator('#help')).toHaveClass(/on/,{timeout:120000*ZF});
 await page.locator('#helpX').click();
 await expect(page.locator('#help')).not.toHaveClass(/on/);
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000*ZF});
 await page.locator('#goSolo').click({timeout:30000*ZF});
 await expect(page.locator('#slotP')).toBeVisible();
 await expect(page.getByRole('button',{name:'Spielstand importieren'})).toBeVisible();
 await page.locator('#slotP [data-s="x"]').click();
 await expect(page.locator('#goSolo')).toBeVisible();
 await expect(page.locator('#rot')).toBeHidden();
 expect(errors).toEqual([]);
 await context.close();
});

test('portable save import export and reload',async({page})=>{
 await page.addInitScript(()=>{window.__STAT={url:'https://stat.fake.invalid'}});/* keepalive-Anfragen beim Schließen umgehen das Routing: nie die echte Adresse */
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(URL0,{waitUntil:'domcontentloaded'});
 await expect(page.locator('#help')).toHaveClass(/on/,{timeout:120000*ZF});
 await page.locator('#helpX').click();
 await expect(page.locator('#help')).not.toHaveClass(/on/);
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000*ZF});
 await page.locator('#goSolo').click();
 const payload={format:'zombie-moabit-save',version:1,slot:{mode:'solo'},base:{res:{wood:42},wave:7},me:{lvl:3,inv:[{id:'s1',k:'w',b:'knife'}]},story:'1'};
 const importSave=async data=>{
  const chooser=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Spielstand importieren'}).click();
  await (await chooser).setFiles({name:'save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 };
 const rejectedImport=async(data,message)=>{
  const dialog=page.waitForEvent('dialog').then(async alert=>{
   const text=alert.message();
   await alert.accept();
   return text;
  });
  await importSave(data);
  expect(await dialog).toContain(message);
 };
 await rejectedImport({...payload,me:{...payload.me,sk:null}},'Ungültige Fertigkeiten im Spielstand');
 const saveData=()=>page.evaluate(()=>Object.fromEntries(
  Object.keys(localStorage).filter(key=>/^za_(slots$|base_|me_|story_)/.test(key))
   .map(key=>[key,localStorage.getItem(key)])
 ));
 const before=await saveData();
 await page.evaluate(()=>{
  const setItem=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(this===localStorage&&key.startsWith('za_me_')){
    Storage.prototype.setItem=setItem;
    throw new DOMException('Test quota error','QuotaExceededError');
   }
   return setItem.call(this,key,value);
  };
 });
 await rejectedImport(payload,'Speichern fehlgeschlagen');
 expect(await saveData()).toEqual(before);
 await importSave(payload);
 await expect(page.locator('#slotP .slotb').filter({hasText:'Welle 7'})).toBeVisible();
 await page.locator('#slotP [data-s="x"]').click();
 await expect(page.locator('#goSolo')).toBeVisible();
 await page.locator('#goSolo').click();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:/Export · Welle 7/}).click();
 const d=await download;const data=JSON.parse(require('node:fs').readFileSync(await d.path(),'utf8'));
 expect(data.base.res.wood).toBe(42);expect(data.me.lvl).toBe(3);
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000*ZF});
 await page.locator('#goSolo').click();
 await expect(page.locator('#slotP .slotb').filter({hasText:'Welle 7'})).toBeVisible();
 await page.locator('#slotP .slotb').filter({hasText:'Welle 7'}).click();
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
 await expect(page.locator('#hpT')).toContainText('100');
 // Statistik: Sitzungsmeldung geht raus, Supabase ist nicht erreichbar – keine Fehlermeldung, Spiel läuft weiter.
 await expect.poll(()=>statHits.some(u=>u.startsWith('https://stat.fake.invalid/rest/v1/rpc/stat_ping')),{timeout:15000*ZF}).toBe(true);
 await expect(page.locator('body')).toHaveClass(/ingame/);
 await expect(page.locator('#toasts').filter({hasText:/supabase|statistik/i})).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('native save and legacy migration survive an offline reload',async({page,context})=>{
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  if(sessionStorage.getItem('legacy-fixture'))return;
  sessionStorage.setItem('legacy-fixture','1');
  localStorage.setItem('za_help','1');
  localStorage.setItem('za_base_solo',JSON.stringify({res:{wood:39},wave:4}));
  localStorage.setItem('za_me',JSON.stringify({lvl:3}));
 });
 const url=URL0;
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000*ZF});
 const legacy=page.locator('#slotP .slotb').filter({hasText:'Welle 4'});
 await expect(legacy).toBeVisible();
 await page.locator('#slotP [data-s="new"]').click();
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
 const slotId=await page.evaluate(()=>JSON.parse(localStorage.getItem('za_slots')).find(s=>!s.old).id);
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller)),{timeout:30000*ZF}).toBe(true);
 await context.setOffline(true);
 const offlineResponse=await page.reload({waitUntil:'domcontentloaded'});
 expect(offlineResponse?.fromServiceWorker()).toBe(true);
 await page.locator('#goSolo').click({timeout:120000*ZF});
 await expect(legacy).toBeVisible();
 await page.locator('#slotP .slotb').filter({hasText:'Welle 1'}).click();
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
 await expect(page.locator('#lv')).toHaveText('Lv 1');
 expect(await page.evaluate(id=>JSON.parse(localStorage.getItem('za_base_'+id)).gid,slotId)).toBe(slotId);
 expect(errors).toEqual([]);
});

test('a stale slot menu asks before replacement and preserves a deleted save in its backup',async({page,context})=>{
 const url=URL0;
 await page.addInitScript(()=>{
  localStorage.setItem('za_help','1');
  localStorage.setItem('za_slots',JSON.stringify([{id:'first',mode:'solo',wave:4,lvl:3,t:1}]));
  localStorage.setItem('za_base_first',JSON.stringify({res:{wood:39},wave:4}));
  localStorage.setItem('za_me_first',JSON.stringify({lvl:3}));
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000*ZF});
 await expect(page.locator('#slotP .slotr')).toHaveCount(1);

 const otherTab=await context.newPage();
 await otherTab.goto(url+'sw.js');
 await otherTab.evaluate(()=>{
  const slots=JSON.parse(localStorage.getItem('za_slots'));
  slots.push({id:'other',mode:'solo',wave:2,lvl:1,t:2});
  localStorage.setItem('za_base_other',JSON.stringify({res:{wood:13},wave:2}));
  localStorage.setItem('za_slots',JSON.stringify(slots));
 });
 await otherTab.close();

 const confirmation=page.waitForEvent('dialog',{timeout:15000*ZF}).then(async dialog=>{
  const message=dialog.message();
  await dialog.dismiss();
  return message;
 });
 await page.locator('#slotP [data-s="new"]').click();
 expect(await confirmation).toContain('älteste Spielstand');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('za_slots')).map(s=>s.id))).toEqual(['first','other']);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('za_base_first')).res.wood)).toBe(39);
 await expect(page.locator('body')).not.toHaveClass(/ingame/);
 await expect(page.locator('#slotP .slotr')).toHaveCount(2);
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('[data-s="del:first"]').click();
 await expect(page.locator('#slotP .slotr')).toHaveCount(1);
 await page.getByRole('button',{name:/Sicherung wiederherstellen/}).click();
 await page.locator('#slotP .slotb').filter({hasText:'Welle 4'}).click();
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
 await expect(page.locator('#lv')).toHaveText('Lv 3');
});

test('only one tab can play the same solo save at a time',async({page,context})=>{
 const viewport={width:800,height:500};
 await page.setViewportSize(viewport);
 const url=URL0;
 await page.addInitScript(()=>{
  localStorage.setItem('za_help','1');
  localStorage.setItem('za_devopt',JSON.stringify({q:0}));
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000*ZF});
 await page.locator('#slotP [data-s="new"]').click();
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
 const activeId=await page.evaluate(()=>JSON.parse(localStorage.getItem('za_slots'))[0].id);
 const second=await context.newPage();
 await second.setViewportSize(viewport);
 const errors=[];
 second.on('pageerror',error=>errors.push(error.message));
 await second.goto(url,{waitUntil:'domcontentloaded'});
 await second.locator('#goSolo').click({timeout:120000*ZF});
 const saved=second.locator('#slotP .slotb[data-s="'+activeId+'"]');
 const acceptDialog=async()=>{
  const dialog=await second.waitForEvent('dialog');
  const message=dialog.message();
  await dialog.accept();
  return message;
 };
 const blocked=acceptDialog();
 await saved.click();
 expect(await blocked).toContain('in einem anderen Tab geöffnet');
 await expect(second.locator('body')).not.toHaveClass(/ingame/);

 for(const selector of ['[data-s="del:'+activeId+'"]','[data-s="new"]']){
  if(selector==='[data-s="new"]'){
   await second.evaluate(()=>{
    const slots=JSON.parse(localStorage.getItem('za_slots'));
    slots.push({id:'recent',mode:'solo',wave:2,lvl:1,t:Date.now()+60000});
    localStorage.setItem('za_slots',JSON.stringify(slots));
   });
  }
  const dialogs=[];
  const onDialog=async dialog=>{dialogs.push(dialog.message());await dialog.accept()};
  second.on('dialog',onDialog);
  await second.locator('#slotP '+selector).click();
  await expect.poll(()=>dialogs.length).toBe(2);
  expect(dialogs[1]).toContain('in einem anderen Tab geöffnet');
  second.off('dialog',onDialog);
  await expect.poll(()=>second.evaluate(()=>!document.querySelector('#slotP')._slotBusy),{timeout:30000*ZF}).toBe(true);
  await expect(saved).toBeVisible();
  expect(await second.evaluate(id=>localStorage.getItem('za_base_'+id)!==null,activeId)).toBe(true);
 }
 await page.close();
 await saved.click();
 await expect(second.locator('body')).toHaveClass(/ingame/,{timeout:30000*ZF});
 expect(errors).toEqual([]);
});

test('the game starts even when the web font host never answers',async({browser})=>{
 const context=await browser.newContext();
 await context.route(/fonts\.(googleapis|gstatic)\.com/,()=>{});
 await context.route(STATRX,r=>r.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(URL0,{waitUntil:'domcontentloaded',timeout:60000*ZF});
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:60000*ZF});
 expect(errors).toEqual([]);
 await context.close();
});

test('houses keep their shape after the streets were widened, stand on paved ground and cannot be walked through',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('za_dbg','1'));
 await page.goto(URL0,{waitUntil:'domcontentloaded'});
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000*ZF});
 const r=await page.evaluate(()=>{const M=__zdbg().MAP,O=window.__MAP;
  const mw=p=>{let best=1e9;const n=p.length/2;for(let i=0;i<n;i++){const ax=p[2*i],ay=p[2*i+1],bx=p[(2*i+2)%p.length],by=p[(2*i+3)%p.length],L=Math.hypot(bx-ax,by-ay);if(L<1)continue;const nx=-(by-ay)/L,ny=(bx-ax)/L;let lo=1e9,hi=-1e9;for(let k=0;k<n;k++){const v=p[2*k]*nx+p[2*k+1]*ny;lo=Math.min(lo,v);hi=Math.max(hi,v)}best=Math.min(best,hi-lo)}return best};
  const ar=p=>{let s=0;const n=p.length/2;for(let i=0;i<n;i++){const j=(i+1)%n;s+=p[2*i]*p[2*j+1]-p[2*j]*p[2*i+1]}return Math.abs(s/2)};
  const pin=(x,y,p)=>{let c=false;for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){const yi=p[i+1],yj=p[j+1];if((yi>y)!==(yj>y)&&x<(p[j]-p[i])*(y-yi)/(yj-yi)+p[i])c=!c}return c};
  let a0=0,a1=0,squashed=0;M.b.forEach((q,i)=>{if(!q.p)return;const o=O.b[i].p.map(v=>v*1.35);a0+=ar(o);a1+=ar(q.p);if(mw(q.p)<.6*mw(o))squashed++});
  const B=M.b.filter(q=>q.p),inside=k=>(M[k]||[]).filter(t=>B.some(q=>pin(t[0],t[1],q.p))).length;
  let walk=0;const d=__zdbg();for(const b of d.blds){if(b.ent)continue;let n=0,f=0;for(let x=b.x+3;x<b.x+b.w-3;x+=4)for(let y=b.y+3;y<b.y+b.h-3;y+=4){if(!pin(x,y,b.p))continue;n++;if(d.freeC(x,y,1))f++}if(n&&f/n>.1)walk++}
  return{area:a1/a0,squashed,trees:inside('trees'),bushes:inside('bushes'),walk}});
 expect(r.area).toBeGreaterThan(.93);
 expect(r.squashed).toBeLessThanOrEqual(3);
 expect(r.trees).toBe(0);
 expect(r.bushes).toBe(0);
 expect(r.walk).toBeLessThanOrEqual(5);
});
test('a night wave reaches the base: no zombie stays stuck behind dumpsters or obstacles',async({page})=>{
 test.setTimeout(330000*ZF);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.__vtOff=1;localStorage.setItem('za_help','1');localStorage.setItem('za_setup','1');localStorage.setItem('za_dbg','1')});
 await page.goto(URL0,{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000*ZF});await page.locator('#slotP [data-s="new"]').click({timeout:30000*ZF});
 await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:60000*ZF});await page.waitForTimeout(1500);
 // Zombies 06: Welle direkt hinter Müllcontainern (von der Base aus gesehen) und ringsum verteilt; Mauer und Kern unzerstörbar
 const n=await page.evaluate(()=>{const d=__zdbg();d.P.hp=1e9;for(const z of d.zs)z.dead=1;d.dbgSet('toSpawn',0);d.dbgSet('phase','night');d.dbgSet('coreHp',1e9);d.dbgSet('wallHp',1e9);
  const W=d.world(),ok=(x,y)=>d.freeC(x,y,10),add=(x,y)=>{const z=d.mkZ('walker',x,y,1,true);z.rise=1;d.zs.push(z)};
  const ds=W.dumps.filter(o=>{const c=Math.max(Math.abs(o.x-d.BX),Math.abs(o.y-d.BY));return c>d.BH+150&&c<1500}).sort((a,b)=>Math.hypot(a.x-d.BX,a.y-d.BY)-Math.hypot(b.x-d.BX,b.y-d.BY));
  for(const o of ds.slice(0,16)){const a=Math.atan2(o.y-d.BY,o.x-d.BX),x=o.x+Math.cos(a)*24,y=o.y+Math.sin(a)*24;if(ok(x,y))add(x,y)}
  for(let k=0;k<12;k++)for(let R=1200;R>500;R-=50){const a=k/12*6.283,x=d.BX+Math.cos(a)*R,y=d.BY+Math.sin(a)*R;if(ok(x,y)){add(x,y);break}}
  window.__wz=d.zs.filter(z=>z.w&&!z.dead);return window.__wz.length});
 expect(n).toBeGreaterThan(12);
 // Auf langsamen Rechnern (parallele Tests) läuft die Simulation langsamer: Maßstab ist Fortschritt, nicht feste Zeit.
 // Festhängend = noch über 120 von der Mauer entfernt und in 30 s weniger als 40 vom Fleck gekommen (auch Hin-und-her-Pendeln).
 // Umwege um Häuser zählen als Fortschritt; außer Sicht umgesetzte Zombies ebenso.
 const hist=new Map(),stalled=new Set();let left=[];const t0=Date.now();
 while(Date.now()-t0<200000){await page.waitForTimeout(5000);
  /* Maß ist die Spielzeit (gt): Auf CI-Rechnern mit wenigen Bildern je Sekunde vergehen in 30 s Echtzeit nur wenige Spielsekunden. */
  const [gnow,st]=await page.evaluate(()=>{const d=__zdbg();return [d.gt*1000,window.__wz.map((z,i)=>[i,z.dead||!d.zs.includes(z)?-1:Math.max(Math.abs(z.x-d.BX),Math.abs(z.y-d.BY))-d.BH-z.r,Math.round(z.x),Math.round(z.y)])]});
  left=st.filter(q=>q[1]>=120);const now=gnow;
  for(const [i,c,x,y] of left){const h=hist.get(i)||[];h.push([now,x,y]);hist.set(i,h);const o=h.find(q=>now-q[0]>=30000&&now-q[0]<36000);if(o&&Math.hypot(x-o[1],y-o[2])<40)stalled.add(x+','+y)}
  if(!left.length||stalled.size)break}
 expect([...stalled]).toEqual([]);
 expect(errors).toEqual([]);
});
test('Herr S. only names houses whose main crate is still full; a full shelf does not count',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.__vtOff=1;localStorage.setItem('za_help','1');localStorage.setItem('za_setup','1');localStorage.setItem('za_dbg','1')});
 await page.goto(URL0,{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000*ZF});await page.locator('#slotP [data-s="new"]').click({timeout:30000*ZF});
 await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:60000*ZF});await page.waitForTimeout(1000);
 const r=await page.evaluate(()=>{const d=__zdbg(),W=d.world();
  // Standort mit mehreren betretbaren Häusern in Reichweite
  const hs=W.blds.filter(b=>b.loot&&b.ent&&b.crate);let n=null;for(const b of hs){const near=hs.filter(c=>{const q=dist2(b,c);return q>200&&q<1100}).length;if(near>=3){n={key:'herrs',x:b.cx,y:b.cy};break}}
  function dist2(a,c){const ax=a.door?a.door[0]:a.cx,ay=a.door?a.door[1]:a.cy,cx=c.door?c.door[0]:c.cx,cy=c.door?c.door[1]:c.cy;return Math.hypot(ax-cx,ay-cy)}
  if(!n)return {skip:1};const t1=d.herrsTip(n);if(!t1)return {none:1};const m1=d.herrsMain(t1);
  t1.crate.cd=300;t1.cd=0;const t2=d.herrsTip(n),m2=t2?d.herrsMain(t2):null;
  // alle Hauptkisten geplündert -> nichts nennen (bestehender Spruch)
  for(const b of hs)if(b.crate)b.crate.cd=300;const t3=d.herrsTip(n);
  return {t1:t1.id,main1:m1,t2:t2?t2.id:null,main2:m2,t3:t3?t3.id:null,say:n.say||''}});
 expect(r.skip).toBeUndefined();expect(r.none).toBeUndefined();
 expect(r.main1).toBe(true);expect(r.t2).not.toBe(r.t1);if(r.t2)expect(r.main2).toBe(true);
 expect(r.t3).toBeNull();
 expect(errors).toEqual([]);
});

// Hochformat 01 / Ein-Daumen 01: Handy hochkant, ein echter Finger (CDP-Touch).
/* Die Geschichte öffnet sich bei jedem neuen Spiel kurz nach dem Start, auf langsamen Rechnern auch erst nach vielen Sekunden. Übersehen läge sie mitten im Test über dem Spiel und finge die Klicks ab – deshalb abwarten und wegtippen */
async function storyWeg(page){await page.waitForTimeout(2500);await page.locator('#stOk').waitFor({state:'visible',timeout:20000*ZF}).catch(()=>{});if(await page.locator('#stOk').isVisible())await page.locator('#stOk').click()}
async function phoneGame(browser,viewport,pc){
 const context=await browser.newContext(pc?{viewport}:{viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1});await context.route(STATRX,r=>r.abort());
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.__vtOff=1;localStorage.setItem('za_help','1');localStorage.setItem('za_setup','1');localStorage.setItem('za_dbg','1')});if(pc)/* HUD und Bedienung, nicht Grafik: niedrige Stufe, damit die Spielzeit ohne Grafikkarte vorankommt */await page.addInitScript(()=>{if(!localStorage.getItem('za_devopt'))localStorage.setItem('za_devopt','{"q":0}')});
 await page.goto(URL0,{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000*ZF});await page.locator('#slotP [data-s="new"]').click({timeout:30000*ZF});
 await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:60000*ZF});await storyWeg(page);
 const cdp=await context.newCDPSession(page),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
 return {context,page,errors,touch,cdp}}
const clean=page=>page.evaluate(()=>{const d=__zdbg();d.dbgSet('hrdT',1e9);for(const z of d.zs)z.dead=1;d.P.hp=d.S().maxHp;return d.zs.length});
test('phones play upright: HUD keeps the joystick half free on three sizes, menus fit, landscape asks to turn, tablets may do both',async({browser})=>{
 test.setTimeout(300000*ZF);
 const g=await phoneGame(browser,{width:360,height:640}),{page}=g;
 for(const [w,h] of [[360,640],[390,844],[430,932]]){
  await page.setViewportSize({width:w,height:h});await page.waitForTimeout(1200);
  await expect(page.locator('#rot')).toBeHidden();
  const r=await page.evaluate(()=>{const H=innerHeight,W=innerWidth,R=id=>{const e=document.querySelector(id);if(!e||getComputedStyle(e).display==='none')return null;const b=e.getBoundingClientRect();return b.width?[b.left,b.top,b.right,b.bottom]:null};
   const vit=R('#vit'),out=[],top={},stick=R('#stick');for(const id of ['#wave','#mm','#goalT','#lcol','#vit','#bMen','#bBag']){const b=R(id);if(!b)continue;if(b[0]<-1||b[2]>W+1||b[1]<-1||b[3]>H+1)out.push(id);if(!['#vit','#bMen','#bBag'].includes(id))top[id]=b[3]}
   const ov=(a,b)=>a&&b&&a[0]<b[2]-1&&b[0]<a[2]-1&&a[1]<b[3]-1&&b[1]<a[3]-1;
   return{out,low:Object.entries(top).filter(q=>q[1]>H/2).map(q=>q[0]),btns:R('#btns'),clash:[['#mm','#wave'],['#mm','#goalT'],['#wave','#goalT'],['#vit','#bMen'],['#vit','#bBag'],['#mm','#lcol']].filter(([a,b])=>ov(R(a),R(b))).map(q=>q.join()),gone:['#bSet','#qW','#qE','#qM','#bJump','#bBetter','#tmc','#quest','#shb','#res','#alB'].filter(R),wave:document.querySelector('#wave').textContent,round:getComputedStyle(document.querySelector('#mm')).borderRadius,stick:[stick[0],stick[2]-W,Math.round(stick[1]-H/2)],free:vit[1]-H/2,hit:document.elementFromPoint(W/2,H*.7).id}});
  expect(r.out).toEqual([]);expect(r.low).toEqual([]);expect(r.clash).toEqual([]);expect(r.btns).toBe(null);
  // HUD 06: alte Knöpfe und feste Rohstoffleiste weg, Welle mit Zeit, runde Minikarte
  expect(r.gone).toEqual([]);expect(r.wave).toMatch(/^WELLE \d+\/25· (\d+:\d\d|Ruhe)$/);expect(r.round).toBe('50%');
  expect(r.stick).toEqual([0,0,0]);expect(r.hit).toBe('stick');expect(r.free).toBeGreaterThan(180);
  // Fenster: volle Breite, nichts ragt seitlich heraus, Reiter und Knöpfe groß genug
  await page.evaluate(()=>document.querySelector('#bMen').click());await page.waitForTimeout(500);
  for(const t of ['char','inv','skill','base','goal']){await page.evaluate(k=>document.querySelector(`#tabs [data-t="${k}"]`).click(),t);await page.waitForTimeout(120);
   const m=await page.evaluate(()=>{const b=document.querySelector('#body'),s=document.querySelector('#sheet').getBoundingClientRect();return{wide:b.scrollWidth-b.clientWidth,top:s.top,scroll:getComputedStyle(b).overflowY,small:[...document.querySelectorAll('#tabs button,#body .btn,#closeX')].filter(e=>{const r=e.getBoundingClientRect();return r.height>0&&r.height<40}).map(e=>e.className+':'+e.textContent.slice(0,20))}});
   expect(m.wide,t+' '+w).toBeLessThanOrEqual(1);expect(m.top).toBeGreaterThanOrEqual(0);expect(m.scroll).toBe('auto');expect(m.small,t).toEqual([])}
  // Zahnrad sitzt im Menü, Zurück führt wieder zu den Reitern; Rucksack-Knopf und Ziel-Chip öffnen ihre Listen
  await page.locator('#tabs [data-t="opt"]').click();await expect(page.locator('#tabs .sttl')).toHaveText('Einstellungen');await expect(page.locator('#body [data-o="camDist"],#body [data-o="sens"]')).toHaveCount(0);
  await page.locator('#tabs .gr5').click();await expect(page.locator('#tabs [data-t="char"]')).toBeVisible();
  await page.evaluate(()=>document.querySelector('#closeX').click());await page.waitForTimeout(400);
  await page.locator('#bBag').click();await expect(page.locator('#tabs .on')).toHaveAttribute('data-t','inv');await expect(page.locator('#body .res5')).toContainText('Lager');await page.evaluate(()=>document.querySelector('#closeX').click());await page.waitForTimeout(400);
  await page.locator('#goalT').click();await expect(page.locator('#tabs .on')).toHaveAttribute('data-t','goal');await page.evaluate(()=>document.querySelector('#closeX').click());await page.waitForTimeout(400)}
 await page.setViewportSize({width:844,height:390});await expect(page.locator('#rot')).toBeVisible();await expect(page.locator('#rot')).toContainText('Handy hochkant halten');
 expect(g.errors).toEqual([]);await g.context.close();
 const t=await browser.newContext({viewport:{width:820,height:1180},isMobile:true,hasTouch:true});await t.route(STATRX,r=>r.abort());const tp=await t.newPage();await tp.goto(URL0,{waitUntil:'domcontentloaded'});
 await expect(tp.locator('body')).toHaveClass(/\bpt\b/,{timeout:60000*ZF});await expect(tp.locator('#rot')).toBeHidden();
 await tp.setViewportSize({width:1180,height:820});await expect(tp.locator('body')).not.toHaveClass(/\bpt\b/);await expect(tp.locator('#rot')).toBeHidden();await t.close();
});
for(const [W,H] of [[390,844],[360,640],[430,932]])test('camera phone '+W+': with the follow option off it never turns by itself, eight directions and turning round at once, swiping in the upper half turns it, double tap is north, houses in front are cut open',async({browser})=>{
 test.setTimeout(300000*ZF);
 {const first=W===390,g=await phoneGame(browser,{width:W,height:H}),{page,touch}=g,X=W/2,Y=Math.round(H*.76);
 const o=await page.evaluate(()=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),aloot:0,cama:0};setInterval(()=>{for(const z of d.zs)if(!z.keep)z.dead=1;d.P.hp=1e6},40);for(let r=d.BH+220;r<1500;r+=30)for(let q=0;q<48;q++){const x=d.BX+Math.cos(q*.1309)*r,y=d.BY+Math.sin(q*.1309)*r;let ok=true;for(let a=0;a<12&&ok;a++)for(let k=20;k<=140&&ok;k+=20)if(!d.freeC(x+Math.cos(a*.5236)*k,y+Math.sin(a*.5236)*k,14)||d.dynC(x+Math.cos(a*.5236)*k,y+Math.sin(a*.5236)*k,14))ok=false;if(ok)return[x,y]}return null});expect(o).not.toBe(null);
 /* je Bild: Lage der Figur im Bild und Blickrichtung der Kamera */
 await page.evaluate(()=>{window.__f=[];/* gemessen wird jedes gezeichnete Bild, direkt nach dem Zeichnen (Kühl 01: das Spiel zeichnet nicht mehr in jedem Bildtakt) */const R=__zdbg().R3,o=R.render;R.render=function(s,c){o.call(R,s,c);const d=__zdbg();if(c!==d.cam3)return;const a=d.proj3(d.P.x,18,d.P.y),e=c.matrixWorld.elements;__f.push([a[0]/innerWidth,a[1]/innerHeight,-e[8],-e[9],-e[10]])}});
 const put=()=>page.evaluate(o=>{const d=__zdbg();d.P.x=o[0];d.P.y=o[1];d.P.vx=d.P.vy=0},o);
 await put();await page.waitForTimeout(1500);await page.evaluate(()=>{__f.length=0});
 const walk=async(L,a)=>{for(const [sx,sy] of L){const dx=sx*Math.cos(a)-sy*Math.sin(a),dy=sx*Math.sin(a)+sy*Math.cos(a);await put();await touch('touchStart',X,Y);await touch('touchMove',X+sx*45,Y+sy*45);await expect.poll(()=>page.evaluate(o=>Math.hypot(__zdbg().P.x-o[0],__zdbg().P.y-o[1]),o),{intervals:[40]}).toBeGreaterThan(40);
  const r=await page.evaluate(o=>{const d=__zdbg();return[d.P.x-o[0],d.P.y-o[1],d.P.dir]},o);await touch('touchEnd');const L=Math.hypot(r[0],r[1]);expect((r[0]*dx+r[1]*dy)/L/Math.hypot(dx,dy),'runs where the stick points').toBeGreaterThan(.97);expect(Math.cos(r[2]-Math.atan2(dy,dx))).toBeGreaterThan(.97)}};
 const D8=[[0,-1],[.7,-.7],[1,0],[.7,.7],[0,1],[-.7,.7],[-1,0],[-.7,-.7]];await walk(first?D8:D8.filter((_,i)=>i%2===0),0);
 expect(await page.evaluate(()=>__f.length),'pictures measured').toBeGreaterThan(20);const f=await page.evaluate(()=>[0,1,2,3,4].map(k=>[Math.min(...__f.map(f=>f[k])),Math.max(...__f.map(f=>f[k]))]));
 expect(Math.max(Math.abs(f[2][0]),Math.abs(f[2][1])),'no sideways turn').toBeLessThan(.001);expect(f[4][1],'looks north').toBeLessThan(-.7);const pit=Math.asin(-f[3][0]);expect(pit).toBeGreaterThan(.55);expect(pit).toBeLessThan(.65);expect(f[3][1]-f[3][0],'same tilt all the time').toBeLessThan(.001);
 expect(f[0][0]).toBeGreaterThan(.3);expect(f[0][1]).toBeLessThan(.7);expect(f[1][0]).toBeGreaterThan(.38);expect(f[1][1]).toBeLessThan(.72);
 // sofort umdrehen: nach dem Richtungswechsel zeigt die Figur in höchstens 0,2 s Spielzeit zurück
 await put();const tn=await page.evaluate(async()=>{const d=__zdbg(),w=c=>new Promise(r=>{const q=()=>c()?r():requestAnimationFrame(q);q()});d.inp.my=0;d.inp.mx=1;await w(()=>Math.cos(__zdbg().P.dir)>.98);const t=__zdbg().gt;d.inp.mx=-1;await w(()=>Math.cos(__zdbg().P.dir)<-.8);const r=__zdbg().gt-t;d.inp.mx=0;return r});expect(tn).toBeLessThan(.21);
 // Wischen in der oberen Hälfte: 90° nach rechts, die Kamera bleibt so stehen, der Stick gilt weiter für das Bild
 const yaw=()=>page.evaluate(()=>{const a=__zdbg().camS.yaw+Math.PI/2;return Math.atan2(Math.sin(a),Math.cos(a))}),per=await page.evaluate(()=>2.6/Math.min(innerWidth,520));
 const swipe=async(rad,y)=>{const n=Math.round(rad/per),k=Math.sign(n),x0=k>0?30:W-30;await touch('touchStart',x0,y);await touch('touchMove',x0+k*12,y);for(let i=1;i<=8;i++)await touch('touchMove',x0+k*12+n*i/8,y);await page.waitForTimeout(160);await touch('touchEnd')};
 await swipe(Math.PI/2,Math.round(H*.33));await page.waitForTimeout(300);let y0=await yaw();expect(y0,'swipe right turns right').toBeGreaterThan(1.4);expect(y0).toBeLessThan(1.75);
 await walk(first?D8:D8.filter((_,i)=>i%2===0),y0);expect(Math.abs(await yaw()-y0),'running never turns the camera').toBeLessThan(.001);
 // zwei Finger: laufen und dabei drehen
 {const two=(type,p)=>g.cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p.map(([x,y,id])=>({x,y,id}))}),yy=Math.round(H*.33);await put();await two('touchStart',[[X,Y,1]]);await two('touchMove',[[X,Y-45,1]]);await two('touchStart',[[X,Y-45,1],[W-40,yy,2]]);for(let i=1;i<=6;i++)await two('touchMove',[[X,Y-45,1],[W-40-i*20,yy,2]]);const q=await page.evaluate(()=>[Math.hypot(__zdbg().inp.mx,__zdbg().inp.my),__zdbg().camS.drag]);expect(q[0]).toBeGreaterThan(.5);expect(q[1]).toBe(1);await page.waitForTimeout(150);await two('touchEnd',[]);expect(await yaw()).toBeLessThan(y0-.3)}
 // Tipp auf Ziel-Chip und Karte bleibt ein Tipp, auch mit etwas Wackeln; danach steht die Kamera noch gleich
 await page.waitForTimeout(400);y0=await yaw();{const b=await page.locator('#goalT').boundingBox();await touch('touchStart',b.x+20,b.y+b.height/2);await touch('touchEnd');await expect(page.locator('#sheet')).toHaveClass(/open/);await page.evaluate(()=>closeAll());const c=await page.locator('#mm').boundingBox();await touch('touchStart',c.x+20,c.y+20);await touch('touchMove',c.x-60,c.y+30);await touch('touchEnd');await page.waitForTimeout(250);await page.evaluate(()=>{const e=document.querySelector('#bigmap');if(e&&e.classList.contains('on'))document.querySelector('#bmX')?.click()});expect(Math.abs(await yaw()-y0)).toBeLessThan(.001)}
 // Doppeltipp auf freie Fläche: zurück auf Norden
 const free=await page.evaluate(([W,H])=>{for(let y=H*.2;y<H*.45;y+=12)for(let x=W*.15;x<W*.85;x+=12)if(document.elementFromPoint(x,y).id==='look'&&!__zdbg().tapCands(x,y).length)return[x,y];return null},[W,H]);expect(free).not.toBe(null);
 /* ohne auf jedes Bild zu warten: bei Software-Darstellung lägen die Tipps sonst über eine halbe Sekunde auseinander */await Promise.all(['touchStart','touchEnd','touchStart','touchEnd'].map(t=>touch(t,free[0],free[1])));await expect.poll(async()=>Math.abs(await yaw()),{timeout:20000*ZF}).toBeLessThan(.0001);
 expect(await page.evaluate(()=>[__zdbg().cam3.matrixWorld.elements[8]<.001,document.querySelector('#mm').style.transform])).toEqual([true,'']);
 if(!first){await page.screenshot({path:test.info().outputPath(`kamera-${W}.png`)});expect(g.errors).toEqual([]);await g.context.close();return}
 // Zombie südlich außerhalb des Bildes: Pfeil unten; im Bild: keiner
 const zom=k=>page.evaluate(k=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const z=d.mkZ('walker',d.P.x,d.P.y+k,1,false);z.rise=1;z.sp=0;z.keep=1;d.zs.push(z)},k);
 await zom(200);await expect.poll(()=>page.evaluate(()=>__zdbg().dangerB)).toBe(1);await zom(-120);await expect.poll(()=>page.evaluate(()=>__zdbg().dangerN)).toBe(0);await page.evaluate(()=>{for(const z of __zdbg().zs){z.keep=0;z.dead=1}});
 // Haus südlich der Figur: das Sichtloch öffnet sich, Wände mit Lochschalter; auf freier Fläche bleibt es klein
 expect(await page.evaluate(()=>__zdbg().OCU.r.value)).toBeLessThan(60);
 expect(await page.evaluate(()=>{const d=__zdbg();for(const b of d.blds){if(b.ent||Math.max(Math.abs(b.cx-d.BX),Math.abs(b.cy-d.BY))<d.BHM+200)continue;const y=Math.min(...b.p.filter((_,i)=>i%2))-22;if(d.freeC(b.cx,y,14)&&d.blk(b.cx,b.cy)){d.P.x=b.cx;d.P.y=y;d.P.vx=d.P.vy=0;return true}}return false})).toBe(true);
 await expect.poll(()=>page.evaluate(()=>__zdbg().OCU.r.value),{timeout:20000*ZF}).toBeGreaterThan(120);expect(await page.evaluate(()=>__zdbg().occN())).toBeGreaterThan(8);await page.screenshot({path:test.info().outputPath('haus.png')});
 // auch gedreht: Haus zwischen Kamera und Figur wird aufgeschnitten
 expect(await page.evaluate(()=>{const d=__zdbg();for(const b of d.blds){if(b.ent||Math.max(Math.abs(b.cx-d.BX),Math.abs(b.cy-d.BY))<d.BHM+200)continue;const x=Math.max(...b.p.filter((_,i)=>!(i%2)))+22;if(d.freeC(x,b.cy,14)&&d.blk(b.cx,b.cy)&&d.freeC(x+60,b.cy,14)){d.P.x=x;d.P.y=b.cy;d.P.vx=d.P.vy=0;d.camS.yaw=0;return true}}return false})).toBe(true);await page.waitForTimeout(2500);expect(await page.evaluate(()=>__zdbg().OCU.r.value)).toBeGreaterThan(120);await page.screenshot({path:test.info().outputPath('haus-ost.png')});
 expect(g.errors).toEqual([]);await g.context.close()}
});
test('camera PC: WASD follows the screen, mouse aims without turning the view, right button and Q/E turn, middle click and Home are north, wheel changes only the distance',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:1000,height:620},true),{page}=g;
 await page.evaluate(()=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),aloot:0};setInterval(()=>{for(const z of __zdbg().zs)z.dead=1;d.P.hp=1e6;/* Rex läuft hinterher; unter der Maus öffnete der Klick sein Fenster */if(d.DOG)d.DOG.away=1},40);/* Platz ohne Bedienbares in der Nähe: der Hinweis-Knopf („Baum fällen“) läge sonst unter der Maus und bekäme den Klick */const W=d.world(),ob=[W.trees,W.bushes,W.dumps,W.cars].flatMap(l=>l||[]);let f=null,best=-1;for(let r=d.BH+220;r<1500&&best<230;r+=30)for(let q=0;q<48&&best<230;q++){const x=d.BX+Math.cos(q*.1309)*r,y=d.BY+Math.sin(q*.1309)*r;if(!d.freeC(x,y,14))continue;const m=Math.min(...ob.map(o=>Math.hypot(o.x-x,o.y-y)));if(m>best&&[20,50,80,110].every(k=>[0,1,2,3].every(a=>d.freeC(x+Math.cos(a*1.571)*k,y+Math.sin(a*1.571)*k,14)))){best=m;f=[x,y]}}window.__best=[Math.round(best),W.trees?.length,W.bushes?.length,W.dumps?.length,W.cars?.length];[d.P.x,d.P.y]=f;d.P.vx=d.P.vy=0});
 const at=()=>page.evaluate(()=>[__zdbg().P.x,__zdbg().P.y]),look=()=>page.evaluate(()=>{const e=__zdbg().cam3.matrixWorld.elements;return[-e[8],-e[9],-e[10]].map(v=>+v.toFixed(3))}),l0=await look();expect(l0[0]).toBe(0);expect(l0[2]).toBeLessThan(-.7);
 for(const [k,x,y] of [['w',0,-1],['d',1,0],['s',0,1],['a',-1,0]]){const p=await at();await page.keyboard.down(k);await expect.poll(async()=>{const q=await at();return (q[0]-p[0])*x+(q[1]-p[1])*y}).toBeGreaterThan(20);await page.keyboard.up(k)}
 for(const a of [-2.4,-.4,.7]){/* die Kamera gleitet nach dem Laufen noch nach: Mausziel bei jeder Messung neu bestimmen */const aim=async()=>{const m=await page.evaluate(a=>{const d=__zdbg(),q=d.proj3(d.P.x+Math.cos(a)*70,14,d.P.y+Math.sin(a)*70);return[q[0],q[1]]},a);await page.mouse.move(m[0],m[1])};/* fährt oder läuft gerade jemand Antippbares unter der Maus durch, wäre der Klick ein Antippen statt Zielen: warten, bis die Stelle frei ist */await expect.poll(async()=>{await aim();return page.evaluate(a=>{const d=__zdbg(),q=d.proj3(d.P.x+Math.cos(a)*70,14,d.P.y+Math.sin(a)*70);return !clickCand(q[0],q[1])&&document.elementFromPoint(q[0],q[1])?.id==='look'},a)}).toBe(true);await aim();await page.mouse.down();await expect.poll(async()=>{await aim();return page.evaluate(a=>Math.cos(__zdbg().P.dir-a),a)}).toBeGreaterThan(.95);await page.mouse.up()}
 await page.mouse.move(500,300);await page.mouse.down({button:'right'});await page.mouse.move(800,200,{steps:10});await page.waitForTimeout(150);await page.mouse.up({button:'right'});const yaw=()=>page.evaluate(()=>__zdbg().camS.yaw+Math.PI/2);await page.waitForTimeout(300);const y1=await yaw();expect(y1).toBeGreaterThan(1.3);expect(y1).toBeLessThan(1.7);
 for(const [k,x,y] of [['w',0,-1],['d',1,0],['s',0,1],['a',-1,0]]){const c=Math.cos(y1),s=Math.sin(y1),X=x*c-y*s,Y=x*s+y*c,p=await at();await page.keyboard.down(k);await expect.poll(async()=>{const q=await at();return (q[0]-p[0])*X+(q[1]-p[1])*Y}).toBeGreaterThan(20);await page.keyboard.up(k)}expect(Math.abs(await yaw()-y1)).toBeLessThan(.001);
 await page.mouse.click(500,300,{button:'middle'});await expect.poll(async()=>Math.abs(await yaw())).toBeLessThan(.0001);await page.keyboard.down('e');await expect.poll(yaw).toBeGreaterThan(.4);await page.keyboard.up('e');await page.waitForTimeout(600);const y2=await yaw();await page.keyboard.down('q');await expect.poll(yaw).toBeLessThan(y2-.4);await page.keyboard.up('q');await expect.poll(()=>page.evaluate(()=>__zdbg().camS.v)).toBe(0);await page.keyboard.press('Home');await expect.poll(async()=>Math.abs(await yaw())).toBeLessThan(.0001);await page.waitForTimeout(200);
 await page.mouse.wheel(0,-400);await expect.poll(()=>page.evaluate(()=>__zdbg().camS.dist)).toBeLessThan(110);const d0=await page.evaluate(()=>__zdbg().camS.dist);await page.mouse.wheel(0,400);await expect.poll(()=>page.evaluate(()=>__zdbg().camS.dist)).toBeGreaterThan(d0);await page.waitForTimeout(300);expect(await look()).toEqual(l0);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('hud 06: no overlap on three phones, an upright tablet and three desktop sizes with goal, team, message, alarm stage 3, hit arc, sprint, looting and night',async({browser},info)=>{
 test.setTimeout(1000000*ZF);const {boxes6}=require('./hud6-check.cjs');
 for(const sizes of [[[360,640],[390,844],[430,932]],[[820,1180]],[[1280,720],[1366,768],[1920,1080]]]){const pc=sizes[0][0]===1280,g=await phoneGame(browser,{width:sizes[0][0],height:sizes[0][1]},pc),{page}=g;
  // Tag und Ruhe: Zonen stimmen, nach 5 s ohne Gefahr blendet das HUD ab
  if(sizes.length>1){await page.evaluate(()=>{window.__c=setInterval(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.P.hp=d.S().maxHp;d.dbgSet('hrdT',1e9)},60)});await expect.poll(()=>page.evaluate(()=>document.body.classList.contains('calm6')&&+getComputedStyle(document.querySelector('#vit')).opacity<.65),{timeout:180000*ZF}).toBe(true);
   const r=await page.evaluate(boxes6);expect(r.bad).toEqual([]);/* HUD 08: die Vorräte bleiben in der Ruhe voll sichtbar */expect(await page.evaluate(()=>{const e=document.querySelector('#res7');return +getComputedStyle(e).opacity*+getComputedStyle(e.parentElement).opacity})).toBe(1);await page.evaluate(()=>clearInterval(__c))}
  // HUD 07: Welle und Zeit direkt links neben der Karte auf gleicher Höhe, Vorräte links, Ziel direkt darunter; Änderungen stehen kurz als +3 / −2 da
  {await page.evaluate(()=>{const d=__zdbg(),r=d.base.res;document.querySelector('[data-br="ok"]')?.click();d.me.cash=123456;d.base.wave=25;r.wood=8888;r.metal=8888;r.food=888;r.med=88});await page.waitForTimeout(4500);
   const q=()=>page.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect(),m=document.querySelector('#mm'),a=R('#res7'),w=R('#wave'),g=R('#goalT');return{gap:m.offsetLeft-w.right,dy:Math.abs(w.top-m.offsetTop),resL:a.left<w.left&&a.right<=w.left,goal:g.top-a.bottom,n:document.querySelectorAll('#res7 span').length,t:[...document.querySelectorAll('#res7 span')].map(e=>e.title+e.textContent)}}),v=await q();
   expect(v.gap).toBeGreaterThan(2);expect(v.gap).toBeLessThan(12);expect(v.dy).toBeLessThan(2);expect(v.resL).toBe(true);expect(v.goal).toBeGreaterThanOrEqual(0);expect(v.goal).toBeLessThan(5);expect(v.t).toEqual(expect.arrayContaining(['Geld123k','Holz8888','Metall8888','Nahrung888','Medizin88']));expect(v.n).toBe(7);
   await page.evaluate(()=>{const r=__zdbg().base.res;r.wood+=3;r.metal-=2});await expect.poll(()=>q().then(v=>v.t.join())).toMatch(/Holz\+3,Metall−2/);expect((await page.evaluate(boxes6)).bad).toEqual([]);await expect.poll(()=>q().then(v=>v.t.join())).toMatch(/Holz8891,Metall8886/)}
  // Alles gleichzeitig: Nacht, Mauer gefallen, drei Mitspieler, Meldung, zwei Treffer, Sprint, Plündern
  await page.evaluate(()=>{const d=__zdbg();document.querySelector('[data-br="ok"]')?.click();d.me.inv.push({id:'h6v',k:'v',b:'vest3',r:0,u:0});d.me.eq.v='h6v';d.dbgSet('mode','multi');d.dbgSet('coreHp',1e6);d.dbgSet('toSpawn',30);d.dbgSet('phase','night');for(const z of d.zs)z.dead=1;const c=d.cars.filter(c=>!(c.cd>0)&&Math.hypot(c.x-d.BX,c.y-d.BY)>700).sort((a,b)=>Math.hypot(a.x-d.BX,a.y-d.BY)-Math.hypot(b.x-d.BX,b.y-d.BY))[0];window.__car=c;const z=d.mkZ('walker',d.BX,d.BY-d.BH+60,1,true);z.rise=1;z.hp=z.max=1e7;d.zs.push(z);window.__w=z;window.__ti=0;
   window.__J=setInterval(()=>{const d=__zdbg(),P=d.P,c=__car;document.querySelector('[data-br="ok"]')?.click();P.x=c.x+30;P.y=c.y;P.hp=d.S().maxHp*.3;P.sh=d.S().shMax*.6;P.spr=1;P.sta=4;P.staX=1;__w.rise=1;__w.x=d.BX;__w.y=d.BY-d.BH+60;d.dbgSet('wallHp',0);d.dbgSet('coreHp',1e6);
    [['Maximilian-Alexander',.9,0],['Lena',.2,0],['Özgür',0,1]].forEach(([n,h,dn],i)=>{d.names['u'+i]=n;d.peers.set('f'+i,{u:'u'+i,x:P.x+400+i*90,y:P.y+(i-1)*400,hp:h,dn,seen:Date.now(),c:'#4ad8ff',lob:false,w:'fists'})});
    d.HD6.length=0;const a=(__ti+=.02);d.HD6.push({x:P.x+Math.cos(a)*100,y:P.y+Math.sin(a)*100,t:d.gt},{x:P.x+Math.cos(a*1.7+2)*100,y:P.y+Math.sin(a*1.7+2)*100,t:d.gt});P.act=.5;
    if(!window.__noT&&!d.M6.on&&!d.M6.q.length)d.toast(__ti%2>1?'Kiste geöffnet: 3 Holz, 2 Metall':'Ein sehr langer Hinweistext, der auf kleinen Handys zwei Zeilen braucht und trotzdem nichts verdecken darf')},30)});
  for(const hand of sizes[0][0]===360?[0,1]:sizes[0][0]===820?[1]:[0])for(const [w,h] of sizes){await page.setViewportSize({width:w,height:h});await page.evaluate(k=>{window.__noT=false;if(k)setOptDev('hand',1)},hand);await expect.poll(async()=>{const r=await page.evaluate(boxes6);return r.al+'/'+r.mates},{timeout:60000*ZF}).toBe('3/3');await page.waitForTimeout(1500);const has=new Set();
   for(let i=0;i<24||i<90&&!has.has('#alC');i++){/* langsame Rechner: weiter messen, bis die Alarmzeile an der Reihe war */if(i===14)await page.evaluate(()=>{window.__noT=true;__zdbg().M6.q.length=0});const r=await page.evaluate(boxes6);if(i===6)await page.screenshot({path:info.outputPath(`hud06-${w}-${hand+1}.png`)});r.has.forEach(q=>has.add(q));
    expect(r.bad,`${w}×${h} hand ${hand+1} #${i}`).toEqual([]);expect(r.msgs).toBeLessThanOrEqual(1);expect(r.top).toBeLessThan(pc?.2:.125);expect(r.bot).toBeLessThan(pc?.1:.125);expect(r.mm).toBeLessThanOrEqual(pc?150.5:64.5);expect(+r.edge).toBeLessThan(r.hudZ);await page.waitForTimeout(i>14?450:260)}
   /* in Deckung steht das Schildsymbol auf dem Platz von „LV“ */if(has.has('#covI'))has.add('#lv6');if(hand)for(const q of ['#bAtk','#bAct','#bSwp','#bRel','#bSpr','#knobBase'])expect([...has],`${q} at ${w}`).toContain(q);for(const q of ['#res7','#wave','#goalT','#team','#defense','#mm','#cmpS','#toasts .toast','#alC','#lv6','#sh6','#hpb','#stab','#wp5','#bMen','#bBag','#hint','~hit'])expect([...has],`${q} at ${w}`).toContain(q);for(const q of ['#res','#alB','#emk'])expect([...has]).not.toContain(q)}
  expect(g.errors).toEqual([]);await g.context.close()}
});
test('steuerung 03: two-handed mode is asked at the first start, stays on the device, five buttons work, aim help, auto actions off, camera swipe on the right',async({browser},info)=>{
 test.setTimeout(400000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page,cdp}=g,ev=f=>page.evaluate(f),t=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p.map(([x,y,id])=>({x,y,id}))});
 // Einrichtung fragt, Wahl bleibt auf dem Gerät und übersteht einen Neustart der Anzeige
 expect(await ev(()=>document.body.classList.contains('h2'))).toBe(false);await ev(()=>setupShow(0));await page.locator('#setup button',{hasText:'Zweihändig'}).click();expect(await ev(()=>[document.body.classList.contains('h2'),JSON.parse(localStorage.getItem('za_devopt')).hand])).toEqual([true,1]);await ev(()=>setupDone());await page.waitForTimeout(900);await ev(()=>document.querySelector('#stOk')?.click());await page.waitForTimeout(300);
 await ev(()=>{openSheet('opt')});await expect(page.locator('[data-a="opt:hand"]')).toHaveText('Zweihändig');await page.locator('[data-a="optv:1"]').click();for(const k of ['aatk2','aloot2'])await expect(page.locator(`[data-a="opt:${k}"]`)).toHaveText('Aus');await ev(()=>closeAll());
 await ev(()=>{window.__c=setInterval(()=>{const d=__zdbg();d.dbgSet('hrdT',1e9);for(const z of d.zs)if(!z.keep)z.dead=1;d.P.hp=1e6;d.P.sta=100},40)});
 const free=await ev(()=>{const d=__zdbg();for(let r=d.BH+220;r<1500;r+=30)for(let q=0;q<48;q++){const x=d.BX+Math.cos(q*.1309)*r,y=d.BY+Math.sin(q*.1309)*r;let ok=true;for(let a=0;a<12&&ok;a++)for(let k=20;k<=140&&ok;k+=20)if(!d.freeC(x+Math.cos(a*.5236)*k,y+Math.sin(a*.5236)*k,14))ok=false;if(ok){d.P.x=x;d.P.y=y;d.P.vx=d.P.vy=0;return[x,y]}}return null});expect(free).not.toBe(null);
 const c=async s=>{const b=await page.locator(s).boundingBox();return[Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]},atk=await c('#bAtk'),kb=await c('#knobBase');expect(kb[0]).toBeLessThan(110);expect(atk[0]).toBeGreaterThan(300);
 // Zombie seitlich: von selbst passiert nichts; Knopf halten dreht die Figur hin und trifft mehrmals
 await ev(()=>{const d=__zdbg(),z=d.mkZ('brute',d.P.x+34,d.P.y,1,false);z.rise=1;z.sp=0;z.dmg=0;z.keep=1;z.hp=z.max=5000;d.zs.push(z);window.__z=z;d.P.dir=-Math.PI/2;window.__pin=setInterval(()=>{z.x=d.P.x+34;z.y=d.P.y;z.vx=z.vy=0},30)});
 /* Rex darf beißen (4–6 Schaden), die Figur schlägt nicht zu */await ev(()=>{window.__sw=0;window.__si=setInterval(()=>{const d=__zdbg();if(d.P.swing>0||d.inp.atk||d.TH.a)__sw++},25)});await page.waitForTimeout(1800);expect(await ev(()=>{clearInterval(__si);return __sw})).toBe(0);
 await t('touchStart',[[...atk,1]]);await expect.poll(()=>ev(()=>Math.cos(__zdbg().P.dir))).toBeGreaterThan(.95);await ev(()=>{window.__h=0;let l=0;window.__si=setInterval(()=>{/* neuer Schlag = Wert springt wieder hoch */const v=__zdbg().P.swing||0;if(v>l+.02)__h++;l=v},15)});const hp0=await ev(()=>__z.hp);await expect.poll(()=>ev(()=>__h),{timeout:30000*ZF}).toBeGreaterThan(1);await expect.poll(()=>ev(()=>__z.hp),{timeout:30000*ZF}).toBeLessThan(hp0-20);await ev(()=>clearInterval(__si));await page.screenshot({path:info.outputPath('zweihaendig.png')});await t('touchEnd',[]);expect(await ev(()=>__zdbg().inp.atk)).toBe(false);
 // Auto-Angriff einzeln zuschaltbar
 await ev(()=>{const d=__zdbg();d.me.opt.aatk2=1});await expect.poll(()=>ev(()=>__zdbg().TH.a)).toBe(1);await ev(()=>{const d=__zdbg();d.me.opt.aatk2=0;clearInterval(__pin);__z.keep=0;__z.dead=1});
 // zwei Daumen: laufen und Sprint halten; ohne Knopf kein Sprint, auch ganz außen nicht; kurzer Tipp = ausweichen
 const spr=await c('#bSpr');await t('touchStart',[[...kb,1]]);await t('touchMove',[[kb[0],kb[1]-60,1]]);await expect.poll(()=>ev(()=>__zdbg().P.mv)).toBeGreaterThan(.5);expect(await ev(()=>!!__zdbg().P.spr)).toBe(false);await t('touchStart',[[kb[0],kb[1]-60,1],[...spr,2]]);await expect.poll(()=>ev(()=>!!__zdbg().P.spr)).toBe(true);await t('touchEnd',[]);await expect.poll(()=>ev(()=>!!__zdbg().P.spr)).toBe(false);
 await page.waitForTimeout(900);const j=await ev(()=>__zdbg().P.jc|0);/* ohne auf ein Bild zu warten, sonst wird aus dem Tipp ein Halten */await Promise.all([t('touchStart',[[...spr,1]]),t('touchEnd',[])]);await expect.poll(()=>ev(()=>__zdbg().P.jc|0)).toBe(j+1);
 /* Tipp kurz nach dem Loslassen eines anderen Fingers: beide Knöpfe reagieren (vorher ging der zweite Tipp verloren) */
 {await ev(()=>{const d=__zdbg(),m=d.me;m.inv.push({id:'s3t',k:'w',b:'pistol',r:0,u:0});m.prevW='s3t';window.__cl=[];document.addEventListener('click',e=>__cl.push(e.target.closest('button')?.id),true);window.__w0=m.eq.w});const q=await c('#bSwp');/* ruckelt der Rechner mitten im Tipper über 0,5 s, meldet der Browser langes Drücken statt Klick: nur dann noch einmal tippen */await ev(()=>{window.__lp=0;document.addEventListener('contextmenu',()=>__lp++,true)});for(let n=0;n<4;n++){await ev(()=>{__cl.length=0;__lp=0});await Promise.all([t('touchStart',[[...kb,1]]),t('touchEnd',[]),t('touchStart',[[...q,1]]),t('touchEnd',[]),t('touchStart',[[...q,1]]),t('touchEnd',[])]);await page.waitForTimeout(700);if(!await ev(()=>__lp))break}await expect.poll(()=>ev(()=>__cl.filter(i=>i==='bSwp').length)).toBe(2);await ev(()=>{const m=__zdbg().me;m.eq.w=__w0;m.inv=m.inv.filter(i=>i.id!=='s3t')})}
 // Waffe wechseln und nachladen
 await ev(()=>{const d=__zdbg(),m=d.me;m.inv.push({id:'s3g',k:'w',b:'pistol',r:0,u:0});m.ammo={...m.ammo,p:40};m.mags={...(m.mags||{}),s3g:2};m.prevW='s3g'});await t('touchStart',[[...await c('#bSwp'),1]]);await t('touchEnd',[]);await expect.poll(()=>ev(()=>__zdbg().me.eq.w)).toBe('s3g');await t('touchStart',[[...await c('#bRel'),1]]);await t('touchEnd',[]);await expect.poll(()=>ev(()=>__zdbg().me.mags.s3g),{timeout:20000*ZF}).toBeGreaterThan(2);
 // Kiste: stehen bleiben plündert nicht, der Aktionsknopf schon
 const i=await ev(()=>{const d=__zdbg(),W=d.world();for(let i=0;i<W.dumps.length;i++){const o=W.dumps[i];if(Math.max(Math.abs(o.x-d.BX),Math.abs(o.y-d.BY))<d.BH+200)continue;for(let k=0;k<16;k++){const x=o.x+Math.cos(k*.393)*30,y=o.y+Math.sin(k*.393)*30;if(d.freeC(x,y,14)){o.cd=0;d.P.x=x;d.P.y=y;d.P.vx=d.P.vy=0;return i}}}return -1});expect(i).toBeGreaterThan(-1);await page.waitForTimeout(2500);expect(await ev(()=>__zdbg().P.act)).toBe(0);
 await t('touchStart',[[...await c('#bAct'),1]]);await expect.poll(()=>page.evaluate(i=>__zdbg().world().dumps[i].cd>0,i),{timeout:30000*ZF}).toBe(true);await t('touchEnd',[]);
 // rechts über den Knöpfen wischen dreht die Kamera, auch unterhalb der Bildmitte
 const y0=await ev(()=>__zdbg().camS.yaw),yy=Math.round(844*.56);await t('touchStart',[[370,yy,1]]);for(let q=1;q<=6;q++)await t('touchMove',[[370-q*22,yy,1]]);await page.waitForTimeout(150);await t('touchEnd',[]);expect(await ev(()=>__zdbg().camS.yaw)).toBeLessThan(y0-.4);
 // Tippflächen: Menü und Rucksack 40–44 px sichtbar, mindestens 48 px tippbar
 for(const s of ['#bMen','#bBag']){const b=await page.locator(s).boundingBox();expect(b.width).toBeGreaterThanOrEqual(40);expect(b.width).toBeLessThanOrEqual(44);expect(844-b.y-b.height).toBeGreaterThanOrEqual(16);expect(await page.evaluate(([s,x,y])=>document.elementFromPoint(x,y).closest(s)!==null,[s,b.x+b.width/2,b.y-2.5])).toBe(true)}
 await ev(()=>openSheet('opt'));await page.locator('[data-a="optv:0"]').click();await page.locator('[data-a="opt:hand"]').click();expect(await ev(()=>[document.body.classList.contains('h2'),getComputedStyle(document.querySelector('#btns')).display])).toEqual([false,'none']);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('hud 06: message queue shows one at a time, damage trail, combo dots or ammo, area notice, accent colour, battery mode without glow',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;
 await page.evaluate(()=>{window.__c=setInterval(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.dbgSet('hrdT',1e9)},60);const d=__zdbg();d.M6.q.length=0;window.__m=[];window.__max=0;setInterval(()=>{const t=[...document.querySelectorAll('#toasts .toast')];__max=Math.max(__max,t.length);for(const e of t)if(__m.at(-1)!==e.textContent)__m.push(e.textContent)},30);for(const t of ['Erste','Zweite','Zweite','Dritte'])d.toast(t);d.toast('Warnung','red')});
 await expect.poll(()=>page.evaluate(()=>__m.filter(t=>/Erste|Zweite|Dritte|Warnung/.test(t)).join('|')),{timeout:40000*ZF}).toMatch(/Warnung.*\|Zweite ×2\|Dritte$/);expect(await page.evaluate(()=>__max)).toBe(1);
 // Schaden: die Leiste springt, der helle Streifen gleitet nach
 /* gemessen wird genau im Moment des Sprungs, damit auch ein Bild pro Sekunde reicht */const trail=()=>page.evaluate(async()=>{const d=__zdbg(),I=document.querySelector('#hpb>i'),D=document.querySelector('#hpD'),w=e=>e.getBoundingClientRect().width;d.P.hp=d.S().maxHp;d.P.sh=0;await new Promise(r=>setTimeout(r,2500));return new Promise(res=>{const m=new MutationObserver(()=>{if(w(D)-w(I)>20){m.disconnect();res(true)}});m.observe(I,{attributes:true,attributeFilter:['style']});d.P.hp=d.S().maxHp*.5;setTimeout(()=>{m.disconnect();res(false)},8000)})});await expect.poll(trail,{timeout:40000*ZF}).toBe(true);
 await expect.poll(()=>page.evaluate(()=>Math.abs(document.querySelector('#hpb>i').getBoundingClientRect().width-document.querySelector('#hpD').getBoundingClientRect().width))).toBeLessThan(3);
 // Nahkampf: drei Kombo-Punkte; Schusswaffe: Magazin | Reserve
 await page.evaluate(()=>{const d=__zdbg();d.P.cmb=2;d.P.cmbT=d.gt});expect(await page.locator('#wp5 u').count()).toBe(3);await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();d.P.cmb=2;d.P.cmbT=d.gt;return document.querySelectorAll('#wp5 u.on').length})).toBe(2);
 // Gebäude betreten: Name und Zustand der Hauptkiste, einmal
 await page.evaluate(()=>{const d=__zdbg(),b=d.blds.find(b=>b.id==='b1');b.crate&&(b.crate.cd=0);const o=(b.cr2||[]).find(o=>o.vault);if(o)o.cd=0;const c=o||b.crate;d.P.x=c.x;d.P.y=c.y+22;window.__m.length=0});
 await expect.poll(()=>page.evaluate(()=>__m.join('|')),{timeout:30000*ZF}).toMatch(/HAUPTKISTE VOLL/);
 // Trefferrichtung kommt aus der Position des Angreifers und verschwindet nach 0,6 s
 await page.evaluate(()=>{const d=__zdbg();d.P.hp=1e5;d.playerHurt(5,0,d.P.x+80,d.P.y)});expect(await page.evaluate(()=>__zdbg().HD6.length)).toBeLessThanOrEqual(1);await expect.poll(()=>page.evaluate(()=>__zdbg().HD6.length)).toBe(0);
 // Akzentfarbe
 const ac=()=>page.evaluate(()=>getComputedStyle(document.body).getPropertyValue('--ac').trim());expect(await ac()).toBe('#ff8a1f');await page.evaluate(()=>openSheet('opt'));for(const [i,c] of [[1,'#22d3ee'],[2,'#f4f4f0'],[0,'#ff8a1f']]){await page.evaluate(i=>{document.querySelector('[data-a="optv:0"]').click();document.querySelector(`[data-a="acc:${i}"]`).click()},i);await page.evaluate(()=>closeAll());await expect.poll(ac).toBe(c);await page.evaluate(()=>openSheet('opt'))}
 expect(g.errors).toEqual([]);await g.context.close();
});
test('base alarm: three stages with one edge layer, chip with side, banner, reduced flashing, end message',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:360,height:640}),{page}=g;
 await page.evaluate(()=>{const d=__zdbg();window.__T=[];new MutationObserver(()=>{for(const c of document.querySelectorAll('#toasts .toast'))__T.push(c.textContent)}).observe(document.querySelector('#toasts'),{childList:true,subtree:true});d.P.hp=1e6;d.dbgSet('coreHp',1e6);d.dbgSet('toSpawn',30);d.dbgSet('phase','night');d.P.x=d.BX+300;d.P.y=d.BY+d.BH+260;
  window.__W=(f,y)=>{clearInterval(window.__I);for(const z of __zdbg().zs)z.dead=1;const m=d.wallMax(d.base.b.wall);d.dbgSet('wallHp',m*f+(f>0?1:0));if(y!=null)for(let i=0;i<3;i++){const z=d.mkZ('walker',d.BX+(f>0?-40+i*40:0),d.BY-d.BH+y,1,true);z.rise=1;z.hp=z.max=1e7;z.dmg=1;__zdbg().zs.push(z)}window.__I=setInterval(()=>{d.P.hp=1e6;d.P.x=d.BX+300;d.P.y=d.BY+d.BH+260;if(f>0&&__zdbg().wallHp<m*f-6)d.dbgSet('wallHp',m*f);for(const z of __zdbg().zs)if(y==null||!z.w)z.dead=1;else if(!f){z.rise=1;z.x=d.BX;z.y=d.BY-d.BH+y}},50)}});
 const v=()=>page.evaluate(()=>{const c=document.querySelector('#alC'),r=document.querySelector('#alR'),q=c.getBoundingClientRect(),s=getComputedStyle(r);return{s:__zdbg().AL.v,t:c.textContent,c:getComputedStyle(c).display,b:document.querySelector('#alB')?'da':'none',o:+r.style.opacity,cls:r.className,an:s.animationName,pe:s.pointerEvents,fit:c.offsetParent===null&&getComputedStyle(c).display==='none'||q.left>=0&&q.right<=innerWidth&&q.bottom<innerHeight*.2,arrow:!!c.querySelector('svg')}});
 const span=async ms=>page.evaluate(ms=>new Promise(res=>{const a=[],t=setInterval(()=>a.push(+document.querySelector('#alR').style.opacity),20);setTimeout(()=>{clearInterval(t);res([Math.min(...a),Math.max(...a)])},ms)}),ms);
 for(const [n,f,y,txt] of [[1,.9,-26,'Base angegriffen – Nord'],[2,.25,-26,'Mauer kritisch – Nord'],[3,0,60,'Mauer gefallen – Nord']]){
  await page.evaluate(([f,y])=>__W(f,y),[f,y]);await expect.poll(async()=>(await v()).s,{timeout:20000*ZF}).toBe(n);
  /* HUD 06: kein Großbanner mehr, der Chip im Meldungsstreifen sagt es sofort */
  await expect.poll(async()=>{const r=await v();return r.t+' '+r.b},{timeout:15000*ZF}).toContain(txt+' none');await expect.poll(async()=>(await v()).c,{timeout:15000*ZF}).toBe('flex');const r=await v();expect(r).toMatchObject({s:n,b:'none',cls:'s'+n,an:'none',pe:'none',fit:true,arrow:true});
  await page.waitForTimeout(900);const p=await span(6000);expect(p[1]).toBeGreaterThan([0,.4,.7,.9][n]);expect(p[1]-p[0],'pulse '+n).toBeGreaterThan([0,.1,.12,.12][n])}
 // Barrierefreiheit: gleiche Farbe, kein Blinken
 await page.evaluate(()=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),alq:1}});await page.waitForTimeout(1500);const q=await span(2500);expect(q[1]-q[0]).toBeLessThan(.03);expect(q[0]).toBeGreaterThan(.7);
 // In der Base schwächer; nach der Reparatur blendet der Rand aus und es kommt eine Meldung
 await page.evaluate(()=>{const d=__zdbg();clearInterval(__I);__I=setInterval(()=>{d.P.hp=1e6;d.P.x=d.BX+40;d.P.y=d.BY+120;for(const z of __zdbg().zs)if(z.w){z.rise=1;z.x=d.BX;z.y=d.BY-d.BH+60}else z.dead=1},50)});await expect.poll(async()=>(await v()).o).toBeLessThan(.6);await expect.poll(async()=>(await v()).c,{timeout:15000*ZF}).toBe('flex');
 await page.evaluate(()=>__W(1,null));await expect.poll(async()=>{const r=await v();return[r.s,r.c,r.o].join()},{timeout:20000*ZF}).toBe('0,none,0');await expect.poll(()=>page.evaluate(()=>__T.some(t=>/^Base gesichert/.test(t))),{timeout:20000*ZF}).toBe(true);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('deaths: the zombie itself falls over by direction and weapon and stays as the corpse, then rises again',async({browser})=>{
 test.setTimeout(180000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;await clean(page);/* feste Posen: Niedrig-Modus, Rückfallebene der Ragdoll */await page.evaluate(()=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),q:0}});
 /* freie Straße außerhalb der Base (drinnen schiebt das Spiel Zombies vor die Mauer) */expect(await page.evaluate(()=>{const d=__zdbg();for(let y=200;y<d.BY*2;y+=40)for(let x=200;x<d.BX*2;x+=40){if(Math.max(Math.abs(x-d.BX),Math.abs(y-d.BY))<d.BHM+250)continue;let ok=1;for(let i=-3;i<=3&&ok;i++)for(let j=-3;j<=3;j++)if(!d.freeC(x+i*45,y+j*45,16)){ok=0;break}if(ok){d.P.x=x;d.P.y=y;d.P.vx=d.P.vy=0;return true}}return false})).toBe(true);
 const kill=(hk,s)=>page.evaluate(([hk,s])=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.P.hp=1e6;d.me.opt={...(d.me.opt||{}),aatk:0};let a=(-Math.PI/2);for(let i=0;i<24&&![40,70,100,130].every(k=>d.freeC(d.P.x+Math.cos(a)*k,d.P.y+Math.sin(a)*k,14));i++)a+=.26;window._y=a;const z=d.mkZ('walker',d.P.x+Math.cos(a)*70,d.P.y+Math.sin(a)*70,1,false);z.rise=1;z.sp=0;z.hp=z.max=10;{const w=s>0?a+Math.PI:a;Object.defineProperty(z,'dir',{get:()=>w,set(){}})}d.zs.push(z);window.__k=[z,a,hk]},[hk,s]);
 const go=()=>page.evaluate(()=>{const d=__zdbg(),[z,a,hk]=window.__k;window.__f=d.st().figs.get('z'+z.id);d.setHK(hk);d.hurtZ(z,1e6,true,Math.cos(a),Math.sin(a));const c=d.corpses[d.corpses.length-1];window.__c=c;return{fig:!!window.__f,fd:c.fd,go:Math.hypot(c.x-c.sx,c.y-c.sy)}});
 const seen=()=>expect.poll(()=>page.evaluate(()=>!!__zdbg().st().figs.get('z'+window.__k[0].id)),{timeout:15000*ZF}).toBe(true);
 await kill('s',1);await seen();const s=await go();expect(s.fig).toBe(true);expect(s.fd).toBe(5);expect(s.go).toBeGreaterThan(25);
 await expect.poll(()=>page.evaluate(()=>window.__c.t>1&&__zdbg().st().figs.get(window.__c.ck)===window.__f&&Math.abs(window.__f.rotation.z)>1.4&&Math.hypot(window.__f.position.x-window.__c.x,window.__f.position.z-window.__c.y)<1),{timeout:15000*ZF}).toBe(true);
 await kill('k',1);await seen();const k=await go();expect([4,6]).toContain(k.fd);expect(k.go).toBeLessThan(2);
 await kill('p',-1);await seen();expect([0,4]).toContain((await go()).fd);
 await page.evaluate(()=>{window.__c.rz=window.__c.t+.3});await expect.poll(()=>page.evaluate(()=>window.__c.t>=90&&__zdbg().zs.some(z=>!z.dead&&z.again&&Math.hypot(z.x-window.__c.x,z.y-window.__c.y)<60)),{timeout:15000*ZF}).toBe(true);
 expect(g.errors).toEqual([]);await g.context.close();
});
for(const [dev,vp,pc] of [['phone',{width:390,height:844}],['PC',{width:1366,height:768},true]])test('ragdoll 01 '+dev+': body falls by hit and weapon, stops at the car, freezes as the corpse, rises smoothly; players fall limp and get up; at most six; low quality keeps fixed poses',async({browser})=>{
 /* Obergrenze für langsame CI-Rechner (PC-Bild ohne Grafikkarte); Bedingungen unverändert */test.setTimeout(600000*ZF);const g=await phoneGame(browser,vp,pc),{page}=g;await clean(page);
 expect(await page.evaluate(()=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),aatk:0,q:1};for(const c of d.world().cars){if(Math.max(Math.abs(c.x-d.BX),Math.abs(c.y-d.BY))<d.BHM+250)continue;for(const s of [1,-1]){const n=[-Math.sin(c.a)*s,Math.cos(c.a)*s];if([30,60,90,120].every(k=>[-45,0,45].every(e=>d.freeC(c.x+n[0]*k+n[1]*e,c.y+n[1]*k-n[0]*e,12)))){window.B={c,n};d.P.x=c.x+n[0]*100;d.P.y=c.y+n[1]*100;d.P.vx=d.P.vy=0;/* der Leistungswächter würde auf langsamen Prüfrechnern die Grafik senken und damit die Ragdoll abschalten */setInterval(()=>{d.P.hp=1e6;d.g9Reset()},30);return true}}}return false})).toBe(true);
 /* Richtung a: 1 = Blick zum Schützen, -1 = Rücken zu ihm; at = Abstand zum Auto */
 const kill=async(hk,a,at,ty='walker')=>{await page.evaluate(([a,at,ty])=>{const d=__zdbg(),n=B.n;for(const z of d.zs)z.dead=1;const z=d.mkZ(ty,B.c.x+n[0]*at,B.c.y+n[1]*at,1,false);z.rise=1;z.sp=0;z.hp=z.max=10;const w=Math.atan2(n[1]*a,n[0]*a);Object.defineProperty(z,'dir',{get:()=>w,set(){}});d.zs.push(z);window.Z=z},[a,at,ty]);
  await expect.poll(()=>page.evaluate(()=>{const f=__zdbg().st().figs.get('z'+Z.id);return !!f&&f.visible}),{timeout:15000*ZF}).toBe(true);await page.evaluate(hk=>{const d=__zdbg();window.F=d.st().figs.get('z'+Z.id);d.setHK(hk);d.hurtZ(Z,1e6,true,-B.n[0],-B.n[1]);window.C=d.corpses[d.corpses.length-1]},hk)};
 const lie=async()=>{await expect.poll(()=>page.evaluate(()=>!!C.rg&&!C.rg.on),{timeout:90000*ZF}).toBe(true);return page.evaluate(()=>{const r=C.rg,p=r.p,k=(i,j)=>p[i*3+j],up=[0,1,2].map(j=>k(2,j)+k(3,j)-k(0,j)-k(1,j)),z=[0,1,2].map(j=>k(3,j)-k(2,j)+k(1,j)-k(0,j)),fy=up[2]*z[0]-up[0]*z[2];return{own:__zdbg().st().figs.get(C.ck)===F,off:Math.hypot((k(0,0)+k(1,0)+k(2,0)+k(3,0))/4-C.x,(k(0,2)+k(1,2)+k(2,2)+k(3,2))/4-C.y),low:Math.min(...Array.from({length:13},(_,i)=>k(i,1))),top:Math.max(k(0,1),k(2,1)),belly:Math.sign(fy),go:Math.hypot(C.x-C.sx,C.y-C.sy),
   car:Array.from({length:13},(_,i)=>{const x=k(i,0)-B.c.x,y=k(i,2)-B.c.y,c=Math.cos(B.c.a),s=Math.sin(B.c.a);return Math.abs(x*c+y*s)<21&&Math.abs(-x*s+y*c)<9&&k(i,1)<9.5}).filter(Boolean).length}})};
 await kill('p',1,80);const a=await lie();expect(a.own).toBe(true);expect(a.off).toBeLessThan(6);expect(a.low).toBeGreaterThan(.5);expect(a.top).toBeLessThan(12);expect(a.belly).toBe(1);
 await kill('p',-1,80);const b=await lie();expect(b.off).toBeLessThan(6);expect(b.belly).toBe(-1);
 await kill('s',1,80);const s=await lie();expect(s.go).toBeGreaterThan(25);expect(s.off).toBeLessThan(6);
 await kill('s',1,34);const c=await lie();expect(c.car).toBe(0);expect(c.low).toBeGreaterThan(.5);
 /* Fressen und Aufstehen: dieselbe Figur erhebt sich aus ihrer Lage */
 /* jedes Bild messen: der Zustand dauert nur kurz */await page.evaluate(()=>{window.__up=0;const q=()=>{if((()=>{/* genau diese Figur: andere Tote stehen zufällig (8 %) von selbst auf */const z=__zdbg().zs.find(z=>!z.dead&&z.again&&__zdbg().st().figs.get('z'+z.id)===F),f=z&&F;return !!f&&__zdbg().RAG.rise>0&&!f.userData.rgB&&Math.abs(f.quaternion.x)+Math.abs(f.quaternion.z)<.02})())__up=1;if(!__up)requestAnimationFrame(q)};q();C.rz=C.t+.2});await expect.poll(()=>page.evaluate(()=>__up),{timeout:90000*ZF}).toBe(1);
 /* acht auf einmal: höchstens sechs rechnen */
 expect(await page.evaluate(async()=>{const d=__zdbg(),n=B.n;for(const z of d.zs)z.dead=1;const L=[];for(let i=0;i<8;i++){const z=d.mkZ('walker',B.c.x+n[0]*(50+(i%4)*14)+n[1]*(i<4?-20:20),B.c.y+n[1]*(50+(i%4)*14)-n[0]*(i<4?-20:20),1,false);z.rise=1;z.sp=0;z.hp=10;d.zs.push(z);L.push(z)}for(let k=0;k<300&&!L.every(z=>d.st().figs.get('z'+z.id));k++)await new Promise(r=>setTimeout(r,50));for(const z of L){d.setHK('e');d.hurtZ(z,1e6,true,1,0)}let m=0;const ids=new Set(L.map(z=>z.id)),cs=()=>d.corpses.filter(c=>ids.has(c.zid));for(let k=0;k<200;k++){await new Promise(r=>setTimeout(r,25));m=Math.max(m,d.RAG.on.length);if(cs().every(c=>c.rg))break}return[m,cs().filter(c=>c.rg).length]})).toEqual([6,8]);
 /* Spieler am Boden und wieder auf */
 const me=()=>page.evaluate(()=>{const f=__zdbg().st().figs.get('me'),u=f.userData;return[!!u.rg,u.rg?!u.rg.on:null,Math.abs(f.quaternion.x)+Math.abs(f.quaternion.z)>.4]});
 await page.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.P.rgI=[0,26,0];d.P.dead=30;d.P.dnS=1});await expect.poll(me,{timeout:120000*ZF}).toEqual([true,true,true]);await page.evaluate(()=>{const d=__zdbg();d.P.dead=0;d.P.dnS=0});await expect.poll(me,{timeout:15000*ZF}).toEqual([false,null,false]);
 /* Niedrig: feste Pose aus Treffer 03 */
 await page.evaluate(()=>{const d=__zdbg();d.me.opt={...d.me.opt,q:0}});await kill('s',1,80);await expect.poll(()=>page.evaluate(()=>C.t>1&&!C.rg&&Math.abs(F.rotation.z)>1.4),{timeout:20000*ZF}).toBe(true);
 expect(g.errors).toEqual([]);await g.context.close();
});
for(const [dev,vp,pc] of [['phone',{width:390,height:844}],['PC',{width:1366,height:768},true]])test('world and sound 02 '+dev+': weeds, trodden grass, blinking lights; steps by ground, breath, heartbeat, ringing ears, echo inside',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,vp,pc),{page}=g;await clean(page);await page.mouse.click(5,Math.round(vp.height*.4));
 const w=await page.evaluate(()=>{const d=__zdbg(),w=d.W02,s=d.st();d.dbgSet('hrdT',1e9);setInterval(()=>{for(const z of __zdbg().zs)z.dead=1},40);return{wild:w.wild,shr:w.shr,tl:w.tl,n:s.tufts.count,road:w.sp.filter(q=>d.blk(q[0],q[1])).length,base:w.tlP.filter(q=>d.inBase(q[0],q[1])).length}});
 expect(w.wild).toBeGreaterThan(700);expect(w.shr).toBeGreaterThan(80);expect(w.tl).toBeGreaterThan(20);expect(w.road).toBe(0);expect(w.base).toBe(0);
 /* Ampeln blinken */await page.evaluate(()=>{window.__bl=new Set();const f=()=>{__bl.add(__zdbg().st().tl[0].on);requestAnimationFrame(f)};f()});await expect.poll(()=>page.evaluate(()=>__bl.has(0)&&__bl.has(1))).toBe(true);
 /* Gras: über ein Büschel laufen drückt es platt, es richtet sich wieder auf */
 expect(await page.evaluate(async()=>{const d=__zdbg(),T=d.st().trm;let i=0;while(!d.freeC(T.P[i*2],T.P[i*2+1],20))i++;const x=T.P[i*2],y=T.P[i*2+1],w=c=>new Promise(r=>{const t=performance.now(),q=()=>c()||performance.now()-t>15000?r():setTimeout(q,20);q()});d.P.x=x-40;d.P.y=y;await new Promise(r=>setTimeout(r,900));for(let k=0;k<4;k++){d.P.x=x+(k%2?-40:0);d.P.y=y;const v=T.A.array[i];await w(()=>k%2?T.l.get('me')[0]<x-30:T.A.array[i]>v)}d.P.x=x-60;const m=T.A.array[i];await w(()=>T.A.array[i]<m-.02);return[m>.5,T.A.array[i]<m]})).toEqual([true,true]);
 /* Boden je Ort */
 const gr=await page.evaluate(()=>{const d=__zdbg(),R=d.MAP.props.find(q=>q[0]==='rail')[1],k=new Set();for(let y=100;y<d.MAP.H-100;y+=60)for(let x=100;x<d.MAP.W-100;x+=60)k.add(d.sndG(x,y));let rail=0;for(let i=1;i<10;i++)if(d.sndG(R[0]+(R[2]-R[0])*i/10,R[1]+(R[3]-R[1])*i/10)==='gravel')rail++;return{k:[...k],rail,ug:d.sndIn(d.UG.X,d.UG.x0)}});
 for(const q of ['stone','grass','wood','gravel'])expect(gr.k).toContain(q);expect(gr.rail).toBeGreaterThan(6);
 /* Klänge: laufen, sprinten, wenig Leben, Explosion, Hall */
 await expect.poll(()=>page.evaluate(()=>!!__zdbg().AC)).toBe(true);
 await page.evaluate(()=>{const d=__zdbg();for(const [k,v] of [['mv',1],['spr',true],['sprT',2]])Object.defineProperty(d.P,k,{configurable:true,get:()=>v,set(){}})});await expect.poll(()=>page.evaluate(()=>{const s=__zdbg().SND2;return s.steps>2&&!!s.g}),{timeout:90000*ZF}).toBe(true);await page.evaluate(()=>{for(const [k,v] of [['mv',0],['spr',false],['sprT',0]])Object.defineProperty(__zdbg().P,k,{configurable:true,writable:true,enumerable:true,value:v})});
 await page.evaluate(()=>{const d=__zdbg();window.__hp=setInterval(()=>{d.P.hp=d.S().maxHp*.15},5)});await expect.poll(()=>page.evaluate(()=>__zdbg().SND2.hb>1),{timeout:90000*ZF}).toBe(true);await page.evaluate(()=>{const d=__zdbg();clearInterval(__hp);d.P.hp=d.S().maxHp});
 expect(await page.evaluate(()=>{const d=__zdbg(),s=d.SND2,a=s.ear;d.boomEar(d.P.x+60,d.P.y);const b=s.ear;d.boomEar(d.P.x+600,d.P.y);return[b-a,s.ear-b]})).toEqual([1,0]);
 expect(await page.evaluate(async()=>{const d=__zdbg(),b=d.world().blds.find(b=>b.ent&&d.sndIn(b.cx,b.cy));await new Promise(r=>setTimeout(r,300));d.shotSnd(b.cx,b.cy);const i=d.SND2.env;await new Promise(r=>setTimeout(r,300));d.shotSnd(d.P.x,d.P.y);return[!!i,d.SND2.env]})).toEqual([true,'']);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('zombies 08: crowds knock each other over, nobody sticks behind a shop window or a locked door, retreat into houses at dawn and out again at night',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;await clean(page);
 await page.evaluate(()=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),aatk:0,aatk2:0};d.dbgSet('hrdT',1e9);window.only=(...L)=>{for(const z of __zdbg().zs)if(!L.includes(z))z.dead=1;d.P.hp=1e6;d.P.grabCd=1e9}});
 /* Schaufenster: Zombie steht drinnen an der türfernen Wand, Spieler davor auf der Straße; er muss in jedem Haus durch die Tür hinausfinden */
 const win=await page.evaluate(()=>{const d=__zdbg(),out=[];for(let rep=0;rep<5;rep++)for(const b of d.world().blds){if(!b.ent||!b.door||!b.dn||b.room||b.inn||d.isLocked(b)||Math.max(Math.abs(b.cx-d.BX),Math.abs(b.cy-d.BY))<d.BHM+200)continue;let q=null;for(let k=0;k<24&&!q;k++){const a=k*.262,c=Math.cos(a),s=Math.sin(a);if(c*b.dn[0]+s*b.dn[1]>.2)continue;let r=0;while(r<300&&d.inPoly(b.cx+c*r,b.cy+s*r,b.p))r+=2;const i=[b.cx+c*(r-16),b.cy+s*(r-16)],o=[b.cx+c*(r+30),b.cy+s*(r+30)];if(d.freeC(i[0],i[1],8)&&d.freeC(o[0],o[1],14)&&d.findPath(i[0],i[1],o[0],o[1]))q={i,o}}if(!q)continue;
   only();d.P.x=q.o[0];d.P.y=q.o[1];d.P.vx=d.P.vy=0;d.tick(.1);const z=d.mkZ('walker',q.i[0],q.i[1],1,false);z.rise=1;z.sp=110;z.hp=z.max=1e6;__zdbg().zs.push(z);out.push([b.id,+d.tick(25,()=>{only(z);d.P.x=q.o[0];d.P.y=q.o[1];z.aggro=Math.max(z.aggro||0,5);return !d.inPoly(z.x,z.y,b.p)}).toFixed(1)]);z.dead=1}return out});
 expect(win.length).toBeGreaterThan(9);for(const w of win)expect(w[1],JSON.stringify(win)).toBeGreaterThanOrEqual(0);
 /* Gedränge */
 const jam=await page.evaluate(()=>{const d=__zdbg();let o=null;for(let y=200;y<d.MAP.H-200&&!o;y+=40)for(let x=300;x<d.MAP.W-300&&!o;x+=40)if(Math.max(Math.abs(x-d.BX),Math.abs(y-d.BY))>d.BHM+250&&Array.from({length:9},(_,i)=>i).every(i=>[-30,0,30].every(v=>d.freeC(x-i*30,y+v,14))))o=[x,y];only();d.tick(.1);d.P.x=o[0];d.P.y=o[1];const L=[],n0=d.Z8.jam;window.__zJam=1;window.__zFall=0;for(let i=0;i<10;i++){const z=d.mkZ('walker',o[0]-110-(i>>1)*20,o[1]+(i%2?11:-11),1,false);z.rise=1;z.aggro=7;z.hu=1;z.hd=z.dir=0;z.dmg=0;z.hp=z.max=1e6;__zdbg().zs.push(z);L.push(z)}let mx=0;const hold=()=>{only(...L);d.P.x=o[0];d.P.y=o[1]};d.tick(5,()=>{hold();mx=Math.max(mx,L.filter(z=>z.fall>0).length)});const n=d.Z8.jam-n0;window.__zJam=0;const up=d.tick(6,()=>{hold();return L.every(z=>!(z.fall>0))});delete window.__zJam;delete window.__zFall;for(const z of L)z.dead=1;return{jam:n,mx,up}});
 expect(jam.jam).toBeGreaterThan(1);expect(jam.mx).toBeLessThan(6);expect(jam.up).toBeGreaterThanOrEqual(0);
 /* Morgens hinein, nachts hinaus */
 const day=await page.evaluate(()=>{const d=__zdbg(),W=d.world(),b=W.blds.find(b=>b.ent&&b.door&&b.dn&&!b.room&&!d.isLocked(b)&&Math.max(Math.abs(b.cx-d.BX),Math.abs(b.cy-d.BY))>d.BHM+300&&d.freeC(b.door[0]+b.dn[0]*70,b.door[1]+b.dn[1]*70,20));let P0=null;for(let r=420;r<700&&!P0;r+=20)for(let k=0;k<24&&!P0;k++){const x=b.cx+Math.cos(k*.262)*r,y=b.cy+Math.sin(k*.262)*r;if(d.freeC(x,y,14)&&!d.inBase(x,y))P0=[x,y]}only();d.tick(.1);const L=[],hold=()=>{only(...L);d.P.x=P0[0];d.P.y=P0[1]};hold();for(let i=0;i<3;i++){const z=d.mkZ('walker',b.door[0]+b.dn[0]*70+(i-1)*14,b.door[1]+b.dn[1]*70,1,false);z.rise=1;z.sp=90;z.hp=z.max=1e6;__zdbg().zs.push(z);L.push(z)}
  d.dawnStart(777);const inn=d.tick(60,()=>{hold();return L.every(z=>z.home&&d.inPoly(z.x,z.y,W.blds.find(b=>b.id===z.home).p))}),stay=d.tick(20,hold)<0&&L.every(z=>z.home);
  d.op(B=>{B.traps=[]});d.tick(75,hold);d.dbgSet('toSpawn',5);d.dbgSet('phase','night');const out=d.tick(90,()=>{hold();return L.every(z=>!z.home&&!W.blds.some(b=>b.ent&&d.inPoly(z.x,z.y,b.p)))});return{inn,stay,out,st:L.map(z=>[z.x|0,z.y|0,z.home,z.rtH,!!z.rt])}});
 expect(day.inn,JSON.stringify(day)).toBeGreaterThanOrEqual(0);expect(day.stay).toBe(true);expect(day.out,JSON.stringify(day)).toBeGreaterThanOrEqual(0);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('interiors: bank, hardware store and mall storage can be entered; the vault needs a crowbar',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;await clean(page);
 /* Alle drei Häuser: Möbel vollständig, jede Kiste und jedes Regal von der Tür aus zu Fuß erreichbar (Tresorraum erst nach dem Aufbrechen) */
 const reach=()=>page.evaluate(()=>{const d=__zdbg(),out={};for(const b of d.blds.filter(b=>b.inn)){const D=[...b.furn.map(f=>[f.x,f.y,f.a,f.hw,f.hd])],ok=(x,y)=>d.freeC(x,y,9.6)&&!D.some(([X,Y,a,hw,hd])=>{const c=Math.cos(a),s=Math.sin(a),u=(x-X)*c+(y-Y)*s,v=-(x-X)*s+(y-Y)*c;return Math.hypot(Math.max(0,Math.abs(u)-hw),Math.max(0,Math.abs(v)-hd))<9.6})&&![b.crate,...b.cr2].some(o=>Math.hypot(o.x-x,o.y-y)<18.6);
  const key=(i,j)=>i+','+j,sx=b.door[0]+b.dn[0]*24,sy=b.door[1]+b.dn[1]*24,S=new Set([key(0,0)]),Q=[[0,0]],P=[];while(Q.length&&S.size<40000){const [i,j]=Q.pop(),x=sx+i*3,y=sy+j*3;P.push([x,y]);for(const [a,e] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a*3,Y=y+e*3,k=key(i+a,j+e);if(S.has(k)||X<b.x-30||Y<b.y-30||X>b.x+b.w+30||Y>b.y+b.h+30||!ok(X,Y))continue;S.add(k);Q.push([i+a,j+e])}}
  const L=[b.crate,...b.cr2,...b.furn.filter(f=>f.loot).map(f=>f.loot)];out[b.kind]={furn:b.furn.length===b.inn.f.length,start:ok(sx,sy),miss:L.filter(o=>!P.some(q=>Math.hypot(q[0]-o.x,q[1]-o.y)<24)).map(o=>o.vault?'vault':o.fk||'crate')}}return out});
 const r=await reach();expect(Object.keys(r).sort()).toEqual(['bank','baumarkt','mall']);for(const k of ['baumarkt','mall'])expect(r[k]).toEqual({furn:true,start:true,miss:[]});
 expect(r.bank.furn&&r.bank.start).toBe(true);expect(r.bank.miss.sort()).toEqual(['safe','safe','safe','vault']);
 /* hinein: Dach weg, Innenwände da, Straße ausgeblendet, Kamera näher */
 const go=(k,u,v)=>page.evaluate(([k,u,v])=>{const d=__zdbg(),b=d.blds.find(b=>b.inn&&b.kind===k),[x,y]=d.innP(b.inn,u,v);d.P.x=x;d.P.y=y;d.P.vx=d.P.vy=0;d.P.hp=1e6;d.me.opt={...(d.me.opt||{}),aatk:0};for(const z of d.zs)z.dead=1;return d.freeC(x,y,9.6)},[k,u,v]);
 for(const [k,u,v] of [['baumarkt',0,28],['mall',-20,-30],['bank',22,3]]){expect(await go(k,u,v)).toBe(true);await expect.poll(()=>page.evaluate(k=>{const s=__zdbg().st(),b=s.inB;return !!b&&b.kind===k&&!b.r3.roof.visible&&b.r3.innerW.visible&&b.r3.walls.scale.y<.5&&s.ci>.9&&!s.city.visible&&__zdbg().OCU.r.value===30&&__zdbg().OCU.y.value.x<3},k),{timeout:30000*ZF}).toBe(true)}
 /* Tresor: ohne Brecheisen nur ein Hinweis (auch Dietriche helfen nicht), mit Brecheisen auf, Schließfächer und Haupttresor erreichbar */
 const v=await page.evaluate(()=>{const d=__zdbg(),V=d.VLTS[0];d.me.tools={crow:0,pick:5};const a=d.nearest(),r={hint:a&&a.lab,shut:d.isLocked(V)};d.doAct({t:'lock',b:V},1);r.pick=d.isLocked(V);d.me.tools.crow=1;const n=d.nearest();r.lab=n.lab;d.doAct(n.o,1);r.open=!d.isLocked(V);r.free=d.freeC(V.door[0],V.door[1],9.6);return r});
 expect(v.hint).toContain('nur mit Brecheisen');expect([v.shut,v.pick,v.open,v.free]).toEqual([true,true,true,true]);expect(v.lab).toContain('Tresorraum');expect((await reach()).bank.miss).toEqual([]);
 const cash=await page.evaluate(()=>{const d=__zdbg(),b=d.VLTS[0]&&d.blds.find(b=>b.vlt),o=b.cr2.find(o=>o.vault),n=d.drops.length;d.doAct(o,1);return{cd:o.cd,cash:d.drops.slice(n).some(q=>JSON.stringify(q).includes('cash'))}});expect(cash.cd).toBeGreaterThan(600);expect(cash.cash).toBe(true);
 /* Möbel geben Deckung; drinnen warten Zombies, einige dösen */
 expect(await page.evaluate(()=>{const d=__zdbg(),b=d.blds.find(b=>b.inn&&b.kind==='bank'),[x,y]=d.innP(b.inn,-15,-22);return d.covAt(x,y)!=null})).toBe(true);
 const zz=await page.evaluate(()=>{const d=__zdbg(),b=d.blds.find(b=>b.inn&&b.kind==='mall');d.P.x=b.door[0]+b.dn[0]*330;d.P.y=b.door[1]+b.dn[1]*330;for(const z of d.zs)z.dead=1;b.zT=0;d.indoorZ();const Z=d.zs.filter(z=>!z.dead&&z.home===b.id);return{n:Z.length,free:Z.every(z=>d.freeC(z.x,z.y,9)),types:Z.every(z=>z.type==='kriech'||z.dz>0)}});expect(zz.n).toBeGreaterThanOrEqual(5);expect(zz.free&&zz.types).toBe(true);
 expect(g.errors||[]).toEqual([]);await (g.context||page.context()).close();
});
test('report a problem: form from menu and settings, kept offline and sent later, own errors grouped and capped, admin tabs',async({browser})=>{
 test.setTimeout(240000*ZF);const got=[];let up=false;const hd={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
 const context=await browser.newContext({viewport:{width:360,height:640},isMobile:true,hasTouch:true});
 await context.route(STATRX,r=>{const q=r.request();if(!q.url().endsWith('/rest/v1/meldungen')||!up)return r.abort();if(q.method()==='POST')got.push(q.postDataJSON());return r.fulfill({status:201,headers:hd,body:''})});
 const page=await context.newPage();await page.addInitScript(()=>{for(const k of ['za_help','za_setup','za_dbg'])localStorage.setItem(k,'1');localStorage.setItem('za_name','Kalle');window.__STAT={url:'https://stat.fake.invalid'}});
 await page.goto(URL0,{waitUntil:'domcontentloaded'});await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000*ZF});
 // Hauptmenü, ohne Netz: Meldung bleibt im Gerät
 await page.locator('#goRm').click();await page.locator('#rmS').click();await expect(page.locator('#rmE')).toContainText('beschreibe');
 await page.locator('#rm [data-k="Grafik"]').click();await page.locator('#rmT').fill('Der Himmel flackert');await page.evaluate(()=>console.warn('Shader langsam bei a.b@example.org'));await page.locator('#rmS').click();
 await expect(page.locator('#rm')).toBeHidden();expect(await page.evaluate(()=>__zdbg().rmQ().length)).toBe(1);expect(got.length).toBe(0);
 // Netz wieder da: genau einmal gesendet
 up=true;await page.evaluate(()=>dispatchEvent(new Event('online')));await expect.poll(()=>got.length).toBe(1);await expect.poll(()=>page.evaluate(()=>__zdbg().rmQ().length)).toBe(0);
 const m=got[0];expect(m).toMatchObject({art:'meldung',kategorie:'Grafik',text:'Der Himmel flackert',name:'Kalle',modus:'solo',rolle:null,position:'Menü'});expect(m.bildschirm).toContain('360×640');expect(m.warnungen.some(w=>w.includes('Shader langsam bei [E-Mail]'))).toBe(true);expect(m.warnungen.length).toBeLessThanOrEqual(20);
 // im Spiel über die Einstellungen
 await page.locator('#goSolo').click();await page.locator('#slotP [data-s="new"]').click();await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:60000*ZF});await storyWeg(page);
 await page.evaluate(()=>openSheet('opt'));await page.locator('#body [data-a="rm"]').click();await expect(page.locator('#rm')).toBeVisible();const bx=await page.locator('#rmS').boundingBox();expect(bx.y+bx.height).toBeLessThanOrEqual(640);
 await page.locator('#rmT').fill('wasd steckt fest');await page.locator('#rmS').click();await expect.poll(()=>got.length).toBe(2);expect(got[1].fps).toBeGreaterThan(0);expect(got[1].position).toMatch(/^\d+, \d+/);
 // Fehler: gleiche zusammengefasst, höchstens fünf Berichte
 await page.evaluate(()=>{for(let i=0;i<12;i++)setTimeout(()=>{throw Error('Kaputt '+i)},0);for(const w of ['A','B','C','D','E','F'])Promise.reject(Error('Weg '+w))});
 await expect.poll(()=>got.filter(g=>g.art==='auto').length,{timeout:20000*ZF}).toBe(5);await page.waitForTimeout(1500);const au=got.filter(g=>g.art==='auto');expect(au.length).toBe(5);expect(au.find(g=>g.text.includes('Kaputt')).anzahl).toBe(12);expect(new Set(got.map(g=>g.id)).size).toBe(got.length);await context.close();
 // Panel: neueste zuerst, Filter, erledigt, löschen, Fehler gruppiert
 const db=got.map((g,i)=>({...g,erledigt:false,erstellt:new Date(Date.now()-i*6e4).toISOString()}));db.push({...db.find(g=>g.art==='auto'&&g.anzahl===12),id:'11111111-1111-4111-8111-111111111111',anzahl:3,name:'<img src=x>'});const calls=[];
 const c2=await browser.newContext({viewport:{width:1000,height:800}});await c2.route(/supabase\.co|adm\.fake\.invalid/,r=>{const q=r.request(),u=q.url();if(!u.startsWith('https://adm.fake.invalid'))return r.abort();calls.push([q.method(),u]);return r.fulfill({status:q.method()==='GET'?200:204,headers:{...hd,'content-type':'application/json'},body:q.method()!=='GET'?'':JSON.stringify(u.includes('/meldungen')?db:[])})});
 const a=await c2.newPage(),er=[];a.on('pageerror',e=>er.push(e.message));await a.addInitScript(()=>{window.__STAT_ADMIN={url:'https://adm.fake.invalid',key:'k'};sessionStorage.setItem('zm_admin',JSON.stringify({at:'a',rt:'r',exp:Date.now()+36e5}))});await a.goto(URL0+'admin.html');
 await a.getByRole('tab',{name:/Meldungen/}).click();await expect(a.locator('#meL .m')).toHaveCount(8);await expect(a.locator('#meL .m').first()).toContainText('Der Himmel flackert');await a.locator('#fK').selectOption('Grafik');await expect(a.locator('#meL .m')).toHaveCount(1);
 await a.locator('#meL .m').first().getByRole('button',{name:'Erledigt'}).click();await expect(a.locator('#meL .m')).toHaveCount(0);expect(calls.some(([m,u])=>m==='PATCH'&&u.includes(db[0].id))).toBe(true);
 await a.locator('#fK').selectOption('auto');await expect(a.locator('#meL .m')).toHaveCount(6);await a.getByRole('tab',{name:/Fehler/}).click();await expect(a.locator('#feL .m')).toHaveCount(5);await expect(a.locator('#feL .m').first()).toContainText('15×');
 const del=a.locator('#feL .m').first().locator('.del');await del.click();expect(calls.some(([m])=>m==='DELETE')).toBe(false);await del.click();await expect(a.locator('#feL .m')).toHaveCount(4);expect(calls.some(([m])=>m==='DELETE')).toBe(true);expect(er).toEqual([]);await c2.close();
});
test('cover: standing behind a car near a threat ducks, acid hurts less, shots go over it, sliding stays, walking leaves',async({browser})=>{
 test.setTimeout(240000*ZF);
 const g=await phoneGame(browser,{width:390,height:844}),{page,touch}=g;await clean(page);
 const at=(th,opt)=>page.evaluate(([th,opt])=>{const d=__zdbg(),W=d.world();for(const z of d.zs)z.dead=1;let b=null;for(const c of W.cars){if(Math.max(Math.abs(c.x-d.BX),Math.abs(c.y-d.BY))<d.BHM+150)continue;const nx=-Math.sin(c.a),ny=Math.cos(c.a);for(const s of [1,-1]){if([26,60,100,150,190].every(k=>d.freeC(c.x+nx*s*k,c.y+ny*s*k,14))&&[24,50,80,110].every(k=>d.freeC(c.x-nx*s*k,c.y-ny*s*k,14))){b={x:c.x-nx*s*24,y:c.y-ny*s*24,a:Math.atan2(ny*s,nx*s)};break}}if(b)break}window.__c=b;d.me.opt={...(d.me.opt||{}),aatk:opt,aloot:0};d.P.hp=1e6;d.covEnd();d.P.x=b.x;d.P.y=b.y;d.P.vx=d.P.vy=0;d.P.dir=window._y=b.a;window.__zz=null;if(th){const z=d.mkZ(th,b.x+Math.cos(b.a)*150,b.y+Math.sin(b.a)*150,1,false);z.rise=1;z.sp=0;z.dmg=0;z.keep=1;z.aggro=7;z.hp=z.max=1e6;d.zs.push(z);window.__zz=z}return !!b},[th,opt]);
 // Ohne Bedrohung bleibt die Figur stehen
 expect(await at(null,0)).toBe(true);await page.evaluate(()=>{window.__cv=0;window.__I=setInterval(()=>{const d=__zdbg();for(const z of d.zs)if(z!==window.__zz)z.dead=1;if(d.P.cov)window.__cv++},50)});await page.waitForTimeout(2500);expect(await page.evaluate(()=>window.__cv)).toBe(0);
 // Spucker auf der anderen Seite: hocken, Schild-Symbol
 await at('spitter',0);await expect.poll(()=>page.evaluate(()=>!!__zdbg().P.cov),{timeout:20000*ZF}).toBe(true);await expect(page.locator('#covI')).toBeVisible();expect((await page.evaluate(require('./hud6-check.cjs').boxes6)).bad).toEqual([]);await page.screenshot({path:test.info().outputPath('cov.png')});
 // Säure von drüben trifft viel schwächer als von der offenen Seite
 const q=await page.evaluate(()=>{const d=__zdbg(),c=window.__c,p={x:d.P.x,y:d.P.y,cv:true},X=Math.cos(c.a),Y=Math.sin(c.a),hit=s=>{d.P.hp=d.S().maxHp;d.P.sh=0;d.P.shT=0;const h=d.P.hp;d.dbgSet('acid',[{x:d.P.x,y:d.P.y,vx:0,vy:0,life:0,dmg:20,tw:'p',ox:d.P.x+X*150*s,oy:d.P.y+Y*150*s}]);d.updAcid(.01,false);return h-d.P.hp};return{over:hit(1),open:hit(-1),none:d.covF({...p,cv:false},p.x+X*150,p.y+Y*150)}});
 expect(q.none).toBe(1);expect(q.open).toBeGreaterThan(5);expect(q.over).toBeLessThan(q.open*.5);expect(q.over).toBeGreaterThan(0);
 // seitlich: gleiten und in Deckung bleiben
 await page.evaluate(()=>{window.__p=[__zdbg().P.x,__zdbg().P.y]});const ca=await page.evaluate(()=>window.__c.a);await touch('touchStart',195,600);await touch('touchMove',195-Math.sin(ca)*24,600+Math.cos(ca)*24);
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg(),c=window.__c;return !!d.P.cov&&(d.P.x-window.__p[0])*-Math.sin(c.a)+(d.P.y-window.__p[1])*Math.cos(c.a)>5}),{timeout:15000*ZF,intervals:[40]}).toBe(true);
 // zurück: Deckung verlassen
 await touch('touchMove',195-Math.cos(ca)*50,600-Math.sin(ca)*50);await expect.poll(()=>page.evaluate(()=>!__zdbg().P.cov&&!document.body.classList.contains('cov')),{timeout:15000*ZF,intervals:[40]}).toBe(true);await touch('touchEnd');
 // Auto-Angriff schießt über das Auto hinweg
 await page.evaluate(()=>{const d=__zdbg();d.me.inv.push({id:'tp1',k:'w',b:'pistol',r:0,u:0});d.me.ammo.p=200;d.me.mags={...(d.me.mags||{}),tp1:12}});await at('spitter',1);
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return !!d.P.cov&&d.item(d.me.eq.w)?.id==='tp1'&&window.__zz.hp<1e6}),{timeout:25000*ZF}).toBe(true);
 await page.evaluate(()=>clearInterval(window.__I));expect(g.errors).toEqual([]);await g.context.close();
});
test('one thumb: floating stick, sprint, auto attack while running, weapon choice, loot on release with kept progress, tapping, auto food',async({browser})=>{
 test.setTimeout(300000*ZF);
 const g=await phoneGame(browser,{width:390,height:844}),{page,touch}=g,X=230,Y=620;
 await clean(page);
 // Stick erscheint unter dem Daumen, Loslassen = weg. Sprint 01: ganz außen bleibt Gehen, Doppeltipp und halten = Sprint mit Ring; Knopf und Joystickrand sind wählbar
 await touch('touchStart',X,Y);const kb=await page.locator('#knobBase').boundingBox();expect(Math.abs(kb.x+kb.width/2-X)).toBeLessThan(3);expect(Math.abs(kb.y+kb.height/2-Y)).toBeLessThan(3);
 await touch('touchMove',X,Y+25);await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return d.P.mv>.3&&!d.P.spr})).toBe(true);
 await touch('touchMove',X,Y+75);await page.evaluate(()=>{window.__sp=0;window.__si9=setInterval(()=>{if(__zdbg().P.spr)__sp++},20)});await page.waitForTimeout(1500);expect(await page.evaluate(()=>{clearInterval(__si9);return[__sp,__zdbg().P.mv>.5]}),'the edge does not sprint').toEqual([0,true]);
 await touch('touchEnd');await expect(page.locator('#knobBase')).toBeHidden();await page.waitForTimeout(500);
 {const dbl=()=>Promise.all([touch('touchStart',X,Y),touch('touchEnd'),touch('touchStart',X,Y+4)]),ring=()=>page.evaluate(()=>[!!__zdbg().P.spr,document.querySelector('#knobBase').classList.contains('spr'),+getComputedStyle(document.querySelector('#knobBase'),'::after').opacity>.3]);
  /* braucht ein Bild auf dem Prüfrechner ohne Grafikkarte über 200 ms, bricht der Browser die Berührung ab (pointercancel): dann die Geste wiederholen wie ein Mensch */const hold=async()=>{for(let i=0;i<4;i++){await dbl();await touch('touchMove',X,Y+40);for(let k=0;k<20*ZF;k++){if((await ring())[0]){await page.waitForTimeout(600);if((await ring())[0])return;break}await page.waitForTimeout(100)}await touch('touchEnd');await page.waitForTimeout(700)}};
  await hold();await expect.poll(ring,{timeout:15000*ZF}).toEqual([true,true,true]);await page.screenshot({path:test.info().outputPath('sprint-ring.png')});await touch('touchEnd');await expect.poll(ring).toEqual([false,false,false]);
  await page.waitForTimeout(600);await touch('touchStart',X,Y);await touch('touchMove',X,Y+40);await page.waitForTimeout(500);expect((await ring())[0],'one touch only walks').toBe(false);await touch('touchEnd');
  /* Rex unter dem Daumen: Doppeltipp sprintet und öffnet nichts, ein einzelner Tipp öffnet weiterhin sein Fenster */
  await page.evaluate(([x,y])=>{window.__rx=setInterval(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const w=scr2world(x,y,8);if(d.DOG&&w){d.DOG.away=0;d.DOG.x=w[0];d.DOG.y=w[1]}},15)},[X,Y]);
  await page.waitForTimeout(700);expect(await page.evaluate(([x,y])=>tapCands(x,y).length>0,[X,Y]),'something to tap under the thumb').toBe(true);await hold();await expect.poll(async()=>(await ring())[0],{timeout:15000*ZF}).toBe(true);await page.waitForTimeout(500);expect(await page.locator('#dogP.on,#pop.on').count(),'the double tap opens nothing').toBe(0);await touch('touchEnd');
  await page.waitForTimeout(700);await Promise.all([touch('touchStart',X,Y),touch('touchEnd')]);await expect(page.locator('#dogP.on')).toHaveCount(1);await page.evaluate(()=>{clearInterval(__rx);document.querySelector('#dogP').classList.remove('on')});await page.waitForTimeout(500);
  await page.evaluate(()=>setOptDev('spm',1));const b=await page.locator('#bSpr').boundingBox();expect(b.x+b.width).toBeLessThanOrEqual(390);expect(await page.evaluate(()=>['#bAtk','#bAct','#bSwp'].every(q=>getComputedStyle(document.querySelector(q)).display==='none'))).toBe(true);const T=(t,p)=>g.cdp.send('Input.dispatchTouchEvent',{type:t,touchPoints:p.map(([x,y,id])=>({x,y,id}))}),B=[b.x+b.width/2,b.y+b.height/2];
  await T('touchStart',[[150,Y,1]]);await T('touchMove',[[150,Y+40,1]]);await page.waitForTimeout(400);expect((await ring())[0]).toBe(false);await T('touchStart',[[150,Y+40,1],[...B,2]]);await expect.poll(ring,{timeout:15000*ZF}).toEqual([true,true,true]);await page.screenshot({path:test.info().outputPath('sprint-knopf.png')});await T('touchEnd',[]);
  await page.evaluate(()=>setOptDev('spm',2));await expect(page.locator('#bSpr')).toBeHidden();await touch('touchStart',X,Y);await touch('touchMove',X,Y+75);await expect.poll(async()=>(await ring())[0],{timeout:15000*ZF}).toBe(true);await touch('touchEnd');await page.evaluate(()=>setOptDev('spm',0))}
 // Freie Stelle an einem Baum: Loslassen fällt ihn, Bewegen bricht ab, der Fortschritt bleibt
 await page.evaluate(()=>{const d=__zdbg(),T=d.trees.filter(t=>!(t.cd>0)&&Math.max(Math.abs(t.x-d.BX),Math.abs(t.y-d.BY))>d.BH+120).sort((a,b)=>Math.hypot(a.x-d.BX,a.y-d.BY)-Math.hypot(b.x-d.BX,b.y-d.BY));
  for(const t of T){const x=t.x+30,y=t.y;if(!d.freeC(x,y,16))continue;d.P.x=x;d.P.y=y;d.P.vx=d.P.vy=0;const n=d.nearest();if(n&&n.o===t){window.__t=t;t.hp=9;break}}for(const z of d.zs)z.dead=1});
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;return d.P.actKey===window.__t&&d.P.act>.15}),{intervals:[30]}).toBe(true);
 await touch('touchStart',X,Y);await touch('touchMove',X+22,Y);
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return !d.inp.act&&d.TH.keep.has(window.__t)&&d.TH.keep.get(window.__t)[0]>.1}),{intervals:[30]}).toBe(true);
 await touch('touchEnd');await page.evaluate(()=>{const d=__zdbg();d.P.x=window.__t.x+30;d.P.y=window.__t.y;d.P.vx=d.P.vy=0});
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;return window.__t.hp<9&&(d.me.bag.wood>0||d.drops.length>0)}),{timeout:20000*ZF}).toBe(true);
 // Zombie kommt: Looten bricht ab, Kampf läuft von selbst – auch beim Laufen; nah Messer, fern Pistole
 await page.evaluate(()=>{const d=__zdbg();d.me.inv.push({id:'tp1',k:'w',b:'pistol',r:0,u:0});d.me.ammo.p=200;d.me.mags={...(d.me.mags||{}),tp1:12};d.P.hp=1e6;window.__near=(dx,ty='brute')=>{for(const z of d.zs)z.dead=1;const D=__zdbg();let best=null;for(let k=0;k<24&&!best;k++){const a=k*.26,x=D.P.x+Math.cos(a)*dx,y=D.P.y+Math.sin(a)*dx;if(D.freeC(x,y,14)&&D.losF(D.P.x,D.P.y,x,y,4))best=[x,y]}const z=D.mkZ(ty,best[0],best[1],1,false);z.rise=1;z.hp=z.max=1e5;z.sp=0;z.aggro=7;D.zs.push(z);window.__z=z}});
 await page.evaluate(()=>window.__near(190));
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return d.item(d.me.eq.w)?.id==='tp1'&&window.__z.hp<1e5&&!d.TH.l}),{timeout:20000*ZF}).toBe(true);
 await page.evaluate(()=>{window.__h=window.__z.hp;window.__p=[__zdbg().P.x,__zdbg().P.y]});
 await touch('touchStart',X,Y);await touch('touchMove',X+30,Y);
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return d.TH.a===1&&d.P.mv>.2&&Math.hypot(d.P.x-window.__p[0],d.P.y-window.__p[1])>10&&window.__z.hp<window.__h}),{timeout:20000*ZF,intervals:[60]}).toBe(true);
 await touch('touchEnd');await page.evaluate(()=>window.__near(48));
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return d.idef(d.item(d.me.eq.w)).ty==='m'&&window.__z.hp<1e5}),{timeout:20000*ZF}).toBe(true);
 // Gefahrenpfeil: Zombie hinter der Kamera
 await page.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const z=d.mkZ('walker',d.P.x-Math.cos((-Math.PI/2))*330,d.P.y-Math.sin((-Math.PI/2))*330,1,false);z.rise=1;z.sp=0;d.zs.push(z)});
 await expect.poll(()=>page.evaluate(()=>__zdbg().dangerN)).toBeGreaterThan(0);
 // Antippen in der Base: Gebäude öffnet sein Fenster
 await page.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const o=d.baseObs.find(o=>o.k==='workshop');let b=null;for(let r=o.fd/2+30;r<140&&!b;r+=10)for(const a of [1.57,1.2,1.94,.8,2.34]){const x=o.cx+Math.cos(a)*r,y=o.cy+Math.sin(a)*r;if(d.freeC(x,y,14)){b=[x,y];break}}[d.P.x,d.P.y]=b;d.P.vx=d.P.vy=0;window._y=Math.atan2(o.cy-d.P.y,o.cx-d.P.x)});
 await expect.poll(async()=>{const f=()=>page.evaluate(()=>{const d=__zdbg(),o=d.baseObs.find(o=>o.k==='workshop');return d.proj3(o.cx,14,o.cy)}),a=await f();await page.waitForTimeout(250);const b=await f();return b[0]>20&&b[0]<370&&b[1]>200&&b[1]<740&&Math.hypot(a[0]-b[0],a[1]-b[1])<1.5}).toBe(true);
 const at=await page.evaluate(()=>{const d=__zdbg(),o=d.baseObs.find(o=>o.k==='workshop'),q=d.proj3(o.cx,14,o.cy);return[q[0],q[1]]});/* Hauptthread beim Tippen 600 ms blockiert (Ruckler): der kurze Tipp muss trotzdem zählen */const lag=page.evaluate(()=>new Promise(r=>addEventListener('pointerdown',()=>{const t=performance.now();while(performance.now()-t<600);r()},{once:true,capture:true})));await page.waitForTimeout(100);await Promise.all([touch('touchStart',at[0],at[1]),touch('touchEnd')]);await lag;
 await expect(page.locator('#pop')).toHaveClass(/on/,{timeout:20000*ZF});await expect(page.locator('#pop')).toContainText('Werkstatt');await page.evaluate(()=>document.querySelector('#scrim').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true})));
 // Auto-Essen und -Trinken
 await page.evaluate(()=>{const d=__zdbg();d.me.hun=20;d.me.thi=20;d.me.bag.food=20;d.me.h2o=3});
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return d.me.hun>60&&d.me.thi>60}),{timeout:15000*ZF}).toBe(true);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('grafik 09: cascade and footbridge, fractal trees with cut-out leaves, cracked ground, soft shadows, light chain without shader errors, battery mode stays cheap',async({browser})=>{
 test.setTimeout(240000*ZF);
 for(const full of [false,true]){const o=full?{viewport:{width:640,height:360}}:{viewport:{width:390,height:844},isMobile:true,hasTouch:true},context=await browser.newContext(o),page=await context.newPage(),errors=[];await context.route(/supabase\.co/,r=>r.abort());page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/THREE\.WebGLProgram|GL_INVALID|Shader Error|incomplete/i.test(m.text()))errors.push(m.text().slice(0,400))});
  await page.addInitScript(f=>{for(const k of ['za_help','za_setup','za_dbg'])localStorage.setItem(k,'1');if(f)localStorage.setItem('za_fx9','1');localStorage.setItem('za_devopt',JSON.stringify(f?{q:2,film:1,sh:2}:{q:0}))},full);
  await page.goto(URL0,{waitUntil:'domcontentloaded'});await page.locator('#goSolo').click({timeout:60000*ZF});await page.locator('#slotP [data-s="new"]').click();await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:60000*ZF});
  await page.evaluate(()=>{setInterval(()=>{const d=__zdbg();d.P.hp=1e6;d.dbgSet('hrdT',1e9);for(const z of d.zs)z.dead=1;if(window.__at){d.P.x=__at[0];d.P.y=__at[1];window._y=-2}},40)});
  // Ort: Wasser und Fels sperren, der Steg ist begehbar und für Zombies erreichbar; wer im Wasser steht, kommt ans Ufer
  const w=await page.evaluate(()=>{const d=__zdbg(),k=d.C9.dk,c=Math.cos(k.a),n=Math.sin(k.a),walk=[];for(let u=-k.hl-14;u<=k.hl+14;u+=4)walk.push(d.freeC(k.x+c*u,k.y+n*u,10));const p=d.C9.pts[24],o={x:p.x,y:p.y};return{walk:walk.every(Boolean),wet:d.C9.pts.filter(q=>!d.C9.inDeck(q.x,q.y,5)).every(q=>d.blk(q.x,q.y)),rail:d.blk(k.x-n*k.hw,k.y+c*k.hw),out:d.c9Out(o)&&d.freeC(o.x,o.y,9),base:d.C9.pts.concat(d.C9.rocks).every(q=>Math.max(Math.abs(q.x-d.BX),Math.abs(q.y-d.BY))>d.world().BHM+24&&!d.blds.some(b=>q.x>b.x-6&&q.x<b.x+b.w+6&&q.y>b.y-6&&q.y<b.y+b.h+6)),trees:d.g5N.tree9,c9:d.g5N.c9}});
  expect(w).toMatchObject({walk:true,wet:true,rail:true,out:true,base:true});expect(w.trees.lv).toBe(5);expect(w.trees.br).toBeGreaterThan(60);expect(w.c9.lp).toBe(4);
  await page.evaluate(()=>{{const k=__zdbg().C9.dk;window.__at=[k.x+Math.cos(k.a)*60,k.y+Math.sin(k.a)*60]}});await expect.poll(()=>page.evaluate(()=>{const s=__zdbg().W3;return !!s.c9G&&s.c9G.visible&&s.spG.visible&&s.wtU.tm.value>0}),{timeout:60000*ZF}).toBe(true);
  const s=await page.evaluate(()=>{const d=__zdbg(),s=d.W3;let n=0;for(const k of s.tr9)for(const q of k)n+=q.bark.count;return{lv:d.G9L(),px:d.PX9(),n,cut:s.lfM.alphaTest>0,grid:!!(s.gr9&&s.gr9.visible),flat:s.gr.visible,bump:!!s.facM.bumpMap,chain:!!d.Q9&&d.Q9.b.length}});
  expect(s).toMatchObject(full?{lv:2,px:1,cut:true,grid:true,flat:false,bump:true,chain:5}:{lv:0,px:0,cut:true,grid:false,flat:true,bump:false,chain:false});expect(s.n).toBeGreaterThan(5);
  // Nacht: Laternen am Steg leuchten; mit Lichtkette überstrahlt (HDR), auf Niedrig als weicher Lichthof
  await page.evaluate(()=>{const d=__zdbg();d.dbgSet('coreHp',1e6);d.dbgSet('toSpawn',50);d.dbgSet('phase','night')});
  await expect.poll(()=>page.evaluate(f=>{const s=__zdbg().W3;return f?s.lnM.color.r>1.5:s.halo.visible&&s.haloM.opacity>.1},full),{timeout:60000*ZF}).toBe(true);
  expect(errors).toEqual([]);await context.close()}
});
test('desktop 01: tactical HUD, auto loot and auto attack, mouse click goes first, clicking works like tapping, F is instant, cover and rooms',async({browser})=>{
 test.setTimeout(300000*ZF);const {boxes6}=require('./hud6-check.cjs'),g=await phoneGame(browser,{width:1366,height:768},true),{page}=g,shot=n=>page.screenshot({path:test.info().outputPath(n+'.png')});
 const ok=async()=>expect((await page.evaluate(boxes6)).bad).toEqual([]);
 // Altes PC-HUD ist weg, Hinweis auf die Tasten an Menü und Rucksack
 expect(await page.evaluate(()=>[document.body.className.includes('ls'),...['#btns','#knobBase','#res','#bSet','#rcol','#hunb','#lcolT'].map(s=>{const e=document.querySelector(s);return !!e&&getComputedStyle(e).display!=='none'&&e.offsetParent!==null}),document.querySelector('#bMen').dataset.k,document.querySelector('#bBag').dataset.k])).toEqual([true,false,false,false,false,false,false,false,'M','I']);await ok();await shot('tag');
 await page.evaluate(()=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),mlock:0};window.__K=setInterval(()=>{const d=__zdbg();for(const z of d.zs)if(!z.keep)z.dead=1;d.P.hp=1e6;d.P.sh=0;d.dbgSet('hrdT',1e9)},40)});
 // Stehen bleiben plündert, Weglaufen bricht ab, E macht es bei abgeschalteter Automatik sofort
 await page.evaluate(()=>{const d=__zdbg(),T=d.cars.filter(c=>!(c.cd>0)&&!c.cont&&Math.max(Math.abs(c.x-d.BX),Math.abs(c.y-d.BY))>d.BHM+150);for(const c of T){const n=[-Math.sin(c.a),Math.cos(c.a)],x=c.x+n[0]*30,y=c.y+n[1]*30;if(![0,40,80,120].every(k=>d.freeC(x+n[0]*k,y+n[1]*k,14)))continue;d.P.x=x;d.P.y=y;d.P.vx=d.P.vy=0;const q=d.nearest();if(q&&q.o===c){window.__c=c;window.__n=n;window._y=Math.atan2(n[1],n[0]);break}}});
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return d.TH.l===1&&d.P.actKey===__c&&d.P.act>.2}),{timeout:60000*ZF,intervals:[40]}).toBe(true);await expect(page.locator('#hint')).toHaveAttribute('data-k','F');await ok();await shot('loot');
 await page.keyboard.down('w');await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return !d.TH.l&&!d.inp.act}),{intervals:[40]}).toBe(true);await page.keyboard.up('w');
 await page.evaluate(()=>{const d=__zdbg();d.me.opt.aloot=0;d.P.x=__c.x+__n[0]*30;d.P.y=__c.y+__n[1]*30;d.P.vx=d.P.vy=0});await page.waitForTimeout(700);expect(await page.evaluate(()=>__zdbg().inp.act)).toBe(false);
 await page.keyboard.down('f');await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return d.inp.act&&d.P.actKey===__c&&d.P.act>.1}),{intervals:[40]}).toBe(true);await page.keyboard.up('f');await expect.poll(()=>page.evaluate(()=>__zdbg().inp.act)).toBe(false);
 // Auto-Angriff auf den Zombie links; ein Klick nach rechts geht vor und überschreibt das Auto-Ziel, danach übernimmt die Automatik wieder
 await page.evaluate(()=>{const d=__zdbg();d.P.x=__c.x+__n[0]*95;d.P.y=__c.y+__n[1]*95;d.P.vx=d.P.vy=0;const a=(-Math.PI/2)-1.2,z=d.mkZ('brute',d.P.x+Math.cos(a)*30,d.P.y+Math.sin(a)*30,1,false);z.rise=1;z.sp=0;z.hp=z.max=1e6;z.keep=1;z.aggro=7;d.zs.push(z);window.__z=z;window.__zp=[z.x,z.y];setInterval(()=>{if(__z.keep){__z.x=__zp[0];__z.y=__zp[1]}},30)});
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return d.TH.a===1&&d.TH.foe===__z&&__z.hp<1e6}),{timeout:15000*ZF}).toBe(true);await ok();await shot('kampf');
 const to=await page.evaluate(()=>{const d=__zdbg(),a=(-Math.PI/2)+.9;const q=d.proj3(d.P.x+Math.cos(a)*90,14,d.P.y+Math.sin(a)*90);return[q[0],q[1]]});await page.mouse.move(to[0],to[1]);await page.mouse.down();
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return !d.TH.foe&&d.TH.a===0&&d.inp.atk&&Math.cos(d.P.dir-(-Math.PI/2)-.9)}),{timeout:20000*ZF}).toBeGreaterThan(.9);
 await page.mouse.up();await expect.poll(()=>page.evaluate(()=>__zdbg().TH.foe===__z),{timeout:20000*ZF}).toBe(true);
 // Deckung hinter dem Auto, auch mit der Tastatur
 await page.evaluate(()=>{const d=__zdbg();__z.keep=0;__z.dead=1;d.P.x=__c.x+__n[0]*24;d.P.y=__c.y+__n[1]*24;d.P.vx=d.P.vy=0;d.me.opt.aatk=0;const z=d.mkZ('spitter',__c.x-__n[0]*150,__c.y-__n[1]*150,1,false);z.rise=1;z.sp=0;z.keep=1;z.aggro=9;z.hp=1e6;d.zs.push(z);window.__s=z});
 await expect.poll(()=>page.evaluate(()=>!!__zdbg().P.cov),{timeout:20000*ZF}).toBe(true);await expect(page.locator('#covI')).toBeVisible();await ok();/* Taste, die vom Auto weg zeigt: Autos stehen längs oder quer */const off=await page.evaluate(()=>{const y=__zdbg().camS.yaw,a=Math.atan2(__n[1],__n[0])-y,k=Math.round(a/(Math.PI/2));return 'wdsa'[((k%4)+4)%4]});await page.keyboard.down(off);await expect.poll(()=>page.evaluate(()=>!__zdbg().P.cov),{timeout:20000*ZF}).toBe(true);await page.keyboard.up(off);await page.evaluate(()=>{const d=__zdbg();__s.keep=0;__s.dead=1;d.me.opt.aatk=1;d.me.opt.aloot=1});
 // Klick auf Gebäude öffnet sein Fenster – mit freier und mit gefangener Maus (Punkt in der Bildmitte)
 const ws=()=>page.evaluate(()=>{const d=__zdbg(),o=d.baseObs.find(o=>o.k==='workshop'),q=d.proj3(o.cx,14,o.cy);return[q[0],q[1]]});
 await page.evaluate(()=>{const d=__zdbg(),o=d.baseObs.find(o=>o.k==='workshop');let b=null;for(let r=o.fd/2+30;r<140&&!b;r+=10)for(const a of [1.57,1.2,1.94,.8,2.34]){const x=o.cx+Math.cos(a)*r,y=o.cy+Math.sin(a)*r;if(d.freeC(x,y,14)){b=[x,y];break}}[d.P.x,d.P.y]=b;d.P.vx=d.P.vy=0;window._y=Math.atan2(o.cy-d.P.y,o.cx-d.P.x)});
 await expect.poll(async()=>{const a=await ws();await page.waitForTimeout(250);const b=await ws();return Math.hypot(a[0]-b[0],a[1]-b[1])<1.5}).toBe(true);
 const at=await ws();await page.mouse.click(at[0],at[1]);await expect(page.locator('#pop')).toHaveClass(/on/,{timeout:20000*ZF});await expect(page.locator('#pop')).toContainText('Werkstatt');expect(await page.evaluate(()=>__zdbg().inp.atk)).toBe(false);await page.keyboard.press('Escape');await expect(page.locator('#pop')).not.toHaveClass(/on/);
 // Klick auf Rex
 await page.evaluate(()=>{const d=__zdbg();window.__D=setInterval(()=>{const D=__zdbg().DOG,d=__zdbg();if(D&&!D.__f){D.__f=1;/* fester Platz neben der Figur: Rex zuckt sonst bei wenig Bildern */Object.defineProperty(D,'x',{configurable:true,enumerable:true,get:()=>__zdbg().P.x+Math.cos(-Math.PI/2+.9)*45,set(){}});Object.defineProperty(D,'y',{configurable:true,enumerable:true,get:()=>__zdbg().P.y+Math.sin(-Math.PI/2+.9)*45,set(){}})}if(D)D.away=0},20)});
 const rx=()=>page.evaluate(()=>{const d=__zdbg(),q=d.proj3(d.DOG.x,8,d.DOG.y);return[q[0],q[1]]});/* Kamera muss stehen, sonst trifft der Klick daneben */await expect.poll(async()=>{const a=await rx();await page.waitForTimeout(500);const b=await rx();return Math.hypot(a[0]-b[0],a[1]-b[1])},{timeout:30000*ZF}).toBeLessThan(1.5);const dg=await rx();await page.mouse.click(dg[0],dg[1]);await expect(page.locator('#dogOk')).toBeVisible({timeout:20000*ZF});await page.locator('#dogOk').click();await page.evaluate(()=>clearInterval(__D));
 // Menü und Rucksack per Taste, Einstellungen im Menü, Hilfe nennt die PC-Tasten
 await page.keyboard.press('i');await expect(page.locator('#sheet')).toHaveClass(/open/);await expect(page.locator('#body .res5')).toBeVisible();await page.locator('#tabs [data-t="opt"]').click();await expect(page.locator('#body .acS')).toBeVisible();await page.keyboard.press('Escape');
 await page.keyboard.press('Tab');await expect(page.locator('#bigmap')).toBeVisible();await page.keyboard.press('Tab');await expect(page.locator('#bigmap')).toBeHidden();
 // Innenräume: Bank betreten, Gebiets-Einblendung in der Meldungszone, nichts überdeckt sich
 expect(await page.evaluate(()=>{const d=__zdbg(),b=d.blds.find(b=>b.ent&&(b.cr2||[]).some(o=>o.vault));if(!b)return false;d.P.x=b.crate.x+14;d.P.y=b.crate.y+14;d.P.vx=d.P.vy=0;return true})).toBe(true);
 await expect.poll(()=>page.evaluate(()=>[...document.querySelectorAll('#toasts .toast')].some(t=>/HAUPTKISTE/.test(t.textContent))),{timeout:15000*ZF,intervals:[60]}).toBe(true);await ok();await shot('innen');
 expect(g.errors).toEqual([]);await g.context.close();
});
test('haltung 01: riders sit on the saddle with hands on the bar and feet on turning pedals, poses rest on the ground',async({browser})=>{
 test.setTimeout(420000*ZF);const {ride,low}=require('./pose-check.cjs'),g=await phoneGame(browser,{width:700,height:500},true),{page}=g;
 await page.evaluate(()=>{const d=__zdbg();let f=null;for(let r=d.BH+220;r<1500&&!f;r+=30)for(let q=0;q<48&&!f;q++){const x=d.BX+Math.cos(q*.1309)*r,y=d.BY+Math.sin(q*.1309)*r;if([20,60,100].every(k=>[0,1,2,3,4,5].every(a=>d.freeC(x+Math.cos(a*1.047)*k,y+Math.sin(a*1.047)*k,14))))f=[x,y]}window.F=f;d.me.opt={...(d.me.opt||{}),aatk:0,aloot:0};
  setInterval(()=>{const d=__zdbg();d.P.hp=1e6;d.dbgSet('hrdT',1e9);d.P.x=F[0];d.P.y=F[1];d.P.dir=0;if(d.DOG)d.DOG.x=-999;for(const z of d.zs)if(z!==window.zz)z.dead=1;if(window.zz){zz.x=F[0]-45;zz.y=F[1];zz.dir=0;window.tick&&tick(zz)}},16);
  window.Z=(t,f)=>{const d=__zdbg(),z=d.mkZ(t,F[0]-45,F[1],1,false);z.rise=1;z.sp=0;z.hp=z.max=1e6;d.zs.push(z);window.zz=z;window.tick=f;return 'z'+z.id}});
 const sits=r=>{expect(r.seatX,'pelvis over the saddle').toBeLessThan(1);expect(r.seatY,'on the saddle, not above it').toBeGreaterThan(1.5);expect(r.seatY).toBeLessThan(3.5);expect(r.hands,'hands at the bar').toBeLessThan(1.5);expect(r.feet,'feet on the pedals').toBeLessThan(2.2)};
 const k=await page.evaluate(()=>Z('biker',z=>{z.wob=(z.wob||0)+.05}));await expect.poll(()=>page.evaluate(ride,k)).not.toBe(null);const P=[];for(let i=0;i<8||i<60&&Math.max(...P)-Math.min(...P)<=.2;i++){const r=await page.evaluate(ride,k);sits(r);P.push(r.ph);await page.waitForTimeout(180)}expect(Math.max(...P)-Math.min(...P),'pedals turn').toBeGreaterThan(.2);
 await page.evaluate(()=>{__zdbg().spawnNPC('barisch');setInterval(()=>{const b=__zdbg().barisch;if(b){b.x=F[0]+50;b.y=F[1];b.dir=0;b.mode='x';b.hidden=0;b.wh=(b.wh||0)+.05}},16)});const bk=()=>page.evaluate(()=>[...__zdbg().st().figs.keys()].find(k=>/bari/.test(k))||null);await expect.poll(bk).not.toBe(null);await page.waitForTimeout(500);sits(await page.evaluate(ride,await bk()));
 for(const [t,f] of [['walker','z=>{z.ly=1}'],['walker','z=>{z.fallT=__zdbg().gt-.6}'],['crawler',''],['kriech',''],['walker','z=>{z.crawl=1;z.crT=0}']]){const k=await page.evaluate(([t,f])=>Z(t,f?eval(f):null),[t,f]);await expect.poll(()=>page.evaluate(low,k)).not.toBe(null);await page.waitForTimeout(900);/* bis die Figur ruhig liegt (bei wenig Bildern dauert das Hinlegen länger) */let v=await page.evaluate(low,k);for(let i=0;i<(process.env.CI?220:75);i++){await page.waitForTimeout(400);const q=await page.evaluate(low,k);if(Math.abs(q-v)<.15&&q>-4.5)break;v=q}v=await page.evaluate(low,k);expect(v,t+' '+f+' not inside the ground').toBeGreaterThan(-4.5);expect(v,t+' '+f+' not in the air').toBeLessThan(2.5)}
 await page.evaluate(()=>{window.zz=null;setInterval(()=>{const P=__zdbg().P;P.dead=9;P.dnS=1},16)});await page.waitForTimeout(900);const v=await page.evaluate(low,'me');expect(v).toBeGreaterThan(-4);expect(v).toBeLessThan(2);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('leistung 01: a phone starts on Mittel without the costly effects, Kino-Look brings them back, the dog window opens from the backpack',async({browser})=>{
 test.setTimeout(180000*ZF);const context=await browser.newContext({viewport:{width:412,height:839},isMobile:true,hasTouch:true}),page=await context.newPage(),errors=[];await context.route(/supabase\.co/,r=>r.abort());page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{for(const k of ['za_help','za_setup','za_dbg','za_fx9'])localStorage.setItem(k,'1');localStorage.setItem('za_devopt',JSON.stringify({sh:2}))});
 await page.goto(URL0,{waitUntil:'domcontentloaded'});await page.locator('#goSolo').click({timeout:60000*ZF});await page.locator('#slotP [data-s="new"]').click();await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:60000*ZF});await storyWeg(page);
 const g=()=>page.evaluate(()=>{const d=__zdbg(),s=d.W3;return{lv:d.G9L(),px:d.PX9(),map:s.shQ&&s.shQ.m,bump:!!s.facM.bumpMap,chain:!!d.Q9}});
 /* Kühl 01: auf „Niedrig“ keine Schattenkarte, dafür weiche Schatten unter den Figuren */await expect.poll(g,{timeout:30000*ZF}).toEqual({lv:0,px:0,map:undefined,bump:false,chain:false});await expect.poll(()=>page.evaluate(()=>{const d=__zdbg(),b=d.W3.blM;return!!b&&b.visible&&b.count>0&&!d.shInfo().cs}),{timeout:30000*ZF}).toBe(true);
 await page.evaluate(()=>{__zdbg().me.opt={...(__zdbg().me.opt||{}),q:1,film:1}});await expect.poll(g,{timeout:60000*ZF}).toMatchObject({lv:1,px:1,map:2048,bump:true,chain:true});
 await page.evaluate(()=>__zdbg().g9Down());await expect.poll(g).toMatchObject({lv:1,px:0});await page.evaluate(()=>{__zdbg().me.opt.film=0});
 await page.locator('#bBag').tap();await page.locator('[data-a="dog5"]').tap();await expect(page.locator('#dogP.on #dogN')).toBeVisible();await page.locator('#dogOk').tap();
 expect(errors).toEqual([]);await context.close();
});
test('handel 01: trade window, room code and host approval fit phone upright and desktop without overlap',async({browser},info)=>{
 test.setTimeout(480000*ZF);for(const [n,v,pc] of [['handy',{width:390,height:844}],['klein',{width:360,height:640}],['desktop',{width:1366,height:768},true]]){const g=await phoneGame(browser,v,pc),{page}=g;await clean(page);page.setDefaultTimeout(25000);
 await page.evaluate(()=>{const d=__zdbg();d.dbgSet('hrdT',1e9);setInterval(()=>{for(const z of __zdbg().zs)z.dead=1;d.P.hp=100},40);window.__out=[];const N=d.NET;Object.assign(N,{on:true,host:true,code:'KIEZX',me:'h1',conns:[{peer:'g1',open:true,last:Date.now(),send:m=>__out.push(JSON.parse(JSON.stringify(m)))}]});d.dbgSet('mode','multi');setInterval(()=>{for(const c of N.conns)c.last=Date.now();const p=d.peers.get('g1')||{};d.peers.set('g1',Object.assign(p,{x:d.P.x+30,y:d.P.y,tx:d.P.x+30,ty:d.P.y,u:'Kalle',c:'#7fb4ff',hp:1,l:3,seen:Date.now()}))},100);
  d.P.delT=1e9;/* in der Base nicht sofort ins Lager legen */d.me.cash=850;d.me.bag.wood=35;d.me.bag.metal=12;d.me.inv=d.me.inv.filter(i=>Object.values(d.me.eq).includes(i.id));for(const [i,k,b] of [[1,'w','ak47'],[2,'w','shotgun'],[3,'a','vest2'],[4,'a','helm1'],[5,'w','mp5']].filter(q=>(q[1]==='w'?d.WPN:d.ARM)[q[2]]))d.me.inv.push({id:'q'+i,k,b,r:i%4,u:i})});
 await page.locator('[data-br="ok"]').click();await page.evaluate(()=>__zdbg().openPop('gift:g1'));await page.locator('#pop [data-a="trq:g1"]').click();const id=await page.evaluate(()=>[...__zdbg().TR.s.keys()][0]);expect(await page.locator('#pop').textContent()).toContain('Warte, bis Kalle zustimmt');
 await page.evaluate(id=>{const d=__zdbg();d.trHost({t:'tra',id},'g1');d.trHost({t:'tro',id,o:{c:60,r:{metal:20},i:[{id:'z9',k:'a',b:'vest2',r:3,u:4}]}},'g1')},id);
 await page.locator('#pop [data-a="tr:c:100"]').click();await page.locator('#pop [data-a="tr:i:q1"]').click();await page.locator('#pop [data-a="tr:r:wood"]').click();
 const box=()=>page.evaluate(()=>{const p=document.querySelector('#pop'),r=p.getBoundingClientRect(),vis=[...p.querySelectorAll('.trC,.trK,.ph,.trF')].map(e=>e.getBoundingClientRect()),b=[...p.querySelectorAll('button')].map(e=>[e.getBoundingClientRect(),e]),bad=[];
  if(r.left<0||r.right>innerWidth+.5||r.top<0||r.bottom>innerHeight+.5)bad.push('Fenster');if(p.scrollWidth>p.clientWidth+1)bad.push('breiter');for(const [q,e] of b){if(q.height<43)bad.push('klein '+e.textContent);if(e.scrollWidth>e.clientWidth+2)bad.push('Text '+e.textContent)}
  for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++){if(b[i][1].closest('.trF')||b[j][1].closest('.trF'))continue;const A=b[i][0],B=b[j][0];if(Math.min(A.right,B.right)-Math.max(A.left,B.left)>1&&Math.min(A.bottom,B.bottom)-Math.max(A.top,B.top)>1)bad.push('Knöpfe')}const f=p.querySelector('.trF').getBoundingClientRect();if(f.bottom>innerHeight+.5)bad.push('Leiste');return bad});
 expect(await box()).toEqual([]);await page.waitForTimeout(500);await info.attach('handel-'+n,{path:await(async()=>{const f=info.outputPath('handel-'+n+'.png');await page.screenshot({path:f});return f})()});
 await page.locator('#pop [data-a="tr:ok"]').click();expect(await page.evaluate(()=>__zdbg().me.cash)).toBe(750);expect(await box()).toEqual([]);const rev=await page.evaluate(id=>__zdbg().TR.s.get(id).rev,id);
 await page.evaluate(([id,rev])=>{const d=__zdbg();d.trHost({t:'trk',id,rev,o:{c:60,r:{metal:20},i:[{id:'z9',k:'a',b:'vest2',r:3,u:4}]}},'g1')},[id,rev]);await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return[d.me.cash,d.me.bag.wood,d.me.bag.metal,d.me.inv.some(i=>i.id==='q1'),d.me.inv.some(i=>i.id==='z9')]})).toEqual([810,25,32,false,true]);await expect(page.locator('#pop')).toBeHidden();
 /* Raumcode und Freigabe */await page.evaluate(()=>{const d=__zdbg();document.querySelector('[data-br="ok"]')?.click();d.openSheet('opt')});await expect(page.locator('.roomC .code')).toHaveText('KIEZX');/* Fenster gleitet erst herein */await expect.poll(()=>page.evaluate(()=>{const c=document.querySelector('.roomC .code');return [parseFloat(getComputedStyle(c).fontSize)>=28,c.closest('.card').getBoundingClientRect().right<=innerWidth]})).toEqual([true,true]);await page.locator('.roomC [data-copy]').click();await expect(page.locator('.roomC [data-copy]')).not.toHaveText('Kopieren');await info.attach('raum-'+n,{path:await(async()=>{const f=info.outputPath('raum-'+n+'.png');await page.screenshot({path:f});return f})()});
 await page.locator('[data-a="jask:1"]').click();const pv=+(await page.evaluate(async()=>(await(await fetch('index.html')).text()).match(/\bPV=(\d+)/)[1]));expect(await page.evaluate(pv=>__zdbg().joinGate('neu',{t:'hi',pv,u:'Emre',k:'abcdefghi'}),pv)).toBe(null);await expect(page.locator('#askB')).toContainText('Emre möchte beitreten');const a=await page.evaluate(()=>{const r=document.querySelector('#askB').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<innerHeight});expect(a).toBe(true);await page.locator('#askB .btn').first().click();expect(await page.evaluate(()=>__zdbg().NET.conns.map(c=>c.peer))).toEqual(['g1','neu']);await expect(page.locator('#askB > div')).toHaveCount(0);
 expect(g.errors).toEqual([]);await g.context.close()}
});
/* ================= Moabit 3.0 ================= */
test('kreislauf 01: loot lies on the ground with a beam, better gear lights the bag dot, coming home shows the tour result',async({browser})=>{
 test.setTimeout(240000*ZF);for(const v of [{width:390,height:844},{width:1366,height:768}]){const g=await phoneGame(browser,v),{page}=g;await clean(page);
 const r=await page.evaluate(()=>{const d=__zdbg(),kz=()=>{for(const z of __zdbg().zs)z.dead=1;d.P.hp=1e6};d.me.opt={...(d.me.opt||{}),aatk:0};d.dbgSet('hrdT',1e9);let o=null;for(let y=200;y<d.MAP.H-200&&!o;y+=40)for(let x=300;x<d.MAP.W-300&&!o;x+=40)if(Math.max(Math.abs(x-d.BX),Math.abs(y-d.BY))>d.BHM+350&&[...Array(8).keys()].every(i=>[-70,0,70].every(w=>d.freeC(x-120+i*30,y+w,12))))o=[x,y];d.P.x=o[0];d.P.y=o[1];d.tick(3,kz);const on=d.TOUR.on,n0=d.me.inv.length,k0=d.me.kills;/* zufällige Funde von vorher wegräumen */d.GDR.length=0;d.me.pg.length=0;d.gearDrop(d.newIt('a','helm1',4),o[0]+130,o[1]);const pg=d.me.pg.length,g=d.GDR[0];d.tick(1.2,kz);const lie=d.GDR.length===1&&d.me.inv.length===n0;d.rend3&&0;d.P.x=g.gx;d.P.y=g.gy;d.tick(1.5,kz);const got=d.me.inv.length-n0,left=d.me.pg.length;d.tick(20,kz);d.TOUR.far=999;d.me.kills=k0+9;d.P.x=d.BX;d.P.y=d.BY+75;d.tick(3,kz);return{on,pg,lie,got,left,tour:d.me.tour,show:d.TOUR.show,t:document.querySelector('#tour3').innerText}});
 expect(r).toMatchObject({on:1,pg:1,lie:true,got:1,left:0,tour:1,show:1});expect(r.t).toContain('Heil zurück');expect(r.t).toContain('Helm');
 const box=await page.locator('#tour3 .c').boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(v.width);expect(box.y+box.height).toBeLessThanOrEqual(v.height);
 await page.evaluate(()=>document.querySelector('#tour3 .btn').click());await expect(page.locator('#tour3')).toBeHidden();await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.querySelector('#bBag .up5')).display)).toBe('block');
 expect(g.errors).toEqual([]);await g.context.close()}
});
test('viertel 01: boss guards the mast, generator frees the district, lamps go on, fewer zombies, market opens, portrait map lists all eight',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;await clean(page);await page.evaluate(()=>{window.__vtOff=0});
 const r=await page.evaluate(()=>{const d=__zdbg(),out={};d.me.opt={...(d.me.opt||{}),aatk:0};d.dbgSet('hrdT',1e9);d.me.tut=99;out.sites=d.VT.map(v=>{const q=d.vtSite(v);return !!q&&!q.bad&&d.freeC(q.x,q.y,20)&&d.vtAt(q.x,q.y)===v&&(!!d.findPath(d.BX,d.BY+90,q.x,q.y+34)||d.VT.some(w=>{const o=d.vtSite(w);return w!==v&&Math.hypot(o.x-q.x,o.y-q.y)<2000&&!!d.findPath(o.x,o.y,q.x,q.y)}))});
  const v=d.VT[1],q=d.vtSite(v),hold=()=>{d.P.hp=1e6;d.P.grabCd=1e9;d.P.x=q.x+16;d.P.y=q.y+34};hold();d.tick(1.2,hold);const z=__zdbg().zs.find(z=>z.vt==='v2');out.boss=!!z&&z.type==='boss';out.lock=d.vtNear();d.hurtZ(z,1e9,true,1,0);d.tick(.7,()=>{hold();for(const z of __zdbg().zs)z.dead=1});out.b=d.base.vt.v2;const n=d.base.surv.length,c=d.me.cash;const a=d.vtNear();out.lab=a.lab;d.vtDo(a.o);out.f=d.vtFree(v);out.surv=d.base.surv.length-n;out.cash=d.me.cash-c;d.tick(.7,()=>{hold();for(const z of __zdbg().zs)z.dead=1});out.shop=d.vtNear().lab;d.vtDo(d.vtNear().o);return out});
 expect(r.sites).toEqual(Array(8).fill(true));expect(r).toMatchObject({boss:true,lock:{k:'info'},b:{b:1,r:0},f:true,cash:200});expect(r.lab).toContain('Birkenkiez befreien');expect(r.shop).toContain('Markt Birkenkiez');await expect(page.locator('#pop')).toContainText('Markt Birkenkiez');
 await page.evaluate(()=>{const d=__zdbg();setInterval(()=>{for(const z of __zdbg().zs)z.dead=1;d.P.hp=1e6},40);d.closeAll();d.bigMapOpen()});await expect(page.locator('#vtl [data-vt]')).toHaveCount(8);await expect(page.locator('#vtl .on')).toHaveCount(1);const w=await page.evaluate(()=>{const b=[...document.querySelectorAll('#vtl [data-vt],#bmc,#bmx')].map(e=>e.getBoundingClientRect());return b.every(r=>r.left>=0&&r.right<=innerWidth+.5&&r.width>0)});expect(w).toBe(true);
 await page.locator('#vtl [data-vt="v3"]').click();expect(await page.evaluate(()=>{const d=__zdbg(),q=d.vtSite(d.VT[2]);return Math.hypot(d.me.wp[0]-q.x,d.me.wp[1]-q.y)<2})).toBe(true);
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();const L=d.lamps.filter(l=>d.vtAt(l.x,l.y).id==='v2');return L.length>0&&L.every(l=>l.on)}),{timeout:60000*ZF}).toBe(true);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('dorf 01: every building shows three clearly different stages, plots are marked and the offline window pays out once',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;await clean(page);
 const r=await page.evaluate(()=>{const d=__zdbg(),out={};d.me.tut=99;const tri=()=>{let n=0;d.W3.baseG.traverse(o=>{if(o.isMesh)n+=o.geometry.attributes.position.count/3});return Math.round(n)};out.t=[1,2,4].map(l=>{for(const k in d.base.b)if(k!=='wall')d.base.b[k]=l;d.rebuildBase();return tri()});
  const J=['store','green','workshop','hq'];d.op(B=>{B.surv=J.map((j,i)=>({n:'T'+i,j}));B.res.wood=0;B.off=d.offCalc(B,300)});out.w=d.base.off.wood;d.offShow();return out});
 expect(new Set(r.t).size).toBe(3);expect(Math.max(...r.t)).toBeLessThan(90000);expect(r.w).toBeGreaterThan(50);await expect(page.locator('#off3.on')).toBeVisible();await expect(page.locator('#off3')).toContainText('5 h');const b=await page.locator('#off3 .c').boundingBox();expect(b.x).toBeGreaterThanOrEqual(0);expect(b.x+b.width).toBeLessThanOrEqual(390);
 await page.locator('#off3 [data-off]').click();await expect(page.locator('#off3.on')).toHaveCount(0);expect(await page.evaluate(w=>{const d=__zdbg(),a=d.base.res.wood;d.offTake();return[a===w,d.base.res.wood===a,d.base.off===null]},r.w)).toEqual([true,true,true]);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('modelle 01: skinned figures for player, zombies, residents and Rex, neon shops and courtyards, everything is released again',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;await clean(page);await page.waitForFunction(()=>window.RIG3&&RIG3.ready,null,{timeout:60000*ZF});
 const r=await page.evaluate(()=>{const d=__zdbg(),out={};d.me.tut=99;d.dbgSet('hrdT',1e9);d.op(B=>{B.surv=['Kalle','Lena'].map(n=>({n,j:'free'}))});const T=['walker','runner','brute','screamer','cop'];T.forEach((t,i)=>{const z=d.mkZ(t,d.P.x-60+i*28,d.P.y-60,1,false);z.rise=1;z.sp=0;z.my=1;d.zs.push(z)});d.tick(.5,()=>{d.P.hp=1e6});return T.length});
 expect(r).toBe(5);await expect.poll(()=>page.evaluate(()=>{const S=__zdbg().st(),k={};for(const [n,f] of S.figs)if(f.userData.r3)k[f.userData.r3.kind]=1;return Object.keys(k).sort().join()}),{timeout:40000*ZF}).toContain('zbrute');
 const k=await page.evaluate(()=>{const S=__zdbg().st(),k=new Set();let nan=0;for(const [n,f] of S.figs){if(f.userData.r3)k.add(f.userData.r3.kind);f.traverse(o=>{if(o.matrixWorld.elements.some(v=>!isFinite(v)))nan++})}return{k:[...k],nan,neo:S.neo.length,yard:S.yard3.length}});for(const q of ['mann','zwalk','zrun','zbrute','rex'])expect(k.k).toContain(q);expect(k.nan).toBe(0);expect(k.neo).toBeGreaterThan(30);expect(k.yard).toBeGreaterThan(15);
 await page.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1});await page.waitForTimeout(500);expect(g.errors).toEqual([]);await g.context.close();
});
test('langfristig 01: daily streak pays once per day and restarts after a gap, week boss, collection book, titles and base talents',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;await clean(page);await page.evaluate(()=>{window.__vtOff=0});
 const r=await page.evaluate(()=>{const d=__zdbg(),o={};d.me.tut=99;d.me.lvl=5;d.dbgSet('hrdT',1e9);const day=d.dayNo(),gold=()=>d.me.inv.filter(i=>i.r===4).length,g0=gold();d.me.d5={l:day-1,n:6};d.day5Take();o.g=gold()-g0;o.n=d.me.d5.n;const c=d.me.cash;d.day5Take();o.once=d.me.cash===c;d.me.d5={l:day-3,n:4};d.day5Take();o.gap=d.me.d5.n;d.me.d5={l:day-1,n:7};d.day5Take();o.wrap=d.me.d5.n;
  const k0=d.cost?d.cost('store',2).wood:0;d.me.sk.bau=5;o.bau=d.cost?d.cost('store',2).wood<k0:true;for(const k in d.BKC[2][2]())d.bookPut('f',k);d.openSheet('goal');document.querySelector('#bk3').open=true;return o});
 expect(r).toEqual({g:1,n:7,once:true,gap:1,wrap:1,bau:true});await page.locator('[data-bk="f"]').click();await expect(page.locator('#bk3')).toContainText('Belohnung abgeholt');await page.locator('[data-ttl="10"]').click();expect(await page.evaluate(()=>[__zdbg().me.ttl,__zdbg().me.bk.c.f])).toEqual([10,1]);await page.waitForTimeout(1300);expect(await page.evaluate(()=>+getComputedStyle(document.querySelector('#goldV')).opacity)).toBeLessThan(.05);
 const w=await page.evaluate(()=>{const d=__zdbg();d.closeAll();d.op(B=>{B.wave=4});const q=d.wbSite(),h=()=>{d.P.hp=1e6;d.P.x=q.x+10;d.P.y=q.y+110;for(const z of __zdbg().zs)if(!z.wbk)z.dead=1};h();d.tick(1.2,h);const z=__zdbg().zs.find(z=>z.wbk);if(!z)return'kein Boss';const c=d.me.cash;d.hurtZ(z,1e9,true,1,0);const a=[d.base.wb.b,d.me.cash-c>=400,d.me.d5.wn];d.tick(1.2,h);return[...a,__zdbg().zs.some(z=>z.wbk&&!z.dead)]});expect(w).toEqual([1,true,1,false]);
 expect(g.errors).toEqual([]);await g.context.close();
});
test('spielgefuehl 01: intro plays and can be skipped, kill streak, slow motion only in solo, music follows the danger, tutorial leads into the loop',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;await clean(page);await page.evaluate(()=>{window.__vtOff=0});
 await page.evaluate(()=>{const d=__zdbg();d.me.tut=99;d.dbgSet('hrdT',1e9);d.intro3()});await expect(page.locator('#intro3')).toBeVisible();await page.locator('#intro3 button').click();await expect(page.locator('#intro3')).toBeHidden();
 await page.evaluate(()=>{const d=__zdbg();d.intro3();d.INTRO3.t=9.8});await expect(page.locator('#intro3')).toBeHidden({timeout:15000*ZF});
 const r=await page.evaluate(()=>{const d=__zdbg(),o={};d.closeAll();const q=d.vtSite(d.VT[0]);d.P.x=q.x+300;d.P.y=q.y;d.P.hp=1e6;for(const z of d.zs)z.dead=1;o.calm=d.stimmung();d.P.ksN=0;for(let i=0;i<4;i++){const z=d.mkZ('walker',d.P.x+60+i*4,d.P.y,1,false);z.rise=1;d.zs.push(z)}o.fight=d.stimmung();for(const z of [...__zdbg().zs])if(!z.dead)d.hurtZ(z,999,true,1,0);o.ks=d.P.ksN;o.txt=document.querySelector('#ks3 i').textContent;const b=d.mkZ('boss',d.P.x+80,d.P.y,3,false);b.rise=1;d.zs.push(b);o.boss=d.stimmung();d.hurtZ(b,1e9,true,1,0);o.slow=d.SLOW3.t>1;return o});
 expect(r).toEqual({calm:'tag',fight:'gefahr',ks:4,txt:'4er-Serie!',boss:'boss',slow:true});
 const u=await page.evaluate(()=>{const d=__zdbg();d.closeAll();d.P.x=d.BX;d.P.y=d.BY+120;const n=d.me.inv.length;/* Einstieg 02: nach dem Plündern liegt der erste bunte Fund bereit */d.me.tut=5;d.me.tut0={};d.me.tutG=0;d.me.st={loot:1};d.einfCheck();const s=d.me.tut;d.tick(3,()=>{d.P.hp=1e6});return[s,d.me.inv.length-n]});expect(u).toEqual([6,1]);
 expect(g.errors).toEqual([]);await g.context.close();
});

test('mehrspieler 03: room code in the start menu and invite link lead into the lobby with the code filled in, nothing overlaps',async({browser})=>{
 test.setTimeout(180000*ZF);
 for(const [vp,hash] of [[{width:360,height:640},''],[{width:1366,height:768},'#raum=abcd12']]){
  const c=await browser.newContext({viewport:vp}),page=await c.newPage();await page.route(/supabase\.co|stat\.fake|hivemq|emqx|mosquitto/,r=>r.abort());
  await page.goto(URL0+hash);await page.waitForFunction(()=>document.querySelector('#join3'));
  if(!hash){await page.evaluate(()=>{for(const b of document.querySelectorAll('button'))if(b.textContent.trim()==='✕'&&b.offsetParent)b.click()});
   const r=await page.evaluate(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(),a=q('#join3'),L=['#goSolo','#goMulti','#goHelp','#goRm'].map(q);return{in:a.left>=0&&a.right<=innerWidth&&a.height<70,over:L.some(b=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)}});expect(r).toEqual({in:true,over:false});
   await page.evaluate(()=>{document.querySelector('#jc3').value='abcd12';document.querySelector('#join3').requestSubmit()})}
  await expect.poll(()=>page.evaluate(()=>[(document.querySelector('#netCode')||{}).value,getComputedStyle(document.querySelector('#lobby')).display!=='none',location.hash].join('|')),{timeout:60000*ZF}).toBe('ABCD12|true|');
  await c.close()}
});
// Umzug auf Moabit 3.0: echte Stände aus dem alten Spiel und der alten Beta (tests/fixtures) laden, der neuere gewinnt, der andere liegt in den Sicherungen.
for(const [file,wood,wave,bak] of [['alt-live',41,3,[]],['alt-beta',77,6,[41]]])test('umzug 3.0: '+file+' save loads in the new main game and nothing is lost',async({browser})=>{
 const g=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});await g.route(STATRX,r=>r.abort());const page=await g.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(o=>{if(!localStorage.getItem('za_v3')&&!sessionStorage.getItem('s'))for(const [k,v] of Object.entries(o))localStorage.setItem(k,v);sessionStorage.setItem('s','1');localStorage.setItem('za_dbg','1')},require('./fixtures/'+file+'.json'));
 await page.goto(URL0,{waitUntil:'commit'});await page.locator('#goSolo').click({timeout:90000*ZF});await expect(page.locator('#slotP .slotb:not(.newb)')).toHaveCount(1);await expect(page.locator('#slotP .bkb')).toHaveCount(bak.length);
 const beta=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('beta:')).length);if(bak.length)expect(await beta()).toBeGreaterThan(0);
 await page.locator('#slotP .slotb').first().click();await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:60000*ZF});
 expect(await page.evaluate(()=>{const d=__zdbg();return[d.base.res.wood,d.base.wave,d.me.cash,d.me.inv.some(i=>i.id.startsWith('fix'))]})).toEqual([wood,wave,wood*2,true]);
 expect(await page.evaluate(()=>(JSON.parse(localStorage.getItem('za_live_backups_v1'))||[]).map(v=>v.base.res.wood))).toEqual(bak);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange',{bubbles:true}))});await expect.poll(beta).toBe(0);
 expect(errors).toEqual([]);await g.close();
});
test('umzug 3.0: old beta links lead to the main game and keep the room code',async({page})=>{await page.goto(URL0+'beta/?x=1#ABCDE',{waitUntil:'commit'});await page.waitForURL(URL0+'?x=1#ABCDE',{timeout:20000*ZF,waitUntil:'commit'})});

// Kamera 05: dreht beim längeren Laufen langsam in Laufrichtung, nie beim Umdrehen, im Stehen, im Kampf oder kurz nach dem Wischen. Gemessen in Spielzeit.
for(const pc of [false,true])test('kamera 05 '+(pc?'PC':'phone')+': follows the running direction slowly, not when turning round, standing, fighting or after a swipe; three steps in the options',async({browser},info)=>{
 test.setTimeout(300000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g;
 expect(await page.evaluate(()=>__zdbg().OPT('cama'))).toBe(pc?0:1);
 const o=await page.evaluate(()=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),aloot:0,aatk:0};window.__iv=setInterval(()=>{for(const z of d.zs)if(!z.keep)z.dead=1;d.P.hp=1e6;d.P.sta=100},40);for(let r=d.BH+220;r<1500;r+=30)for(let q=0;q<48;q++){const x=d.BX+Math.cos(q*.1309)*r,y=d.BY+Math.sin(q*.1309)*r;let ok=true;for(let a=0;a<12&&ok;a++)for(let k=20;k<=140&&ok;k+=20)if(!d.freeC(x+Math.cos(a*.5236)*k,y+Math.sin(a*.5236)*k,14))ok=false;if(ok)return[x,y]}return null});expect(o).not.toBe(null);
 /* Stick t Sekunden Spielzeit halten (Figur bleibt auf der freien Fläche), Kamerawinkel und Laufrichtung je Bild */
 const run=(x,y,t,pre)=>page.evaluate(([x,y,t,o,pre])=>new Promise(res=>{const d=__zdbg(),A=[];let last=d.camS.yaw,sum=0,g0=d.gt,ga=d.gt;if(pre)(0,eval)(pre);d.inp.mx=x;d.inp.my=y;const f=()=>{const d=__zdbg();if(Math.hypot(d.P.x-o[0],d.P.y-o[1])>90){d.P.x=o[0];d.P.y=o[1]}const dy=Math.atan2(Math.sin(d.camS.yaw-last),Math.cos(d.camS.yaw-last)),dt=d.gt-ga;sum+=dy;if(dt>0)A.push([d.gt-g0,sum,dy/dt]);last=d.camS.yaw;ga=d.gt;if(d.gt-g0<t)requestAnimationFrame(f);else{const c=d.camS.yaw+Math.PI/2,w=Math.atan2(x*Math.sin(c)+y*Math.cos(c),x*Math.cos(c)-y*Math.sin(c)),v=Math.atan2(d.P.vy,d.P.vx);d.inp.mx=d.inp.my=0;res({sum,max:Math.max(...A.map(a=>Math.abs(a[2]))),early:A.filter(a=>a[0]<.8).at(-1)?.[1]||0,rel:Math.cos(v-w)})}};requestAnimationFrame(f)}),[x,y,t,o,pre]);
 const set=v=>page.evaluate(v=>{const d=__zdbg();setOptDev('cama',v);d.camS.yaw=-Math.PI/2;d.camS.v=0;d.camS.to=null;d.camS.man=-9},v),rest=()=>run(0,0,.4);
 await set(0);expect((await run(1,0,2.5)).sum,'off').toBe(0);await rest();
 await set(1);const L=await run(1,0,3.5);expect(L.early,'not at once').toBe(0);expect(L.sum,'right turns right').toBeGreaterThan(.3);expect(L.max,'at most 20° per second').toBeLessThan(.36);expect(L.rel,'the stick stays relative to the turning camera').toBeGreaterThan(.97);
 expect(Math.abs((await rest()).sum),'standing').toBe(0);
 if(!pc){/* gleiche Rechnung auf beiden Geräten, am PC ohne Grafikkarte nur die Grundprüfung */
 expect((await run(-1,0,3)).sum,'left turns left').toBeLessThan(-.2);
 /* Umdrehen: Figur sofort herum, Kamera bleibt */expect((await run(1,0,.7)).sum,'turning round').toBe(0);await rest();expect((await run(0,1,3)).sum,'running towards the camera').toBe(0);await rest();expect(Math.abs((await run(0,-1,3)).sum),'straight ahead').toBeLessThan(.001);await rest();
 expect((await run(1,0,1.8,'__zdbg().camS.man=__zdbg().gt')).sum,'two seconds after a swipe').toBe(0);await rest();
 expect((await run(1,0,2.5,'__zdbg().P.lastShot=__zdbg().gt+2')).sum,'fighting').toBe(0);await rest();
 await set(2);const H=await run(1,0,3.5);expect(H.sum).toBeGreaterThan(L.sum*1.2);expect(H.max,'at most 30° per second').toBeLessThan(.53)}
 await set(2);await page.evaluate(()=>openSheet('opt'));await expect(page.locator('[data-a="cama:2"]')).toHaveClass(/on/);await page.locator('[data-a="cama:1"]').click();await expect(page.locator('[data-a="cama:1"]')).toHaveClass(/on/);await page.locator('[data-a="cama:1"]').scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('kamera05-'+(pc?'pc':'handy')+'.png')});
 expect(g.errors).toEqual([]);await g.context.close();
});

test('hund 07: Rex and the figure run for two seconds with visibly moving legs, Rex sits and lies down, zombies bend at the hip',async({browser})=>{
 test.setTimeout(300000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;
 const r=await page.evaluate(()=>new Promise(res=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),aloot:0,aatk:0};window.__iv=setInterval(()=>{for(const z of d.zs)if(!z.keep)z.dead=1;d.P.hp=1e6;d.P.sta=100},40);
  /* Pfoten- und Fußpunkte des sichtbaren Modells, nicht nur die Winkel: so fällt auch ein nicht verbundenes Skelett auf */
  const rng=()=>({a:1e9,b:-1e9}),put=(q,v)=>{q.a=Math.min(q.a,v);q.b=Math.max(q.b,v)},D=[0,1,2,3].map(rng),F=[rng(),rng()],g0=d.gt;let n=0;const rel=(f,o)=>{const v=o.getWorldPosition(f.position.clone()),c=Math.cos(f.rotation.y),s=Math.sin(f.rotation.y);return((v.x-f.position.x)*c-(v.z-f.position.z)*s)/f.scale.x};
  const tk=()=>{const d=__zdbg();d.inp.mx=Math.sin((d.gt-g0)*.8);d.inp.my=1;const fg=d.W3.figs.get('dogme'),me=d.W3.figs.get('me');if(d.gt-g0>.6&&fg&&me){n++;const r3=fg.userData.r3;[0,1,2,3].forEach(i=>put(D[i],rel(fg,r3?r3.mesh.skeleton.bones[8+i]:fg.userData.knees[i])));put(F[0],rel(me,me.userData.knL));put(F[1],rel(me,me.userData.knR))}if(d.gt-g0<2.8)requestAnimationFrame(tk);else{d.inp.mx=d.inp.my=0;res({n,r3:!!(fg&&fg.userData.r3),D:D.map(q=>q.b-q.a),F:F.map(q=>q.b-q.a)})}};tk()}));
 expect(r.n).toBeGreaterThan(8);expect(r.r3,'model loaded').toBe(true);for(const v of r.D)expect(v,'every dog leg swings '+JSON.stringify(r)).toBeGreaterThan(2.5);for(const v of r.F)expect(v,'both figure legs swing '+JSON.stringify(r)).toBeGreaterThan(4);
 /* alle Gangarten: kein Tempo, bei dem sich die Beine aufheben */
 const G=await page.evaluate(async()=>{const o={};for(const m of [.2,.35,.5,.65,.8,1.05]){window.__dogMv=m;const L=[[],[],[],[]],g0=__zdbg().gt;while(__zdbg().gt-g0<1.4){await new Promise(r=>requestAnimationFrame(r));__zdbg().W3.figs.get('dogme').userData.legs.forEach((l,i)=>L[i].push(l.rotation.z))}o[m]=Math.min(...L.map(a=>Math.max(...a)-Math.min(...a)))}window.__dogMv=undefined;return o});
 for(const k in G)expect(G[k],'gait '+k+' '+JSON.stringify(G)).toBeGreaterThan(.5);
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();d.P.idleS=0;return d.DOG.po}),{timeout:90000*ZF}).toBe(2);await expect.poll(()=>page.evaluate(()=>+(__zdbg().W3.figs.get('dogme').userData.siV||0).toFixed(1)),{timeout:30000*ZF}).toBeGreaterThan(.8);
 await page.evaluate(()=>{__zdbg().DOG.idT=30});await expect.poll(()=>page.evaluate(()=>__zdbg().W3.figs.get('dogme').userData.liV||0),{timeout:30000*ZF}).toBeGreaterThan(.8);
 /* Zombie: Beine schwingen beim Gehen, Vorbeugen nimmt die Füße nicht mit */
 const z=await page.evaluate(()=>new Promise(res=>{const d=__zdbg();d.me.tut=99;/* freie Fläche außerhalb der Base */(()=>{for(let r=d.BH+200;r<1700;r+=40)for(let q=0;q<40;q++){const x=d.BX+Math.cos(q*.157)*r,y=d.BY+Math.sin(q*.157)*r;let ok=1;for(let k=-210;k<=210&&ok;k+=20)if(!d.freeC(x+k,y,16)||!d.freeC(x,y+k,16))ok=0;if(ok){d.P.x=x;d.P.y=y;return}}})();let a=0;for(;a<6.2;a+=.2){let ok=1;for(let k=20;k<=200&&ok;k+=15)if(!d.freeC(d.P.x+Math.cos(a)*k,d.P.y+Math.sin(a)*k,16))ok=0;if(ok)break}d.camS.yaw=a;/* im Bild: außerhalb rechnet das Handy keine Bewegung */const z=d.mkZ('walker',d.P.x+Math.cos(a)*190,d.P.y+Math.sin(a)*190,1,false);z.rise=1;z.keep=1;z.aggro=99;z.hp=z.max=1e6;d.zs.push(z);const x0=z.x,y0=z.y,L=[],L2=[]/* manche hinken: das gesunde Bein zählt */,B=[];let g0=d.gt,gl=d.gt;const tk=()=>{const d=__zdbg(),f=d.W3.figs.get('z'+z.id);/* Zombies stolpern zufällig: gemessen wird nur, solange er geht, das Liegen verlängert das Fenster */if(z.fall>0)g0+=d.gt-gl;gl=d.gt;if(f&&!(z.fall>0)&&d.gt-g0>.7){const u=f.userData;L.push(u.hipL.rotation.z+u.body.rotation.z);L2.push(u.hipR.rotation.z+u.body.rotation.z);B.push(Math.abs(u.hipL.rotation.z+u.hipR.rotation.z+2*u.body.rotation.z)/2)}if(d.gt-g0<2.6)requestAnimationFrame(tk);else res([Math.max(Math.max(...L)-Math.min(...L),Math.max(...L2)-Math.min(...L2)),B.reduce((a,b)=>a+b,0)/B.length,JSON.stringify([L.length,z.dead,z.x-x0,z.y-y0,d.P.x-x0,d.P.y-y0,z.aggro,z.under,z.type,z.wt])])};tk()}));
 expect(z[0],'walker legs swing '+z[2]).toBeGreaterThan(.5);expect(z[1],'legs stay upright under a leaning body').toBeLessThan(.35);
 expect(g.errors).toEqual([]);await g.context.close();
});

for(const pc of [false,true])test('park 04 '+(pc?'PC':'phone')+': curved gravel ways with crossings, avenues, beds, hedges and gates; every way is walkable, the pond is not, the pavilion roof opens',async({browser},info)=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g;
 const r=await page.evaluate(()=>{const d=__zdbg(),K=d.PK,W=d.world(),I=(x,y)=>d.inPoly(x,y,K.p),tr=W.trees.filter(t=>I(t.x,t.y)),near=tr.filter(t=>{const q=K.pd(t.x,t.y);return q>5&&q<20}).length,P=W.MAP.props.filter(q=>typeof q[1]==='number'&&I(q[1],q[2])),n=k=>P.filter(q=>q[0]===k).length;let bad=[],turn=0;
  for(const q of K.paths){let h=null;for(let i=0;i+3<q.p.length;i+=2){const x=q.p[i],y=q.p[i+1],a=Math.atan2(q.p[i+3]-y,q.p[i+2]-x);if(h!=null)turn+=Math.abs(Math.atan2(Math.sin(a-h),Math.cos(a-h)));h=a;if(Math.hypot(x-K.RO[0],y-K.RO[1])<30||Math.hypot(x-K.FO[0],y-K.FO[1])<38||!I(x,y))continue;if(!d.freeC(x,y,7))bad.push([Math.round(x),Math.round(y)])}}
  /* von jedem Tor führt ein Weg zum Teichring und zu jedem anderen Tor */const R=K.gates.map(q=>[q[0],q[1]]),way=[];for(const a of R){const p=d.findPath(a[0],a[1],K.PV[0],K.PV[1]);way.push(!!(p&&p.length))}
  return{bad,turn,near,trees:tr.length,oldWays:W.MAP.roads.filter(q=>q.c===7&&!q.pk&&q.p.some((v,i)=>i%2===0&&I(v,q.p[i+1]))).length,bench:n('bench'),bin:n('bin'),lamp:W.lamps.filter(l=>I(l.x,l.y)).length,gate:n('pgate'),play:n('play'),pav:n('pav'),log:n('log'),beds:K.beds.length,hedges:K.hedges.length,way}});
 expect(r.bad,'ways are free').toEqual([]);expect(r.way).toEqual([true,true,true,true]);expect(r.turn,'curved, not angular').toBeGreaterThan(12);expect(r.oldWays).toBe(0);expect(r.near/r.trees,'most trees line the ways').toBeGreaterThan(.55);expect(r.trees).toBeGreaterThan(30);expect(r.bench).toBeGreaterThan(12);expect(r.bin).toBeGreaterThan(5);expect(r.lamp).toBeGreaterThan(10);expect([r.gate,r.play,r.pav,r.log]).toEqual([4,2,1,1]);expect(r.beds).toBeGreaterThan(5);expect(r.hedges).toBeGreaterThan(40);
 await page.evaluate(()=>{window.__iv=setInterval(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.P.hp=1e6},60);const d=__zdbg();d.P.x=1372;d.P.y=1214});await expect.poll(()=>page.evaluate(()=>!!(__zdbg().W3.pvR&&__zdbg().W3.pvR.visible)),{timeout:30000*ZF}).toBe(true);await page.screenshot({path:info.outputPath('park-teich.png')});
 await page.evaluate(()=>{const d=__zdbg();d.P.x=d.PK.PV[0];d.P.y=d.PK.PV[1]});await expect.poll(()=>page.evaluate(()=>__zdbg().W3.pvR.visible),{timeout:30000*ZF}).toBe(false);
 expect(g.errors).toEqual([]);await g.context.close();
});
for(const pc of [false,true])test('generator 01 '+(pc?'PC':'phone')+': the figure stays visible, kneels and pulls the cord, the ring fills once, then the quarter is free',async({browser},info)=>{
 test.setTimeout(300000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g;
 await page.evaluate(()=>{const d=__zdbg();d.me.tut=99;d.dbgSet('phase','day');const v=d.VT[1],q=d.vtSite(v);d.op(B=>{B.vt={...(B.vt||{}),v2:{b:1,r:0}}});d.P.x=q.x+26;d.P.y=q.y+36;window.__iv=setInterval(()=>{const d=__zdbg();d.P.hp=1e9;d.me.hun=d.me.thi=100;for(const z of d.zs)z.dead=1},60);
  window.__s={nan:0,hid:0,kn:0,max:0,back:0,l:0,cam:0};const f=()=>{const d=__zdbg(),P=d.P,m=d.W3.figs.get('me');if(!Number.isFinite(P.dir))__s.nan++;if(P.actA==='gen'){__s.kn++;if(!m||!m.visible||!Number.isFinite(m.rotation.y)||m.scale.x<.1)__s.hid++}if(P.act<__s.l-.05&&P.act>0)__s.back++;__s.l=P.act||0;__s.max=Math.max(__s.max,d.GEN.pulls||0);__s.cam=Math.max(__s.cam,d.GEN.cam||0);requestAnimationFrame(f)};f()});
 await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.querySelector('#hint')).display),{timeout:60000*ZF}).toBe('block');await page.waitForTimeout(1500);
 if(pc)await page.keyboard.down('f');else{const b=await page.locator('#hint').boundingBox();await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)}
 await expect.poll(()=>page.evaluate(()=>__s.kn),{timeout:60000*ZF}).toBeGreaterThan(3);await page.screenshot({path:info.outputPath('generator.png')});
 await expect.poll(()=>page.evaluate(()=>__zdbg().vtFree(__zdbg().VT[1])),{timeout:120000*ZF}).toBe(true);await expect(page.locator('#genB')).toContainText(/Birkenkiez befreit/i,{timeout:30000*ZF});await expect.poll(()=>page.evaluate(()=>__s.cam),{timeout:30000*ZF}).toBeGreaterThan(.5);
 const s=await page.evaluate(()=>__s);expect([s.nan,s.hid,s.back],'never invisible, progress never jumps back '+JSON.stringify(s)).toEqual([0,0,0]);expect(s.max).toBeGreaterThan(0);expect(g.errors).toEqual([]);await g.context.close();
});
test('u-bahn 03: large entrance with stairwell, mast and lights, map symbol; the station holds a standing train, machines and wide platforms',async({browser},info)=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;
 await page.evaluate(()=>{const d=__zdbg(),s=d.UG.st.find(q=>q.nm==='Birkenstraße');window.__st=s;d.P.x=s.up[0]+Math.cos(s.a)*40;d.P.y=s.up[1]+Math.sin(s.a)*40;window.__iv=setInterval(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.P.hp=1e6},60)});await page.waitForTimeout(2500);
 const e=await page.evaluate(()=>{const d=__zdbg(),W=d.W3,n=d.nearest();return{sh:W.ubR&&W.ubR.children.length,glow:W.ubG.length,lab:n&&n.o.t,dep:!d.freeC(__st.up[0]-Math.cos(__st.a)*30,__st.up[1]-Math.sin(__st.a)*30,4)}});expect(e.sh).toBeGreaterThan(5);expect(e.glow).toBeGreaterThan(5);expect(e.lab).toBe('ube');expect(e.dep,'stairwell is solid').toBe(true);await page.screenshot({path:info.outputPath('ubahn-eingang.png')});
 await page.evaluate(()=>{const d=__zdbg();d.doAct(d.nearest().o)});await expect.poll(()=>page.evaluate(()=>__zdbg().P.x>__zdbg().UG.x0),{timeout:20000*ZF}).toBe(true);await page.waitForTimeout(2500);await page.screenshot({path:info.outputPath('ubahn-station.png')});
 const u=await page.evaluate(()=>{const d=__zdbg(),U=d.UG;return{h:Math.max(...U.rects.map(r=>r[2]*r[3])),halt:U.halt.length,tix:U.tix.length,free:d.freeC(d.P.x,d.P.y,12)}});expect(u.h).toBeGreaterThan(130000);expect(u.halt).toBeGreaterThan(3);expect(u.tix).toBeGreaterThan(1);expect(u.free).toBe(true);expect(g.errors).toEqual([]);await g.context.close();
});
/* Animationen 06: Bildfolgen je Bewegung aus zwei Blickwinkeln (seitlich und schräg). Gemessen wird am sichtbaren Skelett: wie weit Kopf, Hände und Knie im Bild wandern,
   dazu je Bewegung das, was sie ausmacht (Hand am Mund, Kopf tiefer, Magazin sichtbar …). */
test('animationen 06: frame sequences from the side and at an angle – sway, start and stop, exhaustion, hit by body part, eat, drink, bandage, door, pull up, pet, talk, yawn, lean, recoil, magazine, kneel before the fall; zombies bite and climb out; residents talk and yawn',async({browser})=>{
 test.setTimeout(900000*ZF);const g=await phoneGame(browser,{width:390,height:844}),{page}=g;
 const R=await page.evaluate(async()=>{const d=__zdbg(),P=d.P,out={};document.querySelector('#story button')?.click();d.me.opt={...(d.me.opt||{}),aloot:0,aatk:0,aeat:0};d.me.tut=99;
  d.op(B=>{B.surv=['Kalle','Lena','Mia','Ole'].map(n=>({n,j:'free'}))});
  try{
  window.__iv=setInterval(()=>{const d=__zdbg();document.querySelector('#story button')?.click();document.querySelector('[data-br="ok"]')?.click();for(const z of d.zs)if(!z.keep)z.dead=1;if(!window.__die)d.P.hp=d.S().maxHp;d.P.sta=100;d.P.dir=0;d.P.vx=d.P.vy=0;d.inp.mx=d.inp.my=0;d.base.nightAt=Date.now()+2e5;d.dbgSet('hrdT',1e9)},40);
  const fr=()=>new Promise(r=>requestAnimationFrame(r)),me=()=>d.W3.figs.get('me'),V=me().position.clone(),wp=o=>{o.getWorldPosition(V);return[V.x,V.y,V.z]},dst=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  const seq=async(setup,dur,probe)=>{const res={amp:[],pr:[],n:0};for(const v of [0,1]){window.__actDbg=null;window.__exDbg=null;window.__aimDbg=null;window.__mvDbg=0;window.__swDbg=null;P.spr=0;P.rl=0;/* kein zufälliges Rex-Streicheln mitten in der Bildfolge (legt sonst die Waffe weg) */P.em=null;P.petT=__zdbg().gt;window.__camDbg=v?[P.x+31,30,P.y+31,P.x,18,P.y]:[P.x,21,P.y+44,P.x,18,P.y];for(let i=0;i<5;i++)await fr();window.__actT0=__zdbg().gt;setup();const t0=__zdbg().gt,mn={},mx={};
    while(__zdbg().gt-t0<dur){await fr();const u=me().userData;res.n++;for(const k of ['head','hand','handL','knL','knR']){if(!u[k])continue;const w=wp(u[k]),s=d.proj3(w[0],w[1],w[2]);for(const a of [0,1]){const q=k+a;mn[q]=Math.min(mn[q]??1e9,s[a]);mx[q]=Math.max(mx[q]??-1e9,s[a])}}if(probe)res.pr.push(probe(u))}
    res.amp.push(Math.max(...Object.keys(mn).map(q=>mx[q]-mn[q])))}window.__camDbg=null;return res};
  const rng=a=>Math.max(...a)-Math.min(...a),hy=u=>wp(u.head)[1];
  {const s=await seq(()=>{},.5,hy);out.idleY=s.pr.reduce((a,b)=>a+b,0)/s.pr.length}
  {const s=await seq(()=>{window.__mvDbg=.55},1.3,u=>u.body.rotation.x);out.walk={amp:s.amp,roll:rng(s.pr),n:s.n}}
  {const s=await seq(()=>{window.__mvDbg=1},.5,u=>u.r6.ac);out.start={amp:s.amp,ac:Math.max(...s.pr)}}
  {const s=await seq(()=>{window.__mvDbg=1;setTimeout(()=>window.__mvDbg=0,350)},1,u=>u.r6.ac);out.stop={ac:Math.min(...s.pr)}}
  {const s=await seq(()=>{window.__exDbg=1},.8,hy);out.ex={y:Math.min(...s.pr),amp:s.amp}}
  out.hit=[];for(const z of [0,1,2]){const h0=d.R6N.hit,s=await seq(()=>{P.hz=[z,1,1];P.hitN=(P.hitN|0)+1},.7,u=>[u.head.rotation.z,u.body.rotation.y,u.body.position.y]);out.hit.push({n:d.R6N.hit-h0,amp:s.amp,head:rng(s.pr.map(q=>q[0])),twist:rng(s.pr.map(q=>q[1])),dip:rng(s.pr.map(q=>q[2]))})}
  {const s=await seq(()=>{window.__actDbg='eat'},1.1,u=>[dst(wp(u.hand),wp(u.head)),u.p6&&u.p6.eat&&u.p6.eat.visible?1:0]);out.eat={near:Math.min(...s.pr.map(q=>q[0])),prop:Math.max(...s.pr.map(q=>q[1])),amp:s.amp}}
  {const s=await seq(()=>{window.__actDbg='drink'},1.2,u=>[dst(wp(u.hand),wp(u.head)),u.head.rotation.z]);out.drink={near:Math.min(...s.pr.map(q=>q[0])),tilt:Math.max(...s.pr.map(q=>q[1])),amp:s.amp}}
  {const s=await seq(()=>{window.__actDbg='heal'},.9,u=>[dst(wp(u.hand),wp(u.handL)),u.p6&&u.p6.heal&&u.p6.heal.visible?1:0]);out.heal={near:Math.min(...s.pr.map(q=>q[0])),prop:Math.max(...s.pr.map(q=>q[1]))}}
  {const s=await seq(()=>{window.__actDbg='door';window.__mvDbg=.5},.55,u=>wp(u.hand)[0]-P.x);out.door={reach:Math.max(...s.pr),amp:s.amp}}
  {const s=await seq(()=>{window.__actDbg='pull'},1,hy);out.pull={rise:rng(s.pr),amp:s.amp}}
  {const s=await seq(()=>{window.__actDbg='pet'},1.1,hy);out.pet={y:Math.min(...s.pr),amp:s.amp}}
  {const s=await seq(()=>{window.__actDbg='talk'},1.6);out.talk={amp:s.amp}}
  {const s=await seq(()=>{window.__actDbg='yawn'},1.6,u=>[wp(u.hand)[1]-wp(u.head)[1],u.mouth?u.mouth.scale.y:9]);out.yawn={over:Math.max(...s.pr.map(q=>q[0])),mouth:Math.max(...s.pr.map(q=>q[1])),amp:s.amp}}
  {const s=await seq(()=>{window.__actDbg='lean'},.8,u=>u.knR.rotation.z);out.lean={knee:Math.min(...s.pr)}}
  d.me.inv.push({id:'a6g',k:'w',b:'ak47',r:0,u:0});d.me.eq.w='a6g';for(let i=0;i<8;i++)await fr();
  {const r0=d.R6N.rec,s=await seq(()=>{window.__aimDbg=1;setTimeout(()=>{P.swCnt=(P.swCnt|0)+1;P.flash=.06},120)},.7,u=>u.r6.rc);out.rec={n:d.R6N.rec-r0,k:Math.max(...s.pr),amp:s.amp,wk:me().userData.wk}}
  for(const k in d.me.ammo)d.me.ammo[k]=99;{const s=await seq(()=>{P.rlW='a6g';P.rlMax=1.6;P.rl=1.6},1.5,u=>u.mag&&u.mag.visible?1:0);out.rl={mag:Math.max(...s.pr),some:s.pr.filter(x=>x).length,all:s.pr.length,amp:s.amp}}
  /* Zombies: aus der Erde steigen (Arme zuerst nach oben), beim Festhalten beißen */
  {const z=d.mkZ('walker',P.x,P.y-60,1,true);z.keep=1;z.rise=0;z.hp=z.max=1e7;__zdbg().zs.push(z);const A=[];let t0=__zdbg().gt;while(__zdbg().gt-t0<1.6){await fr();const f=d.W3.figs.get('z'+z.id);if(f)A.push([z.rise,f.userData.shL.rotation.z,f.userData.knL.rotation.z])}if(!A.length)A.push([9,9,9]);out.rise={n:A.length,armUp:Math.max(...A.filter(q=>q[0]<.6).map(q=>q[1]),-9),kneeEarly:Math.min(...A.filter(q=>q[0]<.6).map(q=>q[2]),9),armEnd:A[A.length-1][1],kneeEnd:A[A.length-1][2]};
   const B=[];t0=__zdbg().gt;window.__gb=setInterval(()=>{z.x=P.x;z.y=P.y-15;z.dir=Math.PI/2;z.grab=1;z.grabV=1},16);while(__zdbg().gt-t0<1){await fr();const f=d.W3.figs.get('z'+z.id);if(f)B.push([f.userData.head.rotation.z,f.userData.mouth?f.userData.mouth.scale.y:0])}clearInterval(window.__gb);z.grab=0;z.grabV=0;z.keep=0;z.dead=1;out.bite={head:rng(B.map(q=>q[0])),mouth:rng(B.map(q=>q[1]))}}
  /* Bewohner im Leerlauf: reden mit den Händen, gähnen oder lehnen */
  {const seen=new Set(),t0=performance.now();while(performance.now()-t0<60000&&seen.size<2){await fr();for(const [k,f] of d.W3.figs)if(k.startsWith('sv')&&f.userData.i6)seen.add(f.userData.i6)}out.idle=[...seen]}
  /* Tod: erst auf die Knie, dann fällt die Figur */
  {window.__camDbg=null;window.__die=1;const u=me().userData,A=[];d.playerHurt(1e6);const t0=__zdbg().gt;while(__zdbg().gt-t0<1.1){await fr();const u=me()&&me().userData;if(u)A.push([__zdbg().gt-t0,wp(u.head)[1],u.kfT!=null?1:0,u.rg?1:0,u.dnO?1:0])}out.die={dead:P.dead>0,kneel:A.filter(q=>q[0]<.45&&q[2]&&!q[3]&&!q[4]).length,lowKneel:Math.min(...A.filter(q=>q[0]<.45).map(q=>q[1]),99),down:A.filter(q=>q[0]>.5&&(q[3]||q[4])).length,lowEnd:A.length?A[A.length-1][1]:99}}
  }catch(e){out.err=String(e&&e.stack||e).slice(0,400)}clearInterval(window.__iv);return out});
 const J=JSON.stringify(R);expect(R.err,J).toBeUndefined();
 expect(R.walk.n,J).toBeGreaterThan(6);for(const a of R.walk.amp)expect(a,'walk from both angles '+J).toBeGreaterThan(8);expect(R.walk.roll,'hips sway '+J).toBeGreaterThan(.05);
 expect(R.start.ac,'leans in when starting '+J).toBeGreaterThan(.25);expect(R.stop.ac,'leans back when stopping '+J).toBeLessThan(-.25);
 expect(R.idleY-R.ex.y,'exhausted: bent forward '+J).toBeGreaterThan(1.5);
 R.hit.forEach((h,z)=>{expect(h.n,'hit counted once per sequence '+J).toBe(2);for(const a of h.amp)expect(a,'hit '+z+' visible from both angles '+J).toBeGreaterThan(2)});expect(R.hit[0].head,'head snaps '+J).toBeGreaterThan(.3);expect(R.hit[1].twist,'torso twists '+J).toBeGreaterThan(.2);expect(R.hit[2].dip,'leg buckles '+J).toBeGreaterThan(1.2);
 expect(R.eat.near,'hand at the mouth '+J).toBeLessThan(10);expect(R.eat.prop).toBe(1);for(const a of R.eat.amp)expect(a,J).toBeGreaterThan(8);
 expect(R.drink.near,J).toBeLessThan(10);expect(R.drink.tilt,'head back '+J).toBeGreaterThan(.25);
 expect(R.heal.near,'hands meet at the forearm '+J).toBeLessThan(11);expect(R.heal.prop).toBe(1);
 expect(R.door.reach,'hand reaches for the handle '+J).toBeGreaterThan(5);expect(R.pull.rise,'straightens while pulling '+J).toBeGreaterThan(2);expect(R.idleY-R.pet.y,'kneels to pet '+J).toBeGreaterThan(3);
 for(const a of R.talk.amp)expect(a,'talking hands '+J).toBeGreaterThan(5);expect(R.yawn.over,'arms above the head '+J).toBeGreaterThan(0);expect(R.yawn.mouth,'mouth wide open '+J).toBeGreaterThan(2);expect(R.lean.knee,'one foot against the wall '+J).toBeLessThan(-.8);
 expect(R.rec.wk,J).toBe('ak47');expect(R.rec.n,'one recoil per shot '+J).toBe(2);expect(R.rec.k,J).toBeGreaterThan(.4);expect(R.rl.mag,'magazine in the left hand '+J).toBe(1);expect(R.rl.some,'only during the change '+J).toBeLessThan(R.rl.all);
 expect(R.rise.n,J).toBeGreaterThan(4);expect(R.rise.armUp,'arms reach up first '+J).toBeGreaterThan(2);expect(R.rise.kneeEarly,J).toBeLessThan(-.5);expect(R.rise.armEnd,'arms come down '+J).toBeLessThan(2.2);expect(R.rise.kneeEnd,'legs straighten '+J).toBeGreaterThan(-.5);
 expect(R.bite.head,'head lunges '+J).toBeGreaterThan(.2);expect(R.bite.mouth,'jaw snaps '+J).toBeGreaterThan(.6);
 expect(R.idle.length,'residents talk, yawn or lean '+J).toBeGreaterThan(0);
 expect(R.die.dead,J).toBe(true);expect(R.die.kneel,'kneels first '+J).toBeGreaterThan(0);expect(R.idleY-R.die.lowKneel,'sinks to the knees '+J).toBeGreaterThan(3);
 expect(g.errors).toEqual([]);await g.context.close();
});
/* Sound 05: Der Ausgang wird wirklich mitgeschnitten (hinter dem Begrenzer). In Ruhe ist er still, Wind kommt nur in Böen, Regen ist leise,
   viele laute Klänge zugleich übersteuern nicht, Leises bleibt unverändert, alle Stimmen enden wieder. */
for(const [dev,vp,pc] of [['phone',{width:390,height:844}],['PC',{width:1366,height:768},true]])test('sound 05 '+dev+': silence at rest by day, night and indoors, quiet fire, rain, limiter, released voices, door, glass, bark, recordings and moods',async({browser})=>{
 test.setTimeout(420000*ZF);const g=await phoneGame(browser,vp,pc),{page}=g;await page.mouse.click(vp.width/2,vp.height*.4);await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return!!d.AC&&!!d.LIM&&!!d.SND5.out&&d.AC.state})).toBe('running');await clean(page);
 await page.evaluate(async()=>{const d=__zdbg(),AC=d.AC;window.__noNote=1;
  const code=`class R extends AudioWorkletProcessor{constructor(){super();this.e=0;this.pk=0;this.n=0;this.port.onmessage=()=>{this.port.postMessage({e:this.e,pk:this.pk,n:this.n});this.e=this.pk=this.n=0}}process(i){const c=i[0][0];if(c){for(let k=0;k<c.length;k++){const v=c[k];this.e+=v*v;const a=v<0?-v:v;if(a>this.pk)this.pk=a}this.n+=c.length}return true}}registerProcessor('rec5',R)`;
  await AC.audioWorklet.addModule(URL.createObjectURL(new Blob([code],{type:'application/javascript'})));const rec=new AudioWorkletNode(AC,'rec5'),z=AC.createGain();z.gain.value=0;d.SND5.out.connect(rec);rec.connect(z);z.connect(d.LIM);
  const get=()=>new Promise(r=>{rec.port.onmessage=e=>r(e.data);rec.port.postMessage(0)});
  window.__lvl=async(ms,fn)=>{await get();if(fn)fn();await new Promise(r=>setTimeout(r,ms));const q=await get(),rms=Math.sqrt(q.e/Math.max(1,q.n));return{db:rms>0?Math.round(200*Math.log10(rms))/10:-140,rms,pk:q.pk,n:q.n}};
  window.__mus=v=>{const d=__zdbg();d.me.opt=d.me.opt||{};d.me.opt.mus=v;d.applyOpts()};const P=d.P;window.__at=[P.x,P.y];window.__rain=0;
  window.__hold=setInterval(()=>{const d=__zdbg(),P=d.P;P.x=window.__at[0];P.y=window.__at[1];P.mv=0;P.hp=d.S().maxHp;P.sta=100;d.WX.rain=window.__rain;/* ferne Einzelklänge (Krähe, Knarren, Wind) kommen alle 30–100 s: für die Stillemessung aufgeschoben */if(!window.__umw)for(const k of ['tropfen','kraehe','knarz','wind','gitarre'])d.UMW.t[k]=99;for(const z of d.zs)if(!z.dead&&!z.keep)z.dead=1},60)});
 await expect.poll(()=>page.evaluate(()=>__zdbg().SMP.st),{timeout:120000*ZF}).toBe(2);expect(await page.evaluate(()=>Object.keys(__zdbg().SMP.B).length)).toBeGreaterThan(70);
 const lvl=(ms)=>page.evaluate(ms=>window.__lvl(ms),ms),R={},/* Dauerrauschen wäre in jedem Fenster da: der leiseste von vier halben Sekunden zählt (ein einzelner ferner Schrei stört so nicht) */quiet=async()=>{return page.evaluate(async()=>{let m=null;for(let i=0;i<4;i++){const q=await window.__lvl(500);if(!m||q.db<m.db)m=q}return m})};
 /* Musik aus: in der Base nur das leise Feuer; draußen, nachts und im Haus still (unter −60 dBFS) */
 await page.evaluate(()=>window.__mus(0));await page.waitForTimeout(5000);R.base=await quiet();expect(R.base.n).toBeGreaterThan(8000);expect(R.base.db,'only the quiet fire in the base: '+JSON.stringify(R.base)).toBeLessThan(-30);expect(await page.evaluate(()=>!!__zdbg().LPS.feuer)).toBe(true);
 await page.evaluate(()=>{const d=__zdbg();let x=1774,y=1785-520;for(let k=0;k<400&&!d.freeC(x,y,14);k++){x+=9;if(k%40===39){x-=360;y-=14}}window.__at=[x,y]});await page.waitForTimeout(1500);expect(await page.evaluate(()=>__zdbg().inBase())).toBe(false);await page.waitForTimeout(2500);R.day=await quiet();expect(R.day.db,'street by day').toBeLessThan(-60);
 await page.evaluate(()=>{const d=__zdbg();d.dbgSet('phase','night');d.dbgSet('toSpawn',5);d.applyOpts()});await page.waitForTimeout(2500);expect(await page.evaluate(()=>__zdbg().phase)).toBe('night');R.night=await quiet();expect(R.night.db,'street at night').toBeLessThan(-60);
 await page.evaluate(()=>{const d=__zdbg(),b=d.world().blds.find(b=>b.ent&&d.sndIn(b.cx,b.cy));window.__at=[b.cx,b.cy]});await page.waitForTimeout(1500);expect(await page.evaluate(()=>!!__zdbg().sndIn(__zdbg().P.x,__zdbg().P.y))).toBe(true);R.inside=await quiet();expect(R.inside.db,'indoors').toBeLessThan(-60);
 /* Stimmung an: hörbar, aber leise und ohne Spitzen; danach passt sie zur Lage */
 await page.evaluate(()=>window.__mus(1));await expect.poll(()=>page.evaluate(()=>{const s=__zdbg().STM;return s?s.jetzt+(s.stat.fl>0):''}),{timeout:60000}).toBe('nachttrue');await page.waitForTimeout(6000);R.music=await lvl(5000);expect(R.music.db).toBeGreaterThan(-75);expect(R.music.db,'music stays in the background: '+JSON.stringify(R.music)).toBeLessThan(-26);expect(R.music.pk).toBeLessThan(.4);
 await page.evaluate(()=>{const d=__zdbg();window.__mus(0);d.dbgSet('phase','day');d.dbgSet('toSpawn',0);let x=1774,y=1785-520;for(let k=0;k<400&&!d.freeC(x,y,14);k++){x+=9;if(k%40===39){x-=360;y-=14}}window.__at=[x,y]});
 /* Regen: Tropfen, leise; im Trockenen danach wieder still */
 await page.evaluate(()=>{window.__rain=1});await page.waitForTimeout(2500);R.rain=await lvl(3000);expect(R.rain.db).toBeGreaterThan(-62);expect(R.rain.db,'rain is quiet: '+JSON.stringify(R.rain)).toBeLessThan(-30);expect(await page.evaluate(()=>__zdbg().SMP.B.regen[0].duration)).toBeGreaterThan(4);
 await page.evaluate(()=>{window.__rain=0});await page.waitForTimeout(4000);R.dry=await quiet();expect(R.dry.db,'silent again after the rain').toBeLessThan(-60);
 /* Begrenzer: 14 Schrotschüsse und zwei Explosionen zugleich übersteuern nicht; ein leiser Ton läuft unverändert durch */
 R.loud=await page.evaluate(()=>window.__lvl(900,()=>{const d=__zdbg(),P=d.P;for(let i=0;i<14;i++)d.gunSnd('shotgun',P.x,P.y,1);d.sfx('boom');d.SFX.boom();d.SFX.ram()}));expect(R.loud.pk,'loud: '+JSON.stringify(R.loud)).toBeGreaterThan(.15);expect(R.loud.pk).toBeLessThan(.92);
 await page.waitForTimeout(2500);R.soft=await page.evaluate(async()=>{const d=__zdbg(),AC=d.AC,o=AC.createOscillator(),g=AC.createGain();o.frequency.value=440;g.gain.value=.03;o.connect(g);g.connect(d.LIM);o.start();await new Promise(r=>setTimeout(r,500));const q=await window.__lvl(800);o.stop();g.disconnect();return q});expect(R.soft.rms/(.03/Math.SQRT2),'a quiet tone keeps its level: '+JSON.stringify(R.soft)).toBeGreaterThan(.85);expect(R.soft.rms/(.03/Math.SQRT2)).toBeLessThan(1.15);
 /* Stimmen: Grenze wird gehalten und alle Stimmen enden wieder */
 await page.waitForTimeout(3000);const S4=await page.evaluate(()=>{const S=__zdbg().SND4;return{n:S.n,peak:S.peak,max:S.max}});expect(S4.peak).toBeLessThanOrEqual(S4.max+8);expect(S4.n).toBe(0);
 /* Jeder Klang des Spiels hat eine Aufnahme; Stimmen je Art, höchstens zwei zugleich */
 const V=await page.evaluate(async()=>{const d=__zdbg(),w=ms=>new Promise(r=>setTimeout(r,ms));for(const k in d.SFX){d.sfx(k);await w(50)}const S0={...d.SND7};for(const t of ['walker','runner','brute','kriech','spitter'])for(const a of ['moan','see','att','die']){d.zVoice(a,d.mkZ(t,d.P.x+60,d.P.y,1,false),60)}const n=Object.keys(S0).reduce((a,k)=>a+d.SND7[k]-S0[k],0);return{miss:Object.keys(d.SMP.miss),n}});expect(V.miss).toEqual([]);expect(V.n).toBeLessThanOrEqual(2);expect(V.n).toBeGreaterThan(0);
 /* Tür (beim Betreten eines Hauses), Glas, Bellen */
 const ev=await page.evaluate(async()=>{const d=__zdbg(),P=d.P,S=d.SND5,o={d0:S.door,g0:S.glass,b0:S.bark};d.doorSnd();o.dn=d.SND4.n;d.glassSnd(P.x+40,P.y);d.barkFx(P.x+50,P.y);o.d1=S.door;o.g1=S.glass;o.b1=S.bark;return o});expect(ev.d1).toBe(ev.d0+1);expect(ev.dn).toBeGreaterThan(1);expect(ev.g1).toBe(ev.g0+1);expect(ev.b1).toBe(ev.b0+1);
 await page.evaluate(()=>clearInterval(window.__hold));console.log('sound 05 '+dev+': '+Object.entries(R).map(([k,v])=>k+' '+v.db+' dB').join(', '));
 expect(g.errors).toEqual([]);await g.context.close();
});
for(const [dev,vp,pc] of [['phone',{width:390,height:844}],['PC',{width:1366,height:768},true]])test('sound 04 '+dev+': three volume sliders, voice cap, own sound per weapon near and far, reload, hits per material, zombie steps, wind, tin rain, scream, growl',async({browser})=>{
 test.setTimeout(420000*ZF);const g=await phoneGame(browser,vp,pc),{page}=g;await page.mouse.click(vp.width/2,vp.height*.4);await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return!!d.AC&&!!d.fxG&&!!d.voG&&!!d.muG&&d.SCH.length})).toBe(pc?10:6);await clean(page);
 /* Regler: Einstellungen zeigen Musik, Effekte, Stimmen; Effekte auf 40 % ändert nur den Effekt-Bus */
 await page.evaluate(()=>{openSheet('opt');document.querySelector('[data-a="optv:0"]')?.click()});for(const k of ['volM','volF','volV'])await expect(page.locator(`#body input[data-o="${k}"]`)).toHaveValue('100');
 await page.evaluate(()=>{const r=document.querySelector('#body input[data-o="volF"]');r.value=40;r.dispatchEvent(new Event('input',{bubbles:true}))});await expect(page.locator('#body [data-v="volF"]')).toHaveText('40%');
 expect(await page.evaluate(()=>{const d=__zdbg();return[d.fxG.gain.value,d.voG.gain.value,d.muG.gain.value].map(v=>+v.toFixed(2))})).toEqual([.4,1,1]);
 expect(await page.evaluate(()=>{const d=__zdbg(),r=document.querySelector('#body input[data-o="volF"]');r.value=100;r.dispatchEvent(new Event('input',{bubbles:true}));const a=d.fxG.gain.value;d.me.opt.snd=0;d.applyOpts();const b=[d.fxG.gain.value,d.voG.gain.value,d.muG.gain.value];d.me.opt.snd=1;d.applyOpts();closeAll();return[a,...b,d.fxG.gain.value]})).toEqual([1,0,0,0,1]);
 /* Waffen: eigener Schuss je Waffe, fremder Schuss nah hell und laut, fern dumpf und leise, rechts/links */
 const R=await page.evaluate(async()=>{const d=__zdbg(),P=d.P,S=d.SND4,w=ms=>new Promise(r=>setTimeout(r,ms)),o={};for(const k of ['pistol','mp5','shotgun','ak','rpg']){d.gunSnd(k,P.x,P.y,1);await w(80)}o.shot={...S.shot};
  const yw=d.camS.yaw,fx=Math.cos(yw),fy=Math.sin(yw),rx=-Math.sin(yw),ry=Math.cos(yw),at=(f,r)=>[P.x+fx*f+rx*r,P.y+fy*f+ry*r];let q=at(60,0);d.gunSnd('ak',q[0],q[1]);o.near={...S.last};await w(80);const f0=S.far;q=at(900,0);d.gunSnd('ak',q[0],q[1]);o.far={...S.last};o.farN=S.far-f0;await w(80);q=at(60,200);d.gunSnd('ak',q[0],q[1]);o.right=S.last.pan;await w(80);q=at(60,-200);d.gunSnd('ak',q[0],q[1]);o.left=S.last.pan;await w(80);const b0=S.back;q=at(-300,0);d.gunSnd('ak',q[0],q[1]);o.back=S.back-b0;o.backF=S.last.f;q=at(300,0);await w(80);d.gunSnd('ak',q[0],q[1]);o.frontF=S.last.f;
  /* Nachladen in drei Griffen, leeres Magazin klickt */for(const st of [1,2,3]){d.rlSnd('shotgun',st);await w(60)}o.rl=S.rl;o.rlK=S.rlK;d.drySnd();o.dry=S.dry;return o});
 for(const k of ['pistol','mp5','shotgun','ak','rpg'])expect(R.shot[k],k).toBeGreaterThan(0);expect(R.near.v).toBeGreaterThan(R.far.v*6);expect(R.near.f).toBeGreaterThan(10000);expect(R.far.f).toBeLessThan(1500);expect(R.farN).toBe(1);expect(R.right).toBeGreaterThan(.5);expect(R.left).toBeLessThan(-.5);expect(R.back).toBe(1);expect(R.backF).toBeLessThan(R.frontF*.7);expect(R.rl).toBe(3);expect(R.rlK).toBe('shotgun3');expect(R.dry).toBe(1);
 /* Im Spiel: Kugel in die Wand und in einen Zombie, Zombies laufen vorbei, Fenster pfeift, Regen auf dem Autodach, Schrei, Rex knurrt */
 const spot=await page.evaluate(()=>{const d=__zdbg(),P=d.P;window.__p0=[P.x,P.y];/* freie Fläche vor der Base: dort schiebt nichts die Prüfzombies weg */let o=null;for(let r=d.BH+260;r<1400&&!o;r+=50)for(let a=0;a<16&&!o;a++){const x=d.BX+Math.cos(a*.3927)*r,y=d.BY+Math.sin(a*.3927)*r;let ok=!d.sndIn(x,y);for(let dx=-60;dx<=180&&ok;dx+=40)for(let dy=-160;dy<=160&&ok;dy+=40)if(!d.freeC(x+dx,y+dy,14))ok=false;if(ok)o=[x,y]}if(!o)return null;window.__hp4=setInterval(()=>{P.x=o[0];P.y=o[1];P.hp=d.S().maxHp},20);P.x=o[0];P.y=o[1];
  for(const z of d.zs)z.dead=1;d.SND4.zst={};for(const [t,i] of [['walker',0],['brute',1],['runner',2]]){const z=d.mkZ(t,o[0]+60+i*40,o[1]-140,1,false);z.rise=1;z.keep=1;z.sp=0;z.hp=z.max=1e6;__zdbg().zs.push(z)}let g0=__zdbg().gt;window.__zw=setInterval(()=>{const D=__zdbg(),dg=Math.min(.5,Math.max(0,D.gt-g0));g0=D.gt;for(const z of D.zs)if(!z.keep)/* Streuner (z. B. ein Kriecher) machen eigene Schrittgeräusche */z.dead=1;else{/* nach Spielzeit, nicht nach der Uhr: sonst wären es bei 1 FPS Sprünge */z.y+=dg*50;if(!(Math.abs(z.y-o[1])<150))z.y=o[1]-140}},30);return o});expect(spot).not.toBeNull();
 await expect.poll(()=>page.evaluate(()=>Object.keys(__zdbg().SND4.zst).sort().join()),{timeout:90000*ZF}).toBe('hv,sh,sl');
 await page.evaluate(()=>{clearInterval(window.__zw);const d=__zdbg(),z=d.zs.find(z=>z.keep&&z.type==='brute');for(const q of d.zs)if(q!==z)q.dead=1;window.__zb=setInterval(()=>{const D=__zdbg();if(D.bullets.length<1){/* Kugel auf den Zombie, wo immer er gerade steht */const a=Math.atan2(z.y-D.P.y,z.x-D.P.x);D.bullets.push({x:z.x-Math.cos(a)*50,y:z.y-Math.sin(a)*50,vx:Math.cos(a)*820,vy:Math.sin(a)*820,life:.3,dmg:1,p:0,g:'pistol'})}},120)});
 await expect.poll(()=>page.evaluate(()=>__zdbg().SND4.hit.flesh|0),{timeout:60000*ZF}).toBeGreaterThan(0);
 await page.evaluate(()=>{clearInterval(window.__zb);clearInterval(window.__hp4);const d=__zdbg(),P=d.P;for(const z of d.zs)z.dead=1;P.x=__p0[0];P.y=__p0[1];let k=0;window.__zb=setInterval(()=>{const D=__zdbg();if(D.bullets.length<1){/* in der Base reihum in vier Richtungen bis zur nächsten Wand */const c=(k++%4)*Math.PI/2;D.bullets.push({x:D.P.x+Math.cos(c)*20,y:D.P.y+Math.sin(c)*20,vx:Math.cos(c)*820,vy:Math.sin(c)*820,life:.7,dmg:1,p:0,g:'pistol'})}},120)});
 await expect.poll(()=>page.evaluate(()=>{const h=__zdbg().SND4.hit;return(h.wood|0)+(h.metal|0)+(h.stone|0)}),{timeout:60000*ZF}).toBeGreaterThan(0);await page.evaluate(()=>clearInterval(window.__zb));
 const W=await page.evaluate(async()=>{const d=__zdbg(),P=d.P,S=d.SND4,w=ms=>new Promise(r=>setTimeout(r,ms)),o={gl:(d.g6N.gl||[]).length},hold=(x,y)=>{clearInterval(window.__hp4);window.__hp4=setInterval(()=>{P.x=x;P.y=y},20)},until=async(f,ms)=>{const t=performance.now();while(performance.now()-t<ms){if(f())return true;await w(100)}return false};
  /* Sound 06: kein pfeifendes Fensterrauschen mehr – auch direkt am kaputten Fenster bleibt es still */if(o.gl){const q=d.g6N.gl[0];hold(q[0],q[1]);o.wind=await until(()=>S.wind>0||S.windN>0,4000)}const c=d.cars.find(c=>!d.sndIn(c.x+50,c.y));hold(c.x+50,c.y);d.WX.rain=1;window.__rn=setInterval(()=>{d.WX.rain=1},50);o.tin=await until(()=>S.tin>.2&&S.tinN>2,25000);clearInterval(window.__rn);d.WX.rain=0;clearInterval(window.__hp4);
  const s0=S.scr;d.farScr();o.scr=S.scr-s0;o.dog=!!d.DOG;return o});
 expect(W.gl).toBeGreaterThan(0);expect(W.wind,'no wind noise at a broken window').toBe(false);expect(W.tin).toBe(true);expect(W.scr).toBe(1);
 if(W.dog){await page.evaluate(()=>{const d=__zdbg(),D=d.DOG;D.away=0;D.grN=0;const z=d.mkZ('walker',D.x+260,D.y,1,false);z.rise=1;z.sp=0;z.keep=1;z.bkd=1;__zdbg().zs.push(z);window.__zg=setInterval(()=>{const q=__zdbg().DOG;z.x=q.x+260;z.y=q.y},50)});await expect.poll(()=>page.evaluate(()=>__zdbg().SND4.grw),{timeout:40000*ZF}).toBeGreaterThan(0);await page.evaluate(()=>clearInterval(window.__zg))}
 /* Stimmenbegrenzung: Dauerfeuer bleibt unter der Grenze und klingt wieder ab */
 const L=await page.evaluate(async()=>{const d=__zdbg(),P=d.P,S=d.SND4;for(let i=0;i<400;i++){d.sfx(['kill','boom','g4','gen3','al3'][i%5]);d.stepSnd(P.x,P.y);if(i%20===19)await new Promise(r=>setTimeout(r,50))}const o={max:S.max,peak:S.peak,drop:S.drop};await new Promise(r=>setTimeout(r,4500));/* das Ende eines Klangs meldet der Browser auf ausgelasteten Rechnern verspätet */for(let t=0;t<40&&S.n>4;t++)await new Promise(r=>setTimeout(r,250));o.n=S.n;return o});
 expect(L.max).toBe(pc?44:22);expect(L.peak).toBeLessThanOrEqual(L.max+8);expect(L.drop).toBeGreaterThan(0);expect(L.n).toBeLessThanOrEqual(4);
 expect(g.errors).toEqual([]);await g.context.close();
});
/* Weißbild 01: Bild messen, wie es der Spieler sieht. Helligkeit und Anteil fast weißer/schwarzer Punkte im 3D-Bild (ohne HUD) */
const wbHook=()=>{const R=__zdbg().R3,o=R.render;window.__want=null;R.render=function(s,c){o.call(R,s,c);if(!__want||R.getRenderTarget()!==null||--__want.n>0)return;const w=window.__w=__want;__want=null;const v=document.createElement('canvas');v.width=48;v.height=27;const g=v.getContext('2d');g.drawImage(R.domElement,0,0,48,27);const d=g.getImageData(0,0,48,27).data;let q=0,h=0,k=0;for(let i=0;i<d.length;i+=4){const m=(d[i]+d[i+1]+d[i+2])/3;q+=m;if(m>245)h++;if(m<4)k++}w.r({m:q/1296,w:h/1296,k:k/1296})}},wbPic=page=>page.evaluate(()=>new Promise(r=>{window.__want={n:4,r}}));
const wbStart=async(browser)=>{const context=await browser.newContext({viewport:{width:480,height:270}});await context.route(STATRX,r=>r.abort());const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/THREE\.WebGLProgram|GL_INVALID|Shader Error|Shader-Baustein|incomplete/i.test(m.text()))errors.push(m.text().slice(0,400))});
 await page.addInitScript(()=>{for(const k of ['za_help','za_setup','za_dbg','za_fx9'])localStorage.setItem(k,'1');localStorage.setItem('za_devopt',JSON.stringify({q:1,film:1,sh:0}))});await page.goto(URL0,{waitUntil:'domcontentloaded'});await page.locator('#goSolo').click({timeout:120000*ZF});await page.locator('#slotP [data-s="new"]').click({timeout:30000*ZF});await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:90000*ZF});
 await page.evaluate(()=>{setInterval(()=>{const d=__zdbg();d.P.hp=1e6;for(const z of d.zs)z.dead=1},40);
  /* Störung im Szenenbild: jeder n-te Punkt mit einem zur Laufzeit erzeugten ungültigen Wert oder eine helle Fläche */
  window.__bad=(expr,n)=>{if(window.__bq)__bq.parent.remove(__bq);window.__bq=null;if(!expr)return;const m=new THREE.ShaderMaterial({uniforms:{z:{value:0}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform float z;void main(){vec2 q=mod(floor(gl_FragCoord.xy),'+n+'.);if(q.x>1.||q.y>1.)discard;gl_FragColor=vec4(vec3('+expr+'),1.);}',depthTest:false,depthWrite:false,transparent:true,blending:THREE.NoBlending});const q=window.__bq=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m);q.frustumCulled=false;q.renderOrder=9999;__zdbg().scn.add(q)}});
 await page.evaluate(wbHook);await page.waitForTimeout(2500);return{context,page,errors}};
test('weissbild 01: NaN and Inf in the scene picture do not spread, the end picture stays normal',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await wbStart(browser),{page}=g;expect(await page.evaluate(()=>[__zdbg().G9L(),__zdbg().PX9()])).toEqual([1,1]);
 let a=await wbPic(page);expect(a.m).toBeGreaterThan(25);expect(a.m).toBeLessThan(170);
 for(const e of ['z/z','1./z','-1./z']){/* Vergleichsbild unmittelbar davor: sonst zählte auf langsamen Rechnern der Tagesverlauf mit */await page.evaluate(()=>__bad(''));await page.waitForTimeout(300);a=await wbPic(page);await page.evaluate(e=>__bad(e,10),e);const b=await wbPic(page);expect(Math.abs(b.m-a.m),e+' '+JSON.stringify([a,b])).toBeLessThan(22);expect(b.w,e).toBeLessThan(.02);expect(b.k,e).toBeLessThan(.1)}
 await page.evaluate(()=>__bad());expect(g.errors).toEqual([]);await g.context.close();
});
test('weissbild 01: the watchdog leaves good, bright and dark pictures alone, switches Kino-Look off for a broken one, reports the GPU, and can be switched on again',async({browser})=>{
 test.setTimeout(300000*ZF);const g=await wbStart(browser),{page}=g,look=async()=>{const n=await page.evaluate(()=>{const w=__zdbg().WB;w.next=1;w.hit=0;return w.n});await expect.poll(()=>page.evaluate(n=>{const w=__zdbg().WB;if(w.n===n+1&&!w.sy&&w.hit)w.next=1;return w.n>n&&!w.hit&&!w.sy},n),{timeout:60000*ZF,intervals:[60]}).toBe(true);return page.evaluate(()=>[__zdbg().WBO,__zdbg().PX9()])};
 // von selbst wenige Sekunden nach dem Start geprüft
 await expect.poll(()=>page.evaluate(()=>__zdbg().WB.n),{timeout:60000*ZF}).toBeGreaterThan(0);expect(await look()).toEqual([0,1]);const r=await page.evaluate(()=>__zdbg().WB.r);expect(r.w).toBeLessThan(.3);expect(r.k).toBeLessThan(.6);expect(r.b).toBe(0);
 // wirklich weiße oder schwarze Szene (auch ohne Bildkette so): kein Eingriff
 for(const e of ['1.5','0.'])for(const n of [1]){await page.evaluate(([e,n])=>__bad(e,n),[e,n]);expect(await look(),'scene '+e).toEqual([0,1])}await page.evaluate(()=>__bad());
 // Bildkette liefert Weiß, die Szene selbst ist normal: aus, Hinweis, Bericht mit Grafikkarte, Bild wieder normal
 await page.evaluate(()=>{const m=__zdbg().Q9.m.up;m.fragmentShader='void main(){gl_FragColor=vec4(30.);}';m.needsUpdate=true});/* der Rand bleibt durch die Vignette dunkler, wie in der Rückmeldung */expect((await wbPic(page)).m).toBeGreaterThan(150);
 expect(await look()).toEqual([1,0]);expect(await page.evaluate(()=>[localStorage.getItem('za_wbaus'),__zdbg().OPT('film'),__zdbg().G9L()])).toEqual(['1',0,1]);
 const rep=await page.evaluate(()=>{const d=__zdbg();return{k:[...d.RM.m.keys()],g:d.gpuName(),m:[(d.M6.on&&d.M6.on.m)||'',...d.M6.q.map(o=>o.m)].join('|')}});expect(rep.g.length).toBeGreaterThan(3);expect(rep.k.some(k=>/Bildwächter: #D-Bild weiß, Kino-Look aus/.test(k)&&k.includes(rep.g.replace(/\d+/g,'#').slice(0,20))),JSON.stringify(rep)).toBe(true);expect(rep.m).toContain('3D-Bild gestört: Kino-Look ist auf diesem Gerät jetzt aus.');
 const b=await wbPic(page);expect(b.w).toBeLessThan(.3);expect(b.m).toBeGreaterThan(25);
 // im Menü wieder einschaltbar; viele ungültige Punkte: auch das Relief geht aus
 await page.evaluate(()=>__zdbg().doAction('opt:film'));expect(await page.evaluate(()=>[__zdbg().WBO,__zdbg().OPT('film'),localStorage.getItem('za_wbaus')])).toEqual([0,1,null]);await wbPic(page);expect(await look()).toEqual([0,1]);
 await page.evaluate(()=>__bad('z/z',3));expect(await look()).toEqual([2,0]);expect(await page.evaluate(()=>__zdbg().G9L())).toBe(0);
 expect(g.errors).toEqual([]);await g.context.close();
});
for(const pc of [true,false])test('weissbild 01 '+(pc?'PC':'phone')+': real first start without test switches: help, setup, intro flight, skip, introduction, with a normal 3D picture',async({browser})=>{
 test.setTimeout(300000*ZF);const context=await browser.newContext(pc?{viewport:{width:960,height:540}}:{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await context.route(STATRX,r=>r.abort());const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/THREE\.WebGLProgram|GL_INVALID|Shader Error/i.test(m.text()))errors.push(m.text().slice(0,400))});
 if(pc)await page.addInitScript(()=>localStorage.setItem('za_fx9','1'));/* volle Bildkette auch ohne Grafikkarte, sonst nichts vorbelegt */
 const pic=async(n,y0,y1)=>{const b=(await page.screenshot({path:test.info().outputPath(n+'.png')})).toString('base64');return page.evaluate(async([b,y0,y1])=>{const i=new Image();i.src='data:image/png;base64,'+b;await i.decode();const c=document.createElement('canvas');c.width=60;c.height=60;const g=c.getContext('2d');g.drawImage(i,0,i.height*y0,i.width,i.height*(y1-y0),0,0,60,60);const d=g.getImageData(0,0,60,60).data;let s=0,w=0,k=0;for(let q=0;q<d.length;q+=4){const m=(d[q]+d[q+1]+d[q+2])/3;s+=m;if(m>245)w++;if(m<6)k++}return{m:s/3600,w:w/3600,k:k/3600}},[b,y0,y1])},fine=(r,n)=>{expect(r.w,n+JSON.stringify(r)).toBeLessThan(.25);expect(r.k,n+JSON.stringify(r)).toBeLessThan(.5);expect(r.m,n).toBeGreaterThan(20);expect(r.m,n).toBeLessThan(200)};
 await page.goto(URL0,{waitUntil:'domcontentloaded'});expect(await page.evaluate(()=>[localStorage.getItem('za_dbg'),localStorage.getItem('za_intro3'),window.__tutOff])).toEqual([null,null,undefined]);
 await expect(page.locator('#help')).toHaveClass(/on/,{timeout:120000*ZF});await page.locator('#helpX').click();await expect(page.locator('#help')).not.toHaveClass(/on/);
 await page.locator('#goSolo').click({timeout:60000*ZF});await page.locator('#slotP [data-s="new"]').click({timeout:30000*ZF});await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:90000*ZF});
 await expect(page.locator('body')).toHaveClass(/setupOn/,{timeout:30000*ZF});
 // Einrichtung: am PC durchklicken und die schöne Grafik wählen (volle Bildkette), am Handy überspringen
 if(pc)for(let i=0;i<9&&await page.evaluate(()=>document.body.classList.contains('setupOn'));i++){const q=page.locator('#setup [data-su="seg:q:1"]');if(await q.count()){await expect(page.locator('#setup .rec')).toContainText('wir empfehlen',{timeout:90000*ZF});await q.click()}await page.locator('#setup [data-su="next"]').click()}else await page.locator('#setup [data-su="skip"]').click();
 await expect(page.locator('body')).not.toHaveClass(/setupOn/);
 // Einstiegsflug läuft, Bild normal, dann überspringen
 await expect(page.locator('body')).toHaveClass(/intro3/,{timeout:30000*ZF});await expect(page.locator('#intro3')).toBeVisible();fine(await pic('intro',.2,.75),'intro');
 await page.locator('#intro3').click();await expect(page.locator('body')).not.toHaveClass(/intro3/);expect(await page.evaluate(()=>localStorage.getItem('za_intro3'))).toBe('1');
 // Geschichte, danach steht der erste Schritt der Einführung in der Zielzeile
 await page.locator('#story button').first().click({timeout:30000*ZF});await expect(page.locator('#goalT')).toBeVisible();await expect(page.locator('#goalT')).toContainText(/Lauf los|Lauf mit|W A S D/,{timeout:30000*ZF});
 await page.waitForTimeout(6000);fine(await pic('einfuehrung',.15,.8),'game');expect(await page.evaluate(()=>localStorage.getItem('za_wbaus'))).toBeNull();
 expect(errors).toEqual([]);await context.close();
});
/* Figur 01: Rückstoß, Treffer und Erschöpfung haben den Körper mit Schusswaffe Bild für Bild aus dem Bild geschoben; dazu die Sicherung gegen ungültige Zahlen für alle Figuren */
for(const pc of [false,true])test('figur 01 '+(pc?'PC':'phone')+': the own figure stays at its place while shooting, switching weapons, being hit, in cover, sprinting, sitting, reviving and after a tab change; an invalid number is repaired in the next picture for every kind of figure',async({browser})=>{
 test.setTimeout(420000*ZF);const g=await phoneGame(browser,pc?{width:700,height:500}:{width:390,height:844},pc),{page}=g;
 /* Haltungen messen, nicht malen: ohne Bildausgabe laufen die rund 3000 Bilder auch ohne Grafikkarte in unter einer Minute */await page.evaluate(()=>{const d=__zdbg();d.WB.next=1e9;d.R3.render=()=>{}});
 const R=await page.evaluate(async()=>{const d=__zdbg(),P=d.P,out={};document.querySelector('#story button')?.click();d.me.opt={...(d.me.opt||{}),aloot:0,aatk:0,aeat:0};d.me.tut=99;window.__iv=setInterval(()=>{const d=__zdbg();document.querySelector('#story button')?.click();for(const z of d.zs)if(!z.keep)z.dead=1;if(!window.__die){d.P.hp=Math.max(d.P.hp,d.S().maxHp*.3)}d.P.sta=100;d.base.nightAt=Date.now()+2e5;d.dbgSet('hrdT',1e9)},40);
  const fr=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))),me=()=>d.W3.figs.get('me'),V=me().position.clone(),off=()=>{const f=me();if(!f||!f.visible||!f.parent)return 999;f.updateMatrixWorld(true);const u=f.userData;u.head.getWorldPosition(V);const a=Math.hypot(V.x-P.x,V.z-P.y);u.body.getWorldPosition(V);const r=Math.max(a,Math.hypot(V.x-P.x,V.z-P.y));return r===r?r:998};
  for(const [id,b] of [['f1g','pistol'],['f1r','ak47'],['f1s','shotgun'],['f1k','knife']])if(d.WPN[b])d.me.inv.push({id,k:'w',b,r:0,u:0});const guns=d.me.inv.filter(i=>/^f1/.test(i.id)).map(i=>i.id);
  const shot=()=>{P.swCnt=(P.swCnt|0)+1;P.flash=.06;P.lastShot=__zdbg().gt};
  /* 1. Dauerfeuer im Stand, dann erschöpft mit Waffe stehen */
  d.me.eq.w='f1g';for(let i=0;i<6;i++)await fr();const r0=d.R6N.rec;let m=0;for(let i=0;i<40;i++){shot();for(let k=0;k<3;k++){await fr();m=Math.max(m,off())}}out.fire={off:m,n:d.R6N.rec-r0};
  window.__exDbg=1;m=0;for(let i=0;i<40;i++){await fr();m=Math.max(m,off())}window.__exDbg=null;out.tired=m;
  /* 2. Dauerlauf mit festem Zufall */
  let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;m=0;let bad=null;out.did={};const at=[P.x,P.y];
  for(let i=0;i<260;i++){const q=Math.floor(rnd()*10);out.did[q]=(out.did[q]|0)+1;
   if(q===0){P.hz=[i%3,i%2?1:-1,1];P.hitN=(P.hitN|0)+1;P.hitT=.2}else if(q===1)d.me.eq.w=guns[i%guns.length];else if(q===2){P.spr=1;window.__mvDbg=1}else if(q===3){P.spr=0;window.__mvDbg=null}else if(q===4)P.sit=!P.sit;else if(q===5)window.__exDbg=window.__exDbg==null?1:null;
   else if(q===6){P.cov=P.cov?null:{x:P.x+20,y:P.y,a:0};P.covA=rnd()*6}else if(q===7&&i%3===0){window.__die=1;P.rgI=[0,26,0];P.dead=30;P.dnS=1;for(let k=0;k<8;k++){await fr();if(!me()||!me().visible)bad=bad||'liegend '+i}P.dead=0;P.dnS=0;P.hp=d.S().maxHp;window.__die=0;for(let k=0;k<30;k++)await fr()}
   else if(q===8){document.dispatchEvent(new Event('visibilitychange'));dispatchEvent(new Event('blur'));dispatchEvent(new Event('focus'))}else{shot();P.dir=rnd()*6.28}
   for(let k=0;k<3;k++){await fr();if(P.dead<=0&&!me().userData.rgB){const o=off();m=Math.max(m,o);if(o>30&&!bad)bad=i+'/'+q+'/'+o.toFixed(1)}}P.x=at[0];P.y=at[1]}
  window.__mvDbg=window.__exDbg=null;P.spr=0;P.sit=false;P.cov=null;out.run={off:m,bad,guard:d.FGN.n,gp:d.FGN.p|0};
  /* 3. ungültige Zahlen einspeisen: im nächsten Bild wieder da, bei jeder Art Figur */
  const z=d.mkZ('walker',P.x+90,P.y,1,false);z.rise=1;z.sp=0;z.keep=1;z.hp=z.max=1e6;d.zs.push(z);for(let i=0;i<8;i++)await fr();
  const keys=['me','z'+z.id,'dogme',[...d.W3.figs.keys()].find(k=>/^(sv|gb|eisten|herrs|shemmo|bar)/.test(k)&&d.W3.figs.get(k).visible)].filter(k=>k&&d.W3.figs.has(k));out.keys=keys;out.fix={};
  const poison={r6:u=>{if(u.r6)u.r6.ac=u.r6.mv=u.r6.ex=u.r6.rc=NaN},blick:u=>{u.hY=NaN},gelenk:u=>{const b=u.body||u.rest[1].o;b.rotation.y=NaN;b.position.z=Infinity},ort:(u,f)=>{f.position.x=NaN;f.scale.x=NaN}};
  for(const k of keys)for(const p in poison){const f=d.W3.figs.get(k);poison[p](f.userData,f);await fr();await fr();const h=d.W3.figs.get(k);const w=d.figBad(h);h.updateMatrixWorld(true);if(w||!h.visible||!Number.isFinite(h.matrixWorld.elements.reduce((a,b)=>a+b,0))||!Number.isFinite((h.userData.hY||0)))out.fix[k+'/'+p]=w||'unsichtbar'}
  out.gn=d.FGN.n;for(const k of ['dir','mv','covV','dead','hp','x']){P[k]=NaN;await fr();await fr();if(!(Number.isFinite(P.x)&&Number.isFinite(P.dir)&&Number.isFinite(P.dead)&&P.hp>0&&off()<30))out.fix['P.'+k]=[P.x,P.dir,P.dead,P.hp,off()]}
  /* weggeschobener Körper: zurück an seinen Platz */const f=me();f.userData.body.position.y=400;d.figsChk(d.W3);out.back=off();out.rep=[...d.RM.m.keys()].join(' ## ');clearInterval(__iv);return out});
 expect(R.fire.n,JSON.stringify(R)).toBeGreaterThan(20);expect(R.fire.off).toBeLessThan(16);expect(R.tired).toBeLessThan(22);
 expect(R.run.bad,JSON.stringify(R.run)).toBeNull();expect(R.run.guard,'the guard is not needed in normal play').toBe(0);expect(Object.keys(R.did).length).toBe(10);
 expect(R.keys.length,R.keys.join()).toBeGreaterThanOrEqual(3);expect(R.fix).toEqual({});expect(R.gn).toBeGreaterThan(3);expect(R.back).toBeLessThan(16);expect(R.rep).toMatch(/Figur unsichtbar \(Spieler\): ungültige Zahl/);expect(R.rep).toContain('Auslöser');
 expect(g.errors).toEqual([]);await g.context.close();
});
for(const pc of [false,true])test('orientierung 01 '+(pc?'PC':'phone')+': the compass strip turns with the camera and shows base, goal, waypoint and seven team-mates; the base house and mate arrows stay on the minimap',async({browser},info)=>{
 test.setTimeout(400000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g,ev=(f,a)=>page.evaluate(f,a);
 await ev(()=>{const d=__zdbg(),P=d.P;document.querySelector('[data-br="ok"]')?.click();d.dbgSet('mode','multi');d.dbgSet('hrdT',1e9);const C=['#ffd23b','#4ad8ff','#ff6ad5','#7be07b','#b48cff','#ff9a5a','#f4f4f0'];/* alle Mitspieler bleiben auf der Oberfläche (die U-Bahn liegt östlich neben der Karte) */const c=d.cars.filter(c=>Math.hypot(c.x-d.BX,c.y-d.BY)>1200&&c.x+1350<d.UG.x0)[0];P.x=c.x+34;P.y=c.y;d.me.wp=[P.x+900,P.y+300];
  window.__J=setInterval(()=>{for(const z of __zdbg().zs)z.dead=1;P.x=c.x+34;P.y=c.y;P.hp=1e6;C.forEach((c,i)=>{const a=i*.9,r=i<2?120:900+i*60;d.names['m'+i]=['Lena','Özgür','Maximilian','Ayşe','Tom','Mia','Kemal'][i];d.peers.set('m'+i,{u:'m'+i,x:P.x+Math.cos(a)*r,y:P.y+Math.sin(a)*r,tx:P.x+Math.cos(a)*r,ty:P.y+Math.sin(a)*r,hp:i===3?0:1,dn:i===3?1:0,seen:Date.now(),c,lob:false,w:'fists'})})},30)});
 await expect(page.locator('#cmpS')).toBeVisible();/* die Leiste bleibt direkt unter bzw. neben der Anzeige, auch nach vielen Messungen */expect(await ev(()=>{for(let i=0;i<12;i++)hudFit();return document.querySelector('#cmpS').getBoundingClientRect().top})).toBeLessThan(pc?30:130);const L=()=>ev(()=>{const d=__zdbg();return{yaw:d.camS.yaw,w:d.CMP.w,L:d.CMP.L.map(o=>({k:o.k,x:o.x,r:o.r,m:o.m,e:o.e,b:o.b}))}});
 await expect.poll(()=>L().then(q=>q.L.filter(o=>o.k==='mate').length),{timeout:30000*ZF}).toBe(7);
 for(const yaw of [-1.57,0,1.57,3.1]){const n=await ev(y=>{const d=__zdbg();d.camS.yaw=y;d.camS.to=null;d.camS.v=0;return d.CMP.n},yaw);await expect.poll(()=>ev(()=>__zdbg().CMP.n),{timeout:20000*ZF}).toBeGreaterThan(n);const q=await L(),B=q.L.find(o=>o.k==='base');expect(B,'base always on the strip').toBeTruthy();expect(B.m).toBeGreaterThan(400);expect(B.b[0]).toBeGreaterThanOrEqual(0);expect(B.b[1]).toBeLessThanOrEqual(q.w);for(const k of ['wp','mate'])expect(q.L.some(o=>o.k===k)).toBe(true);for(const o of q.L){expect(o.x).toBeGreaterThan(8);expect(o.x).toBeLessThan(q.w-8);if(!o.e)expect(Math.abs(o.x-q.w/2-o.r*q.w/2.7)).toBeLessThan(.6)}
  expect((await ev(require('./hud6-check.cjs').boxes6)).bad).toEqual([]);await page.screenshot({path:info.outputPath('kompass-'+yaw+'.png')})}
 const M=await ev(()=>{const d=__zdbg(),m=document.querySelector('#mm');d.minimap();const p=m.getContext('2d').getImageData(Math.round(d.MMH.x),Math.round(d.MMH.y),1,1).data;return{d:Math.hypot(d.MMH.x-m.width/2,d.MMH.y-m.height/2)+d.MMH.r,R:m.width/2,p:[p[0],p[1],p[2]],out:d.MMH.p}});expect(M.d).toBeLessThanOrEqual(M.R);expect(M.p,'white house on the badge').toEqual([255,255,255]);expect(M.out).toBe(5);
 /* die Lagebesprechung der simulierten Gruppe wie ein Spieler schließen */await expect.poll(()=>ev(()=>{const b=document.querySelector('#brief');document.querySelector('[data-br="ok"]')?.click();return !b||getComputedStyle(b).display==='none'}),{timeout:20000*ZF}).toBe(true);await page.locator('#mm').click({timeout:30000*ZF});await expect(page.locator('#bigmap')).toBeVisible();await page.waitForTimeout(700);await page.screenshot({path:info.outputPath('karte.png')});await page.locator('#bmx').click();
 /* Ausschalten blendet die Leiste aus, die Meldungen rücken wieder hoch */const t0=await ev(()=>document.querySelector('#toasts').getBoundingClientRect().top);await ev(()=>{openSheet('opt')});await page.locator('[data-a="optv:1"]').click({timeout:30000*ZF});await page.locator('[data-a="opt:kmp"]').evaluate(e=>e.click(),null,{timeout:30000*ZF});await ev(()=>{closeAll()});await expect(page.locator('#cmpS')).toBeHidden({timeout:20000*ZF});await expect.poll(()=>ev(()=>document.querySelector('#toasts').getBoundingClientRect().top),{timeout:20000*ZF}).toBeLessThan(t0-15);
 expect(g.errors).toEqual([]);await g.context.close();
});
for(const pc of [false,true])test('komfort 01 '+(pc?'PC':'phone')+': running into a car, a hedge and a barricade climbs over by itself, walls and trees stop, entering the base fills the magazines',async({browser},info)=>{
 test.setTimeout(400000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g,ev=(f,a)=>page.evaluate(f,a);
 await ev(()=>{const d=__zdbg();document.querySelector('[data-br="ok"]')?.click();d.dbgSet('hrdT',1e9);window.__c=setInterval(()=>{for(const z of d.zs)z.dead=1;d.P.hp=1e6;d.P.sta=100},40);
  /* läuft quer auf das Ding zu, in Kamerarichtung */window.__run=(x,y,a,D=60)=>{const P=d.P;P.x=x-Math.cos(a)*D;P.y=y-Math.sin(a)*D;P.vx=P.vy=0;P.dir=a;d.camS.yaw=a;d.camS.to=null;d.camS.v=0;P.jT=-1;P.vlt=null;d.VLT.cd=0;d.inp.mx=0;d.inp.my=-1;window.__h=0;clearInterval(window.__m);window.__m=setInterval(()=>{d.inp.mx=0;d.inp.my=-1;d.camS.yaw=a;__h=Math.max(__h,P.jh||0)},15);return[P.x,P.y]};
  window.__stop=()=>{clearInterval(__m);d.inp.mx=d.inp.my=0;d.P.vx=d.P.vy=0}});
 const spot=k=>ev(k=>{const d=__zdbg(),far=o=>Math.hypot(o.x-d.BX,o.y-d.BY)>500,ok=(x,y,a)=>{for(let s=24;s<=74;s+=6)for(const q of [-1,1])if(d.vltAt(x+Math.cos(a)*s*q,y+Math.sin(a)*s*q,11.5)!==0)return false;return k==='tree'||/* breit genug, dass man nicht seitlich vorbeirutscht, und kein Baum dahinter */[-7,0,7].every(o=>!!d.vltFind(x-Math.cos(a)*18-Math.sin(a)*o,y-Math.sin(a)*18+Math.cos(a)*o,Math.cos(a),Math.sin(a)))};
  const L=k==='car'?d.cars.filter(far).map(c=>[c.x,c.y,c.a+Math.PI/2]):k==='hedge'?d.PK.hedges.map(q=>[q[0],q[1],q[2]+Math.PI/2]):d.trees.filter(t=>far(t)&&!(t.cd>0)).map(t=>[t.x,t.y,0]);return L.find(q=>ok(...q))||null},k);
 for(const k of ['car','hedge']){const q=await spot(k);expect(q,k+' with room on both sides').not.toBe(null);const n=await ev(()=>__zdbg().VLT.n);await ev(q=>{__run(...q)},q);await expect.poll(()=>ev(q=>{const P=__zdbg().P;return P.vlt||P.jT>=0?-1:(P.x-q[0])*Math.cos(q[2])+(P.y-q[1])*Math.sin(q[2])},q),{timeout:30000*ZF}).toBeGreaterThan(14);
  const r=await ev(()=>{__stop();const d=__zdbg();return{n:d.VLT.n,h:__h,at:d.vltAt(d.P.x,d.P.y,11)}});expect(r.n).toBe(n+1);expect(r.h).toBeGreaterThan(6);expect(r.at,'lands on free ground').toBe(0)
  /* Bild mitten im Überstieg */;await ev(q=>{__run(...q);const d=__zdbg();window.__s=setInterval(()=>{if(d.P.vlt&&d.P.jT>.3){window.__jDbg=.35;clearInterval(__s)}},5)},q);await page.waitForTimeout(100);await expect.poll(()=>ev(()=>window.__jDbg||0),{timeout:20000*ZF}).toBe(.35);await page.screenshot({path:info.outputPath('ueber-'+k+'.png')});await ev(()=>{window.__jDbg=null;__stop()});await page.waitForTimeout(900)}
 /* Baum und Hauswand halten auf */{const q=await spot('tree');expect(q).not.toBe(null);const n=await ev(()=>__zdbg().VLT.n);await ev(q=>{__run(...q,40)},q);await page.waitForTimeout(2500);expect(await ev(()=>{__stop();return __zdbg().VLT.n})).toBe(n)}
 {const n=await ev(()=>{const d=__zdbg();__run(d.BX+d.BH,d.BY+d.BH*.5,Math.PI,50);return d.VLT.n});await page.waitForTimeout(2500);expect(await ev(()=>{__stop();const d=__zdbg();return[d.VLT.n,d.inBase()]})).toEqual([n,false])}
 /* Munition beim Betreten der Base */await ev(()=>{const d=__zdbg();d.me.inv.push({id:'k1',k:'w',b:'ak47',r:0,u:0});d.me.eq.w='k1';d.me.mags={k1:2};d.me.ammo.r=1;d.me.amT=0;d.P.x=d.BX+d.BH+120;d.P.y=d.BY});await page.waitForTimeout(700);expect(await ev(()=>__zdbg().me.ammo.r)).toBeLessThan(5);
 await ev(()=>{const d=__zdbg();d.P.x=d.BX+d.BH-60;d.P.y=d.BY});await expect.poll(()=>ev(()=>{const d=__zdbg();return[d.me.mags.k1,d.me.ammo.r]}),{timeout:15000*ZF}).toEqual([30,90]);await expect(page.locator('#toasts')).toContainText('Munition aufgefüllt',{timeout:15000*ZF});await page.screenshot({path:info.outputPath('munition.png')});
 expect(g.errors).toEqual([]);await g.context.close();
});
for(const pc of [true,false])test('entscheidungen 01 '+(pc?'PC':'phone')+': full storage refuses purchase and dismantling, the magazine comes back, own menus pause solo, victory screen stays reachable, buildings block zombies, a lost night repeats without blood moon, a reload continues night and health',async({browser})=>{
 test.setTimeout(480000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g;await clean(page);
 const tidy=()=>page.evaluate(()=>{for(const q of ['#day5','#off3','#tour3','#ask','#pop','#invP'])document.querySelector(q)?.classList.remove('on');closeAll();document.querySelector('#scrim').classList.remove('on')});
 await page.evaluate(()=>{const d=__zdbg();d.me.tut=99;d.me.cash=1000;d.op(B=>{B.wave=4;B.camp.kl=3;B.camp.bm=0;B.nightAt=Date.now()+9e6;for(const k of Object.keys(B.b))B.b[k]=Math.max(1,B.b[k]);B.res.wood=1e6;B.res.metal=1e6});d.P.x=d.BX;d.P.y=d.BY+50});await tidy();
 /* Lager: Kauf und Zerlegen bei vollem Lager vorher abgelehnt, Knopf sagt es; Magazin kommt beim Zerlegen zurück */
 await page.evaluate(()=>openSheet('mkt'));const buy=page.locator('[data-a^="tb:wood:"]');await expect(buy).toHaveText('Lager voll');await expect(buy).toBeDisabled();await expect(page.locator('[data-a^="tb:food:"]')).toContainText('Kaufen');await tidy();
 const lager=await page.evaluate(()=>{const d=__zdbg(),seen=()=>[(d.M6.on&&d.M6.on.m)||'',...d.M6.q.map(o=>o.m)].join(' | '),w0=d.base.res.wood,c0=d.me.cash;d.doAction('tb:wood:5');const r={voll:[d.base.res.wood-w0,d.me.cash-c0],meldung:seen().includes('Lager voll')};
  d.op(B=>{B.res.wood=0});d.doAction('tb:wood:5');r.frei=[__zdbg().base.res.wood,d.me.cash-c0];
  const am=()=>Object.values(d.me.ammo).reduce((a,b)=>a+(b|0),0),it=d.newIt('w',Object.keys(d.WPN).find(k=>d.WPN[k].ty==='r'),0);d.me.inv.push(it);d.me.mags[it.id]=6;const a0=am(),n0=d.me.inv.length;d.doAction('scrap:'+it.id);r.zVoll=[d.me.inv.length-n0,am()-a0];
  d.op(B=>{B.res.metal=0});d.doAction('scrap:'+it.id);r.zFrei=[d.me.inv.length-n0,am()-a0,__zdbg().base.res.metal>0];return r});
 expect(lager).toEqual({voll:[0,0],meldung:true,frei:[20,-5],zVoll:[0,0],zFrei:[-1,6,true]});
 /* Solo-Pause: Fenster und Inventar halten die Spielzeit an, danach läuft sie weiter */
 await tidy();const gt=()=>page.evaluate(()=>__zdbg().gt),runs=async()=>{const a=await gt();await expect.poll(async()=>(await gt())-a,{timeout:30000*ZF}).toBeGreaterThan(.05)},stands=async q=>{await page.evaluate(q=>document.querySelector(q).classList.add('on'),q);await page.waitForTimeout(300);const a=await gt();await page.waitForTimeout(900);expect((await gt())-a).toBeLessThan(.001);await page.evaluate(q=>document.querySelector(q).classList.remove('on'),q)};
 await runs();await stands('#pop');await runs();await stands('#invP');await runs();
 /* Sieg-Bildschirm: nach dem Sieg über die Ziele wieder erreichbar, ohne Sieg kein Knopf */
 await page.evaluate(()=>{__zdbg().op(B=>{B.camp.won=1});openSheet('goal')});const ends=page.locator('[data-a="ends"]');await expect(ends).toContainText('Sieg ansehen');await ends.click();await expect(page.locator('#endS')).toBeVisible();await expect(page.locator('#endS #enNG')).toBeVisible();
 {const b=await page.locator('#endS #enX').boundingBox(),v=page.viewportSize();expect(b.x>=0&&b.y>=0&&b.x+b.width<=v.width&&b.y+b.height<=v.height).toBe(true)}await page.locator('#endS #enX').click();await expect(page.locator('#endS')).toHaveCount(0);
 await page.evaluate(()=>{__zdbg().op(B=>{B.camp.won=0});openSheet('goal')});await expect(page.locator('[data-a="story"]')).toBeVisible();await expect(ends).toHaveCount(0);await tidy();
 /* Gebäude: Zombies kommen von allen Seiten zu Patient 0 und laufen um die Gebäude herum */
 const geb=await page.evaluate(()=>{const d=__zdbg(),P=d.P;for(const z of d.zs)z.dead=1;d.op(B=>{B.wave=3});d.startNight();d.dbgSet('toSpawn',0);for(const z of __zdbg().zs)z.dead=1;d.dbgSet('wallHp',0);
  const obs=d.baseObs.filter(o=>__zdbg().base.b[o.k]>0||o.k==='hq'),blk=(x,y,r)=>obs.some(o=>d.bbHit(o,x,y,r));
  const L=[];for(let i=0;i<28;i++){const a=i/28*6.283+.11,x=d.BX+Math.cos(a)*(d.BH+70),y=d.BY+Math.sin(a)*(d.BH+70);if(!d.freeC(x,y,12))continue;const z=d.mkZ(['walker','runner','brute','walker'][i%4],x,y,3,true);z.rise=1;z.hp=z.max=1e7;d.zs.push(z);L.push(z)}
  let fx=d.BX+2600,fy=d.BY;for(let k=0;k<200;k++){const x=d.BX+Math.cos(k)*(2200+k*3),y=d.BY+Math.sin(k)*(2200+k*3);if(d.freeC(x,y,14)){fx=x;fy=y;break}}
  let inside=0,maxIn=0;const C=d.CORE;d.tick(45,()=>{P.x=fx;P.y=fy;P.hp=1e9;P.dead=0;d.dbgSet('coreHp',1e7);d.dbgSet('wallHp',0);let n=0;for(const z of L)if(blk(z.x,z.y,4))n++;inside+=n;maxIn=Math.max(maxIn,n)});
  const r={gebaeude:obs.length,zombies:L.length,inside,maxIn,amKern:L.filter(z=>Math.hypot(z.x-C.x,z.y-C.y)<z.r+70).length};for(const z of __zdbg().zs)z.dead=1;d.dbgSet('toSpawn',0);d.endNight(true);P.x=d.BX;P.y=d.BY+50;P.hp=d.S().maxHp;return r});
 expect(geb.gebaeude).toBeGreaterThanOrEqual(6);expect(geb.zombies).toBeGreaterThanOrEqual(20);expect(geb.maxIn).toBeLessThanOrEqual(4);expect(geb.inside).toBeLessThan(200);expect(geb.amKern).toBeGreaterThanOrEqual(10);
 /* Verlorene Nacht: Welle wird wiederholt, aber ohne Blutmond */
 const bm=await page.evaluate(()=>{const d=__zdbg();d.dbgSet('hrdT',1e9);d.P.hp=1e9;d.op(B=>{B.wave=6;B.camp.bm=6;B.camp.kl=3;B.nightAt=Date.now()+9e6});d.startNight();d.dbgSet('toSpawn',0);for(const z of d.zs)z.dead=1;
  const a=__zdbg().base.camp.bm===6;d.endNight(false);const B=__zdbg().base,r={vorher:a,welle:B.wave,bm:B.camp.bm,bmNo:B.camp.bmNo,wieder:0};
  for(let i=0;i<40;i++){d.startNight();if(__zdbg().base.camp.bm===6)r.wieder++;d.dbgSet('toSpawn',0);for(const z of __zdbg().zs)z.dead=1;d.dbgSet('phase','day')}d.op(B=>{B.camp.kl=3});return r});
 expect(bm).toEqual({vorher:true,welle:6,bm:0,bmNo:6,wieder:0});
 /* Neuladen mitten in der Nacht: Leben bleibt, die Nacht geht mit Rest und Mauerstand weiter, Meldung dazu */
 await tidy();const vor=await page.evaluate(()=>{const d=__zdbg(),P=d.P;for(const z of d.zs)z.dead=1;d.op(B=>{B.wave=7;B.camp.bm=0;B.camp.kl=3;B.nightAt=Date.now()-1000});P.x=d.BX;P.y=d.BY+40;d.startNight();const full=__zdbg().toSpawn;d.dbgSet('toSpawn',9);d.dbgSet('wallHp',111);P.hp=37;d.tick(3,()=>{P.hp=37;d.dbgSet('toSpawn',9);d.dbgSet('wallHp',111)});
  const e=__zdbg();d.saveMe(true);d.op(()=>{});return{full,satz:JSON.parse(localStorage.getItem('za_night_'+e.base.gid)||'null'),hp:localStorage.getItem('za_hp_'+e.base.gid)}});
 expect(vor.full).toBeGreaterThan(12);expect(vor.satz).toMatchObject({w:7,b:0,wh:111});expect(vor.satz.n).toBeGreaterThanOrEqual(9);expect(vor.satz.n).toBeLessThan(vor.full);expect(vor.hp).toBe('37');
 await page.goto(URL0,{waitUntil:'domcontentloaded'});await page.locator('#goSolo').click({timeout:120000*ZF});await page.locator('#slotP [data-s]:not([data-s="new"])').first().click({timeout:30000*ZF});await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:60000*ZF});
 const hp=await page.evaluate(()=>Math.round(__zdbg().P.hp));expect(hp).toBeGreaterThanOrEqual(37);expect(hp).toBeLessThan(70);
 await expect.poll(()=>page.evaluate(()=>{const e=__zdbg();return[(e.M6.on&&e.M6.on.m)||'',...e.M6.q.map(o=>o.m)].some(m=>/^Die Nacht geht weiter: Welle 7, noch \d+ Zombies\.$/.test(m))}),{timeout:40000*ZF,intervals:[100]}).toBe(true);
 await expect.poll(()=>page.evaluate(()=>__zdbg().phase),{timeout:60000*ZF,intervals:[200]}).toBe('night');
 const nach=await page.evaluate(()=>{const e=__zdbg();return{welle:e.base.wave,rest:e.toSpawn+e.zs.filter(z=>z.w&&!z.dead).length,wall:Math.round(e.wallHp)}});
 expect(nach.welle).toBe(7);expect(nach.rest).toBeLessThanOrEqual(vor.satz.n);expect(nach.rest).toBeGreaterThan(0);expect(nach.wall).toBeLessThanOrEqual(125);expect(nach.wall).toBeGreaterThan(60);
 expect(g.errors).toEqual([]);await g.context.close();
});
for(const [dev,vp,pc] of [['phone',{width:390,height:844}],['PC',{width:1366,height:768},true]])test('welt 03 '+dev+': harbour containers block and leave lanes, cemetery with fog and risers at night, parking garage down and up with flickering neon and wreck loot, laundry lines and moss',async({browser})=>{
 test.setTimeout(420000*ZF);const g=await phoneGame(browser,vp,pc),{page}=g;await clean(page);
 /* Westhafen: acht Container (20 und 40 Fuß, bis drei hoch), massiv, dazwischen eine Gasse, Beute an der Türseite */
 const hf=await page.evaluate(()=>{const d=__zdbg(),C=d.CONTS,c=C[0],dm=d.world().dumps.filter(q=>q.k==='c'),o=dm[0],m=Math.hypot(o.x-o.cx,o.y-o.cy)+16,ux=(o.x-o.cx)/(m-16),uy=(o.y-o.cy)/(m-16);d.P.x=o.cx+ux*m;d.P.y=o.cy+uy*m;const n=d.nearest();
  return{n:C.length,max:Math.max(...C.map(q=>q.n)),len:[...new Set(C.map(q=>q.L))].sort((a,b)=>a-b),solid:C.every(q=>!d.freeC(q.x,q.y,6)),lane:d.freeC(c.x,c.y+42,10),dumps:dm.length,lab:n&&n.lab,metal:d.matAt(c.x,c.y)}});
 expect(hf).toEqual({n:8,max:3,len:[72,132],solid:true,lane:true,dumps:7,lab:'Container aufbrechen',metal:'metal'});
 /* Friedhof: Kapelle und Mauer sind fest, Wege und Pforte frei; in der Nähe liegt Bodennebel; nachts steigen Zombies aus den Gräbern */
 const fh=await page.evaluate(()=>{const d=__zdbg(),F=d.FH,p=d.fhP,f=(u,v,r)=>d.freeC(...p(u,v),r||6);[d.P.x,d.P.y]=p(-28,0);return{on:F.on,graves:F.g.length>=24,chapel:f(86,0),wall:f(-F.hl,40),gate:f(-F.hl,0),path:f(-60,0)&&f(-28,-40),cross:f(-28,0,10)}});
 expect(fh).toEqual({on:1,graves:true,chapel:false,wall:false,gate:true,path:true,cross:true});
 await expect.poll(()=>page.evaluate(()=>__zdbg().FHN.fog),{timeout:30000*ZF}).toBeGreaterThanOrEqual(pc?16:9);
 expect(await page.evaluate(()=>{const d=__zdbg();d.cemRise();return d.FHN.rise})).toBe(0);/* am Tag bleibt es ruhig */
 const rs=await page.evaluate(()=>{const d=__zdbg();window.__cemN=1;for(let i=0;i<400&&!d.FHN.rise;i++)d.cemRise();const z=__zdbg().zs.find(q=>q.cem&&!q.dead);window.__cemN=0;return z?[d.FHN.rise,z.rise===0||z.rise>0,Math.hypot(z.x-d.FH.c[0],z.y-d.FH.c[1])<140,Math.hypot(z.x-d.P.x,z.y-d.P.y)>=55]:null});
 expect(rs).toEqual([1,true,true,true]);await clean(page);
 /* Tiefgarage: Einfahrt oben, Ankunft auf Ebene −1, Neon flackert, Zombies zwischen den Wracks, Wrack durchsuchen, Ausfahrt nach oben */
 const dn=await page.evaluate(()=>{const d=__zdbg(),s=d.UG.all.find(q=>q.g);d.P.x=s.up[0];d.P.y=s.up[1];const n=d.nearest(),lab=n&&n.lab;if(n&&n.o.t==='ube')d.doAct(n.o);const G=d.UG.gar;return[lab,d.P.x>G.x0,Math.hypot(d.P.x-G.in[0],d.P.y-G.in[1])<2,d.freeC(d.P.x,d.P.y,12),d.GARN.in]});
 expect(dn).toEqual(['Runter: Tiefgarage',true,true,true,1]);await expect(page.locator('body')).toContainText('TIEFGARAGE · DUNKEL',{timeout:15000*ZF});
 await expect.poll(()=>page.evaluate(()=>__zdbg().GARN.fl),{timeout:30000*ZF}).toBeGreaterThan(0);
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();return d.zs.filter(z=>!z.dead&&z.x>d.UG.gar.x0).length}),{timeout:30000*ZF}).toBeGreaterThan(0);await clean(page);
 const wr=await page.evaluate(()=>{const d=__zdbg(),G=d.UG.gar,D=d.world().dumps,o=D.find(q=>q.k==='W'),n0=D.filter(q=>q.k==='W').length;d.P.x=o.x;d.P.y=o.y-4;const n=d.nearest(),lab=n&&n.lab;if(n&&n.o===o)d.doAct(o);return[n0>=4,lab,o.cd>0,d.UG.gar.cars.every(q=>!d.freeC(q[0],q[1],6)),d.freeC(G.x+178,G.y+215,12),d.freeC(G.x+75,G.y+215,6)]});
 expect(wr).toEqual([true,'Autowrack durchsuchen',true,true,true,false]);/* Rampe zwischen den Decks frei, Trennwand fest */
 const up=await page.evaluate(()=>{const d=__zdbg(),s=d.UG.all.find(q=>q.g);d.P.x=s.ex[0];d.P.y=s.ex[1]+10;const n=d.nearest(),lab=n&&n.lab;if(n&&n.o.t==='ubx')d.doAct(n.o);return[lab,d.P.x<d.UG.x0,Math.hypot(d.P.x-s.up[0],d.P.y-s.up[1])<90,d.freeC(d.P.x,d.P.y,12)]});
 expect(up).toEqual(['Hoch: Ausfahrt',true,true,true]);
 /* Wäscheleinen zwischen Häusern, Moos an Mauern und auf Dächern */
 const w3=await page.evaluate(()=>{const W=__zdbg().W3N;return[W.wash,W.wall,W.roof,W.at.every(a=>a[2]>=25&&a[5]>=36)]});
 expect(w3[0]).toBeGreaterThanOrEqual(pc?30:16);expect(w3[0]).toBeLessThanOrEqual(pc?56:24);expect(w3[1]).toBeGreaterThanOrEqual(pc?200:80);expect(w3[2]).toBeGreaterThan(40);expect(w3[3]).toBe(true);
 expect(g.errors).toEqual([]);await g.context.close()});
/* Einstieg 02: spielbare Einführung mit echten Eingaben, Tipps in der Meldungszeile, Hilfe im Menü; alles passt aufs Bild */
for(const pc of [false,true])test('einstieg 02 '+(pc?'PC':'phone')+': the introduction starts with walking, real input finishes the first steps, a tip shows once, chapters follow, skip and repeat work from the menu',async({browser},info)=>{
 test.setTimeout(360000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g,ev=(f,a)=>page.evaluate(f,a),goal=page.locator('#goalT'),step=()=>ev(()=>{const d=__zdbg(),q=d.EINF[d.me.tut];return q?q[0]:null});
 await ev(()=>{const d=__zdbg();document.querySelector('#story button')?.click();document.querySelector('[data-br="ok"]')?.click();d.me.opt={...(d.me.opt||{}),aloot:0,aatk:0};window.__c=setInterval(()=>{const d=__zdbg();for(const z of d.zs)if(!window.__keep)z.dead=1;d.P.hp=d.S().maxHp;d.P.sta=100;d.dbgSet('hrdT',1e9)},40)});
 /* Tests starten ohne Einführung */await ev(()=>__zdbg().einfRestart());expect(await step()).toBe('walk');await expect(goal).toContainText(pc?'W A S D':'Daumen',{timeout:20000*ZF});
 /* laufen mit Tastatur oder Daumen bis zum nächsten Schritt */
 const X=195,Y=640;if(pc)await page.keyboard.down('s');else{await g.touch('touchStart',X,Y);await g.touch('touchMove',X,Y+70)}
 await expect.poll(()=>ev(()=>__zdbg().me.tut),{timeout:90000*ZF}).toBeGreaterThan(0);if(pc)await page.keyboard.up('s');else await g.touch('touchEnd');
 expect(await step()).toBe('cam');await expect(goal).toContainText('Dreh die Kamera',{timeout:20000*ZF});
 if(pc){await page.keyboard.down('e');await expect.poll(step,{timeout:60000*ZF}).toBe('sprint');await page.keyboard.up('e')}else await ev(()=>stat('cam'));
 expect(await step()).toBe('sprint');await ev(()=>stat('sprint'));expect(await step()).toBe('chop');
 /* Kapitel 2: Tipp zum Schritt in der Meldungszeile, Zielzeile mit Entfernung */
 await expect(page.locator('#toasts .toast.tip')).toContainText('Kisten, Regale, Autos und Bäume',{timeout:30000*ZF});await expect(goal).toContainText(/\d+ m/,{timeout:20000*ZF});
 {const v=page.viewportSize();for(const q of ['#toasts .toast','#goalT']){const b=await page.locator(q).first().boundingBox();if(!b)continue;expect(b.x,q).toBeGreaterThanOrEqual(0);expect(b.x+b.width,q).toBeLessThanOrEqual(v.width+1);expect(b.y,q).toBeGreaterThanOrEqual(0)}expect((await ev(require('./hud6-check.cjs').boxes6)).bad).toEqual([])}
 await page.screenshot({path:info.outputPath('einfuehrung.png')});expect(await ev(()=>__zdbg().me.tips.loot)).toBe(1);
 /* Baum und Auto, Plündern: dann liegt der bunte Fund bereit; Übungsgegner kommen draußen von selbst */
 await ev(()=>{const d=__zdbg();stat('chop');stat('scrap');stat('loot')});expect(await step()).toBe('find3');await expect.poll(()=>ev(()=>__zdbg().me.tutG|0),{timeout:20000*ZF}).toBe(1);
 await ev(()=>{const d=__zdbg();window.__keep=1;for(const z of d.zs)z.dead=1;const c=d.cars.find(c=>Math.hypot(c.x-d.BX,c.y-d.BY)>900&&d.freeC(c.x+40,c.y,12));d.P.x=c.x+40;d.P.y=c.y;stat('find3')});expect(await step()).toBe('kill');
 await expect.poll(()=>ev(()=>__zdbg().zs.filter(z=>!z.dead&&!z.under).length),{timeout:30000*ZF}).toBeGreaterThanOrEqual(3);await ev(()=>{window.__keep=0;const d=__zdbg();stat('kill',3);stat('combo');stat('cover');stat('deliver');stat('bq')});
 /* Menü-Schritte zählen beim echten Öffnen */
 expect(await step()).toBe('bew');await ev(()=>openSheet('npc'));await expect.poll(step,{timeout:15000*ZF}).toBe('goals');await ev(()=>openSheet('goal'));await expect.poll(step,{timeout:15000*ZF}).toBe('map');await expect(page.locator('#einfC')).toContainText('Einführung 5/6 · Ziele');
 await ev(()=>{const d=__zdbg();d.closeAll();document.querySelector('#scrim').classList.remove('on');d.bigMapOpen()});await expect.poll(step,{timeout:15000*ZF}).toBe('p0');await page.locator('#bmx').click();
 await ev(()=>{const d=__zdbg();d.P.x=d.BX;d.P.y=d.BY+90});await expect.poll(step,{timeout:20000*ZF}).toBe('wave');
 /* überspringen, Hilfe mit gesammelten Tipps, wiederholen */
 await ev(()=>openSheet('goal'));await page.locator('[data-a="tut5"]').click();expect(await step()).toBe(null);await expect(page.locator('#einfC')).toHaveCount(0);await page.locator('#tipL summary').scrollIntoViewIfNeeded();await page.locator('#tipL summary').click();await expect(page.locator('#tipL .tpl').first()).toBeVisible();await page.screenshot({path:info.outputPath('hilfe.png')});
 await page.locator('[data-a="einf0"]').click();expect(await step()).toBe('walk');await expect(goal).toContainText(pc?'W A S D':'Daumen',{timeout:20000*ZF});
 expect(g.errors).toEqual([]);await g.context.close();
});
/* Kühl 01: Bildrate einstellbar, Menüs und Karte höchstens 10 Bilder je Sekunde, im Hintergrund Stille; alte Handys einmalig auf 30; weniger Zeichenaufrufe als vorher (Handy, Straße: 220 → 120) */
for(const pc of [false,true])test('kühl 01 '+(pc?'PC':'phone')+': frame rate option, slow menus, nothing drawn in the background, hint for existing phones, draw call budget',async({browser},info)=>{
 test.setTimeout(300000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g,ev=(f,a)=>page.evaluate(f,a),clicks=s=>page.locator(s).click();
 await ev(()=>{document.querySelector('[data-br="ok"]')?.click();const d=__zdbg();d.me.tut=99;d.me.tips.all=1;window.__n=0;const R=d.R3,o=R.render;R.render=function(){if(!R.getRenderTarget())__n++;return o.apply(this,arguments)}});await clean(page);
 expect(await ev(()=>[JSON.parse(localStorage.getItem('za_devopt')||'{}').fps,localStorage.getItem('za_kuehl')])).toEqual(pc?[undefined,null]:[30,'1']);
 if(!pc)await expect(page.locator('#toasts')).toContainText('30 Bilder pro Sekunde',{timeout:30000*ZF});
 const rate=async ms=>{const a=await ev(()=>[__n,performance.now()]);await page.waitForTimeout(ms);const b=await ev(()=>[__n,performance.now()]);return(b[0]-a[0])/(b[1]-a[1])*1000};
 expect(await rate(3000)).toBeLessThanOrEqual(pc?61:31);
 await ev(()=>{openSheet('opt')});await expect(page.locator('#body [data-a^="fps:"]')).toHaveCount(3);expect(await rate(2500),'menu').toBeLessThanOrEqual(10.8);await page.locator('#body [data-a="fps:45"]').scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('bildrate.png')});await clicks('#body [data-a="fps:45"]');expect(await ev(()=>[__zdbg().OPT('fps'),document.querySelector('[data-a="fps:45"]').classList.contains('on')])).toEqual([45,true]);
 await ev(()=>{const d=__zdbg();setOptDev('fps',30);d.closeAll();document.querySelector('#scrim').classList.remove('on')});await page.waitForTimeout(400);expect(await rate(3000),'30 is a limit').toBeLessThanOrEqual(31);
 await ev(()=>__zdbg().bigMapOpen());expect(await rate(2500),'map').toBeLessThanOrEqual(10.8);await clicks('#bmx');
 await ev(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange',{bubbles:true}))});await page.waitForTimeout(300);expect(await rate(1500),'background').toBe(0);
 await ev(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange',{bubbles:true}))});await expect.poll(()=>rate(1200),{timeout:30000*ZF}).toBeGreaterThan(0);
 /* weiche Schatten statt Schattenkarte und Budget für Zeichenaufrufe auf der Straße */
 await ev(()=>{const d=__zdbg();/* klarer Himmel: Regen und Nebel verkürzen die Sicht und verdecken eine Überschreitung */d.WX.rD=0;d.WX.fgD=0;d.WX.rain=0;d.WX.fog=0;d.dbgSet('nightA',0);d.P.x=2100;d.P.y=2300;setOptDev('sh',2)});await page.waitForTimeout(2500);await clean(page);
 /* direkt nach dem Ortswechsel sind noch Dinge vom alten Ort im Bild: gemessen wird, wenn es sich eingependelt hat (Grenze unverändert) */const mess=()=>ev(()=>new Promise(done=>{const d=__zdbg(),R=d.R3,o=R.render,L=[];R.render=function(){const v=o.apply(this,arguments);L.push(R.info.render.calls);if(L.length>4){R.render=o;done([Math.max(...L),!!(d.W3.blM&&d.W3.blM.visible&&d.W3.blM.count>0),d.KTL.length>50])}return v}}));let r=await mess();for(let i=0;i<8&&!pc&&r[0]>135;i++){await page.waitForTimeout(2000);await clean(page);r=await mess()}
 if(!pc){expect(r[1],'soft shadows').toBe(true);expect(r[2]).toBe(true);expect(r[0],'draw calls per frame').toBeLessThanOrEqual(135)}
 expect(g.errors).toEqual([]);await g.context.close()});
/* Fehler 04 (25.12.2026): K6b Raketen, H1 Trefferbogen, Heimweg herausgelockter Zombies */
test('fehler 04: rockets burst in front of a wall, a lured zombie walks home through the door, the hit arc keeps clear of the warning line at 1280x720',async({browser})=>{
 test.setTimeout(300000*ZF);const g=await phoneGame(browser,{width:1280,height:720},true),{page}=g;
 const R=await page.evaluate(()=>{const d=__zdbg();d.op(b=>{b.nightAt=Date.now()+9e6});d.dbgSet('hrdT',1e9);for(const z of d.zs)z.dead=1;const out=[];for(const [b,e] of d.world().blds.filter(b=>b.ent&&b.door).flatMap(b=>b.p.map((_,i)=>[b,i]).filter(q=>q[1]%2===0))){const N=b.p.length,cx=(b.p[e]+b.p[(e+2)%N])/2,cy=(b.p[e+1]+b.p[(e+3)%N])/2,l=Math.hypot(b.cx-cx,b.cy-cy)||1,ux=(b.cx-cx)/l,uy=(b.cy-cy)/l,x=cx-ux*60,y=cy-uy*60;let ok=d.freeC(x,y,4);for(let s=8;s<=50&&ok;s+=6)ok=d.freeC(x+ux*s,y+uy*s,3);/* nur echte Wandstücke: keine Tür, kein Schaufenster ohne Wand */if(!ok||Math.hypot(b.door[0]-cx,b.door[1]-cy)<70||![-2,0,2,4].some(s=>!d.freeC(cx+ux*s,cy+uy*s,1)))continue;const q={x,y,vx:ux*480,vy:uy*480,life:1,dmg:0,p:0,ex:20,g:'rpg'};__zdbg().bullets.push(q);for(let k=0;k<40&&q.life>0;k++)d.tick(.05);out.push((q.x-cx)*ux+(q.y-cy)*uy);if(out.length>=5)break}return out});
 expect(R.length).toBeGreaterThan(2);for(const s of R){expect(s,'burst in front of the wall').toBeLessThan(0);expect(s).toBeGreaterThan(-20)}
 /* H1: Infektionszeile kommt und geht, die freie Mitte passt in jedem Bild */
 const A=await page.evaluate(async()=>{const d=__zdbg(),bad=[];for(const v of [40,0,55,0]){d.me.inf=v;d.hud();for(let i=0;i<5;i++){const t=document.querySelector('#vit').getBoundingClientRect().top,e=document.querySelector('#infT');if(d.Z6.y1>t-3.5)bad.push([v,d.Z6.y1,t]);if(i===4&&(getComputedStyle(e).display!=='none')!==(v>0))bad.push('line '+v);await new Promise(r=>setTimeout(r,120))}}d.me.inf=0;return bad});expect(A).toEqual([]);
 /* Heimweg: Zombie mit Zuhause steht neben dem Haus auf der Straße */
 const id=await page.evaluate(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;const b=d.world().blds.filter(b=>b.ent&&b.door&&b.dn&&!b.room&&!d.isLocked(b)&&b.w>90&&Math.hypot(b.cx-d.P.x,b.cy-d.P.y)>700).find(b=>{for(const s of [1,-1]){const x=b.door[0]+b.dn[0]*36-b.dn[1]*s*90,y=b.door[1]+b.dn[1]*36+b.dn[0]*s*90;if(d.freeC(x,y,14)){window.__s=[x,y];return true}}return false});d.P.x=b.door[0]+b.dn[0]*420;d.P.y=b.door[1]+b.dn[1]*420;const z=d.mkZ('walker',__s[0],__s[1],1,false);z.rise=1;z.home=b.id;z.wt=0;d.zs.push(z);window.__hz=z;window.__hb=b;return b.id});
 await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();d.P.hp=1e6;for(const z of d.zs)if(z!==__hz)z.dead=1;__hz.aggro=0;__hz.nt=0;for(let k=0;k<20;k++)d.tick(.05);return __hz.home===__hb.id&&d.inPoly(__hz.x,__hz.y,__hb.p)}),{timeout:60000*ZF}).toBe(true);expect(id).toBeTruthy();
 expect(g.errors).toEqual([]);await g.context.close();
});

for(const pc of [false,true])test('kampf 08 '+(pc?'PC':'phone')+': headshots double the damage, a silencer from the workshop makes the pistol quiet, a burster hisses, glows and hits everyone, last magazine is shown without overlap',async({browser})=>{
 test.setTimeout(420000*ZF);const {boxes6}=require('./hud6-check.cjs');const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g;
 /* freier Platz draußen; nur eigene Zombies bleiben stehen */
 await page.evaluate(()=>{const d=__zdbg();d.op(b=>{b.nightAt=Date.now()+9e6;b.b.workshop=2;b.res.metal=400;b.res.chem=60});d.dbgSet('hrdT',1e9);d.me.cash=900;d.me.tools={crow:0,pick:0};d.me.inv.push({id:'k8p',k:'w',b:'pistol',r:1,u:0});d.me.eq.w='k8p';d.me.ammo.p=100;d.me.mags={k8p:12};d.me.opt.aatk=1;d.me.tut=99;d.me.tips={};window.__k8=setInterval(()=>{const q=__zdbg();if(q.DOG)q.DOG.cd=9;/* Rex beißt nicht mit: gemessen wird der Schuss */for(const z of q.zs)if(!z.k8)z.dead=1;if(!window.__k8hp)q.P.hp=q.S().maxHp},40)});
 /* Werkstatt: über das Menü herstellen, an der Pistole anbringen */
 await page.evaluate(()=>{const d=__zdbg();d.P.x=d.BX+150;d.P.y=d.BY-10});
 await page.evaluate(()=>__zdbg().openSheet('work'));await page.locator('[data-a="tool:sd"]').first().click();expect(await page.evaluate(()=>{const d=__zdbg();return[d.me.tools.sd,d.me.cash<900,d.base.res.metal<400]})).toEqual([1,true,true]);
 await page.evaluate(()=>{__zdbg().closeAll();__zdbg().openPop('it:k8p')});await page.locator('#pop [data-a="sd:k8p"]').click();expect(await page.evaluate(()=>{const d=__zdbg();return[d.me.inv.find(i=>i.id==='k8p').sd,d.me.tools.sd]})).toEqual([1,0]);await expect(page.locator('#pop')).toContainText('leise');await page.evaluate(()=>{__zdbg().closeAll();document.querySelector('#scrim').click()});
 const at=await page.evaluate(()=>{const d=__zdbg();for(let r=d.BH+420;r<2200;r+=60)for(let a=0;a<6.3;a+=.3){const x=d.BX+Math.cos(a)*r,y=d.BY+Math.sin(a)*r;let ok=1;for(let i=-60;i<=320&&ok;i+=20)for(let j=-60;j<=60&&ok;j+=20)ok=d.freeC(x+i,y+j,16)&&d.los(x,y,x+i,y+j);if(ok){d.P.x=x;d.P.y=y;d.P.vx=d.P.vy=0;return[x,y]}}});expect(at).toBeTruthy();
 /* sichtbar an der Waffe, leiser Schuss: 285 weit weg hört ihn keiner, ohne Dämpfer schon */
 await expect.poll(()=>page.evaluate(()=>{const u=__zdbg().st().figs.get('me').userData;return[u.wk,u.wsd]}),{timeout:20000*ZF}).toEqual(['pistol',1]);
 const loud=sd=>page.evaluate(async sd=>{const d=__zdbg();__zdbg().me.inv.find(i=>i.id==='k8p').sd=sd||undefined;const t=d.mkZ('walker',d.P.x+110,d.P.y,1,false),w=d.mkZ('walker',d.P.x+285,d.P.y,1,false);for(const z of [t,w]){z.rise=1;z.k8=1;z.sp=0;z.hp=z.max=1e5;z.dir=0;z.hd=0;d.zs.push(z)}window.__hs=0;window.__kt=t;window.__kw=w;d.me.mags.k8p=12;const n0=d.P.swCnt|0;const t0=Date.now();let heard=0;while(Date.now()-t0<25000){await new Promise(r=>setTimeout(r,60));heard=heard||w.nt>0?1:0;if((d.P.swCnt|0)-n0>=2)break}const r=[(d.P.swCnt|0)-n0>=2,heard];t.k8=w.k8=0;return r},sd);
 expect(await loud(1)).toEqual([true,0]);expect(await loud(0)).toEqual([true,1]);expect(await page.evaluate(()=>{const s=__zdbg().SND4.shot;return !__zdbg().AC||s.leise>0&&s.pistol>0})).toBe(true);
 /* Kopfschuss: doppelt, Boss anderthalbfach; ohne Kopfschuss der normale Schaden */
 const dmg=(ty,hs)=>page.evaluate(async([ty,hs])=>{const d=__zdbg();window.__hs=hs;const s0=d.me.sk.crit;d.me.sk.crit=0;d.me.mags.k8p=12;const z=d.mkZ(ty,d.P.x+110,d.P.y,1,false);z.rise=1;z.k8=1;z.sp=0;z.hp=z.max=1e5;z.legD=0;d.zs.push(z);const t0=Date.now();while(z.hp===1e5&&Date.now()-t0<25000)await new Promise(r=>setTimeout(r,40));const v=(1e5-z.hp)/d.S().dmg;z.k8=0;d.me.sk.crit=s0;return Math.round(v*100)/100},[ty,hs]);
 const n1=await dmg('walker',0),n2=await dmg('walker',1),nb=await dmg('brute',1);const near=(v,...w)=>expect(w.some(x=>Math.abs(v/x-Math.round(v/x))<.02&&v/x<3.05),v+' ~ '+w).toBe(true);near(n1,1);expect(n2/n1).toBeGreaterThan(.99);near(n2,2);near(nb,1.5);expect(await page.evaluate(()=>__zdbg().P.hsN)).toBeGreaterThan(1);
 /* Platzer: tödlich getroffen läuft die Lunte, dann trifft der Knall Spieler und Zombies */
 const B=await page.evaluate(async()=>{const d=__zdbg();/* kein Stufenaufstieg mitten im Knall, der heilt voll */d.me.xp=-9e5;d.me.opt.aatk=0;window.__k8hp=1;d.P.hp=d.S().maxHp;const z=d.mkZ('bloat',d.P.x+60,d.P.y,6,false),w=d.mkZ('walker',d.P.x+95,d.P.y+30,6,false);for(const q of [z,w]){q.rise=1;q.k8=1;q.sp=0;d.zs.push(q)}w.hp=w.max=1e5;await new Promise(r=>setTimeout(r,400));const h0=d.P.hp;z.hp=-1;let glow=0,hold=0;const t0=Date.now();while(!z.dead&&Date.now()-t0<30000){const f=d.st().figs.get('z'+z.id);if(f&&f.userData.bl)glow=Math.max(glow,f.userData.bl[0].emissiveIntensity);if(z.fuse>0&&!z.dead)hold=1;d.P.hp=Math.max(d.P.hp,h0);await new Promise(r=>setTimeout(r,20))}await new Promise(r=>setTimeout(r,200));const r={dead:!!z.dead,hold,glow,me:h0-d.P.hp,other:1e5-w.hp,hiss:d.SND4.hiss|0,tip:d.me.tips.bloat|0};window.__k8hp=0;w.k8=0;return r});
 expect(B.dead).toBe(true);expect(B.hold).toBe(1);expect(B.glow).toBeGreaterThan(.3);expect(B.me).toBeGreaterThan(3);expect(B.other).toBeGreaterThan(20);expect(B.hiss).toBeGreaterThan(0);await expect.poll(()=>page.evaluate(()=>__zdbg().me.tips.bloat|0)).toBe(1);
 /* … und nachts die Mauer */
 const W=await page.evaluate(async()=>{const d=__zdbg();d.dbgSet('phase','night');d.dbgSet('wallHp',500);d.dbgSet('toSpawn',5);d.dbgSet('spawnT',9e9);const z=d.mkZ('bloat',d.BX+d.BH+24,d.BY+90,6,true);z.rise=1;z.k8=1;d.zs.push(z);const t0=Date.now();while(!z.dead&&Date.now()-t0<40000)await new Promise(r=>setTimeout(r,50));const h=__zdbg().wallHp;d.dbgSet('phase','day');return[!!z.dead,h]});expect(W[0]).toBe(true);expect(W[1]).toBeLessThan(500);expect(W[1]).toBeGreaterThan(200);
 /* Munition knapp: nur im letzten Magazin, ohne Überschneidung, auch zusammen mit Hunger und Durst */
 for(const [res,mag,txt] of [[30,7,''],[0,7,'Munition knapp'],[0,0,'Keine Munition']]){await page.evaluate(([r,m])=>{const d=__zdbg();d.me.ammo.p=r;d.me.mags.k8p=m;d.me.hun=r?100:12;d.me.thi=r?100:9;d.hud()},[res,mag]);const s=await page.locator('#infT').textContent();if(txt)expect(s).toContain(txt);else expect(s).not.toMatch(/unition/);await expect.poll(()=>page.evaluate(boxes6).then(r=>r.bad),{timeout:15000*ZF}).toEqual([]);const f=await page.evaluate(()=>{const e=document.querySelector('#infT');return e.scrollWidth<=innerWidth-8});expect(f).toBe(true)}
 expect(g.errors).toEqual([]);await g.context.close();
});
/* Base lebt 01: Tagesablauf auf dem Wegenetz, Deckung bei Angriff, besetzte Wachtürme, Gewächshaus mit Garten */
for(const pc of [false,true])test('figur 09 '+(pc?'PC':'phone')+': hair, beard and glasses with preview, old talents come back and can be redistributed, locks open quickly',async({browser})=>{
 test.setTimeout(240000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g,ev=(f,a)=>page.evaluate(f,a);
 await ev(()=>{const d=__zdbg();d.dbgSet('hrdT',1e9);d.me.tut=99;d.op(B=>{B.nightAt=Date.now()+3e6});window.__kz=setInterval(()=>{for(const z of __zdbg().zs)z.dead=1},40);d.closeAll();d.openSheet('char')});await page.waitForFunction(()=>window.RIG3&&RIG3.ready,null,{timeout:60000*ZF});
 await page.locator('[data-a="lkui:1"]').click();await expect(page.locator('.lkPv')).toBeVisible();const sum=()=>ev(()=>{const c=document.querySelector('.lkPv'),q=c.getContext('2d').getImageData(0,0,600,300).data;let h=[0,0];for(let i=0;i<q.length;i+=4){const s=(i>>2)%600<300?0:1;h[s]=(h[s]*31+q[i]*3+q[i+1]*5+q[i+2])|0}return h});
 const a=await sum();for(const k of ['f2','b4','g3'])await page.locator('[data-a="look:'+k+'"]').click();const c=await sum();expect(c[0]).not.toBe(a[0]);expect(c[1]).not.toBe(a[1]);await page.locator('.lkPv').scrollIntoViewIfNeeded();await page.screenshot({path:test.info().outputPath('aussehen.png')});
 for(const k of ['f2','b4','g3'])await expect(page.locator('[data-a="look:'+k+'"]')).toHaveClass(/on/);const over=await ev(()=>[...document.querySelectorAll('.lookC button,.lkPv')].filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth+.5}).length);expect(over).toBe(0);
 expect(await ev(()=>{const d=__zdbg();d.closeAll();return d.me.look.slice(2)})).toEqual([2,4,3]);await expect.poll(()=>ev(()=>{const f=__zdbg().W3.figs.get('me');return !!f&&!!f.userData.hx&&f.userData.lkK.split('|').slice(2,5).join()}),{timeout:20000*ZF}).toBe('2,4,3');
 /* unter dem Helm bleibt langes Haar sichtbar, Dutt und Irokese verschwinden */expect(await ev(()=>{const d=__zdbg(),n=(f,h)=>{const g=d.lookGeo([1,1,f,0,0],h);return g?g.attributes.position.count:0};return[n(2,1)>0,n(4,0)>0,n(4,1),n(5,1),n(0,0)]})).toEqual([true,true,0,0,0]);
 /* alter Spielstand: Punkte vollständig zurück, verteilen, neu verteilen */await ev(()=>{/* jede Meldung zählt, auch wenn sie zwischen zwei Abfragen kommt und geht */window.__tt=[];new MutationObserver(()=>{__tt.push(document.querySelector('#toasts').textContent)}).observe(document.querySelector('#toasts'),{childList:true,subtree:true,characterData:true})});expect(await ev(()=>{const d=__zdbg(),m=d.me;m.lvl=20;m.sk={str:9,hof:3};m.sp=4;delete m.tv;d.tpFix();return[m.sp,JSON.stringify(m.sk),m.tvN]})).toEqual([10,'{}',1]);
 /* der Hinweis kommt ab 4 s Spielzeit; bei offenem Menü steht sie, auf langsamen Rechnern läuft sie langsamer als die Uhr */await page.waitForFunction(()=>__zdbg().gt>4.5,null,{timeout:120000*ZF});await expect.poll(()=>ev(()=>__tt.some(t=>t.includes('Neuer Talentbaum'))),{timeout:15000*ZF}).toBe(true);await ev(()=>__zdbg().openSheet('skill'));const d0=await ev(()=>__zdbg().S().dmg);for(let i=0;i<3;i++)await page.locator('[data-a="sk:str"]').first().click();
 const r=await ev(()=>{const d=__zdbg();return[d.me.sp,d.S().dmg]});expect(r[0]).toBe(7);expect(r[1]/d0).toBeCloseTo(1.75,2);await page.screenshot({path:test.info().outputPath('talente.png')});await page.locator('[data-a="skr:1"]').click();expect(await ev(()=>{const d=__zdbg();return[d.me.sp,JSON.stringify(d.me.sk)]})).toEqual([10,'{}']);
 expect(g.errors).toEqual([]);await g.context.close()});
for(const pc of [false,true])test('karte 04 '+(pc?'PC':'phone')+': fast travel points are free and reachable, signs and map show locked ones with a reason, map zooms',async({browser})=>{
 test.setTimeout(300000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g,ev=(f,a)=>page.evaluate(f,a);
 await ev(()=>{const d=__zdbg();d.dbgSet('hrdT',1e9);d.dbgSet('phase','day');d.me.tut=99;d.op(B=>{B.nightAt=Date.now()+3e6});window.__kz=setInterval(()=>{const q=__zdbg();for(const z of q.zs)if(!z.keep)z.dead=1;q.P.hp=1e6},40);d.closeAll()});
 const L=await ev(()=>{const d=__zdbg();return d.ftAll().map(f=>({id:f.id,k:f.k,n:f.n,w:d.ftLock(f),x:f.x,y:f.y,solid:d.solidAt(f.x,f.y)}))});
 expect(L.filter(f=>f.k==='b').length).toBe(1);expect(L.filter(f=>f.k==='u').length).toBe(2);expect(L.filter(f=>f.k==='v').length).toBe(8);expect(L.filter(f=>f.solid)).toEqual([]);
 for(let i=0;i<L.length;i++)for(let j=0;j<i;j++)expect(Math.hypot(L[i].x-L[j].x,L[i].y-L[j].y),L[i].id+' '+L[j].id).toBeGreaterThan(110);
 expect(L.find(f=>f.k==='u').w).toBe('erst hinlaufen');expect(L.find(f=>f.id==='v8').w).toBe('Viertel erst befreien');
 /* Karte: Zeichen, Zoom mit Mausrad bzw. zwei Fingern, Schieben, Sperrgrund beim Antippen */
 await ev(()=>{const d=__zdbg();d.bigMapOpen()});const box=await page.locator('#bmc').boundingBox();expect(await ev(()=>__zdbg().uiBlock3()),'the open map counts as a window, no daily bonus on top').toBe(true);expect(await ev(()=>__zdbg().BM.z)).toBe(1);await page.screenshot({path:test.info().outputPath('karte.png')});
 if(pc){await page.mouse.move(box.x+box.width*.3,box.y+box.height*.3);for(let i=0;i<5;i++){await page.mouse.wheel(0,-120);await page.waitForTimeout(80)}const x0=await ev(()=>__zdbg().BM.x);await page.mouse.down();await page.mouse.move(box.x+box.width*.15,box.y+box.height*.3,{steps:5});await page.mouse.up();expect(await ev(()=>__zdbg().BM.x),'dragging moves the map').toBeGreaterThan(x0)}
 else{const cd=await page.context().newCDPSession(page),t=(ty,p)=>cd.send('Input.dispatchTouchEvent',{type:ty,touchPoints:p}),cx=box.x+box.width/2,cy=box.y+box.height/2;await t('touchStart',[{x:cx-20,y:cy,id:1},{x:cx+20,y:cy,id:2}]);for(let i=1;i<=8;i++){await t('touchMove',[{x:cx-20-i*6,y:cy,id:1},{x:cx+20+i*6,y:cy,id:2}]);await page.waitForTimeout(40)}await t('touchEnd',[])}
 expect(await ev(()=>__zdbg().BM.z)).toBeGreaterThan(1.8);await page.waitForTimeout(400);await page.screenshot({path:test.info().outputPath('karte-zoom.png')});
 const hit=await ev(()=>{const d=__zdbg();d.BM.z=1;d.BM.x=d.BM.y=0;d.bigMapDraw();const c=document.querySelector('#bmc'),r=c.getBoundingClientRect(),f=d.ftMap(c.width/d.WW,c.height/d.WH).find(q=>q.f.id==='v8');return[r.left+f.X/c.width*r.width,r.top+f.Y/c.height*r.height]});await page.waitForTimeout(300);await page.mouse.click(hit[0],hit[1]);
 await expect.poll(()=>ev(()=>document.body.innerText.includes('Viertel erst befreien'))).toBe(true);await page.locator('#bmx').click();
 /* U-Bahn freischalten, dann reisen: nicht mit Zombies in der Nähe, nicht in der Nacht */
 const u=L.find(f=>f.k==='u');await ev(u=>{const d=__zdbg();d.P.x=u.x+40;d.P.y=u.y+20},u);await expect.poll(()=>ev(id=>__zdbg().me.ftk[id]|0,u.id),{timeout:20000*ZF}).toBe(1);await page.waitForTimeout(1500);await page.screenshot({path:test.info().outputPath('schild.png')});
 expect(await ev(()=>{const d=__zdbg(),z=d.mkZ('walker',d.P.x+100,d.P.y,1,false);z.rise=1;z.keep=1;z.sp=0;d.zs.push(z);const a=d.ftBad();z.keep=0;z.dead=1;d.dbgSet('phase','night');const b=d.ftBad();d.dbgSet('phase','day');return[a.slice(0,19),b]})).toEqual(['Zombies in der Nähe','Schnellreise nicht während der Welle.']);
 await ev(()=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.ftGo('base')});await expect.poll(()=>ev(()=>{const d=__zdbg(),b=d.ftAll()[0];return Math.hypot(d.P.x-b.x,d.P.y-b.y)<60}),{timeout:20000*ZF}).toBe(true);
 await page.waitForTimeout(800);await page.screenshot({path:test.info().outputPath('base-tor.png')});expect(g.errors).toEqual([]);await g.context.close()});
/* Neue Orte 01: Eingang in der Stadt, hinein, plündern, Boss, hinaus; die 3D-Welt des Orts gibt es nur, solange man drin ist */
const ortTest=async(browser,pc,id,mehr)=>{const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g,ev=(f,a)=>page.evaluate(f,a),pic=async n=>{await page.waitForTimeout(900);await page.screenshot({path:test.info().outputPath(n+'.png')})};await clean(page);
 await ev(()=>{const d=__zdbg();d.me.opt={...(d.me.opt||{}),aatk:0,aloot:0};d.dbgSet('hrdT',1e9);d.op(B=>{B.nightAt=Date.now()+9e5;B.wave=6});window.__safe=setInterval(()=>{const q=__zdbg();q.P.hp=q.S().maxHp;q.P.dead=0;q.P.inf=0;for(const z of q.zs)if(z.keep)z.sp=0},40)});
 const T=await ev(id=>{const d=__zdbg();return d.ortTüren().filter(q=>q.o.id===id).map(({t})=>({x:t.x,y:t.y,a:t.a,wand:t.wand,free:d.freeC(t.x,t.y,8),far:Math.hypot(t.x-d.BX,t.y-d.BY)}))},id);expect(T.length).toBe(id==='kan'?4:1);for(const t of T){expect(t.free).toBe(true);expect(t.far).toBeGreaterThan(300)}
 /* Eingang ansehen und benutzen */const t=T[0];await ev(t=>{const d=__zdbg();for(const z of d.zs)z.dead=1;d.P.x=t.x;d.P.y=t.y;d.P.vx=d.P.vy=0;d.camS.yaw=t.wand?t.a+Math.PI:d.camS.yaw},t);await pic('eingang');expect(await ev(()=>{const q=__zdbg().ortNear();return[q.k,q.o&&q.o.k]})).toEqual(['obj','ein']);
 if(pc){await page.keyboard.down('KeyF');await expect.poll(()=>ev(()=>__zdbg().ortOn&&__zdbg().ortOn.id),{timeout:30000*ZF}).toBe(id);await page.keyboard.up('KeyF')}else{await ev(()=>__zdbg().ortDo(__zdbg().ortNear().o));await expect.poll(()=>ev(()=>__zdbg().ortOn&&__zdbg().ortOn.id),{timeout:30000*ZF}).toBe(id)}
 await page.waitForTimeout(1500);/* das Überblenden nach drinnen dauert auf langsamen Rechnern länger als 1,5 s */await expect.poll(()=>ev(()=>__zdbg().st().city.visible),{timeout:20000*ZF}).toBe(false);const s=await ev(()=>{const d=__zdbg(),o=d.ortOn;return{G:!!o.G,n:o.G.children.length,z:d.zs.filter(z=>!z.dead&&d.ortAt(z.x,z.y)===o).length,city:d.st().city.visible,nah:Math.min(...d.zs.filter(z=>!z.dead).map(z=>Math.hypot(z.x-d.P.x,z.y-d.P.y)))}});expect(s.G).toBe(true);expect(s.n).toBeLessThan(20);expect(s.z).toBeGreaterThan(4);expect(s.city).toBe(false);expect(s.nah).toBeGreaterThan(90);await pic('drinnen');
 /* plündern: einmal voll, danach leer mit Hinweis, nach drei Nächten wieder voll */const l=await ev(()=>{const d=__zdbg(),o=d.ortOn,q=o.L[0];for(const z of d.zs)z.dead=1;const a=d.ortNear;for(const [x,y] of [[0,q.d/2+13],[0,-q.d/2-13],[q.w/2+13,0],[-q.w/2-13,0]])if(d.freeC(q.x+x,q.y+y,7)){d.P.x=q.x+x;d.P.y=q.y+y;break}const v=d.ortNear();d.ortDo(v.o);const n=d.ortNear();d.op(B=>{B.wave+=3});const w=d.ortNear();d.op(B=>{B.wave-=3});return[v.k,v.o.id===q.id,n.k,/leer · wieder voll nach 3 Nächten/.test(n.lab),w.k,d.drops.length>0]});expect(l).toEqual(['obj',true,'info',true,'obj',true]);
 if(mehr)await mehr({g,page,ev,pic});
 /* hinaus */await ev(()=>{const d=__zdbg(),a=d.ortOn.A[0];d.P.x=a.x;d.P.y=a.y});await page.waitForTimeout(300);expect(await ev(()=>{const q=__zdbg().ortNear();return[q.k,q.o&&q.o.k]})).toEqual(['obj','aus']);await ev(()=>__zdbg().ortDo(__zdbg().ortNear().o));await expect.poll(()=>ev(id=>{const d=__zdbg();return !d.ortOn&&!d.ORT.find(o=>o.id===id).G&&d.st().city.visible},id),{timeout:30000*ZF}).toBe(true);
 await ev(()=>__zdbg().bigMapOpen());await pic('karte');expect(g.errors).toEqual([]);await g.context.close()};
/* Boss: erscheint erst in der Nähe, gibt beim ersten Sieg die besondere Belohnung und kommt nach drei Nächten wieder */
const ortBoss=async({ev,pic},id)=>{await ev(()=>{const d=__zdbg(),b=d.ortOn.boss.p;window.__drp=d.drops.length;for(let r=70;r<150;r+=10){let ok=0;for(let k=0;k<16&&!ok;k++){const x=b[0]+Math.cos(k*.39)*r,y=b[1]+Math.sin(k*.39)*r;if(d.freeC(x,y,10)&&d.ortAt(x,y)===d.ortOn&&y>b[1]+30){d.P.x=x;d.P.y=y;ok=1}}if(ok)break}});await expect.poll(()=>ev(()=>__zdbg().zs.filter(z=>z.ob&&!z.dead).length),{timeout:30000*ZF}).toBe(1);await ev(()=>{const z=__zdbg().zs.find(z=>z.ob);z.keep=1});await pic('boss');
 expect(await ev(id=>{const d=__zdbg(),z=d.zs.find(z=>z.ob);d.hurtZ(z,1e9,true,1,0);const s=d.ortS(id);return[s.b===d.base.wave,s.n,d.ortWon(id)]},id)).toEqual([true,1,true]);await expect.poll(()=>ev(()=>__zdbg().drops.length>window.__drp),{timeout:20000*ZF}).toBe(true)};
for(const pc of [false,true])test('neue orte 01 krankenhaus '+(pc?'PC':'phone')+': enter by the lit door, loot once, beat the boss, medicine heals more, leave and free the place',async({browser})=>{test.setTimeout(300000*ZF);await ortTest(browser,pc,'kh',async X=>{await ortBoss(X,'kh');expect(await X.ev(()=>{const d=__zdbg();clearInterval(__safe);d.me.med=2;d.me.inf=1;d.P.hp=10;doAction('med');const h=d.P.hp;d.P.hp=d.S().maxHp;return h})).toBe(60)})});
for(const pc of [false,true])test('neue orte 01 jva '+(pc?'PC':'phone')+': guards in vests, cells stay shut until the head guard is beaten, freed prisoners move in, no room without a bigger headquarters',async({browser})=>{test.setTimeout(300000*ZF);await ortTest(browser,pc,'jva',async X=>{const {ev,pic}=X;
 expect(await ev(()=>{const d=__zdbg(),o=d.ortOn;return o.za.includes('cop')})).toBe(true);
 const zu=i=>ev(i=>{const d=__zdbg(),c=d.ORT.find(o=>o.id==='jva').zellen[i];d.P.x=d.WW+56+c[0];d.P.y=478+c[1]+(i===2?-46:46);const q=d.ortNear();return[q&&q.k,q&&q.lab]},i);
 expect((await zu(0))[1]).toMatch(/Oberwärter hat die Schlüssel/);await expect.poll(()=>ev(()=>[0,1,2].filter(i=>{const f=__zdbg().st().figs.get('gef'+i);return f&&f.visible}).length),{timeout:30000*ZF}).toBe(3);await pic('zelle');
 await ortBoss(X,'jva');await ev(()=>__zdbg().op(B=>{B.b.hq=1;B.surv=Array.from({length:6},(_,i)=>({n:'V'+i,j:'free'}))}));expect((await zu(0))[1]).toMatch(/Hauptquartier ausbauen/);await ev(()=>__zdbg().op(B=>{B.b.hq=3}));
 for(const i of [0,1,2]){expect((await zu(i))[0]).toBe('obj');await ev(()=>{const d=__zdbg();d.ortDo(d.ortNear().o)});expect(await ev(i=>__zdbg().base.surv.length,i)).toBe(7+i);expect((await zu(i))[0]).not.toBe('obj')}
 expect(await ev(()=>__zdbg().base.surv.slice(-3).map(v=>v.n))).toEqual(['Rashid','Olga','Piet'])})});
for(const pc of [false,true])test('neue orte 01 kanalisation '+(pc?'PC':'phone')+': four lit manholes, dark tunnel with the lamp, crawlers, a way out in another district',async({browser})=>{test.setTimeout(300000*ZF);await ortTest(browser,pc,'kan',async({ev,pic})=>{
 const r=await ev(()=>{const d=__zdbg(),o=d.ortOn,T=o.tür;return{weg:[0,1,2].map(i=>[Math.hypot(T[i].x-T[i+1].x,T[i].y-T[i+1].y),Math.hypot(T[i].in[0]-T[i+1].in[0],T[i].in[1]-T[i+1].in[1])]),kr:o.za.filter(k=>k==='kriech').length}});for(const [oben,unten] of r.weg)expect(oben).toBeGreaterThan(unten*1.3);expect(r.kr).toBeGreaterThan(1);
 await ev(()=>{const d=__zdbg(),o=d.ortOn;d.P.x=o.r[0][0]+42;d.P.y=o.r[0][1]+300;d.P.dir=-1.57});await pic('tunnel');expect(await ev(()=>{let l=0;__zdbg().scn.traverse(o=>{if(o.isSpotLight)l=Math.max(l,o.intensity)});return l})).toBeGreaterThan(2);
 /* zum letzten Ausgang: man kommt in einem anderen Viertel heraus */const z=await ev(()=>{const d=__zdbg(),o=d.ortOn,a=o.A[3];d.P.x=a.x;d.P.y=a.y;const n=d.ortNear();d.ortDo(n.o);return[n.lab,Math.hypot(d.P.x-o.tür[3].x,d.P.y-o.tür[3].y)<60,d.isUG?!!d.isUG(d.P.x):false]});expect(z[0]).toMatch(/Hochklettern: Arminiuskiez/);expect(z.slice(1)).toEqual([true,false]);await pic('oben');await ev(()=>{const d=__zdbg();d.ortDo(d.ortTüren().find(q=>q.o.id==='kan').t.o)});await expect.poll(()=>ev(()=>!!__zdbg().ortOn)).toBe(true)})});
for(const pc of [false,true])test('base lebt 01 '+(pc?'PC':'phone')+': residents work, eat, meet and go home without crossing buildings, hide from an attack, guards and a resident man the towers',async({browser})=>{
 test.setTimeout(420000*ZF);const g=await phoneGame(browser,pc?{width:1366,height:768}:{width:390,height:844},pc),{page}=g;
 await page.evaluate(()=>{const d=__zdbg();d.dbgSet('hrdT',1e9);d.me.tut=99;d.op(B=>{Object.assign(B.b,{hq:4,kitchen:1,green:2,workshop:2,market:2,armory:2,housing:2,barracks:2,store:3,tower1:1,tower2:2,tower3:1});B.wl=4;B.moral=80;B.guards=[{n:'Kalle',lv:2}];B.surv=['store','green','workshop','market','hq','free','free','free','store','free'].map((j,i)=>({n:'B'+i,j}));B.nightAt=Date.now()+200000});d.P.x=d.BX+40;d.P.y=d.BY+8+100;
  window.__in=[];window.__mx=0;window.__kz=setInterval(()=>{const q=__zdbg();for(const z of q.zs)if(!z.keep)z.dead=1;q.P.hp=q.S().maxHp;
   /* keiner läuft durch ein Gebäude (nur an Tischen darf man sitzen) */const R=q.layRects().filter(r=>Math.hypot((r[0]+r[2])/2-q.BX-120,(r[1]+r[3])/2-q.BY-15)>2);let n=0;for(const [k,s] of q.W3.npc||[]){if(s.id==='tw'||s.hid)continue;if(s.wp.length)n++;if(R.some(r=>s.x>r[0]+3&&s.x<r[2]-3&&s.y>r[1]+3&&s.y<r[3]-3))__in.push([k,s.id,Math.round(s.x-q.BX),Math.round(s.y-q.BY)])}__mx=Math.max(__mx,n)},60)});
 const N=()=>page.evaluate(()=>{const d=__zdbg(),L=new Set(d.base.surv.map(v=>v.n+'|'+v.j));return[...d.W3.npc].filter(([k])=>L.has(k)).map(([k,s])=>({k,pl:s.pl,go:s.wp.length,hid:!!s.hid,sit:s.T&&s.T.sit?1:0,x:s.x,y:s.y}))}),at=ms=>page.evaluate(ms=>__zdbg().op(B=>{B.nightAt=Date.now()+ms}),ms);
 await page.waitForTimeout(6000);expect(await page.evaluate(()=>__zdbg().dayPart())).toBe('arbeit');expect((await N()).filter(q=>/^[jho]/.test(q.pl)).length,'at work or at home').toBeGreaterThan(4);
 await at(140000);await expect.poll(async()=>(await N()).filter(q=>/kit|ess/.test(q.pl)&&!q.go&&q.sit).length,{timeout:60000*ZF}).toBeGreaterThan(4);
 await at(50000);await expect.poll(async()=>{const n=(await N()).filter(q=>q.pl==='plz'&&!q.go);return n.filter(a=>n.some(b=>b!==a&&Math.hypot(a.x-b.x,a.y-b.y)<30)).length},{timeout:45000*ZF}).toBeGreaterThan(5);
 expect(await page.evaluate(()=>__in.slice(0,5)),'nobody walks through a building').toEqual([]);if(!pc)expect(await page.evaluate(()=>__mx),'at most a few walk at the same time on a phone').toBeLessThanOrEqual(8);
 /* Angriff am Tag: alle in Deckung, danach wieder heraus */
 await at(150000);await page.evaluate(()=>{const d=__zdbg(),z=d.mkZ('walker',d.BX+10,d.BY+d.BH+25,1,false);z.rise=1;z.keep=1;z.sp=0;z.hp=z.max=1e7;d.zs.push(z);window.__az=z});await expect.poll(async()=>(await N()).filter(q=>!q.hid).length,{timeout:40000*ZF}).toBe(0);
 await page.evaluate(()=>{__az.dead=1});await expect.poll(async()=>(await N()).filter(q=>!q.hid).length,{timeout:40000*ZF}).toBeGreaterThan(3);
 /* Türme: Wache auf Turm 1, der Bewohner-Wächter auf Turm 2, ein Bewohner springt auf Turm 3 ein; geschossen wird erst nachts, von der Person oben */
 /* Uhr kurz vor der Nacht anhalten: der Aufstieg läuft in Spielzeit, die Nacht in echter */await expect.poll(()=>page.evaluate(()=>{const d=__zdbg();d.op(B=>{B.nightAt=Date.now()+14000});return[d.gLocal[0].tw,d.gLocal[0].up,...d.gTw.map(g=>g?g.up:0)]}),{timeout:45000*ZF}).toEqual([1,1,0,0,1]);
 const shot=await page.evaluate(async()=>{const d=__zdbg();d.op(B=>{B.nightAt=Date.now()+6e5});d.dbgSet('phase','night');const o=d.baseObs.find(q=>q.k==='tower3'),z=d.mkZ('walker',d.BX+60,d.BY+d.BH+60,1,true);z.rise=1;z.keep=1;z.sp=0;z.hp=z.max=1e7;d.zs.push(z);let best=0;for(let i=0;i<100&&!best;i++){await new Promise(r=>setTimeout(r,60));const w=d.gTw.find(g=>g&&g.k===3);if(w&&w.fl>0)best=1}return{best,hurt:z.hp<z.max}});
 expect(shot.best).toBe(1);/* der dritte steigt noch hinauf, wenn der erste schon schießt */await expect.poll(()=>page.evaluate(()=>{const y=[...__zdbg().W3.figs].filter(([k])=>/^g0|^gsv/.test(k)).map(([,f])=>f.position.y);return y.length===3?Math.min(...y):y.length}),{message:'all three stand on the platform',timeout:30000*ZF}).toBeGreaterThan(50);
 /* nachts sind alle in den Unterkünften, morgens steigen die Wachen ab */
 await expect.poll(async()=>(await N()).filter(q=>!q.hid&&q.pl!=='plz').length,{timeout:40000*ZF}).toBe(0);await page.evaluate(()=>{for(const z of __zdbg().zs)z.dead=1;__zdbg().dbgSet('phase','day')});await expect.poll(()=>page.evaluate(()=>[__zdbg().gLocal[0].tw|0,__zdbg().gTw.filter(Boolean).length]),{timeout:20000*ZF}).toEqual([0,0]);
 await page.evaluate(()=>{__zdbg().openSheet('base')});await expect(page.locator('body')).toContainText('Wachen 2 · 🗼 Wachtürme 3/3');await expect(page.locator('body')).toContainText('Gewächshaus mit Garten');await expect(page.locator('body')).not.toContainText('Großer Garten');
 expect(g.errors).toEqual([]);await g.context.close();
});
