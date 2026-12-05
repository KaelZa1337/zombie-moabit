const {test,expect}=require('@playwright/test');
for(const mobile of [false,true])test('menu and save slot smoke '+(mobile?'mobile':'desktop'),async({browser})=>{
 const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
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
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#goSolo')).toBeEnabled({timeout:120000});
 await page.locator('#goSolo').click();
 const payload={format:'zombie-moabit-save',version:1,slot:{mode:'solo'},base:{res:{wood:42},wave:7},me:{lvl:3,inv:[{id:'s1',k:'w',b:'knife'}]},story:'1'};
 const chooser=page.waitForEvent('filechooser');
 await page.getByRole('button',{name:'Spielstand importieren'}).click();
 await (await chooser).setFiles({name:'save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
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
});
