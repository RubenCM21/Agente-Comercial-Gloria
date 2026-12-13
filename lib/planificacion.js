// Planificación de la disponibilidad para el Agente Comercial (venta normal).
// Prioridad de abastecimiento: 1) stock liberado, 2) stock en cuarentena (inspección de Calidad),
// 3) órdenes de producción (OP) programadas, de la más próxima a la más lejana, y 4) una OP nueva de emergencia.
// Todo es relativo a «hoy»: las pruebas dan el mismo resultado cualquier día.
// Las reglas deciden; la IA no calcula nada de esto.
import {sumarDias,siguienteLaborable,fechaPrimeraEntrega} from './rules.js';

// Días que tarda Calidad en liberar un lote (mínimo de cada rango real, por trabajar con cantidades pequeñas).
export const CALIDAD_DIAS={'PRD-003':1,'PRD-001':3,'PRD-002':7};
// Tamaño normal de una OP. Si el faltante es mayor, la OP nueva se hace por el faltante exacto.
export const LOTE_OP={'PRD-001':200,'PRD-002':300,'PRD-003':100};
// Producción trabaja 24/7. Cada leche tiene su línea, con mantenimiento preventivo semanal (dia: 0=domingo … 6=sábado).
export const LINEAS={
  'PRD-001':{nombre:'Línea UHT',capacidad_dia:800,mantenimiento:{dia:2,horas:8}},
  'PRD-002':{nombre:'Línea de evaporada',capacidad_dia:800,mantenimiento:{dia:4,horas:8}},
  'PRD-003':{nombre:'Línea de fresca',capacidad_dia:800,mantenimiento:{dia:1,horas:8}}
};
// Una OP nueva o adelantada no puede empezar antes de mañana (materiales y programación).
export const DIAS_MINIMOS_OP=1;
export const PREFIJO_CUARENTENA='INSP-';

const f10=v=>typeof v==='string'?v.slice(0,10):new Date(v).toISOString().slice(0,10);
const n=v=>Number(v)||0;
export const esCuarentena=p=>String(p?.id_plan||'').startsWith(PREFIJO_CUARENTENA);
// La entrega se ofrece un día después de que el producto queda disponible, en día hábil.
export const entregaDesde=disponible=>siguienteLaborable(sumarDias(f10(disponible),1));
export const disponibleDesde=(produccion,producto)=>sumarDias(f10(produccion),CALIDAD_DIAS[producto]??1);

export function capacidadDia(producto,iso){
  const l=LINEAS[producto];if(!l)return 0;
  const dia=new Date(f10(iso)+'T12:00:00Z').getUTCDay();
  const horas=24-(l.mantenimiento&&l.mantenimiento.dia===dia?l.mantenimiento.horas:0);
  return Math.floor(l.capacidad_dia*horas/24);
}
// Primer día (desde hoy + DIAS_MINIMOS_OP) en que la línea puede producir esa cantidad, respetando
// las OP ya programadas ese día y el mantenimiento preventivo.
export function primerDiaProduccion(producto,cajas,planes,hoy,{excluir=null,hasta=null}={}){
  const ocupados=(planes||[]).filter(p=>!esCuarentena(p)&&p.id_plan!==excluir&&p.id_producto===producto);
  for(let i=DIAS_MINIMOS_OP;i<=120;i++){
    const d=sumarDias(hoy,i);
    if(hasta&&d>=hasta)return null;
    const carga=ocupados.filter(p=>f10(p.fecha_produccion)===d).reduce((a,p)=>a+n(p.cajas),0);
    if(carga+n(cajas)<=capacidadDia(producto,d))return d;
  }
  return null;
}

// Fuentes de abastecimiento de un producto, en orden de prioridad.
// d = {disponibles, planes:[{id_plan,id_producto,cajas,libres,fecha_produccion,fecha_disponibilidad}]}
export function fuentesProducto(producto,cantidad,d,hoy){
  const fuentes=[];
  const stock=n(d?.disponibles);
  if(stock>0)fuentes.push({tipo:'STOCK',id_producto:producto,cajas:stock,entrega:fechaPrimeraEntrega(hoy)});
  const planes=(d?.planes||[]).map(p=>({...p,id_producto:p.id_producto||producto}));
  for(const p of planes.filter(esCuarentena).sort((a,b)=>f10(a.fecha_disponibilidad).localeCompare(f10(b.fecha_disponibilidad))))
    if(n(p.libres)>0)fuentes.push({tipo:'CUARENTENA',id_producto:producto,id_plan:p.id_plan,cajas:n(p.libres),disponible:f10(p.fecha_disponibilidad),entrega:entregaDesde(p.fecha_disponibilidad)});
  for(const p of planes.filter(p=>!esCuarentena(p)).sort((a,b)=>f10(a.fecha_disponibilidad).localeCompare(f10(b.fecha_disponibilidad)))){
    if(n(p.libres)<=0)continue;
    const fuente={tipo:'OP',id_producto:producto,id_plan:p.id_plan,referencia:p.referencia_pp_pi||p.id_plan,cajas:n(p.libres),
      produccion:f10(p.fecha_produccion),disponible:f10(p.fecha_disponibilidad),entrega:entregaDesde(p.fecha_disponibilidad)};
    // Solo se adelanta una OP que no está reservada para ningún pedido (así no afecta a otros clientes).
    if(n(p.libres)===n(p.cajas)){
      const prod=primerDiaProduccion(producto,p.cajas,planes,hoy,{excluir:p.id_plan,hasta:f10(p.fecha_produccion)});
      if(prod){const disp=disponibleDesde(prod,producto);fuente.adelanto={fecha_produccion:prod,fecha_disponibilidad:disp,entrega:entregaDesde(disp)};}
    }
    fuentes.push(fuente);
  }
  const cubierto=fuentes.reduce((a,x)=>a+x.cajas,0);
  const faltante=Math.max(0,n(cantidad)-cubierto);
  if(faltante>0){
    const tam=Math.max(LOTE_OP[producto]||faltante,faltante);
    const prod=primerDiaProduccion(producto,tam,planes,hoy);
    if(prod){const disp=disponibleDesde(prod,producto);fuentes.push({tipo:'OP_NUEVA',id_producto:producto,cajas:faltante,op_nueva:{cajas:tam,fecha_produccion:prod,fecha_disponibilidad:disp},produccion:prod,disponible:disp,entrega:entregaDesde(disp)});}
  }
  return fuentes;
}

const entregaDe=(f,adelantar)=>adelantar&&f.adelanto?f.adelanto.entrega:f.entrega;

// Reparte una cantidad entre las fuentes por prioridad. Devuelve piezas con su fecha mínima de entrega.
export function asignarPorPrioridad(fuentes,cantidad,{adelantar=false}={}){
  let resto=n(cantidad);const piezas=[];
  for(const f of fuentes){
    if(resto<=0)break;
    const c=Math.min(resto,f.cajas);if(c<=0)continue;
    piezas.push({...f,cajas:c,entrega:entregaDe(f,adelantar),usa_adelanto:!!(adelantar&&f.adelanto)});resto-=c;
  }
  return {piezas,sin_cobertura:resto};
}

// Asigna una parte (cantidad en una fecha) a las fuentes que llegan a tiempo, en orden de prioridad.
// `restantes` se consume entre partes. Devuelve las piezas con origen ERP o lanza el faltante.
export function asignarParte(restantes,producto,cajas,fecha){
  let resto=n(cajas);const piezas=[];
  for(const f of restantes){
    if(resto<=0)break;
    if(f.id_producto!==producto||f.cajas<=0)continue;
    let usaAdelanto=false;
    if(f.entrega>fecha){
      if(f.adelanto&&f.adelanto.entrega<=fecha)usaAdelanto=true;else continue;
    }
    const c=Math.min(resto,f.cajas);
    const pieza={cajas:c,fecha,origen:f.tipo==='STOCK'?'STOCK':'PRODUCCION'};
    if(f.tipo!=='STOCK'){pieza.condicional=true;pieza.fuente=f.tipo;}
    if(f.id_plan)pieza.id_plan=f.id_plan;
    if(f.tipo==='OP_NUEVA')pieza.op_nueva=f.op_nueva;
    if(usaAdelanto)pieza.adelanto={fecha_produccion:f.adelanto.fecha_produccion,fecha_disponibilidad:f.adelanto.fecha_disponibilidad};
    piezas.push(pieza);f.cajas-=c;resto-=c;
  }
  return {piezas,faltan:resto};
}

// ---------- Escalera de ofertas ----------
// items = [{id_producto,cantidad,fuentes}] ; F = fecha que pide el cliente.
function porFecha(piezas){
  const m=new Map();
  for(const p of piezas){const k=p.entrega;if(!m.has(k))m.set(k,[]);m.get(k).push(p);}
  return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
}
const partes=(piezas,fecha)=>{
  const m=new Map();
  for(const p of piezas)m.set(p.id_producto,(m.get(p.id_producto)||0)+p.cajas);
  return [...m.entries()].map(([id_producto,cajas])=>({id_producto,cajas,fecha}));
};
export function analizar(items,F,{adelantar=false}={}){
  const todas=[];let sinCobertura=0;
  for(const it of items){
    const r=asignarPorPrioridad(it.fuentes,it.cantidad,{adelantar});
    todas.push(...r.piezas.map(p=>({...p,id_producto:it.id_producto})));sinCobertura+=r.sin_cobertura;
  }
  const listas=todas.filter(p=>p.entrega<=F),resto=todas.filter(p=>p.entrega>F);
  const fechasResto=porFecha(resto).map(([f])=>f);
  return {listas,resto,todas,sin_cobertura:sinCobertura,ultima:fechasResto.at(-1)||null,fechas_resto:fechasResto};
}

// Niveles: 1) F + todo el resto junto (menos transporte); 2) igual, adelantando OP libres;
// 3) tres fechas: F + lo intermedio + el resto desde la última fecha (el cliente puede elegir otra posterior);
// 4) cada tramo en su propia fecha (casi nunca).
export function escalera(items,F,nivel=1){
  const base=analizar(items,F);
  if(base.sin_cobertura>0)return {nivel,sin_cobertura:base.sin_cobertura};
  const total=base.todas.reduce((a,p)=>a+p.cajas,0);
  const nListas=base.listas.reduce((a,p)=>a+p.cajas,0);
  if(!base.resto.length)return {nivel:0,completo:true,partes:partes(base.listas,F),fechas:[F],total,listas:nListas,piezas:base.todas,motivo:'todo disponible'};
  const adel=analizar(items,F,{adelantar:true});
  const mejora=adel.ultima&&adel.ultima<base.ultima;
  let n_=nivel;
  if(n_===2&&!mejora)n_=3;
  const cfg=n_===1?base:adel;
  if(n_<=2){
    const T=cfg.ultima;
    const opcion=nListas?[...partes(cfg.listas,F),...partes(cfg.resto,T)]:partes(cfg.todas,T);
    return {nivel:n_,partes:opcion,fechas:nListas?[F,T]:[T],F,T,total,listas:nListas,piezas:cfg.todas,adelanto:n_===2,
      alternativas:{solo_F:nListas?{cantidades:partes(cfg.listas,F),fecha:F}:null,todo:{fecha:T}}};
  }
  // Nivel 3 y 4 usan el plan con adelanto si mejora la fecha final.
  const fechas=cfg.fechas_resto;
  if(n_===3||fechas.length<=2){
    const Tmid=fechas[0],T=cfg.ultima;
    if(fechas.length<2){
      // Solo hay un tramo después de F: no existe una fecha intermedia.
      return {nivel:3,sin_intermedia:true,partes:[...partes(cfg.listas,F),...partes(cfg.resto,T)],fechas:[F,T].filter(Boolean),F,T,total,listas:nListas,piezas:cfg.todas,adelanto:mejora};
    }
    const mid=cfg.resto.filter(p=>p.entrega===Tmid),rest=cfg.resto.filter(p=>p.entrega!==Tmid);
    return {nivel:3,partes:[...partes(cfg.listas,F),...partes(mid,Tmid),...partes(rest,T)],fechas:[F,Tmid,T].filter((x,i)=>i||nListas),F,Tmid,T,total,listas:nListas,piezas:cfg.todas,adelanto:mejora,
      alternativas:{solo_dos:{cantidades:[...partes(cfg.listas,F),...partes(mid,Tmid)]},resto_desde:T}};
  }
  const grupos=porFecha(cfg.resto);
  return {nivel:4,partes:[...partes(cfg.listas,F),...grupos.flatMap(([f,ps])=>partes(ps,f))],fechas:[F,...grupos.map(([f])=>f)],F,total,listas:nListas,piezas:cfg.todas,adelanto:mejora};
}
