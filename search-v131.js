'use strict';

// These rules affect only discovery and ranking. Bibliographic identity,
// registered books, ISBN checks and cover matching use their existing keys.
const searchSpellingPairs=[
 [/の中(?![\p{Script=Han}])/gu,'のなか'],
 [/取り扱/gu,'取扱'],
 [/引っ越し|引越し/gu,'引越'],
 [/申し込み|申込み/gu,'申込'],
 [/書き方|書方/gu,'書き方'],
];
function searchKana(value){
 return value.normalize('NFKC').replace(/[ァ-ヶ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
}
const toKatakana=value=>value.replace(/[ぁ-ゖ]/gu,c=>String.fromCharCode(c.charCodeAt(0)+0x60));
function searchSpelling(value){
 return searchSpellingPairs.reduce((out,[pattern,replacement])=>out.replace(pattern,replacement),value);
}
function searchTitleKey(value){return textKey(searchSpelling(searchKana(value)))}
function searchWords(value){
 return value.normalize('NFKC').split(/[\s、。・「」:：]+/u).map(searchTitleKey).filter(word=>word.length>=2);
}
function oneTitleEdit(query,title){
 if(query.length<8||query.length>100||Math.abs(query.length-title.length)>1)return false;
 if(query.slice(0,4)!==title.slice(0,4)&&query.slice(-4)!==title.slice(-4))return false;
 let i=0;while(i<query.length&&query[i]===title[i])i++;
 return query.length===title.length?query.slice(i+1)===title.slice(i+1)||
  (query[i]===title[i+1]&&query[i+1]===title[i]&&query.slice(i+2)===title.slice(i+2)):
  query.length>title.length?query.slice(i+1)===title.slice(i):query.slice(i)===title.slice(i+1);
}
function titleRecoveryScore(book,state){
 const query=searchTitleKey(state.text);
 if(!query)return 0;
 const [name,...subtitles]=book.title.split(/[:：]/u);
 const title=searchTitleKey(name);
 if(title===query)return 5800;
 if(title.startsWith(query))return 4900;
 if(title.includes(query))return 3900;
 const tokens=searchWords(state.text);
 const author=state.kind==='all'?searchTitleKey(book.author+' '+(book.authors||[]).join(' ')):'';
 if(tokens.length>1&&tokens.some(word=>title.includes(word))&&tokens.every(word=>title.includes(word)||author.includes(word)))return 4700;
 if(oneTitleEdit(query,title))return 3400;
 return searchTitleKey(subtitles.join(' ')).includes(query)?2900:0;
}
function planTitleSearch(state){
 if(state.isbn||state.kind==='inauthor'||state.kind==='isbn')return [];
 const original=state.text;
 const variants=[];
 const add=(text,terms)=>{
  if(text===original||textKey(text).length<3||variants.some(v=>v.text===text))return;
  variants.push({text,terms});
 };
 const clean=original.replace(/[。！？!?]+$/u,'').trim();
 const spelling=searchSpelling(clean);
 // Try the contextual spelling before any broader token lookup.
 if(spelling!==clean||clean!==original)add(spelling);
 if(spelling===clean){
  const alternate=clean.replace(/のなか(?![ぁ-ゖァ-ヶ\p{Script=Han}])/gu,'の中')
   .replace(/のなか(?=[をがにでとへはも])/gu,'の中')
   .replace(/取扱(い?)/gu,'取り扱$1').replace(/引越(し?)/gu,'引っ越し')
   .replace(/申込(み?)/gu,'申し込み');
  add(alternate);
 }
 if(/^[\p{Script=Katakana}ー\s]+$/u.test(clean))add(searchKana(clean));
 else if(/^[\p{Script=Hiragana}ー\s]+$/u.test(clean)&&clean.length>=4){
  add(toKatakana(clean));
 }else if(spelling===clean&&/^[ぁ-ゖ]{4,8}[\p{Script=Han}]/u.test(clean)){
  add(clean.replace(/^[ぁ-ゖ]+/u,toKatakana));
 }
 const words=clean.split(/\s+/u).filter(word=>textKey(word).length>=2);
 if(words.length>1){
  const terms=[...new Set(words)].sort((a,b)=>b.length-a.length).slice(0,3);
  if(terms.length>1)variants.push({text:terms.join(' '),terms});
 }
 if(textKey(clean).length>=8){
  // Retain distinctive contiguous kanji compounds with nearby kana, plus
  // long katakana words or alphanumeric tokens; never guess arbitrary readings.
  const cores=(spelling.match(/[\p{Script=Han}々]{2,}(?:する|した|できる)?|[ァ-ヶー]{4,}|[a-z0-9]{4,}/giu)||[])
   .filter(part=>textKey(part).length>=3&&textKey(part)!==textKey(clean));
  // Prefer distinctive longer compounds. For equal length prefer the tail.
  for(const part of cores.reverse().sort((a,b)=>b.length-a.length))add(part);
 }
 return variants.slice(0,2);
}
