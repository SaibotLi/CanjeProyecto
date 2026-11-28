import test from 'node:test'
import assert from 'node:assert/strict'
import {rewardVoucherUrl,parseVoucherInput,discountPreview} from '../src/features/loyalty/rewardQr.ts'
const id='11111111-1111-4111-8111-111111111111',origin='https://example.test'
test('QR roundtrip retains commerce and voucher, rejecting foreign or malformed links',()=>{
 const url=rewardVoucherUrl(origin,'valhalla-space',id)
 assert.equal(parseVoucherInput(url,origin,'valhalla-space'),id)
 assert.equal(parseVoucherInput(id.toUpperCase(),origin,'valhalla-space'),id)
 for(const bad of [url.replace('example.test','evil.test'),url.replace('valhalla-space','other'),url+'&extra=1',url+'&comprobante='+id,url+'#fragment','javascript:alert(1)','partial'])assert.throws(()=>parseVoucherInput(bad,origin,'valhalla-space'))
 assert.throws(()=>rewardVoucherUrl('http://example.test','valhalla-space',id))
})
test('discount preview uses exact cents, caps benefit at ticket total and rejects invalid amounts',()=>{
 assert.deepEqual(discountPreview('5000','1000'),{discount:'1000.00',payable:'4000.00'})
 assert.deepEqual(discountPreview('500,50','1000'),{discount:'500.50',payable:'0.00'})
 assert.deepEqual(discountPreview('1000.01','1000'),{discount:'1000.00',payable:'0.01'})
 for(const bad of ['0','-5','1e3','3.456','abc'])assert.throws(()=>discountPreview(bad,'1000'))
})
