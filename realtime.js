window.ZMRealtime=class {
 constructor(lobby,onMessage,onStatus=()=>{}){this.lobby=lobby;this.onMessage=onMessage;this.onStatus=onStatus;this.delay=500;this.closed=false;this.connect()}
 connect(){if(this.closed)return;const u=new URL('/api/realtime',location.href);u.protocol=location.protocol==='https:'?'wss:':'ws:';u.searchParams.set('lobby',this.lobby);const ws=this.ws=new WebSocket(u);this.onStatus('connecting');
 ws.onopen=()=>{this.onStatus('connected')};
 ws.onmessage=e=>{try{const m=JSON.parse(e.data);if(m.t==='welcome')this.delay=500;this.onMessage(m)}catch{}};
 ws.onclose=e=>{if(this.closed||this.ws!==ws)return;if([4001,4003,1008].includes(e.code)){this.closed=true;this.onStatus('denied');return}this.onStatus('reconnecting');this.timer=setTimeout(()=>this.connect(),this.delay+Math.random()*250);this.delay=Math.min(30000,this.delay*2)};
 }
 position(x,y){if(this.ws?.readyState===WebSocket.OPEN&&this.ws.bufferedAmount<16384&&Number.isFinite(x)&&Number.isFinite(y))this.ws.send(JSON.stringify({t:'position',x,y}))}
 close(){this.closed=true;clearTimeout(this.timer);this.ws?.close();this.onStatus('closed')}
};
