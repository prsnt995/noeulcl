import {verifyNoeulInvite} from '../lib/noeul.mjs'

// Called only by the Noeul admin backend. No order data or API credential is returned.
export default function handler(req,res) {
 res.setHeader('Cache-Control','private, no-store')
 const hex=process.env.SITE_ENCRYPTION_KEY
 if(req.method!=='POST'||req.headers.origin||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')||
    !/^[0-9a-f]{64}$/.test(hex||''))return res.status(403).json({error:'denied'})
 try{return res.status(200).json(verifyNoeulInvite(req.body?.ticket,Buffer.from(hex,'hex')))}
 catch{return res.status(400).json({error:'invalid'})}
}
