const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');const h=fs.readFileSync(__dirname+'/../index.html','utf8');
test('inline scripts parse',()=>{for(const m of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(/\bsrc\s*=/.test(m[1])||/type\s*=\s*["'](?:application\/json|module)/.test(m[1]))continue;new vm.Script(m[2])}});
test('network rejects malformed payloads',()=>{const f=vm.runInNewContext(h.slice(h.indexOf('function netSafe('),h.indexOf('function netMsg('))+';netSafe');assert.equal(f({t:'pos',x:1,y:2}),true);assert.equal(f({t:'pos',x:Infinity}),false);assert.equal(f(JSON.parse('{"t":"diff","d":{"__proto__":{}}}')),false)});
test('failed backup prevents slot replacement',()=>{const c={legacyMigrationFailed:false,slotsGet:()=>[{id:'a',mode:'solo',t:2},{id:'b',mode:'solo',t:1}],backupSlot:()=>false,LS:{del:()=>{throw Error('deleted')},set:()=>{throw Error('written')}},ri:()=>10};const f=vm.runInNewContext(h.slice(h.indexOf('function slotNew('),h.indexOf('function loadSlot('))+';slotNew',c);assert.equal(f('solo'),null)});

test('network rejects invalid roots and nested nonfinite values',()=>{const f=vm.runInNewContext(h.slice(h.indexOf('function netSafe('),h.indexOf('function netMsg('))+';netSafe');for(const v of [null,[],{}, {t:123},{t:'x'.repeat(25)},{t:'diff',d:[NaN]},{t:'diff',d:{constructor:1}}])assert.equal(f(v),false)});
test('failed slot metadata write never deletes existing saves',()=>{let deleted=0;const c={legacyMigrationFailed:false,slotsGet:()=>[{id:'a',mode:'solo',t:2},{id:'b',mode:'solo',t:1}],backupSlot:()=>true,LS:{del:()=>deleted++,set:()=>false},ri:()=>10};const f=vm.runInNewContext(h.slice(h.indexOf('function slotNew('),h.indexOf('function loadSlot('))+';slotNew',c);assert.equal(f('solo'),null);assert.equal(deleted,0)});

test('backup restoration rolls back every failed write and preserves old saves',()=>{for(const fail of ['za_base_new','za_me_new','za_story_new','za_slots',null]){const data=new Map([['za_slots',[{id:'old'}]],['za_base_old',{res:{wood:9}}]]);const c={legacyMigrationFailed:false,slotsGet:()=>data.get('za_slots'),storageFail:()=>{},localStorage:{getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>{if(k===fail)throw Error('quota');data.set(k,v)}},LS:{set:(k,v)=>{if(k===fail)return false;data.set(k,v);return true},del:k=>data.delete(k)}};const f=vm.runInNewContext(h.slice(h.indexOf('function restoreLiveBackup('),h.indexOf('function backupSlot('))+';restoreLiveBackup',c);assert.equal(f({slot:{id:'backup'},base:{res:{}},me:{lvl:1},story:'1'},'new'),fail===null);assert.equal(data.get('za_base_old').res.wood,9);assert.equal(data.get('za_slots').length,fail===null?2:1);for(const k of ['za_base_new','za_me_new','za_story_new'])assert.equal(data.has(k),fail===null)}});

/* Talentbaum samt tpFix – normMe ruft ihn auf */const TPS=h.slice(h.indexOf('const SK={str:'),h.indexOf('const tpResetH='));
test('portable save roundtrip and legacy base without version',()=>{const parse=vm.runInNewContext(h.slice(h.indexOf('function parsePortableSave('),h.indexOf('function portableSaveControls('))+';parsePortableSave');const p={format:'zombie-moabit-save',version:1,slot:{id:'old',mode:'solo'},base:{res:{wood:42},wave:7},me:{lvl:3,inv:[{id:'s1',k:'w',b:'knife'}]},story:'1'};const v=parse(JSON.stringify(p),'solo');assert.equal(v.base.res.wood,42);assert.equal(v.slot.wave,7);assert.equal(v.slot.id,undefined);assert.equal(v.story,'1');for(const bad of [{...p,version:2},{...p,me:{lvl:1,inv:[null]}},{...p,me:{...p.me,sk:null}},{...p,me:{...p.me,sk:{vit:'3'}}},{...p,base:{res:{wood:-1}}},{...p,slot:{mode:'multi'}}])assert.throws(()=>parse(JSON.stringify(bad),'solo'));assert.throws(()=>parse('{','solo'));assert.throws(()=>parse(' '.repeat(2000001),'solo'));assert.throws(()=>parse(JSON.stringify(p).replace('"wood":42','"__proto__":{}'),'solo'));});

test('legacy migration retries without committing partial slot metadata',()=>{for(const key of ['za_base_gsoloold','za_me_gsoloold','za_slots']){const data=new Map([['za_base_solo',{res:{wood:8}}],['za_me',{lvl:4}]]);let fail=key;const c={LS:{get:k=>data.get(k),set:(k,v)=>{if(k===fail)return false;data.set(k,v);return true}}};const f=vm.runInNewContext(h.slice(h.indexOf('let legacyMigrationFailed='),h.indexOf('function slotTouch('))+';({get:slotsGet,failed:()=>legacyMigrationFailed})',c);f.get();assert.equal(f.failed(),true);assert.equal(data.has('za_slots'),false);assert.equal(data.get('za_base_solo').res.wood,8);fail=null;assert.equal(f.get().length,1);assert.equal(f.failed(),false);assert.equal(data.get('za_me_gsoloold').lvl,4);assert.equal(data.get('za_slots').length,1)}});

test('service worker network and offline fallback survive cache failures',async()=>{const src=fs.readFileSync(__dirname+'/../sw.js','utf8');for(const scenario of ['online','open-fail','put-fail','offline-nav','offline-asset','match-fail','offline-open-fail','cached']){const handlers={};let puts=0;const page={page:true},cached={cached:true},response={ok:true,status:200,type:'basic',headers:{get:()=>null},clone:()=>({})};const cache={put:async()=>{puts++;if(scenario==='put-fail')throw Error('quota')},match:async k=>{if(scenario==='match-fail')throw Error('cache');return scenario==='cached'?cached:k==='./index.html'?page:undefined}};vm.runInNewContext(src,{URL,Response,location:{origin:'https://game.test'},self:{registration:{scope:'https://game.test/game/'},addEventListener:(k,v)=>handlers[k]=v},caches:{open:async()=>{if(scenario.includes('open-fail'))throw Error('cache');return cache}},fetch:async()=>{if(!['online','open-fail','put-fail'].includes(scenario))throw Error('offline');return response}});let p;handlers.fetch({request:{url:'https://game.test/game/a',method:'GET',mode:scenario==='offline-nav'?'navigate':'cors',headers:{has:()=>false}},respondWith:v=>p=v});const result=await p;if(['online','open-fail','put-fail'].includes(scenario))assert.equal(result,response);else if(scenario==='offline-nav')assert.equal(result,page);else if(scenario==='cached')assert.equal(result,cached);else assert.equal(result.status,503);assert.equal(puts,['online','put-fail'].includes(scenario)?1:0)}});

const AFF=vm.runInNewContext(h.slice(h.indexOf('function afxFix('),h.indexOf('\n',h.indexOf('function afxFix(')))+';afxFix',{AFX:{dmg:{v:[3,9]}},isFinite,clamp:(n,a,b)=>Math.max(a,Math.min(b,n)),Object,Array});
test('service worker precaches a deployment from its own scope without reusing the HTTP cache',async()=>{
 const handlers={};
 const scope='https://game.test/zombie-moabit/';
 let requests,activated=false;
 vm.runInNewContext(fs.readFileSync(__dirname+'/../sw.js','utf8'),{
  URL,Request,
  self:{registration:{scope},addEventListener:(name,fn)=>handlers[name]=fn,
   skipWaiting:()=>{activated=true}},
  caches:{open:async()=>({addAll:async entries=>{requests=entries}})}
 });
 let installed;
 handlers.install({waitUntil:promise=>{installed=promise}});
 await installed;
 assert.equal(activated,true);
 assert.deepEqual(Array.from(requests,r=>[r.url,r.cache]),['','index.html','manifest.webmanifest','icon-192.png','icon-512.png',...['rig.js','mann.bin','mann2.bin','frau.bin','zwalk.bin','zrun.bin','zbrute.bin','rex.bin','weste.bin','ueberlebender.bin','ueberlebender-rucksack.bin'].map(f=>'models/'+f)].map(path=>[scope+path,'reload']));
});
test('frame benchmark ignores hidden, zero and negative intervals',()=>{const line=h.slice(h.indexOf('function loop(now)'),h.indexOf('function loop(now)')+1800);const code=line.slice(line.indexOf('if(BENCH.on'),line.indexOf('if(now-last>2500)'));for(const [now,hidden,expected] of [[116,false,1],[100,false,0],[90,false,0],[116,true,0],[600,false,0]]){const c={now,last:100,document:{hidden},BENCH:{on:true,t:[]}};vm.runInNewContext(code,c);assert.equal(c.BENCH.t.length,expected)}});

test('network packet schemas reject malformed rows and state containers',()=>{const f=vm.runInNewContext(h.slice(h.indexOf('function netSafe('),h.indexOf('function netMsg('))+';netSafe');for(const m of [{t:'ocs',l:[null]},{t:'ocs',l:[[1,2,3]]},{t:'dr',l:[[1,2,3,'wood',4,5,6,7]]},{t:'dr',l:[[1,2,3,'wood',4]]},{t:'zs',z:[[1,0,2,3,4,5,6,7]],ac:[[1,2]]},{t:'zs',z:[],ac:[null]},{t:'diff',d:{res:{wood:2}}},{t:'diff',d:{res:{wood:'2'}}},{t:'base',b:{res:{}}},{t:'base',b:{res:[]}}].map((m,i)=>[m,[1,2,4,6,8].includes(i)]))assert.equal(f(m[0]),m[1],JSON.stringify(m[0]))});

test('closed connections cannot dispatch late packets',()=>{const src=h.slice(h.indexOf('function netMsg('),h.indexOf('/* ---------- Spielstände'));const c={netSafe:()=>true};const f=vm.runInNewContext(src+';netMsg',c);assert.doesNotThrow(()=>f({t:'pos'},null));assert.doesNotThrow(()=>f({t:'pos'},{open:false}));});

test('character cleanup is suspended when migration fails',()=>{const src=h.slice(h.indexOf('const keys=[],savedSlots=slotsGet();'),h.indexOf("if(!m0)toast('Neuer Charakter"));let reads=0,deletes=0;const c={slotsGet:()=>{reads++;return []},legacyMigrationFailed:true,localStorage:{length:5,key:i=>'za_me_'+i},LS:{get:()=>({t:0}),del:()=>deletes++},gid:'current'};vm.runInNewContext(src,c);assert.equal(reads,1);assert.equal(deletes,0)});

test('loaded characters default malformed skills and inventory fields',()=>{
 const source=TPS+h.slice(h.indexOf('function normMe('),h.indexOf('let base=fixBase(defBase())'));
 const inv=[
  {id:'s1',k:'w',b:'knife'},
  {id:'s2',k:'w',b:'knife',r:2,u:7},
  {id:'s3',k:'w',b:'knife',r:99,u:-1}
 ];
 const me={inv,sk:null};
 const normalize=vm.runInNewContext(source+';normMe',{
  me, OLDW:{}, WPN:{knife:{}},ARM:{},afxFix:AFF, RAR:[{},{},{},{},{}],
  clamp:(n,min,max)=>Math.max(min,Math.min(max,n))
 });
 normalize();
 assert.equal(Object.keys(me.sk).length,0);
 /* Grau ist neu ganz unten, alte Teile rücken genau einmal um eins auf */assert.deepEqual(inv.map(({r,u})=>[r,u]),[[1,0],[3,7],[1,0]]);normalize();assert.deepEqual(inv.map(({r,u})=>[r,u]),[[1,0],[3,7],[1,0]]);
});

test('slot creation without confirmation cannot replace a save added by another tab',()=>{
 const slots=[{id:'one',mode:'solo',t:1},{id:'two',mode:'solo',t:2}];
 const source=h.slice(h.indexOf('function slotNew('),h.indexOf('function loadSlot('));
 const create=vm.runInNewContext(source+';slotNew',{
  legacyMigrationFailed:false,
  slotsGet:()=>slots,
  backupSlot:()=>assert.fail('replacement was not confirmed'),
  LS:{set:()=>assert.fail('slot metadata was overwritten')},
  ri:()=>10
 });
 assert.equal(create('solo',false),null);
});

test('slot replacement stops when the locked target is no longer the oldest',()=>{
 const source=h.slice(h.indexOf('function slotNew('),h.indexOf('function loadSlot('));
 const create=vm.runInNewContext(source+';slotNew',{
  legacyMigrationFailed:false,
  slotsGet:()=>[{id:'previous-target',mode:'solo',t:3},{id:'other',mode:'solo',t:2}],
  backupSlot:()=>assert.fail('an unlocked save would be replaced'),
  LS:{set:()=>assert.fail('slot metadata was overwritten')},
  ri:()=>10
 });
 assert.equal(create('solo',true,['previous-target']),null);
});

test('a disconnected multiplayer guest cannot persist the shared base or host slot metadata',()=>{
 const sync=h.slice(h.indexOf('function ownsLocalBase('),h.indexOf('async function flush('));
 const touch=h.slice(h.indexOf('function slotTouch('),h.indexOf('function restoreLiveBackup('));
 for(const scenario of [
  {mode:'multi',standalone:true,host:false,writes:[]},
  {mode:'multi',standalone:true,host:true,writes:['za_base_shared','za_slots']},
  {mode:'solo',standalone:true,host:false,writes:['za_base_shared','za_slots']},
  {mode:'multi',standalone:false,host:false,writes:['za_base_shared','za_slots']}
 ]){
  const writes=[];
  const base={wave:1};
  const save=(key)=>writes.push(key);
  vm.runInNewContext(sync+touch+';op(base=>base.wave++);slotTouch()',{
   mode:scenario.mode,window:{__SA:scenario.standalone},NET:{on:false,host:scenario.host},
   GID:'shared',base,baseRef:null,fixBase(){},netLost(){},localStorage:{setItem:save},
   legacyMigrationFailed:false,slotsGet:()=>[{id:'shared'}],me:{lvl:2},LS:{set:save}
  });
  assert.equal(base.wave,2);
  assert.deepEqual(writes,scenario.writes);
 }
});

test('host takeover releases the save lock if the previous host returns while it waits',async()=>{
 const source=h.slice(h.indexOf('async function netTakeover('),h.indexOf('// Alter Host'));
 const NET={busy:false,on:true,host:false,code:'ROOM',hostConn:{last:1}};
 let released=false;
 const takeover=vm.runInNewContext(source+';netTakeover',{
  NET,base:{gid:'shared'},GID:'shared',
  reserveMultiplayerSlot:async id=>{
   assert.equal(id,'shared');
   NET.hostConn.last=2;
   return ()=>{released=true};
  }
 });
 await takeover();
 assert.equal(released,true);
 assert.equal(NET.host,false);
 assert.equal(NET.busy,false);
});

test('guest releases a late slot reservation when its connection is no longer current',async()=>{
 const source=h.slice(h.indexOf('function netClientSetup('),h.indexOf('function netLst('));
 const NET={joining:true,on:false},MQ={};
 let released=false;
 const setup=vm.runInNewContext(source+';netClientSetup',{
  NET,MQ,TOP:'test/',joinHi:()=>({t:'hi'}),uid:'Tester',P:{col:'red'},me:{lvl:1},PV:7,GID:null,
  mqPub(){},mqSub(){},netSafe:()=>true,
  netMsg:()=>assert.fail('stale connection was allowed to load the save'),
  reserveMultiplayerSlot:async id=>{
   assert.equal(id,'shared');
   NET.hostConn=null;
   return ()=>{released=true};
  }
 });
 setup('ROOM','guest');
 await MQ.onMsg('test', {t:'base',b:{gid:'shared',res:{}}});
 assert.equal(released,true);
 assert.equal(NET.on,false);
 assert.equal(NET.releaseMultiplayerSlot,undefined);
});

test('zombie strike and hit reaction animate smoothly without repeated retriggers',()=>{
 const src=h.slice(h.indexOf('function zStrike('),h.indexOf('function zPose('));
 const c={gt:0,P:{x:0,y:0}};const f=vm.runInNewContext(src+';({zStrike,zReact})',c);
 const z={lunge:1,x:10,y:0,dir:Math.PI,type:'walker',hit:0},u={};
 const at=t=>{c.gt=t;return f.zStrike(z,u)};
 assert.equal(at(0),0);
 assert.ok(at(.035)>0&&at(.035)<1,'strike eases in');
 assert.equal(at(.12),1);
 z.lunge=.6;at(.15);z.lunge=1;at(.2);
 assert.equal(u.atkN,1,'repeated network lunge flags inside one strike do not restart it');
 assert.ok(at(.4)<1&&at(.4)>0);assert.equal(at(.6),0);
 z.lunge=0;at(.7);z.lunge=1;at(.71);assert.equal(u.atkN,2);
 const v={};z.hit=.14;z.hkx=-1;z.hky=0;z.hpw=1;c.gt=1;f.zReact(z,v);
 assert.ok(v.hF>.99,'push toward the facing direction is a forward push');
 c.gt=1.05;assert.ok(f.zReact(z,v)>.9);c.gt=1.3;const mid=f.zReact(z,v);assert.ok(Math.abs(mid)<.5);
 c.gt=1.7;assert.equal(f.zReact(z,v),0);
 const b={};const boss={...z,type:'boss'};c.gt=2;boss.hit=.14;f.zReact(boss,b);c.gt=2.05;assert.ok(f.zReact(boss,b)<.5,'heavy zombies flinch less');
});

test('noise marks only zombies that start investigating and keeps wave zombies on their path',()=>{
 const start=h.indexOf('function makeNoise(');const src=h.slice(start,h.indexOf('}}}',start)+3);
 const zs=[{x:0,y:0},{x:10,y:0,nt:5,qT:-1},{x:20,y:0,aggro:3},{x:30,y:0,w:true},{x:900,y:0}];
 const c={gt:4,CRIT:[],WX:{rain:0},isCl:()=>false,carNoise:()=>{},zs,dist:(a,b,x,y)=>Math.hypot(a-x,b-y),rr:(a,b)=>(a+b)/2};
 vm.runInNewContext(src+';makeNoise(0,0,400)',c);
 assert.equal(zs[0].qT,4,'idle zombie shows it heard the noise');
 assert.equal(zs[1].qT,-1,'already investigating zombie is not marked again');
 assert.equal(zs[2].qT,undefined,'aggressive zombie keeps hunting without a question mark');
 assert.equal(zs[3].nt,undefined,'wave zombie ignores noise');
 assert.equal(zs[4].nt,undefined,'zombie outside the radius ignores noise');
 assert.ok(zs[0].nt>0&&zs[1].nt>0&&zs[2].nt>0);
});

test('hit markers replace the same-frame hit with a kill marker and stay bounded',()=>{
 const start=h.indexOf('let hitMk=[];');const src=h.slice(start,h.indexOf('\n',start));
 const c={gt:1};vm.runInNewContext(src+';this.api={get:()=>hitMk,hitMark}',c);
 c.api.hitMark(5,5,0);c.gt=2;c.api.hitMark(5,5,0);c.api.hitMark(9,9,1);
 assert.equal(JSON.stringify(c.api.get().map(m=>[m.t,m.k])),'[[1,0],[2,1]]');
 for(let i=0;i<30;i++){c.gt=3+i;c.api.hitMark(i,i,0)}
 assert.equal(c.api.get().length,12);
});

test('multiplayer zombie flags carry hit, notice and noise cues to guests once per event',()=>{
 const start=h.indexOf('function zNetFx(');const src=h.slice(start,h.indexOf('function zMark('));
 const c={gt:10,performance:{now:()=>c.gt*1000}};const f=vm.runInNewContext(src+';({zNetFx,zNetIn})',c);
 const host={hkT:9.9,alT:9.7,qT:-9};assert.equal(f.zNetFx(host),4|32);
 host.qT=9.8;assert.equal(f.zNetFx(host)&64,64);c.gt=11;assert.equal(f.zNetFx(host),0);
 const g={};c.gt=20;f.zNetIn(g,4|32,Math.round(Math.PI/2*100));
 assert.equal(g.hit,.14);assert.ok(Math.abs(g.hky-1)<.01);assert.equal(g.alT,20);assert.equal(g.qT,undefined);
 g.hit=.05;c.gt=20.15;f.zNetIn(g,4|32,157);assert.equal(g.hit,.05,'a held flag does not retrigger');{const s={};f.zNetIn(s,4,157);s.hit=.02;c.gt=20.5;f.zNetIn(s,4,157);assert.equal(s.hit,.02);f.zNetIn(s,4,314);assert.equal(s.hit,.14,'under permanent fire a new direction is a new hit');assert.ok(s.hkx<-.99);c.gt=20.15}assert.equal(g.alT,20);
 f.zNetIn(g,0,0);c.gt=20.3;f.zNetIn(g,64,0);assert.equal(g.qT,20.3);
 const own={hkT:30};c.gt=30.1;f.zNetIn(own,4,0);assert.equal(own.hit,undefined,'own local hit is not shown twice');
 const pkt=h.slice(h.indexOf('function netSendZs('),h.indexOf('function netApplyZs('));assert.match(pkt,/zNetFx\(q\)/);
 assert.match(h,/rl:P\.rl>0&&P\.rlMax>0/);assert.equal((h.match(/rl:clamp\(\+s\.rl\|\|0,0,1\)/g)||[]).length,2);
});

test('peer shots are cosmetic bullets and impacts differ per weapon',()=>{
 const start=h.indexOf('const IMP=');const src=h.slice(start,h.indexOf('function burst(',start));
 const parts=[],bullets=[];let n=0;const c={parts,bullets,P:{x:0,y:0},WPN:{pistol:{ty:'r',ra:300,g:'pistol'},shotgun:{ty:'r',ra:220,p:6,g:'shotgun'},rpg:{ty:'r',ex:95,g:'rpg'},bat:{ty:'m'}},dist:(a,b,x,y)=>Math.hypot(a-x,b-y),rr:(a,b)=>(a+b)/2,burst:(x,y,col,k)=>{n+=k},PCAP:420,matAt:()=>c.mat||'stone'};
 const f=vm.runInNewContext(src+';({bImpact,peerShot})',c);
 f.peerShot(10,10,0,'shotgun');assert.equal(bullets.length,6);assert.ok(bullets.every(b=>b.c===1&&b.dmg===0&&b.p===0&&b.g==='shotgun'));
 f.peerShot(10,10,0,'rpg');f.peerShot(10,10,0,'bat');f.peerShot(5000,10,0,'pistol');assert.equal(bullets.length,6,'no rockets, melee or far shots');
 const count=g=>{n=0;parts.length=0;f.bImpact(0,0,{vx:1,vy:0,g},0);return n+parts.length};
 assert.ok(count('ak')>count('pistol'));assert.ok(count('pistol')>count('shotgun'));
 parts.length=0;f.bImpact(0,0,{vx:1,vy:0,g:'ak'},{x:0,y:0,r:10});assert.ok(parts.length>=6&&parts.every(p=>p.vx>0),'exit spray follows the shot');
 /* G58: Material bestimmt den Einschlag */const mat=m=>{c.mat=m;parts.length=0;n=0;f.bImpact(0,0,{vx:1,vy:0,g:'pistol'},0);return parts.slice()};
 assert.ok(mat('wood').some(p=>p.g&&p.col==='#8a5a2e'),'wood splinters');assert.ok(mat('metal').some(p=>p.col==='#ffe9a0'&&p.life<=.2),'metal sparks');assert.ok(mat('stone').some(p=>p.dust),'concrete dust');
});

test('wall damage stages only at night and are part of the base rebuild signature',()=>{
 const start=h.indexOf('function wallDmgStage(');const src=h.slice(start,h.indexOf('\n',start));
 const c={phase:'night',wallHp:100,base:{b:{wall:1}},wallMax:()=>100};const f=vm.runInNewContext(src+';wallDmgStage',c);
 assert.equal(f(),0);c.wallHp=60;assert.equal(f(),1);c.wallHp=20;assert.equal(f(),2);c.wallHp=0;assert.equal(f(),0,'a fallen wall uses the existing broken state');
 c.wallHp=20;c.phase='day';assert.equal(f(),0);
 assert.match(h.slice(h.indexOf('function baseSig('),h.indexOf('function wallDmgStage(')),/wallDmgStage\(\)/);
});

test('zombie alarm reaches idle roamers once, screamers rally waves, and scream cues sync',()=>{
 const start=h.indexOf('function zAlarm(');const src=h.slice(start,h.indexOf('function zMark('));
 const zs=[];const fx=[];const c={gt:5,zs,fx,P:{x:0,y:0},shake:0,dist:(a,b,x,y)=>Math.hypot(a-x,b-y),rr:()=>0,sfx:()=>{}};
 const f=vm.runInNewContext(src+';({zAlarm,zScream,screamAI})',c);
 const src0={x:0,y:0,rise:1},idle={x:100,y:0,rise:1},hunting={x:120,y:0,rise:1,hu:true,aggro:7},far={x:400,y:0,rise:1},wave={x:150,y:0,rise:1,w:true};
 zs.push(src0,idle,hunting,far,wave);
 assert.equal(f.zAlarm(src0,200,50,60,0),1);
 assert.equal(idle.alF,5);assert.equal(idle.aggro,5);assert.equal(idle.nx,50);assert.ok(idle.nt>0);
 assert.equal(far.aggro,undefined);assert.equal(wave.frz,undefined,'normal alarms leave wave zombies alone');assert.equal(hunting.alF,undefined);
 const scr={x:0,y:0,rise:1,type:'screamer'};zs.push(scr);
 const n=f.zScream(scr,10,10);assert.ok(n>=4);assert.equal(wave.frz,4);assert.equal(far.aggro,9);assert.equal(scr.scT,5);assert.equal(fx.length,1);
 const s2={x:0,y:0,scr:-1};let sp=f.screamAI(s2,{x:100,y:0},100,true,60,.1);assert.ok(sp<0,'keeps its distance');
 assert.equal(f.screamAI(s2,{x:200,y:0},200,true,60,.1),0);assert.equal(f.screamAI(s2,{x:400,y:0},400,true,60,.1),60);
 const net=h.slice(h.indexOf('function zNetFx('),h.indexOf('function zAlarm('));assert.match(net,/scT\?\?-9\)<\.45\?128/);assert.match(net,/f&128&&!z\.fS/);
 assert.match(h,/screamer:\{hp:40/);assert.ok(h.indexOf("screamer:{hp")>h.indexOf("biker:{hp"),'new type is appended so network type indices stay stable');
});

test('resident production fills over time, scales with housing and survives base cleanup',()=>{
 const start=h.indexOf('function prodAmt(');const src=h.slice(start,h.indexOf('\n',start));
 const now=Date.now();const c={Date:{now:()=>now},base:null};const f=vm.runInNewContext(src+';prodAmt',c);
 assert.deepEqual({...f({b:{housing:0},gh:{p:0}})},{wood:0,metal:0,f:0});
 const at=(min,l,w=0)=>({...f({b:{housing:l,workshop:w},gh:{p:now-min*60000}})});
 assert.equal(at(1,1).wood,2);assert.equal(at(1,1).metal,1);assert.equal(at(60,1).wood,10,'capped');assert.equal(at(60,1).metal,5);
 assert.equal(at(60,3).wood,30);assert.equal(at(2.5,1).f,.5);assert.ok(at(4,1,4).metal>at(4,1).metal,'workshop speeds up metal');
 assert.equal(at(1e6,1).wood,10,'missing timestamp or old saves give one full crate');
 assert.match(h,/\/\^\(\[0-5\]\|p\)\$\/\.test\(k\)/,'fixBase keeps the production timestamp');
});
test('turrets prefer dangerous zombies and zombies at the wall, but keep range limits',()=>{
 const start=h.indexOf('const TPRI=');const src=h.slice(start,h.indexOf('function drawTurAim('));
 const c={zs:[],BX:0,BY:0,BH:100,sicht:(x,y,z)=>!z.hid,turRange:()=>300,dist:(a,b,x,y)=>Math.hypot(a-x,b-y)};const f=vm.runInNewContext(src+';turPick',c);
 const t={x:0,y:-300};const w={type:'walker',x:0,y:-250},s={type:'screamer',x:0,y:-200},far={type:'screamer',x:0,y:200};c.zs.push(w,s,far);
 assert.equal(f(t,1),s,'screamer beats a closer walker');
 s.dead=1;assert.equal(f(t,1),w,'dead targets are ignored');
 c.zs.length=0;const a={type:'walker',x:130,y:-300},b={type:'walker',x:0,y:-140};c.zs.push(a,b);assert.equal(f(t,1),b,'zombie at the wall beats a slightly closer one outside');
 c.zs.length=0;c.zs.push(far);assert.equal(f(t,1),null,'targets outside the range are ignored');
 assert.ok(h.includes('drawTurAim();drawHitMk();'));
});
test('shock and fire traps run on the host and send their effects to guests',()=>{
 const src=h.slice(h.indexOf('/* Neue Fallen:'),h.indexOf('/* Ende Fallen-Effekte */'));
 const sent=[],hits=[],gone=[];const c={base:{traps:[{id:'s',k:'shock',x:0,y:0},{id:'f',k:'fire',x:500,y:0}]},zs:[],dist:(a,b,x,y)=>Math.hypot(a-x,b-y),TRAP:{shock:{hp:2},fire:{hp:4}},trapHp:{},trapGone:t=>gone.push(t.id),mode:'multi',isCl:()=>false,NET:{conns:[{open:true,send:m=>sent.push(m)}]},gt:0,burst:()=>{},sfx:()=>{},fx:[],shake:0,P:{x:0,y:0},clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),Math};
 c.hurtZ=(z,d)=>hits.push([z.id,d]);
 vm.runInNewContext(src+';this.api={trapTick,trapS,tFxIn,get n(){return tfxN},get fire(){return tFire}}',c);const A=c.api;
 for(let i=0;i<4;i++)c.zs.push({id:i,x:10+i*12,y:0,rise:1});c.zs.push({id:9,x:200,y:0,rise:1});
 A.trapTick(.1);assert.deepEqual(hits.map(x=>x[0]),[0,1,2],'three nearest zombies in range are shocked');assert.ok(c.zs[0].stn>0&&!c.zs[3].stn);
 assert.equal(sent.length,1);assert.equal(sent[0].t,'tfx');assert.equal(sent[0].k,'zap');assert.equal(sent[0].l.length,3);
 A.trapTick(.5);assert.equal(hits.length,3,'cooldown between discharges');
 A.trapTick(1);assert.equal(hits.length,6);assert.deepEqual(gone,['s'],'shock trap is used up after its charges');
 hits.length=0;c.zs.push({id:7,x:510,y:0,rise:1});const S=A.trapS(c.base.traps[1]);S.on=1;c.trapHp.f=0;
 A.trapTick(.1);A.trapTick(.3);A.trapTick(.3);assert.equal(hits.filter(x=>x[0]===7).length,2,'fire burns every half second');
 A.trapTick(.5);assert.ok(gone.includes('f'),'empty fire trap disappears after its last fire');
 const n0=A.n;A.tFxIn({k:'fire',x:1,y:2,d:99});assert.equal(A.n,n0+1);assert.ok(A.fire.at(-1).e<=8);A.tFxIn({k:'zap',x:'a',y:1});assert.equal(A.n,n0+1,'invalid effects are ignored');
 const safe=vm.runInNewContext(h.slice(h.indexOf('function netSafe('),h.indexOf('function netMsg('))+';netSafe');
 assert.equal(safe({t:'tfx',k:'zap',x:1,y:2,l:[[1,2]]}),true);assert.equal(safe({t:'tfx',k:'zap',x:1,y:2,l:[[1,2],[1,2],[1,2],[1,2]]}),false);assert.equal(safe({t:'tfx',k:'fire',x:'1',y:2}),false);
 for(const k of ['shock','fire'])assert.ok(h.includes(`${k}:{n:`));
});
test('a wandering horde follows a road, is kept alive while travelling and leaves loot when wiped out',()=>{
 const src=h.slice(h.indexOf('/* Wandernde Horde'),h.indexOf('let dropN=0;function dropRes('));
 const toasts=[],sent=[],sup=[];let id=0;
 const c={isCl:()=>false,started:true,phase:'day',base:{wave:6},zMay:()=>true,zs:[],rr:(a,b)=>(a+b)/2,ri:(a,b)=>a,Math,plPos:()=>[{x:0,y:0}],dist:(a,b,x,y)=>Math.hypot(a-x,b-y),freeC:()=>true,isUG:()=>false,BX:-5000,BY:-5000,BH:100,
  MAP:{roads:[{c:1,p:[1000,0,1500,0]},{c:1,p:[1500,0,1500,600]}]},gt:0,toast:(m)=>toasts.push(m),sfx:()=>{},netSend:m=>sent.push(m),addSupply:(...a)=>sup.push(a),
  mkZ:(type,x,y)=>({id:++id,type,x,y})};
 c.minPl=(x,y,PL)=>Math.min(...PL.map(q=>Math.hypot(q.x-x,q.y-y)));
 vm.runInNewContext(src+';this.api={hordeStart,hordeUpd,hordeNet,get H(){return HRD},get C(){return hrdC}}',c);const A=c.api;
 assert.equal(A.hordeStart(),1);assert.equal(c.zs.length,11,'8 + wave/2 zombies');assert.ok(c.zs.some(z=>z.type==='brute')&&c.zs.some(z=>z.type==='screamer'));
 assert.ok(c.zs.every(z=>z.hrd===A.H.id));assert.equal(A.H.pts.length,3,'connected roads are chained');assert.equal(toasts.length,1);
 for(const z of c.zs){z.x=A.H.x;z.y=A.H.y}const x0=A.H.x;A.hordeUpd(1);assert.ok(A.H.x>x0,'anchor advances while the group keeps up');
 for(const z of c.zs){z.x=A.H.x-400;z.y=0}const x1=A.H.x;A.hordeUpd(1);assert.equal(A.H.x,x1,'anchor waits for the group');
 for(const z of c.zs)z.dead=1;A.hordeUpd(1);assert.equal(A.H,null);assert.equal(sup.length,1,'loot crate after wipe');assert.equal(sent[0].t,'sup');assert.equal(sent[0].h,1);
 A.hordeNet([5,6]);assert.deepEqual(JSON.parse(JSON.stringify(A.C)),{x:5,y:6});const n=toasts.length;A.hordeNet([7,8]);assert.equal(toasts.length,n,'guest is told only once');A.hordeNet(0);assert.equal(A.C,null);
 assert.match(h,/zs=zs\.filter\(z=>!z\.dead&&!\(!z\.w&&!z\.hrd&&[^)]*minPl\(z\.x,z\.y,PL\)>1900\)\)/,'travelling horde is not culled');
});
test('web fonts never block the page from starting',()=>{
 for(const m of h.matchAll(/<link\b[^>]*fonts\.googleapis\.com\/css[^>]*>/g)){if(h.slice(m.index-10,m.index).includes('<noscript>'))continue;assert.match(m[0],/media="print"/);assert.match(m[0],/onload="this\.media='all'"/)}
});
test('raiders keep distance, shoot visible shots and only hurt players in the line of fire',()=>{
 const src=h.slice(h.indexOf('/* Plünderer:'),h.indexOf('/* Besondere Orte'));
 const fx=[],hurt=[],net=[];let wall=false;
 const c={rr:(a,b)=>(a+b)/2,Math,tFx:m=>fx.push(m),makeNoise:()=>{},los:()=>true,plPos:()=>[{x:0,y:0,c:null},{x:0,y:-500,c:'g1'}],freeC:()=>!wall,covF:()=>1,clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),netHurt:(id,d)=>net.push([id,d]),playerHurt:d=>hurt.push(d)};
 vm.runInNewContext(src+';this.api={raidAI,rbulUpd,get rbul(){return rbul}}',c);const A=c.api;
 const z={type:'raider',id:3,x:200,y:0,dmg:9,atk:0};const T={x:0,y:0};
 assert.equal(A.raidAI(z,T,200,true,60,.1),0,'holds position at medium range');assert.equal(fx.length,0);assert.ok(z.atk>0,'never bites');
 A.raidAI(z,T,200,true,60,1);assert.equal(fx.length,1);assert.equal(fx[0].k,'rsh');assert.equal(fx[0].w,'mp5');assert.equal(A.rbul.length,1);
 assert.ok(A.raidAI(z,T,100,true,60,.01)<0,'backs off when too close');
 for(let i=0;i<10&&A.rbul.length;i++)A.rbulUpd(.05);assert.equal(hurt.length,1,'bullet hits the host player');assert.ok(Math.abs(hurt[0]-9)<1e-9);
 const b={type:'raidboss',id:4,x:0,y:-300,dmg:15,atk:0};A.raidAI(b,{x:0,y:-500},200,true,50,5);assert.equal(A.rbul.length,4,'leader fires a shotgun spread');
 for(let i=0;i<10&&A.rbul.length;i++)A.rbulUpd(.05);assert.ok(net.length>=1&&net.every(([id,d])=>id==='g1'&&Math.abs(d-5)<1e-9),'guest hits go to the guest');
 wall=true;A.raidAI(z,T,200,true,60,5);A.rbulUpd(.05);assert.equal(A.rbul.length,0,'walls stop raider bullets');
 assert.equal(A.raidAI({type:'raider',id:5,x:900,y:0,dmg:9,atk:0},T,900,false,60,5),60,'no shots out of range');
});
test('special places pick landmarks, get occupied by raiders and pay a bonus after liberation',()=>{
 const src=h.slice(h.indexOf('/* Besondere Orte'),h.indexOf('function mkZ('));const toasts=[];let id=0;
 const B={wave:5,sp:{}};const c={blds:[{id:'b2',kind:'bank',x:1000,y:1000,w:100,h:100},{id:'b1',kind:'bank',x:2000,y:2000,w:100,h:100,door:[2050,2100],dn:[0,1]},{id:'b5',kind:'apo',x:100,y:100,w:40,h:40}],BX:1,BY:1,WW:5000,WH:5000,MC:10,MW:500,fdist:new Proxy([],{get:(t,k)=>k==='length'?0:0}),
  dist:(a,b,x,y)=>Math.hypot(a-x,b-y),freeC:()=>true,isUG:()=>false,base:B,started:true,isCl:()=>false,rr:(a,b)=>a,ri:(a,b)=>a,Math,Date,zs:[],plPos:()=>[{x:0,y:0}],minPl:(x,y,PL)=>Math.min(...PL.map(q=>Math.hypot(q.x-x,q.y-y))),
  op:f=>f(B),mkZ:(type,x,y)=>({type,x,y,id:++id}),toast:m=>toasts.push(m),P:{x:0,y:0},evBusy:()=>false};
 vm.runInNewContext(src+';this.api={spots,spotSt,spotsUpd,spotsWatch}',c);const A=c.api;
 const S=A.spots();assert.equal(S.length,1,'apo too close to base is skipped');assert.equal(S[0].k,'bank');assert.deepEqual([S[0].x,S[0].y],[2050,2152],'first building by id, in front of its door');
 A.spotsWatch();A.spotsUpd(999);assert.equal(B.sp.sp0.o,1);assert.deepEqual(c.zs.map(z=>z.type),['raider','raider','raider','raidboss']);assert.ok(c.zs.every(z=>z.gp==='sp0'));
 A.spotsWatch();assert.match(toasts.at(-1),/besetzt/);
 A.spotsUpd(1);assert.equal(B.sp.sp0.o,1,'still occupied while raiders live');
 for(const z of c.zs)z.dead=1;A.spotsUpd(1);assert.deepEqual(JSON.parse(JSON.stringify(B.sp.sp0)),{r:0,o:0,b:1});A.spotsWatch();assert.match(toasts.at(-1),/befreit/);
 assert.match(h,/b\.sp=b\.sp&&typeof b\.sp==='object'/);assert.match(h,/for\(const k of \['camp','sp','names','ort'\]\)\{const v=objDiff/,'guests send changed fields of the places');
});
test('the trader caravan moves by clock along its route, waits at the base and leaves again',()=>{
 const src=h.slice(h.indexOf('/* Händlerkarawane'),h.indexOf('function mkZ('));
 const c={dist:(a,b,x,y)=>Math.hypot(a-x,b-y),clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),rr:(a,b)=>a,Math,Date,base:{b:{armory:0}},WPN:{pistol:{n:'P',t:1},rpg:{n:'R',t:5}},ARM:{helm1:{n:'H',t:1},tshirt:{n:'T',t:0}},ri:(a,b)=>a,fameK:()=>1};
 vm.runInNewContext(src+';this.api={caraPos,caraAt,caraEnd,caraOffers}',c);const A=c.api;
 const car={id:'c1',t0:0,pts:[[0,0],[450,0],[450,450]],of:[]};
 assert.equal(A.caraPos(car,-1),null);const go=A.caraPos(car,5000);assert.equal(go.ph,'go');assert.equal(go.d,225);
 const at=A.caraAt(car,600);assert.deepEqual([at.x,at.y],[450,150]);
 const stay=A.caraPos(car,30000);assert.equal(stay.ph,'stay');assert.equal(stay.d,900);assert.equal(stay.left,170);
 const back=A.caraPos(car,(20+180+2)*1000);assert.equal(back.ph,'leave');assert.equal(back.back,1);assert.equal(back.d,810);
 assert.equal(A.caraPos(car,A.caraEnd(car)+1),null,'gone after leaving');
 const of=A.caraOffers();assert.equal(of.length,2,'only items up to armory tier + 2, never tier 0');assert.ok(of.every(o=>o.r>=2&&o.p>0&&o.s===0));
 assert.match(h,/for\(const k of \['sreq','gh','bq','car','furn','vt'\]\)/);assert.match(h,/b\.car=b\.car&&typeof b\.car==='object'/);
});
test('the event display lists horde, raiders, supplies, caravan and survivor with distance and priority',()=>{
 const src=h.slice(h.indexOf('/* Ereignisanzeige'),h.indexOf('function minimap('));
 const car={id:'c1',t0:0,pts:[[0,0],[240,0]],of:[]};
 const c={dist:(a,b,x,y)=>Math.hypot(a-x,b-y),Math,Date,started:true,zs:[],vtBossN:()=>'',P:{x:0,y:0},hrdC:null,bfB:()=>null,supplies:[{x:0,y:240,cd:0},{x:5,y:5,cd:9}],base:{car:null,sreq:{x:-240,y:0,n:'Mia'}},
  spots:()=>[{id:'sp0',n:'Baumarkt-Lager',x:0,y:-480}],spotSt:()=>({o:0}),caraPos:(q,now)=>q?{d:240,ph:'stay'}:null,caraAt:(q,d)=>({x:d,y:0})};
 vm.runInNewContext(src+';this.api={evts,evTop,evLine}',c);const A=c.api;
 let E=A.evts();assert.deepEqual(Array.from(E,e=>e.k),['sup','srv'],'looted crates are hidden');assert.equal(E[0].m,100);assert.equal(E[0].a,'↓');assert.equal(A.evTop(E).k,'sup');
 c.base.car=car;c.hrdC={x:2400,y:0};c.spotSt=()=>({o:1});E=A.evts();
 assert.deepEqual(Array.from(E,e=>e.k).sort(),['car','hrd','spot','srv','sup']);assert.equal(A.evTop(E).k,'hrd','the horde is the most urgent event');
 assert.equal(A.evLine(A.evTop(E)),'Horde · 1000 m →');assert.equal(A.evLine(E.find(e=>e.k==='spot'),1),'Plünderer · Baumarkt-Lager · 200 m');
 c.started=false;assert.equal(A.evts().length,0);
 assert.match(h,/const EV=evts\(\);for\(const e of EV\)edge\(e\.x,e\.y,e\.c,'ev'\)/);assert.match(h,/id="bmev"/);
});
test('inventory filters by slot, cycles sorting, compares with the equipped item and keeps the choice per device',()=>{
 const src=h.slice(h.indexOf('/* Inventar 01'),h.indexOf('function charH('));const store={};
 const SC={a:30,b:10,c:5,d:20,e:0};const c={SLOTN:{w:'Waffe',h:'Helm'},localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}},JSON,Math,Map,
  me:{eq:{w:'e'},inv:[{id:'a',k:'w',r:1},{id:'b',k:'w',r:3},{id:'c',k:'a',r:0},{id:'d',k:'a',r:2},{id:'e',k:'w',r:0}]},
  islot:i=>i.k==='w'?'w':'h',iscore:i=>i?SC[i.id]:0,idef:i=>({t:{a:2,b:4,c:1,d:1,e:0}[i.id]}),item:id=>c.me.inv.find(i=>i.id===id)};
 vm.runInNewContext(src+';this.api={invUI,invSet,invCmp,invList}',c);const A=c.api,rest=c.me.inv.filter(i=>i.id!=='e'),ids=r=>Array.from(A.invList(r).L,i=>i.id).join();
 assert.equal(ids(rest),'a,d,b,c','best first');
 A.invSet('f','w');assert.equal(ids(rest),'a,b');A.invSet('s');assert.equal(A.invUI.s,'rar');assert.equal(ids(rest),'b,a');
 A.invSet('s');assert.equal(ids(rest),'b,a','tier');A.invSet('s');assert.equal(A.invUI.s,'new');assert.equal(ids(rest),'b,a');A.invSet('s');assert.equal(A.invUI.s,'best');
 assert.equal(JSON.parse(store.za_invui).f,'w','choice saved on the device, not in the save game');
 A.invSet('f','x');assert.equal(A.invUI.f,'all','unknown slots fall back to all');
 A.invSet('f','h');assert.equal(A.invList([rest[0]]).f,'all','an empty slot filter shows everything');
 c.me.eq.w='e';SC.e=20;const up=A.invCmp(rest[0]),dn=A.invCmp(rest[2]);assert.equal(up.t,'+50 %');assert.equal(up.c,1);assert.equal(A.invCmp(rest[1]).c,-1);assert.equal(dn.t,'neu','nothing equipped in that slot');
});
/* Text einer Funktion ab ihrem Anfang bis zur schließenden Klammer */function fnSrc(t,a){let e=t.indexOf('}',a);for(;;e=t.indexOf('}',e+1)){const q=t.slice(a,e+1);try{new vm.Script('('+q+')');return q}catch(_){if(e<0)throw _}}}
test('full ammo drops stay on the ground instead of sticking to the player feet',()=>{
 const a=h.indexOf('function updDrops('),src=fnSrc(h,a);
 const c={S:()=>({cap:60}),P:{x:0,y:0,dead:0},me:{ammo:{p:120},bag:{}},AMX:()=>120,bagSum:()=>0,blk:()=>false,dist:(a,b,x,y)=>Math.hypot(a-x,b-y),Math,
  ammoAdd:(k,n)=>{const g=Math.max(0,Math.min(n,120-c.me.ammo[k]));c.me.ammo[k]+=g;return g},fl(){},gain6(){},rr:()=>0,gt:10,sfx(){},RN:{am_p:'9mm'},RCOL:{am_p:'#fff'},burst(){},netDropGone(){},netSend(){},saveMe(){},fullWarn(){},
  drops:[{r:'am_p',n:20,x:60,y:0,z:0,vz:0,t:1,s:0},{r:'am_p',n:5,x:3,y:0,z:0,vz:0,t:1,s:0}]};
 vm.runInNewContext(src+';this.run=dt=>{updDrops(dt);return drops}',c);
 for(let i=0;i<20;i++)c.run(.05);let D=c.run(.05);
 assert.equal(D.length,2,'nothing is picked up while ammo is full');assert.equal(Math.round(D[0].x),60,'full ammo is not pulled in');assert.equal(Math.round(D[1].x),32,'a crate at the feet is pushed aside');assert.ok(D.every(d=>d.full&&!d.mag));
 c.me.ammo.p=0;for(let i=0;i<40;i++)D=c.run(.05);assert.equal(D.length,0,'picked up again once there is room');assert.equal(c.me.ammo.p,25);
});
test('the subway connects Birkenstraße and Turmstraße with a tunnel wide enough to pass the train',()=>{
 const a=h.indexOf('function mkUG('),src=h.slice(a,h.indexOf('\nfunction buildWorld(',a));
 const c={WW:4000,UGW:900};vm.runInNewContext(src+';this.U=mkUG({props:[["ub",100,700,1.5,"Birkenstraße"],["ub",100,3300,1.6,"Turmstraße"]]})',c);const U=c.U;
 assert.deepEqual(Array.from(U.st,s=>s.nm),['Birkenstraße','Turmstraße']);
 const tu=U.rects[2],gap=(tu[2]-20)/2;assert.ok(gap>=2*12+20,'each side of the train leaves room for a player (radius 12) plus slack, got '+gap);
 assert.ok(U.train.every(([x,y])=>y>tu[1]&&y<tu[1]+tu[3]),'the train stands in the tunnel');
 /* U-Bahn 03: große Halle, Zug am Bahnsteig, breite Wege */const halls=[U.rects[1],U.rects[3]];for(const r of halls)assert.ok(r[2]>=320&&r[3]>=400,'hall is clearly larger than the old 230 × 300');
 assert.equal(U.halt.length,4);assert.ok(U.halt.every(([x,y])=>halls.some(r=>y-54>r[1]+84&&y+54<r[1]+r[3]||y+54<r[1]+r[3]-84&&y-54>r[1])),'standing trains keep the entrance hall free');
 for(const [x,y] of [...U.pil,...U.tix,...U.loot.filter(q=>q[0]!=='T').map(q=>[q[1],q[2]])])assert.ok(halls.some(r=>x>r[0]&&x<r[0]+r[2]&&y>r[1]&&y<r[1]+r[3])&&Math.abs(x-U.X)>60,'platform next to the track stays walkable');
 assert.match(h,/d\.props=d\.props\.filter\(q=>q\[0\]!=='bus'\|\|!ub\.some/);assert.match(h,/q\[0\]==='ub'&&dist\(q\[1\],q\[2\],x,y\)<75/);
});
test('claimed daily tasks disappear from the goals list and the bonus card closes the day',()=>{
 assert.match(h,/\+d\.q\.map\(\(q,i\)=>\{if\(q\.c\)return '';/,'claimed tasks are not rendered');
 assert.match(h,/d\.b\?`<div class="card dqdone"><div><b>Alle Tagesaufgaben erledigt<\/b>/,'after the bonus only a short note remains');
 const a=h.indexOf('function dailyReady('),src=h.slice(a,h.indexOf('\n',a));const c={day5Due:()=>0,bookDue:()=>0,me:{day:{q:[{c:1,n:1,k:'kill',s:0},{c:0,n:1,k:'kill',s:0}],b:0},st:{kill:5}},dProg:q=>Math.min(q.n,5-q.s)};
 vm.runInNewContext(src+';this.f=dailyReady',c);assert.equal(c.f(),1,'only unclaimed finished tasks count for the HUD hint');
});
test('loot hints mark nearby lootable buildings, containers and cars, nearest first, never empty ones',()=>{
 const a=h.indexOf('/* Beute-Markierung 01'),src=h.slice(a,h.indexOf('function drawLootHints(',a));
 const B={loot:1,cd:0};const c={ortOn:null,P:{x:0,y:0,dead:0},started:true,dist:(a,b,x,y)=>Math.hypot(a-x,b-y),isUG:()=>false,
  W3:{lootB:[B,{loot:1,cd:30}],signP:[{gx:60,gy:0,h:30},{gx:20,gy:0,h:30}],inB:null},dumps:[{x:0,y:100,cd:0},{x:0,y:400,cd:0},{x:5,y:5,cd:9}],cars:[{x:-30,y:0,cd:0,cont:0}]};
 vm.runInNewContext(src+';this.f=lootHints',c);const L=c.f();
 assert.deepEqual(Array.from(L,q=>q.k+Math.round(q.d)),['c30','b60','d100'],'nearest first, out of range and looted ones skipped');
 c.P.dead=1;assert.equal(c.f().length,0);
 assert.match(h,/drawSpots\(\);drawLootHints\(\);/);
 assert.deepEqual(Array.from(L,q=>q.rr),[26,15,16],'tight radius per loot kind');
 assert.match(h,/const st=W3;st\.frame=\(st\.frame\|\|0\)\+1;lootRings3\(st\);/,'rings live in the 3D scene, so buildings hide them');
 assert.ok(!/function drawLootHints\(\)\{[^\n]*ctx\./.test(h),'no 2D overlay drawn on top of buildings');
});
test('visitors walking to a player behind the closed wall take the nearest gate instead of pressing against the wall',()=>{
 const g=(n,e)=>{const a=h.indexOf(n);return h.slice(a,h.indexOf(e,a))};
 const src=g('function wallSolid(','\nfunction npcStep(')+';'+g('function toNP(','\n');
 const c={BX:0,BY:0,BH:300,phase:'day',wallHp:100,clamp:(v,a,b)=>v<a?a:v>b?b:v,dist:(a,b,x,y)=>Math.hypot(a-x,b-y),P:{x:40,y:70},NP:null,pathStep:(e,x,y)=>[x,y],toPlayer:()=>[c.P.x,c.P.y]};
 c.NP=c.P;vm.runInNewContext('const inBase=(x=P.x,y=P.y)=>Math.abs(x-BX)<BH&&Math.abs(y-BY)<BH;'+src+';this.toNP=toNP;this.ws=wallSolid',c);
 for(const [sx,sy] of [[1,-.6],[-1,.6],[1,1],[.3,-1],[-1,-1]]){const e={x:sx*345,y:sy*345};let i=0;
  for(;i<900&&!(Math.abs(e.x)<300&&Math.abs(e.y)<300);i++){const [tx,ty]=c.toNP(e),d=Math.hypot(tx-e.x,ty-e.y)||1,nx=e.x+(tx-e.x)/d*3,ny=e.y+(ty-e.y)/d*3;if(c.ws(nx,ny,6))break;e.x=nx;e.y=ny}
  assert.ok(Math.abs(e.x)<300&&Math.abs(e.y)<300,'visitor from '+sx+','+sy+' got stuck at '+Math.round(e.x)+','+Math.round(e.y));}
 c.wallHp=0;c.phase='night';assert.deepEqual(Array.from(c.toNP({x:345,y:-200})),[40,70],'a fallen wall needs no detour');
});
test('base 08: buildings stand on the owner layout (max. 10 off), keep walkable gaps, doors reach the plaza and all gates stay free',()=>{
 /* Layout des Projektinhabers vom 23.12.2026: Mittelpunkt, Breite × Tiefe */
 const WANT={hq:[225,-220,80,88],armory:[-95,-220,75,82],workshop:[225,-45,71,64],green:[110,225,73,81],housing:[-50,215,71,64],barracks:[-225,-230,71,64],store:[225,45,71,64],market:[-210,205,73,81],kitchen:[0,-120,46,34],tower1:[-80,-75,30,30],proom:[-130,225,46,34],tower2:[55,-45,30,30],tower3:[60,45,30,30]},WP={med:[-170,-85,30,44],dog:[-45,95,30,26],sofa:[105,-220,40,34],beds:[235,230,64,70],ess:[120,15,48,34]};
 const g=(a,e)=>{const i=h.indexOf(a);assert.ok(i>0,a);return h.slice(i,h.indexOf(e,i))},src=g('const BLD={','\nconst cost=')+';'+g('const BHW=275','\nfunction bbPts(')+';'+g('let BEDS=[];','\nfunction bDoor(')+';'+g('function bDoor(o){','\n')+';'+g('function segDP(','\n');
 const run=wl=>{const c={BX:1000,BY:1000,base:{wl},baseObs:[],clamp:(v,a,b)=>v<a?a:v>b?b:v,dist:(a,b,x,y)=>Math.hypot(a-x,b-y)};vm.runInNewContext(src+';baseObs=bbLayout();this.O=baseObs;this.B=bedSpots();this.hit=bbHit;this.door=bDoor;this.L=LAY;this.P=LAYP;this.W=BHW;this.F=bhFor;this.R=baseRoutes()',c);return c};
 assert.deepEqual([1,2,3,4,5].map(w=>run(w).O.length),[8,9,11,13,13],'later plots open with wall stage 2, 3 and 4');
 const c=run(5),O=c.O;assert.equal(c.W,275);assert.equal(c.F(1),275);assert.equal(c.F(5),275,'the base is large from the start and never grows');
 for(const [k,[x,y,w,d]] of Object.entries({...WANT,...WP})){const q=c.L[k]||c.P[k];assert.ok(q,k);assert.ok(Math.abs(q[0]-x)<=10&&Math.abs(q[1]-y)<=10,k+' at most 10 away from the layout');assert.deepEqual([q[2],q[3]],[w,d],k+' size')}
 for(const o of O){const d=c.door(o);assert.ok(Math.max(Math.abs(o.cx-1000)+(o.ny?o.fw:o.fd)/2,Math.abs(o.cy-1000)+(o.ny?o.fd:o.fw)/2)<=275-5,o.k+' inside the wall');
  assert.ok(c.hit(o,o.cx,o.cy,1)&&!c.hit(o,d.x+d.nx*14,d.y+d.ny*14,10),o.k+' collision fits the building');
  for(const q of O)if(q!==o)for(let t=-1;t<=1;t+=.1)for(const [u,v] of [[t*o.fd/2,o.fw/2],[t*o.fd/2,-o.fw/2],[o.fd/2,t*o.fw/2],[-o.fd/2,t*o.fw/2]])assert.ok(!c.hit(q,o.cx+o.nx*u+o.tx*v,o.cy+o.ny*u+o.ty*v,12),o.k+' and '+q.k+' leave room to walk between them')}
 const free=(P,n,skip)=>{for(let i=1;i<P.length;i++){const [a,b]=P[i-1],[x,y]=P[i],m=Math.ceil(Math.hypot(x-a,y-b)/3)||1;for(let t=0;t<=m;t++){const X=a+(x-a)*t/m,Y=b+(y-b)*t/m;for(const o of O)if(!(o.k===skip))assert.ok(!c.hit(o,X,Y,7),n+' runs through '+o.k)}}};
 assert.equal(c.R.gate.length,4);c.R.gate.forEach((P,i)=>{free(P,'gate path '+i);const e=P.map(q=>Math.hypot(q[0]-1000,q[1]-1000));assert.ok(Math.max(...e)>=250&&Math.min(...e)<=75,'gate path '+i+' joins gate and plaza')});
 for(const o of O){const P=c.R.door[o.k];assert.ok(P&&P.length>1,o.k+' has a way');free(P,'way to '+o.k,o.k)}
 assert.equal(c.B.length,6,'six garden beds');for(const [x,y] of c.B)assert.ok(O.every(o=>!c.hit(o,x,y,11)),'bed outside buildings');
});
test('city buildings get large visible doors: every outside-looted building and street-facing houses',()=>{
 const a=h.indexOf('// Stadtgebäude 01: große, gut sichtbare Türen'),src=h.slice(a,h.indexOf(' // Laternen',a));assert.ok(a>0);
 assert.match(src,/if\(b\.loot&&b\.front&&b\.fo\)\{[^}]*add\(f,/,'every looted-from-outside building gets a door at its loot front');
 assert.match(src,/const W=shop\?30:22,H=shop\?36:32/,'doors are at least as large as the player');
 assert.match(src,/freeC\(mx\+nx\*16,my\+ny\*16,8\)/,'house doors only where the street side is free');
 assert.match(src,/st\.cityDoors=D/);assert.match(h,/:FGF\+FLH\*\(\(b\.major\?3:2\)\+\(b\.seed>\.6\?1:0\)\)\+6;b\.h3=hh;/,'ordinary buildings have 2-4 real storeys');
});
test('animations 02: own gait per zombie type, idle look-around and step dust for every client',()=>{
 const a=h.indexOf('function zGait(z,u)'),src=h.slice(a,h.indexOf('/* Zombie-Angriff und Trefferreaktion',a));assert.ok(a>0);
 for(const t of ["z.type==='runner'","z.type==='brute'||z.type==='boss'","z.type==='walker'||!z.type"])assert.ok(src.includes(t),t+' has its own gait');
 assert.match(src,/function stepDust\(x,y,dir,k=1\)\{if\(parts\.length>240\)return;/,'step dust is capped, not tied to the default-on frame limiter');
 assert.match(h,/zGait\(z,u\);zPose\(z,u\);/);assert.match(h,/figDust\(P,'_sd'/);assert.match(h,/figDust\(p,'_sd'/,'peers kick up dust too');
 assert.match(h,/u\.head\.rotation\.y\+=\(Math\.sin\(q\)\*\.55/,'idle figures look around');
});
test('aim preview 01: shows beforehand which zombie the aim assist would pick, with the same rules',()=>{
 assert.match(h,/function gunAim\(wd\)\{if\(!OPT\('aim'\)&&!TH\.a\)return null;const z=gunPick\(wd\);if\(z\)\{P\.dir=Math\.atan2/,'shooting still turns to the same pick, only with auto-aim on or in one-thumb auto combat');
 const a=h.indexOf('function aimPreview()'),src=h.slice(a,h.indexOf('return meleePick(wd)}',a)+21);assert.ok(a>0);
 assert.match(src,/if\(wd\.ty==='r'\)\{[^}]*return null;return gunPick\(wd\)\}/,'guns use gunPick and need ammo');
 assert.match(src,/return meleePick\(wd\)\}$/,'melee preview uses the same pick as meleeSwing');
 assert.match(h,/function meleeSwing\(st,wd,kbM=1\)\{const best=meleePick\(wd\);/,'meleeSwing uses meleePick');
 assert.match(h,/function meleePick\(wd\)\{[^\n]*if\(d>wd\.ra\+z\.r\+14\)continue;const sc=d\+angD\(Math\.atan2\(z\.y-P\.y,z\.x-P\.x\),P\.dir\)\*2\.5;/,'Kampf 06: nearest first, all around, direction only breaks ties');
 assert.match(h,/if\(!\(st\.frame%5\)\)P\.aimPv=aimPreview\(\);/);
});
test('balance 01: voice cap, auto-aim option (default off), no junk loot, 3 dailies, shorter rescue walks, rarer events',()=>{
 assert.match(h,/MV=MV\.filter\(e=>e>n0\);if\(MV\.length>=2\)return 0;/);
 assert.match(h,/goal:1,aim:0[,}]/);assert.match(h,/t\('aim','Auto-Zielen'/);assert.match(h,/if\(best\)\{const ad=Math\.atan2\(best\.y-P\.y,best\.x-P\.x\);/);assert.match(h,/function aimPreview\(\)\{if\(!OPT\('aim'\)/);
 assert.match(h,/d\.t>=1&&d\.t<=maxT\)/);assert.match(h,/for\(let i=0;i<3&&pool\.length;i\+\+\)/);assert.match(h,/BX,BY\)<800\);/);
 assert.match(h,/supT=rr\(450,630\)/);assert.match(h,/bfT=rr\(450,720\)/);assert.match(h,/DR=blds\.filter\(b=>b\.ent&&b\.door\)/);
});
test('world 06: broken shop windows, open wreck doors with luggage, optional pain blur, shared fame in the Kiez',()=>{
 assert.match(h,/function g6Init\(st\)\{st\.g6=1;/);assert.match(h,/if\(!st\.g6\)g6Init\(st\);/);assert.match(h,/aim:0,pblur:1,zeyes:1,jask:0\}/);assert.match(h,/t\('zeyes','Leuchtende Zombie-Augen'/);assert.match(h,/t\('pblur','Schmerz-Unschärfe'/);
 assert.match(h,/R3\.domElement\.style\.filter=pn\?'blur\(1\.3px\)':''/);
 assert.match(h,/const fameT0=f=>f>=70\?3:f>=30\?2:f>=10\?1:0;/);assert.match(h,/\{const x=\(b\.fame\|0\)-\(a\.fame\|0\);if\(x\)d\.fame=x\}/);assert.match(h,/if\(\+d\.fame>0\)B\.fame=\(B\.fame\|0\)\+Math\.min\(5,\+d\.fame\|0\);/);
 assert.equal((h.match(/\(wk\('armory'\)\?\.8:1\)\*fameK\(\)\)/g)||[]).length,3,'fame discount on gear and ammo');
});
test('merge 01: material, crowbar, stronger regen, merged buildings — old saves migrate',()=>{
 assert.match(h,/chem:'Material',cloth:'Material'/);assert.match(h,/function dropRes\(r,n,x,y,net=true\)\{if\(r==='cloth'\)r='chem';/);
 assert.match(h,/if\(b&&b\.res&&b\.res\.cloth\)\{b\.res\.chem=\(\+b\.res\.chem\|\|0\)\+\(\+b\.res\.cloth\|\|0\);b\.res\.cloth=0\}/);assert.match(h,/if\(me\.bag\.cloth\)\{me\.bag\.chem=/);
 assert.doesNotMatch(h,/cr:\{metal:\d+,cloth:/);assert.doesNotMatch(h,/const WPN=\{bat:/);assert.match(h,/const OLDW=\{bat:'crowbar',/);assert.match(h,/WPN\.crowbar=\{n:'Brecheisen',t:1,ty:'m',d:17,r:\.5,ra:60,/);
 assert.match(h,/regen:3\*sk\('reg'\)/);assert.match(h,/b\.b\.housing=b\.b\.barracks=h;b\.b\.market=b\.b\.armory=m/);assert.match(h,/Object\.keys\(BLD\)\.filter\(k=>\(!BLD\[k\]\.hid\|\|k==='armory'\)&&!\/\^tower\/\.test\(k\)\)/);
});
test('base decor 02: base decoration heights follow the bigger figures',()=>{
 assert.match(h,/const BDK=1\.4;function mgK\(b,g,x,y,z,rx,ry,rz,sx,sy,sz,c\)\{return mgAdd\(b,g,x,y\*BDK,z,rx,ry,rz,sx,sy\*BDK,sz,c\)\}/);
 const a=h.indexOf('function baseDress(st,scn){'),src=h.slice(a,h.indexOf('\nfunction updBaseDress',a));assert.ok(!/[^a-zA-Z]mgAdd\(/.test(src),'all base decor goes through the height scale');assert.match(src,/bul=\(x,y,z,c\)=>BUL\.push\(x,y\*BDK,z,c\)/);
});
test('base 08: HQ upgrade makes the wall stronger and opens plots the next morning; the base keeps its size',()=>{
 assert.match(h,/const BHW=275,bhFor=\(\)=>BHW/);assert.match(h,/BHM=BHW\+70;/);assert.doesNotMatch(h,/function setBH\(/,'the wall is never moved');
 assert.match(h,/function wlUpd\(\)\{const wl=clamp\(base\.wl\|0,1,5\);/);assert.match(h,/b\.wave=w\+1;if\(\(b\.wl\|0\)<\(b\.b\.hq\|0\)\)b\.wl=b\.b\.hq\|0;/,'next stage on the next morning, host only');
 assert.match(h,/if\(!\(b\.wl>=1\)\)b\.wl=Math\.max\(1,b\.b\.hq\|0\);/,'old saves take their HQ level');assert.match(h,/Die Mauer ist jetzt Stufe/);
 for(const k of ['kitchen','tower1','proom','tower2','tower3'])assert.ok(new RegExp(k+":\\{n:'[^']+',max:\\d,c:\\{[^}]*\\},f:[\\d.]+,pos:1,ring:\\[").test(h),k);
 assert.match(h,/if\(phase!=='night'\)return;\n g\.tT=\(g\.tT\|\|0\)-dt;[^\n]*g\.tg=towerPick\(o,lv,g\.tg\)/,'towers fire at night only, by the person on top');assert.match(h,/const S=BHM\+24,inS=/,'houses and trees in the base area are left out');
});
test('base 08: later plots stay hidden until they are built, Döner and bungalows have fixed places',()=>{
 assert.match(h,/DONER=mkDoner\(\);BSLOT=mkSlots\(\);/);assert.match(h,/if\(!\(l>0\)&&BLD\[o\.k\]\.hid\)continue;/);
 const m=h.match(/LAYB=(\[\[.*?\]\])/);assert.ok(m);const B=JSON.parse(m[1]);assert.ok(B.length>=14);for(const [x,y] of B)assert.ok(Math.max(Math.abs(x),Math.abs(y))<=255&&Math.hypot(x,y)>80,'bungalow inside the wall, off the plaza');
});
test('quick bar 01: weapon swap, eat & drink and heal straight from the HUD and keys 1–3',()=>{
 /* Aufräumen 01: die Knopfleiste ist weg, die Aktionen bleiben über Tasten 1–3, Waffenanzeige, Rucksack und Automatik erreichbar */assert.doesNotMatch(h,/#mbar \.qb|id="q[WEM]"/);
 assert.match(h,/function qAct\(a\)\{[^\n]*doAction\(a\)\}/,'keys run the same actions as the menu');
 assert.match(h,/swap:'1',eat:'2',med:'3'[,}]/,'default keys 1–3, rebindable');
 assert.match(h,/function swapWpn\(\)\{P\.rl=0;const nx=swapCand\(\);/,'swap and quick bar share one weapon choice');
 assert.match(h,/function medOk\(\)\{const ib=inBase\(\),lm=base\.res\.med\|\|0;return\(\(ib&&lm>0\)\|\|me\.med>0\)&&\(me\.inf>0\|\|P\.hp<S\(\)\.maxHp\)\}/,'heal follows the menu rule');
});
test('base tiers 01: every building level is visible on the building itself and in the label',()=>{
 const a=h.indexOf('// Ausbau 01:'),src=h.slice(a,h.indexOf('if(b.p.length)st.baseG.add',a));assert.ok(a>0);
 for(const t of ['if(l===1&&!gl)','if(l>=2&&!gl)','if(l>=3)','if(l>=4)','if(l>=5)'])assert.ok(src.includes(t),t+' has its own details');
 assert.match(h,/const bbH=l=>34\+l\*6,/,'buildings grow with every level');
 assert.match(h,/txt\(BLD\[o\.k\]\.n\+\(l>0\?' · Stufe '\+l:''\)/,'label shows the level');
 assert.match(h,/function baseSig\(\)\{[^\n]*base\.b/,'a level change rebuilds the base on every client');
});
test('survivors 02: working survivors hold a job tool, show a work effect and the yield on every client',()=>{
 assert.match(h,/const SVTOOL=\{workshop:'wrench',green:'can',housing:'broom',market:'clip',hq:'clip',armory:'rag'/);
 assert.match(h,/const SVYLD=\{store:'\+4 Holz · \+2 Metall',workshop:'\+3 Metall',green:'\+5 Essen',hq:'Moral \+3'/,'yield texts match survUpd');
 assert.match(h,/g=\{wood:cnt\('store'\)\*4\+fr,metal:cnt\('store'\)\*2\+cnt\('workshop'\)\*3,food:cnt\('green'\)\*5/,'survUpd income unchanged');
 assert.match(h,/on=!!\(tk&&act&&act!=='carry'&&!mv&&!gun&&!hid\)/,'tool only while working in place');
 assert.match(h,/svWork\(st,f,u,i,J,x,y,ry,act,mv,gun,false\);if\(st\.svYld&&SVYLD\[J\]\)/);
 assert.match(h,/if\(s\.hid\|\|COARSE&&!inView\(x,y,40\)\)\{f\.visible=false;if\(u\.box\)u\.box\.visible=false;if\(u\.svt\)u\.svt\.visible=false;return\}/,'no tool when inside');
 assert.ok(!/function svWork[^\n]*op\(/.test(h),'purely visual: no state change');
});
test('building fix 01: armory and market workers pay every player, survivor guard takes a barracks post',()=>{
 assert.match(h,/armory:\{n:'Waffenmeister',d:'Jede Minute \+6 Munition für jeden, Waffen 20 % billiger'\}/);
 assert.match(h,/market:\{n:'Händlerin',d:'Jede Minute \+\$10 für jeden, besserer Handelskurs'\}/);
 const a=h.indexOf('function survPay(dt)'),src=h.slice(a,h.indexOf('function netToast',a));assert.ok(a>0);
 assert.match(src,/ammoAdd\(k,6\*na\)/,'+6 ammo per armory worker');assert.match(src,/me\.cash\+=10\*nm/,'+$10 per market worker');
 assert.ok(!/isCl\(\)/.test(src),'runs for every player, not only the host');assert.match(h,/survUpd\(dt\);survPay\(dt\);/);
 assert.match(h,/okJ=k=>B\.b\[k\]>0&&\(k!=='barracks'\|\|gF\)/,'guard job only with a free barracks post');
 assert.match(h,/function reasonRec\(\)\{const n=base\.guards\.filter\(g=>!g\.loyal\)\.length\+\(svGuard\(\)\?1:0\);/,'survivor guard counts as a post');
 assert.ok(!/hurtZ\(tg,22,'g'\)/.test(h),'old invisible survivor hit removed');
 assert.match(h,/function guardPick\(g,R\)\{[\s\S]{0,600}?if\(sc<bs&&sicht\(g\.x,g\.y,z,1\)&&los\(g\.x,g\.y,z\.x,z\.y,2\)\)/,'guards need line of sight');
 assert.match(h,/function guardAct\(g,pi,lv,dt,st,cmd\)\{[^\n]*rad=night\?BH-14:BH-34/,'night post on the wall');
 assert.match(h,/npcGo\(g,dx2,dy2,/,'guards walk with collision');
});
test('figures 01: realistic proportions, tapered limbs and hands with fingers for every figure',()=>{
 assert.match(h,/const FDY=4\.4,FIG=\{hip:13\+FDY,sh:24\.4\+FDY,head:30\.6\+FDY,up:8\.6,fo:7\.0\};/);
 assert.match(h,/function handGeo\(\)\{[^\n]*for\(let i=0;i<4;i\+\+\)/,'four fingers plus thumb');
 assert.match(h,/upper:taper\(/);assert.match(h,/thigh:taper\(/);
 assert.match(h,/hipL\.position\.set\(0,FIG\.hip,-2\.35\)/);assert.match(h,/shL\.position\.set\(\.2,FIG\.sh,-6\.7\)/);
 assert.match(h,/armIK\(u\.shR,u\.elR,u\.shR\.position,_d\.clone\(\),1,FIG\.up,FIG\.fo\)/,'gun IK uses the new arm lengths');
 assert.match(h,/L\(21\.6,25\.4\)\+FDY/,'guns follow the new shoulder height');
 assert.match(h,/walker:\{hp:55,[^}]*skin:'#8e987a'\}/,'pale zombie skin');
});
test('animations 03: hit zones, articulated deaths and crawling zombies after leg injuries',()=>{
 assert.match(h,/u\.hZ=q<\.22\?1:q<\.42\?2:0/,'head, leg or torso hit zone');
 assert.match(h,/if\(u\.hZ===1\)\{u\.head\.rotation\.z-=f\*1\.1\*r/,'head snaps back');
 assert.match(h,/function deathPose\(u,c,fd,kn,fa\)\{/);assert.match(h,/deathPose\(f\.userData,c,fd,kn,fa\);/);
 assert.match(h,/c\.t>9\?h\*sc-\(c\.t-9\)\*6/,'bodies stay a while before sinking');
 assert.match(h,/const CRAWLZ=\['walker','runner','cop'\];/);assert.match(h,/z\.hp-d<z\.max\*\.35&&rHash\(z\.id\+\.71,Math\.round\(z\.hp\)\)<\.3\)\{z\.crawl=1/,'host decides crawling');
 assert.match(h,/\(q\.crawl\?256:0\)/,'crawl flag goes to guests');assert.match(h,/if\(f&256&&!z\.crawl\)\{z\.crawl=1/);
 assert.match(h,/if\(z\.crawl\)sp\*=\.42;/,'crawlers are slower');
 assert.match(h,/if\(z\.crawl&&z\.type!=='kriech'\)\{[^\n]*\}\n  else if\(z\.type==='kriech'\)/,'crawl pose replaces the walk pose');
});
test('graphics 02: sun shadows around the player, shadow catcher over ground decals, muted colour grading',()=>{
 assert.match(h,/R3\.shadowMap\.enabled=true;R3\.shadowMap\.type=BATLOW\?T3\.PCFShadowMap:T3\.PCFSoftShadowMap[\s\S]{0,80}?;R3\.shadowMap\.autoUpdate=false/,'graphics 08: soft shadow edges, battery mode keeps PCF');
 assert.match(h,/if\(sk>\.02&&\(COARSE\|\|!\(st\.frame%cfg\.n\)\|\|st\.shX!==tx\|\|st\.shY!==ty\)\)\{R3\.shadowMap\.needsUpdate=true/,'PC: shadow map every second frame on low and medium');assert.match(h,/if\(COARSE\)\{const n0=performance\.now\(\);if\(st\.shT!=null&&n0-st\.shT<\(KL\.lv>2\?200:66\)-5/,'phones: fixed pace, not on every move');
 assert.match(h,/const shOn=OPT\('sh'\)&&\(!SWR\|\|OPT\('sh'\)===2\),sk=started&&shOn\?clamp\(/,'no shadow pass in menu, lobby or without a graphics card');
 assert.match(h,/function shadowUpd\(st\)\{if\(!started\|\|!\(OPT\('sh'\)&&\(!SWR\|\|OPT\('sh'\)===2\)\)\)\{[^}]*return\}/,'nothing to do without shadows');
 assert.match(h,/const SWR=\(\(\)=>\{try\{[^\n]*swiftshader\|llvmpipe/);assert.match(h,/else\{camS\.yaw\+=dt\*\.05;[^\n]{0,160}if\(draw&&\(!SWR\|\|slow\|\|rN\+\+%4===0\)\)render3\(\)\}/,'menu background renders only every 4th frame without a graphics card');assert.match(h,/\['tog','sh','Schatten',/,'shadows can be switched off');
 assert.match(h,/sun\.castShadow=true;sun\.shadow\.bias=-\.0006;/);
 assert.match(h,/const SHQ=\[\{m:1024,R:230,all:0,n:2\},\{m:2048,R:420,all:1,n:2\},\{m:2048,R:560,all:1,n:1\}\]/,'phone quality: figures only, small map');
 assert.match(h,/lootRings3\(st\);shadowUpd\(st\);/);
 assert.match(h,/new T3\.ShadowMaterial\(\{opacity:\.42/,'one catcher plane shows shadows on every ground surface');
 assert.match(h,/st\.shC\.material\.opacity=\.42\*sk;st\.shC\.visible=sk>\.02;sun\.castShadow=sk>\.02;/,'no shadows at night or indoors');
 assert.match(h,/c\.isMesh&&c!==sh&&!NS\.has\(c\)&&c\.geometry!==GEO2\.eye[^;]*\)c\.castShadow=true/,'figures cast shadows');
 assert.match(h,/hemi\.intensity=\(\.7-nA\*\.41\)\*/);assert.match(h,/sun\.intensity=\(1\.04-nA\*\.96\)\*/,'brighter days, night light stays at about .08');
 assert.match(h,/html:not\(\.swr\) body\.ingame #gl\{filter:saturate\(\.84\) contrast\(1\.07\) brightness\(1\.02\)\}/,'colour grading only in game and with a graphics card');assert.match(h,/if\(SWR\)document\.documentElement\.classList\.add\('swr'\)/);
 assert.match(h,/function clothTex\(col,kind\)\{/);assert.match(h,/map:clothTex\('#d0d0d0','den'\)/,'denim trousers');
});
test('animations 04: injured players limp, on every client',()=>{
 assert.match(h,/const limpOf=f=>clamp\(\(\.35-f\)\/\.25,0,1\);/,'limp starts below 35 % health');
 assert.match(h,/if\(o\.lp>0&&mv>\.05&&!o\.cr&&!o\.zombie\)\{[^\n]*u\.knR\.rotation\.z\*=1-\.75\*l/,'stiff right leg');
 assert.match(h,/cr:P\.cr\|\|P\.cov,lp:P\.dead>0\?0:limpOf\(P\.hp\/S\(\)\.maxHp\)[,}]/,'own player');
 assert.match(h,/rl:p\.rl\|\|0,lp:limpOf\(p\.hp==null\?1:p\.hp\)\}/,'other players from their synced health');
});
test('weather 02: fog shortens view and zombie sight, the host decides it for every client',()=>{
 assert.match(h,/function wxFogT\(\)\{if\(WX\.fgD!=null\)return WX\.fgD;if\(wxTarget\(\)>0\)return 0;/,'no fog while raining');
 assert.match(h,/WX\.fg=NET\.on&&!NET\.host&&typeof NET\.wf==='number'\?NET\.wf:wxFogT\(\)/,'guests follow the host');
 assert.match(h,/wx:WX\.tg,wf:WX\.fg\}\)/);assert.match(h,/posAll\(\{\.\.\.s,id:'host',wx:WX\.tg,wf:WX\.fg\}\)/);
 assert.match(h,/scn\.fog\.near\*=1-\.75\*fk;scn\.fog\.far\*=1-\.58\*fk/,'fog comes closer');
 assert.match(h,/\*\(1-\.35\*WX\.fog\)\*\(z\.eat>0\|\|z\.dz>0\?\.45:1\)\*\(T\.hpF<\.35\?1\.5:1\)\*\(z\.sr>0\?1\.3:1\);[^\n]{0,60}const see=dp<seeR/,'zombies see less in fog');
 assert.match(h,/toast\('Nebel zieht auf: Zombies sehen dich später – du sie aber auch\.'\)/);
});
test('dog 01: every player has a dog that follows, bites once, finds loot and unloads it at the base',()=>{
 assert.match(h,/const DOGCAP0=12,DOGR=\['wood','metal','cloth','food','chem'\]/,'backpack with 12 slots at level 1');
 assert.match(h,/function dogUpd\(dt\)\{/);assert.match(h,/survPay\(dt\);dogUpd\(dt\);/);
 assert.match(h,/pd>320\|\|\(st3ci&&st3ci\(\)&&pd>60\)\)\)\{dogWarp\(\)/,'never left behind');assert.match(h,/if\(D\.stk>1\.6&&D\.st!=='h'\)dogWarp\(\)/,'never stuck');
 assert.match(h,/npcGo\(D,tx,ty,D\.v\*dt\)/,'uses the survivor path finding with gates');
 assert.match(h,/if\(zp<110\+dk\.lv\*6&&zd<bd&&los\(D\.x,D\.y,z\.x,z\.y,2\)\)/,'only zombies close to the player (range grows a little per level)');
 assert.match(h,/dogBite\(z\);D\.st='r';D\.cd=3\.5/,'one bite, then back to the player');
 assert.match(h,/if\(isCl\(\)\)netHitOut\(\{id:z\.id/,'guest dog bites reach the host');
 assert.match(h,/op\(B=>\{for\(const k of DOGR\)B\.res\[k\]=/,'unloads into the base store');
 assert.match(h,/if\(DOG\)s\.dg=\[/,'dog position is sent');assert.equal((h.match(/tu:s\.tu===1,dg:Array\.isArray\(s\.dg\)/g)||[]).length,2,'both transports read it');
 assert.match(h,/function mkDog\(\)\{[\s\S]{0,900}?RG\(11\.5,3\.2,7\.2,1\.4\),blk/,'German shepherd with black saddle');assert.match(h,/DGc\('co',T3\.ConeGeometry,1\.35,4\.2,4\),blk/,'upright ears');assert.match(h,/DGs\('ear',\(\)=>new T3\.ConeGeometry\(1\.4,4\.3,10,1,true\)[^\n]{0,40}?,blk/,'figures 04: soft upright ears');
 assert.match(h,/sum>=DOGCAP&&P\.dead<=0\)\{D\.st='h'/,'full backpack: dog runs to the base');assert.match(h,/D\.away=1;D\.awT=clamp\(dist\(D\.x,D\.y,BX,BY\)\/220,8,40\)/,'trip time by distance');
 assert.match(h,/if\(D\.awT<=0\)\{const n=dogUnload\(D,dk\);/,'unloads at the base, then returns');assert.match(h,/DOG\.bN%100,DOG\.away\?1:0[,\]]/,'others do not see it while away');assert.match(h,/shadowUpd\(st\);dogs3\(st\);/);assert.match(h,/data-a="dog5"/);assert.match(h,/if\(a==='dog5'\)\{closeAll\(\);[^}]*dogPanel\(\);return\}/,'dog window opens from the backpack');
});

test('ground textures 01: cobblestone, puddles and leaves from map data, wet ground follows the rain',()=>{
 assert.match(h,/const rk=mulberry\(4711\),cob=new Set\(\);d\.roads\.forEach\(\(r,i\)=>\{const h=rk\(\);if\(r\.c===6\|\|\(r\.c===4&&h<\.8\)\)cob\.add\(i\)\}\)/,'fixed seed: same cobbled streets for everybody');
 assert.match(h,/x\.fillStyle='#000';x\.fillRect\(BX-BH-6,BY-BH-6,BH\*2\+12,BH\*2\+12\)/,'nothing inside the base');
 assert.match(h,/as2=\(1\.-gr2\)\*max\(smoothstep\(\.27,\.2,lum\),dm\.r\)/,'cobble counts as road surface');
 assert.match(h,/leafAmt:\{value:SEASON==='autumn'\?1:SEASON==='winter'\?0:/,'leaves mostly in autumn, none in winter');
 assert.match(h,/float pd=smoothstep\(\.62-\.3\*wet,\.7-\.28\*wet,/,'puddles grow when wet');
 assert.match(h,/u\.wet\.value=rain>w\?w\+\(rain-w\)\*Math\.min\(1,SMDT\*\.5\):Math\.max\(rain,w-SMDT\/90\)/,'ground dries slowly after rain');
 assert.match(h,/function wxTarget\(\)\{if\(WX\.rD!=null\)return WX\.rD;/,'test hook for rain');
});

test('dog 05: levels 1-10 from bites and finds, gets stronger, evolves at 6 and 10, synced and saved',()=>{
 assert.match(h,/const DOGMAX=10,dogNeed=l=>30\+l\*25,dogStg=l=>l>=10\?2:l>=6\?1:0;/,'ten levels, two evolutions');
 assert.match(h,/dogXp\(4,'bite'\)\}/,'bites give xp');
 assert.match(h,/dogXp\(3,'find'\)\}/,'finds give xp');
 assert.match(h,/\*\(1\+\(L-1\)\*\.12\)/,'bite grows per level');
 assert.match(h,/D\.cd=3\.5-\(dk\.lv-1\)\*\.15/,'attacks faster per level');
 assert.match(h,/DOGCAP=DOGCAP0\+d\.lv-1;return d\}/,'backpack grows per level');
 assert.match(h,/d\.lv=clamp\(d\.lv\|0\|\|1,1,DOGMAX\)/,'old saves start at level 1');
 assert.match(h,/function dogStage\(f,lv\)/,'evolution changes the model');
 assert.match(h,/f\.scale\.setScalar\(u\.sc0\*\[1,1\.12,1\.24\]\[st\]\)/,'evolved dogs are bigger');
 assert.match(h,/one\('dog'\+id,[^)]*g\[8\]\|0\|\|1\)/,'other players see the evolution');
});
test('fire 01: host sets a nearby city house on fire, it hurts players and zombies inside, guests get it, rubble crate afterwards',()=>{
 assert.match(h,/const BFD=140,BFMSG=/,'fire lasts 2:20');
 assert.match(h,/if\(phase!=='day'\|\|base\.wave<2\)return;bfT-=dt;/,'only by day from wave 2');
 assert.match(h,/if\(d>240&&d<760&&!PL\.some\(p=>bfIn\(b,p\.x,p\.y\)\)\)c\.push\(i\)/,'near players, never on top of them');
 assert.match(h,/b\.room\|\|b\.lm\|\|b\.z==='p'/,'no landmarks or park houses');
 assert.match(h,/P\.burn=Math\.max\(P\.burn\|\|0,1\.6\);P\.hp-=2;/,'players inside burn');
 assert.match(h,/if\(!isCl\(\)\)for\(const z of zs\)\{[^}]*bfIn\(b,z\.x,z\.y\)\)\{hurtZ\(z,8,0\)/,'host burns zombies');
 assert.match(h,/bf:BF\?\[BF\.i,Math\.ceil\(BF\.e-gt\)\]:0[,}]/,'sent to guests');
 assert.match(h,/hordeNet\(m\.hd\);hordeWarn\(m\.hw\);bfNet\(m\.bf\);/,'guests read it');
 assert.match(h,/addSupply\(id,x,y,gt\+1,BFEND\);netSend\(\{t:'sup',id,x,y,f:1\}\)/,'rubble crate for everyone');
 assert.match(h,/beams3\(st\);fire3\(st\);/,'drawn in 3D');
 assert.match(h,/E\.push\(\{k:'bf',x:b\.cx,y:b\.cy,n:'Feuer'/,'shown in the event display');
});
test('houses 02: real proportions - storey 1.6x a figure, tall ground floor, doors fit inside the ground floor',()=>{
 assert.match(h,/const FLH=40,FGF=50;/,'storey and ground floor height');
 assert.match(h,/rp=MB\(\);const GF=FGF;/,'outside facades use the tall ground floor');
 assert.match(h,/\[dx,dy\]=b\.door,DW=24,DH=42,GF=FGF,/,'enterable doors below the first floor');
 assert.match(h,/fquad\(U,ax,ay,bx,by,GF,h,uu0\+a\/140,uu0\+e\/140,s0,/,'facade texture scaled with the storeys');
 assert.match(h,/for\(let y=y0\+6\.2;y<height-6;y\+=FLH\)\{/,'window sills follow the storeys');
 assert.match(h,/b\.z==='c'\?FGF\+FLH\*\(3\+Math\.floor\(b\.seed\*2\)\)\+6/,'city houses 3-4 storeys above the shops');
});
test('base 03 and city 03: cosy settlement, rooftops, curtains, graffiti, clutter, lights, rain, snow prints, faces',()=>{
 assert.doesNotMatch(h,/\/\/ Zelte\n/,'no pointless tents');
 assert.match(h,/sofa\(at\(x,y,0\),0,-11,0,22,'#5a6e7a'\)/,'sofas in the lounge');
 assert.match(h,/chain\(p1\[0\],p1\[1\],29,p2\[0\],p2\[1\],29,6,5,FEST\)/,'string lights around the plaza');
 assert.match(h,/st\.bulbs\.material\.opacity=\(\.4\+\.6\*nightA\)\*tw/,'bulbs glow at night');
 assert.match(h,/function roofDet\(rp,p,h,seed\)/,'rooftops');
 assert.match(h,/CDET\.cu\.push\(/,'curtains from broken windows');
 assert.match(h,/function grafTex\(\)/,'graffiti and posters');
 assert.match(h,/function edgeDet\(/,'street clutter');
 assert.match(h,/st\.flick\.push\(/,'flickering neon signs');
 assert.match(h,/st\.winL=\[\]/,'lived-in windows');
 assert.match(h,/st\.ffly=/,'fireflies');
 assert.match(h,/st\.rip=\[\]/,'rain ripples');
 assert.match(h,/if\(SEASON==='winter'\)\{const geo=new T3\.PlaneGeometry\(2\.6,4\.4\)/,'footprints in snow');
 assert.match(h,/for\(const \[id,p\] of peers\)\{if\(p\.lob\|\|isUG\(p\.x\)\)continue;add\(id,p\.x,p\.y,p\.d\|\|0\)\}/,'other players leave prints too');
 assert.match(h,/if\(!o\.zombie\)faceAnim\(f,o\)/,'faces blink, show fright and pain');
});
test('dog 06, kneel 02, bike 02: dog picks up loose resources, kneel on one knee when crouching still, shorter bike',()=>{
 assert.match(h,/if\(\(dp>110\|\|d\.full\)&&dp<300&&dd<bd/,'only loot the player does not collect');
 assert.match(h,/if\(d\.n<=0\)\{d\.got=1;netDropGone\(d\)\}else netSend\(\{t:'dn',id:d\.id,n:d\.n\}\)/,'synced like a player pickup');
 assert.match(h,/if\(o\.cr&&mv<\.08\)\{[^}]*crouchP\(u,1,true,\.04\)/,'kneel on one knee');
 assert.match(h,/for\(const x of \[-9,9\]\)\{const w=new T3\.Mesh\(GEO\.wheel,wm\);w\.scale\.setScalar\(\.8\)/,'shorter bike');
});
test('streets 02: wider streets (buildings pushed back from road centre lines), fewer street trees only on main roads',()=>{
 assert.match(h,/const STW=28,RW=\[86,79,72,65,54,32,18,6\],WSC=1\.35;/,'wider carriageways');
 assert.match(h,/d\[key\]=P2\(d\[key\]\|\|\[\]\);widenStreets\(d\);return d\}/,'applied when the map is loaded');
 assert.match(h,/for\(const q of L\)\{q\.p=cur\.get\(q\);delete q\.o;if\(q\.e\)\{const \[\[t,rg\],tx,ty\]=q\.bt,eD=MP\(q\.e\);q\.e=rg\?q\.e\.map\(\(v,i\)=>v\+t\*\(i%2\?ty:tx\)\):eD\.map\(\(v,i\)=>v\+t\*\(q\.e\[i\]\+\(i%2\?ty:tx\)-v\)\)\}/,'buildings and doors move together');
 assert.match(h,/for\(const r of d\.roads\)\{if\(r\.c>3\)continue;/,'street trees only along main roads');
});
test('houses 03 + sidewalk 03: houses keep their shape when streets widen, pavement reaches the facades',()=>{
 assert.match(h,/for\(const \[t,rg\] of \[\[0,1\],\[\.125,1\],/,'rigid shift of the original shape is tried first, smallest shift first');
 assert.match(h,/if\(!bD&&inB\(C\)\)continue;if\(near\.some\(\(s,k\)=>sd\(C,s\)<Math\.min\(dD\[k\]-1,s\[4\]\)\)\)continue;\{const sC=sh\(C\),sD=sh\(D\),bC=bb\(sC\);if\(L\.some\(r=>\{if\(r===q\)return false;const B2=BBc\.get\(r\);/,'never onto the sidewalk, a neighbour or the base');
 assert.match(h,/RW\[r\.c\]\/2\+\(r\.c<5\?STW\+13:8\)/,'facade may reach the sidewalk edge');
 assert.match(h,/for\(let pass=0;pass<3;pass\+\+\)/,'row houses are retried after their neighbours moved');
 assert.match(h,/FLT=\(\)=>\{for\(const key of \['trees','bushes'\]\)/,'no trees or bushes inside moved houses');
 assert.match(h,/;FLT&&FLT\(\)\}/,'filter runs after trees were moved');
 assert.match(h,/Gehweg 03: Die Fläche zwischen Fassade und Gehweg wird gepflastert/,'strip between facade and sidewalk is paved');
 assert.match(h,/if\(!best\|\|best\[0\]<=0\|\|best\[0\]>110\)continue;/,'only for facades near a street');
});
test('usability 01: calm HUD, one place label at a time, goal arrow, setup wizard once',()=>{
 assert.match(h,/eco:0,sh:1,goal:1(,aim:0(,pblur:1(,zeyes:1(,jask:0)?)?)?)?\};/,'goal arrow on by default');
 for(const id of ['bSet','rcol','quest','bBetter','tmc','tmq','alB','emk','emkBar','bFunk','hunb','thib','bagb','shb','dogb','bJump','bJoint','bLamp'])assert.doesNotMatch(h,new RegExp('[#"\']'+id+'["\' ,.{]'),id+' of the old HUD is gone');
 assert.match(h,/function plabFlush\(\)\{if\(PLB\.length&&!\(near&&P\.dead<=0\)\)/,'only the nearest place label, none while an action hint is shown');
 assert.match(h,/\(st\.o\?txt:plab\(/,'occupied places stay visible as a warning');
 assert.match(h,/drawW5\(\);plabFlush\(\);/,'flushed once per frame');
 assert.match(h,/if\(!ib\)\{if\(phase==='night'\)G=\{\.\.\.B0,n:'Zur Base – Nacht'\};else if\(tn<75&&!tutCalm\(\)\)/,'goal: home at night or before it');
 assert.match(h,/else if\(P\.hp<st\.maxHp\*\.3\)G=\{\.\.\.B0,n:'Zur Base – heilen'\};else if\(st\.cap>0&&bagSum\(\)>=st\.cap\)/,'goal: home when hurt or the bag is full');
 assert.match(h,/if\(d>60&&d<bd\)\{bd=d;b=q\}/,'otherwise the next place with loot');
 assert.match(h,/<div id="goalT"><\/div>/,'goal text under the compass');
 assert.match(h,/setupShow\(0\);\/\* Bedienung 01: nur einmal pro Gerät/,'setup wizard only once per device');
});
test('wall 08: five clearly different wall stages with own height and thickness, no vehicles in the wall',()=>{
 const i=h.indexOf('const bbH='),src=h.slice(i,h.indexOf('\n',i)),c={clamp:(v,a,b)=>v<a?a:v>b?b:v};vm.runInNewContext(src+';this.s=wallStage;this.H=wallH;this.T=wallT',c);
 assert.deepEqual([1,2,3,4,5,6,7,8,9,10].map(c.s),[1,1,2,2,3,3,4,4,5,5]);for(let l=2;l<=10;l++)assert.ok(c.H(l)>c.H(l-1),'every level is higher than the one before');for(const l of [3,5,7,9])assert.ok(c.T(l)>c.T(l-1),'every stage is thicker');
 assert.doesNotMatch(h,/const bus=\(sc,q\)=>|ptop=car\(|const car=\(sc,q\)=>/,'no bus or cars in the wall');
 const a=h.indexOf('/* Base 08: Festungsmauer'),w=h.slice(a,h.indexOf('st.gateL=[]',a));for(const t of ['q5>=2','q5>=3','q5>=4','q5===5'])assert.ok(w.includes(t),t+' has its own parts');assert.match(w,/Wehrgang/);assert.match(w,/dunkle Scharte/);assert.match(w,/Zinnen/);
});
test('cleanup 01: bundled hints, submenu, goal chip bundles tutorial/rewards, short intro and story, calm warnings',()=>{
 assert.match(h,/if\(h&&h\.style\.display==='block'&&h\.textContent===m\)return\}/,'R1 no toast that repeats the action hint');
 assert.match(h,/<details class="card more" id="optMore"><summary><b>Hilfe & Zurücksetzen<\/b><\/summary>/,'R3 rare settings in a submenu');
 assert.match(h,/if\(EINF\[me\.tut\]\)return null;/,'R4 the introduction step is the goal while it runs');
 assert.match(h,/return\{n:'🎁 '\+r\+' Belohnung'/,'R4 rewards shown in the goal chip');
 assert.match(h,/Math\.max\(300,1800-\(performance\.now\(\)-t0\)\)/,'R5 shorter intro');
 assert.match(h,/if\(a==='quit'\)\{if\(mode==='multi'&&!confirm\(/,'R22 no question when leaving solo (saved)');
 assert.doesNotMatch(h,/stickSz:120,gfx:1,/,'R14 unused option removed');

 assert.match(h,/<details class="small"><summary>Mehr zur Geschichte<\/summary>/,'S19 short story, details on request');
});
test('tech 01: faster load, solo pause, battery saver, no unused code',()=>{
 assert.match(h,/A\.width=Math\.ceil\(G\.width\/2\);A\.height=Math\.ceil\(G\.height\/2\);const a=A\.getContext\('2d'\);a\.scale\(GS\/2,GS\/2\);/,'S1 road dirt at half resolution');
 assert.match(h,/g\.drawImage\(A,0,0,G\.width,G\.height\)/,'scaled back up');
 assert.match(h,/const B2=BBc\.get\(r\);if\(bC\[2\]<B2\[0\]/,'S1 cached house bounding boxes');
 assert.match(h,/function soloPause\(\)\{const on=mode!=='multi'&&/,'S20 pause only in solo');
 assert.match(h,/if\(started\)\{if\(!soloPause\(\)&&!\(INTRO3\.on&&mode!=='multi'\)\)update\(slow3\(dt\)\)/,'S20 the world stops');
 assert.match(h,/if\(d>0&&base&&base\.nightAt\)base\.nightAt\+=d/,'S20 night is postponed by the pause');
 assert.match(h,/BATLOW=!b\.charging&&b\.level<\.2\?1:0/,'R18 low battery detected');
 assert.match(h,/OPT=k=>\{if\(k==='cam'\)return camN\(\);if\(k==='film'&&WBO\)return 0;if\(k==='q'\)return Math\.min\(OPT0\(k\)\|0,COARSE\?1:2\);if\(k==='hand'\)return H2\(\)\?1:0;if\(k==='spm'\)return SPM\(\);if\(k==='fps'\)return BATLOW\?30:FPL\.includes\(DEVOPT\.fps\)\?DEVOPT\.fps:COARSE\|\|OPT0\('eco'\)\?30:60;if\(\(k==='film'\|\|k==='sh'\)&&BATLOW\)return 0;return OPT0\(k\)\};/,'R18 battery saver also drops film grain and shadows');
 for(const f of ['drawBox','drawBoat','faceTex','drawBShadow','cLeaf'])assert.doesNotMatch(h,new RegExp('function '+f+'\\('),'R26 unused '+f+' removed');
 assert.equal(fs.existsSync('docs/ERGEBNISBERICHT-2026-12-05.md'),false,'R24 old report merged');
});
test('dog 02: roams a small radius around the player, sniffs, moves smoothly, others see it',()=>{
 assert.match(h,/const ang=run\?P\.dir\+\(Math\.random\(\)<\.5\?-1:1\)\*rr\(\.7,2\.6\):rr\(0,6\.283\),rad=run\?rr\(26,52\):rr\(30,78\)/,'new spot to the side while running, all around while standing');
 assert.match(h,/freeC\(x,y,8\)&&isUG\(x\)===isUG\(P\.x\)&&los\(P\.x,P\.y,x,y,2\)/,'only reachable spots in sight of the player');
 assert.match(h,/D\.v=\(D\.v\|\|0\)\+clamp\(vT-\(D\.v\|\|0\),-420\*dt,/,'accelerates and brakes');
 assert.match(h,/D\.dir\+=clamp\(da,-7\*dt,7\*dt\)/,'limited turn rate');
 assert.match(h,/DOG\.bN%100,DOG\.away\?1:0,DOG\.sn>0\?1:DOG\.po\|0,dogPk\(\)\.c,dogPk\(\)\.lv\]/,'sniffing, sitting and lying are sent');
 assert.equal((h.match(/s\.dg\[5\]===1\?1:0,clamp\(s\.dg\[6\]\|0,0,3\),clamp\(s\.dg\[7\]\|0,0,DOGC\.length-1\),clamp\(s\.dg\[8\]\|0\|\|1,1,DOGMAX\)\]/g)||[]).length,2,'both transports read it');
 assert.match(h,/v\.d\+=Math\.atan2\(Math\.sin\(g\[2\]-v\.d\),Math\.cos\(g\[2\]-v\.d\)\)\*Math\.min\(1,dt0\*9\)/,'other dogs turn smoothly');
});

test('night light 02: visible cones under street lamps and flashlight cones for every player',()=>{
 assert.match(h,/st\.cone=new T3\.InstancedMesh\(new T3\.CylinderGeometry\(2\.6,30,46,14,1,true\)/,'lamp cones');
 assert.match(h,/st\.glow\.setMatrixAt\(i,FLM\);if\(st\.cone\)st\.cone\.setMatrixAt\(i,FLM\)/,'cones flicker with the lamps');
 assert.match(h,/st\.lampP,st\.bulb,st\.glow,st\.cone,st\.props/,'hidden indoors like the city');
 assert.match(h,/wx=1\+WX\.fog\*1\.2\+WX\.rain\*\.6/,'stronger in fog and rain');
 assert.match(h,/put\('p'\+id,p\.x,p\.y,p\.d\|\|0,true\)/,'other players carry a flashlight cone with a light pool');
 assert.match(h,/shadowUpd\(st\);dogs3\(st\);beams3\(st\);/);
});

test('animationen 05, hund 03, mauer 02, auftrag unter minimap', () => {
  assert.match(h, /function gripGeo\(\)/);
  assert.match(h, /grip:gripGeo\(\)/);
  assert.match(h, /function handAim\(f,u,bx,by,bz,H\)/);
  assert.match(h, /function gripTo\(u,hz\)/);
  assert.match(h, /function crouchP\(u,d,kneel,La=0\)/);
  assert.doesNotMatch(h, /crouchP\(u,inn,k==='bed'\);lean\(\.62\)/);
  assert.match(h, /W=\[\.25,\.75,0,\.5\],T=\[0,\.5,\.5,1\],G=\[/);
  {/* Hund 07: bei jedem Tempo schwingt jedes Bein deutlich, im Stand gar nicht */const a=h.indexOf('const DGAIT='),G=vm.runInNewContext(h.slice(a,h.indexOf('\n',h.indexOf('return{o,t,g,on,',a))).replace('const DGAIT=','')||'0',{Math});for(let m=.15;m<=1.2;m+=.05)assert.ok(G(m).A>.42,'swing at '+m.toFixed(2));assert.equal(G(0).A,0);}
  assert.match(h, /k=\(\[0,1\.85,[^;]*\*1\.3\*\(broken\?\.55:1\);/);assert.match(h, /const ds=broken\?3:wallDmgStage\(\),RF=broken\?\.6:ds\*\.19,/,'Base 06: fallen wall is a ruin with gaps and rubble');
  assert.match(h, /if\(broken\)\{const rc=/);
  assert.match(h, /function tmPct\(M\)/);
});

test('sicherungen: höchstens 4 neueste als kleine Knöpfe, alle bleiben gespeichert', () => {
  assert.match(h, /backups\.filter\(v=>v\?\.slot\?\.mode===md\)\.sort\(\(x,y\)=>\(y\.slot\.t\|\|0\)-\(x\.slot\.t\|\|0\)\)\.slice\(0,4\)/);
  assert.match(h, /b\.setAttribute\('aria-label','Sicherung wiederherstellen · '/);
  assert.match(h, /#slotP \.bkb\{/);
});

test('intro: Spieltitel und Patient-0-Story statt Dankeszeile', () => {
  const html = h;
  const intro = html.match(/<div id="intro">[\s\S]*?<\/div><\/div>/)[0];
  assert.match(intro, /ZOMBIE<br>APOKALYPSE<span>Moabit<\/span>/);
  assert.match(intro, /Patient 0/);
  assert.doesNotMatch(intro, /Omar|#free S/);
  assert.match(html, /#intro \.in1\{font-family:Bungee/);
});

test('patient 0: family friendly base core in an isolation capsule, herbs and herbal tea instead of weed and joint',()=>{
 assert.doesNotMatch(h,/(?<![a-zA-Z])Knolle|\bWeed\b|Joint anzünden|Stoned/,'no old names in visible texts');
 assert.match(h,/function mkKnolle\(\)\{\/\* Patient 0: Isolierkapsel/,'capsule model');
 assert.match(h,/const mp=low\?U\.scrR:U\.scrT;/,'monitor turns red at low health');assert.match(h,/low=hp<\.35,bl=low&&Math\.sin\(gt\*14\)>0/,'and blinks');
 assert.match(h,/function plus3\(st\)\{if\(st\.kcN!=null&&careN!==st\.kcN\)/,'green plus signs on every care');
 assert.match(h,/ch:Math\.round\(coreHp\),cn:careN,/,'host sends the care counter');assert.match(h,/if\(Number\.isFinite\(m\.cn\)\)careN=m\.cn\|0;/,'guests read it');
 assert.match(h,/weed:'Heilkräuter'/,'resource name');assert.match(h,/data-a="tea5"[^\n]*?>Kräutertee trinken</,'tea button');
 assert.doesNotMatch(h,/scn\.fog\.color\.lerp\(STC\.setHSL/,'no hallucination colors');
 assert.match(h,/const bl=chap\(\)===3\|\|!!C\.won;/,'antidote only in chapter 3');
});


test('treffer 02, griff 02, mauer 03, tee 02, hund 04: feedback, grip, wall damage, tea cup, dog customizing', () => {
 assert.match(h,/let hitStop=0,meleeKB=0/,'hitstop and knockback state');
 assert.match(h,/function zKnock\(z,kx,ky,k\)/,'zombie knockback');
 assert.match(h,/function hitFx\(x,y,a,blade,heavy\)/,'per weapon hit effects');
 assert.match(h,/if\(\+m\.kb>0&&m\.kx!=null\)zKnock\(/,'guest knockback reaches the host');
 assert.match(h,/Griff 02/,'gun grip with fists');
 assert.match(h,/Mauer 03/,'boards break out of a damaged wall');
 assert.match(h,/Tee 02/,'tea cup is lifted to the mouth');
 assert.match(h,/const DOGC=\[\['Schäferhund'/,'dog fur colours');
 assert.match(h,/d\.c=d\.c>=0&&d\.c<DOGC\.length\?d\.c\|0:0/,'old saves get the default fur');
 assert.match(h,/if\(DOG\)s\.dgn=dogPk\(\)\.n/,'dog name is sent');
 assert.equal((h.match(/dgn:typeof s\.dgn==='string'\?dogNm\(s\.dgn\):''/g)||[]).length,2,'both transports read the dog name');
 assert.match(h,/function dogTint\(f,ci\)/,'others see the fur colour');
});

test('griff 03: both hands are fists on guns, low ready at rest', () => {
 assert.match(h,/const handL=new T3\.Group\(\)/,'left wrist group');
 assert.match(h,/function fistTo\(f,u,side,T,dW,wg\)/,'fist placed on grip with two passes');
 assert.match(h,/Griff 03: Ruhe = Low Ready/,'pistol low ready');
 assert.match(h,/handAim\(f,u,_gD\.x,_gD\.y,_gD\.z,H\)/,'left fist aimed along the handguard');
});

test('hund 06: the dog only fetches drops it can reach and skips one it could not reach', () => {
 assert.match(h,/d\.dgNo!==1&&\(los\(D\.x,D\.y,d\.x,d\.y,8\)\|\|los\(P\.x,P\.y,d\.x,d\.y,8\)\)/,'reachable drops only (from the dog or via the player)');
 assert.match(h,/tx=dv\?d\.x:P\.x/,'blocked way goes via the player');
 assert.match(h,/if\(\(D\.st==='f'\|\|D\.st==='p'\)&&D\.cd<=0&&P\.dead<=0\)/,'fighting interrupts fetching');
 assert.match(h,/if\(d&&!d\.got&&D\.aT>6\)d\.dgNo=1/,'unreachable drop is remembered');
});

test('packen 01: walkers can grab a player, hits or distance free them, everyone sees it', () => {
 assert.match(h,/const GRABT=\['walker','cop'\]/,'grabbing zombie types');
 assert.match(h,/function zGrab\(z,c\)/,'host decides a grab');
 assert.match(h,/case 'grab':return id\(m\.z\)&&num\(m\.d\)/,'grab message is validated');
 assert.match(h,/\|\(q\.grab>0\?512:0\)/,'grab flag in the zombie packet');
 assert.match(h,/\*\(P\.grabT>0\?\.4:1\)\*/,'grabbed players are slowed');
 assert.match(h,/if\(z\.grab>0&&!isCl\(\)\)zRelease\(z\)/,'any hit frees');
 assert.equal((h.match(/gb:s\.gb===1,/g)||[]).length,2,'both transports read the struggle flag');
});

test('handy 01 / partikel 02: lighter plants on low quality, round soft particles and splat decals', () => {
 assert.match(h,/LV=OPT\('q'\)>=2\?GB\.ico:OPT\('q'\)===1\?GB\.dod:GB\.ico0/,'coarser bush leaves on Mittel/Niedrig');
 assert.match(h,/vd=\(COARSE\?\[\.58,\.78,\.95\]:\[\.8,1,1\]\)\[OPT\('q'\)\|0\]\*\(BATLOW\?\.8:1\)/,'shorter view range on Niedrig and in battery mode');
 assert.match(h,/st\.pts=new T3\.Points\([^;]*new T3\.ShaderMaterial/,'particles use the round shader');
 assert.match(h,/gl_PointCoord-\.5;float d=length\(c\)\*2\.;if\(d>1\.\)discard/,'particles are round, not squares');
 assert.match(h,/st\.splTex/,'puddles use soft splat textures');
});

test('westhafen 01: containers and gate rebuilt, hall roof clears at the entrance', () => {
 assert.match(h,/function shade\(h,a\)\{let n;if\(h\[0\]==='r'\)/,'shade understands rgb() colours (no black container roofs)');
 assert.match(h,/Westhafen 01: Container mit Riffelwänden/,'detailed containers');
 assert.match(h,/sg\(q\[4\]\|\|'','#1d3e6a','#ffffff',x\+nx\*1\.08[^;]*;sg\(q\[4\]\|\|'','#1d3e6a','#ffffff',x-nx\*1\.08/,'gate sign readable from both sides');
 assert.match(h,/if\(q\.z!=='i'\|\|q\.ent\)continue/,'enterable halls keep their shed roof in the roof group');
 assert.match(h,/near=!inB&&!b\.room&&dist\(b\.door\[0\],b\.door\[1\],P\.x,P\.y\)<60/,'roof and upper walls clear when approaching the entrance');
});

test('base-mauer 08 / base-tor 02: concrete wall instead of wood, gates swing open when someone is near', () => {
 assert.match(h,/1 Betonsegmente mit Holzstützen und Blechflicken/,'concrete wall from the start');
 assert.doesNotMatch(h,/Bretterzaun aus Resten|angespitzte Palisade/,'no wooden fence any more');
 assert.match(h,/H=wallH\(lw\)\*\(broken\?\.55:1\)/,'a broken wall is a low ruin');
 assert.match(h,/st\.gateL=\[\];/,'gate leaves are separate moving parts');
 assert.match(h,/for\(const q of G\.l\)q\.g\.rotation\.y=q\.c\+\(q\.op-q\.c\)\*G\.o/,'gate leaves swing between closed and open');
 assert.match(h,/function wallSolid\(x,y,r\)\{if\(phase==='night'&&wallHp<=0\)return false;const ax=Math\.abs\(x-BX\),ay=Math\.abs\(y-BY\),G2=36/,'gate passage unchanged (visual only)');
});

test('kampf 04: critical hits shown, casings, aim assist can miss, manual reload option', () => {
 assert.match(h,/if\(c\)\{\/\* Kampf 04 · K9[^}]*KRITISCH!/,'critical hit display');
 assert.match(h,/function shellEj\(x,y,d,g\)/,'casings');
 assert.match(h,/function peerShot\(x,y,d,w,cv\)\{[^}]*\}?[^]*?shellEj\(x,y,d,wd\.g\)/,'casings for other players too');
 assert.match(h,/if\(az&&n===1&&!wd\.ex\)\{const ad=dist\(P\.x,P\.y,az\.x,az\.y\),hc=gunHitP\(wd,ad\);/,'aim assist deviates with distance and movement');
 assert.match(h,/autoRl:1/,'auto reload on by default');
 assert.match(h,/Magazin leer – nachladen mit R/,'empty click when auto reload is off');
});

test('u17: health bars above teammates, dog shows name and level', () => {
 assert.match(h,/\/\* U17: Lebensbalken über Mitspielern \*\/const hf=clamp\(p\.hp==null\?1:\+p\.hp\|\|0,0,1\);p\.hpBar=hf;/,'teammate health bar');
 assert.match(h,/dogLbl\(f,nm\?nm\+' · Lv '\+\(lv\|0\|\|1\):''\)/,'dog label with level');
 assert.match(h,/DOG\.sn>0\?1:DOG\.po\|0,dogPk\(\)\.c,dogPk\(\)\.n,dogPk\(\)\.lv\)/,'own dog labelled too');
});

test('u18: backpack fill visible in collapsed HUD, colour warns when nearly full', () => {
 assert.match(h,/#bBag[^\n]*classList\.toggle\('full'/,'full backpack marks the bag button');


});

test('zombies 05: feeding, windows, cars, alarms, variants, stumbling, blood scent, day/night, scary moans, rising corpses', () => {
 assert.match(h,/function carNoise\(x,y,r\)\{\/\* Z5/,'shots trigger car alarms');
 assert.match(h,/function zVar\(x,y\)/,'zombie variants by district');
 assert.match(h,/\|\(q\.eat>0\?1024:0\)\|\(q\.fall>0\?2048:0\)\|\(q\.win\?4096:0\)\|\(\(q\.vr&3\)<<16\)\|\(q\.wbk\?1<<20:0\)/,'zombie states reach guests');
 assert.match(h,/z\.vr=\(f>>16\)&3;z\.eatV=!!\(f&1024\);z\.winV=!!\(f&4096\);/,'guest reads zombie states');
 assert.match(h,/sp\*=\.8\+\.35\*nightA;/,'roaming zombies sluggish by day, faster at night');
 assert.match(h,/if\(!hunt&&T\.hpF<\.35&&dp<300&&!T\.dead\)/,'zombies smell blood');
 assert.match(h,/function moan\(z,d\)\{zVoice\('moan',z,d\)\}/,'scary moans');
 assert.match(h,/rz:!isCl\(\)&&!z\.w&&!z\.again/,'corpses rarely rise again');
 assert.match(h,/if\(m\.k==='alarm'\)\{carAlarm\(x,y\);return\}if\(m\.k==='carz'\)\{carBurst\(x,y\);return\}/,'alarm and car zombie effects for guests');
});

test('ui 03: compass, waypoints for everyone, loading tips, rotating minimap, bundled messages, more help', () => {
 assert.doesNotMatch(h,/<canvas id="kmpc"/,'E6: compass strip merged into the minimap');assert.match(h,/if\(OPT\('kmp'\)\)\{\/\* Oberfläche 05 \(E6\)/,'compass on the minimap');
 assert.match(h,/function compass\(\)\{/,'goal display');
 assert.match(h,/function setWp\(x,y\)\{/,'waypoint');
 assert.match(h,/if\(Array\.isArray\(me\.wp\)\)s\.wp=me\.wp;/,'waypoint sent to others');
 assert.equal((h.match(/wp:Array\.isArray\(s\.wp\)&&s\.wp\.length===2/g)||[]).length,2,'waypoint read from both peer paths');
 assert.match(h,/<div id="ldTip"><\/div>/,'loading tips');
 assert.match(h,/kmp:1,names:1/,'compass on');assert.doesNotMatch(h,/mmE\.style\.transform/,'minimap keeps north up (Kamera 04)');
 assert.match(h,/M6\.on\.n\+\+;M6\.on\.el\.textContent=m\+' ×'\+M6\.on\.n/,'bundled toasts');assert.match(h,/function toast\(m,cls=''\)\{m=String\(m\);[^\n]*msg6\(m,cls\)\}/,'every device uses the one-message queue');
 for(const C of [true,false]){const H=vm.runInNewContext(h.slice(h.indexOf('const TX9={'),h.indexOf('let helpI=0;function helpShow'))+';HELP',{COARSE:C});assert.equal(H.length,2,'two short help pages: what it is about and the controls (the rest is taught by the introduction and the tips)');const t=H.map(q=>q.join(' ')).join(' ');for(const w of [/Deckung/,/Schwierigkeit/,/Welle 25/,/3 Leben/])assert.match(t,w);if(C){assert.match(t,/Einhändig/);assert.match(t,/Zweihändig/);assert.match(t,/wischen dreht/);assert.doesNotMatch(t,/<kbd>/)}else{assert.match(t,/<kbd>F<\/kbd>/);assert.match(t,/Q \/ E/)}}
});

test('figuren 03: look editor, armour details, breath, sitting, barking, dog gear, head look', () => {
 assert.match(h,/function lookFig\(f,lk\)/,'character look');
 assert.match(h,/function armDet\(f,cl\)/,'armour details');
 assert.match(h,/const cold=SEASON==='winter'\|\|\(SEASON!=='summer'&&nightA>\.55\)/,'breath clouds when cold');
 assert.match(h,/function sitPose\(f,on\)/,'sitting');
 assert.match(h,/function barkFx\(x,y\)/,'dog barks');
 assert.match(h,/function dogGear\(f,ld\)/,'dog gear');
 assert.match(h,/function headLook\(f,x,y,dir\)/,'head turns');
 assert.equal((h.match(/lk:lookOk\(s\.lk\),si:s\.si===1,bk:/g)||[]).length,2,'both transports read look, sitting, bark');
 assert.match(h,/data-a="look:\$\{'sh'\[k\]\}\$\{i\}"/);assert.match(h,/return roomH\(\)[^\n]*\n  lookH\(\)\+/,'look editor in settings');assert.match(h,/\$\{lkBtnH\(\)\}/,'and in the figure menu');
});

test('dog: sniffing never freezes a fetch or an attack', () => {
 assert.match(h,/vT=\(D\.sn>0\|\|D\.po>1\)&&D\.st==='f'\?0:/,'sniff only stops the dog while following');
 assert.match(h,/if\(bq\)\{D\.st='p';D\.tg=bq;D\.aT=0;D\.sn=0\}/,'fetch clears sniffing');
 assert.match(h,/D\.st='a';D\.sn=0;/,'attack clears sniffing');
});

test('grafik 05: smoke, gusts, laundry, paper, police barricades, lightning bolts, moss, broken lamps, indoor fade', () => {
 assert.match(h,/function g5Init\(st\)/,'graphics package init');
 assert.match(h,/WINDA=\{value:1\}/,'wind gust amplitude');
 assert.match(h,/float sw=\(sin\(uWT\*1\.6\+wq\.x\*\.013\+wq\.y\*\.011\)\*\.6\+sin\(uWT\*2\.7\+wq\.x\*\.031\)\*\.3\)\*uWA;/,'gusts move the vegetation');
 assert.match(h,/G7: Wäsche flattert im Wind/,'laundry flutters');
 assert.match(h,/lamps\.push\(\{x,y,on:hsh\('l'\+/,'broken lamps are the same for everyone');
 assert.match(h,/boltQ\.push\(\{t:gt,x:P\.x/,'lightning bolt with the flash');
 assert.match(h,/G20: sanfter Übergang beim Betreten/,'indoor light transition');
});

test('basis 05: infirmary, dog yard, razor wire, wall repairs, party, trap preview, open warehouse', () => {
 assert.match(h,/function baseSpot\(id\)/,'deterministic free places in the base');
 assert.match(h,/function inMed\(x,y\)/,'infirmary area heals');
 assert.match(h,/P\.hp=Math\.min\(mx,P\.hp\+6\*dt\)/,'infirmary heals faster');
 assert.match(h,/me\.inf=0;b5N\.cure\+\+/,'infirmary treats infection');
 assert.match(h,/function dogTrain\(\)\{/,'Base 06: dog training via the hut menu');assert.doesNotMatch(h,/function trainWps\(|function trainJumps\(/,'Base 06: no hurdle/slalom course');assert.match(h,/dogArea=\(\)=>baseSpot\('dog'/,'hut only, small spot');assert.match(h,/if\(o\.t==='hut'\)\{dogPanel\(true\);return\}/,'training button only at the hut');
 assert.match(h,/dogXp\(5,'train'\)/,'training gives dog XP');
 assert.equal((h.match(/dj:clamp\(\+s\.dj\|\|0,0,10\),tu:s\.tu===1,/g)||[]).length,2,'both transports read the dog jump');
 assert.match(h,/Stacheldraht-Rollen vor der Mauer ab Mauer-Stufe 2/,'razor wire in front of the wall');
 assert.match(h,/if\(z\.rise>=1&&!z\.under\)wireStep\(z,dt\);/,'host applies the razor wire');
 assert.match(h,/wallHp\+dt\*\.8\*fr/,'free survivors repair the wall at night');
 assert.match(h,/act='ham'/,'repairers hammer visibly');
 assert.match(h,/if\(ok\)\{celebT=32;/,'survivors celebrate a survived night');
 assert.match(h,/act:'cheer'/,'cheering pose');
 assert.match(h,/data-a="tpv:\$\{k\}">Vorschau</,'trap preview button');
 assert.match(h,/function ring3\(x,y,r,col,dash,lw\)/,'range circle');
 assert.match(h,/store:\{n:'Lagerhaus'/,'store becomes a warehouse');
 assert.match(h,/offenes Lagerhaus – Vorräte von oben sichtbar/,'open warehouse shows its stacks');
 const c={BX:0,BY:0,BH:200,base:{b:{wall:2}},b5N:{wHit:0},decals:[],rr:()=>0,Math};
 const f=vm.runInNewContext(h.slice(h.indexOf('function wireStep('),h.indexOf('const TRR='))+';wireStep',c);
 const z={x:120,y:-210,hp:50,slow:0};f(z,1);assert.equal(z.slow,.6,'wire slows a zombie outside the wall');assert.ok(z.hp<50,'wire hurts');
 const g={x:0,y:-210,hp:50,slow:0};g.x=10;f(g,1);assert.equal(g.slow,0,'gate passage stays free');
 c.base.b.wall=1;const k={x:120,y:-210,hp:50,slow:0};f(k,1);assert.equal(k.slow,0,'no wire below wall level 2');
});

test('kampf 05 + ui 04: axe, shovel, crowbar, achievements with badges, what can I build', () => {
 assert.match(h,/WPN\.crowbar=\{n:'Brecheisen'/,'crowbar');assert.match(h,/WPN\.shovel=\{n:'Schaufel'/,'shovel');assert.match(h,/WPN\.axe=\{n:'Feuerwehraxt'/,'axe');
 for(const w of ['crowbar','shovel','axe'])assert.match(h,new RegExp("case'"+w+"':B\\("),w+' model');
 assert.match(h,/meleeKB=\(hv0\.kb\|\|/,'weapon knockback');
 assert.match(h,/if\(!hasCrow\(\)&&!\(T\.pick>0\)\)/,'crowbar weapon opens locked doors');
 assert.match(h,/o\.t==='tree'\?\(eqWb\(\)==='axe'\?\.38:\.55\)/,'axe chops faster');
 assert.match(h,/const ACHG=\[\['kill','🧟','Zombiejäger','\{n\} Zombies erledigt',\[\['k10',10\]/,'achievement list');
 assert.match(h,/tipsUpd\(\);achUpd\(\)\}/,'achievements are checked');
 assert.match(h,/if\(!me\.ach\|\|typeof me\.ach!=='object'/,'achievements are kept in the save');
 assert.equal((h.match(/ab:clamp\(s\.ab\|0,0,99\),dj:/g)||[]).length,2,'both transports read the badge count');
 assert.match(h,/\(p\.ab\?' · 🏅'\+p\.ab:''\)/,'badge count at the teammate name');
 assert.match(h,/function canBuildH\(\)/,'what can I build');
 assert.match(h,/if\(T2==='bld'\)h\+=canBuildH\(\)\+baseH\(\);/,'build list in the base tab');
});
test('welt 05: roof paths, secret stashes, survivor tasks, fast travel', () => {
 assert.match(h,/function w5Data\(\)\{if\(W5\)return W5;/,'deterministic world data');
 assert.match(h,/b\.h3&&b\.h3<=150&&b\.w>30/,'roof path candidates');
 assert.match(h,/function w5Ride\(dt\)\{/,'roof ride');
 assert.match(h,/else if\(P\.rw\)w5Ride\(dt\);/,'roof ride replaces walking');
 assert.match(h,/Y=FC\.up\+RHc;/,'camera follows onto the roof');
 assert.equal((h.match(/rh:clamp\(\+s\.rh\|\|0,0,200\),ab:clamp/g)||[]).length,2,'both transports read the roof height');
 assert.match(h,/me\.stash\[q\.id\]=Date\.now\(\)/,'stash cooldown per player');
 assert.match(h,/if\(T2==='goal'\)h\+=goalsH\(\)\+achH\(\);/,'survivor tasks in Ziele');assert.match(h,/h\+=sqH\(\)\+missH\(\)\+d\.q\.map\(/,'one list');
 assert.match(h,/if\(!isCl\(\)&&phase==='day'&&\(base\.surv\|\|\[\]\)\.length&&\(w5GT-=dt\)<=0\)/,'only the host creates tasks');
 assert.match(h,/const ftBad=\(\)=>phase!=='day'\?.*<220\)/,'fast travel only by day and without zombies near');assert.match(h,/function ftGo\(id\)\{.*const w=ftBad\(\);if\(w\)\{toast\(w\);return\}/,'the rule is applied when travelling');
 assert.match(h,/if\(!st\.w5G\)w5Init\(st\);/,'world props are built');
 assert.match(h,/if\(JSON\.stringify\(a\.sq\)!==JSON\.stringify\(b\.sq\)\)d\.set\.sq=b\.sq;/,'guest task progress is sent to the host');
 assert.match(h,/else if\(k==='sq'&&Array\.isArray\(d\.set\.sq\)\)\{for\(const v of d\.set\.sq\)\{const u=v&&\(B\.sq\|\|\[\]\)\.find/,'host only updates existing tasks');
});

test('karte 04: fast travel points, lock reasons, map zoom', () => {
 const V=[{id:'v1'}],me={},b0=h.indexOf('const ftLock='),lock=vm.runInNewContext(h.slice(b0,h.indexOf('const ftAll=',b0)).replace('const ftLock=','(').replace(/;\s*$/,')'),{me,vtFree:v=>v===V[0]&&me.fr,spotSt:id=>({o:id==='zu'?1:0})});
 assert.equal(lock({id:'base',k:'b'}),'');assert.equal(lock({id:'u:Turmstraße',k:'u'}),'erst hinlaufen');me.ftk={'u:Turmstraße':1};assert.equal(lock({id:'u:Turmstraße',k:'u'}),'');
 assert.equal(lock({id:'v1',k:'v',v:V[0]}),'Viertel erst befreien');me.fr=true;assert.equal(lock({id:'v1',k:'v',v:V[0]}),'');assert.equal(lock({id:'zu',k:'s'}),'erst von Zombies säubern');assert.equal(lock({id:'auf',k:'s'}),'');
 const BM={z:1,x:0,y:0,dr:1},z0=h.indexOf('function bmZoom('),z1=h.indexOf('function bmGest(c)'),Z=vm.runInNewContext(h.slice(z0,h.indexOf('/* Zeichen der Schnellreisepunkte',z0))+';({bmZoom,bmXY})',{BM,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),WW:1000,WH:1000,requestAnimationFrame(){}});assert.ok(z1>z0);
 const c={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})},e={clientX:30,clientY:70},p0=Z.bmXY(c,e);Z.bmZoom(2,.3,.7);const p1=Z.bmXY(c,e);assert.ok(Math.abs(p0[0]-p1[0])<1e-6&&Math.abs(p0[1]-p1[1])<1e-6,'the point under the finger stays');
 Z.bmZoom(99);assert.equal(BM.z,5);Z.bmZoom(.001);assert.deepEqual([BM.z,BM.x,BM.y],[1,0,0]);
 assert.match(h,/function normMe\(\)\{tpFix\(\);if\(!me\.ftk\|\|typeof me\.ftk!=='object'/,'old saves get an empty list');
});

test('figur 09: talents are few and returned in full, looks have hair, beard and glasses, zombie kinds come one by one', () => {
 const run=me=>vm.runInNewContext(TPS+';tpFix();({me,tpAll,tpUsed,SK,TREE})',{me,clamp:(n,a,b)=>Math.max(a,Math.min(b,n))});
 const a=run({lvl:30,sp:3,sk:{str:10,crit:5,hof:2}});assert.deepEqual(JSON.parse(JSON.stringify(a.me)),{lvl:30,sp:15,sk:{},tvN:1,tv:2},'an old save gets every point back');
 assert.equal(run({lvl:1,sp:0,sk:{}}).me.tvN,undefined,'a new game sees no message');
 const b=run({lvl:10,sp:9,sk:{str:3,vit:1},tv:2});assert.deepEqual([b.me.sp,b.tpUsed()],[1,4]);assert.deepEqual([1,2,3,4,9,30].map(b.tpAll),[0,1,1,2,4,15]);
 const ids=b.TREE.flatMap(q=>q[1]);assert.deepEqual([...ids].sort(),Object.keys(b.SK).sort());assert.equal(ids.length,10);assert.ok(Object.values(b.SK).every(s=>s.m<=3));
 /* gleich stark wie vorher: alter Höchstwert gegen neuen */for(const [k,old,step] of [['str',.8,.25],['vit',120,40],['pz',.32,.11],['reg',6,3],['col',.8,.25],['crit',.2,.08],['ber',.45,.3],['spd',.4,.13]])assert.ok(b.SK[k].m*step>=old*.93,k);
 const l0=h.indexOf('const LKN='),lo=vm.runInNewContext(h.slice(l0,h.indexOf('const LKG=',l0))+';({lookOk,LKN})',{SKN:Array(6),HRC:Array(7),clamp:(n,a,b)=>Math.max(a,Math.min(b,n))});
 const plain=v=>JSON.parse(JSON.stringify(v));assert.deepEqual(plain(lo.lookOk([2,3])),[2,3,0,0,0],'old looks stay valid');assert.deepEqual(plain(lo.lookOk([9,-1,99,2,1])),[5,0,6,2,1]);assert.equal(lo.lookOk('x'),null);
 const z0=h.indexOf('const ZIN='),Z=vm.runInNewContext(h.slice(z0,h.indexOf(',zMay=',z0))+';ZIN',{}),w=Object.values(Z);assert.equal(new Set(w).size,w.length,'one new kind per wave');assert.equal(w.filter(v=>v<=3).length,2,'walker and two more until wave 3');
 const sp=h.slice(h.indexOf('function spawnWave()'),h.indexOf('function plPos()'));for(const [k,v] of Object.entries(Z)){const m=sp.match(new RegExp("w>="+v+"&&[^;]{0,60}type='"+k+"'"));assert.ok(m,k+' from wave '+v)}
});

test('Rex 01 / Vereinfachen: Hund einkleiden, kurze frühe Bauzeiten, Spawn außer Sicht, ruhige Minikarte, eine Hunger-/Durst-Meldung, ein Weltereignis',()=>{
 const b0=h.indexOf('const bqDur=');const bq=vm.runInNewContext(h.slice(b0,h.indexOf('function bqLeft',b0)).replace(/;$/,'')+';({bqDur,bqTxt})',{Math});
 assert.equal(bq.bqDur(1),20000);assert.equal(bq.bqDur(2),60000);assert.equal(bq.bqDur(3),120000);assert.equal(bq.bqDur(5),300000);assert.equal(bq.bqTxt(1),'20 s');
 const g0=h.indexOf('function dogGrOk(');const G=vm.runInNewContext(h.slice(h.indexOf('const DGC='),h.indexOf('function dogGr(){'))+';({dogGrOk,DGC})',{clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),Math});
 assert.ok(g0>0);assert.equal(JSON.stringify(G.dogGrOk([9,99,-5,3,1])),JSON.stringify([2,G.DGC.length-1,-1,3,1]));assert.equal(G.dogGrOk('x'),null);assert.equal(G.dogGrOk([1,2]),null);
 assert.match(h,/dgg:dogGrOk\(s\.dgg\)/);assert.match(h,/if\(DOG\)\{const g=dogGr\(\);if\(g\)s\.dgg=g\}/);assert.match(h,/lab:dogPk\(\)\.n\+' einkleiden'/);
 assert.match(h,/function zHid\(x,y\)/);assert.match(h,/&&\(tr>=26\|\|zHid\(x,y\)\)/);
 assert.match(h,/Hunger und Durst! Iss und trink etwas/);assert.doesNotMatch(h,/\['hun',20,'Du hast Hunger!/);
 assert.match(h,/function evBusy\(\)\{return !!\(BF\|\|HRD\|\|base\.sreq/);assert.match(h,/hrdT=!evBusy\(\)&&hordeStart\(\)/);
 assert.match(h,/t>0&&t<=mx&&\(k!=='w'\|\|t>=wmin\)/);
});

test('statistics: admin page is unlisted, SQL locks the table, failed requests stay silent',async()=>{const a=fs.readFileSync('admin.html','utf8'),q=fs.readFileSync('docs/supabase.sql','utf8');assert.match(a,/<meta name="robots" content="noindex,nofollow">/);assert.doesNotMatch(h,/admin\.html/);assert.match(q,/enable row level security/);assert.match(q,/revoke all on public\.spieler from anon, authenticated/);assert.match(q,/for select to authenticated/);assert.match(q,/schwierigkeit\s+text not null default 'normal'/);assert.match(q,/where t\.schluessel = h/);
 const src=h.slice(h.indexOf('const STAT={'),h.indexOf('addEventListener(\'visibilitychange\',()=>{if(!STAT.run)'));const calls=[];const ls=new Map([['za_name','Kalle']]);const c={base:{dif:'leicht'},OPT:()=>1,mode:'multi',NET:{on:true,code:'ABC12'},started:true,window:{},document:{hidden:false},setInterval:()=>1,clearInterval(){},crypto:require('node:crypto').webcrypto,Uint8Array,JSON,Math,Date,String,parseInt,navigator:{webdriver:false},localStorage:{getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,v)},fetch:(u,o)=>{calls.push([u,JSON.parse(o.body),o.headers]);return Promise.reject(Error('offline'))}};vm.runInNewContext(src+';statStart();',c);await new Promise(r=>setTimeout(r,10));
 assert.equal(calls.length,1);const [u,b,hd]=calls[0];assert.match(u,/\/rest\/v1\/rpc\/stat_ping$/);assert.equal(hd.Authorization,undefined);assert.equal(b.p_name,'Kalle');assert.equal(b.p_modus,'mp');assert.equal(b.p_raum,'ABC12');assert.equal(b.p_neu,true);assert.equal(b.p_schwierigkeit,'leicht');assert.match(b.p_geraet,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);assert.ok(b.p_schluessel.length>=16);
 ls.set('za_dbg','1');vm.runInNewContext('statSend(false)',c);assert.equal(calls.length,1,'debug/test runs without fake send nothing')});

test('kampf 06: melee always turns to the nearest zombie, gun hit chance depends on range, movement and fire rate',()=>{
 const pick=vm.runInNewContext(h.slice(h.indexOf('function angD('),h.indexOf('\n',h.indexOf('function angD(')))+';'+h.slice(h.indexOf('function meleePick('),h.indexOf('\n',h.indexOf('function meleePick(')))+';meleePick',{sicht:()=>true,zs:[],P:{x:0,y:0,dir:0},dist:(a,b,c,d)=>Math.hypot(c-a,d-b),Math});
 const c=vm.runInNewContext('this',{});const ctx={sicht:()=>true,zs:[{x:-30,y:0,r:12},{x:40,y:0,r:12},{x:200,y:0,r:12}],P:{x:0,y:0,dir:0},dist:(a,b,c,d)=>Math.hypot(c-a,d-b),Math};
 const f=vm.runInNewContext(h.slice(h.indexOf('function angD('),h.indexOf('\n',h.indexOf('function angD(')))+';'+h.slice(h.indexOf('function meleePick('),h.indexOf('\n',h.indexOf('function meleePick(')))+';meleePick',ctx);
 assert.equal(f({ra:40}),ctx.zs[0],'nearest zombie behind me wins');ctx.zs[0].x=-40;assert.equal(f({ra:40}),ctx.zs[1],'same distance: the one in front');ctx.zs.length=0;ctx.zs.push({x:300,y:0,r:12});assert.equal(f({ra:40}),null,'nobody in reach: no turn');
 const P={mv:0,heat:0},hp=vm.runInNewContext(h.slice(h.indexOf('const DIFF={'),h.indexOf('\n',h.indexOf('const DIFF={')))+';'+h.slice(h.indexOf('function gunHitP('),h.indexOf('\n',h.indexOf('function gunHitP(')))+';gunHitP',{P,Math,base:{}});const wd={ra:500};
 const near=hp(wd,60),far=hp(wd,480);assert.ok(near>far&&near<=.95&&far>=.2);P.mv=1;assert.ok(hp(wd,60)<near,'running lowers it');P.mv=0;P.heat=.09;assert.ok(hp(wd,60)<near,'fast firing lowers it');
 assert.match(h,/else\{P\.dir\+=\(Math\.random\(\)<\.5\?-1:1\)\*Math\.atan2\(\(az\.r\|\|12\)\+rr\(7,16\)/,'misses fly visibly past the zombie');
 assert.match(h,/f\.rotation\.y=-\(P\.turnT>0\?/,'soft turn-in');void pick;void c});

test('host switch: an NPC with a missing target never crashes the gate path',()=>{const src=h.slice(h.indexOf('function gateWay('),h.indexOf('function npcGo('));const f=vm.runInNewContext(src+';gateWay',{wallSolid:()=>true,inBase:(x,y)=>Number.isFinite(x)&&x<5,BX:0,BY:0,BH:100,dist:(a,b,c,d)=>Math.hypot(c-a,d-b),Math});const r=f(0,0,NaN,NaN);assert.ok(Array.isArray(r));assert.match(h,/function npcGo\(e,tx,ty,st\)\{if\(!\(st>0\)\|\|!Number\.isFinite\(tx\)/)});

test('sound 03 and HUD 02: notice growl per type with shared voice cap, slim bars bottom centre, cash only once',()=>{
 /* Sound 07: vier Anlässe, je Art eigene Aufnahme oder Tonlage, höchstens zwei Stimmen zugleich (gemeinsam mit dem Stöhnen) */
 const src=h.slice(h.indexOf('let growlT=0,GRN=0'),h.indexOf('/* ---------- Wetter: für alle gleich')),L=[],AC={currentTime:1};let ch=1;
 const o=vm.runInNewContext(src+';({zVoice,zGrowl,moan,ZVK,SND7,GR:()=>GRN})',{AC,OPT:()=>1,SMP:{B:{z_moan_n:[1],z_see_n:[1],z_att_n:[1],z_die_n:[1],z_see_r:[1]}},spat:(x,y,R)=>ch?{R}:null,spDo:(n,f)=>f(),smp:(k,v,q)=>{L.push([k,q.r]);return 1.5},Math});
 assert.equal(o.zVoice('see',{type:'runner',id:3},100),1.5);assert.equal(L[0][0],'z_see_r','own recording of the runner');assert.ok(o.zVoice('att',{type:'brute',id:3},100));assert.equal(L[1][0],'z_att_n','falls back to the shared recording');assert.ok(L[1][1]<.9&&L[0][1]>1.05,'brute deeper, runner higher');
 assert.equal(o.zVoice('see',{type:'walker'},100),0,'max 2 voices at once');AC.currentTime+=2;assert.equal(o.zVoice('moan',{type:'walker'},470),0,'too far');ch=0;assert.equal(o.zVoice('moan',{type:'walker'},90),0,'no channel free: silent');ch=1;
 o.zGrowl({type:'walker'},90);assert.equal(o.GR(),1);o.zGrowl({type:'walker'},90);assert.equal(o.GR(),1,'short pause between two growls');assert.equal(JSON.stringify(o.SND7),'{"moan":0,"see":2,"att":1,"die":0}');
 assert.match(h,/if\(z\.lunge>\.6&&!\(z\.lgS>\.6\)\)zVoice\('att',z,/,'attack voice from the synced lunge: host and guests');assert.match(h,/sfx\('kill'\);zVoice\('die',z,/,'death voice');
 assert.match(h,/if\(z\.alT!=null&&z\.alT!==z\.alS\)\{z\.alS=z\.alT;if\(gt-z\.alT<\.5&&z\.rise>=1\)zGrowl\(z,/,'growl when a zombie notices you, host and guest (alT is synced)');
 assert.match(h,/#vit\{position:fixed;left:50%;transform:translateX\(-50%\)/);assert.match(h,/#vit #me \.row\{display:none!important\}/,'level/cash row gone, cash only in the resource bar');
 assert.match(h,/\$\('#xpT'\)\.innerHTML=`<span>Lv \$\{me\.lvl\}<\/span>/,'XP bar carries the level');assert.match(h,/const b=Math\.round\(innerHeight-r\.top\+6\)/,'sits above the menu bar')});

test('balance 01: normal is easier on wall and patient, first boss scales with players, brutes come in slowly',()=>{
 const D=vm.runInNewContext(h.slice(h.indexOf('const DIFF={'),h.indexOf('\n',h.indexOf('const DIFF={')))+';DIFF',{base:{}});
 assert.ok(D.leicht.hp<D.normal.hp&&D.normal.hp<D.schwer.hp);assert.ok(D.leicht.cnt<D.normal.cnt&&D.normal.cnt<D.schwer.cnt);assert.ok(D.leicht.dmg*D.leicht.bau<D.normal.dmg*D.normal.bau&&D.normal.dmg*D.normal.bau<D.schwer.dmg*D.schwer.bau,'damage to wall and patient rises with the level');
 const k=n=>vm.runInNewContext(h.match(/const bossK=[^\n]*/)[0]+';bossK()',{Math,plPos:()=>Array(n).fill(0)});assert.deepEqual([1,2,3,4,8].map(k),[.5,.75,1,1,1.8]);assert.match(h,/giant=1;[^\n]*else\{[^\n]*z\.hp\*=bossK\(\);z\.max=z\.hp\}/,'the final giant keeps full strength');
 assert.match(h,/localWave\*localWave\*\.25\)\*difOf\(\)\.cnt\*\(1\+/);assert.equal((h.match(/difOf\(\)\.bau/g)||[]).length,6,'wall and patient: bites, acid and the burst of a Platzer');
 const b=w=>Math.min(.1+w*.012,.06+(w-4)*.035);assert.match(h,/r<Math\.min\(\.1\+w\*\.012,\.06\+\(w-4\)\*\.035\)/);assert.ok(b(4)<.07&&b(8)>=.19);
});
test('schwierigkeit 01: per save, host decides, changes zombie strength and aim help, reported to the statistics',()=>{
 const P={mv:0,heat:0},base={dif:'normal'},src=h.slice(h.indexOf('const DIFF={'),h.indexOf('\n',h.indexOf('const DIFF={')))+';'+h.slice(h.indexOf('function gunHitP('),h.indexOf('\n',h.indexOf('function gunHitP(')))+';[gunHitP,difOf]';
 const [hp,difOf]=vm.runInNewContext(src,{P,base,Math});const wd={ra:500},n=hp(wd,400);base.dif='leicht';assert.ok(hp(wd,400)>n,'easy: aim help hits more often');assert.equal(difOf().dmg,.7);base.dif='schwer';assert.ok(hp(wd,400)<n);assert.equal(difOf().hp,1.2);base.dif='kaputt';assert.equal(difOf().n,'Normal');
 assert.match(h,/hs=1\.17\*\*\(wave-1\)\*ngm\*df\.hp,ds=1\.09\*\*\(wave-1\)\*ngm\*df\.dmg;/);assert.match(h,/if\(a==='dif'\)\{if\(\(mode==='multi'&&NET\.on&&!NET\.host\)\|\|!DIFF\[x\]\)return;op\(B=>\{B\.dif=x\}\)/,'only host or solo sets it, via the shared base');
 assert.match(h,/function fixBase0\(b\)\{gardenFix\(b\);if\(b&&typeof b==='object'\)ortFix\(b\);if\(b&&typeof b==='object'&&!\['leicht','normal','schwer'\]\.includes\(b\.dif\)\)b\.dif='normal';/,'old saves: normal (no DIFF lookup: fixBase0 runs before DIFF exists)');assert.match(h,/p_schwierigkeit:\(base&&base\.dif\)\|\|'normal'/);
 const q=fs.readFileSync('docs/supabase.sql','utf8');assert.match(q,/p_schwierigkeit text default 'normal'/);assert.match(q,/schwierigkeit = excluded\.schwierigkeit/)});

test('bewegung & kampf 07: sprint with stamina and noise, knife combo, Zähigkeit',()=>{
 assert.match(h,/vit:\{n:'Zähigkeit',d:'\+40 Max-HP',m:3\}/,'same key, three steps with the old maximum');assert.doesNotMatch(h,/n:'Ausdauer',d:'\+12/);
 assert.match(h,/const sp=st\.spd\*\(P\.spr\?1\.45:\.85\)\*/,'walk 15 % slower, sprint faster');assert.match(h,/P\.sta=Math\.max\(0,P\.sta-dt\*18\)/);assert.match(h,/makeNoise\(P\.x,P\.y,240,1\)/,'sprinting is loud');
 assert.match(h,/K\[KB\('sprint'\)\]\|\|COARSE&&\(inp\.spr\|\|\(SPM\(\)===0\?inp\.dspr:SPM\(\)===2&&joy>=\.96\)\)/,'shift on PC; phones: double tap and hold, button, or (only when chosen) the joystick edge');assert.match(h,/sprint:'shift'[,}]/);
 assert.ok(128*.85>102,'walking still outpaces an average runner');assert.ok(128*1.45>122*1.1,'sprint escapes even the fastest biker');
 assert.match(h,/P\.cmb=kn&&gt-\(P\.cmbT\?\?-9\)<st\.rate\+\.55\?\(P\.cmb%3\)\+1:1;/,'pause resets the combo');assert.match(h,/meleeSwing\(\{\.\.\.st,dmg:st\.dmg\*1\.8\},wd,1\.5\)/,'third hit stronger');
 assert.match(h,/spr:P\.spr\?1:0,k3:P\.cmb===3&&P\.swing>0\?1:0,/,'sent to others');assert.equal((h.match(/spr:s\.spr===1,k3:s\.k3===1,/g)||[]).length,2,'both receivers read it');assert.match(h,/const WU=o\.k3\?K\.wu3:K\.wup,TH=o\.k3\?K\.th3:K\.thr;/,'own animation')});

test('ausrüstung 02: Oberteil und Jacke sind ein Platz, alte Stände behalten Stärke',()=>{
 assert.match(h,/const SLOTS=\[\['w','Waffe'\],\['h','Helm'\],\['b','Oberteil'\],\['v','Weste'\],\['l','Hose'\]\]/);assert.doesNotMatch(h,/sl:'j'/);
 assert.match(h,/jacket:\{n:'Lederjacke',sl:'b',t:1,a:10,h:18,/);assert.match(h,/moto:\{n:'Motorradjacke',sl:'b',t:2,a:14,h:26,/);assert.match(h,/flannel:\{n:'Holzfällerhemd',sl:'b',t:1,a:10,h:18,/);
 const source=TPS+h.slice(h.indexOf('function normMe('),h.indexOf('let base=fixBase(defBase())'));
 const ARM={tshirt:{sl:'b',a:1,h:0},flannel:{sl:'b',a:10,h:18},jacket:{sl:'b',a:10,h:18,jk:1},moto:{sl:'b',a:14,h:26,jk:1}},RAR=[{m:1},{m:1.15},{m:1.3},{m:1.5}];
 const run=(inv,eq)=>{const me={inv,eq};vm.runInNewContext(source+';normMe()',{me,afxFix:AFF,OLDW:{},WPN:{},ARM,RAR:NR,clamp:(n,a,b)=>Math.max(a,Math.min(b,n))});return me};const NR=[{m:.88},...RAR],nmu=it=>NR[it.r].m*(1+.12*(it.u|0));
 const mu=it=>RAR[it.r].m*(1+.12*(it.u|0)),old={tshirt:[1,0],flannel:[4,8],jacket:[6,10],moto:[10,18]};
 const cases=[[{id:'a',k:'a',b:'moto',r:3,u:5},{id:'b',k:'a',b:'flannel',r:3,u:10}],[{id:'a',k:'a',b:'jacket',r:0,u:0},{id:'b',k:'a',b:'tshirt',r:0,u:0}],[{id:'a',k:'a',b:'moto',r:1,u:0},null]];
 for(const [J,B] of cases){const inv=[J,B].filter(Boolean).map(x=>({...x})),ov=[J,B].filter(Boolean).reduce((s,it)=>s+old[it.b][0]*mu(it)+old[it.b][1]*mu(it)/2,0);
  const me=run(inv,{j:J.id,...(B?{b:B.id}:{})});assert.equal(me.eq.j,undefined,'Jacken-Platz entfernt');const k=me.inv.find(i=>i.id===me.eq.b);assert.ok(k,'eins bleibt angelegt');assert.equal(me.inv.length,inv.length,'das andere bleibt im Inventar');
  assert.ok(ARM[k.b].a*nmu(k)+ARM[k.b].h*nmu(k)/2+1e-6>=ov||k.u===10,'niemand wird schwächer')}
 const me=run([{id:'x',k:'a',b:'flannel',r:0,u:0}],{b:'x'});assert.equal(me.eq.b,'x');assert.equal(me.eqMig,undefined,'neue Stände unverändert');
});

test('oberfläche 05: compass in minimap, collapsible goal, near labels, one goal list, simple/advanced settings, horde warning, supply smoke',()=>{
 assert.match(h,/sfx\('click'\);openSheet\('goal'\)/,'goal chip opens the goal list on every device');assert.match(h,/#goalT\{position:fixed;left:50%;top:calc\(max\(8px,env\(safe-area-inset-top\)\) \+ 54px\);transform:translateX\(-50%\);z-index:5;pointer-events:auto;/);
 assert.match(h,/if\(dist\(P\.x,P\.y,o\.cx,o\.cy\)>130\)continue;/,'E8');assert.match(h,/u\.lb\.scale\.set\(15\/FS,3\.75\/FS,1\)/,'E9 smaller');assert.match(h,/lb\.visible=!!nm&&dist\(P\.x,P\.y,x,y\)<150;/,'E9 near only');
 assert.match(h,/data-a="optv:0">Einfach<\/button><button class="\$\{adv\?'on':''\}" data-a="optv:1">Erweitert/,'E15');assert.match(h,/if\(a==='optv'\)\{/);
 assert.match(h,/hw:hrdW&&!hrdC\?\[Math\.round\(hrdW\.x\),Math\.round\(hrdW\.y\)\]:0,/,'V3 sent to guests');assert.match(h,/if\(hrdT<=45&&!hrdPre&&!evBusy\(\)\)\{hrdPre=hordeRoute\(plPos\(\)\);/,'V3 warned ahead');assert.match(h,/const pts=hrdPre\|\|hordeRoute\(plPos\(\)\);/,'same route as announced');
 assert.match(h,/rote Rauchsäule und flackernde Fackel/,'V4');
 const opt=h.slice(h.indexOf('function optsH(){'),h.indexOf('/* ---------- Ersteinrichtung'));for(const k of ['snd','mus','aim','stat','stickFix','vib','dmgNum','kmp','autoRl','names','pblur','zeyes','goal'])assert.equal((opt.match(new RegExp("t\\('"+k+"',",'g'))||[]).length,1,k+' exactly once');assert.equal((opt.match(/data-a="fps:/g)||[]).length,1,'frame rate exactly once');
});

test('base 07: mood shown on residents, automatic party, defence explained, tiered achievements keep old unlocks',()=>{
 assert.match(h,/const moodIc=\(\)=>base\.moral<40\?'😟':base\.moral<70\?'😐':'😊'/,'V5 icon');assert.match(h,/if\(md<40\)\{u\.head\.rotation\.x=\.38;u\.body\.rotation\.x=\.14\}/,'V5 posture');assert.match(h,/const L=md<40\?SAYL:md<70\?SAYM:SAYH/,'V5 sayings');
 assert.doesNotMatch(h,/data-a="party"/,'E12 button removed');assert.doesNotMatch(h,/if\(a==='party'\)/);assert.match(h,/if\(phase==='day'&&base\.moral<40&&\(r\.food\|0\)>=20&&\(r\.weed\|0\)>=10&&Date\.now\(\)-\(base\.pty\|\|0\)>300000\)/,'E12 automatic');assert.match(h,/startNight\(\);partyCk\(dt\);/);
 assert.match(h,/<b>💂 Wachen \$\{gn\} · 🗼 Wachtürme \$\{tb\}\/3<\/b>/,'E11, since Base lebt 01 the guards man the watchtowers');assert.match(h,/h\+=`<h4 class="ksh">Verteidigung<\/h4><div class="defg">/);assert.match(h,/filter\(k=>\(!BLD\[k\]\.hid\|\|k==='armory'\)&&!\/\^tower\/\.test\(k\)\)/,'watchtowers listed under defence');
 const ids=['k10','k250','k1000','w3','w10','loot25','build5','rev3','res2','chop50','scrap20','harv20','del1k','big10','gift5','lvl10','lvl25','dog5'];
 const src=h.slice(h.indexOf('const ACHG='),h.indexOf('const achN='));const me={kills:300,best:4,lvl:12,st:{},dog:{lv:9},ach:{}};const {ACH}=vm.runInNewContext(src+';({ACH})',{me});
 for(const id of ids)assert.ok(ACH.some(a=>a[0]===id),'old achievement '+id+' kept');assert.equal(ACH.length,42);
 const got=ACH.filter(a=>a[4]()).map(a=>a[0]);assert.equal(JSON.stringify(got),JSON.stringify(['k10','k250','w3','lvl10','dog5','dog8']));assert.equal(JSON.stringify([...new Set(ACH.map(a=>a[6]))]),'[0,1,2]');
});

test('figures 04 / graphics 08: soft merged figure parts, face details, headwear by gear, grading, rim light, contact shadows, bevels',()=>{
 assert.match(h,/function mkFig\(o\)\{const g=new T3\.Group\(\),body=new T3\.Group\(\);g\.add\(body\);const zom=!!o\.zom,F4=!BATLOW,/,'battery mode keeps the simple figures');
 for(const k of ['headH:head4(0,0)','headZ:[0,1,2].map(v=>head4(1,v))','hairH:hair4(0)','shoeH:shoe4(','beltH:belt4(0)','eyes:mergeC(','hat:mergeC(','hood:mergeC('])assert.ok(h.includes(k),'merged geometry '+k);
 assert.match(h,/function skull4\(zom,v\)\{[\s\S]{0,900}?addScaledVector\(nv\.fromBufferAttribute\(n,i\),-\.42\*k\)/,'zombie eyes sunken into the skull');
 assert.match(h,/for\(const e of u\.eyes\)e\.scale\.set\(1,ey,e\.userData\.m\?1:ex\)/,'merged eyes still blink');
 assert.match(h,/figHat\(f,cl\.b==='flannel'\|\|SEASON==='winter',!b\)\}/,'hat and hood follow the equipment, so host and guests see the same');
 assert.match(h,/R3\.toneMapping=T3\.CustomToneMapping;/);assert.match(h,/const G8ON=\(\)=>!BATLOW&&OPT\('q'\)>0;/,'shader effects from medium quality, low quality tints light only');assert.match(h,/R3\.toneMappingExposure=\(dA\*\(1-nN\)\+\(1\+nN\)\*nN\)\*\(1-ci\*\.5\);RIMU\.value=BATLOW\?0:\.55\*nN\*\(1-ci\)/,'day, dusk and night grading plus rim light at night');
 assert.match(h,/if\(F4\)for\(const k in M\)if\(!M\[k\]\.isMeshBasicMaterial\)rimMat\(M\[k\]\);/);
 assert.match(h,/st\.carS=mk\('car',cars,60,30\);st\.dmpS=mk\('dmp',dumps,34,22\)/,'contact shadows under cars and bins');
 assert.match(h,/bev:roundGeo\(1,1,1,\.07,2\)/);assert.match(h,/mgAdd\(p,\(BATLOW\?GB\.box:GB\.bev\),0,6\.5,0,0,0,0,44,7,20,'#ffffff'\)/,'bevelled car body');
 assert.match(h,/Außenecken mit Fase[\s\S]{0,900}?rp\.p\.push\(x,y,z\);rp\.n\.push\(qx,0,qz\)/,'house corners chamfered (one outward face per corner)');
 assert.match(h,/VCM\.customProgramCacheKey=\(\)=>'vcm8'\+\(G8ON\(\)\?'':'b'\)/,'procedural plaster and wood grain without textures');
 assert.match(h,/const _DG=\{\};function DGs\(k,f\)/,'dogs share their geometries');
});
test('zombies 06 fix: thumbs to the side, flow field avoids dumpsters, staggered anti-stuck with off-screen relocation',()=>{
 assert.match(h,/hO\[0\]\.scale\.z=-1;if\(!zom\)/,'left hand mirrored so the thumb sits inside');
 assert.match(h,/for\(const o of dumps\.concat\(trees\)\)\{if\(isUG\(o\.x\)\)continue;[\s\S]{0,300}dil\[j\*MW\+i\]=1\}\}\n fdist=/,'dumpsters and trees enter the flow mask');
 assert.match(h,/z\.pgC=\(z\.pgC\?\?Math\.random\(\)\*1\.5\)\+dt;if\(z\.pgC>1\.5\)/,'stuck check staggered every 1.5 s per zombie');
 assert.match(h,/function zUnstuck\(z,tx,ty,PL\)\{[\s\S]{0,200}!PL\.some\(q=>dist\(q\.x,q\.y,z\.x,z\.y\)<420&&los/,'relocation only out of sight');
});
test('zombies 06: startle, view cone, search, delayed herd with limited chain, headlamp synced to guests',()=>{
 assert.match(h,/cone=z\.w\?\(behind\?\.65:1\):fc>=\.5\?1:fc>=-\.34\?\.55:\.27/,'front cone full range, sides shorter, behind mostly hearing');
 assert.match(h,/nightA>\.5\?\(T\.lo\?\.65:1\.12\):1/,'headlamp on = noticed earlier, off = harder to spot');
 assert.match(h,/z\.sn=z\.eat>0\|\|z\.dz>0\?\.6:\.3/,'feeding or dozing zombies sniff 0.6 s before rushing');
 assert.match(h,/if\(z\.sn<=0\)\{z\.rsT=1\.4;z\.alT=gt;zGrowl\(/,'hiss then rush');
 assert.match(h,/z\.sr=rr\(5,10\);z\.nx=z\.lkx;z\.ny=z\.lky/,'search 5-10 s at the last known spot');
 assert.match(h,/q\.hfD=rr\(\.35,1\.1\);q\.hfG=\(src\.hfG\|0\)\+1/,'herd follows with a delay');assert.match(h,/if\(\(z\.hfG\|0\)<3\)zAlarm\(z,150/,'chain limited');
 assert.match(h,/zPs\(q\)\]\)\}/,'pose code sent to guests');assert.match(h,/z\.psV=ps[;}]/,'guests apply the pose code');
 assert.match(h,/lo:LAMPOFF\?1:0/,'lamp state sent');assert.match(h,/if\(p\.lob\|\|p\.lo\|\|/,'peers without lamp draw no beam');
});
test('zombies 07: idle poses, dozing, door banging until it breaks for the day, limping, grabbing corpses away from entrances',()=>{
 assert.match(h,/function zIdlePick\(z\)\{if\(Math\.random\(\)<\(nightA<\.5\?\.35:\.12\)\)\{z\.dz=rr\(10,25\)/,'dozing more often by day');
 assert.match(h,/z\.ipq=\{k:3,[\s\S]{0,40}a:a\+Math\.PI\}/,'leans with the back to a wall');assert.match(h,/z\.ipq=\{k:4,/,'stares at a shop window');
 assert.match(h,/const need=13\*Math\.max\(\.6,\(difOf\(\)\.hp\|\|1\)\)/,'door strength by difficulty, faster with more zombies');
 assert.match(h,/function doorBroken\(b\)\{const d=DOORS\.get\(b\.id\);return !!d&&d\.br&&d\.day===doorDay\(\)\}/,'broken until the next day');
 assert.match(h,/dr:doorNet\(\)/,'door state to guests');assert.match(h,/doorNetIn\(m\.dr\)/);
 assert.match(h,/if\(z\.legD>z\.max\*\.2\)z\.lm=1;if\(z\.legD>z\.max\*\.5&&!z\.crawl/,'leg hits: limp, then crawl');
 assert.match(h,/function lieOk\(x,y\)\{if\(Math\.max\(Math\.abs\(x-BX\),Math\.abs\(y-BY\)\)<BH\+400\)return false;for\(const b of blds\)if\(b\.door/,'no grabbing corpses at entrances');
 assert.match(h,/\(P\.air>0&&\(gz\.ly\|\|gz\.psV===12\)\)/,'dodge frees from a corpse');
});
test('wachen 02: patrol by day, posts with sway by night, half run to an attacked section, chase zombies inside, melee, retreat to the infirmary, calls, reload, orders; host only',()=>{
 assert.match(h,/\.slice\(0,Math\.max\(1,Math\.floor\(L\.length\/2\)\)\);for\(const g of av\)g\.as=gAlarm/,'at most half answer an attack');
 assert.match(h,/if\(ch<BH-4&&cmd!=='h'&&!\(g\.rt>0\)\)\{if\(gt-gZinT>8\)\{gZinT=gt;gShout\(g,9\)\}if\(d>60\)\{dx2=tg\.x;dy2=tg\.y/,'zombies inside the base are chased');
 assert.match(h,/if\(d<tg\.r\+16\)\{if\(g\.cd<=0\)\{g\.cd=\.8;g\.lunge=1;hurtZ\(tg,guardDmg\(lv\)\*st\.moral/,'melee with unchanged damage');
 assert.match(h,/if\(!\(g\.rt>0\)&&g\.hp<35\)\{g\.rt=1;gShout\(g,11\)\}/,'retreat when hurt');assert.match(h,/const m=medSpot\(\)\|\|\{x:BX,y:BY\}/,'to the infirmary');
 assert.match(h,/function guardPlan\(dt\)\{if\(isCl\(\)\)return;/,'plan only on the host');assert.match(h,/if\(isCl\(\)&&guardCl\(dt\)\)return;/,'guests only display');
 assert.match(h,/gd:guardNet\(\)/);assert.match(h,/guardNetIn\(m\.gd\)/);
 assert.match(h,/data-a="gcm:\$\{i\}">Befehl: \$\{GCMD\[g\.cmd\|\|'p'\]\}/,'order per guard');assert.match(h,/g\.cmd==='h'\|\|g\.cmd==='f'\?\{cmd:g\.cmd\}:\{\}/,'order survives save');
});
test('herr s. 02: tips only houses whose main crate is still full',()=>{
 assert.match(h,/function herrsMain\(b\)\{return b\.crate\?!\(b\.crate\.cd>0\):!\(b\.cd>0\)\}/);
 assert.match(h,/function herrsTip\(n\)\{let best=null;const C=\[\];for\(const b of blds\)\{if\(!b\.loot\|\|!b\.ent\|\|!herrsMain\(b\)\)continue;/);
 assert.match(h,/if\(!best\)\{nSay\(n,'thx'\);return\}/,'existing line when nothing is found');
});

test('hochformat 01 / ein-daumen 01: touch only, phones upright, guest messages checked, no new save fields required', () => {
 assert.match(h,/Handy hochkant halten/);assert.doesNotMatch(h,/Handy quer halten/);
 assert.equal(JSON.parse(fs.readFileSync(__dirname+'/../manifest.webmanifest','utf8')).orientation,'any','tablets may choose, phones are locked in code');
 assert.match(h,/;\{thumbUpd\(dt,m\);const g=thGo\(dt,m\)/,'automation runs on every device since Desktop 01');assert.match(h,/if\(inp\.mA\)\{TH\.hand=gt\+\.6;/,'mouse and attack key go first');
 assert.match(h,/stickFix:COARSE\?0:1/);assert.match(h,/aatk:1,aloot:1,hand:0,aatk2:0,aloot2:0,aeat:1/,'automation and auto food are on by default, one-handed is the default, off in two-handed mode');
 assert.match(h,/m\.t==='npt'\)\{[^}]*dist\(n\.x,n\.y,q\.x,q\.y\)<110/,'host checks the distance before a guest tap talks to a figure');
});

test('kamera 04/05 / hud 05: camera turns by hand (follow option off), screen directions, view hole, noise-safe ground shader, one goal chip', () => {
 {const F=vm.runInNewContext('('+h.match(/const FC=(\{[^\n]*?\});/)[1]+')');assert.ok(F.pit>=.55&&F.pit<=.65&&F.min<F.dist&&F.dist<F.max);}
 for(const old of [/TPC\b/,/camFixed/,/requestPointerLock/,/camAuto/,/mlock/,/mmRot/,/camReset/,/function (tpSteer|camFollow|yawTo|camSnap|camHit)\b/])assert.doesNotMatch(h,old,'old turning camera is gone: '+old);
 {/* gedreht wird nur durch Wischen, Tasten, Auslaufen und das Zurückdrehen: ohne Eingabe bleibt der Winkel exakt stehen, auch beim Laufen */
  const a=h.indexOf('const CAMA='),src=h.slice(a,h.indexOf('\n}',h.indexOf('function camMove(',a))>0?h.indexOf('\n',h.indexOf('function camMove(',a)):a);
  const c=vm.runInNewContext('const CNO=-Math.PI/2,camS={yaw:CNO,v:0,to:null,drag:0},camR=()=>camS.yaw-CNO,started=true,P={dead:0},inp={keys:{}},KB=k=>k,sfx=()=>{},OPT=()=>0,TH={a:0},gt=0,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));'+src+';({camS,P,inp,camUpd,camMove,camNorth,camTurn})',{Math});
  c.inp.mx=1;for(let i=0;i<200;i++){c.P.dir=i;c.camUpd(.05)}assert.equal(c.camS.yaw,-Math.PI/2,'no automatic turning');
  let m=c.camMove(0,-1);assert.ok(m[0]===0&&m[1]===-1,'north: up is north');c.camTurn(Math.PI/2);m=c.camMove(0,-1);assert.ok(Math.abs(m[0]-1)<1e-9&&Math.abs(m[1])<1e-9,'turned right: up is east');m=c.camMove(1,0);assert.ok(Math.abs(m[1]-1)<1e-9,'right is south');
  c.camS.v=2;const y0=c.camS.yaw;for(let i=0;i<60;i++)c.camUpd(1/30);const run=c.camS.yaw-y0;assert.ok(run>.05&&run<.4,'short run-out: '+run);assert.equal(c.camS.v,0);const y1=c.camS.yaw;for(let i=0;i<60;i++)c.camUpd(1/30);assert.equal(c.camS.yaw,y1,'then it stays');
  c.camNorth();for(let i=0;i<60;i++)c.camUpd(1/30);assert.equal(c.camS.yaw,-Math.PI/2,'back to north')}
 assert.equal((h.match(/camS\.yaw=/g)||[]).length,3,'only camTurn, camUpd (north) and the game start set the angle');
 assert.match(h,/dot\(vOcW\.xz-uOcP\.xz,normalize\(uOcC\.xz-uOcP\.xz\)\)>1\./,'only houses between figure and camera are cut open');
 assert.match(h,/const ob=m\.onBeforeCompile,ck=m\.customProgramCacheKey\(\);/,'every material keeps its own shader program');
 assert.match(h,/new T3\.MeshLambertMaterial\(\{map:gt0\}\)/,'no pow(0,0) on the ground');assert.match(h,/rebuildBase\(\);occScan\(st\.baseG\)/,'base buildings get the view hole too');
 assert.match(h,/function jumpStart\(ok\)\{if\(COARSE&&!ok\|\|/);assert.match(h,/function goal5\(\)/);assert.match(h,/function toastMs\(m,cls\)\{return \/tip\/\.test\(cls\)\?5200:Math\.min\(3000/,'short toasts, tips stay a little longer');
});

test('base alarm: host decides stage and side, guests take it from the net, one layer without CSS animation', () => {
 const src=h.slice(h.indexOf('const AL={s:0'),h.indexOf('function alarmPt()'));
 const c={gt:100,zs:[],BX:0,BY:0,BH:300,phase:'night',wallHp:100,base:{b:{wall:1}},wallMax:()=>100};const [AL,sim]=vm.runInNewContext(src+';[AL,alarmSim]',c),tick=(s=.25)=>{for(let i=0;i<s*4;i++){c.gt+=.25;sim(.25)}return AL.s};
 const z=(x,y)=>({w:1,x,y,r:12,rise:1});assert.equal(tick(),0);c.zs=[z(320,10),z(322,40)];assert.equal(tick(3),0,'standing at the wall is no attack yet');
 c.wallHp=90;assert.equal(tick(),1);assert.equal(AL.d,3,'east');c.wallHp=29;assert.equal(tick(),2);c.wallHp=0;assert.equal(tick(),3);c.zs=[z(10,10)];assert.equal(tick(20),3,'stays while zombies are inside');c.zs=[];assert.equal(tick(4),0);
 c.zs=[z(10,10)];assert.equal(tick(),3);c.zs=[];c.wallHp=35;assert.equal(tick(),0,'repaired');c.wallHp=20;c.phase='day';assert.equal(tick(),0);
 assert.match(h,/function alarmUpd\(dt\)\{if\(!isCl\(\)\)alarmSim\(dt\)/);assert.match(h,/al:\[AL\.s,AL\.d\]/);assert.match(h,/Array\.isArray\(m\.al\)/);assert.doesNotMatch(h,/#alR[^}]*animation/);assert.match(h,/'alq','Warnblinken reduzieren'/);
});
test('deckung 01: cover direction, reduced ranged damage only from beyond the cover, sliding stops at the edge',()=>{
 const src=h.slice(h.indexOf('let uiCov=false;const COV='),h.indexOf('/* Haltung: mit der Schulter'));
 const MW=100,MH=100,MC=4,c={Math,MW,MH,MC,COVM:new Uint8Array(MW*MH),BX:9e3,BY:9e3,BH:263,base:{traps:[]},baseDecor:[],wallSolid:()=>false,isUG:()=>false,isCl:()=>false,RAIDT:{},zs:[],me:{covH:1},toast:()=>{},einfHit:()=>{},inp:{},TH:{},dist:(a,b,x,y)=>Math.hypot(a-x,b-y),clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),angD:(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b))),P:{x:200,y:220,mv:0,dead:0}};
 vm.runInNewContext(src+';this.api={COV,covBox,covAt,covF,covUpd,covSlide}',c);const A=c.api,P=c.P;A.covBox(200,196,0,42,18);
 const a=A.covAt(200,220);assert.ok(Math.abs(a+Math.PI/2)<.2,'cover lies north');assert.equal(A.covAt(200,280),null,'too far away');
 const q={x:200,y:220,cv:true};assert.equal(A.covF(q,200,50),.35);assert.equal(A.covF(q,200,380),1,'from behind: full damage');assert.equal(A.covF({...q,cv:false},200,50),1);assert.equal(A.covF({x:200,y:280,cv:true},200,50),1,'the host checks the place itself');
 const run=(s,x=0,y=0)=>{for(let i=0;i<s*50;i++)A.covUpd(.02,x,y,Math.hypot(x,y))};
 run(2);assert.ok(!P.cov,'no threat, no cover');
 c.zs.push({x:200,y:80,type:'spitter',rise:1});run(.1,0,-1);run(.2);assert.ok(!P.cov);run(.4);assert.ok(P.cov,'ducks after a short stop');
 assert.ok(A.covSlide(1,0)[0]>.9,'slides to the right along the car');for(let i=0;i<200;i++){A.covUpd(.02,1,0,1);const v=P.cov&&A.covSlide(1,0);if(v){P.x+=v[0]*2;P.y+=v[1]*2}}assert.ok(P.cov&&P.x>210&&P.x<245,'glides to the edge and stays there: '+P.x);assert.equal(A.covF({x:P.x,y:P.y,cv:true},200,80),.35,'still protected at the edge');
 run(.04,0,-1);assert.ok(!P.cov,'straight at it leaves the cover');P.x=200;P.y=220;run(.6);assert.ok(P.cov);c.zs[0].dead=1;run(2.5);assert.ok(!P.cov,'stands up when the threat is gone');
 c.zs[0]={x:200,y:300,type:'walker',aggro:5,rise:1};run(1);assert.ok(!P.cov,'a zombie on the open side: no cover');
 assert.match(h,/cr:P\.cr\?1:0,cv:P\.cov\?1:0,ca:/);assert.equal((h.match(/cv:s\.cv===1,covA:/g)||[]).length,2,'both receivers read the pose');
 assert.match(h,/const danger=TH\.a\|\|P\.cov\|\|/,'no auto loot in cover');
});
test('rückmeldung 01: table is insert-only for players, admin reads, deletes and marks; reports carry no addresses, mails or ids',()=>{
 const q=fs.readFileSync('docs/supabase.sql','utf8'),i=q.indexOf('create table if not exists public.meldungen'),s=q.slice(i);assert.ok(i>0);
 assert.match(s,/alter table public\.meldungen enable row level security/);assert.match(s,/revoke all on public\.meldungen from anon, authenticated/);
 const an=[...s.matchAll(/^grant ([^;]*?) on public\.meldungen to anon;/gm)].map(m=>m[1]);assert.equal(an.length,1);assert.match(an[0],/^insert \(/);assert.doesNotMatch(an[0],/erledigt|erstellt/);
 assert.deepEqual([...s.matchAll(/^grant ([^;]*?) on public\.meldungen to authenticated;/gm)].map(m=>m[1]),['select, delete','update (erledigt)']);
 assert.equal((s.match(/ to anon\b/g)||[]).length,2,'one grant and one insert policy');assert.match(s,/for insert to anon with check \(erledigt = false\)/);
 const src=h.slice(h.indexOf('function rmClean('),h.indexOf('\n',h.indexOf('function rmClean(')));const f=vm.runInNewContext(src+';rmClean',{NET:{code:'ABC12'}});
 const r=f('Fehler bei max@example.org in https://example.org/zm/index.html?raum=ABC12:12:34 Raum ABC12 Geraet 0f8fad5b-d9cb-469f-a165-70867728950e',500);
 for(const x of ['max@','example.org','ABC12','0f8fad5b'])assert.ok(!r.includes(x),x+' in '+r);assert.equal(f('x'.repeat(20),10).length,10);
 assert.match(h,/za_dbg'\)\|\|navigator\.webdriver\)&&!window\.__STAT\)return false\}catch\(e\)\{return false\}return typeof fetch==='function'\}\nfunction rmPut/,'tests never reach the real address');
});
test('treffer 03: death depends on hit direction and weapon, stops at walls, guests replay the choice of the host',()=>{
 const src=h.slice(h.indexOf('let HK=null;'),h.indexOf('function hurtZ(z,d,fromP,kx,ky){'));let wall=1e9;const A=vm.runInNewContext(src+';({deathKind,deathEnd,hkOf})',{Math,freeC:x=>x<wall,hitBase:()=>false});
 const z={type:'walker',x:100,y:100,dir:0},k=(w,kx,ky,q=.1,o=z)=>A.deathKind(o,w,kx,ky,q);
 assert.equal(k('p',-1,0).fd,1,'shot from the front: backwards');assert.ok(Math.abs(Math.cos(k('p',-1,0).d)-1)<1e-9,'keeps facing the shooter');assert.equal(k('p',-1,0,.9).fd,4,'or down on the knees');
 assert.equal(k('p',1,0).fd,0,'shot in the back: forwards');assert.equal(k('p',0,1).fd,2);assert.equal(k('p',0,-1).fd,3);
 for(const w of ['s','b','e']){assert.equal(k(w,-1,0).fd,5);assert.ok(k(w,-1,0).f>k('p',-1,0).f,'heavy hits throw further')}assert.equal(k('k',-1,0).fd,6,'knife: slumps down');assert.equal(k('k',-1,0).f,0);
 assert.equal(k('p',-1,0,.1,{...z,crawl:1}).fd,7);assert.ok(k('s',-1,0,.1,{...z,type:'boss'}).f<5,'bosses are too heavy');assert.ok([4,6].includes(k(null,null,null).fd));
 assert.deepEqual([...A.deathEnd(z,{f:42},1,0)],[142,100]);wall=120;assert.ok(A.deathEnd(z,{f:42},1,0)[0]<120,'stops at the wall');
 assert.equal(A.hkOf({ty:'r',g:'shotgun'}),'s');assert.equal(A.hkOf({ty:'m',g:'knife',r:.3,d:8}),'k');assert.equal(A.hkOf({ty:'m',g:'shovel',r:.7,d:18}),'b');
 assert.match(h,/bs:z\.type==='boss'\?1:0,dk:z\.dk\}/,'host sends pose, facing and place');assert.match(h,/z\.dk=Array\.isArray\(m\.dk\)&&m\.dk\.length===4/);assert.match(h,/HK=HKS\.includes\(m\.hk\)\?m\.hk:'m'/,'guest weapon counts');
});
test('ragdoll 01: own verlet doll lands where the host says, keeps bone lengths and joint limits, never sinks into ground, cars or walls',()=>{
 const src=h.slice(h.indexOf('const RAG={'),h.indexOf('let _rgV=null'))+h.slice(h.indexOf('function ragJoints(r){'),h.indexOf('function ragTick(){'));let wall=1e9;
 class V3{set(x,y,z){this.x=x;this.y=y;this.z=z;return this}}
 const c={Math,Float64Array,T3:{Vector3:V3},FIG:{hip:17.4,sh:28.8,head:35,up:8.6,fo:7},cars:[],dumps:[],DYN:new Map(),clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),dist:(a,b,x,y)=>Math.hypot(a-x,b-y),rHash:(a,b)=>{const v=Math.sin(a*12.9898+b*78.233)*43758.5453;return v-Math.floor(v)},blk:x=>x>wall,hitBase:()=>false,BX:5000,BY:5000,BH:200,gt:0,ragSnap:()=>({}),ragHair(){},_rgV:null};
 const A=vm.runInNewContext('var _rgV=null;'+src+';({RAG,ragStart,ragStep,ragFast,rgAx,rgOk,RGL,RGR})',c);
 const fig=()=>{const o=(x,y,z)=>({localToWorld(v){v.x+=x;v.y+=y;v.z+=z;return v}}),b=o(0,0,0);b.scale={x:1,y:1,z:1};return{scale:{x:1},position:{x:0,y:0,z:0},quaternion:{clone(){return this}},updateMatrixWorld(){},userData:{body:b,hipL:o(0,17.4,-2.35),hipR:o(0,17.4,2.35),shL:o(.2,28.8,-6.7),shR:o(.2,28.8,6.7),head:o(.3,35,0),elL:o(1,20.3,-7),elR:o(1,20.3,7),knL:o(.6,9,-2.35),knR:o(.6,9,2.35)}}};
 const P=(r,i)=>[r.p[i*3],r.p[i*3+1],r.p[i*3+2]],D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>a.map((v,k)=>v-b[k]);
 const run=(rg,tx,ty,seed=7,each)=>{const r=A.ragStart(fig(),rg,tx,ty,seed);let n=0;while(r.on&&n++<400){A.ragStep(r,6);if(each)each(r)}assert.ok(!r.on&&r.t>=2&&r.t<=2.85,'freezes after 2–3 s: '+r.t);return r};
 const good=(r,m,tol=1.3)=>{assert.ok([...r.p].every(Number.isFinite));for(let i=0;i<13;i++)assert.ok(r.p[i*3+1]>=A.RGR[i]-.05,m+': point '+i+' above ground');A.RGL.forEach(([a,b,ty],k)=>{const d=D(P(r,a),P(r,b))/r.L[k];if(ty)assert.ok(d>.86,m+': min '+a+'-'+b+' '+d);else assert.ok(Math.abs(d-1)*r.L[k]<tol,m+': bone '+a+'-'+b+' '+d)});
  /* Knie nur nach hinten, Kopf begrenzt, liegt wirklich am Boden */const [X,Y]=A.rgAx(r.p);const nk=sub(P(r,4),[0,1,2].map(k=>(r.p[6+k]+r.p[9+k])/2));assert.ok(dot(nk,Y)/Math.hypot(...nk)>.35,m+': neck');assert.ok((r.p[1]+r.p[4]+r.p[7]+r.p[10])/4<14,m+': down');
  for(const [a,b,d] of [[0,9,10],[1,11,12]]){const t=sub(P(r,b),P(r,a)),e=sub(P(r,d),P(r,b)),T=t.map(v=>v/Math.hypot(...t));assert.ok(dot(T,Y)<.75,m+': thigh not through the belly');const pr=e.map((v,k)=>v-T[k]*dot(e,T)),fw=X.map((v,k)=>v-T[k]*dot(X,T)),l=Math.hypot(...fw);/* eingeklemmt an Auto oder Wand dreht die Darstellung den Oberschenkel mit, das Knie selbst beugt nie nach vorn (K.rotation = sg*Winkel) */if(l>.6&&tol<1.5)assert.ok(dot(pr,fw)/l<2.6,m+': knee bends backwards only '+dot(pr,fw)/l)}};
 const cen=r=>[(r.p[0]+r.p[3]+r.p[6]+r.p[9])/4,(r.p[2]+r.p[5]+r.p[8]+r.p[11])/4];
 for(const [m,rg,f] of [['front',[314,10,0],-12],['back',[0,10,0],10],['side',[157,10,0],0],['shot',[314,30,0],-42],['explosion',[0,40,0],50],['shovel',[314,24,0],-28],['knife',[314,2,0],0],['head',[314,10,1],-12],['boss',[314,12,0],-10]])for(const seed of [3,71,512]){const r=run(rg,m==='side'?0:f,m==='side'?8:0,seed);good(r,m);const [x,y]=cen(r);assert.ok(Math.hypot(x-r.tx,y-r.ty)<5,m+' ends at the place of the host: '+x+','+y)}
 {/* von vorn getroffen: Rücken unten, von hinten: Bauch unten */const a=A.rgAx(run([314,10,0],-12,0).p)[0][1],b=A.rgAx(run([0,10,0],10,0).p)[0][1];assert.ok(a>.3,'on the back '+a);assert.ok(b<-.3,'on the belly '+b)}
 {/* zwei Rechner, gleiche Vorgabe: gleiche Lage */const a=run([314,30,0],-42,0),b=run([314,30,0],-42,0);assert.ok(D(P(a,4),P(b,4))<.01)}
 {/* gegen das Auto: kein Punkt in der Karosserie */c.cars.push({x:-32,y:0,a:Math.PI/2});const r=run([314,30,0],-18,0);good(r,'car',1.8);for(let i=0;i<13;i++){const [x,y,z]=P(r,i);assert.ok(!(Math.abs(x+32)<9&&Math.abs(z)<21&&y<9.5),'point '+i+' inside the car '+[x,y,z])}c.cars.length=0}
 {/* Hauswand: niemand steckt drin */wall=14;const r=run([0,40,0],8,0);for(let i=0;i<13;i++)assert.ok(r.p[i*3]<=14.01,'point '+i+' in the wall');good(r,'wall',1.8);wall=1e9}
 {/* höchstens sechs: die älteste wird sofort fertig gerechnet */A.RAG.on.length=0;const L=[];for(let i=0;i<8;i++)L.push(A.ragStart(fig(),[0,10,0],i*3,0,i));assert.equal(A.RAG.on.length,6);assert.ok(!L[0].on&&!L[1].on&&L[7].on);good(L[0],'frozen early')}
 {const t=process.hrtime.bigint();for(let k=0;k<20;k++)run([0,30,0],40,0,k);const ms=Number(process.hrtime.bigint()-t)/1e6/20/150;assert.ok(ms<.5,'one step of one doll stays cheap: '+ms)}
 assert.equal(A.rgOk([1,2]),null);assert.equal(A.rgOk(['x',1,0]),null);assert.deepEqual([...A.rgOk([99999,999,5])],[700,40,1]);
 assert.match(h,/function ragOK\(x,y\)\{return !!W3&&!BATLOW&&OPT\('q'\)>0&&G9X<2&&dist/,'low quality, low battery and far away keep the fixed poses');assert.match(h,/z\.rgI=rgOk\(m\.rg\)/);assert.match(h,/kd\.rg=z\.rgI/);assert.match(h,/K\.rotation\.set\(0,0,sg\*th\)/);
});
test('innenräume 01: bank, hardware store and mall storage have separate rooms, furniture stays inside and doors stay free',()=>{
 const src=h.slice(h.indexOf('const INN={'),h.indexOf('function innWalls()')),A=vm.runInNewContext(src+';({INN,innP,innSeg})',{Math});
 assert.deepEqual(Object.values(A.INN).map(i=>i.k),['bank','baumarkt','mall']);
 for(const I of Object.values(A.INN)){assert.ok(I.w.length>=1&&I.z>=4&&I.x.length>=1,'rooms, zombies and crates');assert.ok(I.f.filter(f=>f[7]).length>=6,'loot places');
  for(const w of I.w){if(w[4]<0)continue;const [a,b]=A.innSeg(I,w),gap=Math.hypot(a[2]-b[0],a[3]-b[1]);assert.ok(Math.abs(gap-w[5])<1e-6&&gap>=26,'passage is wide enough: '+gap);
   /* kein Möbel im Durchgang */const L=Math.hypot(w[2]-w[0],w[3]-w[1]),u=w[0]+(w[2]-w[0])*w[4]/L,v=w[1]+(w[3]-w[1])*w[4]/L;for(const [k,fu,fv,q,hw,hd] of I.f){const ex=Math.max(0,Math.abs(fu-u)-(q?hd:hw)),ey=Math.max(0,Math.abs(fv-v)-(q?hw:hd));assert.ok(Math.hypot(ex,ey)>11,k+' blocks a passage')}}}
 const B=A.INN.b1,wall=B.w.find(w=>w[6]),m=B.x.find(x=>x[2]);assert.ok(wall&&m[0]>wall[0],'main safe lies behind the vault door');
 assert.match(h,/if\(b\.vlt&&!hasCrow\(\)\)return;if\(hasCrow\(\)\)/,'vault needs the crowbar, lockpicks do not work');
 assert.match(h,/IL\.intensity\+=\(\(b\.inn\?[^;]*1-\.9\*nightA/,'dark at night');assert.match(h,/!ci\|\|od\|\|W3&&W3\.inB&&W3\.inB\.inn/,'headlamp works inside');
});
test('hud 06: accent colours, static glow only, one message zone, hit direction travels to the guest, no overlap checks weakened',()=>{
 const css=h.slice(h.indexOf('/* HUD 06 (Auftrag'),h.indexOf('.acS button{'));assert.match(css,/--ac:#ff8a1f;--ah:#ffb35c/);assert.doesNotMatch(css,/filter:blur|animation:[^;]*infinite|backdrop-filter:blur/);assert.match(css,/body\.eco6\{--ag:transparent;--rg:transparent;--bg6:transparent\}/);
 assert.doesNotMatch(css,/body:not\(\.pt\) #bBag/,'no separate desktop HUD left');assert.match(css,/body\.ls #toasts\{top:calc\(var\(--st\) \+ var\(--kh\)\)/);assert.match(h,/<body class=\"h6 ls\">/);assert.match(h,/const hw=Math\.min\(160,\(h\._w=/,'long labels stay inside the picture (up to 300 px wide on PC)');assert.match(h,/function netHurt\(id,dm,zb,ax,ay\)/);assert.match(h,/playerHurt\(clamp\(\+m\.dm\|\|0,0,999\),[^;]*Number\.isFinite\(m\.ax\)/);assert.match(h,/'seg','acc','Akzentfarbe',\['Orange','Cyan','Weiß'\]/);
 // Warteschlange: Warnungen rücken vor, höchstens fünf warten, gleiche zählen mit
 const src=h.slice(h.indexOf('const M6={'),h.indexOf('function msg6Next(')),c={document:{},setTimeout:()=>1,clearTimeout(){},toastMs:()=>1,msg6End(){},msg6Next(){}};vm.runInNewContext(src+';this.M6=M6;this.f=msg6',c);c.M6.on={m:'x',n:1,el:{classList:{contains:()=>false}}};for(const m of ['a','b','b','c','d','e','f'])c.f(m);c.f('W','red');assert.equal(c.M6.q[0].m,'W');assert.equal(c.M6.q.length,5);assert.ok(c.M6.q.every(o=>o.n===1)||c.M6.q.find(o=>o.m==='b').n===2);
});
test('Grafik 09: stages, soft shadows, light chain and the cascade are wired; low and battery stay on the cheap path',()=>{
 assert.match(h,/const G9L=\(\)=>BATLOW\|\|WBO>1\|\|SWR&&!G9F\?0:/);assert.match(h,/PX9=\(\)=>G9L\(\)>0&&OPT\('film'\)/);
 for(const f of ['c9Mask(m);','c9Paint(g);','creek9(st);','trees9(st);','plants9(st);','treeUpd9(st,ocT,ocN,cullR);','creekUpd9(st,nA,ci);','if(PP.ms)fx9(W3)','facCrack9(g,c.width'])assert.ok(h.includes(f),f);
 assert.match(h,/float pcss9\(/);assert.match(h,/sun\.shadow\.radius=l\?/);assert.match(h,/#ifdef G9GRID/);assert.match(h,/alphaTest:\.4/);assert.match(h,/2\.\*A\*sin\(nA\)/);
 assert.match(h,/st\.spG\.visible=!BATLOW/);assert.match(h,/haloM\.opacity=PX9\(\)\|\|BATLOW/);assert.match(h,/uG9\.value=BATLOW\?-1:G9L\(\)/);
});

test('leistung 01: costly effects are off on touch devices without Kino-Look, the watchdog lowers step by step',()=>{
 const a=h.indexOf('let G9X=0;'),src=h.slice(a,h.indexOf('const N9=',a))+h.slice(h.indexOf('let W9={t:0'),h.indexOf('// ---- Fassaden'));
 const mk=(COARSE,o,eco)=>vm.runInNewContext(src+';({lv:()=>[G9L(),PX9()],X:()=>G9X,run:(ms,s)=>{SMDT=ms/1000;for(let t=0;t<s*1000;t+=ms)g9Watch()}})',{COARSE,BATLOW:0,WBO:0,SWR:0,G9F:0,OPT:k=>k==='fps'?eco?30:60:o[k],SMDT:.016,started:true,document:{hidden:false},BENCH:{on:false}});
 assert.deepEqual([...mk(true,{q:1,film:0},1).lv()],[0,0],'phone default');assert.deepEqual([...mk(true,{q:1,film:1},1).lv()],[1,1],'phone with Kino-Look');assert.deepEqual([...mk(false,{q:1,film:1},0).lv()],[1,1],'PC default');
 const p=mk(false,{q:2,film:1},0);p.run(20,30);assert.equal(p.X(),0,'50 fps stays');p.run(30,12);assert.deepEqual([...p.lv()],[2,0],'below 40 fps: post chain first');p.run(30,12);assert.deepEqual([...p.lv()],[1,0]);p.run(30,30);assert.equal(p.X(),3,'then fine shadows, never further');
 const e=mk(true,{q:1,film:0},1);e.run(33.4,60);assert.equal(e.X(),0,'30 fps saver is not a stutter');e.run(45,14);assert.equal(e.X(),3,'nothing else to drop: straight to small shadows');
 assert.match(h,/zeyes:1,jask:0\}/);assert.match(h,/,q:matchMedia\('\(pointer:coarse\)'\)\.matches\?0:1,eco:0/,'Niedrig on phones, Hoch on PCs');assert.match(h,/SHML=\{m:1024,R:320,all:1,n:3\}/,'smaller shadow map on phones');
});
test('aufräumen 01: every element addressed by id exists in the page or is created by the game',()=>{
 const st=[...h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('').replace(/\/\*[\s\S]*?\*\//g,'').replace(/\{[^{}]*\}/g,'{}'),rest=h.replace(/<style[^>]*>[\s\S]*?<\/style>/g,'');
 const ids=new Set([...st.matchAll(/#([A-Za-z_][\w-]*)/g)].map(m=>m[1])),has=new Set(rest.match(/[A-Za-z_][\w-]*/g));assert.deepEqual([...ids].filter(i=>!has.has(i)),[],'no style for removed elements');
 const js=new Set([...rest.matchAll(/\$\('#([A-Za-z_]\w*)'\)\./g)].map(m=>m[1]));assert.deepEqual([...js].filter(i=>!new RegExp('id="'+i+'"|\\.id=[\'"]'+i+'[\'"]|id=\\\\?["\']'+i).test(rest)),[],'no script access to removed elements');
});
test('sound 02: quieter wind, every ground has its own step, echo by place, louder panned steps of team mates',()=>{
 const src=h.slice(h.indexOf('let SOUT=null'),h.indexOf('/* Sound 07 (Auftrag'));const L=[],node=()=>({gain:{value:1,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},frequency:{value:0,setValueAtTime(){},cancelScheduledValues(){},exponentialRampToValueAtTime(){}},pan:{value:0},connect(){},disconnect(){},start(){},stop(){}});
 const AC={currentTime:1,destination:node(),createGain:node,createStereoPanner:node,createBiquadFilter:node,createOscillator:node},P={x:0,y:0,dead:0,hp:100,sta:100},W3={grU:{wet:{value:0}}},peers=new Map(),B={t:'b',ent:1,kind:'flat',p:'x'};let ug=false;
 const o=vm.runInNewContext(src+';({sndG,stepSnd,bodySnd,peerSteps,boomEar,envTail,S2:SND2,map:m=>{SGM=m},out:()=>SOUT})',{ortAt:()=>null,PK:null,AC,P,W3,peers,WX:{rain:0},g6N:{gl:[[500,500]]},C9:{inDeck:x=>x===900},gq:x=>x===700?[B]:[],inPoly:()=>true,isUG:x=>x>2000,OPT:()=>1,camS:{yaw:-Math.PI/2},S:()=>({maxHp:100}),mode:'multi',master:node(),fxG:node(),sfxLast:{},sfx(){},clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),dist:(a,b,c,d)=>Math.hypot(a-c,b-d),clearTimeout(){},setTimeout(){return 1},Math,smp:(k,v,q)=>L.push([k,v,(q&&q.dl||0)])});
 const d=new Uint8Array(10000);d[0]=1;d[1]=2;d[2]=4;o.map({w:100,d});assert.deepEqual([[0,0],[8,0],[16,0],[24,0],[500,505],[700,0],[900,0],[2500,0]].map(([x,y])=>o.sndG(x,y)),['grass','gravel','stone','stone','glass','wood','wood','stone']);W3.grU.wet.value=1;assert.equal(o.sndG(16,0),'water','puddles splash only when wet');
 const sig=new Set();for(const [x,y] of [[0,0],[8,0],[16,0],[24,0],[500,505],[700,0]]){L.length=0;o.stepSnd(x,y);assert.ok(L.length);sig.add(L.map(q=>q[0]).join())}assert.equal(sig.size,6,'grass, gravel, water, stone, glass and wood have own recordings');
 /* Hall: Tiefgarage länger als Zimmer, Zimmer stärker als draußen */const tail=x=>{L.length=0;AC.currentTime+=1;o.envTail(x,0,1);return[Math.max(...L.map(q=>q[2])),L.reduce((a,q)=>a+q[1],0)]};const u=tail(2500),z=tail(700),f=tail(24);assert.ok(u[0]>z[0]*3);assert.ok(z[1]>f[1]*3);
 L.length=0;for(let i=0;i<100;i++)o.bodySnd(.05);assert.equal(L.length,0,'healthy and rested: silent');P.hp=10;for(let i=0;i<100;i++)o.bodySnd(.05);assert.ok(o.S2.hb>4&&o.S2.hb<10);P.hp=100;P.spr=true;P.sprT=1;for(let i=0;i<60;i++)o.bodySnd(.05);P.sta=5;for(let i=0;i<60;i++)o.bodySnd(.05);assert.ok(L.every(q=>q[0]==='herz'),'Sound 06: no breathing noise, only the heartbeat');P.sta=100;P.spr=false;
 const p={x:100,y:0};peers.set('a',p);o.peerSteps();for(let i=0;i<10;i++){p.x+=8;o.peerSteps()}assert.equal(o.S2.peer,2);assert.ok(p.stp.p.pan.value>.4,'right side');assert.ok(p.stp.n.gain.value>1.2,'louder than own steps');{const bad={x:100};peers.set('neu',bad);for(let i=0;i<9;i++){bad.x+=8;o.peerSteps()}assert.ok(!bad.stp.n,'no position yet: silent, never breaks the game loop');peers.delete('neu')}p.x=-100;p.x-=70;o.peerSteps();assert.equal(o.S2.peer,2,'no step after a jump');assert.equal(o.out(),null);
});
test('sound 04: buses for music, effects and voices, voice cap, own sound per weapon, reload in three steps, hits per material, zombie steps per type',()=>{
 const src=h.slice(h.indexOf('const SND4={'),h.indexOf('/* Sound 05: in Ruhe'));const L=[],mkp=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(v){this.value=v}}),node=()=>({gain:mkp(),frequency:mkp(),pan:mkp(),Q:mkp(),delayTime:mkp(),connect(){},disconnect(){},start(){},stop(){}});
 const AC={currentTime:1,createGain:node,createStereoPanner:node,createBiquadFilter:node,createOscillator:node,createBufferSource:node,createDelay:node},P={x:0,y:0,dead:0},zs=[],opt={snd:1,volM:100,volF:40,volV:70},fxG=node(),voG=node(),muG=node(),WX={rain:0},g6N={gl:[]},cars=[],fls=[];let inside=x=>x>5000?'wood':'';
 const o=vm.runInNewContext('let SOUT=null,gt=0,phase="day";'+src+';({SND4,vOK,vEnd,busUpd,spInit,spat,gunSnd,rlSnd,drySnd,hitSnd,zStepUpd,snd4Upd,GUN,RLS,HITS,ZSS,out:()=>SOUT,t:v=>{gt=v},ph:v=>{phase=v},ch:()=>SCH})',{COARSE:true,AC,P,zs,WX,g6N,cars,dumps:[],baseObs:[],base:{b:{}},DOG:null,peers:new Map(),mode:'solo',fxG,voG,muG,performance:{now:()=>0},OPT:k=>opt[k],camS:{yaw:-Math.PI/2},sfxLast:{},noiseBuf:{},isUG:()=>false,sndIn:x=>inside(x),matAt:x=>x<100?'wood':x<200?'metal':'stone',envTail:(...a)=>L.push(['tail',...a]),fl:(...a)=>fls.push(a),clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),dist:(a,b,c,d)=>Math.hypot(a-c,b-d),setTimeout(){},Math:/* fester Zufall: der Versatz der Schritte entschied sonst, ob der fernste Zombie im Takt drankam */Object.assign(Object.create(Math),{random:(()=>{let s=4242;return()=>(s=(s*1664525+1013904223)>>>0)/4294967296})()}),smp:(q,v,e)=>{L.push([q,v,e&&e.r||1]);return .5},S:()=>({wd:{g:'ak'}})});
 /* Regler: drei Busse, „Sound aus“ schaltet alle stumm */o.busUpd();assert.deepEqual([muG.gain.value,fxG.gain.value,voG.gain.value].map(v=>+v.toFixed(2)),[1,.4,.7]);opt.snd=0;o.busUpd();assert.equal(fxG.gain.value+voG.gain.value+muG.gain.value,0);opt.snd=1;o.busUpd();
 /* Stimmenbegrenzung: Handy 22, wichtige Klänge dürfen 8 mehr */assert.equal(o.SND4.max,22);let n=0;for(let i=0;i<60;i++)n+=o.vOK();assert.equal(n,22);assert.equal(o.SND4.drop,38);for(let i=0;i<22;i++)o.vEnd();assert.equal(o.SND4.n,0);o.vEnd();assert.equal(o.SND4.n,0,'never negative');
 /* Kanäle: nah laut und hell, fern leise und dumpf, rechts/links, hinten und durch Wände gedämpft */o.spInit();assert.equal(o.ch().length,6);const sp=(x,y,pr)=>{AC.currentTime+=1;return o.spat(x,y,1000,.2,pr)?o.SND4.last:null};const near=sp(0,-60),far=sp(0,-800);assert.ok(near.v>far.v*8,'near is much louder');assert.ok(near.f>12000&&far.f<1500,'far is dull: '+far.f);assert.ok(sp(200,-10).pan>.6&&sp(-200,-10).pan<-.6,'side');
 const fr=sp(0,-300),bk=sp(0,300);assert.ok(bk.f<fr.f*.6&&bk.v<fr.v,'behind you: duller');const wall=sp(5200,0);assert.ok(wall===null||wall.f<=850);inside=x=>x>250?'wood':'';const w2=sp(300,-10);assert.ok(w2.f<=850&&o.SND4.muf>0,'through a wall: muffled');inside=()=>'';
 AC.currentTime+=1;for(let i=0;i<6;i++)assert.ok(o.spat(10,0,500,.5,0));assert.equal(o.spat(10,0,500,.5,0),null,'all channels busy: unimportant sounds are dropped');assert.ok(o.spat(10,0,500,.5,1),'important ones are not');
 /* Waffen: jede klingt anders, eigene Schüsse direkt, fremde über einen Kanal und mit Nachhall */const sig=new Set();for(const g of ['pistol','mp5','shotgun','ak','rpg']){L.length=0;AC.currentTime+=1;o.gunSnd(g,0,0,1);assert.ok(L.some(q=>q[0]==='tail'&&q[4]==='w_'+g),'reverb of the same recording');assert.ok(L.some(q=>q[0]==='w_'+g),'own recording');sig.add(JSON.stringify(L.filter(q=>q[0]!=='tail')))}assert.equal(sig.size,5);assert.equal(o.out(),null);
 const loud=g=>{L.length=0;AC.currentTime+=1;o.gunSnd(g,0,0,1);return Math.max(...L.filter(q=>q[0][0]==='w').map(q=>q[1]))};assert.ok(loud('shotgun')>loud('ak')&&loud('ak')>loud('pistol')&&loud('pistol')>loud('mp5'),'heavier weapons sound louder');
 const f0=o.SND4.far;AC.currentTime+=1;o.gunSnd('ak',0,-900);assert.equal(o.SND4.far,f0+1);assert.ok(o.SND4.last.f<1200&&o.SND4.last.v>=.05,'distant shot: dull but audible');AC.currentTime+=.01;const s0=o.SND4.shot.ak;o.gunSnd('ak',0,-900);assert.equal(o.SND4.shot.ak,s0,'no double trigger within 45 ms');
 /* Nachladen und leeres Magazin */const rs=new Set();for(const g of ['pistol','mp5','shotgun','ak','rpg'])for(const st of [1,2,3]){L.length=0;o.rlSnd(g,st);assert.ok(L.length,g+st);rs.add(JSON.stringify(L))}assert.equal(rs.size,15,'every weapon, every step');assert.equal(o.SND4.rlK,'rpg3');L.length=0;AC.currentTime+=1;o.drySnd();assert.deepEqual(L,[['leer',.45,.92]],'empty click in the pitch of the weapon');o.drySnd();assert.equal(o.SND4.dry,1);
 /* Treffer je Material */const hs=new Set();for(const [z,x] of [[1,0],[0,50],[0,150],[0,300]]){L.length=0;AC.currentTime+=1;o.hitSnd(z,x,0);hs.add(L.map(q=>q[0]).join())}assert.equal(hs.size,4,'own recording per material');assert.deepEqual(Object.keys(o.SND4.hit).sort(),['flesh','metal','stone','wood']);
 /* Zombie-Schritte je Art, höchstens einer je Takt auf dem Handy */const z=(t,x)=>{const q={x,y:-40,type:t,rise:1};zs.push(q);return q};const A=z('walker',0),B=z('brute',30),C=z('kriech',-30),D=z('runner',60),E=z('spitter',-60);L.length=0;for(let i=0;i<200;i++){AC.currentTime+=.1;for(const q of zs)q.y-=q.type==='runner'?3:1.2;o.zStepUpd(.1);for(const q of zs)if(q.y<-300)q.y=-40,q.s4=null}
 assert.deepEqual(Object.keys(o.SND4.zst).sort(),['cr','hv','sh','sl','wt']);const tot=Object.values(o.SND4.zst).reduce((a,b)=>a+b,0);assert.ok(tot>20&&tot<=200,'capped: '+tot);zs.length=0;
 /* Regen auf Blech, ferner Schrei nur nachts; Sound 06: kein Fensterwind mehr */cars.push({x:50,y:0});o.snd4Upd(.4);assert.equal(o.SND4.tin,0,'dry: silent');WX.rain=.8;o.snd4Upd(.4);assert.ok(o.SND4.tin>.3);
 for(let i=0;i<700;i++)o.snd4Upd(.1);assert.equal(o.SND4.scr,0,'no screams by day');o.ph('night');for(let i=0;i<700;i++)o.snd4Upd(.1);assert.ok(o.SND4.scr>=1&&o.SND4.scr<=3,'rare: '+o.SND4.scr);
 assert.match(h,/sl\('volM','Musik-Lautstärke','Musik und Gruselklänge',0,100,5,'%'\)\+sl\('volF','Effekte','[^']+',0,100,5,'%'\)\+sl\('volV','Stimmen','[^']+',0,100,5,'%'\)/);assert.match(h,/\['vol','sens','volM','volF','volV'\]\.includes\(r\.dataset\.o\)/);assert.match(h,/volM:100,volF:100,volV:100,/);
 assert.match(h,/if\(wq&&wq\.ty==='r'\)\{if\(dq<1100\)shotSnd\(x,y,s\.sd===1\?'leise':wq\.g\)\}/,'guests hear the weapon of the other player, far away too');assert.match(h,/if\(r>0&&!\(pr>0\)\)rlSnd\(wq\.g,1,x,y\)/,'and the reload');assert.match(h,/\{hitSnd\(0,x0\+sx\*tw,y0\+sy\*tw\);bImpact\(/);assert.match(h,/\{hitSnd\(z,z\.x,z\.y\);bImpact\(z\.x,z\.y,b,z\)\}/);assert.match(h,/STM=STIMMUNG\(\{ac:AC,out:muG,/,'music runs into the music bus');
});
test('sound 05: limiter at the output, silence at rest, door, glass, bark for everyone',()=>{
 assert.match(h,/master\.gain\.value=\.55;snd5Init\(\);/);assert.match(h,/master\.connect\(LIM\);LIM\.connect\(lo\);lo\.connect\(AC\.destination\)/);assert.equal((h.match(/connect\(AC\.destination\)/g)||[]).length,1,'only the limiter is connected to the output');
 assert.match(h,/emo6\('door'\);R6N\.door\+\+;doorSnd\(\)/);assert.match(h,/if\(pak==='door'\)doorSnd\(p\.x,p\.y\)/,'team mates are heard at the door');assert.match(h,/if\(Math\.random\(\)<\.3\)glassSnd\(z\.x,z\.y\)/);
 const src=h.slice(h.indexOf('const SND5={'),h.indexOf('function vib(p)')),mk=()=>({value:0}),made=[],node=k=>()=>{const n={k,gain:mk(),threshold:mk(),knee:mk(),ratio:mk(),attack:mk(),release:mk(),to:[],connect(d){this.to.push(d)}};made.push(n);return n},dest={k:'dest'},AC={currentTime:1,destination:dest,createGain:node('g'),createDynamicsCompressor:node('lim')},master=node('master')(),L=[];
 const o=vm.runInNewContext(src+';({SND5,snd5Init,doorSnd,glassSnd,lim:()=>LIM})',{AC,master,P:{x:0,y:0},OPT:()=>1,spat:()=>({}),spDo:(n,f)=>f(),smp:(...a)=>L.push(a)});
 o.snd5Init();const lim=o.lim();assert.deepEqual(master.to,[lim],'the master runs into the limiter');assert.equal(lim.to[0].to[0],dest);assert.ok(Math.abs(lim.to[0].gain.value-.767)<.001,'quiet sound keeps its level');assert.ok(lim.threshold.value<=-3&&lim.ratio.value>=12);
 o.doorSnd();assert.equal(o.SND5.door,1);assert.deepEqual(L.map(q=>q[0]),['tuer_auf','tuer_zu'],'opens, then closes');assert.ok(L[1][2].dl>.4);L.length=0;o.glassSnd(30,0);assert.equal(o.SND5.glass,1);assert.equal(L[0][0],'glas_bruch');
});
test('sound 07: recordings only – every sound of the game is in the list, 3–5 variants, never twice in a row, mono, below 3 MB, offline, sources listed',()=>{
 assert.doesNotMatch(h.slice(h.indexOf('/* ---------- Sound & Vibration')),/createOscillator|noiseBuf|createPeriodicWave|\btone\(|\bnz\(/,'no synthetic sounds left');
 const L=JSON.parse(fs.readFileSync('sounds/liste.json','utf8')),code=h.replace(/\/\*[\s\S]*?\*\//g,''),keys=new Set([...code.matchAll(/\bsmp(?:Loop)?\('([a-z_0-9]+)'/g)].map(m=>m[1]));
 for(const m of code.matchAll(/umwOrt\([^)]*?'([a-z]+)'/g))keys.add(m[1]);for(const a of ['moan','see','att','die'])keys.add('z_'+a+'_n');for(const m of fs.readFileSync('sounds/stimmung.js','utf8').matchAll(/'(m_[a-z]+\d?|herz|glocke)'/g))keys.add(m[1]);
 assert.ok(keys.size>70,'found: '+keys.size);assert.deepEqual([...keys].filter(k=>!L.k[k]).sort(),[],'every sound has a recording');
 let sum=0;for(const f in L.f){const n=fs.statSync('sounds/'+f+'.mp3').size;assert.equal(n,L.f[f],f);sum+=n}assert.ok(sum<=3e6,'at most 3 MB: '+sum);
 for(const k of ['w_pistol','w_mp5','w_shotgun','w_ak','t_fleisch','t_metall','t_holz','t_stein','glas_bruch'])assert.ok(L.k[k].v.length>=3&&L.k[k].v.length<=6,k+': '+L.k[k].v.length);for(const k of ['s_stein','s_holz','s_fliese','s_kies','s_gras','s_wasser'])assert.ok(L.k[k].v.length>=4&&L.k[k].v.length<=6,k);
 const doc=fs.readFileSync('docs/SOUND.md','utf8');for(const k in L.k)assert.ok(doc.includes('`'+k+'`'),'source of '+k);assert.match(fs.readFileSync('sw.js','utf8'),/sounds\//,'offline');
 /* Spieler: nie zweimal dieselbe Aufnahme hintereinander, fehlende Klänge bleiben still und werfen nichts */
 const src=h.slice(h.indexOf('const SMP={B:{}'),h.indexOf('const LPS={}')),nodes=[],nd=()=>({gain:{value:1,setValueAtTime(){},linearRampToValueAtTime(){}},frequency:{value:0},playbackRate:{value:1},connect(){},disconnect(){},start(){this.an=1;nodes.push(this)},stop(){assert.ok(this.an,'stop only after start');this.aus=1}}),B=n=>Array.from({length:n},(_,i)=>({duration:1,i}));
 const o=vm.runInNewContext(src+';({SMP,smp})',{AC:{currentTime:0,createBufferSource:nd,createGain:nd,createBiquadFilter:nd},SOUT:null,fxG:{},master:{},vOK:()=>true,vEnd(){},Math});o.SMP.B.a=B(3);o.SMP.B.b=B(1);o.SMP.st=2;
 let last=-1;const seen=new Set();for(let i=0;i<300;i++){o.smp('a',1);const n=nodes.filter(q=>q.buffer).pop().buffer.i;assert.notEqual(n,last);last=n;seen.add(n)}assert.equal(seen.size,3);assert.ok(o.smp('b')>0);assert.equal(o.smp('fehlt'),0);o.smp('a',1,{d:.5});assert.equal(nodes.pop().aus,1,'limited length');assert.equal(o.SMP.miss.fehlt,1);
});
test('sound 08: calm, mystic, dark – one mood per situation, slow fades, long pauses, heartbeat in danger, heavy boss, distant sounds, hidden listening page',()=>{
 const src=h.slice(h.indexOf('let STM=null'),h.indexOf('/* Erster Start: zehn Sekunden Flug')),zs=[],P={x:0,y:0,dead:0},L=[],loop={};let ug=0,base=0,haus=0,ph='day';
 const o=vm.runInNewContext('let phase="day",nightA=0,ortOn=null;'+src+';({stimmung,umwUpd,umwDran,UMW,ph:(p,n)=>{phase=p;nightA=n},stm:v=>{STM=v}})',{P,zs,isUG:()=>ug,inBase:()=>base,lIn:()=>haus,WX:{rain:0},W3:{cookP:[10,10]},BX:0,BY:0,rr:(a,b)=>(a+b)/2,dist:(a,b,c,d)=>Math.hypot(a-c,b-d),spat:()=>({}),spDo:(n,f)=>f(),smp:(k,v)=>L.push([k,v]),smpLoop:(k,v)=>{loop[k]=v},fxG:{},OPT:()=>1,Math,window:{},document:{}});
 assert.equal(o.stimmung(),'tag');base=1;assert.equal(o.stimmung(),'base');base=0;o.ph('night',1);assert.equal(o.stimmung(),'nacht');ug=1;assert.equal(o.stimmung(),'bahn');for(let i=0;i<3;i++)zs.push({type:'walker',x:50+i,y:0,rise:1});assert.equal(o.stimmung(),'gefahr');zs.push({type:'boss',x:500,y:0,rise:1});assert.equal(o.stimmung(),'boss');P.dead=1;assert.equal(o.stimmung(),'still');P.dead=0;zs.length=0;
 const run=s=>{L.length=0;for(let i=0;i<s*2;i++)o.umwUpd(.5,1);return new Set(L.map(q=>q[0]))};let k=run(300);assert.ok(k.has('tropfen')&&!k.has('kraehe'),'subway: drops');ug=0;o.ph('day',0);k=run(300);assert.ok(k.has('kraehe')&&k.has('knarz')&&!k.has('gitarre'));assert.ok(L.length<=16,'silence between: '+L.length+' sounds in 5 minutes');assert.equal(loop.feuer,0);
 base=1;run(5);assert.ok(loop.feuer>.1,'fire at the camp');o.stm({jetzt:'nacht'});o.ph('night',1);k=run(300);assert.ok(k.has('gitarre')&&!k.has('kraehe'),'guitar in the evening');o.stm({jetzt:'gefahr'});assert.ok(!run(300).has('gitarre'),'no guitar while fighting');L.length=0;o.umwUpd(500,0);assert.equal(L.length,0,'sound off');
 /* Musik: nur Aufnahmen, Übergang 4–8 s, lange Pausen, Herzschlag in Gefahr, schwerer Boss */
 const box={window:{},Math};vm.runInNewContext(fs.readFileSync('sounds/stimmung.js','utf8'),box);const ST=box.window.STIMMUNG,played=[],tc=[];const AC={currentTime:0,createGain:()=>({gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(v,t,c){tc.push(c)}},connect(){},disconnect(){}}),createDelay:()=>({delayTime:{},connect(){}}),createBiquadFilter:()=>({frequency:{},connect(){},disconnect(){}}),createBufferSource:()=>({playbackRate:{value:1},connect(){},disconnect(){},start(t){played.push([this.buffer.k,t,this.playbackRate.value])},stop(){}})};
 let seed=7;const S=ST({ac:AC,out:{},puf:k=>[{k,duration:5}],rnd:()=>(seed=seed*16807%2147483647)/2147483647});
 const go=(m,s)=>{S.set(m);played.length=0;for(let i=0;i<s*2.5;i++){AC.currentTime+=.4;S.tick()}return played.map(q=>q[0])};
 assert.deepEqual(new Set(go('tag',240)).has('herz'),false);const starts=played.filter(q=>/cello/.test(q[0])).map(q=>q[1]).sort((a,b)=>a-b);let gap=0;for(let i=1;i<starts.length;i++)gap=Math.max(gap,starts[i]-starts[i-1]);assert.ok(gap>40,'long silence by day: '+gap);assert.ok(tc.every(c=>c*3>=4&&c*3<=8),'fades of 4–8 s');
 const n=go('nacht',400);assert.ok(n.includes('glocke')&&n.some(k=>/klavier/.test(k)));assert.ok(go('gefahr',30).filter(k=>k==='herz').length>=50,'heartbeat pulse');const b=go('boss',30);assert.ok(b.includes('m_trommel')&&b.includes('m_pauke'));assert.equal(go('still',60).length,0,'music off');
 const hp=fs.readFileSync('docs/hoerprobe.html','utf8');assert.match(hp,/<meta name="robots" content="noindex/);assert.doesNotMatch(h,/hoerprobe/,'not linked');const Q=JSON.parse(fs.readFileSync('sounds/liste.json','utf8'));assert.deepEqual(Object.keys(Q.k).filter(k=>!new RegExp('[{,]'+k+':').test(hp)),[],'every sound can be tapped');
});
test('pruefung 01: the host counts the kills of the night per player, base kills apart, the same list for everyone',()=>{
 const src=h.slice(h.indexOf('let NK={w:0,p:{},b:0}'),h.indexOf('// Team-Leiste links'));const sent=[],store={},conn=(peer,dk)=>({peer,dk,open:true,send(m){sent.push([peer,JSON.parse(JSON.stringify(m))])}}),NET={on:true,host:true,code:'ABCD',conns:[conn('a1','devkeyAAAA'),conn('b1','devkeyBBBB')]},peers=new Map([['a1',{u:'Anna',c:'#ff0000'}],['b1',{u:'Ben',c:'#00ff00'}]]),P={col:'#0000ff'};let html='',timer=null;
 const el={style:{},addEventListener(){},set innerHTML(v){html=v},get innerHTML(){return html}};
 const o=vm.runInNewContext('let phase="night",localWave=3,mode="multi",started=true,uid="Hugo";'+src+';({nkAdd,nkList,nkMerge,nkReset,nkUpd,rbAdd,rbShow,nk:()=>NK,rbx:()=>RBX,ph:v=>{phase=v},wave:v=>{localWave=v},dg:v=>{hitDg=v},setNK:v=>{NK=v}})',{NET,peers,P,me:{st:{}},names:{},devKey:()=>'devkeyHOST',LS:{get:k=>store[k]??null,set:(k,v)=>{store[k]=v}},netEv:m=>sent.push(['*',JSON.parse(JSON.stringify(m))]),netRelay(){},clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),esc:x=>String(x),$:()=>el,document:{createElement:()=>el,body:{appendChild(){}}},setTimeout:f=>{timer=f;return 1},clearTimeout(){},Math,Number,Object,JSON});
 o.nkReset(3);/* Host 2, Anna 3, Ben 1, dazu Wache, Falle und Rex */
 o.nkAdd(null,true);o.nkAdd(null,1);for(let i=0;i<3;i++)o.nkAdd('a1','net');o.nkAdd('b1','net');o.nkAdd(null,'g');o.nkAdd(null,'t');o.nkAdd(null,'dog');o.nkAdd(null,0);
 o.dg(1);o.nkAdd('b1','net');o.dg(0);/* Rex eines Gasts zählt als Base */
 assert.equal(o.nk().b,5,'guards, traps, fire and dogs are base kills');let L=o.nkList();assert.deepEqual(L.l.map(q=>[q.u,q.k]),[['Anna',3],['Hugo',2],['Ben',1]],'sorted by kills');assert.equal(L.l.reduce((a,q)=>a+q.k,0),6);
 /* am Tag wird nichts gezählt */o.ph('day');o.nkAdd('a1','net');o.ph('night');assert.equal(o.nkList().l[0].k,3);
 /* Abbruch und Rückkehr: neue Verbindung, gleiches Gerät – die Kills bleiben; wer ohne Kill da ist, steht mit 0 in der Liste */
 NET.conns=[conn('a2','devkeyAAAA'),conn('c1','devkeyCCCC')];peers.clear();peers.set('a2',{u:'Anna',c:'#ff0000'});peers.set('c1',{u:'Cem',c:'#ffff00'});o.nkAdd('a2','net');L=o.nkList();assert.deepEqual(L.l.map(q=>[q.u,q.k]),[['Anna',4],['Hugo',2],['Ben',1],['Cem',0]]);assert.equal(L.l.findIndex(q=>q.id===L.keys.a2),0);assert.equal(L.l.findIndex(q=>q.id===L.mine),1);assert.doesNotMatch(JSON.stringify(L),/devkey/,'device keys never leave the host');
 /* alle 3 s geht die Zählung als Kopie an die Gäste und in den lokalen Speicher */
 sent.length=0;o.nkUpd(5);assert.equal(sent.length,1);assert.equal(sent[0][1].t,'nk');assert.equal(store.za_nk.code,'ABCD');const copy=sent[0][1];
 /* neuer Host / Neustart: aus der Kopie eines Gasts wird weitergezählt, niemand verliert etwas, nichts verdoppelt sich */
 o.setNK({w:3,p:{},b:0});o.nkMerge(copy);o.nkMerge(copy);assert.deepEqual(o.nkList().l.map(q=>q.k),[4,2,1,0]);assert.equal(o.nk().b,5);o.nkMerge({w:2,p:{pzzz:{u:'X',c:'#ffffff',k:99}},b:50});assert.equal(o.nkList().l.length,4,'another wave is ignored');o.nkMerge({w:3,p:{'<img>':{u:'X',k:5}},b:-4});assert.equal(o.nkList().l.length,4);
 /* Bericht: jeder bekommt dieselbe Liste, die eigene Zeile markiert; Summe der Gruppe 7, Base getrennt */
 sent.length=0;o.rbAdd({u:'Hugo',c:'#0000ff',k:99,rv:1,dl:4,tm:0,w:3,ok:1});o.rbAdd({u:'Anna',c:'#ff0000',k:0,rv:2,dl:0,tm:0,w:3,ok:1});timer();const rb=sent.filter(q=>q[1].t==='rbx');assert.equal(rb.length,2);assert.deepEqual(rb[0][1].l,rb[1][1].l,'the same list for all');assert.deepEqual(rb[0][1].l.map(q=>[q.u,q.k,q.rv]),[['Anna',4,2],['Hugo',2,1],['Ben',1,0],['Cem',0,0]],'kills come from the host, not from the report of the player');assert.equal(rb.find(q=>q[0]==='a2')[1].me,0);assert.equal(rb.find(q=>q[0]==='c1')[1].me,3);assert.equal(rb[0][1].b,5);
 assert.equal(o.rbx().sum,7);assert.equal(o.rbx().me,1);assert.match(html,/<tr class="me"><td><i style="background:#0000ff"><\/i>Hugo \(du\)<\/td><td>2<\/td>/);assert.match(html,/<tr class="sum"><td>Gruppe<\/td><td>7<\/td><td>3<\/td><td>4<\/td><\/tr><tr class="bs"><td>Base · Wachen, Geschütze, Rex<\/td><td>5<\/td>/);assert.equal(store.za_nk,null);
 /* nächste Nacht: Zähler bei 0 */o.wave(4);o.nkReset(4);assert.deepEqual(o.nkList().l.map(q=>q.k),[0,0,0]);assert.equal(o.nk().b,0);
 /* Gast: gleiche Darstellung, fremde Werte werden begrenzt */o.rbShow([{u:'A<b>',c:'red',k:1e9,rv:-3,dl:2},null,{u:'B',c:'#123456',k:2}],5,0,3,1);assert.equal(o.rbx().l.length,2);assert.equal(o.rbx().l[0].k,99999);assert.equal(o.rbx().l[0].rv,0);assert.match(html,/verloren/);
 assert.match(h,/c\.send\(hitBy&&c\.peer===hitBy\?\{\.\.\.kd,ty:z\.type,xp:xs,cash:z\.cash\}:bk\?\{\.\.\.kd,bx:xs\}:kd\);nkAdd\(hitBy,fromP\);/);assert.match(h,/function nightFx\(w\)\{phase='night';localWave=w;if\(!isCl\(\)\)nkReset\(w\);/);assert.match(h,/if\(m\.t==='rbx'\)\{NKG=null;if\(started\)rbShow\(m\.l,m\.w,m\.ok,m\.b,m\.me\);return\}/);assert.match(h,/ky:\+Math\.sin\(a\)\.toFixed\(2\),dg:1\}\)/);
});
test('zombies 08: crowd rules, one path search per frame, the guest gets everything from the host',()=>{
 const src=h.slice(h.indexOf('const zPush='),h.indexOf('function zUnstuck(z')),P={x:0,y:0},zs=[],w={__zJam:1};const o=vm.runInNewContext('let jamT=0;const Z8={jam:0};'+src+';({zJam,Z8,t:v=>{gt=v}})',{P,zs,window:w,gt:1,Math,RAIDT:{},fallFx(){},dist:(a,b,c,d)=>Math.hypot(a-c,b-d)});
 const mk=(x,y,t='walker')=>{const z={x,y,r:12,type:t,rise:1,hu:true,hd:0,dir:0};zs.push(z);return z};mk(0,0);mk(22,0);mk(44,0);o.zJam(1);assert.equal(o.Z8.jam,0,'three are no crowd');const L=[mk(11,20),mk(33,20),mk(55,20)];for(let i=0;i<20;i++)o.zJam(1);const f=zs.filter(z=>z.fall>0);assert.ok(f.length>=1&&f.length<=3,'some fall, never the whole crowd: '+f.length);for(const z of zs)z.fall=0;const n=o.Z8.jam;for(let i=0;i<20;i++)o.zJam(1);assert.ok(o.Z8.jam-n<=6-f.length,'nobody is knocked over twice in a row');
 zs.length=0;for(let i=0;i<6;i++)mk(i*20,0,'biker');o.zJam(1);assert.equal(zs.filter(z=>z.fall>0).length,0);
 assert.match(h,/else\{ZPF=1;dawnUpd\(dt\);zJam\(dt\);/,'host only');assert.match(h,/if\(z\.w&&z\.fall>0\)\{z\.fall-=dt/,'wave zombies get up again');assert.match(h,/if\(!z\.fallV\)\{z\.fallT=gt;fallFx\(z\)\}/,'guest sees and hears the fall');
});
test('handel 01: double confirmation, nothing lost or doubled even when messages get lost or players reload',()=>{
 const src=h.slice(h.indexOf('const TRM='),h.indexOf('function trTxt(o)'));let now=1e6,seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const mk=host=>{const c={n:0,up:true,ticks:[]};c.x={clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),ri:(a,b)=>a+Math.floor(rnd()*(b-a+1)),dist:(a,b,x,y)=>Math.hypot(a-x,b-y),RESB:['wood','metal'],WPN:{ak:{}},ARM:{vest:{}},RAR:[{},{},{}],P:{x:0,y:0,dead:0},NET:{on:true,host,me:host?'h1':'g1',hostConn:{open:true,send:m=>net('host','g1',m)}},peers:new Map([[host?'g1':'host',{x:20,y:0,u:'Freund'}]]),
  uid:host?'A':'B',base:{trd:[]},me:{cash:500,bag:{wood:40,metal:0},inv:[{id:host?'w1':'a1',k:host?'w':'a',b:host?'ak':'vest',r:1,u:2}],eq:{},esc:{},trD:[]},started:true,popK:null,GID:'x',LS:{set(){}},saveMe(){},toast(){},sfx(){},vib(){},stat(){},esc:s=>s,askChip(id,t,a,b,cb){c.ask=cb},askDrop(){c.ask=null},ASKC:new Map(),closeAll(){},openPop(k){c.x.popK=k},closePop(){c.x.popK=null},renderPop(){},netOn:()=>true,trTxt:()=>[],netTo:(id,m)=>net('g1','host',m),netBroadcastBase:()=>{c.bc=1},setInterval:f=>c.ticks.push(f),Date:{now:()=>now},afxFix:(q,o)=>o,JSON,Math,Object,Array,String,Number,Map};
  c.api=vm.runInNewContext(src+';({TR,trOut,trHost,trIn,trChk,trAct:null,trOf,trTake,trCut,trGive,trdOk})',c.x);return c};
 let loss=0,q=[];const net=(to,from,m)=>{if(rnd()>=loss)q.push([to,from,JSON.parse(JSON.stringify(m))])};let H=mk(true),G=mk(false);
 const flow=()=>{for(let i=0;i<50&&q.length;i++){const [to,from,m]=q.shift();if(to==='host')H.api.trHost(m,from);else G.api.trIn(m)}if(H.bc){H.bc=0;if(rnd()>=loss)G.x.base=JSON.parse(JSON.stringify(H.x.base))}};
 const tick=n=>{for(let i=0;i<n;i++){now+=1000;H.ticks[0]();flow();G.ticks[0]();flow();if(i%5===4){G.x.base=JSON.parse(JSON.stringify(H.x.base))}}};
 const offer=(c,o)=>{const T=c.api.TR.me;if(!T||T.st!=='o'||T.ok[0])return;T.m=c.api.trCut(o);c.api.trOut({t:'tro',id:T.id,o:T.m});flow()},ok=c=>{const T=c.api.TR.me;if(!T||T.st!=='o'||T.ok[0]||c.x.me.esc[T.id])return;const o=c.api.trCut(T.m);c.api.trTake(o);c.x.me.esc[T.id]={o,rev:T.rev,s:T.s};T.ok[0]=1;c.api.trOut({t:'trk',id:T.id,rev:T.rev,o});flow()};
 const sum=()=>{const r={cash:0,wood:0,ids:[]};for(const c of [H,G]){r.cash+=c.x.me.cash;r.wood+=c.x.me.bag.wood;r.ids.push(...c.x.me.inv.map(i=>i.b));for(const e of Object.values(c.x.me.esc)){r.cash+=e.o.c;r.wood+=e.o.r.wood||0;r.ids.push(...e.o.i.map(i=>i.b))}}return r.cash+'|'+r.wood+'|'+r.ids.sort()};
 const open=()=>{H.api.trOut({t:'trq',to:'g1'});flow();G.ask&&G.ask(1);flow()};
 open();assert.equal(H.x.popK,'trade');assert.equal(G.x.popK,'trade');offer(H,{c:120,i:H.x.me.inv});ok(H);assert.equal(H.x.me.cash,380,'put aside');assert.equal(G.x.me.cash,500,'nothing handed over yet');
 /* Angebot nach der Bestätigung geändert: Bestätigung verfällt */offer(G,{r:{wood:5}});assert.equal(H.x.me.cash,500);assert.deepEqual(Object.keys(H.x.me.esc),[]);offer(G,{});ok(H);ok(G);tick(8);assert.equal(H.x.me.cash,380);assert.equal(G.x.me.cash,620);assert.deepEqual([...G.x.me.inv.map(i=>i.b)],['vest','ak']);assert.equal(G.x.me.inv[1].u,2,'upgrade level kept');assert.equal(H.x.base.trd.length,0,'finished trade is cleaned up');
 open();offer(G,{i:G.x.me.inv.filter(i=>i.b==='vest')});ok(G);ok(H);tick(8);assert.deepEqual([...H.x.me.inv.map(i=>i.b)],['vest']);
 /* Abbruch */open();offer(H,{c:50});ok(H);G.x.popK=null;tick(6);assert.equal(H.x.me.cash,380);assert.equal(sum(),'1000|80|ak,vest');
 /* 300 zufällige Tauschversuche mit 35 % verlorenen Nachrichten und Neuladen mitten im Handel */
 for(let n=0;n<300;n++){loss=.35;open();tick(1);for(let k=0;k<8;k++){const c=rnd()<.5?H:G,a=rnd();if(a<.45)offer(c,{c:Math.floor(rnd()*200),r:{wood:Math.floor(rnd()*30)},i:rnd()<.5?c.x.me.inv:[]});else if(a<.85)ok(c);else if(a<.9)c.x.popK=null;else if(a<.95&&c===G){const me=JSON.parse(JSON.stringify(G.x.me));G=mk(false);G.x.me=me;G.x.base=JSON.parse(JSON.stringify(H.x.base))}tick(rnd()<.5?1:0)}
  loss=0;H.x.popK=G.x.popK=null;tick(40);assert.equal(sum(),'1000|80|ak,vest','round '+n);assert.deepEqual([Object.keys(H.x.me.esc).length,Object.keys(G.x.me.esc).length,H.x.base.trd.length],[0,0,0],'nothing left open '+n)}
 /* unehrliche Daten */const z=H.api.trOf({c:-5,r:{wood:1e9,gold:4},i:[{id:'x',k:'w',b:'toString'},{id:'y',k:'w',b:'ak',r:99,u:99}]});assert.equal(JSON.stringify(z),JSON.stringify({c:0,r:{wood:9999},i:[{id:'y',k:'w',b:'ak',r:2,u:10}]}));assert.equal(H.api.trdOk('x').length,0);
});
test('raumcode 01: host approves late guests, known players come back in, unsent actions are repeated once',()=>{
 const src='const MAXPL=8;'+h.slice(h.indexOf('const roomFull='),h.indexOf('function joinGate('))+h.slice(h.indexOf('const JQ=new Map(),joinK'),h.indexOf('function joinHi()')).replace(/crypto\.getRandomValues\(new Uint8Array\(9\)\)/,'new Uint8Array(9)')+h.slice(h.indexOf('function joinGate('),h.indexOf('setInterval(()=>{for(const [f,j] of JQ)'));
 const st={},out=[],chips={},NET={code:'ABCDE',conns:[]},x={NET,PV:80,toast:m=>out.push('toast'),GID:'g',TOP:'t/',started:true,ask:1,LS:{get:k=>st[k],set:(k,v)=>{st[k]=v}},OPT:()=>x.ask,mqPub:(t,m)=>out.push(m.t),hostConn:f=>'c'+f,sfx(){},esc:s=>s,askChip:(id,t,a,b,cb)=>{chips[id]=cb},askDrop:id=>{delete chips[id]},Date,Uint8Array};const o=vm.runInNewContext(src+';({joinGate,joinKeep,devKey,JQ})',x);
 assert.equal(o.joinGate('a',{t:'hi',pv:80,u:'X',k:'12345678'}),null);assert.deepEqual(out,['wait']);chips.ja(1);assert.equal(o.joinGate('a',{t:'pos'}),'ca');assert.equal(o.joinGate('b',{t:'pos'}),null);assert.equal(out.at(-1),'who');
 o.joinGate('b',{t:'hi',pv:80,u:'Y',k:'abcdefgh'});chips.jb(0);assert.equal(out.at(-1),'deny');o.joinKeep('knownkey1');assert.equal(o.joinGate('c',{t:'hi',pv:80,k:'knownkey1'}),'cc','has played here before');x.ask=0;assert.equal(o.joinGate('d',{t:'hi',pv:80}),'cd','open room');
 /* alte Spielversion: kein Beitritt, Hinweis an beide, der Host-Hinweis nur einmal */out.length=0;assert.equal(o.joinGate('e',{t:'hi',pv:70,u:'Alt'}),null);assert.equal(o.joinGate('e',{t:'hi',pv:70,u:'Alt'}),null);assert.deepEqual(out,['tst','toast','tst']);assert.match(h,/Andere Spielversion beim Host – Bitte neu laden\./);
 /* Mehrspieler 08: der neunte Spieler wird mit einer Meldung abgewiesen */NET.conns=Array.from({length:7},()=>({open:true}));assert.equal(o.joinGate('n',{t:'hi',pv:80}),null);assert.equal(out.at(-1),'voll');NET.conns.pop();assert.equal(o.joinGate('n',{t:'hi',pv:80}),'cn');
 assert.match(h,/mqOk\)\{const cand/,'an offline guest never takes over the room');
});

/* Neue Orte 01: Plan aus dem Spiel laden und auf einem 2er-Raster ablaufen */
function orte(){const vm2=vm.createContext({Math,Number,Object,Array,Set,WW:3548,WH:3569,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),base:{wave:5,ort:{}},ORT3:{},rr:()=>0,ri:a=>a,shade:c=>c}),a=h.indexOf('/* ---------- Neue Orte 01 ----------'),b=h.indexOf('/* Eingänge in der Stadt: freie Hauswand',a),c=h.indexOf('/* Krankenhaus Moabit: Notaufnahme'),d=h.indexOf('function m3Send(k,o){',c);
 vm.runInContext(h.slice(a,b)+h.slice(c,d)+';ortInit();this.o={ORT,ORTF0,ortFix,ortAt,ortLeer,ortWon,ortS,base}',vm2);return vm2.o}
test('neue orte 01: every place has free ways to all loot, the boss and the exits; furniture stays inside; places never overlap',()=>{
 const {ORT,ORTF0}=orte();assert.ok(ORT.length>=1);const B=[[3828-6,924,340,2520],[4207,1890,240,520]];
 for(const o of ORT){const [x0,y0,x1,y1]=o.bx,W=Math.ceil((x1-x0)/2),H=Math.ceil((y1-y0)/2),m=new Uint8Array(W*H).fill(1),set=(q,v)=>{for(let y=Math.ceil((q[1]-y0)/2);y<(q[1]+q[3]-y0)/2;y++)for(let x=Math.ceil((q[0]-x0)/2);x<(q[0]+q[2]-x0)/2;x++)if(x>=0&&y>=0&&x<W&&y<H)m[y*W+x]=v};
  assert.ok(x0+14>3590&&x1<4448+8&&y0>=4&&y1<3565,o.id+' lies in the strip beside the map '+o.bx);for(const q of B)assert.ok(x1-14<=q[0]||x0+14>=q[0]+q[2]||y1-14<=q[1]||y0+14>=q[1]+q[3],o.id+' keeps clear of the underground');for(const p of ORT)if(p!==o)assert.ok(p.bx[2]<=x0+16||p.bx[0]>=x1-16||p.bx[3]<=y0+16||p.bx[1]>=y1-16,o.id+' and '+p.id+' apart');
  for(const r of o.r)set(r,0);const inn=(x,y)=>o.r.some(r=>x>=r[0]-1&&x<=r[0]+r[2]+1&&y>=r[1]-1&&y<=r[1]+r[3]+1);for(const q of o.f)for(const [a,b] of [[-1,-1],[1,1],[1,-1],[-1,1]])if(!ORTF0.has(q[0]))assert.ok(inn(q[1]+a*q[3]/2,q[2]+b*q[4]/2),o.id+' furniture inside: '+q);
  for(const r of o.w)set(r,1);for(const q of o.f)if(!ORTF0.has(q[0]))set([q[1]-q[3]/2,q[2]-q[4]/2,q[3],q[4]],1);
  /* Figur mit Radius 7: 7er-Rand um jedes Hindernis sperren */const ok=(x,y)=>{for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)if(i*i+j*j<=12){const X=x+i,Y=y+j;if(X<0||Y<0||X>=W||Y>=H||m[Y*W+X])return false}return true},seen=new Uint8Array(W*H),t=o.tür[0].in,s=[(t[0]-x0)/2|0,(t[1]+(t[2]||0)-y0)/2|0];assert.ok(ok(...s),o.id+' start is free');const Q=[s];seen[s[1]*W+s[0]]=1;while(Q.length){const [x,y]=Q.pop();for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a,Y=y+b;if(X<0||Y<0||X>=W||Y>=H||seen[Y*W+X]||!ok(X,Y))continue;seen[Y*W+X]=1;Q.push([X,Y])}}
  const near=(x,y,d)=>{for(let j=-d;j<=d;j+=2)for(let i=-d;i<=d;i+=2){if(i*i+j*j>d*d)continue;const X=(x+i-x0)/2|0,Y=(y+j-y0)/2|0;if(X>=0&&Y>=0&&X<W&&Y<H&&seen[Y*W+X])return true}return false};
  for(const q of o.L)assert.ok(near(q.x,q.y,Math.min(q.w,q.d)/2+20),o.id+' loot reachable: '+q.k+' '+q.i+' '+q.x+','+q.y);for(const q of o.tür){assert.ok(near(q.in[0],q.in[1],30),o.id+' exit reachable');assert.ok(near(q.in[0],q.in[1]+(q.in[2]||0),3),o.id+' arrival reachable')}if(o.boss)assert.ok(near(o.boss.p[0],o.boss.p[1],6),o.id+' boss stands free');
  for(const r of o.r)if(r[2]*r[3]>9000){let n=0,k=0;for(let y=r[1]+6;y<r[1]+r[3]-6;y+=6)for(let x=r[0]+6;x<r[0]+r[2]-6;x+=6){n++;if(seen[((y-y0)/2|0)*W+((x-x0)/2|0)])k++}assert.ok(k/n>.3,o.id+' room walkable '+(k/n).toFixed(2))}}
});
test('neue orte 01: loot refills after three nights, old and broken saves are cleaned, wins count per cycle',()=>{
 const {ortFix,ortLeer,ortWon,base,ORT}=orte();for(const b of [{},{ort:null},{ort:[1]},{ort:{kh:5,xx:{l:{}}}}]){ortFix(b);assert.equal(JSON.stringify(b.ort),'{}')}
 const b={ort:{kh:{l:{0:3,x:4,1:'q',2:-5},b:'7',n:2}}};ortFix(b);assert.equal(JSON.stringify(b.ort),'{"kh":{"l":{"0":3,"2":0},"b":7,"n":2}}');
 base.ort={kh:{l:{0:5,1:3,2:2},b:4}};assert.deepEqual([0,1,2,3].map(i=>ortLeer('kh',i)),[true,true,false,false]);assert.equal(ortWon('kh'),true);base.wave=7;assert.equal(ortWon('kh'),false);
 for(const o of ORT)assert.ok(o.L.length>=4&&new Set(o.L.map(q=>q.i)).size===o.L.length,o.id);
});
test('mehrspieler 08: waves, loot and shared experience grow fairly up to eight players, nothing changes up to four',()=>{
 const o=vm.runInNewContext(h.match(/const plMore=[^\n]*/)[0]+';({plMore,plShare,lootK})',{Math}),r=v=>Math.round(v*100)/100;
 for(const n of [1,2,3,4]){assert.equal(r(o.plMore(n,.45,.22)),r(.45*(n-1)));assert.equal(r(o.plMore(n,.6,.3)),r(.6*(n-1)));assert.equal(o.plShare(n),n);assert.equal(o.lootK(n),1)}
 for(const n of [5,6,7,8]){const w=1+o.plMore(n,.45,.22);assert.ok(w>1+o.plMore(n-1,.45,.22),'more zombies with every player');assert.ok(w/n<(1+o.plMore(n-1,.45,.22))/(n-1),'but fewer per head');assert.ok(o.lootK(n)<o.lootK(n-1)&&o.lootK(n)>=.5);assert.ok(o.plShare(n)<n)}
 assert.equal(r(1+o.plMore(8,.45,.22)),3.23);
});
test('mehrspieler 08: positions leave the host in one message, distant or resting players less often',()=>{
 const src=h.slice(h.indexOf('const MAXPL=8;'),h.indexOf('function netSendPos(st)')),out=[],NET={conns:[],code:'X'},o=vm.runInNewContext(src+';({MAXPL,posAll,posPick})',{NET,TOP:'t/',Date,Math,JSON,mqPub:(t,m)=>out.push([t,m])});
 assert.equal(o.MAXPL,8);NET.conns=Array.from({length:7},(_,i)=>({open:true,send:()=>out.push('einzeln'),px:{id:'g'+i,x:i*10,y:0}}));o.posAll({id:'host',x:0,y:0});
 assert.equal(out.length,1,'one message for the whole room');assert.equal(out[0][0],'t/X/a');assert.equal(out[0][1].t,'pl');assert.equal(out[0][1].l.length,8);
 /* nichts bewegt sich: keine neue Nachricht, bis eine knappe Sekunde vorbei ist */o.posAll({id:'host',x:0,y:0});assert.equal(out.length,1);
 /* ein ferner Spieler, der läuft, kommt nur jedes vierte Mal mit; ein naher immer */NET.plO={};NET.conns=NET.conns.slice(0,2);let far=0,near=0;for(let k=0;k<40;k++){NET.conns[0].px={id:'g0',x:k,y:0};NET.conns[1].px={id:'g1',x:9000+k,y:0};out.length=0;o.posAll({id:'host',x:0,y:0});for(const q of (out[0]||[0,{l:[]}])[1].l){if(q.id==='g0')near++;if(q.id==='g1')far++}}
 assert.equal(near,40);assert.ok(far>=9&&far<=11,'far '+far);
 /* ein einzelner Gast bekommt sie direkt */NET.conns=[{open:true,send:m=>out.push(m.t),px:{id:'g0',x:5,y:0}}];out.length=0;NET.plO={};o.posAll({id:'host',x:1,y:0});assert.deepEqual(out,['pl']);
});

/* ================= Moabit 3.0 ================= */
test('kreislauf 01: five rarities, random bonuses stay in bounds, foreign items are cleaned, bonuses raise the values',()=>{
 const src=h.slice(h.indexOf('const RAR='),h.indexOf('const PRICE=[0,'));const c=vm.runInNewContext(src+';({RAR,AFX,afxRoll,afxFix,newIt,itN})',{Math,Date,Number,Array,Object,String,WPN:{ak47:{n:'AK-47',ty:'r'},knife:{n:'Messer',ty:'m'}},ARM:{vest2:{n:'Schutzweste'}},clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),ri:(a,b)=>a+Math.floor(Math.random()*(b-a+1))});
 assert.deepEqual([...c.RAR.map(r=>r.n)],['Grau','Grün','Blau','Lila','Gold']);
 for(let i=0;i<600;i++){const r=i%5,[k,b]=[['w','ak47'],['w','knife'],['a','vest2']][i%3],it=c.newIt(k,b,r);assert.equal((it.x||[]).length,r);assert.ok(it.q>=.94&&it.q<=1.08);assert.equal(new Set((it.x||[]).map(a=>a[0])).size,r);for(const [n,v] of it.x||[]){const d=c.AFX[n];assert.ok(k==='w'?d.w:d.a);assert.ok(!(b==='knife'&&n==='rl'));assert.ok(v>=d.v[0]-.05&&v<=d.v[1]+.05,n+' '+v)}assert.equal(it.nm!=null,r===4)}
 const f=c.afxFix({x:[['dmg',9e9],['toString',4],['hp','x'],['crit',3],['cash',5]],q:50,nm:99},{});assert.equal(JSON.stringify(f),JSON.stringify({x:[['dmg',14],['crit',3]],q:1.1,nm:7}));
});

test('viertel 01: district progress is cleaned, liberated implies boss defeated, unknown districts vanish',()=>{
 const src=h.slice(h.indexOf('function vtFix(v){'),h.indexOf('function fixBase0(b){'));const f=vm.runInNewContext(src+';vtFix',{Math});
 assert.equal(JSON.stringify(f({v1:{r:1,t:5},v2:{b:1},v3:{b:0},v9:{r:1},x:3})),JSON.stringify({v1:{b:1,r:1,t:5},v2:{b:1,r:0,t:0}}));assert.equal(JSON.stringify(f('x')),'{}');assert.equal(JSON.stringify(f(null)),'{}');
 const V=vm.runInNewContext(h.slice(h.indexOf('const VT=['),h.indexOf('const vtS=v=>'))+';VT');assert.equal(V.length,8);assert.deepEqual([...V.map(v=>v.lv)],[1,2,3,4,5,6,7,8]);
});

test('dorf 01: offline yield is capped at eight hours, follows the jobs and survives a broken save',()=>{
 const src=h.slice(h.indexOf('const OFR='),h.indexOf('let offT=0'));const VT=['v1','v2'].map(id=>({id}));const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const c=vm.runInNewContext(src+';offCalc',{clamp,VT,Math}),B={surv:[{j:'store'},{j:'green'},{j:'hq'}]};
 const a=c(B,600);assert.equal(a.m,480);assert.equal(JSON.stringify(a),JSON.stringify(c(B,480)));assert.equal(a.wood,240);assert.equal(a.food,300);assert.ok(a.med>0);assert.equal(c({surv:[]},480).wood,0);assert.ok(c({...B,vt:{v1:{r:1}}},480).wood>a.wood,'liberated districts add to the yield');
 const f=vm.runInNewContext(h.slice(h.indexOf('function offFix(o){'),h.indexOf('function vtFix(v){'))+';offFix',{clamp,Math});assert.equal(f(null),null);assert.equal(f({m:0,wood:5}),null);assert.equal(JSON.stringify(f({m:9999,wood:-4,cash:'7',x:1})),JSON.stringify({m:480,wood:0,metal:0,food:0,weed:0,med:0,cash:7}));
});

test('kreislauf 01: old saves are migrated through the default character, broken finds cannot stop the game',()=>{
 assert.match(h,/cash:60,rv3:0,pg:\[\]/,'the default must not mark old saves as migrated');const source=TPS+h.slice(h.indexOf('function normMe('),h.indexOf('let base=fixBase(defBase())'));
 const run=me=>{vm.runInNewContext(source+';normMe()',{me,afxFix:AFF,OLDW:{},WPN:{knife:{}},ARM:{},RAR:[{},{},{},{},{}],clamp:(n,a,b)=>Math.max(a,Math.min(b,n))});return me};
 const m=run({rv3:0,sk:{},inv:[{id:'a',k:'w',b:'knife',r:3,u:0},{id:'b',k:'w',b:'knife',r:2,u:0,q:1,x:[['weg',5],['dmg',99]]}],pg:[null,{id:'z',k:'w',b:'gibtsnicht',r:1},{id:'y',k:'w',b:'knife',r:2,q:1}]});
 assert.deepEqual([...m.inv.map(i=>i.r)],[4,2],'old gold stays gold, rolled items keep their grade');assert.equal(JSON.stringify(m.inv[1].x),'[["dmg",9]]');assert.deepEqual([...m.pg.map(i=>i.id)],['y']);assert.equal(m.rv3,2);
 assert.match(h,/const M3G=new Set\(\[/);assert.match(h,/NET\.host&&m\.t==='m3'&&!M3G\.has\(m\.k\)\)return/,'guests cannot hand out district rewards');
});

test('Vereinfachen: zwei Kameras mit alter Einstellung, drei Wachen-Befehle, ein Name, ein Text für Tutorial und Hilfe',()=>{
 const h=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const src=h.slice(h.indexOf('const camN=()=>'),h.indexOf(',camDst=()=>'));
 const N=(opt,dev={})=>vm.runInNewContext(src+';camN()',{me:{opt},DEVOPT:dev});
 assert.equal(N({}),0);assert.equal(N({camDist:100}),1);assert.equal(N({camDist:200}),0);assert.equal(N({camDist:100,cam:0}),0);assert.equal(N({},{cam:1}),1);
 assert.match(h,/GCMD=\{p:'Turm & Patrouille',h:'Posten',f:'Folgen'\}/);
 assert.ok(!h.includes("${p.dn?'✚ ':''}${esc(names[p.u]||p.u)}</span>"),'kein zweiter Name im HUD');
 assert.equal(h.split('Schlachte ein Auto aus, gibt Metall').length,2,'Text nur einmal vorhanden');
});

/* Umzug auf Moabit 3.0: je Spielstand der neuere von altem Spiel und Beta */
const mig=()=>vm.runInNewContext(h.slice(h.indexOf('function mig3(S){'),h.indexOf('try{window.__MIG3='))+';({mig3,mig3Done})',{JSON,Math,Date,Map,Set,Array,console:{warn(){}}});
const store=(o,fail)=>{const m=new Map(Object.entries(o).map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)]));let w=0;return{m,getItem:k=>m.has(k)?m.get(k):null,setItem(k,v){if(fail&&++w===fail)throw Error('voll');m.set(k,String(v))},removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]??null,get length(){return m.size}}};
const sv=(n,t,w)=>({q:{id:n,mode:'solo',t,wave:w,lvl:w},base:{res:{wood:w},wave:w},me:{lvl:w,t}});
const put=(o,p,l)=>{o[p+'za_slots']=l.map(x=>x.q);for(const x of l){o[p+'za_base_'+x.q.id]=x.base;o[p+'za_me_'+x.q.id]=x.me}return o};
test('umzug 3.0: per slot the newer save wins, the other one is kept as a backup, old keys go only after loading',()=>{
 const o={'za_name':'Alt','beta:za_name':'Neu','beta:__kopie':'x','za_devkey':'"live"','beta:za_devkey':'"beta"','beta:za_devopt':'{"q":1}'};put(o,'',[sv('a',100,3),sv('b',900,9),sv('nurlive',50,2)]);put(o,'beta:',[sv('a',500,6),sv('b',200,4),sv('nurbeta',600,7)]);
 const S=store(o),x=mig(),J=k=>JSON.parse(S.getItem(k));assert.equal(x.mig3(S),1);assert.deepEqual(J('za_slots').map(q=>q.id).sort(),['a','b','nurbeta','nurlive']);assert.deepEqual(['a','b','nurlive','nurbeta'].map(i=>J('za_base_'+i).wave),[6,9,2,7]);assert.deepEqual(['a','b'].map(i=>J('za_me_'+i).lvl),[6,9]);
 assert.deepEqual(J('za_live_backups_v1').map(v=>v.slot.id+v.base.wave).sort(),['a3','b4']);assert.equal(S.getItem('za_name'),'Alt','settings of the side played last');assert.equal(S.getItem('za_devopt'),'{"q":1}');assert.equal(J('za_devkey'),'live');
 for(const i of ['a','b','nurbeta'])assert.ok(S.getItem('beta:za_base_'+i),'nothing removed yet');assert.equal(x.mig3(S),0,'runs once');
 x.mig3Done(S,'a');assert.equal(S.getItem('beta:za_base_a'),null);assert.ok(S.getItem('beta:za_base_b'));assert.ok(S.getItem('beta:za_devopt'));x.mig3Done(S,'b');x.mig3Done(S,'nurbeta');assert.equal([...S.m.keys()].filter(k=>k.startsWith('beta:')).length,0);assert.equal(J('za_base_a').wave,6);
});
test('umzug 3.0: only old or only beta saves, very old saves, damaged saves and full storage lose nothing',()=>{
 {const S=store(put({},'',[sv('a',1,3)]));assert.equal(mig().mig3(S),0);assert.equal(JSON.parse(S.getItem('za_base_a')).wave,3)}
 {const S=store(put({},'beta:',[sv('a',1,3)]));assert.equal(mig().mig3(S),1);assert.equal(JSON.parse(S.getItem('za_base_a')).wave,3);assert.equal(JSON.parse(S.getItem('za_slots')).length,1)}
 {const S=store(put({'za_base_solo':{res:{wood:5},wave:8},'za_me':{lvl:4}},'beta:',[sv('neu',9,3)]));mig().mig3(S);assert.deepEqual(JSON.parse(S.getItem('za_slots')).map(q=>q.id).sort(),['gsoloold','neu']);assert.equal(JSON.parse(S.getItem('za_base_gsoloold')).wave,8)}
 {const o=put(put({},'',[sv('a',1,3)]),'beta:',[sv('a',9,6)]);o['beta:za_base_a']='{kaputt';const S=store(o);mig().mig3(S);assert.equal(JSON.parse(S.getItem('za_base_a')).wave,3,'a damaged save never wins')}
 for(let f=1;f<=5;f++){const o=put(put({},'',[sv('a',1,3)]),'beta:',[sv('a',9,6)]),S=store(o,f),was=JSON.stringify([...S.m].sort());assert.equal(mig().mig3(S),-1);assert.equal(JSON.stringify([...S.m].sort()),was,'full storage at write '+f+' leaves everything as it was')}
});

test('neue stadt: four house types from the seed, wall pieces stay inside their texture row, street furniture from map data only',()=>{
 const src=h.slice(h.indexOf('const FLH=40'),h.indexOf('const _fc={};')),fq=h.slice(h.indexOf('function fquad('),h.indexOf('// ---- Endzeit-Requisiten')),Q=[];
 const o=vm.runInNewContext(src+fq+';({houseSty,fquad})',{Math,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),quad:(...a)=>Q.push(a)});
 const S=new Set(),C=new Set();for(let i=0;i<200;i++){const a=o.houseSty(i/200,''),b=o.houseSty(i/200,'');assert.deepEqual({...a},{...b},'same house for everybody');S.add(a.s);C.add(a.col)}assert.deepEqual([...S].sort(),[0,1,2,3]);assert.ok(C.size>=12,'palettes: '+C.size);
 const c={clone(){return this},lerp(){return this}};for(let s=0;s<4;s++){Q.length=0;o.fquad([],0,0,100,0,50,250,0,1,s,c,c,0,1);assert.equal(Q.length,2,'split after four storeys');assert.equal(Q[0][5],50);assert.equal(Q.at(-1)[6],250);for(const q of Q)assert.ok(q[9]>=s/4&&q[10]<=(s+1)/4&&q[9]<q[10],'row '+s)}
 const f=h.slice(h.indexOf('function city05('),h.indexOf('function innDone('));assert.match(f,/mulberry\(51205\)/);assert.doesNotMatch(f,/Math\.random/,'host and guests get the same columns and shelters');
 for(const k of ['lit','bike','bs'])assert.match(h,new RegExp("k==='"+k+"'\\)\\{"),k);
});
test('sicht 01: no auto shot through house walls, doors or the base wall; guards, turrets and towers look over the base wall only',()=>{
 const g=(a,e)=>h.slice(h.indexOf(a),h.indexOf(e,h.indexOf(a))),src=g('function hausOf(','\nfunction los(');
 const H={ent:1,x:500,y:500,w:100,h:100,p:[500,500,600,500,600,600,500,600]},c={blds:[H],BX:0,BY:0,BH:275,phase:'day',wallHp:100,base:{b:{hq:1,tower1:1}},baseObs:[{k:'hq',cx:0,cy:-150}],isUG:x=>x>5000,inPoly:(x,y,p)=>x>500&&x<600&&y>500&&y<600,bbHit:(o,x,y)=>Math.abs(x-o.cx)<40&&Math.abs(y-o.cy)<40,blk:(x,y)=>x>=598&&x<602&&y>500&&y<600&&!(y>540&&y<560),Math};
 const f=vm.runInNewContext(src+';sicht',c),Z=(x,y)=>({x,y});
 assert.equal(f(660,520,Z(570,520)),false,'behind the house wall');assert.equal(f(660,550,Z(560,550)),false,'inside behind an open door, shooter outside');assert.equal(f(560,550,Z(660,550)),false,'and the other way round');
 assert.equal(f(615,550,Z(585,550)),true,'face to face in the doorway');assert.equal(f(520,520,Z(580,580)),true,'both inside');assert.equal(f(700,700,Z(800,700)),true,'both outside');
 assert.equal(f(100,240,Z(100,330)),false,'player behind the base wall');assert.equal(f(100,240,Z(100,330),1),true,'guard or turret on the wall');assert.equal(f(0,240,Z(0,330)),true,'through the gate');
 assert.equal(f(0,-60,Z(0,-240)),false,'behind a base building');c.phase='night';c.wallHp=0;assert.equal(f(100,240,Z(100,330)),true,'fallen wall hides nobody');assert.equal(f(100,100,Z(6000,100),1),false,'street and subway are separate');
 for(const n of ['thFoe','gunPick','meleePick','guardPick','turPick','towerPick']){const i=h.indexOf('function '+n+'(');assert.match(h.slice(i,h.indexOf('\n}',i)+1).slice(0,1500),/sicht\(/,n+' asks for a free line')}
});

test('Park 04, Animationen 05, HUD 07: feste Seeds für alle Spieler, keine Zufallswerte je Gerät',()=>{
 const a=h.indexOf('let PK=null;'),b=h.indexOf('function buildWorld(d){',a),src=h.slice(a,b);assert.ok(a>0&&b>a);assert.doesNotMatch(src,/Math\.random/,'same park on every device');assert.match(src,/low=\(OPT\('q'\)\|0\)<1/,'simpler on the low stage');
 assert.match(h,/UG=mkUG\(d\);park04\(d\);/);
 const c={};vm.runInNewContext('const '+h.slice(h.indexOf('n7=v=>'),h.indexOf(';',h.indexOf('n7=v=>')))+';this.f=n7',c);assert.deepEqual([0,999,9999,12345,2500000].map(c.f),['0','999','9999','12k','2.5M']);
 assert.match(h,/z\.slim=gt\+1\.5/,'zombies squeeze through narrow spots on their way home');
});

test('pruefung 01 block 1: a guest without connection stays a guest, the world runs on while the player is down, zombies die at 0 hp, single payouts, towers, guards, traps, tasks',()=>{
 /* M1: Gast ohne Verbindung rechnet nicht als Host weiter */
 const isCl=(NET,lost,mode='multi')=>vm.runInNewContext(h.match(/function isCl\(\)\{[^}]+\}/)[0]+';isCl()',{NET,mode,netLost:()=>lost});
 assert.equal(isCl({on:true,host:false},false),true);assert.equal(isCl({on:false,host:false},true),true,'a guest who lost the host is still a guest');assert.equal(isCl({on:true,host:true},false),false);assert.equal(isCl({on:false,host:false},false),false,'solo');assert.equal(isCl({on:false,host:false},true,'solo'),false);
 assert.match(h,/setInterval\(\(\)=>\{if\(isCl\(\)&&NET\.on&&started&&NET\.zsT/);assert.match(h,/\['nightAt','guards','names','traps','surv','sreq','unl','camp','sp','car'\]\.includes\(k\)\)B\[k\]=d\.set\[k\]/,'the host does not take the wave number from a guest');
 /* Q1: liegt der Spieler am Boden oder fährt er mit, läuft die Welt weiter */
 assert.match(h,/function idleUpd\(dt\)\{wxUpd\(dt\);survUpd\(dt\);campUpd\(dt\);tmUpd\(dt\);npcJobsUpd\(dt\);if\(\(bqT\+=dt\)>\.5\)\{bqT=0;bqUpd\(\)\}\}/);assert.match(h,/if\(P\.dead>0\|\|P\.rw\)idleUpd\(dt\);if\(P\.dead>0\)\{/);
 assert.match(h,/\n  alarmUpd\(dt\);nkUpd\(dt\);ntSave\(dt\);hpSave\(dt\);coreHit-=dt;/,'alarm and night kills once per frame, also while down');{const a=h.indexOf('function extrasUpd(dt){'),src=h.slice(a,h.indexOf('\n',a));assert.doesNotMatch(src,/alarmUpd|nkUpd/,'the base alarm no longer runs twice per frame')}
 /* N1: Draht, Graben und Brenner töten */
 assert.match(h,/wireStep\(z,dt\);[^\n]{0,160}if\(z\.hp<=0&&!z\.dead&&!isCl\(\)\)\{hurtZ\(z,\.01,'t'\);if\(z\.dead\)continue\}/);
 /* M3: Gast am Boden gilt beim Host nicht als lebendig */
 assert.doesNotMatch(h,/hp:\+s\.hp\|\|1/);assert.equal((h.match(/hp:Number\.isFinite\(\+s\.hp\)\?clamp\(\+s\.hp,0,1\):1/g)||[]).length,2);
 /* W6: tags zahlt nur survPay */
 assert.match(h,/bewT=60;[^\n]{0,60}if\(phase==='day'\)return;const sv=base\.surv\|\|\[\];/);
 /* Q4: Türme im Bau zählen für Platz und Preis */
 {const a=h.indexOf('turN=()=>'),src=h.slice(a,h.indexOf(',mktRate=',a)),base={tur:[1,0,0,0],bq:{},b:{hq:1}},o=vm.runInNewContext('const '+src+';({turN,turCost})',{base,wk:()=>false,skm:()=>0});
  assert.equal(o.turN(),1);assert.deepEqual({...o.turCost(1,0)},{wood:50,metal:70});base.bq.t1={to:1};assert.equal(o.turN(),2,'a tower under construction counts');assert.deepEqual({...o.turCost(2,0)},{wood:100,metal:140});base.bq.t2={to:1};assert.deepEqual({...o.turCost(3,0)},{wood:150,metal:210});
  assert.match(h,/if\(!l&&turN\(\)>=turSlots\(\)\)return\{ok:false,txt:`Erst Hauptquartier/)}
 /* Q5: Rekrutieren zählt wie die Prüfung (treue Wachen nicht) */
 assert.match(h,/B\.res\.food-=c\.food;if\(B\.guards\.filter\(g=>!g\.loyal\)\.length<5\)B\.guards\.push\(\{n:name,lv:1\}\)/);assert.match(h,/b\.guards\.slice\(0,7\)\.filter\(/);
 /* W3: Fallen-Umzug der alten Weltgröße nur einmal je Spielstand */
 assert.match(h,/if\(BX&&r&&!r\.wsM\)\{migrWS\(b\);r\.wsM=1\}/);assert.doesNotMatch(h,/if\(BX\)migrWS\(b\);/);
 /* M5: „Bauen“ zählt beim Auftraggeber */
 {const a=h.indexOf('function bqMine(k,to){'),src=h.slice(a,h.indexOf('\n',a)),me={bqo:{wall:2}},run=(mode)=>vm.runInNewContext(src+';[bqMine("wall",2),bqMine("wall",2),bqMine("t1",1)]',{me,mode});
  assert.deepEqual([...run('multi')],[true,false,false],'in multiplayer only the player who ordered counts, once');me.bqo={};assert.deepEqual([...run('solo')],[true,true,true]);
  assert.match(h,/\(me\.bqo=me\.bqo\|\|\{\}\)\[x\]=l\+1;/);assert.match(h,/\(me\.bqo=me\.bqo\|\|\{\}\)\['t'\+i\]=l\+1;/);assert.match(h,/ist fertig`\);if\(bqMine\(k,q\.to\)\)stat\('build'\);bqDone\(k,q\.to\)\}/);assert.match(h,/if\(lv>=bqSeen\[k\]\)\{if\(bqMine\(k,bqSeen\[k\]\)\)stat\('build'\);bqDone\(k,bqSeen\[k\]\)\}/)}
 /* Q2 + M11: Abgabe am Lager zählt für „Bring N“, Zuwachs von Gästen wird addiert */
 {const a=h.indexOf('function sqPut(B,put){'),src=h.slice(a,h.indexOf('\n',a)),B={sq:[{id:'a',k:'res',r:'wood',need:20,have:0,done:0},{id:'b',k:'res',r:'metal',need:5,have:0,done:0},{id:'c',k:'kill',need:15,have:3,done:0},{id:'d',k:'res',r:'wood',need:5,have:5,done:1}]};
  const put=vm.runInNewContext(src+';sqPut',{});put(B,{wood:12,metal:0,food:9});assert.deepEqual(B.sq.map(q=>[q.have,q.done]),[[12,0],[0,0],[3,0],[5,1]]);put(B,{wood:30});assert.deepEqual([B.sq[0].have,B.sq[0].done],[20,1],'done when the amount is reached, never more');
  assert.match(h,/b\.res\[r\]=\(b\.res\[r\]\|\|0\)\+put\[r\];sqPut\(b,put\)\}\);toast\('Ins Lager: '/);assert.match(h,/`Abgegeben: \$\{q\.have\|0\}\/\$\{q\.need\}/);
  assert.match(h,/if\(d\.set\.sq\)\{[^\n]{0,80}const q=\{\};for\(const v of b\.sq\|\|\[\]\)\{const o=\(a\.sq\|\|\[\]\)\.find\(x=>x\.id===v\.id\),dh=o\?\(v\.have\|0\)-\(o\.have\|0\):0;if\(dh>0\)q\[v\.id\]=dh\}d\.sqd=q\}/);
  assert.match(h,/const dh=d\.sqd\?clamp\(d\.sqd\[v\.id\]\|0,0,999\):0;u\.have=clamp\(dh>0\?\(u\.have\|0\)\+dh:Math\.max\(u\.have\|0,v\.have\|0\),0,u\.need\|0\)/)}
 /* M4: verpasstes Nachtende wird beim Gast nachgeholt */
 assert.match(h,/let LEND=0;[\s\S]{0,1800}\nfunction endNight\(ok\)\{ntDrop\(\);if\(!isCl\(\)\)\{dawnStart\(localWave\);LEND=\[localWave\|0,ok\?1:0\]\}/);assert.match(h,/ph:phase==='night'\?1:0,le:LEND,lw:localWave,/);assert.match(h,/if\(Array\.isArray\(m\.le\)&&\(m\.le\[0\]\|0\)===localWave&&\(!m\.lw\|\|\(m\.lw\|0\)===localWave\)\)endNight\(!!m\.le\[1\]\);else phase='day'/);
 /* M8 + W2: Host-Übernahme lässt die gefallene Mauer liegen und sichert einen eigenen Stand gleicher Kennung */
 assert.match(h,/if\(phase==='night'\)\{if\(!NET\.zsT\)wallHp=wallHp\|\|wallMax\(base\.b\.wall\);/);assert.match(h,/const ex=a\.find\(q=>q\.id===GID\),ob=LS\.get\('za_base_'\+GID\);if\(ex&&ob&&\(ob\.wave\|0\)!==\(base\.wave\|0\)\)backupSlot\(ex\)\}LS\.set\('za_base_'\+GID,base\)/);
 /* Q6: Begleiter der Viertel-Bosse */
 assert.match(h,/\{z\.dead=2;for\(const o of zs\)if\(o\.gp===v\.id&&!o\.dead&&minPl\(o\.x,o\.y,PL\)>900\)o\.dead=2\}/);assert.match(h,/for\(let i=zs\.filter\(o=>o\.gp===v\.id&&o!==b&&!o\.dead\)\.length;i<m;i\+\+\)\{/);
 /* Q7: Doppelgebäude */
 assert.match(h,/const BTW=\{housing:'barracks',barracks:'housing',market:'armory',armory:'market'\};/);assert.match(h,/const t=BTW\[k\];if\(base\.bq&&\(base\.bq\[k\]\|\|\(t&&base\.bq\[t\]\)\)\)return\{ok:false,txt:'Im Bau · '/);assert.match(h,/filter\(k=>!BLD\[k\]\.hid&&reasonB\(k,true\)\.ok\)/);assert.match(h,/\{if\(BLD\[k\]\.hid\)continue;const r=reasonB\(k,true\);/);
 /* Q9–Q11, M12, W9: Texte und Zähler */
 assert.match(h,/toast\(base\.camp\.won\?'Patient 0 ist zusammengebrochen! Vorräte geplündert\.':kl>0\?/);assert.match(h,/function winSeq\(w\)\{winT=gt;toast\(`Welle \$\{Math\.max\(GOALW,w\|0\)\} überstanden!/);assert.match(h,/if\(tutCalm\(\)\)\{toast\('Ruhephase: /);
 /* Punkt 0, andere Auswertungen: Base-Kills sind im Mehrspieler bei keinem Spieler eigene Kills (Serie, Tagesaufgaben, Erfolge, Statistik); Beute und XP bleiben */
 {const a=h.indexOf('function rewardKill(type,x,y,xp,cash,bk){'),src=h.slice(a,h.indexOf('\nfunction dropCloth(',a));assert.ok(a>0);const n={st:{},xp:0,cash:0,str:0,pu:0},me={kills:0,lvl:1};
  const env={me,punch3:()=>n.pu++,streakKill:()=>n.str++,bmNight:()=>false,eqF:()=>0,Math:Object.assign(Object.create(Math),{random:()=>.99}),dropRes:(r,c)=>{if(r==='cash')n.cash+=c},stat:k=>{n.st[k]=(n.st[k]||0)+1},addXp:x=>{n.xp+=x},P:{x:0,y:0},base:{b:{},camp:{}},started:true},rk=new Function('E','with(E){'+src+';return rewardKill}')(new Proxy(env,{has:(t,k)=>typeof k==='string',get:(t,k)=>typeof k!=='string'?undefined:k in t?t[k]:k in globalThis?globalThis[k]:()=>0}));
  rk('brute',0,0,50,20);assert.deepEqual([me.kills,n.str,n.st.kill,n.st.bigkill,n.xp,n.cash],[1,1,1,1,50,20]);rk('brute',0,0,50,20,true);assert.deepEqual([me.kills,n.str,n.st.kill,n.st.bigkill,n.xp,n.cash],[1,1,1,1,100,40],'a base kill gives loot and xp but is nobody\'s own kill');
  assert.match(h,/if\(hitBy\)return;rewardKill\(z\.type,z\.x,z\.y,xp,z\.cash,mode==='multi'&&NET\.on&&!\(fromP===true\|\|fromP===1\)\)/);assert.match(h,/if\(hitBy&&hitDg\)kd\.bk=1;/);assert.match(h,/clamp\(m\.cash\|0,0,5000\),m\.bk===1\)\}/);assert.match(h,/hurtZ\(tg,dmg,'g',\(tg\.x-n\.x\)\/td,\(tg\.y-n\.y\)\/td\)/,'companions hit as guards, not as the player')}
 assert.match(h,/\{me\.inv\.push\(it\);bookSee\(it\)\}me\.pg=\[\];/);assert.match(h,/u:uid\|\|'Spieler'\}\);stat\('gift'\);/);assert.match(h,/if\(!netOn\(\)\|\|netLost\(\)\)\{toast\('Keine Verbindung – nichts verschenkt\.','red'\);return\}/);assert.doesNotMatch(h,/capAdd\(b,'h2o'/);
});

test('pruefung 01 block 2: sight line through thin walls, bites need a free line, burner, crits, silent kills of guests, dismantling, raider bullets, pause banner, stuck keys, key binding, menu key, frame loop',()=>{
 assert.match(h,/!\(c\.dk&&o\.dk&&o\.dk!==c\.dk\)&&Date\.now\(\)-\(op2\.seen\|\|0\)>2500/,'same name on another device is another player');assert.match(h,/#pauseB\{position:fixed;inset:0;z-index:20;pointer-events:auto;/,'pause banner takes the tap');assert.match(h,/#rbx tr\.bs td:first-child\{white-space:normal\}/);assert.match(h,/if\(o\.userData&&o\.userData\.ownTx&&o\.material\)\{o\.material\.map&&o\.material\.map\.dispose\(\);o\.material\.dispose\(\)\}/,'rebuilding the base frees its ground texture');assert.match(h,/dm\.renderOrder=1;dm\.userData\.ownTx=1;st\.baseG\.add\(dm\);/);assert.match(h,/const c=hostConn\(f\);if\(c\)\{if\(j\.k\)c\.dk=j\.k;c\.nu=j\.u\}/,'a latecomer admitted by the host keeps its device key');assert.match(h,/data-a="tool:crow" \$\{!T\.crow&&toolOk\('crow'\)\?'':'disabled'\}>Brecheisen bauen \$\{toolLab\('crow'\)\}/,'inventory shows the real tool price');assert.match(h,/data-a="tool:pick" \$\{toolOk\('pick'\)\?'':'disabled'\}>2 Dietriche \$\{toolLab\('pick'\)\}/);
 {/* unlesbarer Spielstand: Rohtext bleibt erhalten */const st={za_base_x1:'{"res":kaputt',za_me_x1:'{}'};const f=new Function('localStorage',h.match(/function keepRaw\(k\)\{[^\n]*\n/)[0]+';return keepRaw');const kr=f({getItem:k=>st[k]??null,setItem:(k,v)=>{st[k]=v}});kr('za_base_x1');kr('za_me_x1');kr('za_base_fehlt');assert.equal(st.za_kaputt_base_x1,'{"res":kaputt');assert.equal(st.za_kaputt_me_x1,undefined);assert.equal(Object.keys(st).length,3);assert.match(h,/if\(!\(b&&b\.res\)\)keepRaw\('za_base_'\+id\);base=fixBase/);assert.match(h,/if\(!\(m0&&m0\.lvl\)\)keepRaw\('za_me_'\+id\);/)}
 /* K2: eine 4 px dünne Wand unterbricht die Sichtlinie in jedem Winkel (vorher wurde sie bei 8-px-Schritten oft übersprungen) */
 {const a=h.indexOf('function los(ax,ay,bx,by,w=0){'),src=h.slice(a,h.indexOf('\n',a)),los=vm.runInNewContext(src+';los',{blk:(x,y)=>x>=100&&x<104});let leak=0,n=0;
  for(let y=-150;y<=150;y+=7)for(const x0 of [10,37,61.5,88]){n++;if(los(x0,3,200.5,y))leak++}assert.equal(leak,0,'no ray of '+n+' crosses the wall');assert.equal(los(10,0,90,40),true);
  const old=vm.runInNewContext(src.replace('Math.ceil(d/3.5)','Math.ceil(d/8)')+';los',{blk:(x,y)=>x>=100&&x<104});let was=0;for(let y=-150;y<=150;y+=7)for(const x0 of [10,37,61.5,88])if(old(x0,3,200.5,y))was++;assert.ok(was>0,'the old step let rays through ('+was+')')}
 /* K1: Biss nur mit freier Linie */
 assert.match(h,/const zl=dp<z\.r\+P\.r\+16\?los\(z\.x,z\.y,T\.x,T\.y\):true;/);assert.match(h,/if\(dp<z\.r\+P\.r\+6&&zl&&!z\.under&&z\.atk<=0/);assert.match(h,/dp<z\.r\+P\.r\+16\)&&zl&&!z\.under\)\{sp=0;/);
 /* K5: Brenner zündet auch Gäste an, kein Feuer bei Ausweichen/Schild/Tod */
 {const a=h.indexOf('function burnOn(){'),src=h.slice(a,h.indexOf('\n',a)),P={dead:0,air:0,shT:0,burn:0},t=[];const f=vm.runInNewContext(src+';burnOn',{P,toast:m=>t.push(m)});f();assert.equal(P.burn,3);assert.equal(t.length,1);for(const k of ['dead','air','shT']){P.burn=0;P[k]=1;f();assert.equal(P.burn,0,k);P[k]=0}
  assert.match(h,/if\(T\.c\)\{netHurt\(T\.c,dm,z\.type==='kriech'\?2:1,z\.x,z\.y\);if\(z\.type==='burner'\)netBurn\(T\.c\)\}else\{/);assert.match(h,/else if\(m\.t==='burn'\)\{if\(started\)burnOn\(\)\}/);assert.match(h,/if\(P\.dead>0\)return;P\.burn=0;P\.rw=null;P\.rh=0;stat\('death'\);/)}
 /* K7, K4, K9–K11 */
 assert.match(h,/c=!hsm&&!z\.bmD&&\(fromP===true\|\|fromP===1\)&&Math\.random\(\)<S\(\)\.crit;/,'traps, guards and the dog do not use the crit chance of the player');
 assert.match(h,/\|\(q\.wbk\?1<<20:0\)\|\(q\.aggro>0\|\|q\.hu\?8192:0\)/);assert.match(h,/z\.winV=!!\(f&4096\);z\.aggro=f&8192\?1:0;/);assert.match(h,/d=Math\.max\(d\*4,isCl\(\)\?4999:z\.hp\+1\);/);
 assert.match(h,/function hurtZ0\(z,d,fromP,kx,ky\)\{if\(z\.dead\)return;/);assert.match(h,/const nl=Math\.min\(5,g\.lv\+1\);/);assert.match(h,/ist jetzt Stufe \$\{nl\}!/);assert.match(h,/Math\.round\(turretDmg\(l\)\*1\.2\)\} Schaden/);
 /* K3: Zerlegen wertet Schusswaffen ohne Munition nicht ab */
 assert.match(h,/function iscore\(it,na\)\{/);assert.match(h,/if\(d\.ty==='r'&&!na\)\{const ak=ammoOf\(d\);/);assert.match(h,/iscore\(it,1\)<iscore\(cur,1\)/);
 /* K6: Plünderer-Kugeln prüfen die ganze Strecke */
 assert.match(h,/for\(let k=1,m=Math\.max\(1,Math\.ceil\(Math\.hypot\(b\.x-ox,b\.y-oy\)\/3\.5\)\);k<=m;k\+\+\)if\(!freeC\(ox\+\(b\.x-ox\)\*k\/m,oy\+\(b\.y-oy\)\*k\/m,0\)\)\{tw=\(k-1\)\/m;break\}/);
 /* U1–U4, U6, U9, Spielschleife */
 assert.doesNotMatch(h,/onclick="PAUSE=0"/);assert.match(h,/let PAUSE=0,pauseT=0;document\.getElementById\('pauseB'\)\.addEventListener\('click',\(\)=>\{PAUSE=0\}\);/);
 assert.match(h,/addEventListener\('blur',\(\)=>\{T=null;camS\.drag=0;camS\.v=0;[^\n]{0,120}inp\.keys=\{\};inp\.atk=inp\.mA=inp\.act=false\}\)/);
 assert.match(h,/if\(keyWait\)\{e\.preventDefault\(\);e\.stopImmediatePropagation\(\);/);assert.match(h,/function closeAll\(\)\{keyWait=null;/);
 assert.match(h,/:openSheet\(lastTab\)\}/);assert.match(h,/if\(k===KB\('menu'\)&&started&&!e\.repeat\)toggleSheet\(\);/);
 assert.match(h,/LS\.del\('za_me_'\+q\.id\);LS\.del\('za_story_'\+q\.id\)\}/);
 {const a=h.indexOf('function loop(now){'),src=h.slice(a,h.indexOf('\n',a));assert.match(src,/^function loop\(now\)\{const due=bildAn\(now\);/,'the next frame is requested first, an error in one frame does not freeze the game');assert.equal((src.match(/requestAnimationFrame|bildAn\(/g)||[]).length,1);
  const b=h.slice(h.indexOf('function bildAn(now){'),h.indexOf('\n',h.indexOf('function bildAn(now){')));for(const [bench,hidden,w,late] of [[1,0,0,0],[0,1,0,0],[0,0,0,0],[0,0,33,1]]){const q=[];const c={BENCH:{on:!!bench},document:{hidden:!!hidden},requestAnimationFrame:f=>q.push(f),setTimeout:f=>q.push('t'),loop(){},viewSlow:()=>0,started:true,mode:'solo',pauseT:0,OPT:()=>30,fN:w,fpsDue:()=>true};vm.runInNewContext(b+';bildAn(0)',c);assert.equal(q.length,1,'exactly one next frame in every case');assert.equal(q[0]==='t',!!late)}}
});

test('entscheidungen 01: shared base xp, night and health survive a reload, storage limit with warning, magazine back, builder discount, buildings block zombies, old host takes the group state',()=>{
 const line=n=>{const a=h.indexOf(n);assert.ok(a>=0,n);return h.slice(a,h.indexOf('\n',a))};
 /* 1 · Base-Kills: Erfahrung gleich auf alle, Gäste bekommen ihren Anteil mit der Kill-Meldung */
 assert.match(h,/const bk=hitBy\?!!hitDg:!\(fromP===true\|\|fromP===1\),xs=bk\?Math\.max\(1,Math\.round\(xp\/plShare\(plPos\(\)\.length\)\)\):xp;/);
 assert.match(h,/if\(bk\)\{if\(hitBy\)addXp\(xs\*\(bmNight\(\)\?2:1\)\);else rewardKill\(z\.type,z\.x,z\.y,xs,z\.cash,true\);return\}\}/);
 assert.match(h,/if\(m\.bx>0&&!m\.ty&&started\)addXp\(clamp\(m\.bx\|0,0,5000\)\*\(bmNight\(\)\?2:1\)\);/);
 /* 4 · Nacht und Leben überstehen das Neuladen */
 {const store={},LS={get:k=>k in store?JSON.parse(store[k]):null,set:(k,v)=>{store[k]=JSON.stringify(v);return true}},localStorage={removeItem:k=>{delete store[k]},getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)}};
  const src=['let NTR=null,ntT=0,hpT=0,hpL=-1;','function ntSave(dt){','function ntDrop(){','function ntLoad(){','function hpSave(dt){','function hpLoad(){'].map(line).join('\n');
  const mk=st=>new Function('LS','localStorage','phase','isCl','GID','started','toSpawn','zs','localWave','wallHp','coreHp','base','P','S',src+';return{ntSave,ntDrop,ntLoad,hpSave,hpLoad}')(LS,localStorage,st.phase,()=>!!st.cl,st.GID,true,st.toSpawn,st.zs,st.w,st.wallHp,st.coreHp,st.base,st.P,()=>({maxHp:100}));
  let g=mk({phase:'night',GID:'g1',toSpawn:7,zs:[{w:1},{w:1,dead:1},{w:0},{w:1,type:'boss'}],w:5,wallHp:123.4,coreHp:77.7,base:{wave:5},P:{hp:41.6,dead:0}});
  g.ntSave(1);assert.equal(store.za_night_g1,undefined,'written every two seconds, not every frame');g.ntSave(1.1);
  const r=JSON.parse(store.za_night_g1);assert.deepEqual([r.w,r.n,r.b,r.wh,r.ch],[5,8,1,123,78],'remaining = not yet spawned + living wave zombies, boss apart');
  assert.deepEqual(g.ntLoad().n,8);g.hpSave(2.1);assert.equal(store.za_hp_g1,'42');assert.equal(g.hpLoad(),42,'health comes back as saved');
  g=mk({phase:'night',GID:'g1',toSpawn:0,zs:[],w:6,base:{wave:6},P:{hp:0,dead:3}});g.hpSave(2.1);assert.equal(g.hpLoad(),100,'down at save time: full health as before');
  assert.equal(g.ntLoad(),null,'a record of another wave is dropped');assert.equal(store.za_night_g1,undefined);
  g=mk({phase:'night',cl:1,GID:'g1',toSpawn:3,zs:[],w:6,wallHp:1,coreHp:1,base:{wave:6},P:{hp:5,dead:0}});g.ntSave(3);assert.equal(store.za_night_g1,undefined,'guests do not keep the night');
  g=mk({phase:'day',GID:'g1',toSpawn:3,zs:[],w:6,wallHp:1,coreHp:1,base:{wave:6},P:{hp:5,dead:0}});g.ntSave(3);assert.equal(store.za_night_g1,undefined)}
 assert.match(h,/localWave=base\.wave;const nr=!isCl\(\)&&NTR&&NTR\.w===localWave\?NTR:null;NTR=null;const boss=localWave%5===0;/);
 assert.match(h,/if\(nr\)\{[^;]*toSpawn=clamp\(nr\.n\|0,0,toSpawn\);wallHp=clamp\(\+nr\.wh\|\|0,0,wallHp\);coreHp=clamp\(\+nr\.ch\|\|1,1,coreHp\)\}nightFx\(localWave\);/,'the resumed night never has more zombies, wall or core than a fresh one');
 assert.match(h,/ if\(boss&&\(!nr\|\|nr\.b\)\)\{/,'a boss that was already dead does not come back');
 assert.match(h,/P\.hp=hpLoad\(\);if\(base\.nightAt<Date\.now\(\)\+20000&&[^{]*\{const nr=ntLoad\(\);if\(nr\)\{NTR=nr;op\(b=>\{b\.nightAt=Date\.now\(\)\+6000\}\);/);
 assert.match(h,/function endNight\(ok\)\{ntDrop\(\);/);assert.equal((h.match(/P\.hp=hpLoad\(\)/g)||[]).length,3,'slot load, guest character and game start restore the health');
 /* 5 · Autoalarm: toter Code entfernt, der Alarm durch Schüsse bleibt */
 assert.doesNotMatch(h,/function carAlarm\(o\)|const ALARMS=|carAlarm\(o\)/);assert.match(h,/function carAlarm\(x,y\)\{let c=null,bd=60;/);
 /* 6 + 11 · Lagergrenze mit Warnung, Magazin zurück */
 {const msgs=[],me={mags:{a:7,b:0},ammo:{p:3}},base={res:{metal:95,chem:100,wood:90}};
  const F=new Function('base','resCap','toast','RN','me','ammoOf','WPN',line('function storeFull(r,n){')+'\n'+line('function magBack(it){')+';return{storeFull,magBack}')(base,()=>100,m=>msgs.push(m),{metal:'Metall',chem:'Chemikalien',wood:'Holz'},me,w=>w&&w.r?'p':null,{pis:{r:1},bat:{}});
  assert.equal(F.storeFull('metal'),false);assert.equal(F.storeFull('chem'),true,'full storage refuses dismantling');assert.match(msgs[0],/^Lager voll: Chemikalien 100\/100/);
  assert.equal(F.storeFull('wood',20),true,'a purchase that does not fit is refused');assert.equal(F.storeFull('wood',10),false);
  assert.equal(F.magBack({k:'w',id:'a',b:'pis'}),7);assert.equal(me.ammo.p,10,'loaded rounds return to the reserve');assert.equal(me.mags.a,undefined);
  assert.equal(F.magBack({k:'w',id:'b',b:'bat'}),0);assert.equal(F.magBack({k:'a',id:'a',b:'x'}),0)}
 assert.match(h,/if\(a==='tb'\)\{const n=\+y;if\(me\.cash<n\)return;if\(storeFull\(x,20\)\)return;me\.cash-=n;/,'checked before paying');
 assert.match(h,/if\(storeFull\(sr\)\)return;const mg=magBack\(it\);me\.inv=me\.inv\.filter\(i=>i!==it\);me\.cash\+=c;let got=0;op\(B=>\{got=capAdd\(B,sr,sn\)\}\);/);
 assert.match(h,/if\(mt>0&&storeFull\('metal'\)\|\|ch>0&&storeFull\('chem'\)\)return;let mg=0;for\(const it of L\)mg\+=magBack\(it\);/);
 assert.match(h,/\$\{\(base\.res\[r\]\|\|0\)\+20>resCap\(r\)\?'Lager voll':'Kaufen '\+IC\.cash\+buy\}<\/button>/);
 /* 7 · Solo-Pause bei jedem offenen Menü */
 assert.match(h,/classList\.contains\('open'\)\|\|[^!]*!!document\.querySelector\('#invP\.on,#pop\.on'\)\);/);
 /* 8 · Sieg-Bildschirm jederzeit */
 assert.match(h,/\$\{C\.won\?`<button class="btn" data-a="ends"[^>]*>Sieg ansehen · Neues Spiel\+\$\{C\.ng\+1\}<\/button>`:''\}/);
 assert.match(h,/if\(a==='ends'\)\{[^;]*if\(!base\.camp\.won\)return;closeAll\(\);\$\('#scrim'\)\.classList\.remove\('on'\);endScreen\(true\);return\}/);
 /* 9 · verlorene Nacht: Welle noch einmal, Blutmond nicht */
 assert.match(h,/base\.camp\.bm!==localWave&&base\.camp\.bmNo!==localWave&&!nr&&Math\.random\(\)<\.12\)/);
 assert.match(h,/b\.camp\.bmNo=w;if\(b\.camp\.bm===w\)b\.camp\.bm=0;/);assert.match(h,/,bm:c\.bm\|0,bmNo:c\.bmNo\|0\}\}/);
 /* 11 · Baumeister-Rabatt für Geschütztürme und Fallen */
 {const f=sk=>new Function('wk','skm','turN',line('turCost=(i,l)=>{').replace(/,mktRate=.*$/,'')+';return turCost')(()=>false,()=>sk,()=>1);
  assert.deepEqual(f(0)(0,0),{wood:50,metal:70});assert.deepEqual(f(3)(0,0),{wood:40,metal:55},'three builder steps: 24 % off');assert.ok(f(3)(0,2).metal<f(0)(0,2).metal);
  const T=sk=>new Function('TRAP','skm',line('function trapC(k){')+';return trapC')({mine:{c:{metal:35,weed:5},cash:40},wire:{c:{wood:10,metal:25}}},()=>sk);
  assert.deepEqual(T(0)('mine'),{c:{metal:35,weed:5},cash:40});assert.deepEqual(T(5)('mine'),{c:{metal:28,weed:4},cash:32});assert.deepEqual(T(5)('wire'),{c:{wood:8,metal:20},cash:0})}
 assert.match(h,/function trapOk\(k\)\{const T=\{\.\.\.TRAP\[k\],\.\.\.trapC\(k\)\},cheb=/);assert.match(h,/if\(a==='trap'\)\{const k=x,T=\{\.\.\.TRAP\[k\],\.\.\.trapC\(k\)\};/);
 /* 10 · Gebäude in der Base blockieren Zombies: sie laufen außen herum und kommen an */
 {const src=['function bbHit(o,x,y,r){','function baseBlk(x,y,r){','function bbNear(o,x,y){','function zMove(z,mx,my){'].map(n=>{const a=h.indexOf(n),b=n.startsWith('function zMove')?h.indexOf('\nfunction pushOut(',a):h.indexOf('\n',a);return h.slice(a,b)}).join('\n');
  const run=(obs,bung,from,to)=>{const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),W={};
   const F=new Function('clamp','BX','BY','BH','bungs','baseObs','base','moveEnt',src+';return{zMove,baseBlk}')(clamp,1000,1000,300,()=>bung,obs,{b:{hq:1,store:1,farm:0},bq:null},(e,dx,dy)=>{e.x+=dx;e.y+=dy;return true});
   const z={x:from[0],y:from[1],r:16};let steps=0,inside=0,far=0;
   for(;steps<1500;steps++){const dx=to[0]-z.x,dy=to[1]-z.y,d=Math.hypot(dx,dy);if(d<6)break;F.zMove(z,dx/d*2,dy/d*2);if(F.baseBlk(z.x,z.y,7.9))inside++;far=Math.max(far,Math.hypot(z.x-1000,z.y-1000))}
   return{steps,inside,d:Math.hypot(to[0]-z.x,to[1]-z.y),far}};
  const box=(cx,cy,fd,fw,a,k)=>({k,cx,cy,fd,fw,nx:Math.cos(a),ny:Math.sin(a),tx:-Math.sin(a),ty:Math.cos(a)});
  for(const [a,dy] of [[0,0],[0,6],[.6,0],[1.2,-9],[2.4,3]]){const r=run([box(1000,1000,90,120,a,'store')],[],[820,1000+dy],[1180,1000]);
   assert.equal(r.inside,0,'never inside the building (angle '+a+')');assert.ok(r.d<6&&r.steps<420,'arrives around the building: '+JSON.stringify(r))}
  {const r=run([box(1000,1000,90,120,0,'farm')],[],[820,1000],[1180,1000]);assert.ok(r.steps<=181,'a building that is not built does not block: '+r.steps)}
  {const r=run([],[{x:960,y:940,w:80,h:120}],[820,1003],[1180,1000]);assert.equal(r.inside,0);assert.ok(r.d<6&&r.steps<420,'around a bungalow: '+JSON.stringify(r))}
  {const r=run([box(960,1000,60,100,0,'store'),box(1040,1000,60,100,0,'hq')],[],[820,1000],[1180,1004]);assert.equal(r.inside,0);assert.ok(r.d<6&&r.steps<520,'around two buildings in a row: '+JSON.stringify(r))}}
 assert.match(h,/if\(!zMove\(z,dx\/d\*sp\*gait\*dt,dy\/d\*sp\*gait\*dt\)&&sp>0\)z\.stuck=\(z\.stuck\|\|0\)\+dt;else z\.stuck=0;/);
 /* 12 · früherer Host übernimmt als Gast den Stand der Gruppe, der alte Stand wird einmal gesichert */
 {const a=h.indexOf('function hostCopy(){'),src=h.slice(a,h.indexOf('\n',a));const store={za_base_g7:{res:{wood:1},wave:3},za_slots:[{id:'g7',mode:'multi',wave:3,t:1}]},bak=[];let now=1e6;
  const mk=(cl,base,gid)=>new Function('isCl','GID','base','slotsGet','legacyMigrationFailed','LS','backupSlot','Date',src+';return hostCopy')(()=>cl,gid,base,()=>store.za_slots,false,{get:k=>store[k]||null,set:(k,v)=>{store[k]=JSON.parse(JSON.stringify(v));return true}},q=>{bak.push(JSON.parse(JSON.stringify(store['za_base_'+q.id])));return true},{now:()=>now});
  const grp={gid:'g7',res:{wood:50},wave:9};let f=mk(true,grp,'g7');f();
  assert.deepEqual(bak,[{res:{wood:1},wave:3}],'the old state goes to the backups first');assert.deepEqual([store.za_base_g7.wave,store.za_base_g7.hc,store.za_slots[0].wave],[9,1,9]);
  grp.wave=10;f();assert.equal(store.za_base_g7.wave,9,'at most every 15 seconds');now+=16000;f();assert.equal(store.za_base_g7.wave,10);assert.equal(bak.length,1,'only one backup');
  f=mk(true,grp,'g7');now+=16000;f();assert.equal(bak.length,1,'a copied state is not backed up again in the next session');
  const s2={za_slots:[{id:'g8',mode:'multi'}]};Object.assign(store,s2);f=mk(true,{gid:'g8',res:{},wave:2},'g8');now+=16000;f();assert.equal(store.za_base_g8,undefined,'a plain guest without an own state stores nothing');
  f=mk(false,{gid:'g7',res:{},wave:1},'g7');now+=16000;f();assert.equal(store.za_base_g7.wave,10,'the host itself is not touched')}
 assert.match(h,/syncLocks\(\);if\(base\.gid&&base\.gid!==GID\)clientChar\(base\.gid\);hostCopy\(\);/);assert.match(h,/slotTouch\(\)\}catch\(e\)\{\}else if\(started\)hostCopy\(\)\},5000\);/,'also checked every five seconds while playing as a guest');assert.match(h,/base\.gid=id;base\.hc=undefined;/);
});

test('pruefung 01 block 3: messages triggered by a guest reach everyone, guests get the blood moon warning, item ids are unique, a visitor question closes at the guest', () => {
 /* Gast löst eine Meldung aus: geht an den Host, der zeigt sie und reicht sie an die anderen weiter (nicht zurück an den Absender) */
 {const a=h.indexOf('function netToast(m){'),src=h.slice(a,h.indexOf('\n',a));const sent=[],shown=[];
  const mk=(NET,cl)=>new Function('toast','NET','isCl',src+';return netToast')(m=>shown.push(m),NET,()=>cl);
  mk({on:true,host:true,conns:[{open:true,send:m=>sent.push(['g1',m])},{open:false,send:m=>sent.push(['zu',m])}]},false)('A');
  assert.deepEqual(sent,[['g1',{t:'tst',m:'A'}]]);sent.length=0;
  mk({on:true,host:false,hostConn:{open:true,send:m=>sent.push(['host',m])}},true)('B');assert.deepEqual(sent,[['host',{t:'tst',m:'B'}]]);sent.length=0;
  mk({on:false,host:false,hostConn:{open:false,send:m=>sent.push(['host',m])}},true)('C');assert.deepEqual(sent,[]);assert.deepEqual(shown,['A','B','C']);
  assert.match(h,/if\(m\.t==='tst'\)\{if\(typeof m\.m==='string'&&m\.m\)\{const tx=m\.m\.slice\(0,160\);toast\(tx,'gold'\);for\(const o of NET\.conns\)if\(o!==c&&o\.open\)o\.send\(\{t:'tst',m:tx\}\)\}return\}/)}
 assert.match(h,/function startNight\(\)\{if\(base\.camp&&base\.camp\.over\)return;phase='night';AL\.lost=0;[^;]*LEND=0;localWave=base\.wave;/,'a repeated wave does not reuse the old night end');
 assert.match(h,/if\(m\.s===1&&phase==='day'\)\{nightFx\(m\.w\|0\);bmWarn\(\)\}/,'the guest sees the blood moon warning too');assert.match(h,/if\(m\.ph&&phase==='day'\)\{nightFx\(m\.lw\|0\);bmWarn\(\)\}/,'also when the zombie packet arrives before the wave message');
 {const src=h.slice(h.indexOf('function bmNight(){'),h.indexOf('\n',h.indexOf('function bmWarn(){'))),T=[],Q=[],base={camp:{bm:0}};const o=vm.runInNewContext('let phase="night",localWave=5;'+src+';({bmWarn,ph:v=>{phase=v}})',{base,toast:m=>T.push(m),sfx(){},setTimeout:f=>Q.push(f)});
  o.bmWarn();for(let i=0;i<6;i++)Q.shift()();assert.equal(T.length,0,'no blood moon yet');base.camp.bm=5;Q.shift()();assert.equal(T.length,1,'base arrived 6 s late: still warned');assert.equal(Q.length,0,'once');base.camp.bm=0;o.bmWarn();o.ph('day');Q.shift()();assert.equal(Q.length,0,'stops at dawn')}
 /* Besucher-Nachfrage beim Gast: wartet der Besucher beim Host nicht mehr oder ist er weg, geht das Fenster zu; ein offenes Fenster ohne Besucher lässt sich schließen */
 {const a=h.indexOf('function netApplyNpc(m){'),src=h.slice(a,h.indexOf('\nfunction clientNpcs(',a));
  const run=(list,askK,open)=>{const cls=new Set(open?['on']:[]),N={shemmo:{key:'shemmo',x:5,y:5,mode:'wait',sayT:0}};
   new Function('m','npcObj','setNpc','dist','$','askK',src+';netApplyNpc(m)')({l:list},k=>N[k]||null,(k,v)=>{N[k]=v},()=>0,()=>({classList:{contains:c=>cls.has(c),remove:c=>cls.delete(c)}}),askK);return cls.has('on')};
  assert.equal(run([{k:'shemmo',x:5,y:5,m:'wait'}],'shemmo',1),true,'the visitor still waits: the question stays');
  assert.equal(run([{k:'shemmo',x:5,y:5,m:'leave'}],'shemmo',1),false,'the visitor leaves: the question closes at the guest');
  assert.equal(run([{k:'shemmo',x:5,y:5,m:'walk'}],'shemmo',1),false);
  assert.equal(run([],'shemmo',1),false,'the visitor is gone: the question closes at the guest');
  assert.equal(run([{k:'shemmo',x:5,y:5,m:'wait'}],'herrs',1),false,'another visitor waits, the asking one is gone');
  assert.match(h,/const n=npcObj\(askK\);if\(!b\|\|b\.disabled\)return;if\(!n\)\{[^;]*\$\('#ask'\)\.classList\.remove\('on'\);return\}/,'an open question without visitor can be closed')}
 /* zwei Funde in derselben Millisekunde und mit derselben Zufallszahl bekommen verschiedene Kennungen */
 {const m=h.match(/newIt=\(k,b,r\)=>afxRoll\(\{id:[^\n]*?,k,b,r,u:0\}\);/);assert.ok(m);const newIt=new Function('afxRoll','ri','Date','let newIt;'+m[0]+';return newIt')(o=>o,()=>7,{now:()=>1234567});
  const ids=new Set();for(let i=0;i<500;i++)ids.add(newIt('w','ak47',1).id);assert.equal(ids.size,500);for(const id of ids)assert.match(id,/^i[a-z0-9]+$/)}
});
test('weissbild 01: every pass drops invalid values, divisions are guarded, the watchdog judges real whiteouts only, the intro keeps fog and view distance together',()=>{
 const g=(a,b)=>{const i=h.indexOf(a),j=h.indexOf(b,i);assert.ok(i>0&&j>i,a);return h.slice(i,j)};
 const safe=g('const SAFE9=`','const FS9=');assert.match(safe,/floatBitsToUint\(v\)&0x7f800000u\)==0x7f800000u/);
 const hl=g('HL9=DZ9+','BL9=DZ9+'),bl=g('BL9=DZ9+',"BP9=SAFE9+"),bp=g('BP9=SAFE9+',"UP9=SAFE9+"),up=g('UP9=SAFE9+','let Q9=null');
 assert.match(hl,/gl_FragColor=vec4\(ok9\(vol,8\.\),bad9\(ao\)\?1\.:clamp\(ao,0\.,1\.\)\)/);assert.match(bl,/gl_FragColor=ok9\(s\/max\(W,1e-4\),8\.\)/);assert.match(bp,/return ok9\(texture2D\(tC,vu\+o\*px\)\.rgb,6\.\)/);assert.match(bp,/gl_FragColor=vec4\(ok9\(c,6\.\),1\.\)/);assert.match(up,/gl_FragColor=vec4\(ok9\(/);
 assert.doesNotMatch(hl,/normalize\(/,'no unguarded normalize in the light pass');assert.match(hl,/float e=max\(length\(q\),1e-4\),f=max\(length\(w\),1e-4\)/);assert.match(h,/cn\*cf\/max\(cf-texture2D\(tD,u\)\.r\*\(cf-cn\),1e-4\)/);
 assert.match(h,/vec3 r9=texture2D\(tC,vu\)\.rgb,c=ok9\(r9,32\.\)/,'the scene picture is cleaned before the end shader');assert.match(h,/gl_FragColor=vec4\(ok9\(c,1\.\),1\.\);\}`/);
 for(const q of ['normalize( vNormal + vec3( 1e-6 ) )','g1 > 1e-30 ? g0 * inversesqrt( g1 ) : surf_norm','dot( m[ 2 ], m[ 2 ] ) ), vec3( 1e-8 ) )'])assert.ok(h.includes(q),q);
 /* Urteil: nur fast ganz weiß, fast ganz schwarz oder viele ungültige Punkte */
 const c={};vm.runInNewContext(g('const WB={n:0','function wbProbe()')+';this.S=wbShare;this.J=wbJudge',c);
 const pic=f=>{const a=new Uint8Array(24*16*4);for(let i=0;i<384;i++)a.set(f(i),i*4);return a},j=f=>c.J(c.S(pic(f),250,3));
 assert.equal(j(()=>[255,255,255,255]),'weiß');assert.equal(j(()=>[0,0,0,255]),'schwarz');assert.equal(j(i=>[120,110,90,i%4?255:0]),'ungültig');
 assert.equal(j(i=>i<330?[255,255,255,255]:[180,170,160,255]),'','bright snow or fog with a figure in it');assert.equal(j(()=>[238,240,244,255]),'','thick bright fog');assert.equal(j(i=>i%20?[2,2,3,255]:[60,50,30,255]),'','dark night with a lamp');
 /* Wächter: ohne Warten auf die Grafikkarte, Gegenprobe ohne Kette, Bericht mit GPU, wieder einschaltbar */
 const t=g('function wbTick()','function rend3()');assert.match(t,/clientWaitSync\(WB\.sy,0,0\);if\(s===gl\.TIMEOUT_EXPIRED\)return/);assert.match(t,/WB\.n<3\?4e3:6e4/);assert.match(t,/const d=wbDirect\(\);if\(y==='weiß'\?d\.w<\.6:d\.k<\.7\)wbOff/);
 const o=g('function wbOff(','function wbTick()');assert.match(o,/rmErr\(\[`Bildwächter: 3D-Bild \$\{why\}, Kino-Look aus · \$\{gpuName\(\)\}`/);assert.match(o,/localStorage\.setItem\('za_wbaus'/);assert.match(h,/if\(x==='film'&&WBO\)\{WBO=0;/);
 /* Einstiegsflug: der Nebel steht fest, bevor daraus die Sichtweite berechnet wird */
 const f=h.indexOf('if(INTRO3.on){scn.fog.near='),r=h.indexOf('const fr=Math.min(2400,scn.fog.far+');assert.ok(f>0&&r>f);assert.doesNotMatch(h,/function rend3\(\)\{if\(INTRO3\.on\)/);
});
test('figur 01: the body offset starts at zero in every picture, invalid numbers and shifted bodies are repaired for every figure and reported once',()=>{
 const a=h.indexOf('function animHum(f,o)'),z=h.indexOf('if(o.zombie){const w=Math.sin(o.wob||0)*.15',a);assert.ok(a>0&&z>a);assert.match(h.slice(a,z),/u\.body\.position\.x=0;u\.body\.position\.y=/,'reset before any pose');
 const i=h.indexOf('const FGN={'),j=h.indexOf('function fig(key,mk){',i),src=h.slice(i,j),rep=[];
 const v=(x,y,z)=>({x,y,z,set(a,b,c){this.x=a;this.y=b;this.z=c},copy(o){Object.assign(this,o.w===undefined?{x:o.x,y:o.y,z:o.z}:{x:o.x,y:o.y,z:o.z,w:o.w})},clone(){return{...this}}}),ob=()=>({isObject3D:true,position:v(0,0,0),quaternion:{...v(0,0,0),w:1},scale:v(1,1,1),rotation:{set(){}}});
 const c={P:{x:5,y:6,dir:0,mv:0,moveT:0,dead:0,hp:50},cam:{x:5,y:6},gt:3,SMDT:.016,document:{hidden:false},S:()=>({maxHp:100,w:{b:'pistol'}}),rmErr:r=>rep.push(r[0])};vm.runInNewContext(src+';Object.assign(this,{FGN,figRest,figBad,figFix,figsChk,pChk})',c);
 const mk=k=>{const f=ob(),b=ob(),head=ob();f.visible=true;f.position.set(50,0,60);f.userData={body:b,head,key:k,seen:1};c.figRest(f);return f},st={frame:1,figs:new Map(['me','p1','z4','dogme','sv0'].map(k=>[k,mk(k)]))};
 c.figsChk(st);assert.equal(c.FGN.n,0);
 for(const f of st.figs.values()){f.userData.body.position.x=NaN;f.position.x=NaN;f.userData.hY=NaN;f.userData.r6={ac:NaN}}c.figsChk(st);assert.equal(c.FGN.n,5);
 for(const f of st.figs.values()){assert.equal(c.figBad(f),'');assert.equal(f.position.x,50,'last valid place');assert.equal(f.userData.r6,null);assert.equal(f.userData.hY,0)}
 assert.deepEqual(rep.map(r=>r.match(/\((.*)\)/)[1]),['Spieler','Mitspieler','Zombie','Rex','Bewohner']);
 st.figs.get('me').userData.body.position.x=-300;c.figsChk(st);assert.equal(st.figs.get('me').userData.body.position.x,0);const n=rep.length;st.figs.get('me').userData.body.position.x=-300;c.figsChk(st);assert.equal(rep.length,n,'each cause is reported once');
 c.pChk();for(const k of ['x','dir','mv','hp','dead']){c.P[k]=NaN;c.pChk();assert.ok(Object.values(c.P).every(q=>q==null||Number.isFinite(q)),k)}assert.equal(c.P.x,5);assert.equal(c.P.hp,100);
 assert.ok(h.indexOf(' figsChk(st);\n')>0&&h.indexOf('function render3(){if(started)pChk();')>0);
});
test('orientierung 01: compass strip with base, goal, waypoint and team-mates, house badge and mate arrows on the minimap, names and base label on the big map',()=>{
 assert.match(h,/<canvas id="cmpS"/);assert.doesNotMatch(h,/edge\(BX,BY/,'the base no longer uses the small edge arrow');assert.match(h,/hint5\(\);cmpDraw\(\);dangerMarks\(\)/);assert.match(h,/g\.strokeText\('BASE'/);
 const a=h.indexOf('const CMP={'),b=h.indexOf('function cmpDraw(){'),src=h.slice(a,b);
 const c=vm.createContext({Math,Array,P:{x:0,y:0},BX:0,BY:-2400,camS:{yaw:-Math.PI/2},isUG:x=>x>9e4,dist:(x,y,u,v)=>Math.hypot(x-u,y-v),A6:()=>['#f80'],me:{wp:[2400,0]},mode:'multi',peers:new Map(),OPT:()=>0,gt:0});
 vm.runInContext(src+';CMP.w=340;CMP.ppr=340/(2*CMH);globalThis.q=()=>JSON.parse(JSON.stringify(cmpList()));globalThis.goal=g=>{CMG=g}',c);
 for(let i=0;i<7;i++)c.peers.set('p'+i,{x:Math.cos(1+i*.3)*900,y:Math.sin(1+i*.3)*900,c:'#00f'});c.goal({x:-900,y:0});
 let L=c.q(),B=L.find(o=>o.k==='base');assert.equal(B.x,170,'base straight ahead (north) sits in the middle');assert.equal(Math.round(B.m),1000);assert.ok(L.find(o=>o.k==='wp').x>300,'waypoint in the east on the right');assert.ok(L.find(o=>o.k==='ziel').x<40,'goal in the west on the left');
 assert.equal(L.filter(o=>o.k==='mate').length,7,'eight players');for(const o of L)assert.ok(o.x>=12&&o.x<=328,'inside the strip: '+o.k+' '+o.x);
 const E=L.filter(o=>o.e).map(o=>o.x).sort((p,q)=>p-q);for(let i=1;i<E.length;i++)assert.ok(E[i]-E[i-1]>=13.9,'marks at the edge line up side by side');
 c.camS.yaw=Math.PI/2;L=c.q();B=L.find(o=>o.k==='base');assert.ok(B&&B.e&&(B.x===13||B.x===327),'base behind the player stays visible at the outer edge');
 c.P.x=1e5;assert.equal(c.q().some(o=>o.k==='base'||o.k==='mate'),false,'underground only team-mates down there');
});
test('komfort 01: steps over low things only, never over base wall, house walls, trees or tall shelves; base entry fills magazines at most once a minute',()=>{
 const a=h.indexOf('const VLT={'),b=h.indexOf('function jumpUpd(dt){'),src=h.slice(a,b);let now=1e12,said=[];
 const base=o=>vm.createContext(Object.assign({Math,Map,console,setTimeout:()=>0,Date:{now:()=>now},clamp:(v,l,u)=>Math.max(l,Math.min(u,v)),dist:(x,y,u,v)=>Math.hypot(x-u,y-v),FCX:[0,1,2,3,4,5,6,7].map(k=>Math.cos(k*.785)),FCY:[0,1,2,3,4,5,6,7].map(k=>Math.sin(k*.785)),MC:4,MW:100,LOWM:new Uint8Array(1e4),mask:new Uint8Array(1e4),DYN:new Map(),P:{r:14,x:100,y:200,vx:120,vy:0,jT:-1,jc:0,dead:0},gt:50,inp:{},isUG:()=>false,JA0:.08,JA1:.62,hitBase:(x)=>x>380,
  me:{},rlSnd:()=>{},toast:t=>said.push(t),hud:()=>{},saveMe:()=>{}},o));
 const c=base({});vm.runInContext('const blk=(x,y)=>mask[(y/MC|0)*MW+(x/MC|0)]===1;function jumpStart(){P.jT=0;P.jc=(P.jc|0)+1}'+src+';globalThis.T={vltAt,vltFind,vltTry,vltMove,VLT}',c);const T=c.T;
 const box=(x0,x1,low)=>{for(let j=30;j<70;j++)for(let i=x0/4;i<x1/4;i++){c.mask[j*100+i]=1;c.LOWM[j*100+i]=low}};
 assert.equal(T.vltFind(100,200,1,0),null,'nothing in the way');box(120,140,1);const q=T.vltFind(100,200,1,0);assert.ok(q&&q[0]>150&&q[0]<=175,'lands behind the car: '+q);assert.equal(T.vltAt(q[0],q[1],11.2),0);
 box(168,180,0);assert.equal(T.vltFind(100,200,1,0),null,'house wall right behind: no jump');box(168,180,1);assert.equal(T.vltFind(100,200,1,0)===null||T.vltFind(100,200,1,0)[0]>190,true);c.mask.fill(0);c.LOWM.fill(0);
 box(120,200,1);assert.equal(T.vltFind(100,200,1,0),null,'too long');c.mask.fill(0);c.LOWM.fill(0);
 const put=o=>{c.DYN=new Map([[(o.x/64|0)+','+(o.y/64|0),[o]]])};put({t:'f',x:126,y:200,a:0,hw:6,hd:20,h:8});assert.ok(T.vltFind(100,200,1,0),'table');put({t:'f',x:126,y:200,a:0,hw:6,hd:20,h:22});assert.equal(T.vltFind(100,200,1,0),null,'shelf');put({t:'f',x:126,y:200,a:0,hw:4,hd:20,bar:1});assert.ok(T.vltFind(100,200,1,0),'barricade');put({t:'tree',x:126,y:200,cd:0});assert.equal(T.vltFind(100,200,1,0),null,'tree');put({t:'dump',k:'c',x:126,y:200});assert.equal(T.vltFind(100,200,1,0),null,'container');c.DYN=new Map();
 assert.equal(T.vltAt(385,200,11),2,'base wall');
 /* erst nach kurzem Anlaufen, nicht beim Plündern, Zielen, Schießen */box(120,140,1);const go=()=>{c.P.jT=-1;c.P.vlt=null;T.VLT.t=0;T.VLT.cd=0;for(let i=0;i<12;i++)T.vltTry(.016,1,0,0);return!!c.P.vlt};assert.equal(go(),true);c.inp={act:1};assert.equal(go(),false);c.inp={atk:1};assert.equal(go(),false);c.inp={};c.P.aim=1;assert.equal(go(),false);c.P.aim=0;c.P.cov=1;assert.equal(go(),false);c.P.cov=0;for(let i=0;i<12;i++)T.vltTry(.016,1,1.9,0);
 assert.equal(go(),true);const t=c.P.vlt;c.P.jT=.35;assert.equal(T.vltMove(),true);assert.ok(c.P.x>100&&c.P.x<t.tx);c.P.jT=.7;T.vltMove();assert.equal(c.P.x,t.tx);assert.equal(c.P.vlt,null);
 /* Munition */const D={ak:{ty:'r',g:'ak'},pi:{ty:'r',g:'pistol'},me:{ty:'m'}},m=base({});const A=h.match(/const AMT=\{[^\n]*?\},AMN/)[0].replace(',AMN',''),M=h.match(/const MAG=\{.*?\[20,1\.8\]\)/)[0],O=h.match(/const ammoOf=[^\n]*/)[0];
 vm.runInContext(A+';'+M+';'+O+';const AMX=k=>({p:120,r:90,s:36,k:3})[k];let phase="day",ins=false;const D='+JSON.stringify(D)+';const idef=i=>D[i.b],item=id=>me.inv.find(i=>i.id===id),swapCand=()=>me.inv.find(i=>i.id==="b"),inBase=()=>ins;me.inv=[{id:"a",k:"w",b:"ak"},{id:"b",k:"w",b:"pi"},{id:"c",k:"w",b:"me"}];me.eq={w:"a"};me.mags={a:3};me.ammo={p:50,r:10,s:0,k:0};'+src+';globalThis.go=(i,p)=>{ins=i;phase=p||"day";ammoUpd()}',m);
 m.go(true);assert.equal(said.length,0,'game start inside the base is no entry');m.go(false);m.go(true);assert.equal(JSON.stringify([m.me.mags.a,m.me.mags.b,m.me.ammo.r,m.me.ammo.p]),'[30,12,90,50]','more than three magazines is kept');assert.equal(said.length,1);
 m.me.ammo.r=0;now+=30000;m.go(false);m.go(true);assert.equal(m.me.ammo.r,0,'not twice within 60 s');now+=31000;m.go(true);assert.equal(m.me.ammo.r,0,'by day only on entry');m.go(true,'night');assert.equal(m.me.ammo.r,90,'at night also while staying inside');
});
test('einstieg 02: playable introduction in six chapters with own progress, skipping and repeating, one-sentence tips shown once, two help pages, old tutorial series gone',()=>{
 assert.doesNotMatch(h,/\bTUT\b|TUTM|TUT0|tutProg\b|tutCheck\b|function tipShow|tipQ/,'the old tutorial series and the old tip window are gone');
 const src=h.slice(h.indexOf("const EKAP=['Bewegen'"),h.indexOf('function einfAim(){'));
 for(const [coarse,h2] of [[false,false],[true,false],[true,true]]){
  const toasts=[],c={Math,COARSE:coarse,TX9:{chop:'Fäll Bäume',scrap:'Schlachte ein Auto aus, gibt Metall',deliver:'Bring die Beute in die Base',build:'Bau etwas',loot:'Plündere ein Gebäude (gelb umrandet)'},document:{body:{classList:{contains:k=>k==='h2'&&h2}}},started:true,me:{tut:0,tut0:{},st:{},cash:0,tutG:1},xp:0,saved:0,toast:(m,cls)=>toasts.push([m,cls]),sfx:()=>{},saveMe:()=>{c.saved++},addXp:n=>{c.xp+=n}};
  c.stat=(k,n=1)=>{c.me.st[k]=(c.me.st[k]||0)+n;c.api.einfCheck()};
  /* Sprint 01: echter Wortlaut aus dem Spiel */c.SPM=()=>h2?1:0;c.KB=()=>'shift';c.keyLab=()=>'Umschalt';const sp=h.match(/\nconst sprTx=[^\n]*\n/);assert.ok(sp);
  vm.runInNewContext(sp[0]+src+';this.api={EINF,EKAP,EF,einfTxt,einfHold,einfHit,einfProg,einfDone,einfCheck,einfRestart}',c);const A=c.api,me=c.me;
  assert.equal(A.EKAP.length,6);assert.deepEqual([...A.EKAP],['Bewegen','Looten','Kämpfen','Die Base','Ziele','Die Nacht']);
  assert.deepEqual(Array.from(A.EINF,q=>q[0]),['walk','cam','sprint','chop','scrap','loot','find3','kill','combo','cover','deliver','bq','bew','goals','map','p0','wave']);
  {let k=0;for(const q of A.EINF){assert.ok(q[4]===k||q[4]===k+1,'chapters in order');k=q[4];const t=A.einfTxt(q);assert.equal(typeof t,'string');assert.ok(t.length>=8&&t.length<=46,'short step text: '+t);assert.ok(q[1]>=1&&q[3]>=10,'each step has a small goal and a reward')}assert.equal(k,5)}
  assert.match(A.einfTxt(A.EINF[0]),coarse?h2?/Stick/:/Daumen/:/W A S D/,'the first step names the controls of this device');assert.match(A.einfTxt(A.EINF[2]),coarse?h2?/Sprint-Knopf/:/doppelt tippen und halten/:/Umschalt/);assert.match(A.einfTxt(A.EINF[1]),coarse?/wischen/:/Q \/ E/);
  /* Zähler nur für den laufenden Schritt, Fortschritt je Spieler */
  A.einfHit('cam');assert.equal(me.st.cam,undefined,'a counter of a later step does not run ahead');assert.equal(A.einfHold(),true);
  c.stat('walk');c.stat('walk');assert.equal(me.tut,0);assert.equal(A.einfProg(),2);c.stat('walk');assert.equal(me.tut,1,'three seconds of walking finish the first step');assert.equal(me.cash,10);assert.match(toasts.at(-1)[0],/^Geschafft! \+\$10$/);assert.equal(toasts.at(-1)[1],'gold');
  A.einfHit('cam');assert.equal(me.tut,2);A.einfDone(A.EINF[2],1);assert.equal(me.tut,3,'a skill step that does not come goes on by itself');assert.equal(me.cash,20,'without the reward');assert.match(toasts.at(-1)[0],/kommt mit der Zeit von allein\. Kapitel 2 von 6: Looten$/);
  /* schon Erledigtes zählt: drei Schritte fallen in einem Zug */
  me.st.scrap=1;me.st.loot=2;c.stat('chop');assert.equal(me.tut,6);assert.equal(A.EINF[me.tut][0],'find3');c.stat('find3');assert.match(toasts.at(-1)[0],/Kapitel 3 von 6: Kämpfen$/);
  c.stat('kill',3);A.einfHit('combo');A.einfHit('cover');assert.equal(A.EINF[me.tut][0],'deliver');c.stat('deliver',12);c.stat('build');assert.equal(A.EINF[me.tut][0],'bq','a finished building is not needed, the order counts');A.einfHit('bq');A.einfHit('bew');A.einfHit('goals');A.einfHit('map');assert.equal(A.einfHold(),true);A.einfHit('p0');
  assert.equal(A.EINF[me.tut][0],'wave');assert.equal(A.einfHold(),false,'the calm phase ends with the night chapter');c.stat('wave');assert.equal(me.tut,99);assert.match(toasts.at(-1)[0],/Einführung fertig/);assert.equal(A.einfProg(),0);assert.ok(c.saved>=10);
  const sum=A.EINF.reduce((a,q)=>a+q[3],0);assert.equal(me.cash,sum-A.EINF[2][3]);
  /* wiederholen: zählt ab jetzt neu */
  A.einfRestart();assert.equal(me.tut,0);assert.equal(me.tut0.walk,3);assert.equal(me.tutG,0);assert.equal(A.EF.i,-1);assert.equal(A.einfProg(),0);c.stat('walk',3);assert.equal(me.tut,1)}
 /* Tipps: ein Satz mit Symbol, jeder nur einmal */
 {const TIPS=vm.runInNewContext(h.slice(h.indexOf('const TIPS={'),h.indexOf('/* Einstieg 01 (Auftrag Projektinhaber 22.12.2026)'))+';TIPS',{sprTx:p=>p+'doppelt tippen und halten',COARSE:true}),K=Object.keys(TIPS);assert.ok(K.length>=24);
  for(const k of K){const [ic,t]=TIPS[k];assert.ok(ic.length>=1&&ic.length<=3,'symbol '+k);assert.ok(t.length>=30&&t.length<=88,'short tip '+k+': '+t.length);assert.match(t,/[.!]$/);assert.equal((t.match(/[.!?](\s|$)/g)||[]).length,1,'one sentence: '+t)}
  for(const k of ['loot','rar','fight','base','bew','day','vt','p0','night','gold','ammo','spit','scream','brute','skill','down','bm','wall'])assert.ok(TIPS[k],k);
  const t=K.map(k=>TIPS[k][1]).join(' ');for(const w of [/Grau, Grün, Blau, Lila, Gold/,/Funkmast/,/Generator/,/3 Leben/,/Spucker/,/Schreier/,/Brocken/,/Heilkräuter/,/Infiziert/,/Tagesaufgaben/])assert.match(t,w);
  const m=h.match(/\nfunction tip\(k,again\)\{[^\n]*\n/);assert.ok(m);const out=[],me={},c={TIPS,me,started:true,saveMe:()=>{},toast:(a,b)=>out.push([a,b])};vm.runInNewContext(m[0]+';this.tip=tip',c);
  assert.equal(c.tip('gold'),1);assert.equal(c.tip('gold'),0,'a tip comes only once');assert.equal(out.length,1);assert.equal(out[0][1],'tip');assert.equal(out[0][0],TIPS.gold[0]+' '+TIPS.gold[1]);assert.equal(c.tip('gold',1),1,'the introduction may show its step tip again');assert.equal(c.tip('nix'),0);{const c2={TIPS,me:{tips:{all:1}},started:true,saveMe:()=>{},toast:()=>{}};vm.runInNewContext(m[0]+';this.tip=tip',c2);assert.equal(c2.tip('ammo'),0,'experienced players');assert.equal(c2.tip('rar',1),1,'but the repeated introduction still explains its steps')}c.started=false;assert.equal(c.tip('ammo'),0);assert.equal(JSON.stringify(me.tips),'{"gold":1}')}
 assert.match(h,/if\(EINF\[me\.tut\]\|\|gt-\(EF\.tl\?\?-99\)<20\)return;\n if\(phase==='night'&&T\('night'\)\)return;/,'during the introduction only urgent tips, afterwards at most one every 20 seconds');assert.match(h,/else if\(\/tip\/\.test\(M6\.on\.cls\)&&!\/tip\/\.test\(cls\)&&!M6\.on\.el\.classList\.contains\('out'\)\)\{const t=M6\.on;if\(!t\.re&&performance\.now\(\)-\(t\.t0\|\|0\)<2500\)M6\.q\.push\(\{m:t\.m,cls:t\.cls,n:1,re:1\}\);msg6End\(\)\}/,'a tip gives way to any other message');
 assert.match(h,/function toastMs\(m,cls\)\{return \/tip\/\.test\(cls\)\?5200:/);assert.match(h,/x=>!\/red\|big2\|tip\/\.test\(x\.cls\)/,'a tip is not dropped from a full queue');assert.match(h,/\.toast\.tip\{/);
 /* Menü: überspringen, wiederholen, Sammlung unter Hilfe */
 assert.match(h,/if\(a==='tut5'\)\{me\.tut=99;saveMe\(true\);toast\('Einführung übersprungen\. Wiederholen: Menü → Ziele → Hilfe\.'\);renderSheet\(\);return\}if\(a==='einf0'\)\{einfRestart\(\);/);
 assert.match(h,/<h3>Hilfe<\/h3><div class="acts"[^`]*data-a="einf0">Einführung \$\{EINF\[me\.tut\]\?'neu starten':'wiederholen'\}<\/button><button class="btn alt" data-a="help">Steuerung<\/button>/);assert.match(h,/<summary>Tipps & Tricks \(\$\{n\}\/\$\{K\.length\} gesehen\)<\/summary>/);
 assert.match(h,/data-a="tut5" style="width:100%;margin-bottom:8px">Einführung überspringen<\/button>/);
 /* Zielzeile mit Pfeil, Zählpunkte, Ruhephase, Mehrspieler-Kennzeichen, alte Spielstände */
 assert.match(h,/const q=EINF\[me\.tut\];if\(q&&started\)\{const t=einfAim\(\);return\{n:einfTxt\(q\),/);assert.match(h,/einfUpd\(dt\);tutUpd\(dt\);/);
 for(const r of [/P\.cmbN=\(P\.cmbN\|0\)\+1;einfHit\('combo'\);/,/COV\.n\+\+;einfHit\('cover'\);/,/if\(T2==='npc'\|\|T2==='goal'\)setTimeout\(\(\)=>einfHit\(T2==='npc'\?'bew':'goals'\),0\);/,/function bigMapOpen\(\)\{einfHit\('map'\);/,/if\(k==='find3'&&!me\.tutG\)\{me\.tutG=1;tutGift\(\)\}/,/zs\.push\(mkZ\('walker',x,y,1,false\)\);n\+\+/,/\[x\]=l\+1;\/\*[^*]*\*\/einfHit\('bq'\);/])assert.match(h,r);
 assert.match(h,/\(einfHold\(\)\|\|\[\.\.\.peers\.values\(\)\]\.some\(p=>p\.tu&&!p\.lob\)\)&&gt-\(P\.t0\|\|0\)<\(mode==='solo'\?600:300\)\}/);assert.match(h,/tu:einfHold\(\)\?1:0/);
 assert.match(h,/if\(!me\.t9\)\{if\(\(me\.tut\|0\)>0\|\|me\.lvl>=2\|\|me\.kills>0\)me\.tut=99;\/\*[^*]*\*\/if\(me\.lvl>=5\)me\.tips\.all=1;me\.t9=1\}/,'whoever has played before is not forced into the new introduction, experienced players get no beginner tips');
});
test('welt 03: harbour containers in real size stacked up to three, cemetery with graves, chapel, wall and fog, parking garage on two decks, laundry lines and moss',()=>{
 const ln=k=>{const a=h.indexOf(k);assert.ok(a>0,k);return h.slice(a,h.indexOf('\n',a))};
 const a=h.indexOf('const CTW=30'),src=ln('function mulberry(')+'\n'+ln('function inPoly(')+'\n'+h.slice(a,h.indexOf('/* ================= Park 04',a));
 const c={window:{},TIN4:[]};vm.runInNewContext(src+';this.o={CONTS,FH,CTW,CTH,hafen02,friedhof01,inPoly}',c);const o=c.o;
 const yard=[348,8,602,8,624,264,348,306],d={props:[['yard',yard],['cont',1,2,0,'#fff',1,1]],trees:[],land:[{c:'res',p:[850,1700,1200,1700,1200,2100,850,2100]}]};o.hafen02(d);
 const ct=d.props.filter(q=>q[0]==='cont');assert.equal(ct.length,8,'the old containers are replaced');assert.equal(o.CONTS.length,8);
 assert.ok(ct.every(q=>[72,132].includes(q[7])&&q[5]>=1&&q[5]<=3),'20- and 40-foot boxes, at most three high');assert.ok(ct.some(q=>q[5]===3)&&ct.some(q=>q[7]===72)&&ct.some(q=>q[7]===132));
 assert.ok(o.CTH>28*1.25&&o.CTH<28*1.6,'2.6 m: clearly above a head (28 units)');assert.ok(72>46*1.3&&132>46*2.6,'6 m and 12 m against a 4.5 m car (46 units)');
 const box=q=>{const v=Math.abs(Math.sin(q[3]))>.5,hw=(v?o.CTW:q[7])/2,hh=(v?q[7]:o.CTW)/2;return [q[1]-hw,q[2]-hh,q[1]+hw,q[2]+hh]},B=ct.map(box);
 for(let i=0;i<B.length;i++){const b=B[i];for(const [x,y] of [[b[0],b[1]],[b[2],b[1]],[b[2],b[3]],[b[0],b[3]]])assert.ok(o.inPoly(x,y,yard),'container '+i+' stands inside the yard');for(let j=i+1;j<B.length;j++){const e=B[j];assert.ok(b[2]<=e[0]||e[2]<=b[0]||b[3]<=e[1]||e[3]<=b[1],'containers '+i+' and '+j+' do not overlap')}}
 const rows=[...new Set(ct.filter(q=>Math.abs(Math.sin(q[3]))<.5).map(q=>q[2]))].sort((p,q)=>p-q);assert.ok(rows.some((y,i)=>i&&y-rows[i-1]-o.CTW>=40),'a lane between two rows is wide enough to walk and fight');
 o.friedhof01(d);const gr=d.props.filter(q=>q[0]==='grave'),cem=d.props.find(q=>q[0]==='cem');assert.equal(o.FH.on,1);assert.ok(gr.length>=24,'four rows of graves, got '+gr.length);assert.equal(o.FH.g.length,gr.length);
 assert.equal(d.props.filter(q=>q[0]==='chap').length,1);assert.equal(d.props.filter(q=>q[0]==='cemw').length,7,'wall with three gates');assert.equal(d.trees.filter(t=>t[3]==='oak').length,6,'old trees');
 assert.ok(gr.every(q=>o.inPoly(q[1],q[2],cem[1])),'graves lie inside the wall');assert.ok(new Set(gr.map(q=>q[4])).size>=4,'different gravestones');
 const d2={props:[],trees:[],land:[]};o.friedhof01(d2);assert.equal(o.FH.on,0);assert.equal(d2.props.length,0,'no cemetery without the park');
 assert.doesNotMatch(h.slice(h.indexOf('function hafen02('),h.indexOf('\nlet cemT=')),/Math\.random/,'same world on every device');
 assert.match(h,/function roamers\(\)\{ugRoam\(\);cemRise\(\);/,'graves give up their dead at night (host)');assert.match(h,/if\(!FH\.on\|\|isCl\(\)\|\|\(phase!=='night'&&!window\.__cemN\)/);assert.match(h,/cemFog\(st\);neonUpd\(st\);/);
 /* Tiefgarage */{const a2=h.indexOf('function mkUG('),s2=h.slice(a2,h.indexOf('\nfunction buildWorld(',a2));const c2={WW:4000,UGW:900};vm.runInNewContext(s2+';this.U=mkUG({props:[["ub",100,700,1.5,"Birkenstraße"],["ub",100,3300,1.6,"Turmstraße"]]});this.G=GIN',c2);const U=c2.U,G=U.gar;
  assert.equal(U.st.length,2);assert.equal(U.all.length,3);assert.equal(U.all[2].g,1);assert.equal(U.all[2].nm,'Tiefgarage');assert.equal(U.rects.length,9);assert.equal(G.rects.length,4,'two decks, ramp, exit');
  assert.ok(G.x-6>U.X+U.HW+6,'no way through to the subway halls');assert.ok(G.x+G.w+6<=4000+900+8,'inside the underground strip');assert.ok(G.cars.length>=8&&G.loot.filter(q=>q[0]==='W').length>=4,'wrecks with loot');assert.ok(G.tubes.length>=8&&G.pil.length===8);
  const inR=(x,y)=>G.rects.some(r=>x>r[0]&&x<r[0]+r[2]&&y>r[1]&&y<r[1]+r[3]);assert.ok(inR(...G.in)&&inR(...U.all[2].ex),'arrival and exit stand on a deck or ramp');assert.ok(G.cars.every(q=>inR(q[0],q[1]))&&G.loot.every(q=>q[0]!=='W'||inR(q[1],q[2])),'wrecks and their loot spots stand on the decks');
  assert.equal(c2.G.length,3)}
 assert.match(h,/function garage01\(st,G,b,box,sg,g\)/);assert.match(h,/function neonUpd\(st\)/);assert.match(h,/lab:\(s2\.g\?'Runter: ':'Runter: U '\)\+s2\.nm/);assert.match(h,/lab:s2\.g\?'Hoch: Ausfahrt':'Hoch: U '\+s2\.nm/);assert.match(h,/W:'Autowrack durchsuchen'/);
 assert.match(h,/function wash4\(st\)/);assert.match(h,/attribute vec3 wd;uniform float uWT;uniform float uWA;/,'laundry moves with the wind');assert.match(h,/g5N\.moss=n;wash4\(st\);/);assert.match(h,/W3N\.roof\+\+/);assert.match(h,/W3N\.wall\+\+/);
});
test('kühl 01: frame rate never above 60, slow menus, load guard steps down and back, far zombies think less often',()=>{
 const due=h.slice(h.indexOf('let fN=0,rL=-1e9;'),h.indexOf('/* Millisekunden zwischen zwei 3D-Bildern'));
 const rate=(F,hz)=>{const f=vm.runInNewContext(due+';fpsDue',{OPT:()=>F});let n=0;for(let i=0;i<hz*10;i++)if(f(1000+i*1000/hz+(i%3)*.4))n++;return n/10};
 for(const [F,hz,x] of [[30,60,30],[30,120,30],[30,90,30],[45,60,45],[45,90,45],[60,60,60],[60,90,60],[60,120,60],[60,144,60]])assert.ok(Math.abs(rate(F,hz)-x)<=1,`${F} at ${hz} Hz gives ${rate(F,hz)}`);
 const kl=h.slice(h.indexOf('const KL={lv:0'),h.indexOf('/* Leistungswächter: bleibt das Bild 8 s'));
 const mk=(COARSE,F)=>{const c={COARSE,SWR:0,window:{},started:true,klHint:0,INTRO3:{},BENCH:{on:false},OPT:()=>F,GDYN:1,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),pcapUpd(){},resize3(){}};vm.runInNewContext(kl+';globalThis.K=KL;globalThis.run=(w,f,s,slow)=>{for(let t=0;t<s*1000;t+=f)klTick(w,f,slow)}',c);return c};
 const a=mk(true,30);a.run(9,33.4,120);assert.equal(a.K.lv,0,'light load keeps full quality');a.run(26,34,9);assert.equal(a.K.lv,1);assert.equal(a.GDYN,.85);a.run(26,34,60);assert.equal(a.K.lv,4);assert.equal(a.GDYN,.7,'never below 0.7');a.run(9,33.4,40);assert.equal(a.K.lv,4);a.run(9,33.4,30);assert.equal(a.K.lv,3,'one step back after a calm minute');
 const b=mk(true,30);b.run(40,100,60,100);assert.equal(b.K.lv,0,'menus do not count');const p=mk(false,60);p.run(40,50,60);assert.equal(p.K.lv,0,'PC unchanged');
 const z=h.slice(h.indexOf('const ZT1=COARSE'),h.indexOf('function clientZs(dt){')),zt=vm.runInNewContext(z+';zTakt',{COARSE:true,Math});
 const calls=(x,o={})=>{const q={x,y:0,rise:1,...o};let n=0,s=0;for(let i=0;i<300;i++){const d=zt(q,1/30,[{x:0,y:0}]);if(d){n++;s+=d}}return[n/10,s]};
 assert.equal(calls(200)[0],30,'near: every frame');for(const [x,lo,hi] of [[600,7,10],[1200,4,5.1]]){const [n,s]=calls(x);assert.ok(n>=lo&&n<=hi,x+': '+n+'/s');assert.ok(Math.abs(s-10)<.3,'no time lost: '+s)}assert.equal(calls(1200,{aggro:3})[0],30,'a provoked zombie never waits');
 assert.match(h,/if\(document\.hidden\)\{soloPause\(\);[^}]*return\}/,'no work in the background');assert.match(h,/if\(document\.hidden\)AC\.suspend\(\)\.catch\(\(\)=>\{\}\);else AC\.resume\(\)/,'sound off in the background');
 assert.match(h,/za_kuehl/,'existing phones switch to 30 once');
});
test('kuehl 01: a guest that was frozen does not take over the group, only real silence of the host counts',()=>{
 const src=h.slice(h.indexOf('function mqWatch(now){'),h.indexOf('\n',h.indexOf('function mqWatch(now){'))),NET={wakeT:0,hostConn:{last:1000}},MQ={wt:1000,rx:1000,ws:{send(){},close(){}}};
 const w=vm.runInNewContext(src+';mqWatch',{NET,MQ,mqAlive:()=>true,clearInterval(){},Uint8Array}),sil=now=>now-Math.max(NET.hostConn.last,NET.wakeT||0);
 assert.equal(w(61000),true,'line counts as fine after waking up');assert.ok(sil(61000)<=15000,'60 s frozen: no takeover');
 let now=61000;for(;now<79000;now+=2500){MQ.rx=now;w(now)}assert.ok(sil(now)>15000,'host stays silent while the guest is awake: takeover');
 assert.match(h,/const mqOk=mqWatch\(now\);[\s\S]{0,300}const sil=now-Math\.max\(NET\.hostConn\.last,NET\.wakeT\|\|0\)/,'checked before the silence is measured');
});
test('sprint 01: double tap, button or joystick edge per device, never by accident at the edge',()=>{
 const a=h.indexOf('const SPM=()=>'),src=h.slice(a,h.indexOf(',SPMN=',a))+';SPM';const m=(o,h2)=>vm.runInNewContext(src,{DEVOPT:o,H2:()=>h2})();
 assert.deepEqual([m({},false),m({},true),m({spm:2},false),m({spm:0},true),m({spm:'x'},false)],[0,1,2,0,0]);
 assert.match(h,/inp\.dspr=!!sprT&&COARSE&&SPM\(\)===0&&e\.timeStamp-sprT\.t<380&&Math\.hypot\(e\.clientX-sprT\.x,e\.clientY-sprT\.y\)<80/);assert.match(h,/inp\.dspr=false;tpUp\(e,!!sprT&&COARSE&&SPM\(\)===0\);stickId=null;/,'letting go ends the sprint; a tap on something waits for a possible second tap');assert.match(h,/if\(inp\.dspr\)\{tpS=null;clearTimeout\(tpL\);/,'the second tap cancels the first one');
});
test('hud 06: the free middle is measured again as soon as the hunger/infection line appears or disappears',()=>{
 assert.match(h,/if\(it\.style\.display!==v\)\{it\.style\.display=v;(\/\*[^*]*\*\/)?hudFit\(\)\}/);
});

test('kuehl 01: far zombies of the wave and on their way home keep 10 steps per second, so narrow gaps and doors are not missed',()=>{
 const z=h.slice(h.indexOf('const ZT1=COARSE'),h.indexOf('function clientZs(dt){')),zt=vm.runInNewContext(z+';zTakt',{COARSE:false,Math}),L=[{x:0,y:0}];
 const max=o=>{const q={x:1500,y:0,rise:1,...o};let m=0;for(let i=0;i<200;i++)m=Math.max(m,zt(q,.05,L));return m};
 assert.ok(max({w:1})<=.151);assert.ok(max({rt:{}})<=.151);assert.ok(max({})>.17,'others stay at 5 per second');
});
/* M2 (25.12.2026): Gast-Änderungen gehen nie verloren und zählen nie doppelt – auch bei Lücken, langem Ausfall und Host-Wechsel. */
test('m2: guest changes stay buffered until the host confirms them, exactly once, across gaps, outages and a host change',()=>{
 const src=h.slice(h.indexOf('const lsKey='),h.indexOf('function netBroadcastBase()'))+h.slice(h.indexOf('function netBack()'),h.indexOf('/* Beitritt ins laufende Spiel'));
 let now=1e6;class D extends Date{static now(){return now}}
 const mk=host=>{const st={},c={Date:D,console,setTimeout:f=>f(),clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),FURN:{},GNAMES:['Ali','Bea','Cem'],GID:'g',LS:{get:k=>st[k]?JSON.parse(st[k]):null,set:(k,v)=>{st[k]=JSON.stringify(v)},del:k=>{delete st[k]}},st,
   base:{res:{wood:100,metal:50},moral:60,wave:1,nightAt:5,fame:0,b:{hq:1,store:1},tur:[1,0,0,0],guards:[],traps:[],surv:[],unl:[],camp:{kl:3,radio:{a:0,b:0}},sp:{},names:{},log:[],bq:{}},NET:{host,me:host||'g1',pq:0},isCl:()=>!host,fixBase:b=>b,sent:0,netBroadcastBase(){c.sent++}};
  vm.runInNewContext(src+';Object.assign(this,{gqAdd,gqBase,gqIn,gqOwn,gqLoad,netBack,diffBase})',c);return c};
 const cp=o=>JSON.parse(JSON.stringify(o)),H=mk('h1'),A=mk(),B=mk();let drop=false,to=H;const wire=(G,id)=>{G.NET.hostConn={open:true,send:m=>{if(!drop&&m.t==='diff')to.gqIn(cp(m),{peer:id})}}};wire(A,'pa');wire(B,'pb');
 const op=(G,fn)=>{const b=cp(G.base);fn(G.base);G.gqAdd(G.diffBase(b,G.base),fn)},pull=G=>{G.base=cp(to.base);G.gqBase(to.NET.me)};
 op(A,b=>{b.res.wood-=10});pull(A);assert.equal(H.base.res.wood,90);assert.equal(A.NET.pend.length,0);
 op(A,()=>{});assert.equal(A.NET.q,1,'nothing changed, nothing sent');
 /* Lücke: Nr. 2 geht verloren, Nr. 3 kommt an – der Host wartet auf 2 */
 drop=true;op(A,b=>{b.res.metal+=5});drop=false;op(A,b=>{b.traps.push({id:'t1',k:'spike'})});assert.equal(H.base.traps.length,0,'no change is applied over a gap');now+=3000;pull(A);assert.deepEqual([H.base.res.metal,H.base.traps.length],[55,1]);pull(A);assert.equal(A.NET.pend.length,0);
 /* 60 s Ausfall: beide Gäste bauen weiter, nichts verfällt, nichts überschreibt sich */
 drop=true;for(let i=0;i<30;i++){op(A,b=>{b.res.wood+=2});now+=2000}op(A,b=>{b.traps.push({id:'t2',k:'spike'})});op(B,b=>{b.traps.push({id:'t3',k:'wire'});b.res.wood-=1});op(A,b=>{b.guards.push({n:'Ali',lv:1})});op(B,b=>{b.guards.push({n:'Ali',lv:1})});op(A,b=>{b.camp.radio.a=1});op(B,b=>{b.camp.radio.b=1});
 assert.equal(JSON.parse(A.st.za_gq_g).l.length,33,'kept on the device too');pull(A);assert.equal(A.base.res.wood,150,'the guest keeps seeing its own changes');
 drop=false;now+=5000;for(let k=0;k<3;k++){pull(A);pull(B);now+=3000}
 assert.equal(H.base.res.wood,149);assert.deepEqual(H.base.traps.map(t=>t.id),['t1','t2','t3']);assert.deepEqual(cp(H.base.guards).map(g=>g.n),['Ali','Bea'],'two guards with the same free name stay two guards');assert.deepEqual(cp(H.base.camp.radio),{a:1,b:1});assert.ok(!A.st.za_gq_g);
 /* Host-Wechsel: B übernimmt mit einem Stand, in dem eine schon bestätigte Änderung von A noch fehlt */
 pull(B);op(A,b=>{b.res.metal+=7});pull(A);assert.equal(A.NET.pend.length,0);drop=true;op(A,b=>{b.res.metal+=1});op(B,b=>{b.res.wood+=9});B.NET.host=true;B.NET.me='pb';B.gqOwn();drop=false;to=B;now+=30000;
 for(let k=0;k<3;k++){pull(A);now+=3000}assert.equal(B.base.res.metal,63,'confirmed by the old host but unknown to the new one: sent again, once');assert.equal(B.base.res.wood,158,'the own open change of the new host counts once');
 /* gleicher Ausbau von zwei Gästen: nur einer zahlt */
 const C=mk();wire(C,'pc');C.base=cp(B.base);A.base=cp(B.base);for(const G of [A,C])op(G,b=>{b.res.wood-=40;b.bq.hq={to:2,s:1,e:2}});assert.equal(B.base.res.wood,118);
 /* Neuladen des Gasts mit offenen Änderungen */
 drop=true;op(C,b=>{b.res.metal+=2});const D2=mk();D2.st.za_gq_g=C.st.za_gq_g;wire(D2,'pd');D2.gqLoad();drop=false;pull(D2);pull(D2);assert.equal(B.base.res.metal,65);assert.equal(D2.NET.pend.length,0);
 /* Geplündertes: nach Rückkehr noch einmal, Wartezeit gekürzt */
 const seen=[],oth=[];pull(A);B.netShared=m=>seen.push(m);B.netSafe=()=>true;B.NET.conns=[{open:true,send:m=>oth.push(m)}];drop=true;A.gqAdd({res:{},set:{},moral:0,o:[{t:'oc',id:'c1',cd:100,hp:0,op:0}]},()=>{});now+=60000;drop=false;A.netBack();A.netBack();assert.deepEqual(cp(seen),[{t:'oc',id:'c1',cd:40,hp:0,op:0}],'the looted crate reaches the host once');assert.equal(oth.length,1,'and the other guests');
 assert.match(h,/function netHitIn\(m,c\)\{if\(!m\|\|!Number\.isFinite\(m\.d\)\|\|m\.d<=0\)return;/,'hits above the limit are capped, not dropped');assert.match(h,/hurtZ\(z,clamp\(\+m\.d\|\|0,0,5000\),'net'/);
});

test('kampf 08: headshot chance and factor, silencer stock survives selling and trading, burster fuse, new type at the end of the net list',()=>{
 const cut=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
 /* Kopfschuss: Nähe und ruhiger Stand helfen, Laufen und Schrot schaden; Faktor ×2, Boss/Brocken ×1,5 */
 const o=vm.runInNewContext(cut('const hsMul=','function hsFx(')+';({hsMul,hsP})',{window:{},clamp:(v,a,b)=>Math.max(a,Math.min(b,v))});
 assert.ok(o.hsP('pistol',40,0)>o.hsP('pistol',300,0),'closer is better');assert.ok(o.hsP('pistol',40,0)>2*o.hsP('pistol',40,1),'standing still is better');assert.ok(o.hsP('ak',40,0)<o.hsP('pistol',40,0)&&o.hsP('shotgun',40,0)<o.hsP('pistol',40,0));assert.ok(o.hsP('pistol',0,0)<.35&&o.hsP('shotgun',320,1)>0,'never certain, never impossible');
 assert.deepEqual(['walker','bloat','boss','brute','raidboss'].map(o.hsMul),[2,2,1.5,1.5,1.5]);
 assert.match(h,/HSN=b\.p===1&&Math\.random\(\)<hsP\(/,'only own bullets, not towers or guards');assert.match(h,/d:Math\.round\(\(hsm\?d0:d\)\*10\)\/10,\.\.\.\(hsm\?\{hs:1\}:\{\}\)/,'the guest reports the hit, the host applies the factor');assert.match(h,/HSN=m\.hs===1\?1:0;/);
 /* Schalldämpfer: anbringen, abnehmen, beim Zerlegen zurück; im Handel und Spielstand erhalten, nur an Pistolen */
 const me={tools:{sd:1},mags:{},ammo:{}},s=vm.runInNewContext(cut('function sdBtn(','\nfunction ')+'\n'+h.slice(h.indexOf('function sdSet('),h.indexOf('\n',h.indexOf('function magBack(')))+';({sdSet,sdBtn,magBack})',{me,ammoOf:()=>'p',WPN:{pistol:{}}});
 const g={id:'a',k:'w',b:'pistol'},k={id:'b',k:'w',b:'ak47'};assert.equal(s.sdSet(k),0);assert.equal(s.sdBtn(k),'');assert.equal(s.sdSet(g),1);assert.deepEqual([g.sd,me.tools.sd],[1,0]);assert.match(s.sdBtn(g),/abnehmen/);s.magBack(g);assert.deepEqual([g.sd,me.tools.sd],[undefined,1],'comes back when the pistol is dismantled');s.sdSet(g);s.sdSet(g);assert.equal(me.tools.sd,1,'on and off costs nothing');
 const fx=vm.runInNewContext(cut('function afxFix(','\n')+';afxFix',{clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),AFX:{}});assert.equal(fx({k:'w',b:'pistol',sd:1}).sd,1);assert.equal(fx({k:'w',b:'ak47',sd:1}).sd,undefined);assert.equal(fx({k:'w',b:'pistol',sd:5}).sd,undefined);
 assert.match(h,/makeNoise\(P\.x,P\.y,st\.w\.sd\?130:wd\.g==='rpg'\?750:wd\.g==='pistol'\?420:560\)/);
 /* Platzer: tödlich getroffen läuft erst die Lunte; neue Art steht hinten, alte Nummern im Netz bleiben gleich */
 const z={hp:-5,fuse:0},b=vm.runInNewContext(cut('const BLO=',';')+';let hitBy="g1",hitDg=0;'+cut('function bloatHold(','\n')+';bloatHold',{});b(z,true);assert.ok(z.hp>0&&z.fuse===.7&&z.fb.by==='g1'&&z.fb.p===1);z.fuse=.3;z.hp=-1;b(z,'t');assert.ok(z.fuse===.3&&z.fb.p===1,'the first killer keeps the credit, no longer fuse');
 const ZT=vm.runInNewContext(cut('const ZT={',';')+';ZT',{});assert.deepEqual(Object.keys(ZT).slice(-3),['raider','raidboss','bloat']);assert.match(h,/w>=6&&R\(\)<Math\.min\(\.11,.{1,22}\)\)type='bloat'/,'only from wave 6');
});

test('base lebt 01: greenhouse and big garden are one building nobody loses by, manned watchtowers keep the total strength, residents follow a day',()=>{
 const g=(a,e)=>{const i=h.indexOf(a);assert.ok(i>0,a);return h.slice(i,h.indexOf(e,i))},f=vm.runInNewContext(g('const GRF=27;','\nconst BLD={')+';({GRF,gardenFix})',{Math});
 for(let a=0;a<=5;a++)for(let k=0;k<=3;k++){const b={b:{green:a,bgarden:k}};f.gardenFix(b);assert.ok(!('bgarden' in b.b));assert.ok(b.b.green>=a&&b.b.green<=5&&f.GRF*b.b.green>=15*a+20*k,`${a}/${k} -> ${b.b.green}`);const c=JSON.stringify(b);f.gardenFix(b);assert.equal(JSON.stringify(b),c,'only once')}
 {const b={b:{green:2,bgarden:0},bq:{bgarden:{to:1,e:9},green:{to:3,e:9},hq:{to:2,e:9}}};f.gardenFix(b);assert.equal(b.b.green,3);assert.deepEqual(Object.keys(b.bq),['hq'],'running upgrades count as finished, others go on')}
 {const b={b:{green:0}};f.gardenFix(b);assert.equal(b.b.green,0)}
 assert.match(h,/capAdd\(b,'food',Math\.round\(GRF\*b\.b\.green\*gm\)\)/);assert.ok(!/k==='bgarden'|b\.b\.bgarden>0/.test(h));
 /* Stärke: Wache auf dem Turm = Wache + Turm, Bewohner = nur Turm */
 const T=vm.runInNewContext(g('const twDps=','\nfunction twName(')+';({twDps,twRate,twDmg})',{Math,guardDmg:lv=>9+4*lv});
 for(const l of [1,2,3])for(const lv of [1,3,5]){const cyc=T.twRate(lv)+1.6/12,old=(9+4*lv)*1.2/cyc+14*l/(1.1-.15*l);assert.ok(Math.abs(T.twDmg(lv,l,1.2,false)/cyc/old-1)<1e-9);assert.equal(T.twDmg(lv,l,1,true),9+4*lv,'beyond the tower range only the guard counts');assert.equal(T.twDmg(0,l,1,false),14*l)}
 /* Tagesuhr kommt aus der Nachtzeit des Hosts */
 const D=(ph,left)=>vm.runInNewContext(g('function dayPart(){','\nconst resHome=')+';dayPart()',{phase:ph,dayLen:()=>240000,base:{nightAt:1e6+left*1000},Date:{now:()=>1e6}});
 assert.deepEqual([D('day',200),D('day',120),D('day',70),D('day',30),D('night',0),D('day',3600)],['arbeit','essen','arbeit','abend','nacht','arbeit']);
});
