// One decoder for mobile browsers, including those without BarcodeDetector.
import jsQR from 'jsqr'
export function decodeQrPixels(data:Uint8ClampedArray,width:number,height:number){return jsQR(data,width,height,{inversionAttempts:'attemptBoth'})?.data??null}
export function cameraError(cause:unknown){
 const name=cause instanceof Error?cause.name:''
 if(name==='NotAllowedError'||name==='SecurityError')return 'El navegador bloqueó la cámara. Abrí los permisos de este sitio, permití Cámara y reintentá. Si abriste la web desde otra app, usá Chrome o Safari.'
 if(name==='NotFoundError'||name==='DevicesNotFoundError')return 'No encontramos una cámara disponible. Podés ingresar el código del cliente o elegir el comprobante en la bandeja.'
 if(name==='NotReadableError'||name==='TrackStartError')return 'La cámara está ocupada o no pudo iniciarse. Cerrá otras apps que la usen y reintentá, o ingresá el código.'
 if(name==='UnsupportedCamera')return 'La cámara necesita abrir esta web por HTTPS en un navegador compatible. Podés ingresar el código del cliente o elegir el comprobante en la bandeja.'
 return 'No pudimos iniciar la cámara. Reintentá o ingresá el código.'
}
