const formatters=new Map<string,Intl.NumberFormat>()
export function formatMenuPrice(price:number,currency='ARS',locale='es-AR'):string{
 const digits=Number.isInteger(price)?0:2
 const key=locale+':'+currency+':'+digits
 let formatter=formatters.get(key)
 if(!formatter){formatter=new Intl.NumberFormat(locale,{style:'currency',currency,minimumFractionDigits:digits,maximumFractionDigits:digits});formatters.set(key,formatter)}
 return formatter.format(price)
}
/** ESTIMACIÓN POR PRODUCTO. No usar para acreditar saldo, ledger o canjes.
 * La suma de badges no equivale al floor de un futuro consumo total.
 */
export function previewMenuPoints(price: number, currencyPerPoint: number): number {
  return Number.isFinite(price) && price >= 0 && Number.isFinite(currencyPerPoint) && currencyPerPoint > 0
    ? Math.floor(price / currencyPerPoint) : 0
}
