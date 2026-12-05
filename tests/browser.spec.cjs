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
