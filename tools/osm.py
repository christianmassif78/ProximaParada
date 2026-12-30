"""Convert an OSM PBF clipped to Greater BH. Requires pyosmium. Coordinates in local metres."""
import osmium,sys,json,math,collections,pathlib,re
from gtfs import xy
out=pathlib.Path('data');tiles=collections.defaultdict(list);bus={};used=set();roadnames={};labels=[];lines=[]
def dump(file,data): (out/file).write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False))
def tile(p):return str(p[0]//1000)+'_'+str(p[1]//1000)
class Routes(osmium.SimpleHandler):
 def relation(self,r):
  if r.tags.get('route')!='bus':return
  ids=[m.ref for m in r.members if m.type=='w' and m.role in ('','forward','backward')];used.update(ids);lines.append([r.id,r.tags.get('ref',''),r.tags.get('name',''),r.tags.get('network',''),ids])
class Map(osmium.SimpleHandler):
 def node(self,n):
  if n.tags.get('place') in ('suburb','city','town','neighbourhood') and n.tags.get('name'):labels.append([*xy(n.location.lon,n.location.lat),n.tags.get('name'),n.tags.get('place')])
 def way(self,w):
  t=w.tags;h=t.get('highway','');kind=None
  if h in ('trunk','motorway','primary','secondary','tertiary','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','residential','living_street','unclassified','busway','bus_guideway') or (h=='service' and (w.id in used or t.get('bus')=='yes')):kind=0 if h in ('motorway','trunk','primary','busway') else 1 if h in ('secondary','tertiary') else 2
  elif 'building' in t:kind=3
  elif t.get('natural')=='water' or t.get('waterway')=='riverbank':kind=4
  elif t.get('leisure') in ('park','garden','pitch','playground') or t.get('natural') in ('wood','scrub','grassland') or t.get('landuse') in ('forest','grass','recreation_ground','meadow','village_green','cemetery'):kind=5
  elif t.get('waterway') in ('river','stream','canal'):kind=6
  if kind==None and w.id not in used:return
  p=[xy(n.lon,n.lat) for n in w.nodes if n.location.valid()]
  if len(p)<2:return
  if w.id in used:bus[w.id]=p
  if kind==None:return
  if kind in (3,4,5):
   if p[0]!=p[-1] or len(p)<4:return
   coords=p[:-1];height=0
   if kind==3:
    try:height=int(float(t.get('height','0').split(' ')[0]) or float(t.get('building:levels','0'))*3)
    except ValueError:pass
    if not height:height=7+w.id%(44 if abs(p[0][0])<1700 and abs(p[0][1])<2300 else 8)
   tiles[tile(p[0])].append([kind,min(120,height),coords]);return
  name=t.get('name','');idx=roadnames.setdefault(name,len(roadnames));direction=1 if t.get('oneway') in ('yes','true','1') or t.get('junction')=='roundabout' or h=='motorway' else -1 if t.get('oneway')=='-1' else 0
  if t.get('access') in ('private','no') and t.get('bus') not in ('yes','designated'):direction=2
  a=0
  for i in range(1,len(p)):
   if i==len(p)-1 or tile(p[i])!=tile(p[a]):
    tiles[tile(p[a])].append([kind,idx,p[a:i+1],direction]);a=i
if __name__=='__main__':
 path=sys.argv[1];Routes().apply_file(path);print('relations',len(lines),flush=True);Map().apply_file(path,locations=True,idx='sparse_mem_array');print('tiles',len(tiles),flush=True)
 (out/'tiles').mkdir(exist_ok=True);roads=[]
 for k in list(tiles):
  items=tiles.pop(k);dump('tiles/'+k+'.json',[i for i in items if i[0] in (3,4,5)])
  roads.extend(i for i in items if i[0] not in (3,4,5))
 dump('roads.json',[list(roadnames),roads,labels]);dump('routes.json',[lines,bus]);print(len(roads),len(labels))
