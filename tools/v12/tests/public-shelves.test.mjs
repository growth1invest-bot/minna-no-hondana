import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as sdk from 'firebase/firestore';
import {createPublicStore} from '../../../cloud/v13-public-firebase.mjs';
import {publicContent,validatePublicContent,encodePublicBook} from '../../../cloud/v13-public-data.mjs';

const projectId='demo-hondana-v12';
let env;
before(async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8089');
 env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8089,rules:await fs.readFile('../../firestore.rules','utf8')}});
});
after(async()=>{await env?.cleanup()});
beforeEach(async()=>env.clearFirestore());
const db=(uid='alice',verified=true)=>uid?env.authenticatedContext(uid,{email_verified:verified}).firestore():env.unauthenticatedContext().firestore();
const ref=(d,uid='alice')=>sdk.doc(d,'publicShelves',uid);
const directory=d=>sdk.collection(d,'publicShelves');
const guard=()=>{};
const book=()=>({title:'嫌われる勇気',author:'岸見一郎・古賀史健',isbns:['9784478025819'],status:'read',favorite:true,recommendedTagIds:['growth']});
const content=()=>({nickname:'読書家',bio:'読書が好きです',books:[book()]});
const document=()=>({...content(),books:content().books.map(encodePublicBook),revision:'a'.repeat(32),previousRevision:''});
const store=d=>createPublicStore(sdk,d);

test('verified owner publishes, another reads, owner updates then deletes',async()=>{
 const a=store(db()),b=store(db('bob'));
 assert.equal(await a.own('alice'),null);
 const first=await a.save('alice',null,content(),guard);
 assert.deepEqual(await b.own('alice'),first);
 assert.equal((await b.page()).entries[0].id,'alice');
 const second=await a.save('alice',first.revision,{...content(),bio:'更新'},guard);
 assert.notEqual(second.revision,first.revision);
 await a.stop('alice',second.revision,guard);
 assert.equal(await b.own('alice'),null);
 assert.deepEqual((await b.page()).entries,[]);
});
for(const [label,uid,verified] of [['anonymous',null,false],['unverified owner','alice',false],['unverified visitor','bob',false]]){
 test(label+' cannot read, list, create, update or delete',async()=>{
  const a=db();await sdk.setDoc(ref(a),document());const denied=db(uid,verified);
  await assertFails(sdk.getDocFromServer(ref(denied)));
  await assertFails(sdk.getDocsFromServer(sdk.query(directory(denied),sdk.limit(10))));
  await assertFails(sdk.setDoc(ref(denied,'new'),document()));
  await assertFails(sdk.updateDoc(ref(denied),{bio:'変更'}));
  await assertFails(sdk.deleteDoc(ref(denied)));
 });
}
test('verified visitors cannot write to another UID or public subcollections',async()=>{
 const b=db('bob');
 await assertFails(sdk.setDoc(ref(b),document()));
 await sdk.setDoc(ref(db()),document());
 await assertFails(sdk.updateDoc(ref(b),{bio:'変更',revision:'b'.repeat(32),previousRevision:'a'.repeat(32)}));
 await assertFails(sdk.deleteDoc(ref(b)));
 await assertFails(sdk.setDoc(sdk.doc(b,'publicShelves','bob','extra','doc'),{email:'hidden'}));
 await assertFails(sdk.getDocs(sdk.query(sdk.collectionGroup(b,'publicShelves'),sdk.limit(1))));
});
test('reader queries require limit 10 and the cursor pages all 12 in stable order',async()=>{
 for(let i=0;i<12;i++){
  const id='member-'+String(i).padStart(2,'0');
  await sdk.setDoc(ref(db(id),id),document());
 }
 const d=db('reader');
 await assertFails(sdk.getDocs(sdk.query(directory(d),sdk.limit(11))));
 await assertFails(sdk.getDocs(directory(d)));
 const first=await store(d).page(),second=await store(d).page(first.next);
 assert.equal(first.entries.length,10);assert.equal(second.entries.length,2);assert.equal(second.next,null);
 assert.equal(new Set([...first.entries,...second.entries].map(e=>e.id)).size,12);
});
test('collection cannot expose owner-only head, snapshot, or book data',async()=>{
 const a=db(),gen='a'.repeat(32),key='b'.repeat(64);
 const paths=[['users','alice','sync','head'],['users','alice','snapshots',gen],['users','alice','snapshots',gen,'books',key]];
 await env.withSecurityRulesDisabled(async context=>{
  for(const parts of paths)await sdk.setDoc(sdk.doc(context.firestore(),...parts),{private:'SECRET'});
 });
 await assertSucceeds(sdk.getDoc(sdk.doc(a,...paths[0])));
 for(const d of [db('bob'),db(null),db('alice',false)]){
  for(const parts of paths)await assertFails(sdk.getDocFromServer(sdk.doc(d,...parts)));
 }
});
for(const [label,mutate] of [
 ['top-level private data',d=>d.privateSync={record:'SECRET'}],
 ['top-level email',d=>d.email='alice@example.test'],
 ['top-level token',d=>d.token='SECRET'],
 ['book memo',d=>d.books[0].memo='SECRET'],
 ['book review',d=>d.books[0].review={text:'SECRET'}],
 ['book manual image',d=>d.books[0].image='data:image/jpeg;base64,SECRET'],
 ['book local id',d=>d.books[0].id='SECRET'],
 ['server diagnostics',d=>d.diagnostics=[]],
 ['unknown tag bit',d=>d.books[0].reading='read:100'],
 ['negative tag mask',d=>d.books[0].reading='read:-1'],
 ['joined ISBN in one field',d=>d.books[0].isbn='9784478025819,9784761270438'],
 ['ISBN as a number',d=>d.books[0].isbn=9784478025819],
 ['not a numeric tag mask',d=>d.books[0].reading={growth:true}],
 ['bad ISBN',d=>d.books[0].isbn='not-an-isbn'],
 ['too many ISBNs',d=>d.books[0].isbn=['9784478025819','9784761270438']],
 ['bad reading state',d=>d.books[0].reading='private:00'],
 ['wrong reading state type',d=>d.books[0].reading=true],
 ['injected favorite',d=>d.books[0].favorite=true],
 ['long title',d=>d.books[0].title='x'.repeat(301)],
 ['long author',d=>d.books[0].author='x'.repeat(201)],
 ['long nickname',d=>d.nickname='x'.repeat(41)],
 ['long bio',d=>d.bio='x'.repeat(501)],
 ['missing field',d=>delete d.books[0].author],
 ['book is not a map',d=>d.books=[true]],
 ['books is not a list',d=>d.books={length:1}],
 ['21 books',d=>d.books=Array.from({length:21},()=>document().books[0])],
 ['injection in twentieth book',d=>{d.books=Array.from({length:20},()=>document().books[0]);d.books[19].note='SECRET'}]
]){
 test('rules reject '+label,async()=>{
  const d=document();mutate(d);
  await assertFails(sdk.setDoc(ref(db()),d));
 });
}
test('20 valid books including maximum text lengths and tag mask are accepted',async()=>{
 const d=document();
 d.books=Array.from({length:20},(_,i)=>({
  ...document().books[0],title:'本'.repeat(298)+String(i).padStart(2,'0'),author:'著'.repeat(200),
  reading:'want:ff'
 }));
 d.bio='紹'.repeat(500);d.nickname='名'.repeat(40);
 const owner=ref(db());await assertSucceeds(sdk.setDoc(owner,d));
 await assertSucceeds(sdk.updateDoc(owner,{bio:'更'.repeat(500),previousRevision:d.revision,revision:'b'.repeat(32)}));
});
test('stale update and stop fail, including after deletion and republication',async()=>{
 const a=store(db()),other=store(db());
 const first=await a.save('alice',null,content(),guard);
 const updated=await other.save('alice',first.revision,{...content(),bio:'更新'},guard);
 await assert.rejects(()=>a.save('alice',first.revision,content(),guard),{code:'public-conflict'});
 await assert.rejects(()=>a.stop('alice',first.revision,guard),{code:'public-conflict'});
 await assertFails(sdk.setDoc(ref(db()),{...document(),revision:'c'.repeat(32),previousRevision:first.revision}));
 await other.stop('alice',updated.revision,guard);
 const republished=await other.save('alice',null,content(),guard);
 await assert.rejects(()=>a.stop('alice',first.revision,guard),{code:'public-conflict'});
 assert.deepEqual(await a.own('alice'),republished);
});
test('parallel publications from one preview cannot both overwrite the record',async()=>{
 const a=store(db()),b=store(db());
 const first=await a.save('alice',null,content(),guard);
 const results=await Promise.allSettled([
  a.save('alice',first.revision,{...content(),bio:'端末1'},guard),
  b.save('alice',first.revision,{...content(),bio:'端末2'},guard)
 ]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await a.own('alice')).revision,results.find(r=>r.status==='fulfilled').value.revision);
});
test('transport validates ISBN checksum and whitelist independently of the rules',()=>{
 const input={profile:{nickname:'読書家',bio:'紹介',email:'SECRET'},books:[{...book(),review:'SECRET',id:'SECRET'}]};
 assert.deepEqual(publicContent(input),{nickname:'読書家',bio:'紹介',books:[book()]});
 assert.throws(()=>validatePublicContent({...content(),books:[{...book(),isbns:['9784478025810']}]}),{code:'invalid-public'});
});
