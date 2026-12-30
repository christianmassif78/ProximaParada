import * as T from './assets/three.module.min.js'
export const view={x:280,z:240,angle:-.23,scale:1.05,tilt:.69,buildings:true,dirty:true}
export const streets=[],places=[],cells=new Map()
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,220000)
const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
let renderer,tiles,canvas,ctx,base,ground,detail,old='',active=new Map(),requested=new Set(),cache=new Map()
const colors=new Map()
function color(k){if(!colors.has(k))colors.set(k,new T.Color(k));return colors.get(k)}
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export function project(x,z,h=0){const c=Math.cos(view.angle),s=Math.sin(view.angle),a=x-view.x,b=z-view.z;return [view.w/2+(a*c-b*s)*view.scale,view.h/2+((a*s+b*c)*view.tilt-h*Math.sqrt(1-view.tilt**2))*view.scale]}
export function world(x,y){const c=Math.cos(view.angle),s=Math.sin(view.angle),a=(x-view.w/2)/view.scale,b=(y-view.h/2)/view.scale/view.tilt;return [view.x+a*c+b*s,view.z+b*c-a*s]}
export function move(x,z,scale=view.scale){Object.assign(view,{x:clamp(x,-39700,22900),z:clamp(z,-40900,23200),scale:clamp(scale,.019,6),dirty:true})}
export function zoom(n,x=view.w/2,y=view.h/2){const [a,b]=world(x,y);move(view.x,view.z,view.scale*n);const [c,d]=world(x,y);move(view.x+a-c,view.z+b-d)}
export function fit(points){let mi=Infinity,mz=Infinity,ma=-Infinity,mb=-Infinity;const c=Math.cos(view.angle),s=Math.sin(view.angle)
 for(const [x,z] of points){const a=x*c-z*s,b=x*s+z*c;mi=Math.min(mi,a);ma=Math.max(ma,a);mz=Math.min(mz,b);mb=Math.max(mb,b)}
 const k=clamp(Math.min((view.w-140)/(ma-mi||1),(view.h-290)/((mb-mz)*view.tilt||1)),.019,2.2),a=(ma+mi)/2,b=(mb+mz)/2+45/k/view.tilt;move(a*c+b*s,b*c-a*s,k)
}
export function resize(){const {clientWidth:w,clientHeight:h}=canvas.parentElement;Object.assign(view,{w,h,dirty:true});renderer?.setSize(w,h,false);for(const el of [canvas,base]){const d=Math.min(devicePixelRatio,1.6);el.width=w*d;el.height=h*d;el.getContext('2d').scale(d,d)}old=''}
export async function init(){
 canvas=document.querySelector('#overlay');base=document.querySelector('#labels');ctx=base.getContext('2d')
 try{renderer=new T.WebGLRenderer({canvas:document.querySelector('#city'),antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor(0xdedfd1)}catch{renderer=null;document.querySelector('#city').style.display='none'}
 resize();window.addEventListener('resize',resize)
 const [[names,roads,l],list]=await Promise.all(['roads','index'].map(n=>fetch(`data/${n}.json`).then(r=>r.json())))
 streets.push(...names);places.push(...l);tiles=new Set(list)
 for(const r of roads){const [x,z]=r[2][0],k=`${Math.floor(x/1000)}_${Math.floor(z/1000)}`;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(r)}
 view.dirty=true;return canvas.getContext('2d')
}
class Batch{
 pos=[];col=[]
 vertex(p,h,k){this.pos.push(p[0],h,p[1]);const c=color(k);this.col.push(c.r,c.g,c.b)}
 tri(a,b,c,h,k){this.vertex(a,h,k);this.vertex(b,h,k);this.vertex(c,h,k)}
 quad(a,b,c,d,h,k){this.tri(a,b,c,h,k);this.tri(a,c,d,h,k)}
 line(a,b,w,h,k){const x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z);if(!l)return;const u=z/l*w,v=-x/l*w,ex=x/l*w*.27,ez=z/l*w*.27
  this.quad([a[0]+u-ex,a[1]+v-ez],[a[0]-u-ex,a[1]-v-ez],[b[0]-u+ex,b[1]-v+ez],[b[0]+u+ex,b[1]+v+ez],h,k)}
 polygon(p,h,k){const pts=p.map(([x,z])=>new T.Vector2(x,z));const faces=T.ShapeUtils.triangulateShape(pts,[]);for(const [a,b,c] of faces)this.tri(p[a],p[b],p[c],h,k)}
 block(p,h){const roof=['#fffcf2','#f6f5e9','#f1e9d8','#fff9ed','#ecede7'][Math.abs(Math.round(p[0][0]))%5]
  this.polygon(p.map(([x,z])=>[x-h*.28,z+h*.19]),.09,'#bfc4b7');this.polygon(p,h,roof)
  for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],k=Math.abs(b[0]-a[0])>Math.abs(b[1]-a[1])?'#c6c8c2':'#a9b6b9';for(const [pt,y] of [[a,.1],[b,.1],[b,h],[b,h],[a,h],[a,.1]])this.vertex(pt,y,k)}
 }
 tree(x,z,r){const a=[x-r,z],b=[x,z-r],c=[x+r,z],d=[x,z+r],e=[x,z];this.quad(a,b,c,d,.12,'#80ab76');for(const [u,v,k] of [[a,b,0x7ebb78],[b,c,0x96ca7b],[c,d,0x67a670],[d,a,0x508f68]]){this.vertex(u,2,k);this.vertex(v,2,k);this.vertex(e,r*2.15,k)}}
 mesh(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));g.setAttribute('color',new T.Float32BufferAttribute(this.col,3));g.computeBoundingSphere();return new T.Mesh(g,material)}
}
function build(k,level){const batch=new Batch(),roads=cells.get(k)||[],polys=cache.get(k)||[],min=level===0?16:level===1?7:level===2?2:0
 for(const [type,h,p] of polys)if(type!==3)batch.polygon(p,type===4?.05:.02,type===4?'#83c8de':'#acd49b')
 for(const [type,,p] of roads){if(type===2&&level<2)continue
  for(let i=1;i<p.length;i++){
   const a=p[i-1],b=p[i],w=type===6?5:type===0?8:type===1?6:3.8
   if(type===6){batch.line(a,b,w,.06,'#8dcbdc');continue}
   if(level>=2)batch.line(a,b,w+1.4,.22,'#c3c8bd')
   batch.line(a,b,w+min,.26+(2-type)*.03,type===0?'#fff0ba':'#fffef7')
   if(level===3&&type<2&&view.buildings){const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);for(let v=11;v<l-4;v+=24){const side=v%48<24?1:-1;batch.tree(a[0]+dx*v/l+side*dz/l*(w+4),a[1]+dz*v/l-side*dx/l*(w+4),3.7)}}
  }
 }
 if(level===3&&view.buildings)for(const [type,h,p] of polys){if(type===3)batch.block(p,h*.65);if(type===5)for(let i=0;i<p.length;i+=3)batch.tree(...p[i],4)}
 return batch.mesh()
}
function bounds(){const p=[[0,0],[0,view.h],[view.w,0],[view.w,view.h]].map(a=>world(...a));const axis=i=>[Math.floor(Math.min(...p.map(v=>v[i]))/1000),Math.floor(Math.max(...p.map(v=>v[i]))/1000)];return [...axis(0),...axis(1)]}
function update(){const box=bounds(),level=view.scale<.056?0:view.scale<.15?1:view.scale<.45?2:3
 const key=box.join('/')+':'+level+view.buildings;if(key===old)return;old=key
 const [a,b,c,d]=box,wanted=new Set()
 for(let x=a-1;x<=b+1;x++)for(let z=c-1;z<=d+1;z++){
  const k=x+'_'+z;if(!cells.has(k)&&!tiles.has(k))continue;wanted.add(k)
  if(level>=2&&tiles.has(k)&&!cache.has(k)&&!requested.has(k)){
   requested.add(k);fetch('data/tiles/'+k+'.json').then(r=>r.json()).then(data=>{cache.set(k,data);const item=active.get(k);if(item){item.invalid=true;old='';view.dirty=true}}).catch(()=>requested.delete(k))
  }
  const item=active.get(k);if(item&&item.level===level&&item.flag===view.buildings&&!item.invalid)continue
  if(item?.mesh){scene.remove(item.mesh);item.mesh.geometry.dispose()}
  const mesh=renderer?build(k,level):null;if(mesh)scene.add(mesh);active.set(k,{mesh,level,flag:view.buildings})
 }
 for(const [k,{mesh}] of active)if(!wanted.has(k)){if(mesh){scene.remove(mesh);mesh.geometry.dispose()}active.delete(k)}
}
export function drawMap(){if(!view.dirty)return;view.dirty=false;update();const {x,z,w,h,scale:k,tilt:t,angle:a}=view;ctx.clearRect(0,0,w,h)
 if(renderer){const l=70000*Math.sqrt(1-t*t);camera.position.set(x+l*Math.sin(a),70000*t,z+l*Math.cos(a));camera.up.set(-Math.sin(a),0,-Math.cos(a));camera.lookAt(x,0,z);Object.assign(camera,{left:-w/2/k,right:w/2/k,top:h/2/k,bottom:-h/2/k});camera.updateProjectionMatrix();renderer.render(scene,camera)}
 else{ctx.fillStyle='#dedfd1';ctx.fillRect(0,0,w,h);for(const [id] of active)for(const [type,,p] of cells.get(id)||[]){if(type===2&&k<.15)continue;ctx.beginPath();for(const v of p)ctx.lineTo(...project(...v));ctx.lineWidth=Math.max(1,(type===0?15:7)*k);ctx.strokeStyle=type===6?'#83c8de':'white';ctx.stroke()}}
 const occupied=[],seen=new Set();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round'
 function label(text,x,y,size,angle=0,main=false){if(x<50||x>w-50||y<35||y>h-25||seen.has(text)||occupied.some(p=>Math.abs(p[0]-x)<143&&Math.abs(p[1]-y)<54))return
  seen.add(text);occupied.push([x,y]);ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.font=`${main?800:700} ${size}px Manrope`;ctx.lineWidth=main?4:3;ctx.strokeStyle='#fffef3ec';ctx.strokeText(text,0,0);ctx.fillStyle=main?'#3d5c59':'#697777';ctx.fillText(text,0,0);ctx.restore()}
 for(const city of [true,false])for(const [x,z,name,type] of places){if((type==='city')!==city||city&&k>.26||!city&&k<.09)continue;label(name.toUpperCase(),...project(x,z),city?15:13,0,true)}
 if(k>.42)for(const [id] of active)for(const [type,n,p] of cells.get(id)||[]){if(type===6||!streets[n]||seen.has(streets[n])||type===2&&k<1.1)continue
  const [x,y]=project(...p[0]),[u,v]=project(...p.at(-1));if(Math.hypot(x-u,y-v)<90)continue
  label(streets[n].replace('Avenida ','Av. ').replace('Rua ','R. '),(x+u)/2,(y+v)/2,11,Math.atan((y-v)/(x-u)))}
}
