import {readFileSync,writeFileSync} from 'node:fs'
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
// Offline builds always omit live connection settings.
const js="const url='',key='';\n"+read('scope.mjs').replaceAll('export ','')+'\n'+read('webcsv.mjs').replace('export ','')+'\n'+read('auth.js').replaceAll('export ','')+'\n'+read('app.js').replace(/^import .*\n/gm,'')
writeFileSync(new URL('Noeul.html',import.meta.url),read('index.html').replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+read('style.css')+'</style>').replace('<script type="module" src="/app.js"></script>',()=>'<script type="module">'+js+'</script>'))
