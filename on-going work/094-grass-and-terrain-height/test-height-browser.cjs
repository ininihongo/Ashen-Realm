const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE??'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  for(const url of process.argv.slice(2))for(const width of [1060,410]){
   const page=await browser.newPage({viewport:{width,height:780},isMobile:width===410,hasTouch:width===410});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{
    for(const prefix of ['','nan-browser-preview:'])localStorage.setItem(prefix+'ember-realms-v1-view-style',JSON.stringify('flat'));
    window.terrainLabels=0;
    const fill=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(v,...args){
     if(this.canvas.id==='map'&&this.fillStyle==='#fff9df8a'&&/^-?\d+\.\d{2}$/.test(v))window.terrainLabels++;
     // Chromium normalizes RGBA hex to rgba() in the getter.
     if(this.canvas.id==='map'&&/^rgba\(255, 249, 223, 0\.54/.test(this.fillStyle)&&/^-?\d+\.\d{2}$/.test(v))window.terrainLabels++;
     return fill.call(this,v,...args);
    };
   });
   await page.goto(url,{waitUntil:'networkidle'});
   assert.equal(await page.locator('#nearbyHeights').isVisible(),false);
   await page.locator('#solo').click();
   await page.locator('#characterCreator button[type=submit]').click();
   await page.waitForSelector('body[data-playing=true]');
   if(await page.locator('#dialog').evaluate(d=>d.open))await page.locator('#close').click();
   for(let i=0;i<12;i++) await page.keyboard.press('ArrowUp');
   await page.locator('#openMenu').click();
   const toggle=page.locator('#nearbyHeights');
   assert.equal(await toggle.getAttribute('aria-pressed'),'false');
   await toggle.click();
   await page.waitForFunction(()=>window.terrainLabels>0);
   assert.equal(await toggle.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#gameMenu').isVisible(),false);
   await page.locator('#openMenu').click();await toggle.click();
   assert.equal(await toggle.getAttribute('aria-pressed'),'false');
   await page.waitForTimeout(180);
   const before=await page.evaluate(()=>window.terrainLabels);
   await page.waitForTimeout(300);
   assert.equal(await page.evaluate(()=>window.terrainLabels),before);
   assert.deepEqual(errors,[]);
   console.log('PASS canvas height labels, no placement mode, toggle off, '+url+' '+width+' px');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
