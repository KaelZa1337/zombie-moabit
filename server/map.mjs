import {readFileSync} from 'node:fs';
export const map=JSON.parse(readFileSync(new URL('./moabit-map.json',import.meta.url),'utf8'));
const grid=new Map(),cell=128;
for(const p of map.polygons){const xs=p.filter((_,i)=>i%2===0),ys=p.filter((_,i)=>i%2===1);for(let x=Math.floor(Math.min(...xs)/cell);x<=Math.floor(Math.max(...xs)/cell);x++)for(let y=Math.floor(Math.min(...ys)/cell);y<=Math.floor(Math.max(...ys)/cell);y++){const k=x+':'+y;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p)}}
export function blocked(x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>map.width||y>map.height)return true;
 for(const p of grid.get(Math.floor(x/cell)+':'+Math.floor(y/cell))||[]){let inside=false;for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){const a=p[i],b=p[i+1],c=p[j],d=p[j+1];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside}if(inside)return true}return false;
}
export function clearPath(x,y,a,b){const n=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)/2));for(let i=0;i<=n;i++)if(blocked(x+(a-x)*i/n,y+(b-y)*i/n))return false;return true}
export function spawn(){const [x,y]=map.spawn;for(let r=0;r<=300;r+=10)for(let a=0;a<8;a++){const p=[x+r*Math.cos(a*Math.PI/4),y+r*Math.sin(a*Math.PI/4)];if(!blocked(...p))return p}throw Error('No safe spawn')}
