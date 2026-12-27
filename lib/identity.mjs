// A distinct signing key for the fixed-IP gateway. Only the public verifier is deployed to AWS.
import {createPrivateKey,createPublicKey,hkdfSync,sign} from 'node:crypto'
export function gatewayIdentity(hex){
 if(!/^[a-f0-9]{64}$/.test(hex||''))throw Error('Missing server configuration')
 const seed=Buffer.from(hkdfSync('sha256',Buffer.from(hex,'hex'),Buffer.alloc(32),'noeulcl.com/market-egress/prod/v1',32))
 // RFC 8410 PKCS#8 header for an Ed25519 seed.
 const key=createPrivateKey({format:'der',type:'pkcs8',key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),seed])})
 const publicKey=createPublicKey(key).export({type:'spki',format:'der'}).toString('base64')
 return {publicKey,respond(challenge,market){
  if(challenge.length!==32||!['N','C'].includes(market))throw Error('Invalid gateway challenge')
  return sign(null,Buffer.concat([Buffer.from('NoeulCL-v1/'+market),challenge]),key)
 }}
}
