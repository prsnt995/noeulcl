import {hkdfSync,createHash} from 'node:crypto'

// This key is never sent through pg_net, to an HTTP caller, or to the browser.
// Only the one-way verifier is distributed in the production build.
export function workerIdentity(hex){
 if(!/^[0-9a-f]{64}$/.test(hex||''))throw Error('Missing server configuration')
 const credential=Buffer.from(hkdfSync('sha256',Buffer.from(hex,'hex'),Buffer.alloc(32),'noeulcl.com/scheduled-orders/prod/v1',32)).toString('hex')
 return {credential,verifier:createHash('sha256').update(credential).digest('hex')}
}
