window.ZMBeta=async function(lobby){
 const map=await fetch('./beta-map.json').then(r=>{if(!r.ok)throw Error('Karte nicht verfügbar');return r.json()});
 const d=document.createElement('dialog');d.style.cssText='width:min(94vw,900px);max-height:90vh;background:#171b20;color:white;padding:12px;overflow:auto';document.body.appendChild(d);
 const status=document.createElement('p'),canvas=document.createElement('canvas');canvas.width=800;canvas.height=480;canvas.style.cssText='width:100%;height:auto;touch-action:none;background:#242a30';d.append(status,canvas);
 const ctx=canvas.getContext('2d'),keys=new Set();let snap=null,id=null,frame=0,last=0,closed=false,desired=null;
 const rt=new window.ZMRealtime(lobby,m=>{if(m.t==='welcome')id=m.id;if(m.t==='snapshot'){snap=m;desired=null}},s=>status.textContent=s);
 const send=m=>{if(rt.ws?.readyState===WebSocket.OPEN)rt.ws.send(JSON.stringify(m))};
 const attack=()=>{const p=snap?.players.find(p=>p.id===id);if(!p)return;const z=snap.world.zombies.filter(z=>z.hp>0).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];if(z)send({t:'attack',id:z.id})};
 const down=e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d',' '].includes(e.key)){e.preventDefault();keys.add(e.key);if(e.key===' '&&!e.repeat)attack()}},up=e=>keys.delete(e.key),blur=()=>keys.clear();
 window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);
 const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.className='btn alt';b.style.margin='4px';b.onclick=fn;d.append(b);return b};
 for(const [label,key] of [['↑','w'],['←','a'],['↓','s'],['→','d']]){const b=button(label,()=>{});b.style.touchAction='none';b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(key)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys.delete(key)}
 button('Messer',()=>send({t:'equip',id:'knife'}));button('Schläger',()=>send({t:'equip',id:'bat'}));button('Angriff',attack);button('Respawn',()=>send({t:'respawn'}));button('Verlassen',()=>d.close());
 function draw(t){if(closed)return;frame=requestAnimationFrame(draw);const p=snap?.players.find(p=>p.id===id);if(!p)return;const x=p.x,y=p.y;ctx.clearRect(0,0,800,480);ctx.save();ctx.translate(400-x,240-y);
 ctx.fillStyle='#414952';for(const poly of map.polygons){ctx.beginPath();for(let i=0;i<poly.length;i+=2)i?ctx.lineTo(poly[i],poly[i+1]):ctx.moveTo(poly[i],poly[i+1]);ctx.closePath();ctx.fill()}
 for(const z of snap.world.zombies){if(z.hp<=0)continue;ctx.fillStyle='#8cbd65';ctx.beginPath();ctx.arc(z.x,z.y,9,0,Math.PI*2);ctx.fill()}
 for(const q of snap.players){ctx.fillStyle=q.id===id?'#66b9ff':'#f3c66b';ctx.beginPath();ctx.arc(q.x,q.y,8,0,Math.PI*2);ctx.fill();ctx.fillStyle='white';ctx.fillText(q.name,q.x-10,q.y-13)}ctx.restore();status.textContent='HP '+Math.ceil(p.hp)+' · Spieler '+snap.players.length+' · Kills '+snap.world.kills+' · '+(p.equipped||'knife');
 if(t-last>=100){last=t;let dx=Number(keys.has('d')||keys.has('ArrowRight'))-Number(keys.has('a')||keys.has('ArrowLeft')),dy=Number(keys.has('s')||keys.has('ArrowDown'))-Number(keys.has('w')||keys.has('ArrowUp'));const n=Math.hypot(dx,dy);if(n&&p.hp>0&&!desired){desired=true;rt.position(x+dx/n*14,y+dy/n*14)}}}
 d.addEventListener('close',()=>{closed=true;cancelAnimationFrame(frame);rt.close();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);d.remove()},{once:true});d.showModal();frame=requestAnimationFrame(draw);
};
