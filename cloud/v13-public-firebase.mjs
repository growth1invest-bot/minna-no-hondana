import {PUBLIC_LIMITS,readPublicShelf,validatePublicContent,encodePublicBook} from './v13-public-data.mjs';

const SDK='https://www.gstatic.com/firebasejs/13.4.0/';
let modules;
export async function existingFirebase(){
 // Use the existing authenticated app and Firestore instance. Initialization remains in Ver.1.2.
 modules??=Promise.all(['app','auth','firestore'].map(name=>import(SDK+'firebase-'+name+'.js')))
  .catch(error=>{modules=null;throw error});
 const [appSDK,authSDK,dbSDK]=await modules;
 const app=appSDK.getApps().find(candidate=>candidate.name==='hondana-v12');
 if(!app)throw Object.assign(Error('connect first'),{code:'connect-first'});
 const auth=authSDK.getAuth(app);
 await auth.authStateReady();
 return {
  user:()=>auth.currentUser,
  observe:callback=>authSDK.onIdTokenChanged(auth,callback),
  transport:createPublicStore(dbSDK,dbSDK.getFirestore(app))
 };
}
const conflict=()=>Object.assign(Error('shelf changed'),{code:'public-conflict'});

export function createPublicStore(sdk,db){
 const collection=sdk.collection(db,'publicShelves');
 const shelf=uid=>sdk.doc(collection,uid);
 return {
  async own(uid){
   const snap=await sdk.getDocFromServer(shelf(uid));
   return snap.exists()?readPublicShelf(snap.data()):null;
  },
  async page(cursor=null){
   const constraints=[sdk.orderBy(sdk.documentId()),sdk.limit(PUBLIC_LIMITS.page)];
   if(cursor)constraints.push(sdk.startAfter(cursor));
   const snap=await sdk.getDocsFromServer(sdk.query(collection,...constraints));
   const entries=[];
   for(const doc of snap.docs){
    try{entries.push({id:doc.id,...readPublicShelf(doc.data())})}catch{/* Invalid records cannot be displayed or imported. */}
   }
   return {entries,next:snap.size===PUBLIC_LIMITS.page?snap.docs.at(-1):null};
  },
  async save(uid,expected,content,guard){
   validatePublicContent(content);
   const revision=crypto.randomUUID().replaceAll('-','');
   const ref=shelf(uid);
   return sdk.runTransaction(db,async transaction=>{
    guard();
    const snap=await transaction.get(ref);
    if((snap.exists()?snap.data().revision:null)!==expected)throw conflict();
    guard();
    const books=content.books.map(encodePublicBook);
    transaction.set(ref,{nickname:content.nickname,bio:content.bio,books,revision,previousRevision:expected??''});
    return {revision,content};
   },{maxAttempts:1});
  },
  async stop(uid,expected,guard){
   const ref=shelf(uid);
   return sdk.runTransaction(db,async transaction=>{
    guard();
    const snap=await transaction.get(ref);
    if(!snap.exists()||snap.data().revision!==expected)throw conflict();
    guard();
    transaction.delete(ref);
   },{maxAttempts:1});
  }
 };
}
