const {expect}=require('@playwright/test');
const N='https://ndlsearch.ndl.go.jp/api/sru?**',R='https://ndlsearch.ndl.go.jp/api/opensearch?**',O='https://openlibrary.org/search.json?**',E='https://openlibrary.org/works/**/editions.json?**',B='https://api.openbd.jp/v1/get?**';
const ISBN='9784761270438',TITLE='エッセンシャル思考 : 最少の時間で成果を最大にする',KEY='minna-no-hondana.v121',OLD='minna-no-hondana.v12';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function xml(rows=[],total=rows.length){return `<s:searchRetrieveResponse xmlns:s="http://www.loc.gov/zing/srw/" xmlns:r="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:n="http://ndl.go.jp/dcndl/terms/" xmlns:d="http://purl.org/dc/terms/" xmlns:c="http://purl.org/dc/elements/1.1/"><s:numberOfRecords>${total}</s:numberOfRecords>${rows.map((b,i)=>`<s:record><s:recordData><r:RDF><n:BibResource r:about="https://ndlsearch.ndl.go.jp/books/R100000002-I${b.id||i}"><d:title>${esc(b.title||TITLE)}</d:title><c:creator>${esc(b.author||'Greg McKeown・高橋璃子')}</c:creator><d:language>${b.language||'jpn'}</d:language><d:identifier r:datatype="http://ndl.go.jp/dcndl/terms/ISBN">${b.isbn||ISBN}</d:identifier></n:BibResource></r:RDF></s:recordData></s:record>`).join('')}</s:searchRetrieveResponse>`}
function rss(rows=[]){return `<rss xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:openSearch="http://a9.com/-/spec/opensearchrss/1.0/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><channel><openSearch:totalResults>${rows.length}</openSearch:totalResults>${rows.map((b,i)=>`<item><title>${esc(b.title||TITLE)}</title><link>https://ndlsearch.ndl.go.jp/books/R100000002-I${b.id||i}</link><dc:creator>${esc(b.author||'Greg McKeown・高橋璃子')}</dc:creator><dc:identifier xsi:type="dcndl:ISBN">${b.isbn||ISBN}</dc:identifier>${b.language?'<dc:language>'+b.language+'</dc:language>':''}</item>`).join('')}</channel></rss>`}
function library(title=TITLE,isbn=ISBN,language='jpn',key='OL1'){return {key:'/works/'+key+'W',editions:{docs:[{key:'/books/'+key+'M',title,author_name:['Greg McKeown','高橋璃子'],isbn:[isbn],language:[language]}]}}}
function openbd(isbn=ISBN,title=TITLE,language){return [{summary:{isbn,title,author:'McKeown,Greg 高橋,璃子',publisher:'かんき出版',pubdate:'201411',cover:''},onix:{ProductIdentifier:{ProductIDType:'15',IDValue:isbn},DescriptiveDetail:{...(language?{Language:[{LanguageRole:'01',LanguageCode:language}]}:{})}}}]}
async function setup(page,{legacy=false}={}){
 const requests=[];page.on('request',r=>requests.push({url:r.url(),time:Date.now()}));await page.route('https://**/*',r=>r.abort());
 await page.route(N,r=>r.fulfill({contentType:'application/xml',body:xml()}));await page.route(R,r=>r.fulfill({contentType:'application/xml',body:rss()}));await page.route(O,r=>r.fulfill({json:{numFound:0,docs:[]}}));await page.route(E,r=>r.fulfill({json:{entries:[]}}));await page.route(B,r=>r.fulfill({json:[]}));
 await page.goto(legacy?'/index-v12.html':'/index-v121.html');return requests;
}
async function begin(page,text='エッセンシャル思考',provider='auto',kind='all'){
 if(!await page.locator('#search-dialog').evaluate(e=>e.open))await page.locator('#open-search').click();
 await page.locator('#search-options').evaluate(e=>e.open=true);await page.locator('#provider').selectOption(provider);await page.locator('#search-kind').selectOption(kind);await page.locator('#query').fill(text);await page.locator('#search-form button[type=submit]').click();
}
async function done(page){await expect(page.locator('#cancel-search')).toBeHidden({timeout:22000})}
const books=page=>page.evaluate(()=>hondanaV12Local.read());
module.exports={expect,N,R,O,E,B,ISBN,TITLE,KEY,OLD,xml,rss,library,openbd,setup,begin,done,books};
