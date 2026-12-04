// Shared by the public transport, UI and tests. Never accept a private record here.
export const PUBLIC_LIMITS=Object.freeze({page:10,books:20,nickname:40,bio:500,title:300,author:200,jsonBytes:64*1024});
const TAGS=['career','relationships','growth','money','habits','psychology','leadership','parenting'];
const BOOK_FIELDS=['title','author','isbns','status','favorite','recommendedTagIds'];
const exact=(object,fields)=>object!==null&&typeof object==='object'&&!Array.isArray(object)&&
 Object.keys(object).length===fields.length&&fields.every(key=>Object.hasOwn(object,key));
const string=(value,max,required=false)=>typeof value==='string'&&Array.from(value).length<=max&&(!required||!!value.trim());
const unique=list=>new Set(list).size===list.length;
export function validISBN(value){
 if(typeof value!=='string'||!/^97[89][0-9]{10}$/.test(value))return false;
 return [...value].reduce((sum,digit,i)=>sum+Number(digit)*(i%2?3:1),0)%10===0;
}
export function validPublicBook(book){
 return exact(book,BOOK_FIELDS)&&string(book.title,PUBLIC_LIMITS.title,true)&&string(book.author,PUBLIC_LIMITS.author,true)&&
  Array.isArray(book.isbns)&&book.isbns.length<=1&&unique(book.isbns)&&book.isbns.every(validISBN)&&
  ['read','want'].includes(book.status)&&typeof book.favorite==='boolean'&&(book.status==='read'||!book.favorite)&&
  Array.isArray(book.recommendedTagIds)&&unique(book.recommendedTagIds)&&book.recommendedTagIds.length<=TAGS.length&&
  book.recommendedTagIds.every(tag=>TAGS.includes(tag));
}
export function validatePublicContent(content){
 if(!exact(content,['nickname','bio','books'])||!string(content.nickname,PUBLIC_LIMITS.nickname,true)||
    !string(content.bio,PUBLIC_LIMITS.bio)||!Array.isArray(content.books)||content.books.length>PUBLIC_LIMITS.books||
    !content.books.every(validPublicBook)||new TextEncoder().encode(JSON.stringify(content)).length>PUBLIC_LIMITS.jsonBytes){
  throw Object.assign(Error('invalid public content'),{code:'invalid-public'});
 }
 return content;
}
export function publicContent(document){
 const content={nickname:document.profile.nickname,bio:document.profile.bio,books:document.books.map(book=>({
  title:book.title,author:book.author,isbns:[...book.isbns],status:book.status,
  favorite:book.favorite,recommendedTagIds:[...book.recommendedTagIds]
 }))};
 return validatePublicContent(content);
}
// A finite state and an eight-bit tag mask keep all twenty entries
// within the Rules expression budget, while rejecting any unknown tag bit.
export function encodePublicBook(book){
 const state=book.favorite?'favorite':book.status;
 const mask=book.recommendedTagIds.reduce((mask,tag)=>mask|(1<<TAGS.indexOf(tag)),0);
 return {title:book.title,author:book.author,isbn:book.isbns[0]??'',reading:state+':'+mask.toString(16).padStart(2,'0')};
}
function decodePublicBook(book){
 if(!exact(book,['title','author','isbn','reading'])||
    typeof book.reading!=='string'||!/^(read|want|favorite):[0-9a-f]{2}$/.test(book.reading)||
    (book.isbn!==''&&!validISBN(book.isbn)))throw Object.assign(Error('invalid public book'),{code:'invalid-public'});
 const [state,hex]=book.reading.split(':'),mask=Number.parseInt(hex,16);
 return {
  title:book.title,author:book.author,isbns:book.isbn?[book.isbn]:[],
  status:state==='want'?'want':'read',favorite:state==='favorite',
  recommendedTagIds:TAGS.filter((_,index)=>mask&(1<<index))
 };
}
export function readPublicShelf(data){
 if(!exact(data,['nickname','bio','books','revision','previousRevision'])||
    typeof data.revision!=='string'||!(/^[a-f0-9]{32}$/).test(data.revision)||
    typeof data.previousRevision!=='string'||!(/^(?:[a-f0-9]{32})?$/).test(data.previousRevision)||
    !Array.isArray(data.books)||data.books.length>PUBLIC_LIMITS.books){
  throw Object.assign(Error('invalid public record'),{code:'invalid-public'});
 }
 const books=data.books.map(decodePublicBook);
 return {revision:data.revision,content:validatePublicContent({nickname:data.nickname,bio:data.bio,books})};
}
