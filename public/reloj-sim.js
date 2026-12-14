// Reloj operativo único de la simulación (Producción, Mantenimiento y Almacén):
// ahora = hora real de Lima + desfase. El desfase nace de la fecha simulada y crece con la velocidad (1x, 60x, 600x).
// Solo avanza: nunca vuelve atrás (las fechas de la simulación no retroceden).
const VELOCIDADES=[1,60,600];
let clave=null,estado={offset:0,v:1,t0:Date.now()};
const limaMin=()=>{
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
  return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour==='24'?'00':p.hour}:${p.minute}:${p.second}Z`)/60000;
};
const guardar=()=>{try{if(clave)sessionStorage.setItem(clave,JSON.stringify(estado));}catch{}};
const simMin=()=>limaMin()+estado.offset+(estado.v-1)*(Date.now()-estado.t0)/60000;
export const iso=m=>new Date(Math.floor(m)*60000+Math.round((m%1)*60)*1000).toISOString().slice(0,19);
// Inicia el reloj de la sesión. fecha: fecha simulada guardada (o null = hoy real).
export function configurarReloj(sesionId,fecha){
  clave='gloria_reloj_sim_'+sesionId;
  let g=null;try{g=JSON.parse(sessionStorage.getItem(clave)||'null');}catch{}
  estado=g&&Number.isFinite(g.offset)&&VELOCIDADES.includes(g.v)?g:{offset:0,v:1,t0:Date.now()};
  if(fecha)alinearFecha(fecha);else guardar();
}
// Minutos y texto 'YYYY-MM-DDTHH:MM:SS' (hora de Lima de la simulación).
export const ahoraSimMin=()=>simMin();
export const ahoraSim=()=>iso(simMin());
export const velocidad=()=>estado.v;
export function setVelocidad(v){
  if(!VELOCIDADES.includes(Number(v)))return estado.v;
  const m=simMin();estado={offset:m-limaMin(),v:Number(v),t0:Date.now()};guardar();return estado.v;
}
// La fecha simulada se adelantó a mano: el reloj salta a ese día conservando la hora.
export function alinearFecha(fecha){
  const actual=ahoraSim().slice(0,10);
  if(!fecha||fecha<=actual){guardar();return;}
  const dias=Math.round((Date.parse(fecha+'T12:00:00Z')-Date.parse(actual+'T12:00:00Z'))/864e5);
  estado.offset+=dias*1440;guardar();
}
export const VELOCIDADES_SIM=VELOCIDADES;
