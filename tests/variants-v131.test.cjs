const {test,expect}=require('@playwright/test');
const {N,O,R,xml,rss,library}=require('./search-v121.helpers.cjs');
const title='こうやって頭のなかを言語化する。';
function fixtureISBN(i){
 const digits='978000000'+String(i).padStart(3,'0');
 return digits+(10-[...digits].reduce((sum,n,j)=>sum+Number(n)*(j%2?3:1),0)%10)%10;
}
const book=(i,title,author='試験用著者')=>({id:i,title,author,isbn:fixtureISBN(i)});
const target={...book(1,title,'荒木俊哉'),isbn:'9784569858227'};
const queries=['こうやって頭の中','こうやって頭の中を言語化する','言語化する','こうやって頭のなか'];
async function setup(page,respond,{legacy=false}={}){
 const calls=[];
 await page.route('https://**/*',r=>r.abort());
 await page.route(O,r=>r.fulfill({json:{docs:[],numFound:0}}));
 await page.route(R,r=>r.fulfill({contentType:'application/xml',body:rss()}));
 await page.route(N,async r=>{
  const cql=new URL(r.request().url()).searchParams.get('query');
  calls.push(cql);const rows=respond(cql);
  if(rows===429)return r.fulfill({status:429,headers:{'retry-after':'60'}});
  if(rows===null)return;
  return r.fulfill({contentType:'application/xml',body:xml(rows)});
 });
 await page.goto(legacy?'/index-v13.html':'/index-v131.html');
 return calls;
}
async function search(page,query){
 await page.locator('#open-search').click();
 await page.locator('#query').fill(query);
 await page.locator('#search-form button[type=submit]').click();
}
const done=page=>expect(page.locator('#cancel-search')).toBeHidden({timeout:20500});
const results=page=>page.locator('#results .result');
const text=(cql,value)=>cql.includes('"'+value+'"');

test('v13 reproduces all three reported searches against the same catalogue',async({page})=>{
 const calls=await setup(page,cql=>text(cql,'言語化する')?[target,book(2,'毎日を言語化する')]:[],{legacy:true});
 for(const [index,query] of queries.slice(0,3).entries()){
  await search(page,query);await done(page);
  await expect(results(page)).toHaveCount(index===2?2:0);
  if(index===2)await expect(results(page)).toContainText([/言語化する/,/言語化する/]);
  await page.locator('#close-search').click();
 }
 expect(calls.some(cql=>text(cql,queries[0]))).toBe(true);
 expect(calls.some(cql=>text(cql,queries[1]))).toBe(true);
});

for(const query of queries)test('finds the verified edition from '+query,async({page})=>{
 const distractor=book(2,'言語化するための文章入門','別の著者');
 const calls=await setup(page,cql=>{
  if(text(cql,'こうやって頭のなか'))return [target];
  if(text(cql,'言語化する'))return [distractor,target];
  return [];
 });
 await search(page,query);
 const first=query===queries[2]?results(page).filter({hasText:target.isbn}):results(page).first();
 await expect(first).toContainText(target.isbn,{timeout:17000});
 await expect(first).toContainText(title);
 await expect(first).toContainText(target.author);
 await done(page);
 expect(await page.evaluate(()=>metadataRequests)).toBeLessThanOrEqual(10);
 expect(calls.length).toBeLessThanOrEqual(4);
 if(query===queries[1]){
  expect(calls.findIndex(cql=>text(cql,'言語化する'))).toBeGreaterThan(0);
  await expect(results(page)).toHaveCount(1);
  await first.getByRole('checkbox').check();
  await page.locator('#register').click();
  await page.reload();
  expect(await page.evaluate(()=>hondanaV12Local.read().books.map(b=>({title:b.title,author:b.author,isbns:b.isbns})))).toEqual([{title,author:target.author,isbns:[target.isbn]}]);
 }
});

const different=[
 {title:'引っ越し大名三千里',query:'引越大名三千里',lookup:'引っ越し大名三千里'},
 {title:'コンビニ人間',query:'こんびに人間',lookup:'コンビニ人間'},
 {title:'嫌われた監督 落合博満は中日をどう変えたのか',query:'嫌れた監督 落合博満は中日をどう変えたのか',lookup:'落合博満'},
 {title:'世界のエリートはなぜ「美意識」を鍛えるのか？',query:'美意識 世界のエリート',terms:['世界のエリート','美意識']},
 {title:'ファクトフルネス',query:'ﾌｧｸﾄﾌﾙ',lookup:'ファクトフル'},
 {title:'独学大全',query:'独学',lookup:'独学'},
];
for(const [i,entry] of different.entries())test('general title recovery: '+entry.title,async({page})=>{
 const expected=book(10+i,entry.title);
 const calls=await setup(page,cql=>{
  if(entry.terms)return entry.terms.every(t=>text(cql,t))?[expected]:[];
  return text(cql,entry.lookup)?[expected]:[];
 });
 await search(page,entry.query);await done(page);
 await expect(results(page).first()).toContainText(expected.isbn);
 expect(calls[0]).toContain(entry.query.normalize('NFKC'));
});

test('exact results outrank near titles, and different ISBNs stay distinct',async({page})=>{
 const a=book(31,'取り扱い説明書を読む'),b=book(32,'取扱い説明書を読む','別の著者');
 await setup(page,()=>[a,b]);
 await page.route(O,r=>r.fulfill({json:{numFound:1,docs:[library(b.title,b.isbn)]}}));
 await search(page,b.title);await done(page);
 await expect(results(page)).toHaveCount(2);
 await expect(results(page).first()).toContainText(b.isbn);
});

test('429 suppresses variants and OpenSearch for the same service',async({page})=>{
 const calls=await setup(page,()=>429);
 let rssCalls=0;await page.route(R,r=>{rssCalls++;return r.fulfill({contentType:'application/xml',body:rss()})});
 await search(page,queries[1]);await done(page);
 expect(calls).toHaveLength(1);
 expect(rssCalls).toBe(0);
 await expect(page.locator('#query')).toHaveValue(queries[1]);
 await expect(page.locator('#search-dialog')).not.toContainText('429');
});

test('variant cancellation preserves input and prevents late results',async({page})=>{
 const calls=await setup(page,cql=>text(cql,'こうやって頭のなかを言語化する')?null:[]);
 await search(page,queries[1]);
 await expect.poll(()=>calls.length).toBeGreaterThan(1);
 await page.locator('#cancel-search').click();
 await done(page);
 await expect(results(page)).toHaveCount(0);
 await expect(page.locator('#query')).toHaveValue(queries[1]);
 await expect(page.locator('#search-message')).toHaveText('検索を中止しました');
});

test('stalls retain the shared deadline and request ceiling',async({page})=>{
 const calls=await setup(page,()=>null);
 await page.route(O,()=>{});await page.route(R,()=>{});
 await page.clock.install();
 const waiting=page.waitForRequest(N);
 await search(page,queries[1]);await waiting;
 await page.clock.runFor(18100);await done(page);
 expect(calls).toHaveLength(1);
 expect(await page.evaluate(()=>metadataRequests)).toBeLessThanOrEqual(10);
 await expect(page.locator('#search-message')).toContainText('現在検索できません');
});

test('matching ISBN from two providers preserves the selected card',async({page})=>{
 let release;
 const pending=new Promise(resolve=>release=resolve);
 await setup(page,()=>[]);
 await page.route(N,async route=>{
  await pending;
  await route.fulfill({contentType:'application/xml',body:xml([target])});
 });
 await page.route(O,route=>route.fulfill({json:{numFound:1,docs:[library(title,target.isbn)]}}));
 try{
  await search(page,queries[3]);
  await expect(results(page)).toHaveCount(1);
  await results(page).first().getByRole('checkbox').check();
 }finally{release()}
 await done(page);
 await expect(results(page)).toHaveCount(1);
 await expect(results(page).first().getByRole('checkbox')).toBeChecked();
 expect(await page.evaluate(()=>[...results.values()][0].confirmedSources)).toContain('ndl');
});

test('the shared network budget rejects a request beyond ten even during recovery',async({page})=>{
 const calls=await setup(page,()=>[]);
 await page.evaluate(()=>{
  const controller=new AbortController();
  metadataContexts.set(controller.signal,{force:true,current:()=>true});
  metadataRequests=9;
  globalThis.budgetCheck=(async()=>{
   const url=new URL('https://ndlsearch.ndl.go.jp/api/sru?query=test');
   await fetchJSON('ndl',url,controller.signal);
   try{await fetchJSON('ndl',url,controller.signal)}catch(error){return error.message}
   return '';
  })();
 });
 expect(await page.evaluate(()=>globalThis.budgetCheck)).toContain('10回');
 expect(calls).toHaveLength(1);
 expect(await page.evaluate(()=>metadataRequests)).toBe(10);
});
