// Opt-in public book metadata only. No Firebase connection, accounts, or cloud writes.
const {test,expect}=require('@playwright/test'),fs=require('node:fs/promises'),path=require('node:path');
const fsSync=require('node:fs'),os=require('node:os');
const cooldownPath=process.env.HONDANA_LIVE_BOOK_COOLDOWNS||path.join(os.tmpdir(),'hondana-v121-live-cooldowns.json'),observations=new WeakMap();
function cooldowns(){try{return JSON.parse(fsSync.readFileSync(cooldownPath,'utf8'))}catch{return {}}}
function noteCooldown(host,header){const delay=header&&/^\d+$/.test(header)?Number(header)*1000:Date.parse(header||'')-Date.now(),data=cooldowns();data[host]=Math.max(data[host]||0,Date.now()+Math.max(60000,Number.isFinite(delay)?delay:0));fsSync.writeFileSync(cooldownPath,JSON.stringify(data))}
const ORIGIN='https://growth1invest-bot.github.io',PREFIX='/minna-no-hondana/',ISBN='9784761270438';
test.beforeEach(async()=>{expect(process.env.HONDANA_LIVE_BOOK_CHECK).toBe('1');await new Promise(resolve=>setTimeout(resolve,1100))});
for(const scenario of [
 {name:'Japanese title via actual NDL SRU',text:'エッセンシャル思考',kind:'intitle',provider:'ndl',source:'ndl'},
 {name:'exact ISBN via actual openBD',text:ISBN,kind:'isbn',provider:'openbd',source:'openbd'},
 {name:'author via auto, catalog and actual ISBN verification',text:'Greg McKeown',kind:'inauthor',provider:'auto',source:'catalog'},
 {name:'hybrid: simulated NDL SRU stall with actual alternative metadata',text:'エッセンシャル思考',kind:'all',provider:'auto',source:'catalog',stall:true}
])test(scenario.name,async({page},info)=>{
 if(scenario.provider==='ndl')test.skip(process.env.HONDANA_LIVE_SKIP_NDL==='1'||(cooldowns()['ndlsearch.ndl.go.jp']||0)>Date.now(),'NDL Retry-After/cooldown is still active; no network retry');
 const requests=[],responses=[];observations.set(page,{scenario,requests,responses,start:Date.now(),ndlSuppressedAfterObserved429:process.env.HONDANA_LIVE_SKIP_NDL==='1'});page.on('request',r=>requests.push(r.url()));page.on('response',r=>{const u=new URL(r.url());if(r.status()===429)noteCooldown(u.hostname,r.headers()['retry-after']);if(['ndlsearch.ndl.go.jp','openlibrary.org','api.openbd.jp'].includes(u.hostname))responses.push({url:r.url(),status:r.status(),cors:r.headers()['access-control-allow-origin']||null})});
 await page.route('https://**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin===ORIGIN&&u.pathname.startsWith(PREFIX)){
   const name=u.pathname.slice(PREFIX.length);if(!['index-v121.html','firebase-v12-config.mjs','cloud/v12-ui.mjs','cloud/v12-data.mjs','cloud/v12-controller.mjs','cloud/v12-firebase.mjs'].includes(name))return route.abort();
   return route.fulfill({contentType:name.endsWith('.html')?'text/html':'application/javascript',body:await fs.readFile(path.join(__dirname,'..',name))});
  }
  if(u.hostname==='ndlsearch.ndl.go.jp'&&u.pathname==='/api/sru'&&scenario.stall)return;
  if((process.env.HONDANA_LIVE_SKIP_NDL==='1'&&u.hostname==='ndlsearch.ndl.go.jp')||(cooldowns()[u.hostname]||0)>Date.now())return route.abort();
  if(r.method()==='GET'&&((u.hostname==='ndlsearch.ndl.go.jp'&&['/api/sru','/api/opensearch'].includes(u.pathname))||(u.hostname==='openlibrary.org'&&(u.pathname==='/search.json'||/^\/works\/OL\d+W\/editions.json$/.test(u.pathname)))||(u.hostname==='api.openbd.jp'&&u.pathname==='/v1/get')))return route.continue();
  return route.abort();
 });
 await page.goto(ORIGIN+PREFIX+'index-v121.html');await page.locator('#open-search').click();await page.locator('#search-options').evaluate(e=>e.open=true);await page.locator('#provider').selectOption(scenario.provider);await page.locator('#search-kind').selectOption(scenario.kind);await page.locator('#query').fill(scenario.text);
 const start=Date.now();await page.getByRole('button',{name:'検索',exact:true}).click();await expect(page.locator('.result').filter({hasText:ISBN}).first()).toBeVisible({timeout:20000});const firstCandidateMs=Date.now()-start;await expect(page.locator('#cancel-search')).toBeHidden({timeout:22000});
 const evidence=await page.evaluate(()=>({items:[...results.values()].map(b=>({title:b.title,author:b.author,isbns:b.isbns,languages:b.languages,source:b.source,confirmedSources:b.confirmedSources||[]})),providers:document.getElementById('search-providers').textContent,metadataRequests,diagnostics:diagnosticEvents.filter(e=>e.result.startsWith('search-')),localBooks:books.length,oldKey:localStorage.getItem('minna-no-hondana.v12'),newKey:localStorage.getItem('minna-no-hondana.v121')}));
 const item=evidence.items.find(b=>b.isbns.includes(ISBN));expect(item).toBeTruthy();expect(item.source).toBe(scenario.source);expect(item.languages).toContain('jpn');if(scenario.source==='catalog')expect(item.confirmedSources).toContain('openbd');expect(evidence.metadataRequests).toBeLessThanOrEqual(10);expect(evidence.localBooks).toBe(0);expect(evidence.oldKey).toBeNull();expect(evidence.newKey).toBeNull();expect(requests.some(u=>/firestore.googleapis|identitytoolkit.googleapis|firebasejs|books\/v1\/volumes/.test(u))).toBe(false);
 await info.attach('live-book-evidence',{body:JSON.stringify({scenario,...evidence,firstCandidateMs,totalMs:Date.now()-start,responses,note:'Candidate page served at Pages origin; real book metadata except explicitly simulated SRU stall. No actual iPhone Safari or Firebase writes.'},null,2),contentType:'application/json'});
});

test.afterEach(async({page},info)=>{
 const observation=observations.get(page);if(!observation)return;let app={};try{app=await page.evaluate(()=>({items:[...results.values()].map(b=>({title:b.title,author:b.author,isbns:b.isbns,languages:b.languages,source:b.source,confirmedSources:b.confirmedSources||[]})),providers:document.getElementById('search-providers').textContent,metadataRequests}))}catch{}
 await info.attach('live-book-observation',{body:JSON.stringify({...observation,elapsedMs:Date.now()-observation.start,status:info.status,...app},null,2),contentType:'application/json'});
});
