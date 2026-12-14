// Mapa de acopio: 4 centros de acopio (CAL), Planta Huachipa y las cisternas avanzando según el reloj de la simulación.
// Las rutas CAL → planta se piden a Google una sola vez por navegador y se guardan (ahorra cupo).
import {cargarGoogle} from './mapas.js?v=3';
import {decodificar} from './tms-modelo.js?v=1';
import {CALS,PLANTA_HUACHIPA,estadoCisterna,CENTRO_MAPA} from './abas-modelo.js?v=2';

let M=null;
const CLAVE_RUTAS='gloria_rutas_cal_v1';
const pin=(txt,fondo)=>{const d=document.createElement('div');d.className='tms-pin';d.style.background=fondo;d.textContent=txt;return d;};
const rutasGuardadas=()=>{try{return JSON.parse(localStorage.getItem(CLAVE_RUTAS)||'{}');}catch{return {};}};
async function rutaCal(clave,cal){
  const g=rutasGuardadas();if(g[cal.id])return g[cal.id];
  try{
    const r=await fetch('https://routes.googleapis.com/directions/v2:computeRoutes',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':clave,'X-Goog-FieldMask':'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline'},
      body:JSON.stringify({origin:{location:{latLng:{latitude:cal.lat,longitude:cal.lng}}},destination:{location:{latLng:{latitude:PLANTA_HUACHIPA.lat,longitude:PLANTA_HUACHIPA.lng}}},travelMode:'DRIVE',routingPreference:'TRAFFIC_UNAWARE',regionCode:'PE'})});
    const j=await r.json();const poli=j.routes?.[0]?.polyline?.encodedPolyline;if(!poli)throw Error();
    g[cal.id]=decodificar(poli);try{localStorage.setItem(CLAVE_RUTAS,JSON.stringify(g));}catch{}return g[cal.id];
  }catch{return [[cal.lat,cal.lng],[PLANTA_HUACHIPA.lat,PLANTA_HUACHIPA.lng]];}
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function puntoEn(pts,f){
  const seg=pts.slice(1).map((p,i)=>dist(pts[i],p)),tot=seg.reduce((s,x)=>s+x,0)||1;let d=Math.max(0,Math.min(1,f))*tot;
  for(let i=0;i<seg.length;i++){if(d<=seg[i]){const a=pts[i],b=pts[i+1],k=seg[i]?d/seg[i]:0;return {lat:a[0]+(b[0]-a[0])*k,lng:a[1]+(b[1]-a[1])*k};}d-=seg[i];}
  const u=pts.at(-1);return {lat:u[0],lng:u[1]};
}
export async function montarMapaAbas(host,clave){
  if(!host)return false;
  if(M){if(M.wrap.parentElement!==host)host.appendChild(M.wrap);return true;}
  const wrap=document.createElement('div');wrap.className='tms-mapa';host.appendChild(wrap);M={wrap,rutas:{},marcas:new Map()};
  try{
    const maps=await cargarGoogle(clave);
    const [{Map,Polyline},{AdvancedMarkerElement},{LatLngBounds}]=await Promise.all([maps.importLibrary('maps'),maps.importLibrary('marker'),maps.importLibrary('core')]);
    M.Marker=AdvancedMarkerElement;
    M.mapa=new Map(wrap,{center:{lat:CENTRO_MAPA.lat,lng:CENTRO_MAPA.lng},zoom:CENTRO_MAPA.zoom,mapId:'DEMO_MAP_ID',streetViewControl:false,mapTypeControl:false,fullscreenControl:true});
    M.lineas={};
    new AdvancedMarkerElement({map:M.mapa,position:PLANTA_HUACHIPA,title:PLANTA_HUACHIPA.nombre,content:pin('🏭 Planta Huachipa · destino (silos MP-*)','#1f2937'),zIndex:30});
    for(const c of CALS){
      new AdvancedMarkerElement({map:M.mapa,position:{lat:c.lat,lng:c.lng},title:`${c.nombre} · ${c.dir}`,content:pin(`🥛 ${c.nombre.replace(' / ',' · ')}`,'#0f766e')});
      M.rutas[c.id]=await rutaCal(clave,c);
      M.lineas[c.id]=new Polyline({map:M.mapa,path:M.rutas[c.id].map(([lat,lng])=>({lat,lng})),strokeColor:'#0f766e',strokeOpacity:0.3,strokeWeight:3});
    }
  }catch(e){wrap.innerHTML=`<div class="notice error">${e.message}</div>`;return false;}
  return true;
}
// Mueve cada cisterna según su fase: en el CAL (llenado), por la ruta (tránsito) o en plataforma.
export function moverCisternas(cisternas,ahora){
  if(!M?.mapa)return;
  const vivos=new Set();
  for(const c of cisternas){
    const e=estadoCisterna({...c,cal:c.cal_id||c.cal},ahora);if(!e||['RECIBIDA','RECHAZADA'].includes(e.estado))continue;
    const ruta=M.rutas[e.cal.id];if(!ruta)continue;vivos.add(c.id);
    const pos=e.estado==='LLENADO'?{lat:e.cal.lat,lng:e.cal.lng}:e.estado==='TRANSITO'?puntoEn(ruta,e.pct_fase/100):PLANTA_HUACHIPA;
    let m=M.marcas.get(c.id);if(!m){m=new M.Marker({map:M.mapa,position:pos,title:c.id,content:pin('🚛','#2563eb'),zIndex:40});M.marcas.set(c.id,m);}
    m.position=pos;m.content.textContent=`🚛 ${c.id} · ${e.estado==='TRANSITO'?e.pct_fase+' %':e.texto}`;m.content.style.background=e.estado==='EN_CALIDAD'?'#d97706':e.estado==='DESCARGANDO'?'#16a34a':'#2563eb';
  }
  for(const [id,m] of M.marcas)if(!vivos.has(id)){m.map=null;M.marcas.delete(id);}
  // La ruta de las cisternas en curso se resalta; las demás quedan tenues.
  const activas=new Set(cisternas.map(c=>{const e=estadoCisterna({...c,cal:c.cal_id||c.cal},ahora);return e&&!['RECIBIDA','RECHAZADA'].includes(e.estado)?e.cal.id:null;}).filter(Boolean));
  for(const [id,l] of Object.entries(M.lineas||{}))l.setOptions(activas.has(id)?{strokeColor:'#2563eb',strokeOpacity:0.95,strokeWeight:6,zIndex:5}:{strokeColor:'#0f766e',strokeOpacity:0.3,strokeWeight:3,zIndex:1});
}
