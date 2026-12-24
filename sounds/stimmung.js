/* Sound 08 (Auftrag Projektinhaber 24.12.2026): ruhig, mystisch, düster. Echte Instrumente (Cello, Klavier, Pauke, Tuba; VSCO 2 CE, CC0).
   Moll um D: tiefe Flächen kommen und gehen, einzelne ferne Klavier- und Glockentöne, dazwischen lange Stille.
   Spiel und Hörseite (docs/hoerprobe.html) benutzen dieselbe Datei.
   STIMMUNG({ac,out,puf,rnd}) → {set(name), tick(), jetzt, stat, ende()}; puf(klang) liefert die Aufnahmen als Puffer oder null. */
(function(g){
const M={ // fl Fläche, ton Einzeltöne, puls Herzschlag, schwer Boss, pa Pause zwischen den Phrasen (s), n Töne je Phrase, gl Glocke, hall Echo
 tag:   {fl:.32,ton:.42,puls:0,  schwer:0,  pa:[26,60],n:[1,2],gl:0,  hall:.35},
 base:  {fl:.26,ton:.4, puls:0,  schwer:0,  pa:[20,45],n:[2,3],gl:0,  hall:.3},
 nacht: {fl:.6, ton:.42,puls:0,  schwer:0,  pa:[9,24], n:[1,3],gl:.55,hall:.45},
 bahn:  {fl:.42,ton:.3, puls:0,  schwer:0,  pa:[14,34],n:[1,2],gl:0,  hall:.62},
 gefahr:{fl:.55,ton:.12,puls:.8, schwer:0,  pa:[0,3],  n:[0,1],gl:0,  hall:.3},
 boss:  {fl:.6, ton:.1, puls:.5, schwer:.85,pa:[0,1],  n:[0,1],gl:0,  hall:.4},
 still: {fl:0,  ton:0,  puls:0,  schwer:0,  pa:[8,12], n:[0,0],gl:0,  hall:.3}};
/* Aufnahmen und ihre Tonhöhe (Hz) */
const CEL=[['m_cello1',97.9],['m_cello2',147.2],['m_cello3',174.6],['m_cello4',220]],KLA=[['m_klavier1',109.5],['m_klavier2',174.6],['m_klavier3',220.2],['m_klavier4',350.3]];
const hz=m=>440*2**((m-69)/12);
/* Flächen in d-Moll (MIDI): Dm, B, Gm, Dm9 ohne Terz, Fm-Schatten */
const FL=[[38,45,53],[34,46,53],[43,50,58],[38,45,52],[41,48,56]],TON=[62,65,69,57,60,64,58,70];
g.STIMMUNG=function({ac,out,puf,rnd=Math.random}){
 const G=v=>{const n=ac.createGain();n.gain.value=v;return n},R=(a,b)=>a+(b-a)*rnd(),B={fl:G(0),ton:G(0),puls:G(0),schwer:G(0)};
 for(const k in B)B[k].connect(out);
 /* fernes Echo nur für die Einzeltöne: eine Verzögerung mit dumpfer Rückführung */
 const dl=ac.createDelay(2),fb=G(.35),lp=ac.createBiquadFilter(),wet=G(.6);dl.delayTime.value=.71;lp.type='lowpass';lp.frequency.value=1300;dl.connect(lp);lp.connect(fb);fb.connect(dl);lp.connect(wet);wet.connect(B.ton);
 const S={jetzt:'',stat:{fl:0,ton:0,puls:0,schwer:0,gl:0},ab:0,pn:0,sn:0,ph:0};
 const spiel=(k,f0,f,t,v,L,an,aus,bus,cut)=>{const p=puf(k);if(!p)return 0;const b=p[Math.floor(rnd()*p.length)],q=ac.createBufferSource(),e=ac.createGain();q.buffer=b;q.playbackRate.value=f/f0;q.loop=L>b.duration*f0/f&&an>1;
  const n=q.loop?L:Math.min(L,b.duration*f0/f);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(v,t+an);e.gain.setValueAtTime(v,t+Math.max(an,n-aus));e.gain.linearRampToValueAtTime(0,t+n);let z=e;if(cut){z=ac.createBiquadFilter();z.type='lowpass';z.frequency.value=cut;e.connect(z)}q.connect(e);for(const o of bus)z.connect(o);q.onended=()=>{try{z.disconnect();q.disconnect()}catch(x){}};q.start(t,q.loop?rnd()*b.duration*.5:0);q.stop(t+n+.05);return 1};
 const nah=(L,f)=>L.reduce((a,b)=>Math.abs(Math.log2(b[1]/f))<Math.abs(Math.log2(a[1]/f))?b:a);
 S.set=n=>{if(!M[n]||S.jetzt===n)return;S.jetzt=n;const m=M[n],t=ac.currentTime;/* Übergang: nach etwa 6 s zu 95 % da (Vorgabe 4–8 s) */for(const k in B)B[k].gain.setTargetAtTime(m[k],t,2);fb.gain.setTargetAtTime(m.hall,t,2);if(m.pa[1]<5||n==='nacht')S.ab=Math.min(S.ab,t+1);if(S.pn<t)S.pn=t+.6;if(S.sn<t)S.sn=t+1.5};
 S.tick=()=>{const t=ac.currentTime,m=M[S.jetzt];if(!m||m===M.still)return;
  if(t>=S.ab){const L=R(15,21),c=FL[S.ph===0?0:Math.floor(rnd()*FL.length)];S.ph++;/* eine Phrase: Fläche schwillt 4–5 s an, verklingt 5–6 s */
   for(let i=0;i<c.length;i++){const f=hz(c[i]),[k,f0]=nah(CEL,f);S.stat.fl+=spiel(k,f0,f,t+.05+i*R(.4,1.1),[.5,.34,.26][i],L,R(4,5),R(5,6),[B.fl],[260,420,620][i])}
   const n=Math.round(R(m.n[0],m.n[1]));for(let i=0;i<n;i++){const f=hz(TON[Math.floor(rnd()*TON.length)]),[k,f0]=nah(KLA,f);S.stat.ton+=spiel(k,f0,f,t+3+i*R(3.2,5.4),R(.35,.6),6,.004,2.5,[B.ton,dl],1700)}
   if(m.gl&&rnd()<m.gl)for(let i=0,z=t+R(6,9),a=2+Math.floor(rnd()*2);i<a;i++)S.stat.gl+=spiel('glocke',1,.5,z+i*3.6,.3,7,.004,3,[B.ton,dl],1100);
   S.ab=t+L+R(m.pa[0],m.pa[1])-(m.pa[1]<5?5:0)}
  /* Herzschlag: zwei weiche, tiefe Schläge, 58 je Minute, beim Boss 48 */
  if(m.puls&&t>=S.pn-.3){const z=Math.max(t+.02,S.pn),P=60/(S.jetzt==='boss'?48:58);S.stat.puls+=spiel('herz',1,1,z,.9,.8,.004,.3,[B.puls],240);spiel('herz',1,.92,z+.3,.55,.8,.004,.3,[B.puls],200);S.pn=z+P}
  if(m.schwer&&t>=S.sn-.3){const z=Math.max(t+.02,S.sn);S.stat.schwer+=spiel('m_trommel',1,.9,z,.9,5,.004,2,[B.schwer]);spiel('m_pauke',92,hz(38),z+2.5,.6,4,.004,2,[B.schwer]);if(rnd()<.7)spiel('m_tuba',77.7,hz(rnd()<.6?38:39),z,.55,5,1.2,2,[B.schwer],500);S.sn=z+5}};
 S.ende=()=>{for(const k in B)try{B[k].disconnect()}catch(e){}};return S};
g.STIMMUNG.M=M;
})(typeof window!=='undefined'?window:globalThis);
