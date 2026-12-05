import {map,blocked,clearPath} from './map.mjs';
const cell=24,W=Math.ceil(map.width/cell),H=Math.ceil(map.height/cell),N=W*H;
const point=i=>[(i%W+.5)*cell,(Math.floor(i/W)+.5)*cell];
const free=new Uint8Array(N);for(let i=0;i<N;i++)free[i]=!blocked(...point(i));
const near=(x,y)=>{let best=-1,d=Infinity;const cx=Math.floor(x/cell),cy=Math.floor(y/cell);for(let a=Math.max(0,cx-2);a<=Math.min(W-1,cx+2);a++)for(let b=Math.max(0,cy-2);b<=Math.min(H-1,cy+2);b++){const i=b*W+a;if(!free[i])continue;const p=point(i),n=Math.hypot(p[0]-x,p[1]-y);if(n<d&&clearPath(x,y,...p)){best=i;d=n}}return best};
const edges=new Map();
function neighbors(i){if(edges.has(i))return edges.get(i);const x=i%W,y=Math.floor(i/W),out=[];for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const u=x+a,v=y+b,j=v*W+u;if(u>=0&&u<W&&v>=0&&v<H&&free[j]&&clearPath(...point(i),...point(j)))out.push(j)}edges.set(i,out);return out}
export function route(x,y,tx,ty){if(clearPath(x,y,tx,ty))return [[tx,ty]];const start=near(x,y),goal=near(tx,ty);if(start<0||goal<0)return [];const prev=new Int32Array(N).fill(-1),q=[start];prev[start]=start;for(let k=0;k<q.length&&k<6000;k++){const i=q[k];if(i===goal){const path=[];let j=i;while(j!==start){path.push(point(j));j=prev[j]}path.push(point(start));return path.reverse().concat([[tx,ty]])}for(const j of neighbors(i))if(prev[j]<0){prev[j]=i;q.push(j)}}return []}
const cache=new WeakMap();
export function waypoint(z,p){if(clearPath(z.x,z.y,p.x,p.y))return [p.x,p.y];let c=cache.get(z);if(!c||Math.hypot(c.x-p.x,c.y-p.y)>48||Date.now()-c.time>2000){c={x:p.x,y:p.y,time:Date.now(),path:route(z.x,z.y,p.x,p.y)};cache.set(z,c)}while(c.path.length&&Math.hypot(c.path[0][0]-z.x,c.path[0][1]-z.y)<3)c.path.shift();return c.path[0]||[p.x,p.y]}
