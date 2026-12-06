const {test,expect}=require('@playwright/test');
const {N,R,O,B,ISBN,TITLE,xml,rss,library,openbd}=require('./search-v121.helpers.cjs');

const version=process.env.HONDANA_REGRESSION_VERSION||'v122';
const KEY='minna-no-hondana.'+version,OLD='minna-no-hondana.'+({v131:'v13',v13:'v122'}[version]||'v121');
const dialog=page=>page.locator('#search-dialog');
const cards=page=>page.locator('.result');
const status=page=>page.locator('#search-message');
const technical=/NDL|openBD|Open Library|Google Books|429|CORS|API|タイムアウト|診断|提供元|検索元|クエリ回数|確認済みカタログ|18秒/;

test.beforeEach(async({page})=>{
 await page.route('https://**/*',r=>r.abort());
 await page.route(N,r=>r.fulfill({contentType:'application/xml',body:xml()}));
 await page.route(R,r=>r.fulfill({contentType:'application/xml',body:rss()}));
 await page.route(O,r=>r.fulfill({json:{numFound:0,docs:[]}}));
 await page.route(B,r=>r.fulfill({json:[]}));
 await page.goto('/index-'+version+'.html');
});

async function begin(page,term='エッセンシャル思考'){
 if(!await dialog(page).evaluate(e=>e.open))await page.locator('#open-search').click();
 await page.locator('#query').fill(term);
 await page.locator('#search-form button[type=submit]').click();
}
async function done(page){await expect(page.locator('#cancel-search')).toBeHidden({timeout:20000})}
async function noDiagnostics(page){
 // The only exception is a credit on an actual image. Inspect text even in closed controls.
 const text=await dialog(page).evaluate(e=>{
  const clone=e.cloneNode(true);clone.querySelectorAll('.cover-credit').forEach(credit=>credit.remove());
  return clone.textContent;
 });
 expect(text).not.toMatch(technical);
 await expect(dialog(page).locator('textarea,#provider,#search-providers')).toHaveCount(0);
}
function gate(){let release;const promise=new Promise(resolve=>release=resolve);return {promise,release}}
function ndl(page,rows,total=rows.length){return page.route(N,r=>r.fulfill({contentType:'application/xml',body:xml(rows,total)}))}
function isbn(i){
 const digits='978000000'+String(i).padStart(3,'0');
 const sum=[...digits].reduce((a,n,j)=>a+Number(n)*(j%2?3:1),0);
 return digits+(10-sum%10)%10;
}
function row(i,title){return {id:i+1,title,author:'テスト著者',isbn:isbn(i)}}

test('one result is in the first viewport even before the slow provider finishes',async({page},info)=>{
 if(info.project.name==='iphone-webkit')await page.setViewportSize({width:390,height:664});
 const pending=gate();
 await page.route(N,async r=>{await pending.promise;await r.fulfill({status:429,headers:{'retry-after':'60'}})});
 await page.route(B,r=>r.fulfill({json:openbd()}));
 try{
  await begin(page);
  await expect(status(page)).toHaveText('1冊見つかりました');
  await expect(page.locator('#cancel-search')).toBeVisible();
  const first=cards(page).first();
  await expect(first).toContainText(TITLE);
  await expect(first).toContainText('Greg McKeown');
  const geometry=await first.evaluate(card=>{
   const area=document.querySelector('.search-scroll'),bounds=area.getBoundingClientRect(),footer=document.querySelector('.register').getBoundingClientRect();
   const parts=['.cover','strong','input'].map(selector=>card.querySelector(selector).getBoundingClientRect());
   return {scroll:area.scrollTop,visible:parts.every(r=>r.top>=bounds.top&&r.bottom<=Math.min(bounds.bottom,footer.top,innerHeight)&&r.left>=0&&r.right<=innerWidth),footer:footer.bottom<=innerHeight};
  });
  expect(geometry).toEqual({scroll:0,visible:true,footer:true});
  await noDiagnostics(page);
  if(info.project.name==='iphone-webkit'){
   const png=await page.screenshot();
   await info.attach('iphone-390-first-result',{body:png,contentType:'image/png'});
   if(process.env.HONDANA_V122_SCREENSHOT){
    await require('node:fs/promises').writeFile(process.env.HONDANA_V122_SCREENSHOT,png);
   }
  }
  await first.getByRole('checkbox').check();
 }finally{pending.release()}
 await done(page);
 await expect(status(page)).toHaveText('1冊見つかりました');
 await expect(cards(page).first().getByRole('checkbox')).toBeChecked();
 await noDiagnostics(page);
});

test('successful empty responses show a keyword or ISBN hint',async({page})=>{
 await begin(page,'該当なしの検索語');
 await done(page);
 await expect(status(page)).toHaveText('本が見つかりませんでした。別のキーワードやISBNでお試しください');
 await expect(cards(page)).toHaveCount(0);
 await expect(page.locator('#retry-search')).toBeHidden();
 await noDiagnostics(page);
});

test('all providers failing show a generic retry and retain the query',async({page})=>{
 for(const url of [N,R,O])await page.route(url,r=>r.abort());
 await begin(page,'未収録テスト');
 await done(page);
 await expect(status(page)).toHaveText('現在検索できません。もう一度お試しください');
 await expect(page.locator('#retry-search')).toBeVisible();
 await expect(page.locator('#query')).toHaveValue('未収録テスト');
 await noDiagnostics(page);
 await ndl(page,[row(1,'未収録テスト')]);
 await page.locator('#retry-search').click();
 await done(page);
 await expect(status(page)).toHaveText('1冊見つかりました');
});

test('loading and the NDL deadline leave an independent result selectable',async({page})=>{
 const term='別の検索タイトル';
 await page.route(N,()=>{});
 await page.route(O,r=>r.fulfill({json:{numFound:1,docs:[library(term,isbn(2))]}}));
 await page.clock.install();
 await begin(page,term);
 await expect(status(page)).toHaveText('本を探しています…');
 await page.clock.runFor(1300);
 await expect(cards(page)).toHaveCount(1);
 await cards(page).first().getByRole('checkbox').check();
 await page.clock.runFor(12000);
 await done(page);
 await expect(status(page)).toHaveText('1冊見つかりました');
 await expect(cards(page).first().getByRole('checkbox')).toBeChecked();
 expect(await page.evaluate(()=>diagnosticEvents.some(e=>e.provider==='ndl'&&e.result==='search-failed'))).toBe(true);
 await noDiagnostics(page);
});

test('additional results keep the visible card anchored and selected',async({page})=>{
 const term='スクロール';
 const pending=gate();
 const rows=Array.from({length:18},(_,i)=>row(i+1,'巻 '+String(i+1).padStart(2,'0')+' の'+term));
 await ndl(page,rows);
 await page.route(O,async r=>{await pending.promise;await r.fulfill({json:{numFound:1,docs:[library(term,isbn(30))]}})});
 try{
  await begin(page,term);
  await expect(cards(page)).toHaveCount(18);
  const anchor=cards(page).nth(8);
  const id=await anchor.getAttribute('data-book-id');
  await anchor.getByRole('checkbox').check();
  const card=page.locator('[data-book-id='+JSON.stringify(id)+']');
  const measure=()=>card.evaluate(e=>e.getBoundingClientRect().top-document.querySelector('.search-scroll').getBoundingClientRect().top);
  const before=await measure();
  expect(await page.locator('.search-scroll').evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
  pending.release();
  await done(page);
  await expect(status(page)).toHaveText('19冊見つかりました');
  await expect(cards(page).first()).toContainText(term);
  expect(Math.abs(await measure()-before)).toBeLessThanOrEqual(2);
  await expect(card.getByRole('checkbox')).toBeChecked();
  await expect(page.locator('#register')).toBeInViewport({ratio:1});
  await noDiagnostics(page);
 }finally{pending.release()}
});

test('long titles fit, multiple selections register, and previous editions are marked registered',async({page})=>{
 const term='長い書名';
 await ndl(page,[row(1,term+'字'.repeat(140)),row(2,term+' 続編')]);
 await begin(page,term);
 await done(page);
 await expect(status(page)).toHaveText('2冊見つかりました');
 expect(await dialog(page).evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 for(const input of await cards(page).getByRole('checkbox').all())await input.check();
 await page.locator('#register').click();
 await expect(dialog(page)).toBeHidden();
 await page.reload();
 await begin(page,term);
 await done(page);
 await expect(cards(page).getByText('登録済み',{exact:true})).toHaveCount(2);
 for(const input of await cards(page).getByRole('checkbox').all())await expect(input).toBeDisabled();
 await expect(page.locator('#register')).toBeDisabled();
 await noDiagnostics(page);
});

test('ISBN controls are optional and provider controls are absent',async({page})=>{
 await page.locator('#open-search').click();
 await expect(page.locator('#search-kind')).toBeHidden();
 await page.getByText('検索条件',{exact:true}).click();
 await page.locator('#search-kind').selectOption('isbn');
 await begin(page,'不正な入力');
 await expect(status(page)).toContainText('有効なISBN');
 await page.route(B,r=>r.fulfill({json:openbd()}));
 await begin(page,ISBN);
 await expect(cards(page).first()).toContainText(ISBN);
 await done(page);
 await noDiagnostics(page);
});

test('previous version data migrate with private fields, backup schema and old key preserved',async({page})=>{
 const original=await page.evaluate(OLD=>{
  const b={id:'old',title:'引き継ぐ本',author:'著者',type:'read',languages:['jpn'],isbns:[],image:'',favorite:true};
  const book=withReading(b,0);
  const canvas=document.createElement('canvas');canvas.width=24;canvas.height=32;
  const dataUrl=canvas.toDataURL('image/jpeg');
  book.reading.coverOverride={kind:'device',bookId:'old',mime:'image/jpeg',dataUrl,bytes:atob(dataUrl.split(',')[1]).length,width:24,height:32,updatedAt:'2026-11-25T00:00:00Z'};
  book.reading.review.text='PRIVATE_NOTE';
  book.reading.recommendedTagIds=['growth'];
  const data={version:12,books:[book],settings:{sort:'manual'},manualOrder:{read:['old'],want:[]},sharing:{profile:{nickname:'読書家',bio:'',approved:true},books:{old:{visible:true,tagIds:['growth']}}}};
  const text=JSON.stringify(data);localStorage.setItem(OLD,text);return text;
 },OLD);
 await page.reload();
 expect(await page.evaluate(()=>hondanaV12Local.read())).toEqual(JSON.parse(original));
 const backup=await page.evaluate(()=>hondanaV12Local.backup());
 expect(JSON.parse(backup).schemaVersion).toBe(6);
 await page.locator('.book').click();
 await expect(page.locator('#book-note')).toHaveValue('PRIVATE_NOTE');
 await page.locator('#book-note').fill('UPDATED');
 await page.locator('#save-detail').click();
 expect(await page.evaluate(key=>localStorage.getItem(key),OLD)).toBe(original);
 expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).books[0].reading.review.text,KEY)).toBe('UPDATED');
});

test('verified cover retains its credit and a failed image retains the text cover',async({page})=>{
 const imageURL='https://example.test/cover.jpg';
 const encoded=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=24;canvas.height=32;
  return canvas.toDataURL('image/jpeg').split(',')[1];
 });
 await page.route(imageURL,r=>r.fulfill({contentType:'image/jpeg',body:Buffer.from(encoded,'base64')}));
 const response=openbd();response[0].summary.cover=imageURL;
 await page.route(B,r=>r.fulfill({json:response}));
 await begin(page);
 const cover=cards(page).first().locator('.cover');
 await expect(cover.locator('img')).toBeVisible();
 await expect(cards(page).first().getByRole('link',{name:'表紙：openBD'})).toHaveAttribute('href','https://openbd.jp/');
 await noDiagnostics(page);
 await page.unroute(imageURL);
 await page.reload();
 await begin(page);
 await expect(cover.locator('img')).toHaveCount(0);
 await expect(cover).toContainText('エッセンシャル思考');
 await expect(cards(page).first().getByRole('checkbox')).toBeEnabled();
});
