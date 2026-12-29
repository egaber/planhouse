// Walking and looking around in the sample house on the running dev server: the breeze switch, the work done per frame,
// rest when nothing moves, a picture without traces of the walk, and Fast rendering.
// It prints the frame rate of this computer. PLANHOUSE_URL: another address. PLANHOUSE_MIN_FPS: fail below this rate.
// PLANHOUSE_SCREENSHOTS: a folder for the pictures.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const exe=process.env.CHROME_PATH||chromium.executablePath(),output=process.env.PLANHOUSE_SCREENSHOTS,wanted=Number(process.env.PLANHOUSE_MIN_FPS||0),address=(process.env.PLANHOUSE_URL||'http://127.0.0.1:5191/')+'#/sample';
if(output)await mkdir(output,{recursive:true});
const browser=await chromium.launch({...(existsSync(exe)?{executablePath:exe}:{channel:'chrome'}),headless:true,
  args:['--enable-gpu',...process.platform==='win32'?['--use-angle=d3d11']:[],'--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const problems=[],button=(name,exact=true)=>page.getByRole('button',{name,exact});

const context=await browser.newContext({viewport:{width:1440,height:860}});
await context.addInitScript(()=>{
  const drawn=window.__drawn={calls:0,shaders:0},P=WebGL2RenderingContext.prototype;
  for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
    const draw=P[name];
    P[name]=function(...args){drawn.calls++;return draw.apply(this,args);};
  }
  const link=P.linkProgram;
  P.linkProgram=function(...args){drawn.shaders++;return link.apply(this,args);};
});
const page=await context.newPage();page.setDefaultTimeout(60000);
page.on('pageerror',e=>problems.push(e.message));
page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&/GL_INVALID_|GL_OUT_OF_MEMORY|Framebuffer is incomplete|feedback loop|program/i.test(m.text()))problems.push(m.text().slice(0,400));});
async function load(){
  const before=Date.now();
  await page.goto(address,{timeout:120000});await page.reload();
  const app=page.locator('main.app[data-ready]:not([data-ready="loading"])');await app.waitFor({timeout:240000});
  assert.equal(await app.getAttribute('data-ready'),'yes',problems.join('\n'));
  return Date.now()-before;
}
async function shot(name){
  const box=await page.locator('.scene').boundingBox();
  // The controls lie over the lower half and the right edge.
  const image=await page.screenshot({clip:{x:box.x,y:box.y+90,width:box.width-90,height:box.height*.5},timeout:120000});
  if(output&&name)await page.screenshot({path:join(output,`${name}.png`)});
  return image.toString('base64');
}
/** Share of the picture that is visibly different. */
const changed=(a,b)=>page.evaluate(async images=>{
  const [p,q]=await Promise.all(images.map(async image=>{
    const im=await createImageBitmap(new Blob([Uint8Array.from(atob(image),c=>c.charCodeAt(0))],{type:'image/png'})),c=document.createElement('canvas');
    c.width=480;c.height=160;const g=c.getContext('2d');g.drawImage(im,0,0,480,160);im.close();return g.getImageData(0,0,480,160).data;
  }));
  let n=0;
  for(let i=0;i<p.length;i+=4)if(Math.max(...[0,1,2].map(k=>Math.abs(p[i+k]-q[i+k])))>10)n++;
  return n/(p.length/4);
},[a,b]);
const count=what=>page.evaluate(w=>window.__drawn[w],what),calls=()=>count('calls');
/** Draw calls while nobody touches anything. */
async function idle(ms=1200){const before=await calls();await page.waitForTimeout(ms);return await calls()-before;}
/** Wait until the picture has finished sharpening. On a busy computer a single frame can take most of a second. */
async function settled(){for(let i=0,quiet=0;i<90;i++){quiet=await idle(300)?0:quiet+1;if(quiet===4)return;}assert.fail('the picture never comes to rest');}
/** A plan without a cover picture gets one two and a half seconds after it has opened, and that draws too. */
async function covered(){await page.waitForTimeout(3200);await settled();}
/** Wait until the shaders of the other rooms are ready too. */
async function prepared(){for(let i=0,quiet=0,last=-1;i<120&&quiet<8;i++){const n=await count('shaders');quiet=n===last?quiet+1:0;last=n;await page.waitForTimeout(400);}}
async function visit(name){
  const before=await calls();
  await page.locator('#viewpoint').selectOption({label:name});
  for(let i=0;i<100&&await calls()===before;i++)await page.waitForTimeout(50);
  await settled();
}
/** Hold keys and measure the frames in between. */
async function hold(keys,ms){
  await page.locator('.scene').focus();
  await page.evaluate(()=>{const times=window.__times=[];(function next(t){if(window.__times!==times)return;if(t)times.push(t);requestAnimationFrame(next);})();});
  const before=await calls();
  for(const k of keys)await page.keyboard.down(k);
  await page.waitForTimeout(ms);
  const times=await page.evaluate(()=>{const t=window.__times;window.__times=undefined;return t;}),work=await calls()-before;
  for(const k of keys)await page.keyboard.up(k);
  const gaps=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
  return {fps:1000*gaps.length/gaps.reduce((a,b)=>a+b,0),slow:gaps[Math.floor(gaps.length*.95)],calls:work/gaps.length};
}
const pose=()=>page.getByTestId('pose').textContent();
/** On a busy computer the frames become smaller, and then the pictures at rest are not quite as sharp either. Only the development server tells. */
const sharp=()=>page.evaluate(()=>(globalThis.tour?.studio.pace.share??0)>.6);
/** Two pictures of the same view. Something missing, or a trace of a walk, changes far more than a smaller size does. */
async function same(a,b,what,limit=.002){
  const difference=await changed(a,b),most=await sharp()?limit:.04;
  assert.ok(difference<most,`${(100*difference).toFixed(2)}% of the picture differ ${what}`);
}
/** A switch under the question mark. */
async function setting(name,on){
  await button('Help',false).first().click();
  const box=page.getByRole('checkbox',{name});await box.waitFor();
  const was=await box.isChecked();
  if(on!==undefined&&was!==on){
    await box.click();
    await page.waitForFunction(()=>!document.querySelector('.graphicsProgress'),undefined,{timeout:120000});
  }
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
  return was;
}

try{
  const opened=await load();
  const wind=button('Breeze'),pressed=()=>wind.getAttribute('aria-pressed');
  assert.equal(await pressed(),'false','the first visit starts in still air');
  assert.equal(await wind.isVisible(),true);

  // At rest nothing is drawn at all, so the graphics card can rest too.
  await covered();await visit('Garden');
  assert.equal(await idle(),0,'drawing goes on although nothing moves');
  const still=await shot('motion-still');
  await wind.click();assert.equal(await pressed(),'true');
  await page.waitForTimeout(900);
  assert.ok(await idle()>50,'the breeze does not move anything');
  assert.ok(await changed(still,await shot('motion-breeze'))>.01,'the leaves stand still in the wind');
  await page.reload();await page.locator('main[data-ready=yes]').waitFor({timeout:240000});
  assert.equal(await pressed(),'true','the choice is forgotten');
  await page.waitForTimeout(3200);
  assert.equal(await setting('Breeze',false),true,'the switch under the question mark says something else');
  assert.equal(await pressed(),'false');
  await visit('Garden');assert.equal(await idle(),0,'the breeze goes on after it is turned off');

  // A change at rest is drawn in full detail too. Going there and back must end in the very same picture.
  const noon=await shot('motion-noon');
  for(const light of ['Golden hour','Daylight']){
    const before=await calls();
    await button(light).click();await settled();
    assert.ok(await calls()-before>1000,`${light}: the picture is not finished`);
  }
  await same(noon,await shot('motion-daylight'),'after another light and back');

  // Fast rendering draws fewer pixels and fewer leaves, and going back brings everything back.
  const work=async()=>{const {width,height}=await page.locator('.scene').evaluate(c=>({width:c.width,height:c.height}));return width*height;};
  await page.setViewportSize({width:1900,height:1060});await settled();
  const pixels=await work();
  await setting('Fast rendering',true);await settled();
  assert.equal(await page.locator('main.app').getAttribute('data-quality'),'fast');
  assert.ok(await work()<=1.12e6&&await work()<pixels*.8,`Fast rendering draws ${await work()} of ${pixels} pixels`);
  assert.equal(await idle(),0,'drawing goes on in Fast rendering');
  await setting('Fast rendering',false);await settled();
  assert.equal(await work(),pixels);
  await page.setViewportSize({width:1440,height:860});await settled();
  await same(noon,await shot('motion-standard-again'),'after Fast rendering and back');

  // A frame of the walk must stay small enough for any computer: few draw calls, whatever is in view.
  await prepared();
  const rows=[],shaders=await count('shaders');
  for(const [spot,keys] of [['Living space',['ArrowLeft']],['Living space',['KeyW']],['Garden',['KeyW','ArrowLeft']],['Pool',['ArrowRight']],['From the street',['ArrowRight']],['Main bedroom',['ArrowLeft']],['Terrace',['ArrowRight']]]){
    await visit(spot);
    const before=await pose(),r=await hold(keys,1800);
    assert.notEqual(await pose(),before,`${spot}: the visitor does not move`);
    assert.ok(r.calls<220,`${spot}: ${r.calls.toFixed(0)} draw calls per frame`);
    rows.push({spot,keys:keys.join(' + '),'frames/s':+r.fps.toFixed(1),'95% within (ms)':+r.slow.toFixed(1),'draw calls':Math.round(r.calls)});
  }
  console.table(rows);
  if(wanted)for(const r of rows)assert.ok(r['frames/s']>=wanted,`${r.spot}: ${r['frames/s']} frames per second`);
  assert.equal(await count('shaders'),shaders,'a walk has to wait for new shaders');

  // The picture at the end of a walk is the same as one drawn from nothing: no trails and no leftovers.
  for(const [spot,keys] of [['Garden',['ArrowLeft']],['Living space',['KeyD','ArrowRight']],['Landing',['ArrowLeft']]]){
    await visit(spot);await hold(keys,700);await settled();
    const walked=await shot(`motion-walked-${spot.toLowerCase().replaceAll(' ','-')}`),size=page.viewportSize();
    await page.setViewportSize({...size,height:size.height-60});await settled();
    await page.setViewportSize(size);await settled();
    await same(walked,await shot(),`at the end of a walk (${spot})`,.012);
  }

  // Looking around with the mouse.
  await visit('Living space');
  const box=await page.locator('.scene').boundingBox(),x=box.x+box.width/2,y=box.y+box.height*.45,from=await pose();
  await page.mouse.move(x,y);await page.mouse.down();
  for(let i=1;i<=12;i++){await page.mouse.move(x+i*14,y);await page.waitForTimeout(16);}
  await page.mouse.up();
  assert.notEqual(await pose(),from,'dragging does not turn the view');
  await settled();
  assert.deepEqual(problems,[]);
  console.log(`Passed: opened in ${(opened/1000).toFixed(1)} s, breeze switch, nothing drawn at rest, small frames on the move, no traces of a walk, Fast rendering, mouse look.`);
}finally{await browser.close();}
