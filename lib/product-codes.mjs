// Codes are opaque. Never guess them from the title or coerce a leading zero away.
export function productCodes(sku,productId,variantId){
 const code=v=>typeof v==='string'?v.trim().slice(0,150):Number.isSafeInteger(v)&&v>0?String(v):''
 return Object.fromEntries(Object.entries({sku:code(sku),productId:code(productId),variantId:code(variantId)}).filter(([,value])=>value))
}
