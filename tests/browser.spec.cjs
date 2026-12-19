const {test,expect}=require('@playwright/test');
// Statistik 01: echte Supabase-Aufrufe sind in Tests gesperrt (Abbruch = "nicht erreichbar"); das Spiel muss trotzdem normal laufen.
const STATRX=/supabase\.co|stat\.fake\.invalid/,statHits=[];
test.beforeEach(async({context})=>{await context.route(STATRX,r=>{statHits.push(r.request().url());return r.abort()})});
for(const mobile of [false,true])test('menu and save slot smoke '+(mobile?'mobile':'desktop'),async({browser})=>{
 const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile});
 await context.route(STATRX,r=>r.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#help')).toHaveClass(/on/,{timeout:120000});
 await page.locator('#helpX').click();
 await expect(page.locator('#help')).not.toHaveClass(/on/);
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000});
 await page.locator('#goSolo').click({timeout:30000});
 await expect(page.locator('#slotP')).toBeVisible();
 await expect(page.getByRole('button',{name:'Spielstand importieren'})).toBeVisible();
 await page.locator('#slotP [data-s="x"]').click();
 await expect(page.locator('#goSolo')).toBeVisible();
 expect(errors).toEqual([]);
 await context.close();
});

test('portable save import export and reload',async({page})=>{
 await page.addInitScript(()=>{window.__STAT={url:'https://stat.fake.invalid'}});/* keepalive-Anfragen beim Schließen umgehen das Routing: nie die echte Adresse */
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#help')).toHaveClass(/on/,{timeout:120000});
 await page.locator('#helpX').click();
 await expect(page.locator('#help')).not.toHaveClass(/on/);
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000});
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
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000});
 await page.locator('#goSolo').click();
 await expect(page.locator('#slotP .slotb').filter({hasText:'Welle 7'})).toBeVisible();
 await page.locator('#slotP .slotb').filter({hasText:'Welle 7'}).click();
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000});
 await expect(page.locator('#hpT')).toContainText('100');
 // Statistik: Sitzungsmeldung geht raus, Supabase ist nicht erreichbar – keine Fehlermeldung, Spiel läuft weiter.
 await expect.poll(()=>statHits.some(u=>u.startsWith('https://stat.fake.invalid/rest/v1/rpc/stat_ping')),{timeout:15000}).toBe(true);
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
 const url='http://127.0.0.1:8765/';
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000});
 const legacy=page.locator('#slotP .slotb').filter({hasText:'Welle 4'});
 await expect(legacy).toBeVisible();
 await page.locator('#slotP [data-s="new"]').click();
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000});
 const slotId=await page.evaluate(()=>JSON.parse(localStorage.getItem('za_slots')).find(s=>!s.old).id);
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller)),{timeout:30000}).toBe(true);
 await context.setOffline(true);
 const offlineResponse=await page.reload({waitUntil:'domcontentloaded'});
 expect(offlineResponse?.fromServiceWorker()).toBe(true);
 await page.locator('#goSolo').click({timeout:120000});
 await expect(legacy).toBeVisible();
 await page.locator('#slotP .slotb').filter({hasText:'Welle 1'}).click();
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000});
 await expect(page.locator('#lv')).toHaveText('Lv 1');
 expect(await page.evaluate(id=>JSON.parse(localStorage.getItem('za_base_'+id)).gid,slotId)).toBe(slotId);
 expect(errors).toEqual([]);
});

test('a stale slot menu asks before replacement and preserves a deleted save in its backup',async({page,context})=>{
 const url='http://127.0.0.1:8765/';
 await page.addInitScript(()=>{
  localStorage.setItem('za_help','1');
  localStorage.setItem('za_slots',JSON.stringify([{id:'first',mode:'solo',wave:4,lvl:3,t:1}]));
  localStorage.setItem('za_base_first',JSON.stringify({res:{wood:39},wave:4}));
  localStorage.setItem('za_me_first',JSON.stringify({lvl:3}));
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000});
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

 const confirmation=page.waitForEvent('dialog',{timeout:15000}).then(async dialog=>{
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
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000});
 await expect(page.locator('#lv')).toHaveText('Lv 3');
});

test('only one tab can play the same solo save at a time',async({page,context})=>{
 const viewport={width:800,height:500};
 await page.setViewportSize(viewport);
 const url='http://127.0.0.1:8765/';
 await page.addInitScript(()=>{
  localStorage.setItem('za_help','1');
  localStorage.setItem('za_devopt',JSON.stringify({q:0}));
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000});
 await page.locator('#slotP [data-s="new"]').click();
 await expect(page.locator('body')).toHaveClass(/ingame/,{timeout:30000});
 const activeId=await page.evaluate(()=>JSON.parse(localStorage.getItem('za_slots'))[0].id);
 const second=await context.newPage();
 await second.setViewportSize(viewport);
 const errors=[];
 second.on('pageerror',error=>errors.push(error.message));
 await second.goto(url,{waitUntil:'domcontentloaded'});
 await second.locator('#goSolo').click({timeout:120000});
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
  await expect.poll(()=>second.evaluate(()=>!document.querySelector('#slotP')._slotBusy),{timeout:30000}).toBe(true);
  await expect(saved).toBeVisible();
  expect(await second.evaluate(id=>localStorage.getItem('za_base_'+id)!==null,activeId)).toBe(true);
 }
 await page.close();
 await saved.click();
 await expect(second.locator('body')).toHaveClass(/ingame/,{timeout:30000});
 expect(errors).toEqual([]);
});

test('the game starts even when the web font host never answers',async({browser})=>{
 const context=await browser.newContext();
 await context.route(/fonts\.(googleapis|gstatic)\.com/,()=>{});
 await context.route(STATRX,r=>r.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:60000});
 expect(errors).toEqual([]);
 await context.close();
});

test('houses keep their shape after the streets were widened, stand on paved ground and cannot be walked through',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('za_dbg','1'));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000});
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
 test.setTimeout(330000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{localStorage.setItem('za_help','1');localStorage.setItem('za_setup','1');localStorage.setItem('za_dbg','1')});
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000});await page.locator('#slotP [data-s="new"]').click({timeout:30000});
 await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:60000});await page.waitForTimeout(1500);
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
  const st=await page.evaluate(()=>{const d=__zdbg();return window.__wz.map((z,i)=>[i,z.dead||!d.zs.includes(z)?-1:Math.max(Math.abs(z.x-d.BX),Math.abs(z.y-d.BY))-d.BH-z.r,Math.round(z.x),Math.round(z.y)])});
  left=st.filter(q=>q[1]>=120);const now=Date.now();
  for(const [i,c,x,y] of left){const h=hist.get(i)||[];h.push([now,x,y]);hist.set(i,h);const o=h.find(q=>now-q[0]>=30000&&now-q[0]<36000);if(o&&Math.hypot(x-o[1],y-o[2])<40)stalled.add(x+','+y)}
  if(!left.length||stalled.size)break}
 expect([...stalled]).toEqual([]);
 expect(errors).toEqual([]);
});
test('Herr S. only names houses whose main crate is still full; a full shelf does not count',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{localStorage.setItem('za_help','1');localStorage.setItem('za_setup','1');localStorage.setItem('za_dbg','1')});
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await page.locator('#goSolo').click({timeout:120000});await page.locator('#slotP [data-s="new"]').click({timeout:30000});
 await page.waitForFunction(()=>document.body.classList.contains('ingame'),null,{timeout:60000});await page.waitForTimeout(1000);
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
