// Ruta del pedido (guía didáctica): de la negociación al pago, en qué paso está, qué hacer ahora y, si toca esperar,
// hasta qué hora adelantar el reloj. Lee el seguimiento del pedido y la programación por entrega.
import {programa,estadoEtapas,entregas} from './almacen-guia.js?v=2';
import {telemetria} from './tms-modelo.js?v=2';

const hh=iso=>String(iso||'').slice(11,16);
export function rutaPedido(rec,ahora){
  if(!rec?.pedido)return null;
  const c=rec.cifras,E=entregas(rec),p=programa(rec,ahora),et=p?estadoEtapas(rec,p,ahora):[],st=k=>et.find(x=>x.k===k);
  const prod=(rec.produccion||[]).filter(x=>x.estado!=='LIBERADA'),g=(rec.guias||[]).filter(x=>x.transporte?.paradas&&x.estado!=='ENTREGADA').at(-1)||(rec.guias||[]).at(-1);
  const tel=g?.transporte?.paradas&&g.estado==='DESPACHADA'?telemetria(g.transporte,ahora):null;
  const contado=rec.pedido.forma_pago==='CONTADO',cobrado=(rec.facturas||[]).length&&(rec.cuentas_por_cobrar||[]).every(x=>Number(x.saldo)<=0);
  const pasos=[
    {k:'neg',t:'Negociación',hecho:true,vista:'chat'},
    {k:'ped',t:'Pedido confirmado',hecho:true,vista:'pedidos'},
    ...((rec.produccion||[]).length?[{k:'qm',t:'Producción y Calidad',hecho:!prod.length,vista:'ag_almacen'}]:[]),
    {k:'picking',t:'Picking',hecho:st('picking')?.estado==='HECHO',vista:'ag_almacen'},
    {k:'packing',t:'Packing',hecho:st('packing')?.estado==='HECHO',vista:'ag_almacen'},
    {k:'tms',t:'Camión y ruta',hecho:st('plan')?.estado==='HECHO',vista:'ag_transporte'},
    {k:'carga',t:'Carga',hecho:st('carga')?.estado==='HECHO',vista:'ag_almacen'},
    {k:'transito',t:'Tránsito',hecho:st('salida')?.estado==='HECHO'&&!!(tel?.llegada||c.entregado>=E.actual?.acum),vista:'ag_transporte'},
    {k:'entrega',t:'Entrega',hecho:!!E.actual&&c.entregado>=E.actual.acum,vista:'ag_transporte'},
    {k:'pago',t:contado?'Pago al contado':'Factura y cobro',hecho:!!cobrado,vista:'ag_finanzas'}
  ];
  const actual=pasos.find(x=>!x.hecho)||null;
  // Qué hacer ahora (o hasta cuándo esperar).
  let accion=null,esperar=null;
  if(actual){
    const k=actual.k,hito=et.find(x=>x.k===({qm:'picking',picking:'picking',packing:'packing',tms:'plan',carga:'carga',transito:'salida',entrega:'entrega'}[k]||''));
    if(k==='qm')accion='Calidad debe liberar el lote de producción de tu pedido (botón Liberar en el stock de Almacén).';
    else if(k==='picking')accion='Sebastián recoge el pedido: confirma en el chat de Almacén las cajas de cada lote.';
    else if(k==='packing')accion=rec.carga_pendiente&&!rec.embalaje?'Packing y embalaje en curso: confírmalo en el chat de Almacén cuando termine.':'Packing y embalaje del pedido.';
    else if(k==='tms')accion=rec.tms_plan?`Transporte: ${['','elige el camión','confirma la tripulación','elige la ruta'][rec.tms_plan.etapa]||'planifica el traslado'}.`:'Transporte planifica camión, tripulación y ruta.';
    else if(k==='carga')accion=g?.transporte?.carga_confirmada_sim?'Carga lista: en Transporte confirma la partida.':'Almacén carga el camión: confírmalo en el chat cuando termine.';
    else if(k==='transito')accion=g?.estado==='EMITIDA'?'Confirma la partida en Transporte.':'El camión va en camino; sigue su avance en el mapa.';
    else if(k==='entrega')accion='Confirma la entrega al cliente en el chat de Transporte.';
    else if(k==='pago')accion=contado?'Registra el pago al contado en Finanzas.':'Finanzas emite la factura y registra el cobro al vencer el crédito.';
    // Si el paso depende del reloj, se indica hasta qué hora adelantarlo.
    if(hito&&hito.estado==='PROGRAMADO')esperar={hasta:hito.ini,texto:`${hito.t} empieza a las ${hh(hito.ini)}`};
    if(k==='transito'&&tel&&!tel.llegada&&tel.eta)esperar={hasta:tel.eta,texto:`Llegada estimada a las ${hh(tel.eta)}`};
    if(k==='entrega'&&tel&&!tel.llegada&&tel.eta)esperar={hasta:tel.eta,texto:`Llegada estimada a las ${hh(tel.eta)}`};
  }
  return {pasos,actual,accion,esperar,entrega:E.actual,total_entregas:E.lista.length,completo:E.completo};
}
export function htmlRuta(r,h,{abierta=false}={}){
  if(!r)return '';
  const e=h.esc;
  return `<section class="ruta-ped" id="rutaPedido">
    <div class="ruta-pasos">${r.pasos.map((p,i)=>`<button type="button" class="ruta-paso ${p.hecho?'hecho':r.actual?.k===p.k?'actual':''}" data-view="${p.vista}" title="${e(p.t)}"><i>${p.hecho?'✓':i+1}</i><span>${e(p.t)}</span></button>`).join('')}</div>
    <div class="ruta-accion">${r.completo?'<b>✅ Pedido completo: todas las entregas realizadas y cobradas.</b>':`<span class="ruta-ent">Entrega ${r.entrega?.n||1} de ${r.total_entregas||1}</span><b>👉 ${e(r.accion||'')}</b>
      ${r.actual?h.button('Ir →',`data-view="${r.actual.vista}"`,'primary sm'):''}${r.esperar?`<span class="ruta-esp">⏳ ${e(r.esperar.texto)}</span>${h.button('⏩ Adelantar el reloj',`data-ruta-adelantar="${e(r.esperar.hasta)}"`,'outline sm')}`:''}`}</div></section>`;
}
