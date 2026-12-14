// Modelo WMS del SIE Gloria (escenario académico). Módulo puro, compartido por el servidor (sincronización y API)
// y por la interfaz (tabla y simulación 3D). Horas locales de Lima 'YYYY-MM-DDTHH:MM:SS' sin zona, como Producción.
import {LINEAS_OP,EVENTOS_WMS,aMin,deMin,sumarDiasISO} from './produccion-plan.js?v=6';

export const PRODUCTOS_PROPIOS=['PRD-001','PRD-002','PRD-003'];
export const OTROS={ATE:'PRD-OTR-ATE',FRIO:'PRD-OTR-FRIO'};
export const esOtros=id=>String(id||'').startsWith('PRD-OTR-');
export const NOMBRES_WMS={'PRD-001':'Leche entera UHT','PRD-002':'Leche evaporada','PRD-003':'Leche fresca','PRD-OTR-ATE':'Otros productos (seco)','PRD-OTR-FRIO':'Otros productos (frío)'};
export const ALMACEN_DE={'PRD-003':'ALM-FRIO','PRD-001':'ALM-ATE','PRD-002':'ALM-ATE','PRD-OTR-FRIO':'ALM-FRIO','PRD-OTR-ATE':'ALM-ATE'};
export const VIDA_UTIL_DIAS={'PRD-003':20,'PRD-001':180,'PRD-002':270};
// Ingreso del lote desde la puerta de planta: recepción (conteo, VI) + putaway al rack (TO). Suma = recepción de LINEAS_OP.
export const TIEMPOS_INGRESO={'PRD-003':{recepcion:5,putaway:7},'PRD-001':{recepcion:6,putaway:6},'PRD-002':{recepcion:9,putaway:9}};
export const ESTADOS_WMS=['EN_RECEPCION','EN_INSPECCION','LIBERADO','BLOQUEADO','RESERVADO','DESPACHADO'];

export const OPERARIOS=[
  {id:'OP-WMS-REC',nombre:'Carlos Mendoza',rol:'Auxiliar de Recepción',area:'Recepción',funciones:['Recibe el lote en la puerta de planta (TRP) y cuenta cajas','Emite el Vale de Ingreso PT (VI)','Ejecuta el putaway al rack con la Orden de Transporte interno (TO)','Deja el lote en cuarentena para Calidad']},
  {id:'OP-QM-01',nombre:'Dra. Elena Ríos',rol:'Analista de Control de Calidad',area:'Laboratorio QM',funciones:['Toma muestras de cada lote en cuarentena','Registra los análisis hasta completar el tiempo de Calidad','Autoriza «Liberar lote» (emite COA) o «Rechazar / Retener» (emite NC)']},
  {id:'OP-WMS-SEB',nombre:'Sebastián',rol:'Operario de Picking y Embalaje',area:'Pedido activo',funciones:['Recoge las cajas del pedido por FEFO e informa el conteo físico en el chat','Reporta incidencias (revisión del supervisor)','Confirma picking (total o parcial) y el embalaje']},
  {id:'OP-WMS-DES',nombre:'Pedro Salazar',rol:'Despachador de Muelle',area:'Muelle',funciones:['Arma el plan de carga (PC) tras la validación de Transporte','Entrega la Guía de Remisión Electrónica (GRE)','Carga el camión; la salida del conductor descuenta el stock']}
];

// Código de documento: <prefijo>-<correlativo>. Mismo formato corto para lotes (VI/TO/COA/NC) y pedidos (PC/GRE).
export function generarCodigoDoc(prefijo,correlativoId){
  const p=String(prefijo||'').toUpperCase();if(!/^[A-Z]{2,3}$/.test(p))throw new Error('Prefijo de documento inválido.');
  const id=String(correlativoId||'').trim();if(!id)throw new Error('Correlativo de documento vacío.');
  // Los pedidos usan UUID: se toma su primer bloque en mayúsculas (como en el resto de documentos del sistema).
  const c=/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id)?id.slice(0,8).toUpperCase():id;
  return `${p}-${c}`;
}
export const TIPOS_DOC={VI:'Vale de Ingreso PT',TO:'Orden de Transporte interno',COA:'Certificado de Análisis QM',NC:'No Conformidad QM',PC:'Plan de Carga',GRE:'Guía de Remisión Electrónica'};
export const doc=(prefijo,id,fecha,actor,extra={})=>({codigo:generarCodigoDoc(prefijo,id),tipo:prefijo,nombre:TIPOS_DOC[prefijo],fecha,actor,...extra});

// ---------- naves, racks y posiciones ----------
// Rack: filas paralelas al eje X. Posición <P>-<rack>-<hueco>; cada bahía tiene 2 niveles (hueco impar = nivel 1, par = nivel 2).
export const NAVES={
  'ALM-FRIO':{prefijo:'F',nombre:'Cámara Fría',x0:-40,x1:-8,z0:-22,z1:4,racks:3,bahias:8,staging:8,montacargas:['MC-F1','MC-F2']},
  'ALM-ATE':{prefijo:'A',nombre:'Cámara Seca',x0:8,x1:48,z0:-22,z1:4,racks:4,bahias:10,staging:20,montacargas:['MC-A1','MC-A2','MC-A3']}
};
export const RESERVA_LIBRE=0.30; // Otros productos nunca ocupan más del 70 % de racks ni staging.
const dos=n=>String(n).padStart(2,'0');
export function posiciones(almacen){
  const n=NAVES[almacen],r=[];
  for(let k=1;k<=n.racks;k++)for(let h=1;h<=n.bahias*2;h++)r.push(`${n.prefijo}-${dos(k)}-${dos(h)}`);
  return r;
}
export const capacidad=almacen=>NAVES[almacen].racks*NAVES[almacen].bahias*2;
// Coordenadas 3D de una posición de rack (centro del pallet) y del punto de pasillo desde donde se atiende.
export function coordPosicion(pos){
  const m=String(pos||'').match(/^([FA])-(\d{2})-(\d{2})$/);if(!m)return null;
  const alm=m[1]==='F'?'ALM-FRIO':'ALM-ATE',n=NAVES[alm],rack=Number(m[2]),hueco=Number(m[3]);
  const bahia=Math.ceil(hueco/2),nivel=(hueco-1)%2,ancho=(n.x1-n.x0-8)/n.bahias;
  const x=n.x0+4+ancho*(bahia-0.5),z=-4-(rack-1)*4.2;
  return {almacen:alm,x,y:0.55+nivel*1.45,z,nivel,pasillo_z:z+2.1};
}
// Primera posición libre (de adelante hacia atrás) para lotes propios; los Otros llenan desde el fondo.
export function asignarPosicion(almacen,ocupadas,desdeElFondo=false){
  const lista=posiciones(almacen);if(desdeElFondo)lista.reverse();
  return lista.find(p=>!ocupadas.has(p))||null;
}
export const zonas=almacen=>{
  const n=NAVES[almacen],cx=(n.x0+n.x1)/2;
  return {
    recepcion:{x:cx,z:n.z1-2.2},
    staging:{x:cx,z:n.z0+3.2},
    jaula:{x:n.x1-3.2,z:n.z1-2.2},
    lateral_x:n.x0+1.6,
    muelle:{x:cx,z:n.z0-1}
  };
};
export const LAB={x:0,z:-2,ancho:9,fondo:7};
export const PLANTA={'LP-01':{x:-24,z:16},'LP-02':{x:0,z:16},'LP-03':{x:28,z:16}};
// Ruta en ángulos de 90° que no atraviesa racks: baja por el pasillo lateral de la nave y entra por el pasillo del rack.
export function ruta(a,b,almacen){
  const n=NAVES[almacen],z=zonas(almacen),lat=z.lateral_x;
  const dentroRacks=p=>p.z<n.z1-4&&p.z>n.z0+5;
  const pa=dentroRacks(a)?{x:a.x,z:a.pasillo_z??a.z}:a,pb=dentroRacks(b)?{x:b.x,z:b.pasillo_z??b.z}:b;
  const pts=[{x:a.x,z:a.z},pa,{x:lat,z:pa.z},{x:lat,z:pb.z},pb,{x:b.x,z:b.z}];
  return pts.filter((p,i)=>!i||p.x!==pts[i-1].x||p.z!==pts[i-1].z);
}
// Punto a una fracción t (0..1) del recorrido.
export function puntoEnRuta(pts,t){
  if(pts.length<2)return {...pts[0],dir:0};
  const seg=pts.slice(1).map((p,i)=>Math.abs(p.x-pts[i].x)+Math.abs(p.z-pts[i].z)),total=seg.reduce((s,x)=>s+x,0)||1;
  let d=Math.max(0,Math.min(1,t))*total;
  for(let i=0;i<seg.length;i++){
    if(d<=seg[i]||i===seg.length-1){const a=pts[i],b=pts[i+1],f=seg[i]?Math.min(1,d/seg[i]):1;return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,dir:Math.atan2(b.x-a.x,b.z-a.z)};}
    d-=seg[i];
  }
  return {...pts.at(-1),dir:0};
}

// ---------- estado WMS de un lote propio ----------
// lote: {id_producto,cajas,calidad,reservadas,fin,recepcion_fin,disponible} (fin = TRP en la puerta de almacén).
export function estadoLote(l,ahora){
  const t=aMin(ahora),ing=TIEMPOS_INGRESO[l.id_producto];
  if(l.calidad==='BLOQUEADO')return {estado:'BLOQUEADO',etapa:'Jaula segregada',pct:100,pct_calidad:100};
  if(Number(l.cajas)<=0)return {estado:'DESPACHADO',etapa:'Despachado',pct:100,pct_calidad:100};
  if(l.calidad==='LIBERADO')return Number(l.reservadas)>0?{estado:'RESERVADO',etapa:'Reservado a pedido',pct:100,pct_calidad:100}:{estado:'LIBERADO',etapa:'Disponible FEFO',pct:100,pct_calidad:100};
  if(l.fin&&ing){
    const f=aMin(l.fin);
    if(t<f+ing.recepcion)return {estado:'EN_RECEPCION',etapa:'Recepción',subfase:'RECEPCION',pct:Math.round(100*Math.max(0,t-f)/ing.recepcion),pct_calidad:0};
    if(t<f+ing.recepcion+ing.putaway)return {estado:'EN_RECEPCION',etapa:'Putaway a rack',subfase:'PUTAWAY',pct:Math.round(100*(t-f-ing.recepcion)/ing.putaway),pct_calidad:0};
  }
  const ini=l.recepcion_fin?aMin(l.recepcion_fin):null,fin=l.disponible?aMin(l.disponible):null;
  const pc=ini!==null&&fin!==null&&fin>ini?Math.max(0,Math.min(100,Math.floor(100*(t-ini)/(fin-ini)))):100;
  return {estado:'EN_INSPECCION',etapa:pc>=100?'Lista para decisión de Calidad':'Cuarentena · Calidad',pct:pc,pct_calidad:pc};
}
// Datos del lote a crear cuando la OP llega a su TRP (fin). Devuelve null si aún no llega.
export function loteDesdeOP(op,ahora){
  if(!op?.lote||!op.fin||!PRODUCTOS_PROPIOS.includes(op.id_producto)||String(op.id_plan).startsWith('INSP-'))return null;
  if(aMin(ahora)<aMin(op.fin))return null;
  const ing=TIEMPOS_INGRESO[op.id_producto];
  const docs=[doc('VI',op.lote,op.fin,'Carlos Mendoza (OP-WMS-REC)')];
  const iniPut=deMin(aMin(op.fin)+ing.recepcion);
  if(aMin(ahora)>=aMin(iniPut))docs.push(doc('TO',op.lote,iniPut,'Carlos Mendoza (OP-WMS-REC)'));
  return {id_lote:op.lote,id_producto:op.id_producto,referencia_op:op.referencia_pp_pi||op.id_plan,almacen:ALMACEN_DE[op.id_producto],cajas:Number(op.cajas),
    calidad:'EN_INSPECCION',estado_wms:'EN_RECEPCION',fecha_vencimiento:sumarDiasISO(String(op.fin).slice(0,10),VIDA_UTIL_DIAS[op.id_producto]),documentos:docs};
}
export const horasCalidad=id=>LINEAS_OP[id]?.calidad_h??null;

// ---------- cámara fría y montacargas ----------
// Temperatura simulada estable (3,2–4,8 °C). Sobre 6 °C se dispara la alerta y el bloqueo preventivo de leche fresca.
export function temperaturaCamara(ahora){
  const t=aMin(ahora);return Math.round((4+0.8*Math.sin(t/180))*10)/10;
}
export function alertaCamara(ahora,temperatura=temperaturaCamara(ahora)){
  const e=EVENTOS_WMS.CAMARA_FRIA;return {tipo:e.tipo,temperatura_c:temperatura,umbral_c:e.umbral_c,alerta:temperatura>e.umbral_c,bloquea:temperatura>e.umbral_c?'PRD-003':null};
}
// Recarga diaria de baterías: MC-A3 13:00–13:40 y MC-F2 15:00–15:30. Reduce temporalmente los montacargas disponibles.
export const RECARGAS=[['MC-A3','13:00',40],['MC-F2','15:00',30]];
export function montacargasEnRecarga(ahora){
  const d=String(ahora).slice(0,10),t=aMin(ahora);
  return RECARGAS.filter(([,h,m])=>{const i=aMin(`${d}T${h}:00`);return t>=i&&t<i+m;}).map(([id,h,m])=>({id,tipo:EVENTOS_WMS.MONTACARGAS.tipo,inicio:`${d}T${h}:00`,fin:deMin(aMin(`${d}T${h}:00`)+m),motivo:'Recarga de batería'}));
}

// ---------- Otros productos: ciclo diario automático (no pide permisos, no se asigna a pedidos) ----------
export const CICLO_OTROS=[
  ['06:00','INGRESO',12,'Ingresan 12 lotes (8 seco, 4 frío) a Recepción y van a rack en 20 min'],
  ['10:00','LIBERACION',10,'10 lotes antiguos pasan de Inspección a Liberado y rotan de rack'],
  ['14:00','STAGING',14,'14 lotes pasan de rack a Staging (picking automático 30 min)'],
  ['18:00','SALIDA',14,'Salen los camiones de Otros productos'],
  ['22:00','REABASTECIMIENTO',6,'Reabastecimiento nocturno interno de 6 pallets']
];
// Simulación determinista desde las 00:00 de hace 2 días hasta «ahora». Siempre respeta el 30 % libre de racks y staging.
// ocupadasPropias: Set de posiciones de lotes propios (tienen prioridad). Devuelve lotes con estado y posición.
export function otrosProductos(ahora,ocupadasPropias=new Set()){
  const hoy=String(ahora).slice(0,10),t=aMin(ahora),inicio=sumarDiasISO(hoy,-2);
  const propiasPor=alm=>[...ocupadasPropias].filter(p=>p.startsWith(NAVES[alm].prefijo+'-')).length;
  const max=alm=>Math.floor(capacidad(alm)*(1-RESERVA_LIBRE))-propiasPor(alm);
  const maxStaging=alm=>Math.floor(NAVES[alm].staging*(1-RESERVA_LIBRE));
  let lotes=[],n=0;
  const nuevo=(alm,estado,dia,i)=>({id_lote:`OTR-${alm==='ALM-FRIO'?'F':'A'}-${dia.replaceAll('-','')}-${dos(i)}`,id_producto:alm==='ALM-FRIO'?OTROS.FRIO:OTROS.ATE,almacen:alm,cajas:40+((i*7+n++)%5)*10,estado,ingreso:dia,orden:n});
  // Stock inicial (antes del primer día simulado).
  for(let i=1;i<=18;i++)lotes.push(nuevo(i<=13?'ALM-ATE':'ALM-FRIO','LIBERADO',sumarDiasISO(inicio,-3),i));
  for(let i=1;i<=10;i++)lotes.push(nuevo(i<=7?'ALM-ATE':'ALM-FRIO','EN_INSPECCION',sumarDiasISO(inicio,-1),i));
  const eventos=[];let diferidos=0;
  for(let d=inicio;d<=hoy;d=sumarDiasISO(d,1)){
    for(const [h,tipo,cant] of CICLO_OTROS){
      const te=aMin(`${d}T${h}:00`);if(te>t)break;
      eventos.push({fecha:`${d}T${h}:00`,tipo,cantidad:cant});
      const enRack=alm=>lotes.filter(l=>l.almacen===alm&&['EN_RECEPCION','EN_INSPECCION','LIBERADO'].includes(l.estado)).length;
      if(tipo==='INGRESO'){
        for(let i=1;i<=12;i++){const alm=i<=8?'ALM-ATE':'ALM-FRIO';if(enRack(alm)>=max(alm)){diferidos++;continue;}
          const l=nuevo(alm,t<te+20?'EN_RECEPCION':'EN_INSPECCION',d,i);l.desde=`${d}T${h}:00`;lotes.push(l);}
      }else if(tipo==='LIBERACION'){
        lotes.filter(l=>l.estado==='EN_INSPECCION'&&l.ingreso<d).sort((a,b)=>a.orden-b.orden).slice(0,cant).forEach(l=>{l.estado='LIBERADO';l.rotado=true;});
      }else if(tipo==='STAGING'){
        const cupo={'ALM-ATE':maxStaging('ALM-ATE'),'ALM-FRIO':maxStaging('ALM-FRIO')};let k=0;
        for(const l of lotes.filter(l=>l.estado==='LIBERADO').sort((a,b)=>a.orden-b.orden)){if(k>=cant)break;if(cupo[l.almacen]<=0)continue;cupo[l.almacen]--;k++;l.estado=t<te+30?'EN_PICKING':'STAGING';l.desde=`${d}T${h}:00`;}
      }else if(tipo==='SALIDA'){
        lotes=lotes.filter(l=>!['STAGING','EN_PICKING'].includes(l.estado));
      }else if(tipo==='REABASTECIMIENTO'){
        lotes.filter(l=>l.estado==='LIBERADO').slice(0,cant).forEach(l=>{l.rotado=!l.rotado;});
      }
    }
  }
  // Posiciones: los Otros llenan desde el fondo, sin tocar posiciones de lotes propios.
  for(const alm of Object.keys(NAVES)){
    const ocup=new Set([...ocupadasPropias]);let s=0;
    for(const l of lotes.filter(l=>l.almacen===alm)){
      if(['STAGING','EN_PICKING'].includes(l.estado)){l.posicion=`ST-${NAVES[alm].prefijo}-${dos(++s)}`;continue;}
      if(l.estado==='EN_RECEPCION'){l.posicion=`REC-${NAVES[alm].prefijo}`;continue;}
      const p=asignarPosicion(alm,ocup,true);l.posicion=p;if(p)ocup.add(p);
    }
  }
  const totales={};
  for(const alm of Object.keys(NAVES)){
    const ls=lotes.filter(l=>l.almacen===alm);
    totales[alm]={lotes:ls.length,cajas:ls.reduce((s,l)=>s+l.cajas,0),recepcion:ls.filter(l=>l.estado==='EN_RECEPCION').length,
      inspeccion:ls.filter(l=>l.estado==='EN_INSPECCION').length,liberados:ls.filter(l=>l.estado==='LIBERADO').length,staging:ls.filter(l=>['STAGING','EN_PICKING'].includes(l.estado)).length};
  }
  return {lotes,totales,eventos,diferidos};
}

// Ocupación de racks y staging por nave (propios + otros) y montacargas libres. Garantiza el 30 % libre.
export function ocupacion(lotesPropios,otros,ahora){
  const r={};
  const recarga=montacargasEnRecarga(ahora).map(x=>x.id);
  for(const [alm,n] of Object.entries(NAVES)){
    const prop=lotesPropios.filter(l=>l.almacen===alm&&/^[FA]-\d{2}-\d{2}$/.test(l.posicion||'')&&!['DESPACHADO','BLOQUEADO'].includes(l.estado_wms)).length;
    const otr=otros.lotes.filter(l=>l.almacen===alm&&/^[FA]-\d{2}-\d{2}$/.test(l.posicion||'')).length;
    const st=otros.lotes.filter(l=>l.almacen===alm&&String(l.posicion).startsWith('ST-')).length;
    const disponibles=n.montacargas.filter(m=>!recarga.includes(m));
    // Otros nunca usan el primer montacargas disponible: queda libre para los pedidos de leche.
    const ocupados=otrosActivos(otros,ahora,alm)?Math.min(disponibles.length-1,n.montacargas.length-1):0;
    r[alm]={capacidad:capacidad(alm),propios:prop,otros:otr,libre_pct:Math.round(100*(1-(prop+otr)/capacidad(alm))),
      staging:{capacidad:n.staging,otros:st,libre_pct:Math.round(100*(1-st/n.staging))},
      montacargas:{total:n.montacargas.length,en_recarga:n.montacargas.filter(m=>recarga.includes(m)),disponibles:disponibles.length,usados_otros:Math.max(0,ocupados),libres_pedidos:disponibles.length-Math.max(0,ocupados)}};
  }
  return r;
}
// ¿Hay una tarea de Otros en curso en esa nave? (ingreso 06:00–06:20, liberación 10:00–10:15, staging 14:00–14:30, salida 18:00–18:30, reabastecimiento 22:00–22:25)
export const VENTANAS_OTROS={INGRESO:20,LIBERACION:15,STAGING:30,SALIDA:30,REABASTECIMIENTO:25};
export function tareaOtros(ahora){
  const d=String(ahora).slice(0,10),t=aMin(ahora);
  for(const [h,tipo,cant,texto] of CICLO_OTROS){const i=aMin(`${d}T${h}:00`),m=VENTANAS_OTROS[tipo];if(t>=i&&t<i+m)return {tipo,cantidad:cant,texto,inicio:`${d}T${h}:00`,pct:(t-i)/m};}
  return null;
}
export const otrosActivos=(otros,ahora)=>!!tareaOtros(ahora);
