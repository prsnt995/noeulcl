import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises'
const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,'')
const key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim()
if((url||key)&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!/^sb_publishable_[\w-]+$/.test(key))){
 throw Error('Invalid public client configuration')
}
await mkdir('dist',{recursive:true})
// The hosted version requires sign-in. Keep offline builds independent.
const dashboard=await readFile('index.html','utf8')
const content=dashboard.match(/<body class="desk">([\s\S]*?)<script type="module" src="\/app.js">/)[1]
const html=(await readFile('login.html','utf8')).replace('</template>',()=>content+'</template>')
const policy=`<meta http-equiv="Content-Security-Policy" content="connect-src 'self' ${url}">`
await writeFile('dist/index.html',html.replace('<meta charset="utf-8">',tag=>tag+policy))
for(const file of ['style.css','app.js','entry.js','admin.js','admin.css','pricing.js','plans.js'])await copyFile(file,'dist/'+file)
const modules=await Promise.all(['scope.mjs','webcsv.mjs','supabase.js','auth.js'].map(file=>readFile(file,'utf8')))
await writeFile('dist/cloud.js','const [url,key]='+JSON.stringify([url,key])+';\n'+modules.join('\n;\n'))
