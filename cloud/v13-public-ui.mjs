import {publicContent, PUBLIC_LIMITS} from './v13-public-data.mjs';
import {existingFirebase} from './v13-public-firebase.mjs';

const $=id=>document.getElementById(id);
const local=window.hondanaV13Public;
const text=(id,value)=>{$(id).textContent=value};
let api,identity='',epoch=0,operation=null,own,checkedAt='',pending=null;
let entries=[],cursor=null,pageNumber=1,selectedShelf=null;
const accountKey=user=>user?.emailVerified?user.uid:'';
const revoked=()=>Object.assign(Error('identity changed'),{code:'public-auth'});
const tagNames=ids=>local.tagNames(ids);
const contentJSON=content=>JSON.stringify(content);
const draft=()=>publicContent(local.preview());
const time=()=>new Date().toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'});

function draftProblem(error){
 return error.code==='invalid-public'?'公開は20冊までです。書名300文字、著者200文字、1冊あたりISBNが1件以下であることを確認してください。':
  '公開用プロフィールの承認と、公開する本の設定を確認してください。別のタブで編集した場合は、この画面を再読み込みしてください。';
}
function compareDraft(){
 try{return contentJSON(draft())===contentJSON(own.content)}catch{return false}
}
function render(){
 let label='公開状態は未確認です。「公開状態を確認」を押してください。';
 if(own===null)label='未公開（'+checkedAt+' 確認）';
 if(own)label='公開中（'+own.content.books.length+'冊、'+checkedAt+' 確認）'+
  (compareDraft()?'。端末の公開設定と一致しています。':'。端末の設定とは異なります。変更を反映するには再確認して公開してください。');
 text('online-state',label);
 const busy=!!operation;
 $('online-check').disabled=busy;
 $('online-preview').disabled=busy||own===undefined;
 $('online-stop').disabled=busy||!own;
 $('online-view-published').disabled=busy||!own;
 text('online-preview',own?'更新内容を確認':'公開内容を確認');
 $('online-list').disabled=busy;
 $('online-next').hidden=!cursor||!!selectedShelf;
 $('online-next').disabled=busy;
 $('online-confirm').disabled=busy||!$('online-approval').checked||!pending||pending.mode==='view';
 $('online-close').disabled=busy;
}
function clearPreview(){
 pending=null;
 if($('online-confirmation').open)$('online-confirmation').close();
 $('online-confirm-books').replaceChildren();
}
function showList(){
 selectedShelf=null;
 $('online-reader').hidden=true;
 $('online-reader-books').replaceChildren();
 $('online-directory').hidden=false;
 const list=$('online-entries');list.replaceChildren();
 for(const entry of entries){
  const button=document.createElement('button');button.className='secondary';button.type='button';
  button.textContent=entry.content.nickname+'（'+entry.content.books.length+'冊）';
  button.onclick=()=>openShelf(entry);
  list.append(button);
 }
 render();
}
function changeIdentity(user){
 const next=accountKey(user);
 if(identity===next)return;
 identity=next;epoch++;own=undefined;checkedAt='';
 entries=[];cursor=null;pageNumber=1;
 clearPreview();showList();
 text('online-owner-message','');text('online-directory-message','');
}
async function connection(){
 if(!api){
  api=await existingFirebase();
  changeIdentity(api.user());
  api.observe(changeIdentity);
 }
 const user=api.user();
 changeIdentity(user);
 if(!accountKey(user))throw revoked();
 return user;
}
function friendly(error){
 if(error.code==='connect-first'||error.code==='public-auth')return 'アカウント画面で接続し、メール確認済みのアカウントでログインしてください。';
 if(error.code==='public-conflict'||error.code==='aborted')return '別の画面で公開状態が変わりました。公開状態を確認し、もう一度内容を確認してください。';
 if(error.code==='local-changed')return '端末の公開設定が変わりました。もう一度内容を確認してください。';
 return '現在操作できません。接続を確認して、もう一度お試しください。';
}
async function perform(target,action,{write=false}={}){
 if(operation)return;
 const state={ended:false};operation=state;render();
 text(target,'確認しています…');
 let timer;
 try{
  if(navigator.onLine===false)throw Error('offline');
  const timeout=new Promise((_,reject)=>{
   timer=setTimeout(()=>{state.ended=true;reject(Error('deadline'))},20000);
  });
  await Promise.race([timeout,(async()=>{
   const user=await connection(),startEpoch=epoch;
   const guard=()=>{
    if(state.ended||accountKey(api.user())!==user.uid||epoch!==startEpoch)throw revoked();
   };
   guard();await action(user,guard);
  })()]);
 }catch(error){
  if(write){
   own=undefined;
   clearPreview();
  }
  const uncertain=write&&!['public-conflict','aborted','local-changed','public-auth','connect-first'].includes(error.code);
  text(target,uncertain?'結果を確認できませんでした。操作を繰り返す前に公開状態を確認してください。':friendly(error));
 }finally{clearTimeout(timer);state.ended=true;operation=null;render()}
}
const ownerMessage='online-owner-message',directoryMessage='online-directory-message';
$('online-check').onclick=()=>perform(ownerMessage,async(user,guard)=>{
 own=undefined;render();
 const result=await api.transport.own(user.uid);guard();
 own=result;checkedAt=time();text(ownerMessage,'');
});
$('online-owner-login').onclick=$('online-reader-login').onclick=()=>local.openAccount();

function bookRow(book,{interactive=false}={}){
 const item=document.createElement('article');item.className='online-book';
 const cover=document.createElement('span');cover.className='online-text-cover';cover.setAttribute('aria-hidden','true');cover.textContent=book.title;
 const meta=document.createElement('div');
 for(const [tag,value] of [
  ['strong',book.title],['p',book.author],['p',book.isbns.length?'ISBN '+book.isbns.join(' / '):''],
  ['p',(book.status==='read'?'読んだ本':'読みたい本')+(book.favorite?' ・ お気に入り':'')],
  ['p',tagNames(book.recommendedTagIds)]
 ]){
  if(!value)continue;
  const el=document.createElement(tag);el.textContent=value;meta.append(el);
 }
 item.append(cover,meta);
 if(interactive){
  const add=document.createElement('button');add.type='button';add.className='secondary';
  const update=()=>{add.disabled=local.hasBook(book);add.textContent=add.disabled?'登録済み':'読みたい本に追加'};
  add.onclick=()=>{
   if(!accountKey(api?.user())||!selectedShelf)return;
   try{local.addBook(book);text('online-reader-message','読みたい本に追加しました。');openShelf(selectedShelf,false)}
   catch(error){text('online-reader-message',error.code==='already-book'?'登録済みです。':'端末に保存できませんでした。既存データは保持されています。');update()}
  };
  update();meta.append(add);
 }
 return item;
}
function openShelf(entry,focus=true){
 if(!accountKey(api?.user()))return;
 selectedShelf=entry;
 $('online-directory').hidden=true;
 $('online-reader').hidden=false;
 text('online-reader-title',entry.content.nickname+'の本棚');
 text('online-reader-bio',entry.content.bio);
 if(focus)text('online-reader-message','');
 const list=$('online-reader-books');list.replaceChildren(...entry.content.books.map(book=>bookRow(book,{interactive:true})));
 if(!entry.content.books.length)list.textContent='公開されている本はありません。';
 if(focus)$('online-reader-title').focus();
 render();
}
$('online-back').onclick=()=>{showList();$('online-list').focus()};
function loadPage(next){
 return perform(directoryMessage,async(_user,guard)=>{
  const result=await api.transport.page(next?cursor:null);guard();
  entries=result.entries;cursor=result.next;pageNumber=next?pageNumber+1:1;showList();
  text(directoryMessage,entries.length?pageNumber+'ページ目・'+entries.length+'人':next?'これ以上の公開本棚はありません。':'公開本棚はまだありません。');
 });
}
$('online-list').onclick=()=>loadPage(false);
$('online-next').onclick=()=>loadPage(true);

function preview(mode){
 const user=api?.user();
 if(operation||!accountKey(user)||own===undefined||(mode!=='save'&&!own))return;
 try{
  const content=mode==='save'?draft():own.content;
  pending={mode,content,expected:own?.revision??null,uid:user.uid,epoch};
  text('online-confirm-title',mode==='stop'?'公開を停止しますか？':mode==='view'?'現在公開中の内容':own?'公開内容を更新しますか？':'この本棚を公開しますか？');
  text('online-confirm-account',mode==='view'?'': '操作するアカウント：'+user.email);
  text('online-confirm-name',content.nickname);
  text('online-confirm-bio',content.bio);
  text('online-confirm-count',content.books.length+'冊');
  $('online-confirm-books').replaceChildren(...content.books.map(book=>bookRow(book)));
  $('online-approval').checked=false;
  $('online-approval-label').hidden=mode==='view';
  text('online-approval-text',mode==='stop'?'オンライン公開を停止することを確認しました':'このプロフィールと本を他のメール確認済み利用者に共有します');
  $('online-confirm').hidden=mode==='view';
  text('online-confirm',mode==='stop'?'公開を停止する':own?'この内容で更新する':'この内容で公開する');
  text('online-owner-message','');
  $('online-confirmation').showModal();render();
 }catch(error){text(ownerMessage,draftProblem(error))}
}
$('online-preview').onclick=()=>preview('save');
$('online-view-published').onclick=()=>preview('view');
$('online-stop').onclick=()=>preview('stop');
$('online-approval').onchange=render;
$('online-close').onclick=clearPreview;
$('online-confirmation').addEventListener('cancel',event=>{event.preventDefault();if(!operation)clearPreview()});
$('online-confirm').onclick=()=>{
 const confirmed=pending;
 if(!confirmed||confirmed.mode==='view'||!$('online-approval').checked)return;
 clearPreview();
 perform(ownerMessage,async(user,guard)=>{
  function check(){
   guard();
   if(user.uid!==confirmed.uid||epoch!==confirmed.epoch)throw revoked();
   if(confirmed.mode==='save'){
    try{if(contentJSON(draft())===contentJSON(confirmed.content))return}catch{/* Invalid or changed local draft. */}
    throw Object.assign(Error('draft changed'),{code:'local-changed'});
   }
  }
  check();
  if(confirmed.mode==='stop'){
   await api.transport.stop(user.uid,confirmed.expected,check);guard();
   own=null;text(ownerMessage,'公開を停止しました。端末の本棚と公開設定は残っています。');
  }else{
   const result=await api.transport.save(user.uid,confirmed.expected,confirmed.content,check);guard();
   own=result;text(ownerMessage,'公開内容を保存しました。');
  }
  checkedAt=time();
  entries=[];cursor=null;showList();
 },{write:true});
};
window.addEventListener('hondana-local-change',render);
window.addEventListener('storage',render);
render();
