import {workerIdentity} from './lib/worker-identity.mjs'
import {verifyMarketRoutes} from './lib/market-transport.mjs'
import {gatewayIdentity} from './lib/identity.mjs'
import {rm,mkdir,copyFile,readFile,writeFile} from 'node:fs/promises'
const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,'')
const key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim()
if((url||key)&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!/^sb_publishable_[\w-]+$/.test(key))){
 throw Error('Invalid public client configuration')
}
await mkdir('dist',{recursive:true})
// Public verifier only. Never publish a private key, token or tenant credential.
if(process.env.VERCEL_ENV==='production') {
 // Check both live TLS handshakes without sending a seller key or querying orders.
 if(!await verifyMarketRoutes())throw Error('Market egress check failed. Keeping the previous deployment.')
 await writeFile('dist/market-health.json',JSON.stringify({connected:true,checkedAt:new Date().toISOString()}))
 await writeFile('dist/scheduler-verifier.txt',workerIdentity(process.env.SITE_ENCRYPTION_KEY).verifier+'\n')
 const pub=gatewayIdentity(process.env.SITE_ENCRYPTION_KEY).publicKey
 await writeFile('dist/market-verifier.txt',pub+'\n')
}
else for(const name of ['market-verifier.txt','market-health.json','scheduler-verifier.txt'])await rm('dist/'+name,{force:true})
// The hosted version requires sign-in. Keep offline builds independent.
const dashboard=await readFile('index.html','utf8')
const content=dashboard.match(/<body class="desk">([\s\S]*?)<script type="module" src="\/app.js">/)[1]
const html=(await readFile('login.html','utf8')).replace('</template>',()=>content+'</template>')
const policy=`<meta http-equiv="Content-Security-Policy" content="connect-src 'self' ${url}">`
const home=html.replace('<meta charset="utf-8">',tag=>tag+policy)
await writeFile('dist/index.html',home)
await writeFile('dist/private.html',home.replace('content="index,follow"','content="noindex,nofollow"').replace('<link rel="canonical" href="https://www.noeulcl.com/">',''))
const courier=await readFile('courier-template.html','utf8')
const courierShell=home.replace('content="index,follow"','content="noindex,nofollow"')
 .replace('<link rel="canonical" href="https://www.noeulcl.com/">','')
 .replace('</template>',()=>'</template><template id="courierTemplate">'+courier+'</template>')
await writeFile('dist/courier-shell.html',courierShell)
const waybill=await readFile('waybill-template.html','utf8')
// Use the same login and subscription checks as the seller dashboard.
const editorShell=home.replace('content="index,follow"','content="noindex,nofollow"')
 .replace('<link rel="canonical" href="https://www.noeulcl.com/">','')
 .replace('</template>',()=>'</template><template id="waybillTemplate">'+waybill+'</template>')
await writeFile('dist/waybill-shell.html',editorShell)
await writeFile('dist/robots.txt','User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://www.noeulcl.com/sitemap.xml\n')
await writeFile('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.noeulcl.com/</loc></url></urlset>\n')
for(const file of ['style.css','app.js','courier.js','courier.css','waybill.js','waybill.css','waybill-icons.LICENSE','entry.js','admin.js','admin.css','pricing.js','plans.js'])await copyFile(file,'dist/'+file)
const modules=await Promise.all(['scope.mjs','webcsv.mjs','supabase.js','auth.js'].map(file=>readFile(file,'utf8')))
await writeFile('dist/cloud.js','const [url,key]='+JSON.stringify([url,key])+';\n'+modules.join('\n;\n'))
