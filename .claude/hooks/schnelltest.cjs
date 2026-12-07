// Läuft nach jeder Dateiänderung durch Claude Code. Exit-Code 2 gibt Claude die Fehlermeldung zurück.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
let file='';
try{file=JSON.parse(fs.readFileSync(0,'utf8')).tool_input.file_path||''}catch{}
const rel=path.relative(root,path.resolve(root,file)).replaceAll('\\','/');
// Reine Doku-Änderungen brauchen keinen Testlauf.
if(!/^(index\.html|sw\.js|map-data\.js|lib\/.+|tests\/live\.test\.cjs|\.github\/workflows\/.+)$/.test(rel))process.exit(0);
for(const args of [['--check','sw.js'],['--test','tests/live.test.cjs']]){
 const r=spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',timeout:50000});
 if(r.status!==0){
  console.error('Schnelltest fehlgeschlagen nach Änderung an '+rel+' (node '+args.join(' ')+'):\n'+(r.stdout+r.stderr+(r.error||'')).slice(-6000));
  process.exit(2);
 }
}
