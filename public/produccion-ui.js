// Producción (PP-PI): OP desde el inicio hasta la entrega del lote a almacén.
// La cuarentena, la recepción en almacén y la liberación de Calidad se ven en Almacén, no aquí.
// Reloj operativo: fecha de la simulación + hora actual de Lima.
import {LINEAS_OP,HORIZONTE_DIAS,detalleMaquinas,aMin,horaDe} from './produccion-plan.js?v=3';
import {svgMaquina} from './maquinas-svg.js?v=1';

export function ahoraOperativo(fecha){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
  return `${fecha}T${p.hour==='24'?'00':p.hour}:${p.minute}:${p.second}`;
}
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const hms=iso=>{const t=String(iso||'').slice(11,19);return t.endsWith(':00')?t.slice(0,5):t;};
const dmy=iso=>{const d=String(iso||'').slice(0,10).split('-');return d.length===3?`${d[2]}/${d[1]}/${d[0]}`:'—';};
const DIAS=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const diaNombre=iso=>DIAS[new Date(String(iso).slice(0,10)+'T12:00:00Z').getUTCDay()];
const dur=min=>{const s=Math.round(min*60),h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=s%60;return `${h?h+' h ':''}${m} min${r?` ${r} s`:''}`;};
const esOP=p=>p.inicio&&!String(p.id_plan).startsWith('INSP-');

// Estado de producción (solo fabricación): programada, en proceso o entregada a almacén.
export function estadoProduccion(op,ahora){
  const t=aMin(ahora),ini=aMin(op.inicio),fin=aMin(op.fin),c=LINEAS_OP[op.id_producto];
  if(t<ini)return {fase:'PROGRAMADA',texto:'Programada',pct:0,fabricadas:0};
  if(t<fin){const fab=Math.max(0,Math.min(Number(op.cajas),Math.floor((t-ini-c.transito)*c.R)));return {fase:'EN_PROCESO',texto:'En proceso',pct:(t-ini)/(fin-ini),fabricadas:fab};}
  return {fase:'ENTREGADA',texto:'Entregada a almacén',pct:1,fabricadas:Number(op.cajas)};
}
const claseFase={PROGRAMADA:'neutral',EN_PROCESO:'warn',ENTREGADA:'success'};
const estadoMaquina=(m,t)=>t<aMin(m.ingreso)?['espera','En espera']:t<aMin(m.ultima_salida)?['activa','Procesando']:['lista','Terminado'];

let ultimo={datos:null,fecha:null,abierta:null};

export function vistaProduccion(datos,h,fecha){
  ultimo={...ultimo,datos,fecha};
  const ahora=ahoraOperativo(fecha);
  const ops=(datos.planes||[]).filter(esOP).sort((a,b)=>a.inicio.localeCompare(b.inicio));
  const sinHorario=(datos.planes||[]).filter(p=>!p.inicio&&!String(p.id_plan).startsWith('INSP-'));
  const resumen=Object.entries(LINEAS_OP).map(([id,c])=>{const o=ops.filter(x=>x.id_producto===id);return `<div class="pp-kpi"><span class="pp-dot pp-${c.cod.toLowerCase()}"></span><div><small>${esc(c.linea)} · ${esc(c.nombre)}</small><b>${o.length} OP · ${o.reduce((a,x)=>a+Number(x.cajas),0)} cajas</b><em>${c.R*60} cajas/h · OP ${c.min}–${c.max} cajas</em></div></div>`;}).join('');
  let diaPrevio='';
  const filas=ops.map(op=>{
    const c=LINEAS_OP[op.id_producto],e=estadoProduccion(op,ahora),dia=op.inicio.slice(0,10);
    const sep=dia!==diaPrevio?`<tr class="pp-sep"><td colspan="9">${diaNombre(dia)} ${dmy(dia)}</td></tr>`:'';diaPrevio=dia;
    return `${sep}<tr data-op-fila="${esc(op.id_plan)}">
      <td><b>${esc(op.referencia_pp_pi||op.id_plan)}</b><small class="pp-sub">${esc(op.lote||'')}</small></td>
      <td><span class="pp-dot pp-${c.cod.toLowerCase()}"></span>${esc(c.nombre)}<small class="pp-sub">${esc(op.linea||c.linea)}</small></td>
      <td class="pp-num">${hms(op.inicio)} – ${hms(op.fin)}</td>
      <td class="pp-num">${dur(aMin(op.fin)-aMin(op.inicio))}</td>
      <td class="pp-num">${op.cajas}</td>
      <td class="pp-num" data-op-fab>${e.fabricadas}</td>
      <td><span class="badge ${claseFase[e.fase]}" data-op-estado>${e.texto}</span></td>
      <td><div class="pp-barra"><i data-op-barra style="width:${Math.round(e.pct*100)}%"></i></div><small class="pp-sub" data-op-pct>${Math.round(e.pct*100)} %</small></td>
      <td><button type="button" class="btn sm secondary" data-op-detalle="${esc(op.id_plan)}">Detalle</button></td></tr>`;
  }).join('');
  return `${h.head('▥','Producción · Órdenes de producción','Programación de las OP de los próximos días y su avance hasta la entrega del lote a almacén.')}
  <div class="card pp-reloj"><div><small>RELOJ OPERATIVO</small><b data-reloj-op>${diaNombre(ahora)} ${dmy(ahora)} · ${String(ahora).slice(11,19)}</b></div><div><small>HORIZONTE</small><b>${HORIZONTE_DIAS} días</b></div><div><small>REGLA</small><b>Sin cruces con mantenimiento ni liberaciones</b></div></div>
  <div class="pp-kpis">${resumen}</div>
  <div class="table-wrap pp-tabla"><table class="data-table"><thead><tr><th>OP · Lote</th><th>Producto · Línea</th><th>Horario</th><th>Duración</th><th>Cajas plan.</th><th>Cajas fabricadas</th><th>Estado</th><th>Avance</th><th></th></tr></thead><tbody>${filas||'<tr><td colspan="9">No hay OP programadas.</td></tr>'}</tbody></table></div>
  ${sinHorario.length?`<div class="notice warn" style="margin-top:12px">${sinHorario.length} OP sin horario (simulación anterior a la programación detallada). Abre una simulación nueva.</div>`:''}
  <p class="pp-nota">Al terminar la OP, el lote se entrega a almacén. Su recepción, cuarentena y liberación de Calidad se siguen en Almacén.</p>`;
}

function htmlDetalle(op,ahora){
  const c=LINEAS_OP[op.id_producto],e=estadoProduccion(op,ahora),t=aMin(ahora);
  const maq=detalleMaquinas(op.id_producto,op.cajas,op.inicio),ini=aMin(op.inicio),fin=aMin(op.fin),total=fin-ini;
  const pos=x=>((aMin(x)-ini)/total*100).toFixed(2);
  const marcador=t>=ini&&t<=fin?`<span class="pp-ahora" style="left:${((t-ini)/total*100).toFixed(2)}%"></span>`:'';
  const filas=maq.map(m=>{const [cl,tx]=estadoMaquina(m,t);return `<div class="pp-gantt-fila"><div class="pp-gantt-maq">${svgMaquina(m.nombre,'sm')}<div><b>${esc(m.codigo)}</b><small>${esc(m.nombre)}</small></div></div>
    <div class="pp-gantt-pista">${marcador}<span class="pp-gantt-barra ${cl}" style="left:${pos(m.ingreso)}%;width:${(pos(m.ultima_salida)-pos(m.ingreso)).toFixed(2)}%"></span></div>
    <div class="pp-gantt-hora">${hms(m.ingreso)} → ${hms(m.ultima_salida)}<small>${dur(m.ventana_min)} · <span class="pp-est ${cl}">${tx}</span></small></div></div>`;}).join('');
  return `<div class="modal-head"><h2>${esc(op.referencia_pp_pi||op.id_plan)} · ${esc(c.nombre)}</h2><button class="close-x" data-op-cerrar aria-label="Cerrar">×</button></div>
  <div class="modal-body">
    <div class="pp-det-resumen">
      <div><small>Lote</small><b>${esc(op.lote||'—')}</b></div><div><small>Línea</small><b>${esc(op.linea||c.linea)}</b></div>
      <div><small>Fecha</small><b>${diaNombre(op.inicio)} ${dmy(op.inicio)}</b></div><div><small>Horario</small><b>${hms(op.inicio)} – ${hms(op.fin)}</b></div>
      <div><small>Cajas planificadas</small><b>${op.cajas}</b></div><div><small>Cajas fabricadas</small><b>${e.fabricadas}</b></div>
      <div><small>Velocidad</small><b>${c.R} cajas/min</b></div><div><small>Duración</small><b>${dur(total)}</b><em>tránsito ${c.transito} min + ${dur(op.cajas/c.R)} de flujo</em></div>
    </div>
    <div class="pp-det-estado"><span class="badge ${claseFase[e.fase]}">${e.texto}</span><div class="pp-barra grande"><i style="width:${Math.round(e.pct*100)}%"></i></div><b>${Math.round(e.pct*100)} %</b></div>
    <h3 class="pp-h3">Recorrido del lote por máquina</h3>
    <div class="pp-gantt"><div class="pp-gantt-escala"><span>${hms(op.inicio).slice(0,5)}</span><span>${hms(op.fin).slice(0,5)}</span></div>${filas}</div>
    <p class="pp-nota">Las máquinas trabajan en flujo continuo y se superponen: el lote entra a cada una con su desfase y sale tras su tránsito más el tiempo de flujo (Q/R). ${e.fase==='ENTREGADA'?'El lote ya fue entregado a almacén.':'Al salir de la paletizadora, el lote se entrega a almacén.'}</p>
  </div>`;
}
export function abrirDetalleOP(id){
  const op=(ultimo.datos?.planes||[]).find(p=>p.id_plan===id);if(!op)return;
  let d=document.getElementById('opDialog');
  if(!d){d=document.createElement('dialog');d.id='opDialog';d.className='modal pp-dialog';document.body.appendChild(d);
    d.addEventListener('click',e=>{if(e.target.closest('[data-op-cerrar]'))d.close();});d.addEventListener('close',()=>{ultimo.abierta=null;});}
  ultimo.abierta=id;d.innerHTML=htmlDetalle(op,ahoraOperativo(ultimo.fecha));if(!d.open)d.showModal();
}
// Actualización en vivo (cada segundo) de la tabla y del detalle abierto.
export function actualizarProduccion(datos,fecha){
  ultimo={...ultimo,datos,fecha};
  const ahora=ahoraOperativo(fecha);
  document.querySelectorAll('[data-reloj-op]').forEach(x=>{x.textContent=`${diaNombre(ahora)} ${dmy(ahora)} · ${String(ahora).slice(11,19)}`;});
  for(const tr of document.querySelectorAll('[data-op-fila]')){
    const op=(datos.planes||[]).find(p=>p.id_plan===tr.dataset.opFila);if(!op)continue;
    const e=estadoProduccion(op,ahora),b=tr.querySelector('[data-op-estado]');
    b.textContent=e.texto;b.className='badge '+claseFase[e.fase];
    tr.querySelector('[data-op-barra]').style.width=Math.round(e.pct*100)+'%';tr.querySelector('[data-op-pct]').textContent=Math.round(e.pct*100)+' %';tr.querySelector('[data-op-fab]').textContent=e.fabricadas;
  }
  const d=document.getElementById('opDialog');
  if(d?.open&&ultimo.abierta){const op=(datos.planes||[]).find(p=>p.id_plan===ultimo.abierta);if(op)d.innerHTML=htmlDetalle(op,ahora);}
}
