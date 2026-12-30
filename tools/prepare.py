import json,math,re,pathlib,collections,array,heapq
from osm import dump,out
names,roads,labels=json.loads((out/'roads.json').read_text());nodes={};adj=[];coords=[];edges=[]
def node(a):
 key=tuple(a)
 if key not in nodes:
  nodes[key]=len(adj);adj.append([]);coords.append(key)
 return nodes[key]
for kind,n,p,d in roads:
 if kind==6 or d==2:continue
 for a,b in zip(p,p[1:]):
  if a==b:continue
  i=node(a);j=node(b);length=math.dist(a,b)
  if d!=-1:adj[i].append((j,length))
  if d!=1:adj[j].append((i,length))
  edges.extend([i,j,n,d,kind])
with open(out/'graph.bin','wb') as f:
 array.array('i',[len(coords)]).tofile(f);array.array('i',(i for p in coords for i in p)).tofile(f);array.array('i',edges).tofile(f)
print(len(coords),len(edges)//5)
def path(a,b):
 prev={a:None};g={a:0};q=[(0,a)]
 while q:
  s,v=heapq.heappop(q)
  if v==b:
   result=[]
   while v!=None:result.append(coords[v]);v=prev[v]
   return result[::-1]
  for u,w in adj[v]:
   t=g[v]+w
   if t<g.get(u,1e9):prev[u]=v;g[u]=t;heapq.heappush(q,(t+math.dist(coords[u],coords[b]),u))
def make(num,name,kind,pts,id,area):
 dist=0;points=[];stops=[]
 for a,b in zip(pts,pts[1:]):
  if a==b:continue
  points.append([*a,round(dist)])
  if not stops or dist-stops[-1][0]>450:stops.append([round(dist),'Parada '+str(len(stops)+1),round(dist/6)])
  dist+=math.dist(a,b)
 if dist<1200:return
 points.append([*pts[-1],round(dist)]);stops.append([round(dist),'Ponto final',round(dist/6)])
 if len(stops)>2 and dist-stops[-2][0]<75:stops.pop(-2)
 stops[0][1]='Ponto inicial';return dict(num=num,name=name,kind=kind,id=id,area=area,points=points,stops=stops,days=[[],[],[]],variant='')
raw,ways=json.loads((out/'routes.json').read_text());routes=[]
for rid,num,name,net,ids in raw:
 if not num or not net.startswith('BR:') or 'Horizonte' in net or len(ids)<4 or any(str(i) not in ways for i in ids):continue
 ways2=[ways[str(i)] for i in ids];pts=ways2[0][:];gap=0
 if min(math.dist(pts[0],k) for k in ways2[1])<min(math.dist(pts[-1],k) for k in ways2[1]):pts.reverse()
 for way in ways2[1:]:
  if math.dist(pts[-1],way[0])>math.dist(pts[-1],way[-1]):way=way[::-1]
  skip=math.dist(pts[-1],way[0]);gap+=skip
  if skip>120:gap=1e9;break
  pts+=way
 if gap>250:continue
 route=make(num,re.sub('^.*? - ','',name),'OSM',pts,'osm'+str(rid),net.split(':')[-1]);
 if route:routes.append(route)
print(collections.Counter(r['area'] for r in routes))
for a,b in [('Belo Horizonte','Contagem'),('Contagem','Betim'),('Belo Horizonte','Sabará'),('Belo Horizonte','Nova Lima'),('Belo Horizonte','Santa Luzia'),('Belo Horizonte','Ribeirão das Neves'),('Belo Horizonte','Ibirité'),('Belo Horizonte','Vespasiano')]:
 def loc(city):
  p=next(s[:2] for s in labels if s[2]==city and s[3]=='city');return min((i for i in range(len(coords)) if adj[i]),key=lambda i:math.dist(coords[i],p))
 x,y=loc(a),loc(b);n='M'+str(100+len(routes));print(n,a,b)
 for u,v,o,d in [(x,y,a,b),(y,x,b,a)]:
  pts=path(u,v)
  if pts:
   r=make(n,o+' → '+d,'SIM',pts,'demo'+str(len(routes)),o);r['stops'][0][1]=o;r['stops'][-1][1]=d;routes.append(r)
dump('region.json',routes)
dump('index.json',[p.stem for p in (out/'tiles').glob('*.json') if p.stat().st_size>2])
