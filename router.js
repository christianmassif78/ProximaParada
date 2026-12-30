// Directed street graph stored as typed adjacency lists, away from the renderer.
let xz,head,next,to,road,weight,cost,previous,stamp,seq=0
const grid=new Map(), key=(x,z)=>Math.floor(x/200)*10000+Math.floor(z/200)
const ready=fetch('data/graph.bin').then(r=>r.arrayBuffer()).then(buffer=>{
 const a=new Int32Array(buffer),n=a[0],off=1+2*n,m=2*(a.length-off)/5
 xz=a.subarray(1,off);head=new Int32Array(n).fill(-1);to=new Int32Array(m);road=new Int32Array(m);next=new Int32Array(m);weight=new Float32Array(m)
 cost=new Float64Array(n);previous=new Int32Array(n);stamp=new Int32Array(n)
 for(let i=0;i<n;i++){const k=key(xz[2*i],xz[2*i+1]);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i)}
 let count=0
 function edge(u,v,r,w){to[count]=v;road[count]=r;weight[count]=w;next[count]=head[u];head[u]=count++}
 for(let i=off;i<a.length;i+=5){const u=a[i],v=a[i+1],w=dist(u,v)*[1,1.07,1.25][a[i+4]];if(a[i+3]!=-1)edge(u,v,a[i+2],w);if(a[i+3]!=1)edge(v,u,a[i+2],w)}
})
function point(i){return [xz[2*i],xz[2*i+1]]}
function dist(a,b){return Math.hypot(xz[2*a]-xz[2*b],xz[2*a+1]-xz[2*b+1])}
function snap([x,z]){
 let best=270,id=-1
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(let v of grid.get(key(x+i*200,z+j*200))||[]){
  const d=Math.hypot(x-xz[v*2],z-xz[v*2+1]);if(d<best&&head[v]>=0){best=d;id=v}
 }
 return id
}
function path(a,b){
 if(a===b)return [point(a)]
 seq++;const heap=[[0,a]];cost[a]=0;stamp[a]=seq;previous[a]=-1
 while(heap.length){
  const [score,u]=heap[0],tail=heap.pop();let i=0
  if(heap.length){while(2*i+1<heap.length){let c=2*i+1;if(heap[c+1]?.[0]<heap[c][0])c++;if(heap[c][0]>=tail[0])break;heap[i]=heap[c];i=c}heap[i]=tail}
  if(u===b){const result=[];for(let j=u;j>=0;j=previous[j])result.push(point(j));return result.reverse()}
  if(score>cost[u]+dist(u,b)+.001)continue
  for(let e=head[u];e>=0;e=next[e]){
   const v=to[e],d=cost[u]+weight[e];if(stamp[v]===seq&&cost[v]<=d)continue
   stamp[v]=seq;cost[v]=d;previous[v]=u;let k=heap.length;const value=d+dist(v,b)
   while(k&&heap[(k-1)>>1][0]>value){heap[k]=heap[(k-1)>>1];k=(k-1)>>1}heap[k]=[value,v]
  }
 }
 throw Error('Sem caminho pelas vias disponíveis. Tente outra rua ou o traçado livre.')
}
onmessage=async ({data:{anchors,id}})=>{
 try{
  await ready;const ids=anchors.map(p=>snap(p.xy)),segments=[]
  for(let i=0;i<ids.length;i++){
   const a=anchors[i],v=ids[i];if(v<0&&!a.free)throw Error('Nenhuma via próxima. Aproxime o mapa ou use traçado livre.')
   const p=a.free?a.xy:point(v),prev=segments.at(-1)?.points.at(-1)
   const points=!i?[p]:a.free?[prev,p]:ids[i-1]<0?[prev,p]:[prev,...path(ids[i-1],v)]
   segments.push({points,street:v>=0?road[head[v]]:-1})
  }
  postMessage({id,segments})
 }catch(e){postMessage({id,error:e.message})}
}
