// Abastecimiento (MRP + acopio de leche cruda + compras) del SIE Gloria. Escenario académico: proveedores y precios
// referenciales. Módulo puro compartido por servidor y navegador. Todo se calcula con el reloj de la simulación:
// el inventario es un «libro» de movimientos con hora (inicial + recepciones + cisternas − consumo de OP), por eso
// al retroceder el reloj se ve exactamente como estaba, sin borrar nada.
import {aMin,deMin} from './produccion-plan.js?v=6';

export const INSUMOS={
  'INS-LECHE':{nombre:'Leche fresca cruda',unidad:'L',proveedor:'Centros de Acopio Gloria (CAL)',precio:1.35,igv:false,inicial:68000,reorden:35000,capacidad:120000,condicion:'Liquidación quincenal (exonerado de IGV)',dias:15},
  'INS-LATA':{nombre:'Latas de hojalata y tapas 410 g',unidad:'unid',proveedor:'Planta de Envases Gloria (Huachipa)',precio:0.31,plazo_h:4,condicion:'Transferencia interna / crédito 30 días',dias:30,inicial:18000,reorden:8000,lote:15000},
  'INS-TETRA':{nombre:'Envases cartón aséptico UHT 1 L + tapa',unidad:'unid',proveedor:'Tetra Pak Perú S.A. (Ate, Lima)',precio:0.42,plazo_h:12,condicion:'Crédito 45 días',dias:45,inicial:12000,reorden:5000,lote:10000},
  'INS-HDPE':{nombre:'Botellas HDPE leche fresca 1 L',unidad:'unid',proveedor:'San Miguel Industrias (Lima)',precio:0.28,plazo_h:8,condicion:'Crédito 30 días',dias:30,inicial:8000,reorden:3500,lote:8000},
  'INS-CAJA':{nombre:'Cajas corrugadas y etiquetas',unidad:'unid',proveedor:'Trupal S.A. (Huachipa, Grupo Gloria)',precio:1.15,plazo_h:6,condicion:'Crédito 30 días',dias:30,inicial:4500,reorden:1500,lote:5000},
  'INS-ADIT':{nombre:'Kit vitaminas A/D, estabilizantes y químicos CIP',unidad:'kits',proveedor:'Brenntag Perú S.A.C. (Callao)',precio:0.18,plazo_h:10,condicion:'Contado / adelanto 50 %',dias:0,adelanto:0.5,inicial:4000,reorden:1200,lote:4000}
};
export const ENVASES=['INS-LATA','INS-TETRA','INS-HDPE','INS-CAJA','INS-ADIT'];
// Receta por caja fabricada (incluye merma técnica).
export const BOM_ABAS={
  'PRD-003':{'INS-LECHE':12.2,'INS-HDPE':12,'INS-CAJA':1,'INS-ADIT':1},
  'PRD-001':{'INS-LECHE':12.3,'INS-TETRA':12,'INS-CAJA':1,'INS-ADIT':1},
  'PRD-002':{'INS-LECHE':41.0,'INS-LATA':48,'INS-CAJA':1,'INS-ADIT':1}
};
// Las demás líneas de Planta Huachipa también consumen leche cruda (supuesto académico, continuo).
export const CONSUMO_PLANTA_L_H=1200;
export const SILOS=[['MP-01',30000],['MP-03',30000],['MP-05',30000],['MP-07',30000]];
export const PLANTA_HUACHIPA={nombre:'Planta Huachipa (Av. La Capitana 190, Lurigancho-Chosica)',lat:-12.0053247,lng:-76.9062706};
export const CALS=[
  {id:'CAL-HUA',nombre:'CAL Huacho / Huaura',dir:'Panamericana Norte Km 148, Huaura, Lima',lat:-11.1067,lng:-77.6050,km:165,min:160,litros:28000},
  {id:'CAL-CAN',nombre:'CAL Cañete / San Vicente',dir:'Panamericana Sur Km 144, San Vicente de Cañete',lat:-13.0751,lng:-76.3835,km:155,min:145,litros:28000},
  {id:'CAL-LUR',nombre:'CAL Lurín / Pachacámac',dir:'Antigua Panamericana Sur Km 35, Lurín',lat:-12.2736,lng:-76.8689,km:48,min:70,litros:20000},
  {id:'CAL-TRU',nombre:'Planta concentradora Trujillo',dir:'Panamericana Norte Km 558, Moche, Trujillo',lat:-8.1116,lng:-79.0288,km:565,min:510,litros:32000}
];
export const OPERARIOS_ABAS=[
  {id:'OP-ABA-01',nombre:'Valeria Soto',rol:'Jefa de Planeamiento MRP y Compras',funciones:['Aprueba las OC propuestas por el MRP','Consolida requerimientos','Crea OC manuales']},
  {id:'OP-ABA-02',nombre:'Héctor Ramírez',rol:'Almacenero de Materias Primas (ALM-MP)',funciones:['Recibe OC totales o parciales','Reporta incidencias y reclamos (NC-PROV)','Registra facturas de proveedor']},
  {id:'OP-QM-02',nombre:'Ing. Raúl Medina',rol:'Analista de Calidad de Materia Prima',funciones:['Aprueba o rechaza cisternas en plataforma','Inspecciona insumos en la recepción']}
];
export const FASES_CIS=[['LLENADO','Llenado y enfriamiento en CAL'],['TRANSITO','En ruta a Planta Huachipa'],['CALIDAD','Control de calidad en plataforma'],['DESCARGA','Descarga a silos MP-*']];
export const MIN_LLENADO=30,MIN_CALIDAD=15,MIN_DESCARGA=35,MIN_RECEPCION=45;
const cent=x=>Math.round(x*100);
export const IGV=0.18;
export const totalCent=(ins,cant)=>{const i=INSUMOS[ins],base=cent(i.precio*cant);return i.igv===false?base:base+Math.round(base*IGV);};
const sumarDias=(iso,d)=>deMin(aMin(iso)+d*1440).slice(0,10);
const antes=(x,ahora)=>!!x&&String(x)<=String(ahora);

// ---------- cisterna: fases según el reloj ----------
export function estadoCisterna(c,ahora){
  const cal=CALS.find(x=>x.id===c.cal)||CALS[2],t=aMin(ahora),t0=aMin(c.despacho_sim);
  const lleno=t0+MIN_LLENADO,llega=lleno+cal.min;
  const base={fase:0,pct:0,llegada:deMin(llega),cal,documentos:[]};
  if(t<t0)return null;
  base.documentos.push({codigo:'GRA-'+c.id,nombre:'Guía de Remisión de Acopio',fecha:deMin(Math.min(t,lleno))});
  if(t<lleno)return {...base,estado:'LLENADO',texto:'Llenado y enfriamiento en CAL',pct_fase:Math.round(100*(t-t0)/MIN_LLENADO),litros_cisterna:Math.round(c.litros*(t-t0)/MIN_LLENADO),temp:3.8};
  if(t<llega)return {...base,fase:1,estado:'TRANSITO',texto:'En ruta a Planta Huachipa',pct_fase:Math.round(100*(t-lleno)/cal.min),litros_cisterna:c.litros,temp:3.8+0.1*Math.min(1,(t-lleno)/cal.min),eta:deMin(llega)};
  const dict=antes(c.dictamen_sim,ahora)?c.dictamen:null;
  if(!dict)return {...base,fase:2,estado:'EN_CALIDAD',texto:t-llega<MIN_CALIDAD?'Toma de muestra y análisis':'Análisis listo · esperando dictamen de Calidad',pct_fase:Math.min(100,Math.round(100*(t-llega)/MIN_CALIDAD)),litros_cisterna:c.litros,temp:3.9,analisis:c.analisis,puede_dictaminar:t-llega>=0};
  if(dict==='RECHAZADA')return {...base,fase:2,estado:'RECHAZADA',texto:'Rechazada por Calidad · devuelta al CAL',pct_fase:100,litros_cisterna:c.litros,temp:3.9,motivo:c.motivo};
  const td=aMin(c.dictamen_sim),fin=td+MIN_DESCARGA;
  if(t<fin){const f=(t-td)/MIN_DESCARGA;return {...base,fase:3,estado:'DESCARGANDO',texto:'Trasvase a silos MP-*',pct_fase:Math.round(100*f),litros_cisterna:Math.round(c.litros*(1-f)),litros_descargados:Math.round(c.litros*f),temp:3.9};}
  return {...base,fase:4,estado:'RECIBIDA',texto:'Recibida en silos',pct_fase:100,litros_cisterna:0,litros_descargados:c.litros,fin:deMin(fin),
    documentos:[...base.documentos,{codigo:'TRL-'+c.id,nombre:'Ticket de Recepción de Leche',fecha:deMin(fin)},{codigo:'CXP-TRL-'+c.id,nombre:'Liquidación a Finanzas (CxP)',fecha:deMin(fin)}]};
}
// ---------- orden de compra: estado según el reloj ----------
export function estadoOC(oc,ahora){
  if(!antes(oc.creada_sim,ahora))return null;
  const i=INSUMOS[oc.insumo],total=totalCent(oc.insumo,oc.cantidad);
  const abonos=(oc.abonos||[]).filter(a=>antes(a.fecha,ahora)),pagado=abonos.reduce((s,a)=>s+a.monto_cent,0);
  const r={...oc,abonos,pagado_cent:pagado,total_cent:total,documentos:[{codigo:oc.id_oc,nombre:'Orden de compra',fecha:oc.creada_sim}]};
  if(antes(oc.rechazada_sim,ahora))return {...r,estado:'RECHAZADA',texto:'Propuesta rechazada'};
  if(!antes(oc.aprobada_sim,ahora))return {...r,estado:'PENDIENTE_APROBACION',texto:'Propuesta MRP · espera aprobación de Compras'};
  // Contado / adelanto 50 %: el proveedor despacha recién cuando Finanzas paga el adelanto.
  let inicio=oc.aprobada_sim;
  if(i.adelanto){const req=Math.round(total*i.adelanto);let acum=0,cuando=null;for(const a of [...abonos].sort((x,y)=>x.fecha.localeCompare(y.fecha))){acum+=a.monto_cent;if(acum>=req){cuando=a.fecha;break;}}
    r.adelanto_cent=req;if(!cuando)return {...r,estado:'ESPERANDO_ADELANTO',texto:`Espera el adelanto de 50 % en Finanzas (${(req/100).toFixed(2)})`};inicio=cuando>oc.aprobada_sim?cuando:oc.aprobada_sim;}
  const llegada=aMin(inicio)+i.plazo_h*60,t=aMin(ahora);r.llegada=deMin(llegada);
  if(t<llegada)return {...r,estado:'EN_TRANSITO',texto:`En tránsito desde ${i.proveedor}`,pct:Math.round(100*(t-aMin(inicio))/(i.plazo_h*60))};
  if(!antes(oc.recibida_sim,ahora))return {...r,estado:'EN_MUELLE',texto:'En muelle ALM-MP · registra la recepción',pct:100};
  const finRec=aMin(oc.recibida_sim)+MIN_RECEPCION;
  r.documentos.push({codigo:'REC-'+oc.id_oc,nombre:'Recepción y control de calidad',fecha:oc.recibida_sim});
  if(oc.danadas>0)r.documentos.push({codigo:'NC-PROV-'+oc.id_oc,nombre:'Nota de reclamo al proveedor',fecha:oc.recibida_sim});
  r.descuento_cent=oc.danadas>0?totalCent(oc.insumo,oc.danadas):0;r.neto_cent=totalCent(oc.insumo,oc.conformes);
  if(t<finRec)return {...r,estado:'EN_RECEPCION',texto:'Recepción física y control de calidad (45 min)',pct:Math.round(100*(t-aMin(oc.recibida_sim))/MIN_RECEPCION)};
  if(!antes(oc.factura_sim,ahora))return {...r,estado:oc.danadas>0?'RECIBIDA_PARCIAL':'RECIBIDA',texto:oc.danadas>0?`Recibida parcial: ${oc.conformes} conformes, ${oc.danadas} dañadas/faltantes`:'Recibida conforme · falta la factura'};
  r.documentos.push({codigo:'CXP-'+oc.id_oc,nombre:'Cuenta por pagar',fecha:oc.factura_sim});
  r.vencimiento=i.dias?sumarDias(oc.factura_sim,i.dias):String(oc.factura_sim).slice(0,10);
  r.saldo_cent=Math.max(0,r.neto_cent-pagado);
  return {...r,estado:r.saldo_cent>0?'PENDIENTE_PAGO':'PAGADA',texto:r.saldo_cent>0?'Factura validada · cuenta por pagar en Finanzas':'Pagada'};
}
// ---------- inventario (libro de movimientos) ----------
const consumoOP=op=>{const b=BOM_ABAS[op.id_producto]||{};return Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v*Number(op.cajas)]));};
export function inventario({inicio,ops=[],ocs=[],cisternas=[]},ahora){
  const st=Object.fromEntries(Object.keys(INSUMOS).map(k=>[k,INSUMOS[k].inicial]));
  const t=aMin(ahora),t0=aMin(inicio);
  // Consumo de las OP iniciadas desde el arranque de la simulación (se descuentan al iniciar la OP).
  const iniciadas=ops.filter(o=>o.inicio&&o.inicio>=inicio&&o.inicio<=ahora&&!String(o.id_plan).startsWith('INSP-'));
  for(const o of iniciadas)for(const [k,v] of Object.entries(consumoOP(o)))st[k]-=v;
  st['INS-LECHE']-=CONSUMO_PLANTA_L_H*Math.max(0,t-t0)/60;
  for(const oc of ocs){const e=estadoOC(oc,ahora);if(e&&oc.recibida_sim&&t>=aMin(oc.recibida_sim)+MIN_RECEPCION)st[oc.insumo]+=Number(oc.conformes||0);}
  for(const c of cisternas){const e=estadoCisterna(c,ahora);if(e?.litros_descargados)st['INS-LECHE']+=e.litros_descargados;}
  // Surtido a línea: 2 h antes del inicio la OP tiene sus materiales asignados a pie de máquina.
  const staging=ops.filter(o=>o.inicio&&o.inicio>ahora&&aMin(o.inicio)-120<=t);
  const asignado=Object.fromEntries(Object.keys(INSUMOS).map(k=>[k,staging.reduce((s,o)=>s+(consumoOP(o)[k]||0),0)]));
  const r={};
  for(const k of Object.keys(INSUMOS)){const v=Math.round(st[k]);r[k]={stock:Math.max(0,v),quiebre:v<0,faltante:v<0?-v:0,asignado:Math.round(asignado[k]),disponible:Math.max(0,v-Math.round(asignado[k])),reorden:INSUMOS[k].reorden,bajo:v<INSUMOS[k].reorden};}
  const leche=r['INS-LECHE'].stock;
  r.silos=SILOS.map(([id,cap],i)=>{const v=Math.max(0,Math.min(cap,leche/4+(i-1.5)*600));return {id,capacidad:cap,litros:Math.round(v),pct:Math.round(100*v/cap)};});
  r.staging=staging.map(o=>({id_plan:o.id_plan,ref:o.referencia_pp_pi,id_producto:o.id_producto,cajas:o.cajas,inicio:o.inicio,linea:o.linea}));
  return r;
}
// Cobertura: cuántas de las próximas OP (en orden) alcanza a cubrir el stock disponible de cada insumo.
export function cobertura(inv,ops,ahora){
  const prox=ops.filter(o=>o.inicio&&o.inicio>ahora&&!String(o.id_plan).startsWith('INSP-')).sort((a,b)=>a.inicio.localeCompare(b.inicio));
  const r={};
  for(const k of Object.keys(INSUMOS)){
    let s=inv[k].stock,n=0;const usan=prox.filter(o=>consumoOP(o)[k]);
    for(const o of usan){const c=consumoOP(o)[k];if(s>=c){s-=c;n++;}else break;}
    r[k]={ops:n,total:usan.length,semaforo:n>=Math.min(3,usan.length)?'verde':n>=1?'ambar':usan.length?'rojo':'verde',siguiente_falta:usan[n]?.referencia_pp_pi||null};
  }
  return r;
}
// MRP: inventario proyectado a 48 h (OP programadas + consumo de planta) contra lo que ya viene en camino.
export function propuestasMRP(inv,{ops=[],ocs=[],cisternas=[]},ahora){
  const t=aMin(ahora),lim=deMin(t+48*60),prox=ops.filter(o=>o.inicio&&o.inicio>ahora&&o.inicio<=lim&&!String(o.id_plan).startsWith('INSP-'));
  const req=Object.fromEntries(Object.keys(INSUMOS).map(k=>[k,prox.reduce((s,o)=>s+(consumoOP(o)[k]||0),0)]));
  const abiertas=ocs.map(o=>estadoOC(o,ahora)).filter(e=>e&&['PENDIENTE_APROBACION','ESPERANDO_ADELANTO','EN_TRANSITO','EN_MUELLE','EN_RECEPCION'].includes(e.estado));
  const r=[];
  for(const k of ENVASES){
    const entrante=abiertas.filter(e=>e.insumo===k).reduce((s,e)=>s+(e.estado==='EN_RECEPCION'?e.conformes:e.cantidad),0);
    const proy=inv[k].stock+entrante-req[k];
    const rechazoReciente=ocs.some(o=>o.insumo===k&&o.rechazada_sim&&o.rechazada_sim<=ahora&&t-aMin(o.rechazada_sim)<720);
    if(proy<INSUMOS[k].reorden&&!abiertas.some(e=>e.insumo===k)&&!rechazoReciente){const lote=INSUMOS[k].lote;r.push({insumo:k,cantidad:Math.max(lote,Math.ceil((INSUMOS[k].reorden-proy)/lote)*lote),proyectado:Math.round(proy),requerido_48h:Math.round(req[k])});}
  }
  // Leche: si el silo proyectado a 12 h baja del punto de reorden y no hay cisterna en curso, se despacha una.
  const enCurso=cisternas.map(c=>estadoCisterna(c,ahora)).filter(e=>e&&['LLENADO','TRANSITO','EN_CALIDAD','DESCARGANDO'].includes(e.estado));
  const leche12=inv['INS-LECHE'].stock-CONSUMO_PLANTA_L_H*12-ops.filter(o=>o.inicio>ahora&&o.inicio<=deMin(t+720)).reduce((s,o)=>s+(consumoOP(o)['INS-LECHE']||0),0);
  return {ocs:r,cisterna:leche12<INSUMOS['INS-LECHE'].reorden&&!enCurso.length,requerido_48h:req,leche_12h:Math.round(leche12)};
}
// Cuentas por pagar de abastecimiento (para Finanzas → CxP).
export function cuentasPorPagar(ocs,cisternas,ahora){
  const r=[];
  for(const oc of ocs){const e=estadoOC(oc,ahora);if(!e)continue;
    if(['PENDIENTE_PAGO','PAGADA'].includes(e.estado))r.push({id:'CXP-'+e.id_oc,tipo:'oc',ref:e.id_oc,proveedor:INSUMOS[e.insumo].proveedor,concepto:`${INSUMOS[e.insumo].nombre} · ${e.conformes} ${INSUMOS[e.insumo].unidad} conformes`,condicion:INSUMOS[e.insumo].condicion,vencimiento:e.vencimiento,original_cent:e.total_cent,descuento_cent:e.descuento_cent||0,neto_cent:e.neto_cent,abonos:e.abonos,pagado_cent:e.pagado_cent,saldo_cent:e.saldo_cent,estado:e.estado,factura:e.factura});
    else if(e.adelanto_cent&&e.estado!=='PENDIENTE_APROBACION'&&e.estado!=='RECHAZADA')r.push({id:'CXP-'+e.id_oc,tipo:'oc',ref:e.id_oc,proveedor:INSUMOS[e.insumo].proveedor,concepto:`Adelanto 50 % · ${INSUMOS[e.insumo].nombre}`,condicion:INSUMOS[e.insumo].condicion,vencimiento:String(e.aprobada_sim).slice(0,10),original_cent:e.total_cent,descuento_cent:0,neto_cent:e.adelanto_cent,abonos:e.abonos,pagado_cent:e.pagado_cent,saldo_cent:Math.max(0,e.adelanto_cent-e.pagado_cent),estado:e.pagado_cent>=e.adelanto_cent?'ADELANTO_PAGADO':'ADELANTO_PENDIENTE'});
  }
  for(const c of cisternas){const e=estadoCisterna(c,ahora);if(e?.estado!=='RECIBIDA')continue;
    const total=totalCent('INS-LECHE',c.litros),abonos=(c.abonos||[]).filter(a=>antes(a.fecha,ahora)),pagado=abonos.reduce((s,a)=>s+a.monto_cent,0);
    r.push({id:'CXP-TRL-'+c.id,tipo:'cis',ref:c.id,proveedor:e.cal.nombre,concepto:`Liquidación de ${c.litros.toLocaleString('es-PE')} L × S/ 1,35 (exonerado de IGV)`,condicion:INSUMOS['INS-LECHE'].condicion,vencimiento:sumarDias(e.fin,15),original_cent:total,descuento_cent:0,neto_cent:total,abonos,pagado_cent:pagado,saldo_cent:Math.max(0,total-pagado),estado:pagado>=total?'PAGADA':'PENDIENTE_PAGO'});
  }
  return r;
}

// ---------- calendario de llegadas (7 días): OC, cisternas en curso y cisternas que el MRP despachará ----------
export const CENTRO_MAPA={lat:-12.0125,lng:-76.9122,zoom:9};
const consumoLecheOP=o=>(BOM_ABAS[o.id_producto]?.['INS-LECHE']||0)*Number(o.cajas);
export function calendarioLlegadas(d,ahora,inv){
  const t=aMin(ahora),fin=t+7*1440,filas=[];
  for(const oc of d.ocs){const e=estadoOC(oc,ahora);if(!e)continue;const i=INSUMOS[oc.insumo];
    const base={tipo:'OC',codigo:e.id_oc,origen:i.proveedor,material:`${i.nombre} · ${Number(oc.cantidad).toLocaleString('es-PE')} ${i.unidad}`,destino:'Muelle ALM-MP'};
    if(e.estado==='EN_TRANSITO')filas.push({...base,eta:e.llegada,estado:'En ruta',pct:e.pct});
    else if(e.estado==='EN_MUELLE')filas.push({...base,eta:e.llegada,estado:'En muelle · lista para recepción'});
    else if(e.estado==='EN_RECEPCION')filas.push({...base,eta:e.recibida_sim,estado:'En recepción / calidad'});
    else if(['PENDIENTE_APROBACION','ESPERANDO_ADELANTO'].includes(e.estado))filas.push({...base,eta:deMin(t+i.plazo_h*60),estado:e.estado==='PENDIENTE_APROBACION'?'Programada · si se aprueba ahora':'Programada · tras el adelanto',estimada:true});
  }
  let lleno=inv?.['INS-LECHE']?.stock??0;const llegan=[];let vuelo=null;
  for(const c of d.cisternas){const e=estadoCisterna(c,ahora);if(!e||['RECIBIDA','RECHAZADA'].includes(e.estado))continue;
    filas.push({tipo:'CIS',codigo:c.id,origen:e.cal.nombre,material:`Leche cruda · ${Number(c.litros).toLocaleString('es-PE')} L a ${String((e.temp||3.8).toFixed(1)).replace('.',',')} °C`,destino:'Plataforma → silos MP-*',eta:e.llegada,estado:e.estado==='TRANSITO'?'En ruta':e.estado==='LLENADO'?'Llenando en CAL':e.estado==='EN_CALIDAD'?'En plataforma · calidad':'Descargando',pct:e.pct_fase});
    const fd=aMin(e.llegada)+MIN_CALIDAD+MIN_DESCARGA;llegan.push([fd,Number(c.litros)-(e.litros_descargados||0)]);vuelo=Math.max(vuelo||0,aMin(e.llegada));}
  // Proyección horaria del silo para anticipar las cisternas que despachará el MRP.
  const ops=d.ops.filter(o=>o.inicio>ahora&&!String(o.id_plan).startsWith('INSP-'));let n=d.cisternas.length;
  for(let h=t;h<fin;h+=60){
    lleno-=CONSUMO_PLANTA_L_H;for(const o of ops)if(aMin(o.inicio)>=h&&aMin(o.inicio)<h+60)lleno-=consumoLecheOP(o);
    for(const x of llegan.filter(x=>x[0]>=h&&x[0]<h+60))lleno+=x[1];
    if(vuelo!==null&&h>=vuelo)vuelo=null;
    const doce=lleno-CONSUMO_PLANTA_L_H*12;
    if(vuelo===null&&doce<INSUMOS['INS-LECHE'].reorden){const cal=CALS[[2,1,0,3][n%4]];n++;const llega=h+MIN_LLENADO+cal.min;
      filas.push({tipo:'CIS',codigo:'CIS-'+String(n).padStart(3,'0')+' (MRP)',origen:cal.nombre,material:`Leche cruda · ${cal.litros.toLocaleString('es-PE')} L`,destino:'Plataforma → silos MP-*',eta:deMin(llega),estado:'Programada · despacho MRP '+deMin(h).slice(11,16),estimada:true});
      llegan.push([llega+MIN_CALIDAD+MIN_DESCARGA,cal.litros]);vuelo=llega;}
  }
  return filas.filter(f=>aMin(f.eta)<=fin).sort((a,b)=>a.eta.localeCompare(b.eta));
}
