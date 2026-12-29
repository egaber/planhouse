// The whole way in a real browser: two people, their plans, reading drawings, 3D, files, a phone.
//   npm run build && npm run test:browser           the build in dist, under a sub-path as on GitHub Pages
//   node tests/browser.mjs https://…/planhouse/     a published copy
//   DRAWINGS="a.jpg;b.pdf" SHOTS=folder             other drawings, and pictures of every step
import assert from 'node:assert/strict';
import { createReadStream,existsSync,mkdirSync,readFileSync,statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname,join,normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const dist=fileURLToPath(new URL('../dist/',import.meta.url)),shots=process.env.SHOTS,drawings=process.env.DRAWINGS?.split(';').filter(Boolean)??[];
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.wasm':'application/wasm'};
let address=process.argv[2],server;
if(!address){
  assert.ok(existsSync(join(dist,'index.html')),'There is no build yet. Run `npm run build` first.');
  server=createServer((q,a)=>{
    const {pathname}=new URL(q.url,'http://x'),file=join(dist,normalize(decodeURIComponent(pathname.replace(/^\/planhouse\/?/,''))||'index.html'));
    if(!pathname.startsWith('/planhouse/')||!file.startsWith(normalize(dist))||!existsSync(file)||!statSync(file).isFile()){a.writeHead(404).end();return;}
    a.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream','Content-Length':statSync(file).size});createReadStream(file).pipe(a);
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  address=`http://127.0.0.1:${server.address().port}/planhouse/`;
}
const origin=new URL(address).origin,browser=await chromium.launch({headless:true,args:['--enable-gpu','--enable-webgl','--ignore-gpu-blocklist',...process.platform==='win32'?['--use-angle=d3d11']:[]]});
const context=await browser.newContext({viewport:{width:1366,height:820},acceptDownloads:true}),page=await context.newPage(),problems=[],elsewhere=new Set();
context.on('request',r=>{const u=new URL(r.url());if(/^https?:$/.test(u.protocol)&&u.origin!==origin)elsewhere.add(u.origin);});
page.on('pageerror',e=>problems.push(`${e.message}\n${e.stack?.split('\n').slice(0,4).join('\n')}`));
page.on('console',m=>{if(m.type()==='error')problems.push(m.text().slice(0,400));});

let count=0;
async function step(name,run){
  const t=Date.now();
  try{await run();}
  catch(e){
    const picture=join(shots??tmpdir(),'planhouse-failed.png');
    await page.screenshot({path:picture}).catch(()=>{});
    console.log(`✖ ${name}\n  ${e.stack?.split('\n').slice(0,6).join('\n  ')}\n  ${problems.join('\n  ')}\n  See ${picture}`);
    await browser.close();server?.close();process.exit(1);
  }
  if(shots){mkdirSync(shots,{recursive:true});await page.waitForTimeout(400);await page.screenshot({path:join(shots,`${String(count).padStart(2,'0')}.png`)});}
  count++;console.log(`✔ ${name} (${((Date.now()-t)/1000).toFixed(1)} s)`);
}
const button=name=>page.getByRole('button',{name}),cards=()=>page.locator('.ph-card h2').allInnerTexts(),inside=()=>page.waitForSelector('main.app[data-ready=yes]',{timeout:240000});
const list=()=>page.waitForFunction(()=>document.querySelector('.ph-welcome,.ph-card h2 button'),undefined,{timeout:60000});
async function signUp(name,email,password){
  await page.waitForSelector('#ph-form',{timeout:120000});
  const tab=page.getByRole('tab',{name:'Create account'});
  if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
  await page.getByLabel('Name',{exact:true}).fill(name);await page.getByLabel('E-mail').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);
  await page.locator('#ph-form button[type=submit]').click();
  await page.waitForSelector('.ph-code',{timeout:60000});
  const code=await page.locator('.ph-code').innerText();
  await page.locator('.ph-recovery input[type=checkbox]').check();
  await button(/Continue to my plans/).click();
  await list();
  return code.replace(/\s+/g,'-');
}
async function signIn(email,password){
  await page.waitForSelector('#ph-form',{timeout:60000});
  const tab=page.getByRole('tab',{name:'Sign in'});
  if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
  await page.getByLabel('E-mail').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);
  await page.locator('#ph-form button[type=submit]').click();
}
async function signOut(){
  await button('Your account').click();
  await page.getByRole('menuitem',{name:'Sign out'}).click();
  await page.waitForSelector('#ph-form',{timeout:60000});
}
/** How much there is to see in the 3D picture: the spread of its brightness. */
async function spread(){
  const box=await page.locator('main.app canvas').first().boundingBox(),picture=await page.screenshot({clip:{x:box.x+box.width*.2,y:box.y+box.height*.2,width:box.width*.5,height:box.height*.5}});
  return page.evaluate(async data=>{
    const b=await createImageBitmap(await (await fetch(data)).blob()),c=new OffscreenCanvas(b.width,b.height).getContext('2d');
    c.drawImage(b,0,0);
    const p=c.getImageData(0,0,b.width,b.height).data,v=[];
    for(let i=0;i<p.length;i+=404)v.push(p[i]*.3+p[i+1]*.6+p[i+2]*.1);
    const m=v.reduce((a,q)=>a+q,0)/v.length;
    return Math.sqrt(v.reduce((a,q)=>a+(q-m)**2,0)/v.length);
  },`data:image/png;base64,${picture.toString('base64')}`);
}

const ana=['Ana','ana@example.com','a blue door and seven stairs'],ben=['Ben','ben@example.com','two cats under the olive tree'];
let code='',file='',anasPlan='';
await step('the sign-in page opens',async()=>{await page.goto(address,{timeout:120000});await page.waitForSelector('#ph-form',{timeout:120000});assert.match(await page.title(),/Planhouse/);});
await step('a weak password is refused, a good one makes an account',async()=>{
  const tab=page.getByRole('tab',{name:'Create account'});
  if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
  await page.getByLabel('Name',{exact:true}).fill('Ana');await page.getByLabel('E-mail').fill(ana[1]);await page.getByLabel('Password',{exact:true}).fill('1234');
  await page.locator('#ph-form button[type=submit]').click();
  await page.waitForSelector('#ph-form [aria-invalid=true]');
  code=await signUp(...ana);
  assert.match(code,/^[A-Z0-9]{4,}(-[A-Z0-9]{4,})+$/);assert.deepEqual(await cards(),[]);
});
await step('drawings are read',async()=>{
  await button('New plan').first().click();
  await page.waitForSelector('.ph-dropzone',{timeout:60000});
  if(drawings.length)await page.locator('input[type=file]').setInputFiles(drawings);else await button('Try it with example drawings').click();
  await page.waitForSelector('.ph-floor',{timeout:60000});
  await page.waitForFunction(()=>document.querySelector('.ph-floor')&&!document.querySelector('.ph-floor[data-state=waiting],.ph-floor[data-state=reading]'),undefined,{timeout:600000});
  const read=await page.locator('.ph-floor .ph-size b').allInnerTexts();
  console.log('  ',read.join(' | '));
  if(drawings.length)return;
  assert.equal(read.length,2);assert.equal(await page.getByLabel('Name of the house').inputValue(),'Example house');
  for(const t of read){const [w,h]=t.match(/[\d.]+/g).map(Number);assert.ok(Math.abs(w-12.46)<.12&&Math.abs(h-9.86)<.12,t);}
  assert.deepEqual((await page.locator('.ph-floor select').evaluateAll(l=>l.map(s=>+s.value))).sort(),[0,1]);
});
const planName='בית הגפן';
await step('the house is built in 3D',async()=>{
  await page.getByLabel('Name of the house').fill(planName);
  await button(/Build the house/).click();
  await inside();await page.waitForTimeout(1500);
  anasPlan=/#\/plan\/([\w-]+)/.exec(page.url())[1];
  assert.ok(await spread()>12,'the picture is empty');
  const close=page.locator('.advice').getByRole('button',{name:/Close|Dismiss/});
  if(await close.count())await close.first().click();
});
await step('one can look at it from all sides and change it',async()=>{
  for(const mode of ['Exterior','Cutaway','Walk']){await button(mode).first().click();await page.waitForTimeout(1200);assert.ok(await spread()>8,mode);}
  await page.locator('.studioShelf').getByRole('button',{name:'Stairs'}).click();
  await page.getByRole('button',{name:'Glass',exact:true}).first().click();
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>/^Undo/.test(b.getAttribute('aria-label')??b.title)&&!b.disabled),undefined,{timeout:20000});
  await page.keyboard.press('Control+z');
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>/^Redo/.test(b.getAttribute('aria-label')??b.title)&&!b.disabled),undefined,{timeout:20000});
  await page.keyboard.press('Control+y');await page.keyboard.press('Control+s');
  await page.waitForFunction(()=>/Saved/.test(document.querySelector('.saveState')?.textContent??''),undefined,{timeout:20000});
});
await step('it is still there after a reload',async()=>{
  await page.reload();await inside();
  await page.locator('.studioShelf').getByRole('button',{name:'Stairs'}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('button[aria-pressed=true],button.on,[aria-checked=true]')].some(b=>b.textContent.trim()==='Glass'),undefined,{timeout:20000});
  await page.getByTitle('Back to my plans').click();await list();
  assert.deepEqual(await cards(),[planName]);
});
await step('it can be saved as a file',async()=>{
  await page.locator('.ph-card [aria-haspopup=menu]').first().click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('menuitem',{name:'Export'}).click()]);
  file=join(tmpdir(),download.suggestedFilename());await download.saveAs(file);
  assert.match(file,/\.planhouse\.json$/);assert.ok(readFileSync(file,'utf8').includes('floors'));
});
await step('what is stored cannot be read without the password',async()=>{
  await signOut();
  const raw=await page.evaluate(async()=>{
    const text=[JSON.stringify({...localStorage}),JSON.stringify({...sessionStorage})],show=v=>v instanceof ArrayBuffer?new TextDecoder('latin1').decode(v):ArrayBuffer.isView(v)?new TextDecoder('latin1').decode(new Uint8Array(v.buffer,v.byteOffset,v.byteLength)):v&&typeof v==='object'?Object.entries(v).map(([k,q])=>k+':'+show(q)).join():String(v);
    for(const {name} of await indexedDB.databases()){
      const db=await new Promise((ok,no)=>{const r=indexedDB.open(name);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
      for(const store of db.objectStoreNames)text.push(await new Promise((ok,no)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>ok(show(r.result));r.onerror=()=>no(r.error);}));
      db.close();
    }
    return text.join('\n');
  });
  assert.ok(raw.length>10000,'nothing was stored');
  for(const word of [planName,'Living room','"floors"','openings',ana[2]])assert.ok(!raw.includes(word),`“${word}” can be read`);
});
await step('somebody else does not see it',async()=>{
  await signUp(...ben);
  assert.deepEqual(await cards(),[]);
  // Not even with its address.
  await page.goto(`${address}#/plan/${anasPlan}`);await page.waitForSelector('.ph-stop',{timeout:60000});assert.match(await page.locator('.ph-stop').innerText(),/not in your account/);
  assert.ok(problems.length&&problems.every(p=>/did not open/.test(p)));problems.length=0;
  await page.goto(address);await list();
});
await step('but can open the file that was given to him',async()=>{
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForSelector('.ph-card h2 button',{timeout:60000});assert.deepEqual(await cards(),[planName]);
  await page.locator('.ph-card h2 button').first().click();await inside();
  await page.getByTitle('Back to my plans').click();await list();
});
await step('a wrong password does not help, the right one does',async()=>{
  await signOut();await signIn(ana[1],'a blue door and eight stairs');
  await page.waitForSelector('#ph-form [aria-invalid=true],.ph-alert',{timeout:60000});
  await signIn(ana[1],ana[2]);await list();assert.deepEqual(await cards(),[planName]);
});
await step('a forgotten password is replaced with the recovery code',async()=>{
  await signOut();
  await button('Forgot your password?').click();
  await page.getByLabel('E-mail').fill(ana[1]);await page.getByLabel(/Recovery code/).fill(code);await page.getByLabel('New password').fill('nine lemons on the roof');
  await page.locator('#ph-form button[type=submit]').click();
  await page.waitForSelector('.ph-code',{timeout:60000});await page.locator('.ph-recovery input[type=checkbox]').check();await button(/Continue to my plans|Done/).click();
  await list();assert.deepEqual(await cards(),[planName]);
});
await step('it works on a phone and in the dark',async()=>{
  await page.setViewportSize({width:390,height:844});await page.emulateMedia({colorScheme:'dark'});
  const wide=()=>page.evaluate(()=>document.documentElement.scrollWidth);
  assert.ok(await wide()<=391,`the list is ${await wide()} wide`);
  await page.locator('.ph-card h2 button').first().click();await inside();await page.waitForTimeout(1000);
  assert.ok(await wide()<=391,`the studio is ${await wide()} wide`);assert.ok(await spread()>8);
  // Nothing lies on top of the buttons.
  await page.getByRole('button',{name:'Help'}).click();await page.waitForSelector('dialog[open]');await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
  for(const name of ['Styles','Pergola','Kitchen']){
    const tool=page.locator('.studioShelf').getByRole('button',{name});
    // A large catalogue takes the place of the shelf until it is closed.
    if(!await tool.isVisible())await page.locator('.kitchenTitle').getByRole('button',{name:/Close/}).click();
    await tool.click();await page.waitForFunction(n=>document.querySelector('.kitchenTitle h2')?.textContent===n,name,{timeout:20000});
  }
  const panel=await page.locator('.studioPanel,.kitchenPanel').first().boundingBox();
  assert.ok(panel&&panel.x>=-1&&panel.x+panel.width<=391&&panel.y>=0&&panel.y+panel.height<=845,JSON.stringify(panel));
  await page.setViewportSize({width:1366,height:820});await page.emulateMedia({colorScheme:'light'});
  await page.getByTitle('Back to my plans').click();await list();
});
await step('a plan can be deleted, and the account too',async()=>{
  await page.locator('.ph-card [aria-haspopup=menu]').first().click();await page.getByRole('menuitem',{name:'Delete'}).click();
  await page.getByRole('dialog').getByRole('button',{name:/Delete/}).click();await page.waitForSelector('.ph-welcome',{timeout:60000});
  await button('Your account').click();await page.getByRole('menuitem',{name:'Delete account'}).click();
  const box=page.getByRole('dialog');
  await box.getByLabel('Password',{exact:true}).fill('nine lemons on the roof');
  await box.getByLabel('Type DELETE to confirm').fill('DELETE');
  await box.getByRole('button',{name:'Delete my account'}).click();
  await page.waitForSelector('#ph-form',{timeout:60000});await signIn(ana[1],'nine lemons on the roof');
  await page.waitForSelector('#ph-form [aria-invalid=true],.ph-alert',{timeout:60000});
});
await step('nothing went wrong on the way, and nothing was sent anywhere',async()=>{assert.deepEqual(problems,[]);assert.deepEqual([...elsewhere],[]);});
await browser.close();server?.close();
