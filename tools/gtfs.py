import sys,csv,io,zipfile,json,collections,math,pathlib
from itertools import groupby
def xy(x,y):return [round((float(x)+43.94)*104650),round((-19.92-float(y))*110720)]
def seconds(s):
 h,m,s=map(int,s.split(':'));return h*3600+m*60+s
def convert(file,kind):
 z=zipfile.ZipFile(file)
 def rows(f):return csv.DictReader(io.TextIOWrapper(z.open(f+'.txt'),encoding='utf-8-sig'))
 routes={r['route_id']:r for r in rows('routes')}
 stations={s['stop_id']:(s['stop_name'],xy(s['stop_lon'],s['stop_lat'])) for s in rows('stops')}
 days={r['service_id']:0 if r['monday']=='1' else 1 if r['saturday']=='1' else 2 for r in rows('calendar') if r['service_id'].startswith('307')}
 shapes=collections.defaultdict(list)
 for r in rows('shapes'):
  shapes[r['shape_id']].append([*xy(r['shape_pt_lon'],r['shape_pt_lat']),round(float(r['shape_dist_traveled'])*1000)])
 trips={t['trip_id']:t for t in rows('trips') if t['service_id'] in days}
 lines={};sample={};times={}
 for t in trips.values():
  r=routes[t['route_id']];sid=t['shape_id'];id=kind+r['route_id']+'-'+sid
  if not shapes[sid]:continue
  if id not in lines:
   lines[id]=dict(id=id,num=r['route_short_name'],name=r['route_long_name'],variant=t['trip_short_name'],kind=kind,points=shapes[sid],stops=[],days=[[],[],[]]);sample[t['trip_id']]=lines[id]
  times[t['trip_id'].encode()]=lines[id]['days'][days[t['service_id']]]
 keys={k.encode():v for k,v in sample.items()};seen=set()
 for row in z.open('stop_times.txt'):
  tid=row.partition(b',')[0]
  if tid not in times:continue
  if tid not in seen:
   seen.add(tid);times[tid].append(seconds(row.split(b',',3)[2].decode()))
  if tid in keys:
   r=next(csv.reader([row.decode()]));line=keys[tid];name,pos=stations[r[3]]
   last=line['stops'][-1][0] if line['stops'] else 0
   d=round(float(r[8])*1000) if r[8] else min((p for p in line['points'] if p[2]>=last),key=lambda p:math.dist(p[:2],pos),default=line['points'][-1])[2]
   line['stops'].append([min(line['points'][-1][2],max(last,d)),name,seconds(r[1])])
 for l in lines.values():
  if len(l['stops'])<2:continue
  for day in l['days']:day.sort()
  start=l['stops'][0][2]
  for s in l['stops']:s[2]-=start
  yield l
if __name__=='__main__':
 data=[*convert(sys.argv[1],'BH'),*convert(sys.argv[2],'SUP')]
 print(len(data),len(set(l['num'] for l in data)),max(len(l['points']) for l in data))
 print([(l['num'],l['variant'],l['stops'][0],l['stops'][-1],l['points'][-1]) for l in data if l['num']=='SC02A'])
 pathlib.Path('data/lines.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
