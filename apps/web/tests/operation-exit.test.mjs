import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createOperationStore} from '../src/features/loyalty/operationStore.ts'
const userId=randomUUID(),businessId=randomUUID(),self='ABCDEFGHJK',other='FN982ZCP4W'
function harness(){const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},calls=[];const actions={lookup:async(_u,_b,code)=>({customer_code:code,display_name:'Cliente'}),send:async intent=>{calls.push(intent);throw new TypeError('Network timeout')}};return {storage,actions,calls,store:createOperationStore(storage,'key',userId,businessId,actions)}}
async function prepare(store,code){store.edit('code',code);store.edit('amount','100000');await store.lookup();await store.credit()}
test('admin may leave an uncertain operation, persist it and work with a different customer',async()=>{
 const h=harness();await prepare(h.store,self);const original=h.store.getSnapshot().pending.requestId
 assert.equal(h.store.leavePending(),true);assert.equal(h.store.getSnapshot().pending,null);assert.equal(h.store.getSnapshot().parked[0].requestId,original)
 const restored=createOperationStore(h.storage,'key',userId,businessId,h.actions)
 await prepare(restored,other);assert.equal(h.calls.length,2)
 assert.equal(restored.getSnapshot().pending.code,other)
 assert.equal(restored.getSnapshot().parked[0].requestId,original)
})
test('parking cannot create another request for the same uncertain customer',async()=>{
 const h=harness();await prepare(h.store,other);h.store.leavePending();await prepare(h.store,other)
 assert.equal(h.calls.length,1);assert.match(h.store.getSnapshot().message,/por revisar/)
})
test('resuming keeps the exact request id through reload and recovery',async()=>{
 const h=harness();await prepare(h.store,other);const original=h.store.getSnapshot().pending;h.store.leavePending()
 const restored=createOperationStore(h.storage,'key',userId,businessId,h.actions)
 assert.equal(restored.resumePending(original.requestId),true);await restored.recover()
 assert.deepEqual(h.calls[1],original);assert.equal(restored.getSnapshot().parked.length,0)
})
test('only a credit to the authenticated operators own immutable code can be discarded',async()=>{
 const h=harness();await prepare(h.store,self)
 assert.equal(h.store.discardSelfCredit(other),false);assert.ok(h.store.getSnapshot().pending)
 assert.equal(h.store.discardSelfCredit(self),true);assert.equal(h.store.getSnapshot().pending,null);assert.equal(h.store.getSnapshot().draft.code,'')
 const restored=createOperationStore(h.storage,'key',userId,businessId,h.actions);assert.equal(restored.getSnapshot().pending,null)
})
test('in-flight operations cannot be left or discarded',async()=>{
 let finish;const wait=new Promise(r=>finish=r),h=harness();h.actions.send=async()=>{await wait;throw new Error('Network')}
 h.store.edit('code',self);h.store.edit('amount','100000');await h.store.lookup();const sending=h.store.credit()
 assert.equal(h.store.leavePending(),false);assert.equal(h.store.discardSelfCredit(self),false)
 finish();await sending
})

