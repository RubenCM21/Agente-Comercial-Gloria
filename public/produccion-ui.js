// Vista del plan de producción (OP con horario, máquinas y avance en vivo) y calendario de mantenimiento de planta.
// Usa el reloj operativo: fecha de la simulación + hora actual de Lima.
import {LINEAS_OP,HORIZONTE_DIAS,detalleMaquinas,estadoOP,estadoOT,mantenimientos,sumarDiasISO,aMin,horaDe} from './produccion-plan.js?v=2';

export function ahoraOperativo(fecha){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
  return `${fecha}T${p.hour==='24'?'00':p.hour}:${p.minute}:${p.second}`;
}
const dur=min=>{const s=Math.round(min*60),h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=s%60;return `${h?h+' h ':''}${m} min${r?` ${r} s`:''}`;};
const horasDe=iso=>String(iso||'').slice(11,19);
const esOP=p=>p.inicio&&!String(p.id_plan).startsWith('INSP-');
const claseFase={PROGRAMADA:'neutral',EN_PROCESO:'success',RECEPCION:'warn',CUARENTENA:'warn',DISPONIBLE:'success'};

function maquinaActiva(op,ahora){
  const t=aMin(ahora);
  return detalleMaquinas(op.id_producto,op.cajas,op.inicio).filter(m=>t>=aMin(m.ingreso)&&t<aMin(m.ultima_salida)).map(m=>m.nombre);
}
function textoVivo(op,ahora){
  const e=estadoOP(op,ahora);
  const extra=e.fase==='EN_PROCESO'?` · ${Math.round(e.pct*100)} % · ${e.fabricadas}/${op.cajas} cajas paletizadas${maquinaActiva(op,ahora).length?` · en ${maquinaActiva(op,ahora).join(', ')}`:''}`
    :e.fase==='CUARENTENA'?` · Calidad ${Math.round(e.pct_calidad*100)} %`:'';
  return {e,texto:e.texto+extra,pct:e.fase==='CUARENTENA'?e.pct_calidad:e.pct};
}
function filaOP(op,h,ahora){
  const c=LINEAS_OP[op.id_producto],v=textoVivo(op,ahora),asig=Number(op.asignadas||0),libres=Math.max(0,Number(op.cajas)-asig);
  const maq=detalleMaquinas(op.id_producto,op.cajas,op.inicio).map(m=>`<tr data-maq="${h.esc(op.id_plan)}|${h.esc(m.codigo)}"><td>${h.esc(m.codigo)}</td><td>${h.esc(m.nombre)}</td><td>${horasDe(m.ingreso)}</td><td>${horasDe(m.ultima_salida)}</td><td>${dur(m.ventana_min)}</td><td data-maq-estado></td></tr>`).join('');
  return `<section class="card op-card" data-op-live="${h.esc(op.id_plan)}">
    <div class="op-head"><div><b>${h.esc(op.referencia_pp_pi||op.id_plan)}</b> · ${h.esc(c?.nombre||op.producto)} · ${h.esc(op.linea||c?.linea||'')}<br><small>Lote ${h.esc(op.lote||'por asignar')}</small></div>
      <span class="badge ${claseFase[v.e.fase]||'neutral'}" data-op-fase>${h.esc(v.e.texto)}</span></div>
    <div class="op-grid">
      <span><small>Horario</small><b>${horaDe(op.inicio)} – ${horasDe(op.fin)}</b><em>${dur(aMin(op.fin)-aMin(op.inicio))}</em></span>
      <span><small>Cajas</small><b>${op.cajas}</b><em>${asig} reservadas · ${libres} libres</em></span>
      <span><small>Recepción WMS (cuarentena)</small><b>${horasDe(op.recepcion_fin)}</b><em>${h.day(op.recepcion_fin)}</em></span>
      <span><small>Disponible estimado</small><b>${h.day(op.disponible_estimado)} ${horaDe(op.disponible_estimado)}</b><em>Calidad ${c?.calidad_h||'—'} h</em></span>
      <span><small>Entrega comercial desde</small><b>${h.day(op.entrega_desde)}</b><em>1 día después del disponible</em></span>
    </div>
    <div class="op-barra"><i data-op-barra style="width:${Math.round(v.pct*100)}%"></i></div><p class="op-vivo" data-op-texto>${h.esc(v.texto)}</p>
    <details><summary>Máquinas de la ruta (${c?.maquinas.length||0})</summary><div class="table-wrap"><table class="data-table"><thead><tr><th>Código</th><th>Máquina</th><th>Ingreso</th><th>Última salida</th><th>Ventana del lote</th><th>Ahora</th></tr></thead><tbody>${maq}</tbody></table></div></details>
  </section>`;
}
export function vistaProduccion(datos,h,fecha){
  const ahora=ahoraOperativo(fecha),planes=datos.planes||[];
  const ops=planes.filter(esOP).sort((a,b)=>a.inicio.localeCompare(b.inicio));
  const cuarentena=planes.filter(p=>String(p.id_plan).startsWith('INSP-')&&Number(p.cajas)>0);
  const sinHorario=planes.filter(p=>!p.inicio&&!String(p.id_plan).startsWith('INSP-'));
  const dias=[...new Set(ops.map(o=>o.inicio.slice(0,10)))];
  const ot=mantenimientos(fecha,sumarDiasISO(fecha,HORIZONTE_DIAS));
  const porDia=dias.map(d=>{
    const delDia=ops.filter(o=>o.inicio.slice(0,10)===d),mt=ot.filter(e=>e.fecha===d);
    return `<h2 class="section-title">${h.day(d)} <small class="op-dia-nota">${delDia.length} OP${mt.length?` · ${mt.length} OT de mantenimiento ese día (sin cruce con las OP)`:''}</small></h2>${delDia.map(o=>filaOP(o,h,ahora)).join('')}`;
  }).join('');
  const cuar=cuarentena.length?`<h2 class="section-title">Lotes en cuarentena</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Lote</th><th>Producto</th><th>Cajas</th><th>Fabricado</th><th>Disponible estimado</th><th>Entrega desde</th></tr></thead><tbody>${cuarentena.map(p=>`<tr><td>${h.esc(p.lote||p.id_plan)}</td><td>${h.esc(p.producto)}</td><td>${p.cajas}</td><td>${p.fin?h.day(p.fin)+' '+horaDe(p.fin):'—'}</td><td>${p.disponible_estimado?h.day(p.disponible_estimado)+' '+horaDe(p.disponible_estimado):h.day(p.fecha_disponibilidad)}</td><td>${h.day(p.entrega_desde)}</td></tr>`).join('')}</tbody></table></div>`:'';
  return `${h.head('▥','Plan de producción (PP-PI)','Órdenes de producción de los próximos días, con horario por máquina, avance en vivo y disponible estimado.')}
  <div class="card op-reloj"><span>🕒 Reloj operativo: <b data-reloj-op>${h.day(ahora)} ${horasDe(ahora)}</b></span><span>Horizonte: ${HORIZONTE_DIAS} días · Las OP se programan en horarios sin cruce con mantenimientos ni liberaciones.</span></div>
  ${porDia||'<div class="notice">No hay OP programadas en el horizonte.</div>'}${sinHorario.length?`<div class="notice warn">${sinHorario.length} OP sin horario asignado (sesión anterior a la programación detallada).</div>`:''}${cuar}
  <div class="notice warn" style="margin-top:14px">Terminar una OP no libera el lote: entra a cuarentena y Calidad lo libera tras su análisis (fresca 50 h, UHT 180 h, evaporada 192 h). Comercial ofrece la entrega desde el día hábil siguiente al disponible estimado. Parámetros académicos de simulación.</div>`;
}
export function vistaMantenimientoPlan(h,fecha){
  const ahora=ahoraOperativo(fecha),ot=mantenimientos(fecha,sumarDiasISO(fecha,HORIZONTE_DIAS));
  return `${h.head('🛠','Mantenimiento de planta','Calendario semanal y mensual de mantenimiento preventivo e inspecciones por condición.')}
  <div class="card op-reloj"><span>🕒 Reloj operativo: <b data-reloj-op>${h.day(ahora)} ${horasDe(ahora)}</b></span><span>Las OP de producción se programan fuera de estas ventanas (mantenimiento + liberación posterior).</span></div>
  <div class="table-wrap"><table class="data-table"><thead><tr><th>Fecha</th><th>OT</th><th>Equipo</th><th>Tipo</th><th>Inicio</th><th>Fin técnico</th><th>Disponible</th><th>Estado</th></tr></thead><tbody>${ot.map(e=>{const s=estadoOT(e,ahora);return `<tr data-ot-live="${h.esc(e.id)}" data-ot-ini="${e.inicio}" data-ot-fin="${e.fin_tecnico}" data-ot-disp="${e.disponible}" data-ot-tipo="${h.esc(e.tipo)}"><td>${h.day(e.fecha)}</td><td>${h.esc(e.codigo)} <small>${h.esc(e.frecuencia)}</small></td><td>${h.esc(e.equipo)}</td><td>${h.esc(e.tipo)}</td><td>${horaDe(e.inicio)}</td><td>${horaDe(e.fin_tecnico)} <small>(${e.mtto_min} min)</small></td><td>${horaDe(e.disponible)} <small>(+${e.liberacion_min} min)</small></td><td data-ot-estado>${h.esc(s.texto)}</td></tr>`;}).join('')}</tbody></table></div>
  <div class="notice" style="margin-top:14px">El mantenimiento mecánico de camiones y cisternas corresponde a Raciemsa o a los transportistas; no figura en este calendario. Las inspecciones por condición registran resultado conforme en el escenario normal.</div>`;
}
// Actualiza en vivo (cada segundo) la vista abierta, sin volver a dibujarla.
export function actualizarEnVivo(datos,fecha){
  const ahora=ahoraOperativo(fecha);
  document.querySelectorAll('[data-reloj-op]').forEach(x=>{const d=ahora.slice(0,10).split('-');x.textContent=`${d[2]}/${d[1]}/${d[0]} ${horasDe(ahora)}`;});
  for(const el of document.querySelectorAll('[data-op-live]')){
    const op=(datos.planes||[]).find(p=>p.id_plan===el.dataset.opLive);if(!op)continue;
    const v=textoVivo(op,ahora);
    el.querySelector('[data-op-texto]').textContent=v.texto;el.querySelector('[data-op-barra]').style.width=Math.round(v.pct*100)+'%';
    const b=el.querySelector('[data-op-fase]');b.textContent=v.e.texto;b.className='badge '+(claseFase[v.e.fase]||'neutral');
    const t=aMin(ahora);
    for(const m of detalleMaquinas(op.id_producto,op.cajas,op.inicio)){
      const td=el.querySelector(`[data-maq="${CSS.escape(op.id_plan+'|'+m.codigo)}"] [data-maq-estado]`);
      if(td)td.textContent=t<aMin(m.ingreso)?'—':t<aMin(m.ultima_salida)?'● Procesando':'✓ Terminado';
    }
  }
  for(const tr of document.querySelectorAll('[data-ot-live]')){
    const s=estadoOT({inicio:tr.dataset.otIni,fin_tecnico:tr.dataset.otFin,disponible:tr.dataset.otDisp,tipo:tr.dataset.otTipo},ahora);
    tr.querySelector('[data-ot-estado]').textContent=s.texto;
  }
}
