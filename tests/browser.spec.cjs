const {test,expect}=require('@playwright/test');
for(const mobile of [false,true])test('menu and save slot smoke '+(mobile?'mobile':'desktop'),async({browser})=>{
 const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile});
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

for(const file of ['lib/three-r149.min.js','map-data.js'])test('a missing '+file+' shows a reload notice and keeps saves',async({page})=>{
 const saves={za_slots:JSON.stringify([{id:'first',mode:'solo',wave:4,lvl:3,t:1}]),za_base_first:JSON.stringify({res:{wood:39},wave:4})};
 await page.addInitScript(data=>{
  localStorage.setItem('za_help','1');
  for(const [key,value] of Object.entries(data))localStorage.setItem(key,value);
 },saves);
 await page.route('**/'+file,route=>route.abort());
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#assetErr')).toBeVisible();
 expect(await page.evaluate(keys=>Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])),Object.keys(saves))).toEqual(saves);
 await page.unroute('**/'+file);
 await page.locator('#assetErr button').click();
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000});
 await expect(page.locator('#assetErr')).toHaveCount(0);
});
