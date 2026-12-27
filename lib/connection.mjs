import {noeulSettings} from './noeul.mjs'
import {zigzagEndpoint} from './zigzag.mjs'
import {config,requireOK} from './sites.mjs'
export function settings(body,channel){
 if(channel===5)return noeulSettings(body)
 if(channel>=6)return config(body)
 const {key,secret,vendor}=body
 requireOK(typeof key==='string'&&/^[a-zA-Z0-9_-]{3,150}$/.test(key)&&typeof secret==='string')
 if(channel===3){
  requireOK(/^[!-~]{5,256}$/.test(secret))
  return {endpoint:zigzagEndpoint,key,secret}
 }
 if(channel===0){
  requireOK(/^\$2[aby]\$(0[4-9]|1[0-2])\$[./A-Za-z0-9]{22}$/.test(secret))
  return {endpoint:'https://api.commerce.naver.com/',key,secret}
 }
 requireOK(channel===1&&typeof vendor==='string'&&/^[A-Za-z0-9_-]{2,50}$/.test(vendor)&&/^[!-~]{5,256}$/.test(secret))
 return {endpoint:'https://api-gateway.coupang.com/',vendor,key,secret}
}
