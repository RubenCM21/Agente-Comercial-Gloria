// Vista de Abastecimiento (MRP + acopio + compras) y Finanzas → CxP. Diseño: cabecera con silos y cobertura,
// mapa de acopio (55 %) + tarjetas de cisternas y OC (45 %), «Más detalle» y chat de abastecimiento.
import {INSUMOS,ENVASES,BOM_ABAS,CALS,FASES_CIS,estadoCisterna,estadoOC} from './abas-modelo.js?v=2';

const S=c=>'S/ '+(Number(c||0)/100).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmt=n=>Number(n||0).toLocaleString('es-PE');
const fh=iso=>iso?`${String(iso).slice(8,10)}/${String(iso).slice(5,7)} ${String(iso).slice(11,16)}`:'—';
const ESTADO_OC={PENDIENTE_APROBACION:['Pendiente de aprobación','warn'],RECHAZADA:['Rechazada','error'],ESPERANDO_ADELANTO:['Espera adelanto 50 %','warn'],EN_TRANSITO:['En tránsito','info'],EN_MUELLE:['Lista para recepción','warn'],EN_RECEPCION:['En recepción / QA','info'],RECIBIDA:['Pendiente de factura','success'],RECIBIDA_PARCIAL:['Recibida parcial · pendiente de factura','warn'],PENDIENTE_PAGO:['CxP pendiente','info'],PAGADA:['Pagada','success']};
export const cisternasAhora=(abas,ahora)=>(abas?.cisternas||[]).map(c=>{const e=estadoCisterna({...c,cal:c.cal_id||c.cal},ahora);return e&&{...c,...e};}).filter(Boolean);
export const ocsAhora=(abas,ahora)=>(abas?.ocs||[]).map(o=>estadoOC(o,ahora)).filter(Boolean);

export function htmlBOM(h){
  return `<header class="wms-modal-head"><div><small>FÓRMULAS TÉCNICAS · BOM POR CAJA</small><h2>Explosión de materiales</h2></div><button class="btn outline sm" data-abas-cerrar>Cerrar</button></header>
  <div class="table-wrap"><table class="data-table"><thead><tr><th>Producto</th>${Object.keys(INSUMOS).map(k=>`<th>${h.esc(k)}</th>`).join('')}</tr></thead><tbody>
  ${Object.entries(BOM_ABAS).map(([p,b])=>`<tr><td><b>${p}</b></td>${Object.keys(INSUMOS).map(k=>`<td>${b[k]?`${b[k]} ${INSUMOS[k].unidad}`:'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="ef-muted">Incluye merma técnica. Los materiales quedan asignados a pie de máquina 2 h antes del inicio de la OP y se descuentan al iniciar. Además, las otras líneas de la planta consumen leche cruda de forma continua (1 200 L/h, supuesto académico).</p>`;
}
export function htmlNuevaOC(h){
  return `<header class="wms-modal-head"><div><small>COMPRAS · OP-ABA-01 VALERIA SOTO</small><h2>Nueva OC manual</h2></div><button class="btn outline sm" data-abas-cerrar>Cerrar</button></header>
  <label class="field">Insumo<select id="abasInsumo">${ENVASES.map(k=>`<option value="${k}">${k} · ${h.esc(INSUMOS[k].nombre)} · ${h.esc(INSUMOS[k].proveedor)}</option>`).join('')}</select></label>
  <label class="field">Cantidad<input id="abasCantidad" type="number" min="1" step="1" value="5000"></label>
  <p class="ef-muted">Queda como propuesta y requiere la aprobación de Compras para emitirse.</p>${h.button('Crear propuesta de OC','data-abas="nueva_oc"','primary')}`;
}
function cabecera(abas,h){
  const inv=abas.inventario,cob=abas.cobertura;
  const silos=inv.silos.map(s=>`<div class="abas-silo" title="${s.id}: ${fmt(s.litros)} de ${fmt(s.capacidad)} L"><div class="abas-silo-tanque"><i style="height:${s.pct}%"></i></div><b>${s.id}</b><small>${fmt(s.litros)} L · ${s.pct} %</small></div>`).join('');
  const lec=inv['INS-LECHE'];
  const sem=ENVASES.map(k=>{const c=cob[k],i=inv[k];return `<div class="abas-sem ${c.semaforo}" title="${h.esc(INSUMOS[k].nombre)} · reorden ${fmt(INSUMOS[k].reorden)}"><i></i><b>${k.replace('INS-','')}</b><span>${fmt(i.stock)} ${INSUMOS[k].unidad}</span><small>cubre ${c.ops}/${c.total} OP${i.asignado?` · ${fmt(i.asignado)} a pie de máquina`:''}</small></div>`;}).join('');
  return `<section class="card abas-top"><div class="abas-silos"><div><small>SILOS DE LECHE CRUDA</small><strong>${fmt(lec.stock)} L</strong><span class="${lec.bajo?'abas-alerta':''}">${lec.bajo?'Bajo el punto de reorden (35 000 L)':'Reorden < 35 000 L'} · 120 000 L de capacidad</span></div>${silos}</div>
    <div class="abas-semaforos">${sem}</div><div class="abas-botones">${h.button('Ver fórmulas BOM','data-abas-modal="bom"','outline sm')}${h.button('+ Nueva OC manual','data-abas-modal="oc"','primary sm')}</div></section>`;
}
export function htmlCisternas(abas,ahora,h){
  const cs=cisternasAhora(abas,ahora).filter(c=>!['RECIBIDA','RECHAZADA'].includes(c.estado)||c.id===cisternasAhora(abas,ahora).at(-1)?.id);
  if(!cs.length)return `<p class="ef-muted">Sin cisternas en curso. El MRP despacha una cuando los silos proyectados a 12 h bajan de 35 000 L.</p>`;
  return cs.map(c=>{const e=h.esc;
    const fases=FASES_CIS.map(([k,t],i)=>`<span class="${i<c.fase?'done':''} ${i===c.fase?'actual':''}">${t}</span>`).join('');
    const pct=Math.round((Math.min(4,c.fase)+(c.fase<4?c.pct_fase/100:0))*25);
    const acc=c.estado==='EN_CALIDAD'?(c.pct_fase>=100?`<div class="abas-acc">${h.button('✅ Aprobar calidad (Ing. Raúl)','data-abas="dictamen" data-aprobar="1" data-cis="'+e(c.id)+'"','primary sm')}<input data-motivo-cis="${e(c.id)}" placeholder="Motivo: acidez, antibióticos…" maxlength="120">${h.button('❌ Rechazar cisterna','data-abas="dictamen" data-cis="'+e(c.id)+'"','danger sm')}</div>`:'<p class="ef-muted">Toma de muestra y análisis en curso (15 min) · Ing. Raúl Medina.</p>'):'';
    const datos=`<div class="abas-datos"><span><small>Origen</small>${e(c.cal.nombre)}</span><span><small>Litros</small>${fmt(c.litros)} L</span><span><small>Temperatura</small>${String((c.temp||3.8).toFixed(1)).replace('.',',')} °C</span><span><small>Ciclo</small>${Math.round((Math.min(4,c.fase)+(c.fase<4?c.pct_fase/100:0))*25)} %</span><span><small>ETA plataforma</small>${fh(c.llegada)}</span></div>`;
    const an=c.analisis&&c.fase>=2?`<p class="ef-muted">Muestra: ${c.analisis.temperatura_c.toFixed(1)} °C · acidez ${c.analisis.acidez_d.toFixed(1)} °D · densidad ${c.analisis.densidad.toFixed(3)} · alcohol ${e(c.analisis.alcohol)} · antibióticos ${e(c.analisis.antibioticos)}</p>`:'';
    return `<article class="abas-card"><div class="abas-card-head"><b>${e(c.id)}</b><span>${e(c.cal.nombre)} · ${fmt(c.litros)} L</span>${h.badge(c.estado==='RECHAZADA'?'Rechazada':c.estado==='RECIBIDA'?'Recibida':c.texto,c.estado==='RECHAZADA'?'error':c.estado==='RECIBIDA'?'success':c.estado==='EN_CALIDAD'?'warn':'info')}</div>
      ${datos}<div class="abas-fases">${fases}</div><div class="wms-mini grande"><i style="width:${pct}%"></i></div><small>${pct} % del ciclo · ${c.estado==='TRANSITO'?`ETA ${fh(c.eta)} · ${String(c.temp.toFixed(1)).replace('.',',')} °C`:c.estado==='DESCARGANDO'?`${fmt(c.litros_descargados)} L ya en silos`:c.texto}</small>${an}${acc}</article>`;}).join('');
}
function tarjetasOC(abas,ahora,h){
  const ocs=ocsAhora(abas,ahora).filter(o=>!['PAGADA','RECHAZADA'].includes(o.estado)).slice(-8).reverse();
  if(!ocs.length)return '<p class="ef-muted">Sin órdenes de compra abiertas. El MRP propone una cuando el inventario proyectado a 48 h baja del punto de reorden.</p>';
  return ocs.map(o=>{const e=h.esc,i=INSUMOS[o.insumo],[t,c]=ESTADO_OC[o.estado]||[o.estado,'neutral'];let acc='';
    if(o.estado==='PENDIENTE_APROBACION')acc=h.button('Aprobar','data-abas="aprobar_oc" data-oc="'+e(o.id_oc)+'"','primary sm')+h.button('Rechazar','data-abas="rechazar_oc" data-oc="'+e(o.id_oc)+'"','outline sm');
    else if(o.estado==='EN_MUELLE')acc=`<details class="abas-form"><summary class="btn primary sm">📦 Registrar recepción y verificación</summary><div class="abas-form-body"><small>Héctor Ramírez (ALM-MP) e Ing. Raúl Medina (calidad)</small>
      <label>Unidades conformes<input type="number" data-conf="${e(o.id_oc)}" value="${o.cantidad}" min="0" max="${o.cantidad}"></label><label>Dañadas / faltantes<input type="number" data-dan="${e(o.id_oc)}" value="0" min="0"></label>
      <label class="ancho">Observación<input data-inc="${e(o.id_oc)}" placeholder="Ej. 200 cajas aplastadas en el pallet 3" maxlength="200"></label>
      <p class="ef-muted">Lo conforme suma al stock al terminar la inspección (45 min). Si hay dañadas o faltantes se emite NC-PROV-${e(o.id_oc)} y se descuenta del importe.</p>${h.button('Confirmar recepción','data-abas="recibir_oc" data-oc="'+e(o.id_oc)+'"','primary sm')}</div></details>`;
    else if(['RECIBIDA','RECIBIDA_PARCIAL'].includes(o.estado))acc=`<div class="abas-factura"><span>Cruce de 3 vías: ${fmt(o.conformes)} × S/ ${i.precio.toFixed(2)} + 18 % IGV = <b>${S(o.neto_cent)}</b></span><input data-ref="${e(o.id_oc)}" value="F001-${8800+Number(o.id_oc.slice(-3))}" maxlength="30" aria-label="Referencia de factura">${h.button('🧾 Validar factura (cruce 3 vías)','data-abas="facturar_oc" data-oc="'+e(o.id_oc)+'"','primary sm')}</div>`;
    else if(o.estado==='ESPERANDO_ADELANTO')acc=h.button('Pagar adelanto en Finanzas','data-view="cxp"','outline sm');
    return `<article class="abas-card"><div class="abas-card-head"><b>${e(o.id_oc)}</b><span>${e(i.nombre)} · ${fmt(o.cantidad)} ${i.unidad} · ${e(i.proveedor)}</span>${h.badge(t,c)}</div>
      ${o.pct!==undefined&&['EN_TRANSITO','EN_RECEPCION'].includes(o.estado)?`<div class="wms-mini grande"><i style="width:${o.pct}%"></i></div><small>${o.pct} % · ${o.estado==='EN_TRANSITO'?`llega ${fh(o.llegada)}`:'inspección de 45 min'}</small>`:`<small>${e(o.texto)} · ${o.origen==='MRP'?'propuesta MRP':'OC manual'} · ${S(o.total_cent)}</small>`}
      ${acc?`<div class="abas-acc">${acc}</div>`:''}</article>`;}).join('');
}
function detalle(abas,ahora,h,abierto){
  const e=h.esc,ocs=ocsAhora(abas,ahora),cs=cisternasAhora(abas,ahora);
  const filas=ocs.map(o=>`<tr><td><b>${e(o.id_oc)}</b><br><small>${o.origen}</small></td><td>${e(INSUMOS[o.insumo].nombre)}<br><small>${e(INSUMOS[o.insumo].proveedor)}</small></td><td>${fmt(o.cantidad)}</td><td>${o.conformes??'—'}</td><td>${o.danadas?`${o.danadas}<br><small>${e(o.incidente||'')}</small>`:'—'}</td><td>${e(INSUMOS[o.insumo].condicion)}</td><td>${S(o.total_cent)}${o.descuento_cent?`<br><small>− ${S(o.descuento_cent)} NC-PROV</small>`:''}</td><td>${S(o.pagado_cent)}</td><td>${(o.documentos||[]).map(d=>`<span class="abas-doc">${e(d.codigo)}</span>`).join(' ')}</td></tr>`).join('');
  const evs=[...ocs.flatMap(o=>(o.eventos||[]).map(x=>({...x,ref:o.id_oc}))),...cs.flatMap(c=>(c.eventos||[]).map(x=>({...x,ref:c.id})))].sort((a,b)=>b.fecha.localeCompare(a.fecha)).slice(0,20);
  return `<details class="card wms-detalle-pedido" id="abasDetalle" ${abierto?'open':''}><summary>+ Más detalle · pedido vs. llegado, reclamos, condiciones, abonos, documentos y evidencia</summary>
    <h3>Órdenes de compra</h3>${filas?`<div class="table-wrap"><table class="data-table"><thead><tr><th>OC</th><th>Insumo</th><th>Pedido</th><th>Conformes</th><th>Dañadas / faltantes</th><th>Condición</th><th>Importe</th><th>Abonado</th><th>Documentos</th></tr></thead><tbody>${filas}</tbody></table></div>`:'<p class="ef-muted">Sin OC aún.</p>'}
    <h3>Cisternas</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Cisterna</th><th>CAL</th><th>Litros</th><th>Estado</th><th>Documentos</th></tr></thead><tbody>${cs.map(c=>`<tr><td><b>${e(c.id)}</b></td><td>${e(c.cal.nombre)}<br><small>${e(c.cal.dir)}</small></td><td>${fmt(c.litros)}</td><td>${e(c.texto)}${c.motivo?`<br><small>${e(c.motivo)}</small>`:''}</td><td>${c.documentos.map(d=>`<span class="abas-doc">${e(d.codigo)}</span>`).join(' ')}</td></tr>`).join('')}</tbody></table></div>
    <h3>Próximas OP y su requerimiento</h3><ul class="tms-eventos">${(abas.proximas_ops||[]).map(o=>`<li><span>${fh(o.inicio)}</span>${e(o.referencia_pp_pi||o.id_plan)} · ${o.id_producto} · ${o.cajas} cajas → ${Object.entries(BOM_ABAS[o.id_producto]||{}).map(([k,v])=>`${fmt(Math.round(v*o.cajas))} ${INSUMOS[k].unidad} ${k.replace('INS-','')}`).join(' · ')}</li>`).join('')||'<li>Sin OP programadas.</li>'}</ul>
    <h3>Evidencia de operaciones</h3><ul class="tms-eventos">${evs.map(x=>`<li><span>${fh(x.fecha)}</span>${e(x.ref)} · ${e(x.actor)} · ${e(x.accion)}</li>`).join('')||'<li>Sin eventos.</li>'}</ul></details>`;
}
function calendario(abas,h){
  const e=h.esc,filas=abas.calendario||[];
  const dia=iso=>new Date(String(iso).slice(0,10)+'T12:00:00Z').toLocaleDateString('es-PE',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'UTC'});
  return `<section class="card ef-panel abas-cal"><h2>📅 Calendario de recepciones y llegadas (próximos 7 días)</h2><p class="ef-muted">Toca una fila para ver su seguimiento paso a paso. Las filas en cursiva son proyecciones (OC por aprobar o cisternas que despachará el MRP).</p>
    ${filas.length?`<div class="table-wrap"><table class="data-table"><thead><tr><th>ETA</th><th>Código</th><th>Proveedor / CAL</th><th>Material y cantidad</th><th>Destino</th><th>Estado</th></tr></thead><tbody>${filas.map(f=>`<tr class="abas-fila ${f.estimada?'estimada':''}" data-abas-seg="${e(f.codigo)}"><td><b>${e(dia(f.eta))}</b> ${e(String(f.eta).slice(11,16))}</td><td>${f.tipo==='CIS'?'🚛':'📦'} ${e(f.codigo)}</td><td>${e(f.origen)}</td><td>${e(f.material)}</td><td>${e(f.destino)}</td><td>${h.badge(f.estado+(f.pct!==undefined?` · ${f.pct} %`:''),f.estimada?'neutral':/muelle|plataforma/i.test(f.estado)?'warn':'info')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="ef-muted">Sin llegadas en los próximos 7 días.</p>'}</section>`;
}
// Seguimiento paso a paso de una OC o cisterna (se abre desde el calendario).
export function htmlSeguimiento(abas,codigo,ahora,h){
  const e=h.esc,id=String(codigo).replace(/ \(MRP\)$/,''),oc=ocsAhora(abas,ahora).find(o=>o.id_oc===id),c=cisternasAhora(abas,ahora).find(x=>x.id===id);
  const paso=(t,hecho,actual,det='')=>`<li class="${hecho?'done':''} ${actual?'actual':''}"><b>${e(t)}</b>${det?`<span>${det}</span>`:''}</li>`;
  let cuerpo;
  if(oc){const i=INSUMOS[oc.insumo],orden=['PENDIENTE_APROBACION','ESPERANDO_ADELANTO','EN_TRANSITO','EN_MUELLE','EN_RECEPCION','RECIBIDA','PENDIENTE_PAGO','PAGADA'],k=orden.indexOf(oc.estado==='RECIBIDA_PARCIAL'?'RECIBIDA':oc.estado);
    cuerpo=`<p>${e(i.nombre)} · ${fmt(oc.cantidad)} ${i.unidad} · ${e(i.proveedor)} · ${e(i.condicion)}</p><ol class="abas-pasos">
      ${paso('Propuesta (MRP o manual)',true,k===0,fh(oc.creada_sim))}${paso('Aprobación de Compras (Valeria Soto)',k>0,false,oc.aprobada_sim?fh(oc.aprobada_sim):'')}
      ${i.adelanto?paso('Adelanto 50 % pagado por Finanzas',k>1,k===1,oc.adelanto_cent?S(oc.adelanto_cent):''):''}
      ${paso(`Tránsito del proveedor (${i.plazo_h} h)`,k>2,k===2,oc.llegada?`llega ${fh(oc.llegada)}${oc.pct!==undefined&&k===2?' · '+oc.pct+' %':''}`:'')}
      ${paso('En muelle ALM-MP',k>3,k===3)}${paso('Recepción física y calidad (45 min · Héctor y Raúl)',k>4,k===4,oc.conformes!=null?`${fmt(oc.conformes)} conformes · ${fmt(oc.danadas||0)} dañadas/faltantes${oc.danadas?' · NC-PROV-'+e(oc.id_oc):''}`:'')}
      ${paso('Factura validada (cruce de 3 vías) → CxP',k>5,k===5,oc.factura?`${e(oc.factura)} · ${S(oc.neto_cent)}`:'')}${paso('Pago en Finanzas',k>6,k===6,oc.pagado_cent?`abonado ${S(oc.pagado_cent)}`:'')}</ol>`;
    cuerpo+=`<h3>Evidencia</h3><ul class="tms-eventos">${(oc.eventos||[]).map(x=>`<li><span>${fh(x.fecha)}</span>${e(x.actor)} · ${e(x.accion)}</li>`).join('')||'<li>Sin eventos.</li>'}</ul>`;}
  else if(c){cuerpo=`<p>${e(c.cal.nombre)} (${e(c.cal.dir)}) → Planta Huachipa · ${fmt(c.litros)} L</p><ol class="abas-pasos">
      ${paso('Llenado y enfriamiento en CAL (30 min) · GRA-'+c.id,c.fase>0,c.fase===0,fh(c.despacho_sim))}${paso(`Tránsito a Planta Huachipa (${c.cal.km} km)`,c.fase>1,c.fase===1,`ETA ${fh(c.llegada)}`)}
      ${paso('Calidad en plataforma (≤ 4 °C, acidez 14–18 °D, densidad, alcohol, antibióticos)',c.fase>2,c.fase===2,c.analisis?`${c.analisis.temperatura_c.toFixed(1)} °C · ${c.analisis.acidez_d.toFixed(1)} °D · ${e(c.analisis.antibioticos)}`:'')}
      ${paso('Trasvase a silos MP-* (35 min)',c.fase>3,c.fase===3,c.litros_descargados?fmt(c.litros_descargados)+' L':'')}${paso('TRL-'+c.id+' y liquidación a Finanzas (CXP-TRL)',c.fase>=4,false,c.estado==='RECHAZADA'?'Rechazada: '+e(c.motivo||''):'')}</ol>
      <h3>Evidencia</h3><ul class="tms-eventos">${(c.eventos||[]).map(x=>`<li><span>${fh(x.fecha)}</span>${e(x.actor)} · ${e(x.accion)}</li>`).join('')||'<li>Sin eventos.</li>'}</ul>`;}
  else cuerpo=`<p>Llegada proyectada por el MRP: aún no existe. Se crea automáticamente cuando el inventario proyectado lo requiera (o la creas tú con «+ Nueva OC manual» / «Programar cisterna»).</p>`;
  return `<header class="wms-modal-head"><div><small>MÁS DETALLE · SEGUIMIENTO</small><h2>${e(codigo)}</h2></div><button class="btn outline sm" data-abas-cerrar>Cerrar</button></header>${cuerpo}`;
}
export function vistaAbas(abas,h,ui={}){
  const e=h.esc,head=h.head('▤','Abastecimiento · MRP, acopio y compras','Leche cruda desde los CAL, insumos de envase y aditivos · Planta Huachipa');
  if(ui.error)return head+`<div class="notice error">${e(ui.error)}</div>`;
  if(!abas||abas.sin_iniciar)return head+'<div class="loader"><div class="spin"></div><p>Cargando abastecimiento…</p></div>';
  const hist=abas.historico?`<div class="wms-historico" style="margin-bottom:12px"><b>Modo histórico · ${fh(ui.ahora)}</b> Se ocultan cisternas, OC, recepciones, reclamos, facturas y pagos posteriores. Vuelve al presente simulado (control de fecha/hora en Almacén) para operar.</div>`:'';
  const chat=`<section class="card ef-panel ef-wms-chat"><h2>Chat SIE · Abastecimiento</h2><p class="ef-muted">Valeria Soto (compras) · Héctor Ramírez (ALM-MP) · Ing. Raúl Medina (calidad de MP)</p><div class="chat-messages">${[{rol:'agente',texto:'Hola. Pregúntame «¿Cómo va el abastecimiento?», «Ver fórmulas», «Aprobar OC-2026-001», «Consolidar compras», «Aprobar cisterna CIS-001», «Recibir OC-2026-001: 9500 conformes, 500 dañadas» o «Facturar OC-2026-001 ref F001-8820».'},...(abas.chat||[])].map(m=>`<div class="chat-row ${m.rol==='usuario'?'client':''}">${m.rol==='usuario'?'':'<div class="avatar">A</div>'}<div class="bubble">${e(m.texto)}</div></div>`).join('')}</div>
    <div class="ef-shortcuts">${['¿Cómo va el abastecimiento?','Ver fórmulas','Consolidar compras'].map(m=>h.button(m,`data-abas-msg="${e(m)}"`,'outline')).join('')}</div><form class="composer" id="abasChatForm"><textarea name="mensaje" required maxlength="500" aria-label="Mensaje de abastecimiento" placeholder="Ej. Aprobar cisterna CIS-001"></textarea><button type="submit" aria-label="Enviar">➤</button></form></section>`;
  return head+hist+cabecera(abas,h)+`<div class="abas-grid"><section class="card tms-mapa-card"><div class="tms-incidentes"><small>ACOPIO DE LECHE CRUDA · PROGRAMAR CISTERNA</small>${CALS.map(c=>h.button(`${c.id} · ${c.km} km`,`data-abas="programar" data-cal="${c.id}"`,'outline sm')).join('')}</div><div id="abasMapaHost" class="tms-mapa-host"></div></section>
    <div class="abas-col"><section class="card ef-panel"><h2>Cisternas activas</h2><div id="abasCisternas">${htmlCisternas(abas,ui.ahora,h)}</div></section><section class="card ef-panel"><h2>Órdenes de compra</h2><div id="abasOCs">${tarjetasOC(abas,ui.ahora,h)}</div></section></div></div>
    ${calendario(abas,h)}${detalle(abas,ui.ahora,h,ui.detalle)}${chat}<dialog class="wms-modal" id="abasModal"></dialog>`;
}
// Finanzas → CxP: obligaciones de abastecimiento con condición, descuento por reclamo, abonos y saldo.
export function vistaCxPAbas(abas,h,ui={}){
  const e=h.esc,head=h.head('▤','Finanzas · Cuentas por pagar','Proveedores de insumos y centros de acopio · abonos parciales o pago total');
  if(!abas||abas.sin_iniciar)return head+(ui.error?`<div class="notice error">${e(ui.error)}</div>`:'<div class="loader"><div class="spin"></div><p>Cargando…</p></div>');
  const cx=abas.cxp||[],saldo=cx.reduce((s,x)=>s+x.saldo_cent,0);
  return head+`<div class="toolbar">${h.button('Ver Abastecimiento','data-view="compras"','outline')}</div><div class="ef-kpis"><div class="card ef-kpi"><small>Saldo por pagar</small><strong>${S(saldo)}</strong></div><div class="card ef-kpi"><small>Cuentas</small><strong>${cx.length}</strong></div></div>`+
    (cx.length?cx.map(x=>`<section class="card ef-panel"><h2>${e(x.id)} · ${e(x.proveedor)}</h2><p>${e(x.concepto)}</p>
      <div class="abas-cxp"><div><small>Condición</small><b>${e(x.condicion)}</b></div><div><small>Vence</small><b>${e(x.vencimiento||'—')}</b></div><div><small>Monto original</small><b>${S(x.original_cent)}</b></div><div><small>Descuento nota de reclamo</small><b>${x.descuento_cent?'− '+S(x.descuento_cent):'—'}</b></div><div><small>Abonos</small><b>${S(x.pagado_cent)}</b></div><div><small>Saldo pendiente</small><b>${S(x.saldo_cent)}</b></div></div>
      ${x.factura?`<p class="ef-muted">Factura ${e(x.factura)}</p>`:''}${(x.abonos||[]).map(a=>`<p class="ef-muted">${fh(a.fecha)} · ${e(a.referencia)} · ${S(a.monto_cent)}</p>`).join('')}
      ${x.saldo_cent>0?`<div class="abas-acc"><input type="number" step="0.01" data-abono-monto="${e(x.id)}" value="${(x.saldo_cent/100).toFixed(2)}"><input data-abono-ref="${e(x.id)}" placeholder="Referencia de pago" maxlength="40">${h.button('Registrar abono / pago','data-abas="abonar" data-cxp="'+e(x.id)+'"','primary sm')}</div>`:h.badge(x.estado==='ADELANTO_PAGADO'?'Adelanto pagado':'Pagada','success')}</section>`).join(''):'<div class="card empty">Aún no hay cuentas por pagar de abastecimiento.</div>');
}
