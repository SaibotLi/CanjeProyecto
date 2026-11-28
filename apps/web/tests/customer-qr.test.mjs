import test from 'node:test'
import assert from 'node:assert/strict'
import QRCode from 'qrcode/lib/core/qrcode.js'
import {customerQrUrl,parseCustomerQr} from '../src/features/loyalty/customerQr.ts'
import {decodeQrPixels,cameraError} from '../src/features/loyalty/qrCamera.ts'
import {rewardVoucherUrl,parseVoucherInput} from '../src/features/loyalty/rewardQr.ts'
const origin='https://example.test',slug='valhalla-space',code='FN982ZCP4W',id='11111111-1111-4111-8111-111111111111'
function pixels(text){const qr=QRCode.create(text,{errorCorrectionLevel:'M'}),scale=6,margin=4,size=(qr.modules.size+margin*2)*scale,data=new Uint8ClampedArray(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const mx=Math.floor(x/scale)-margin,my=Math.floor(y/scale)-margin,black=mx>=0&&my>=0&&mx<qr.modules.size&&my<qr.modules.size&&qr.modules.get(my,mx),i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=black?0:255;data[i+3]=255}return {data,size}}
test('personal and reward QRs actually decode from generated pixels using the mobile fallback',()=>{for(const value of [customerQrUrl(origin,slug,code),rewardVoucherUrl(origin,slug,id)]){const {data,size}=pixels(value);assert.equal(decodeQrPixels(data,size,size),value)}})
test('personal QR exposes only normalized customer identification; never identity authority or credit amounts',()=>{const url=customerQrUrl(origin,slug,code);assert.equal(parseCustomerQr(url,origin,slug),code);assert.equal(parseCustomerQr('FN98-2ZCP-4W',origin,slug),code);assert.deepEqual([...new URL(url).searchParams], [['cliente',code]])})
test('scanners reject other commerce/origin, extra parameters and the wrong QR type',()=>{const url=customerQrUrl(origin,slug,code);for(const bad of [url.replace('example.test','evil.test'),url.replace(slug,'other'),url+'&amount=10000',url+'&cliente='+code,url+'#x','javascript:alert(1)',rewardVoucherUrl(origin,slug,id)])assert.throws(()=>parseCustomerQr(bad,origin,slug));assert.throws(()=>parseVoucherInput(url,origin,slug))})
test('camera errors distinguish denied access, occupied camera and missing hardware',()=>{const named=name=>Object.assign(Error(),{name});assert.match(cameraError(named('NotAllowedError')),/bloqueó/);assert.match(cameraError(named('NotReadableError')),/ocupada/);assert.match(cameraError(named('NotFoundError')),/No encontramos/);assert.match(cameraError(named('UnsupportedCamera')),/HTTPS/)})
