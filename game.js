import {view,world,project,move,zoom,fit,init,drawMap,places,streets,cells,clamp} from './city.js'
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn,esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),fold=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').trim(),pad=n=>String(n).padStart(2,'0'),hm=t=>pad(Math.floor(t/3600)%24)+':'+pad(Math.floor(t/60)%60),km=d=>(d/1000).toFixed(1).replace('.',',')+' km',last=a=>a.at(-1)
const read=(k,d)=>JSON.parse(localStorage.getItem('pp.'+k)||JSON.stringify(d)),write=(k,v)=>{try{localStorage.setItem('pp.'+k,JSON.stringify(v));return true}catch{toast('Armazenamento cheio. Exporte suas linhas.');return false}}
let ctx,network=[],mine=read('lines',[]),selected,filter='all',active=new Set(read('active',[])),clock=8*3600,day=0,mode='sim',speed=5,paused=false,trip=null,edit=null,diary=read('diary',[]),follow=false,timer,hover=null,press=null,renderHits=[],vehicles=[],schedule=[],nextDeparture=0,clockDay=0
const router=new Worker('router.js'),colors={BH:'#2783ef',SUP:'#a555cb',OSM:'#069a7b',SIM:'#db652e'},kinds={BH:'BH · Convencional',SUP:'BH · Suplementar',OSM:'OSM',SIM:'Intermunicipal fictícia',MINE:'Autoral'},days=['Dia útil','Sábado','Domingo']
function tint(l){return l.color||colors[l.kind]||'#d75e24'}
function badge(l){const c=tint(l),v=[1,3,5].map(k=>parseInt(c.slice(k,k+2),16));return `<span class="badge" style="--color:${c};--txt:${v[0]*.3+v[1]*.6+v[2]*.1>148?'#112933':'white'}">${esc(l.num)}</span>`}
const length=l=>last(l.points)[2],summary=l=>`${km(length(l))} · ${l.stops.length} paradas`,origin=l=>l.kind==='OSM'?l.area+' · OSM':kinds[l.kind],all=()=>[...mine,...network]
function toast(msg){$('notice').textContent=msg;$('notice').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('notice').hidden=true,3500)}
function modal(title,html){$('modalTitle').textContent=title;$('modal').innerHTML=html;$('modal').showModal?.();if(!document.querySelector('dialog').open)document.querySelector('dialog').showModal()}
function close(){document.querySelector('dialog').close()}on('close',close)
function pane(id){for(const p of ['trip','editor','catalog'])$(p).hidden=p!==id;$('overlay').style.cursor=id==='editor'?'crosshair':'grab'}
function pick(l,frame=true){selected=l;if(frame)fit(l.points);details();list()}
function filtered(){const q=fold($('query').value),source=$('source').value;return all().filter(l=>(!source||source===l.kind)&&(filter==='all'||(filter==='mine'?l.kind==='MINE':active.has(l.id)))&&(!q||(l.search??=fold([l.num,l.name,l.area,...l.stops.map(s=>s[1])].join(' '))).includes(q)))}
function list(){const rows=filtered();$('count').textContent=rows.length+' itinerários';const el=$('list');el.replaceChildren();let pos=0
 function more(){for(const l of rows.slice(pos,pos+50)){const b=document.createElement('button');b.className='line'+(l===selected?' current':'');b.innerHTML=`${badge(l)}<div class="grow"><strong>${esc(l.name)}</strong><small>${esc(l.area||kinds[l.kind])} · ${km(length(l))} ${l.variant?' · '+esc(l.variant):''}</small></div>${active.has(l.id)?'<i>●</i>':''}`;b.onclick=()=>pick(l);el.append(b)}pos+=50}
 more();el.onscroll=()=>{if(pos<rows.length&&el.scrollTop+el.clientHeight>el.scrollHeight-250)more()};if(!rows.length)el.innerHTML='<p>Nenhum itinerário neste filtro. Crie uma linha ou escolha outra rede.</p>'
}
function setFilter(k){filter=k;document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('selected',b.dataset.filter===k));$('query').value='';$('source').value='';$('list').scrollTop=0;list()}
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>setFilter(b.dataset.filter));$('query').oninput=$('source').onchange=()=>{$('list').scrollTop=0;list()}
on('random',()=>{const r=filtered();if(r.length)pick(r[Math.floor(Math.random()*r.length)])})
function details(){const l=selected;if(!l||trip||edit){$('detail').replaceChildren();return}
 const own=l.kind==='MINE';$('detail').innerHTML=`<div class="row lineHeader">${badge(l)}<h3>${esc(l.name)}</h3>
 <div class="lineTools">
 ${own?'<button id="deleteLine" class="danger">Excluir</button>':''}
 <button id="info" title="Paradas e horários" aria-label="Paradas e horários"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>
 </div></div><p>${esc(origin(l))} · ${summary(l)} ${active.has(l.id)?' · <span id="fleet"></span>':''}</p><div class="actions"><button id="operate" class="yellow">${active.has(l.id)?'Retirar da rede':'Colocar na rua'}</button><button id="ride">Embarcar</button><button id="drive">Dirigir</button><button id="change">${own?'Editar':'Copiar'}</button></div>`
 if(own)on('deleteLine',()=>confirmDelete(l))
 on('info',info);on('operate',()=>{if(active.has(l.id))active.delete(l.id);else active.add(l.id);saveActive();details();list();toast(active.has(l.id)?'Linha em operação. Veja a frota em movimento.':'Linha retirada da operação.')});on('ride',()=>boarding(false));on('drive',()=>boarding(true));on('change',()=>startEditor(l));updateFleet()
}
function updateFleet(){if($('fleet'))$('fleet').textContent=vehicles.filter(v=>v.l===selected).length+' na rua'}
function info(){const l=selected;modal(l.num+' • '+l.name,`<p>${esc(origin(l))} · ${summary(l)}</p><h3>Saídas • ${days[day]}</h3><p>${l.days[day].length?l.days[day].map(hm).join(' · '):'Sem quadro GTFS para este dia. Intervalo simulado: '+(l.gap||12)+' min.'}</p><h3>Paradas ${l.kind==='OSM'||l.kind==='SIM'?'simuladas':''}</h3><p>Selecione uma parada para localizá-la.</p><div id="halts"></div>`);l.stops.forEach(([d,n],i)=>{const b=document.createElement('button');b.className='line';b.textContent=`${i+1}. ${n} • ${km(d)}`;b.onclick=()=>{close();const p=at(l,d);move(p.x,p.z,1.8)};$('halts').append(b)})}
function at(l,d){const p=l.points;let lo=0,hi=p.length-1;while(lo+1<hi){const mid=(lo+hi)>>1;if(p[mid][2]<=d)lo=mid;else hi=mid}const a=p[lo],b=p[hi],u=clamp((d-a[2])/(b[2]-a[2]||1),0,1);return {x:a[0]+(b[0]-a[0])*u,z:a[1]+(b[1]-a[1])*u,angle:Math.atan2(b[1]-a[1],b[0]-a[0])}}
function confirmDelete(l){
 if(!mine.includes(l)||l.kind!=='MINE')return
 modal('Excluir linha autoral?',`<h3>${esc(l.num)} · ${esc(l.name)}</h3><p>A linha será excluída deste perfil e seus ônibus sairão de circulação. O diário de viagens será mantido. Esta ação não pode ser desfeita.</p><div class="actions"><button id="cancelDelete">Cancelar</button><button id="confirmDelete" class="danger">Excluir linha</button></div>`)
 on('cancelDelete',close)
 on('confirmDelete',()=>{
  const remaining=mine.filter(item=>item!==l)
  close()
  if(!write('lines',remaining))return
  mine=remaining
  active.delete(l.id)
  follow=false
  saveActive()
  allActive=all().filter(item=>active.has(item.id))
  pick(filtered()[0]||network[0],false)
  toast(`Linha ${l.num} excluída.`)
 })
}
function saveActive(){write('active',[...active]);rebuild()}
function scheduleFor(l){if(mode==='gtfs'&&['BH','SUP'].includes(l.kind))return l.days[day];const result=[];for(let t=l.first??0;t<86400;t+=(l.gap||12)*60)result.push(t);return result}
function timeline(l){let prev=0;return l.stops.map(([d,n,t],i)=>{const sec=mode==='gtfs'&&['BH','SUP'].includes(l.kind)?t:d/7+i*9;prev=i?Math.max(prev+2,sec):0;return [d,prev]})}
function rebuild(){schedule=[];vehicles=[];nextDeparture=0
 for(const l of all())if(active.has(l.id)){const ts=timeline(l),duration=last(ts)[1];for(const t of scheduleFor(l))for(const start of [t-86400,t])if(start<=86400&&start+duration>=clock)schedule.push({l,start,ts,duration})}
 schedule.sort((a,b)=>a.start-b.start);traffic()
}
function traffic(){while(nextDeparture<schedule.length&&schedule[nextDeparture].start<=clock)vehicles.push(schedule[nextDeparture++]);vehicles=vehicles.filter(v=>clock-v.start<v.duration)
 for(const v of vehicles){const e=clock-v.start;let i=v.i||1;while(i<v.ts.length-1&&v.ts[i][1]<e)i++;v.i=i;const [a,t]=v.ts[i-1],[b,end]=v.ts[i];v.d=a+(b-a)*clamp((e-t-Math.min(7,(end-t)*.2))/Math.max(1,end-t-Math.min(7,(end-t)*.2)),0,1)}
}
function boarding(driver){const l=selected,real=mode==='gtfs'&&['BH','SUP'].includes(l.kind),times=scheduleFor(l),later=times.find(t=>t>=clock)??times[0];modal(driver?'Assumir o volante':'Escolher embarque',`<h3>${esc(l.num+' · '+l.name)}</h3><label>Parada de partida<select id="startAt">${l.stops.slice(0,-1).map((s,i)=>`<option value="${i}">${i+1}. ${esc(s[1])}</option>`).join('')}</select></label><label>Viagem<select id="journey"><option value="now">Agora · extra simulada</option>${times.map(t=>`<option value="${t}" ${real&&t===later?'selected':''}>${hm(t)} · ${real?'GTFS':'Simulado'} • origem</option>`).join('')}</select></label><p>${driver?'A direção segue o itinerário. Acelere, freie e abra as portas a até 18 m da parada.':'O ônibus seguirá o itinerário automaticamente. Escolher uma saída ajusta o relógio da rede.'}</p><button class="yellow" id="go">Iniciar viagem</button>`)
 on('go',()=>{const i=+$('startAt').value,ts=timeline(l),when=$('journey').value;close();if(when!=='now'){clock=(+when+ts[i][1])%86400;rebuild()}
  trip={l,driver,i:i+1,d:ts[i][0],start:ts[i][0],ts,elapsed:0,v:0,doors:false,missed:0,served:0,passengers:7,wait:0};paused=false;speed=driver?1:5;$('speed').value=speed+'×';$('speed').disabled=driver;$('pause').textContent='Ⅱ';follow=true;view.scale=driver?3.9:2.1;showTrip()})
}
const keys=new Set()
function showTrip(){pane('trip');details();const {l,driver}=trip;$('trip').innerHTML=`<div class="row">${badge(l)}<h3>${esc(l.name)}</h3></div><div class="caption">${driver?'Modo motorista':'Modo passageiro'}</div><div class="data"><small>PRÓXIMA PARADA</small><h3 id="next"></h3><b id="meters"></b><progress id="progress" max="1"></progress><p id="status"></p></div>${driver?'<div class="actions"><button id="brake">↓ Frear</button><button id="gas">↑ Acelerar</button></div><button class="yellow" id="door">Espaço • Abrir portas</button><p>Segure ↑ ou ↓. Pare a até 18 m do ponto. Abra e feche as portas com espaço.</p>':''}<div class="scroll" id="track"></div><div class="actions"><button id="follow">Acompanhar</button><button id="exit">Desembarcar</button></div>`
 on('follow',()=>{follow=true;view.scale=driver?3.9:2.1});on('exit',()=>endTrip(false));if(driver){on('door',doors);for(const [id,k] of [['gas','ArrowUp'],['brake','ArrowDown']]){const b=$(id);b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(k)};b.onlostpointercapture=()=>keys.delete(k)}}refreshTrip()
}
function refreshTrip(){if(!trip)return;const {l,i,v,d,passengers,missed}=trip,s=l.stops[i];if(!s)return;$('next').textContent=s[1];$('meters').textContent=Math.round(s[0]-d)+' m';$('progress').value=d/length(l);$('status').textContent=`${Math.round(v*3.6)} km/h · ${passengers} a bordo · ${missed} perdidas`;if(trip.shown!==i){trip.shown=i;$('track').innerHTML=l.stops.slice(i,i+9).map((s,j)=>`<div class="halt ${j?'':'next'}">${i+j+1} · ${esc(s[1])}</div>`).join('')}}
function endTrip(done){const t=trip,entry={name:t.l.num+' • '+t.l.name,d:Math.round(t.d-t.start),time:Math.round(t.elapsed),served:t.served,missed:t.missed,done,driver:t.driver,date:new Date().toLocaleDateString('pt-BR')};diary.unshift(entry);diary=diary.slice(0,100);write('diary',diary);trip=null;follow=false;keys.clear();pane('catalog');$('speed').disabled=false;pick(t.l,false);modal(done?'Ponto final!':'Fim da viagem',ticket(entry)+'<button id="ok" class="yellow">Voltar ao mapa</button>');on('ok',close)}
function ticket(e){return `<div class="data"><small>${esc(e.date)} · ${e.driver?'MOTORISTA':'PASSAGEIRO'} · ${e.done?'COMPLETA':'PARCIAL'}</small><h3>${esc(e.name)}</h3><b>${km(e.d)}</b><p>${Math.floor(e.time/60)} min ${e.time%60} s · ${e.served} atendidas · ${e.missed} perdidas</p></div>`}
on('diary',()=>modal('Diário de viagens',diary.length?`<p>${diary.length} viagens • ${km(diary.reduce((n,x)=>n+x.d,0))} percorridos</p>`+diary.map(ticket).join(''):'<p>Embarque ou dirija para registrar sua primeira viagem.</p>'))
function served(){const t=trip;t.passengers=clamp(t.passengers+Math.floor(Math.random()*14)-5,0,75);t.served++;t.i++;if(t.i>=t.l.stops.length)endTrip(true)}
function doors(){const t=trip;if(!t?.driver||paused)return;if(t.v>.3)return toast('Pare completamente para abrir as portas.');t.v=0;t.doors=!t.doors;$('door').textContent='Espaço • '+(t.doors?'Fechar':'Abrir')+' portas';if(t.doors){if(Math.abs(t.l.stops[t.i][0]-t.d)<=18)served();else toast('Fora da parada. Feche as portas para seguir.')}}
function simulate(dt){clock+=dt;if(clock>=86400){clock-=86400;rebuild()}traffic();const t=trip;if(!t)return;t.elapsed+=dt;const [target]=t.l.stops[t.i]
 if(t.driver){if(!t.doors){t.v=clamp(t.v+dt*(keys.has('ArrowDown')?-5:keys.has('ArrowUp')?2.6:-.42),0,20);t.d+=t.v*dt;if(t.d>=last(t.l.stops)[0]){t.d=last(t.l.stops)[0];t.v=0}if(t.d>target+18){t.missed++;t.i++}}}
 else if(t.wait>0){t.wait-=dt;t.v=0}
 else{const remain=target-t.d,ideal=clamp((target-t.ts[t.i-1][0])/Math.max(1,t.ts[t.i][1]-t.ts[t.i-1][1]-9),3,16);t.v=Math.min(t.v+dt*2.4,ideal,Math.sqrt(Math.max(0,remain)*5));t.d+=t.v*dt;if(target-t.d<.2){t.d=target;t.v=0;t.wait=7;served()}}
}
let seq=0,via=false
const baseTip='Clique no mapa para adicionar paradas. Use passagens para escolher as ruas. Arraste um marcador para movê-lo.'
function startEditor(l){const own=l?.kind==='MINE';edit={id:own?l.id:'custom-'+crypto.randomUUID(),anchors:[],history:[],redo:[],line:null};follow=false;pane('editor');details();$('editTitle').textContent=own?'Editar linha':'Nova linha';$('number').value=own?l.num:l?l.num.slice(0,7)+'X':'';$('name').value=l?.name||'';$('color').value=own?l.color:'#e9512b';$('first').value=hm(l?.first??18000);$('gap').value=l?.gap||12;$('free').checked=false;setTool(false)
 if(l)edit.anchors=own?structuredClone(l.anchors):l.stops.map(([d,name])=>{const p=at(l,d);return {xy:[p.x,p.z],name,stop:true,free:false}})
 $('tip').textContent=baseTip;updateEditor();if(l&&!own)toast('Cópia pelas paradas. A rota será recalculada nas vias do mapa.')
}
function setTool(v){via=v;$('viaTool').classList.toggle('selected',v);$('stopTool').classList.toggle('selected',!v)}
function change(fn){edit.history.push(structuredClone(edit.anchors));if(edit.history.length>60)edit.history.shift();edit.redo=[];fn(edit.anchors);updateEditor()}
function undo(redo=false){if(!edit)return;const src=redo?edit.redo:edit.history;if(!src.length)return;(redo?edit.history:edit.redo).push(edit.anchors);edit.anchors=src.pop();updateEditor()}
function updateEditor(){const a=edit.anchors;edit.line=null;$('finish').disabled=true;$('summary').textContent='Calculando…';$('undo').disabled=!edit.history.length;$('loop').disabled=$('reverse').disabled=a.length<2;$('tip').textContent=baseTip;router.postMessage({id:++seq,anchors:a});renderAnchors()}
function renderAnchors(){const list=$('anchors'),top=list.scrollTop;list.replaceChildren();edit.anchors.forEach((a,i)=>{
 const row=document.createElement('div');row.className='row';row.innerHTML=`<button title="Localizar no mapa">${a.stop?'●':'◇'} ${i+1}</button><input maxlength="80" placeholder="${a.stop?'Nome da parada':'Passagem'}" ${a.stop?'':'disabled'}><button title="Inserir aqui no próximo clique">＋</button><button title="Remover">×</button>`
 const [loc,field,insert,del]=row.children;loc.onclick=()=>move(...a.xy,2);field.value=a.name||'';field.oninput=()=>{a.name=field.value;if(edit.line)edit.line.stops[edit.anchors.slice(0,i).filter(x=>x.stop).length][1]=a.name||'Parada '+(i+1)};insert.onclick=()=>{edit.insert=i;toast('Clique para inserir antes do ponto '+(i+1))};del.onclick=()=>change(arr=>arr.splice(i,1));list.append(row)
 });list.scrollTop=top}
router.onmessage=({data:{id,segments,error}})=>{if(!edit||id!==seq)return
 if(error){$('tip').textContent=error;$('summary').textContent='Revise o traçado';return}
 let points=[],stops=[],d=0;segments.forEach(({points:p,street},i)=>{const a=edit.anchors[i];a.xy=last(p);for(const v of p){const delta=points.length?Math.hypot(v[0]-last(points)[0],v[1]-last(points)[1]):0;if(points.length&&delta<.1)continue;d+=delta;points.push([...v,d])}
  if(a.stop){a.name||=streets[street]||'Parada '+(stops.length+1);stops.push([d,a.name,Math.round(d/7)+9*stops.length])}
 });edit.line={points,stops,color:$('color').value,kind:'MINE'};$('summary').textContent=`${km(d)} · ${stops.length} paradas · ~${Math.ceil(d/420+stops.length*.15)} min`;const valid=stops.length>=2&&edit.anchors[0].stop&&last(edit.anchors).stop&&stops.every((s,i)=>!i||s[0]-stops[i-1][0]>10);$('finish').disabled=!valid;if(!valid&&segments.length>=2)$('tip').textContent='Comece e termine com paradas, separadas por mais de 10 metros.';renderAnchors()}
function add(xy){if(edit.anchors.length>=250)return toast('Limite de 250 pontos por linha.');const pos=edit.insert??edit.anchors.length;delete edit.insert;change(a=>a.splice(pos,0,{xy,free:$('free').checked,stop:!via||!a.length,name:''}));$('anchors').scrollTop=$('anchors').scrollHeight}
on('create',()=>startEditor());on('stopTool',()=>setTool(false));on('viaTool',()=>setTool(true));on('undo',()=>undo());on('reverse',()=>change(a=>a.reverse()));on('loop',()=>change(a=>a.push(structuredClone(a[0]))));$('color').oninput=()=>{if(edit.line)edit.line.color=$('color').value}
on('discard',()=>{if(edit.anchors.length&&!confirm('Descartar as alterações desta linha?'))return;edit=null;pane('catalog');details()})
on('finish',()=>{const num=$('number').value.trim(),name=$('name').value.trim(),gap=+$('gap').value,first=$('first').value;if(!num||!name||!first||gap<2||gap>180||!Number.isInteger(gap))return toast('Informe número, nome, horário e intervalo inteiro de 2 a 180 minutos.')
 const line={...edit.line,num,name,gap,first:+first.slice(0,2)*3600+(+first.slice(-2))*60,id:edit.id,anchors:edit.anchors,days:[[],[],[]]};const updated=[line,...mine.filter(l=>l.id!==line.id)];if(!write('lines',updated))return;mine=updated;active.add(line.id);saveActive();edit=null;pane('catalog');setFilter('mine');pick(line);toast('Linha salva! Os ônibus já estão em operação.')})
on('save',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,lines:mine.map(({search,...l})=>l)})],{type:'application/json'}));a.download='Proxima-Parada-linhas.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)})
on('load',()=>$('file').click());$('file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return
 try{if(file.size>5000000)throw Error();const data=JSON.parse(await file.text());if(data.version!==1||!Array.isArray(data.lines)||!data.lines.length)throw Error()
 const valid=p=>Array.isArray(p)&&p.length>=2&&p.slice(0,2).every(v=>Number.isFinite(v)&&Math.abs(v)<50000)
 const add=data.lines.map(l=>{if(typeof l.name!=='string'||typeof l.num!=='string'||!/^#[0-9a-f]{6}$/i.test(l.color)||!Number.isInteger(l.gap)||l.gap<2||l.gap>180||!Number.isFinite(l.first)||l.first<0||l.first>=86400||l.points.length<2||l.stops.length<2||!l.points.every((p,i)=>valid(p)&&Number.isFinite(p[2])&&(!i?p[2]===0:p[2]>l.points[i-1][2]))||!l.stops.every((s,i)=>Array.isArray(s)&&typeof s[1]==='string'&&Number.isFinite(s[0])&&s[0]<=length(l)&&(!i?s[0]===0:s[0]>l.stops[i-1][0]))||!l.anchors.every(a=>valid(a.xy)&&typeof a.name==='string'&&typeof a.stop==='boolean'))throw Error();return {...l,kind:'MINE',id:'custom-'+crypto.randomUUID(),search:null,variant:'',area:'',days:[[],[],[]]}})
 if(write('lines',[...add,...mine])){mine.unshift(...add);setFilter('mine');pick(add[0]);toast(add.length+' linha(s) importada(s).')}}catch{toast('Arquivo inválido. Use o JSON exportado pelo jogo (até 5 MB).')}}
on('clock',()=>{if(trip)return toast('Termine a viagem para mudar o relógio.');modal('Relógio da rede',`<label>Horário<input type="time" id="time" value="${hm(clock)}"></label><label>Dia de serviço<select id="day">${days.map((d,i)=>`<option ${day===i?'selected':''}>${d}</option>`).join('')}</select></label><label>Partidas<select id="mode"><option value="sim">Simuladas · intervalos fixos</option><option value="gtfs">Quadro GTFS · BH e suplementar</option></select></label><p>O dia escolhido se repete. O GTFS é uma referência de março de 2026, sem feriados ou posições ao vivo. Demais redes usam partidas simuladas.</p><button id="apply" class="yellow">Aplicar</button>`);$('mode').value=mode;on('apply',()=>{if(!$('time').value)return;const [h,m]=$('time').value.split(':');clock=h*3600+m*60;day=$('day').selectedIndex;mode=$('mode').value;close();rebuild();toast(days[day]+' • '+(mode==='sim'?'Simulação':'GTFS'))})})
on('pause',()=>{paused=!paused;$('pause').textContent=paused?'▶':'Ⅱ'});$('speed').onchange=e=>speed=parseInt(e.target.value)
on('help',()=>modal('Como jogar',`<h3>01 · Desenhe sua linha</h3><p>Use “Nova linha” e clique nas ruas. Adicione paradas ou passagens, arraste os marcadores e use + para inserir antes de um ponto. Ctrl+Z desfaz, Ctrl+Y refaz. A rota considera mãos únicas, mas pode ignorar restrições de conversão. Use traçado livre em trechos especiais.</p><h3>02 · Coloque a frota na rua</h3><p>Salve para operar automaticamente. Também é possível ativar várias linhas do catálogo. Clique no relógio para mudar o horário. Use ••• para ver as partidas e localizar pontos. Exporte suas criações regularmente.</p><h3>03 · Viaje</h3><p>Clique no ônibus para acompanhá-lo, ou selecione Embarcar ou Dirigir. No volante, use ↑ para acelerar, ↓ para frear e espaço para atender as paradas. A direção é guiada. Use a roda do mouse para aproximar, arraste o mapa para explorar e pressione F11 para tela cheia.</p>`))
on('about',()=>modal('Dados e créditos',`<p>Próxima Parada 0.1 · jogo independente. Dados locais, sem rastreamento de veículos reais. Não use para planejar deslocamentos reais.</p><p>Vias, prédios, áreas e relações de ônibus: © <a href="https://openstreetmap.org/copyright" target="_blank" rel="noreferrer">colaboradores do OpenStreetMap</a> (ODbL), recorte Geofabrik de dezembro de 2026. Alturas aproximadas. Paradas regionais simuladas. M110–M124 são criações fictícias.</p><p>BH e suplementar: GTFS SUMOB / Bus2, versão de 25/03/2026, cópia em Geovana28/bh-transit-ai. Agrupamento por traçado. Não inclui todas as linhas da RMBH.</p><p>Three.js · MIT / Manrope · OFL. Progresso salvo neste perfil.</p>`))
on('in',()=>zoom(1.4));on('out',()=>zoom(1/1.4));on('left',()=>rotate(-.35));on('right',()=>rotate(.35));on('north',()=>rotate(-view.angle));function rotate(a){view.angle+=a;view.dirty=true;$('north').firstChild.style.transform=`rotate(${view.angle}rad)`}
on('iso',()=>{view.buildings=!view.buildings;view.tilt=view.buildings?.69:.99999;view.dirty=true;$('iso').textContent=view.buildings?'2D':'3D'})
on('frame',()=>{follow=false;const p=edit?edit.line?.points:selected?.points;if(p?.length)fit(p);else move(0,0,1)})
const geo=$('geo');geo.oninput=()=>{const q=fold(geo.value),res=$('results');res.replaceChildren();res.hidden=!q;if(!q)return;const hits=places.filter(p=>fold(p[2]).includes(q)).sort((a,b)=>a[2].length-b[2].length).slice(0,6)
 const found=new Set();if(q.length>=3)for(const roads of cells.values()){if(found.size===5)break;for(const [,n,p] of roads)if(!found.has(n)&&fold(streets[n]).includes(q)){found.add(n);hits.push([...p[0],streets[n]]);break}}
 for(const [x,z,name] of hits){const b=document.createElement('button');b.textContent=name;b.onclick=()=>{move(x,z,1.1);follow=false;geo.value='';res.hidden=true};res.append(b)}if(!hits.length)res.textContent='Nenhum lugar encontrado.'}
geo.onkeydown=e=>{if(e.key==='Enter')$('results').firstElementChild?.click();if(e.key==='Escape')$('results').hidden=true}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#geobox'))$('results').hidden=true})
document.addEventListener('keydown',e=>{if(e.target.matches('input,select,textarea')||document.querySelector('dialog').open)return
 if(e.ctrlKey&&edit&&['z','y'].includes(e.key)){e.preventDefault();undo(e.key==='y');return}
 if(['ArrowUp','ArrowDown','Space'].includes(e.code)){e.preventDefault();keys.add(e.code);if(!e.repeat&&e.code==='Space')trip?.driver?doors():$('pause').click()}})
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear())
const map=$('overlay'),cursor=e=>[e.clientX-map.getBoundingClientRect().left,e.clientY-map.getBoundingClientRect().top]
map.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(-e.deltaY*.0016,-.65,.65)),...cursor(e))}
function hit(p){return renderHits.slice().reverse().find(h=>Math.hypot(h.x-p[0],h.y-p[1])<h.r)}
map.onpointerdown=e=>{const p=cursor(e);press={p,last:p,hit:hit(p),moved:false};map.setPointerCapture(e.pointerId)}
map.onpointermove=e=>{const p=cursor(e);hover=p;if(!press)return;if(Math.hypot(p[0]-press.p[0],p[1]-press.p[1])>4)press.moved=true
 if(press.moved&&press.hit?.anchor===undefined){follow=false;const a=world(...press.last),b=world(...p);move(view.x+a[0]-b[0],view.z+a[1]-b[1]);press.last=p}}
map.onpointercancel=()=>press=null;map.onpointerleave=()=>hover=null
map.onpointerup=e=>{if(!press)return;const {moved,hit:h}=press,p=cursor(e);press=null
 if(edit){if(moved&&h?.anchor!==undefined)change(a=>{a[h.anchor].xy=world(...p);a[h.anchor].name='';a[h.anchor].free=$('free').checked});else if(!moved)add(world(...p));return}
 if(!moved&&h?.bus&&!trip){pick(h.bus.l,false);follow=h.bus;view.scale=Math.max(view.scale,1.35);toast('Acompanhando '+h.bus.l.num+' · arraste para soltar')}
}
function circle(x,y,r,border,fill,w=2){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();if(w){ctx.lineWidth=w;ctx.strokeStyle=border;ctx.stroke()}}
function tag(text,x,y,bg='#102b36',fg='#fff'){ctx.font='800 12px Manrope';const w=ctx.measureText(text).width+19;ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(x-w/2,y-12,w,24,7);ctx.fill();ctx.fillStyle=fg;ctx.fillText(text,x,y+.5)}
function trace(l,focus){if(!l?.points?.length)return;const c=tint(l),w=focus?clamp(4+view.scale*2,4,10):2.6;ctx.beginPath();for(const [x,z] of l.points)ctx.lineTo(...project(x,z));ctx.globalAlpha=focus?.97:.5;ctx.lineWidth=w+3;ctx.strokeStyle='#fffefa';ctx.stroke();ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke();ctx.globalAlpha=1
 if(focus&&!edit){const hop=Math.max(1,Math.floor(19/view.scale/(length(l)/l.stops.length)));l.stops.forEach(([d],i)=>{if(i%hop&&i!==l.stops.length-1)return;const p=at(l,d),[x,y]=project(p.x,p.z);if(x<0||x>view.w||y<0||y>view.h)return;circle(x,y,i===0||i===l.stops.length-1?7:4.5,c,'white',2.5)})}
}
function bus(v,player=false){const p=at(v.l,v.d),[x,y]=project(p.x,p.z);if(x<-60||x>view.w+60||y<-60||y>view.h+60)return
 const c=tint(v.l),a=p.angle+view.angle,cs=Math.cos(a),sn=Math.sin(a),s=clamp(view.scale*(player?1.7:1.3),player?3.8:1.65,9),t=view.tilt
 renderHits.push({x,y:y-3,r:Math.max(s*6,13),bus:v});if(view.scale<.14&&!player){circle(x,y,4,'white',c);return}
 const vector=(f,b,h)=>[x+s*(f*cs-b*sn),y+s*((f*sn+b*cs)*t-h*Math.sqrt(1-t*t))]
 function face(col,...pts){ctx.beginPath();for(const point of pts)ctx.lineTo(...vector(...point));ctx.closePath();ctx.fillStyle=col;ctx.fill();if(col===c){ctx.strokeStyle='#112938';ctx.lineWidth=1;ctx.stroke()}}
 const side=cs>0?1.55:-1.55,end=sn>0?6:-6
 face('#122f4050',[-6,-2,0],[6,-2,0],[6,2,0],[-6,2,0]);face(c,[-6,side,.45],[6,side,.45],[6,side,3.8],[-6,side,3.8]);face(c,[end,side,.45],[end,-side,.45],[end,-side,3.8],[end,side,3.8]);face('#142f3e',[end,side*.9,1.5],[end,-side*.9,1.5],[end,-side*.9,3.4],[end,side*.9,3.4]);for(let j=-5.7;j<5.5;j+=2)face('#153a4c',[j,side,1.8],[j+1.7,side,1.8],[j+1.7,side,3.43],[j,side,3.43]);for(const j of [-3.8,3.8])circle(...vector(j,side,.7),s*.61,'#172932','#172932',0)
 face(c,[-6,-1.55,3.8],[6,-1.55,3.8],[6,1.55,3.8],[-6,1.55,3.8]);face('#fff9e6',[-5.8,-1.25,3.8],[4.6,-1.25,3.8],[4.6,1.25,3.8],[-5.8,1.25,3.8]);face('#a7bfc2',[-3,-.78,3.82],[0,-.78,3.82],[0,.78,3.82],[-3,.78,3.82]);face('#142e38',[4.8,-1.25,3.8],[5.8,-1.25,3.8],[5.8,1.25,3.8],[4.8,1.25,3.8]);if(player||v===follow||v.l===selected&&view.scale>.65)tag(v.l.num,x,y-21-s*5,player?'#ffce48':'#102b36',player?'#102b36':'white')
}
function paint(){const {w,h}=view;ctx.clearRect(0,0,w,h);ctx.lineCap=ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle';renderHits=[]
 if(!edit&&!trip)for(const l of allActive)if(l!==selected)trace(l,false)
 trace(edit?edit.line:selected,true)
 if(edit){edit.anchors.forEach((a,i)=>{const [x,y]=press?.moved&&press.hit?.anchor===i?hover||press.p:project(...a.xy);circle(x,y,a.stop?12:8,'white',a.stop?'#102c36':'#f19628',2);ctx.fillStyle='#fff';ctx.font='800 11px Manrope';ctx.fillText(i+1,x,y);renderHits.push({x,y,r:14,anchor:i})});if(hover&&!press){circle(...hover,6,'#132b36','#ffce48');if(edit.insert!=null)tag('Inserir',hover[0],hover[1]-26)}}
 else{for(const v of vehicles)if(v!==follow&&v.l!==selected)bus(v);for(const v of vehicles)if(v!==follow&&v.l===selected)bus(v);if(follow&&follow!==true)bus(follow);if(trip){const target=at(trip.l,trip.l.stops[trip.i][0]);const [x,y]=project(target.x,target.z);circle(x,y,10,'#112b35','#ffce48',3);tag('Parada',x,y-27);bus(trip,true)}}
}
let lastTime=performance.now(),lastHud=0,allActive=[]
function frame(now){requestAnimationFrame(frame);if(now-lastTime<30)return;const dt=Math.min(.15,(now-lastTime)/1000);lastTime=now
 if(!paused&&!document.querySelector('dialog').open&&!document.hidden){let t=dt*speed;while(t>.00001){const step=Math.min(.1,t);simulate(step);t-=step}}
 if(follow){if(follow!==true&&!vehicles.includes(follow))follow=false;const v=follow===true?trip:follow;if(v){const p=at(v.l,v.d);move(p.x,p.z)}}
 if(view.dirty){drawMap();const d=[10,20,50,100,200,500,1000,2000,5000].find(d=>d*view.scale>42);$('scale').textContent=d>=1000?km(d):d+' m';$('scale').style.display='inline-block';$('scale').style.width=Math.max(52,d*view.scale)+'px'}
 paint();if(now-lastHud>180){lastHud=now;$('clock').textContent=hm(clock);refreshTrip();updateFleet();allActive=all().filter(l=>active.has(l.id))}}
async function boot(){const [c,lines,regional]=await Promise.all([init(),...['lines','region'].map(f=>fetch('data/'+f+'.json').then(r=>r.json()))]);ctx=c;network=[...lines,...regional];network.sort((a,b)=>a.num.localeCompare(b.num,'pt-BR',{numeric:true}));const chosen=network.find(l=>l.num==='SC02A');network.splice(network.indexOf(chosen),1);network.unshift(chosen)
 if(!localStorage.getItem('pp.active'))for(const n of ['SC02A','SC04A','SC01A','5106'])active.add(network.find(l=>l.num===n).id)
 rebuild();pick(chosen,false);rotate(0);await document.fonts.ready;drawMap();$('loading').hidden=true;requestAnimationFrame(frame)
}
boot().catch(e=>{console.error(e);$('loading').querySelector('span').textContent='Não foi possível abrir o mapa. '+e.message})
