const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
function section(a,b){const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start);return html.slice(start,end)}
const store=new Map();
const ctx=vm.createContext({window:{},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},LS:{get:k=>JSON.parse(store.get(k)??'null')},slotsGet:()=>JSON.parse(store.get('za_slots')??'[]')});
vm.runInContext(section('const BKKEY=', 'function slotNew(')+section('function netSafePayload(', 'function netMsg('),ctx);
const valid={format:'zombie-moabit-save',version:1,mode:'solo',base:{res:{},b:{},wave:2},me:{lvl:3,inv:[],eq:{}}};
test('backup validation accepts version 1',()=>assert.equal(ctx.bkValidate(valid),valid));
test('invalid backup rejected',()=>assert.throws(()=>ctx.bkValidate({...valid,version:2})));
test('restore preserves existing slot',()=>{store.clear();store.set('za_slots',JSON.stringify([{id:'existing',mode:'solo'}]));ctx.bkRestore(valid,'solo');const slots=JSON.parse(store.get('za_slots'));assert.equal(slots.length,2);assert.equal(slots[0].id,'existing');assert.equal(JSON.parse(store.get('za_base_'+slots[1].id)).wave,2);assert.throws(()=>ctx.bkRestore(valid,'solo'));});
test('network rejects nonfinite and dangerous keys',()=>{assert.equal(ctx.netSafePayload({t:'pos',x:Infinity}),false);assert.equal(ctx.netSafePayload(JSON.parse('{"t":"diff","__proto__":{}}')),false);assert.equal(ctx.netSafePayload({t:'pos',x:1,y:2}),true);});
test('hit bounds',()=>{assert.equal(ctx.netSafeHit({d:1}),true);assert.equal(ctx.netSafeHit({d:5001}),false);assert.equal(ctx.netSafeHit({d:-1}),false);});
