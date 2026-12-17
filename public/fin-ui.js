import {chipsHtml} from './chat-sugerencias.js?v=3';
// Agente de Finanzas. Dos vistas que no se mezclan:
//  · «Este pedido»: decisión de facturación (formato de 6 puntos), los 3 momentos (POD → factura → cobro), cobranza y la hoja de costos con todos los agentes.
//  · «Gloria · visión general»: caja, CxC/CxP, indicadores del curso, proyección de caja, control de compras y rentabilidad por pedido.
import {vistaPedidoFin} from './fin-pedido-ui.js?v=2';

const N=n=>(Number(n)||0).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const S=n=>(n<0?'− ':'')+'S/ '+N(Math.abs(n));
const K=n=>{const a=Math.abs(n);return (n<0?'− ':'')+'S/ '+(a>=1e6?(a/1e6).toFixed(2)+' M':a>=1e4?(a/1e3).toFixed(1)+' mil':N(a));};
const corto=id=>String(id||'').slice(0,8).toUpperCase();


function tabs(tab,h){
  return `<div class="fin-tabs">${[['pedido','Este pedido','Decisión de factura, cobro y costos de todos los agentes'],['general','Gloria · visión general','Caja, cartera, indicadores y control de compras']].map(([k,t,s])=>`<button type="button" class="fin-tab ${tab===k?'activa':''}" data-fin-tab="${k}"><b>${t}</b><small>${s}</small></button>`).join('')}</div>`;
}
const kpi=(t,v,sub,cls='')=>`<article class="fin-kpi ${cls}"><small>${t}</small><strong>${v}</strong><span>${sub}</span></article>`;

// ---------- Gloria · visión general ----------
function indicadores(fin,h){
  const e=h.esc,i=fin.indicadores;if(!i)return '';
  const a=i.antiguedad,tf=i.tiempo_factura,sf=i.sin_factura;
  const barra=(t,v,cls)=>`<div class="fin-ant ${cls}"><small>${t}</small><b>${S(v)}</b><i style="width:${a.total>0?Math.round(v/a.total*100):0}%"></i></div>`;
  return `<section class="card ef-panel"><h2>Indicadores de control <small>· S13</small></h2>
    <section class="fin-kpis">
      ${kpi('⏱️ Tiempo hasta la factura',tf.promedio_h==null?'—':`${tf.promedio_h} h`,tf.n?`Promedio de ${tf.n} entrega(s): desde el POD hasta la factura autorizada`:'Aún no hay entregas facturadas')}
      ${kpi('📦 Entregas aceptadas sin factura',String(sf.length),sf.length?'Mercadería entregada que todavía no es obligación del cliente':'Todo lo entregado ya está facturado',sf.length?'alerta':'')}
      ${kpi('📥 Saldo por cobrar',S(a.total),a.d31_60+a.d60>0?`⚠️ ${S(a.d31_60+a.d60)} con más de 30 días vencido`:'Sin saldos con más de 30 días vencidos',a.d31_60+a.d60>0?'alerta':'')}
    </section>
    <h3>Antigüedad de saldos (días vencidos)</h3><div class="fin-antig">${barra('Por vencer',a.por_vencer,'ok')}${barra('0–30 días',a.d0_30,'')}${barra('31–60 días',a.d31_60,'alerta')}${barra('Más de 60',a.d60,'malo')}</div>
    ${sf.length?`<h3>Entregas aceptadas sin factura</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Pedido</th><th>Cliente</th><th class="num">Cajas</th><th>POD</th><th class="num">Horas sin factura</th><th>Decisión</th><th></th></tr></thead><tbody>${sf.map(x=>`<tr><td><b>#${e(x.pedido)}</b></td><td>${e(x.cliente)}</td><td class="num">${x.cajas}</td><td>${e(x.pod.replace('T',' '))}</td><td class="num">${x.horas}</td><td>${x.decision?h.badge(x.decision.replace(/_/g,' '),x.decision==='PUEDE_FACTURARSE'?'warn':''):'—'}</td><td>${h.button('Ver pedido →',`data-fin-pedido="${e(x.id_pedido)}"`,'outline sm')}</td></tr>`).join('')}</tbody></table></div>`:''}</section>`;
}
function proyeccion(fin,h){
  const pr=fin.conta?.proyeccion;if(!pr?.dias?.length)return '';
  const sem=[];for(let i=0;i<pr.dias.length;i+=7){const d=pr.dias.slice(i,i+7),f=d[d.length-1];sem.push({desde:d[0].fecha,hasta:f.fecha,ent:d.reduce((t,x)=>t+x.entradas_cent,0)/100,sal:d.reduce((t,x)=>t+x.salidas_cent,0)/100,saldo:f.saldo_cent/100,bajo:d.some(x=>x.bajo_minimo)});}
  return `<section class="card ef-panel"><h2>Proyección de caja · ${pr.horizonte} días <small>· usa las fechas de cobro previstas (R5) y los vencimientos de proveedores</small></h2>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Semana</th><th class="num">Entradas</th><th class="num">Salidas</th><th class="num">Saldo al cierre</th></tr></thead><tbody>${sem.map(s=>`<tr class="${s.bajo?'fin-vencida':''}"><td>${h.day(s.desde)} – ${h.day(s.hasta)}</td><td class="num">${S(s.ent)}</td><td class="num">${S(s.sal)}</td><td class="num"><b>${S(s.saldo)}</b>${s.bajo?' ⚠️':''}</td></tr>`).join('')}</tbody></table></div>
    ${pr.vencido_por_cobrar_cent>0?`<p class="ef-muted">No se proyecta el cobro de ${S(pr.vencido_por_cobrar_cent/100)} ya vencido: hay que gestionarlo y registrar una nueva fecha prevista.</p>`:''}</section>`;
}
function compras(fin,h){
  const e=h.esc,c=fin.indicadores?.cotejo;if(!c)return '';
  const inc=c.incidencias,cas=c.casos_abiertos;
  return `<section class="card ef-panel"><h2>Control de compras · cotejo OC – recepción – factura del proveedor</h2>
    <p>${c.facturas} factura(s) de proveedor recibidas · ${inc.length?`<b>${inc.length} con diferencias</b> (no se pagan hasta resolverlas)`:'todas cuadran con la OC y la recepción'} · ${cas.length} caso(s) abiertos.</p>
    ${inc.length?`<div class="table-wrap"><table class="data-table"><thead><tr><th>Factura</th><th>OC</th><th>Proveedor</th><th class="num">Diferencia</th><th>Detalle</th></tr></thead><tbody>${inc.map(x=>`<tr><td>${e(x.numero)}</td><td>${e(x.id_oc)}</td><td>${e(x.proveedor)}</td><td class="num">${S(x.diferencia)}</td><td><small>${e(x.detalle)}</small></td></tr>`).join('')}</tbody></table></div>`:''}
    ${cas.length?`<ul class="fin-casos">${cas.map(x=>`<li><b>${e(x.tipo)}</b> · ${e(x.ref)}${x.monto?` · ${S(x.monto)}`:''}</li>`).join('')}</ul>`:''}
    <p class="ef-muted">Las compras de reposición automática son una operación de fondo simulada, dentro de los topes que autoriza la Jefatura de Finanzas (menú Finanzas · Créditos y topes). Las órdenes de compra que crea el usuario las paga el usuario desde «Cuentas por pagar».</p></section>`;
}
function general(fin,h){
  const g=fin.general;
  const kpis=`<section class="fin-kpis">
    ${kpi('💰 Caja disponible',K(g.caja.saldo),`Inicial ${K(g.caja.inicial)} · cobros +${K(g.caja.cobros)} · pagos −${K(g.caja.pagos)}`,g.caja.saldo<0?'malo':'')}
    ${kpi('📥 Cuentas por cobrar',K(g.cxc.pendiente),g.cxc.vencido>0?`⚠️ Vencido ${K(g.cxc.vencido)}`:'Sin deuda vencida',g.cxc.vencido>0?'alerta':'')}
    ${kpi('📤 Cuentas por pagar',K(g.cxp.pendiente),'Proveedores de insumos y leche')}
  </section>`;
  return kpis+indicadores(fin,h)+proyeccion(fin,h)+compras(fin,h)+cartera(fin,h)+`<p class="ef-muted">Límite del agente: no concilia contra el extracto bancario; valida que el cobro tenga referencia (R7) y la conciliación final la hace Tesorería.</p>`;
}

function cobranzas(fin,h,ui){
  const e=h.esc,hist=fin.historico;
  const cxc=fin.cxc.length?`<div class="table-wrap"><table class="data-table"><thead><tr><th>Pedido / cliente</th><th>Factura</th><th>Condición</th><th class="num">Monto</th><th class="num">Cobrado</th><th class="num">Saldo</th><th>Vence</th><th>Línea de crédito</th><th>Acción</th></tr></thead><tbody>${fin.cxc.map(c=>`<tr class="${c.vencida?'fin-vencida':''}"><td><b>#${e(c.pedido)}</b><br><small>${e(c.cliente)}</small></td><td>${e(c.factura)}</td><td>${e(c.condicion==='CREDITO'?'Crédito':c.condicion==='ANTICIPO'?'Adelanto':'Contado')}</td><td class="num">${S(c.monto)}</td><td class="num">${S(c.cobrado)}</td><td class="num"><b>${S(c.saldo)}</b></td><td>${h.day(c.vencimiento)}${c.vencida?' ⚠️':''}</td><td><small>${c.linea?`${S(c.deuda)} de ${S(c.linea)}`:'Sin línea'}</small></td>
      <td>${c.saldo>0&&!hist?`<div class="fin-accion"><input type="number" step="0.01" min="0.01" max="${c.saldo}" value="${c.saldo}" data-fin-monto="${e(c.id)}" aria-label="Monto"><input data-fin-ref="${e(c.id)}" placeholder="Ref. OP-123" maxlength="40" aria-label="Referencia">${h.button('Registrar cobro / abono',`data-fin-accion="cobro" data-id="${e(c.id)}" data-pedido="${e(c.id_pedido)}"`,'primary sm')}</div>`:c.saldo>0?'—':h.badge('Cobrada','success')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="ef-muted">Aún no hay facturas con cuenta por cobrar en esta simulación.</p>';
  const adel=fin.adelantos.length?`<h3>Adelantos por validar (bloquean la salida en TMS)</h3><div class="table-wrap"><table class="data-table"><tbody>${fin.adelantos.map(a=>`<tr><td><b>#${e(a.pedido)}</b><br><small>${e(a.cliente)}</small></td><td>${a.porcentaje} % · requerido ${S(a.requerido)} · validado ${S(a.validado)}</td><td><b>Pendiente ${S(a.pendiente)}</b></td><td>${hist?'—':`<div class="fin-accion"><input data-fin-ref="ADEL-${e(a.id_pedido)}" placeholder="Ref. del abono" maxlength="40">${h.button('Validar adelanto',`data-fin-accion="adelanto" data-pedido="${e(a.id_pedido)}" data-monto="${a.pendiente}"`,'primary sm')}</div>`}</td></tr>`).join('')}</tbody></table></div>`:'';
  const fac=fin.por_facturar.length?`<h3>Entregas con POD listas para facturar (SUNAT)</h3><div class="table-wrap"><table class="data-table"><tbody>${fin.por_facturar.map(a=>`<tr><td><b>#${e(a.pedido)}</b> · ${e(a.cliente)}</td><td>${a.cajas} cajas aceptadas en el POD</td><td>${hist?'—':h.button('Autorizar factura electrónica',`data-fin-accion="facturar" data-pedido="${e(a.id_pedido)}"`,'primary sm')}</td></tr>`).join('')}</tbody></table></div>`:'';
  return `<section class="card ef-panel fin-tesoreria"><h2>Bandeja operativa de Cuentas por cobrar <small>· C.P.C. Roberto Chávez (OP-FIN-02)</small></h2>
    <h3>Cuentas por cobrar (clientes)</h3>${cxc}${adel}${fac}</section>`;
}
export function vistaCuentasPorCobrar(fin,h,ui={}){
  const head=h.head('▤','Finanzas · Cuentas por cobrar','Cobros, adelantos por validar y entregas listas para facturar · Agente de Finanzas');
  if(ui.error)return head+`<div class="notice error">${h.esc(ui.error)}</div>`;
  if(!fin)return head+'<div class="loader"><div class="spin"></div><p>Consolidando cuentas por cobrar…</p></div>';
  const hist=fin.historico?`<div class="wms-historico" style="margin-bottom:12px"><b>Modo histórico</b> Se muestran los cobros y facturas hasta la hora elegida; lo posterior no se borra.</div>`:'';
  const t=cobranzas(fin,h,ui),saldo=fin.general?.cxc?.pendiente;
  return head+hist+(saldo!=null?`<div class="notice">Por cobrar a clientes: <b>${S(saldo)}</b>${fin.general.cxc.vencido?` · vencido ${S(fin.general.cxc.vencido)}`:''}. Las cuentas por pagar están en «Finanzas · Cuentas por pagar».</div>`:'')+t;
}
function cartera(fin,h){
  const e=h.esc;if(!fin.pedidos.length)return '';
  return `<section class="card ef-panel"><h2>Rentabilidad por pedido</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Pedido</th><th>Cliente</th><th>Base</th><th class="num">Venta neta</th><th class="num">Contribución</th><th></th></tr></thead><tbody>${fin.pedidos.map(p=>`<tr><td><b>#${e(p.pedido)}</b></td><td>${e(p.cliente)}</td><td><small>${e(p.base==='PROYECTADO'?'Proyectado':p.base==='ENTREGADO'?'Entregado':'Facturado')}</small></td><td class="num">${S(p.venta_neta||0)}</td><td class="num ${p.cumple?'fin-bien':'fin-mal'}">${S(p.contribucion||0)} · ${p.margen_contribucion_pct} %</td><td>${h.button('Ver pedido →',`data-fin-pedido="${e(p.id_pedido)}"`,'outline sm')}</td></tr>`).join('')}</tbody></table></div></section>`;
}

function chat(fin,h,ui){
  const e=h.esc,msgs=fin?.chat||[];
  return `<section class="card ef-panel ef-wms-chat"><h2>Chat SIE · Finanzas</h2><p class="ef-muted">Mg. Patricia Delgado (OP-FIN-01, FP&A) · C.P.C. Roberto Chávez (OP-FIN-02, Crédito y Tesorería). Reglas + DeepSeek; las acciones quedan en la bitácora del pedido.</p>
    <div class="chat-messages fin-chat">${msgs.length?msgs.map(m=>`<div class="chat-row ${m.rol==='usuario'?'client':'agent'}"><div class="avatar">${m.rol==='usuario'?'F':'A'}</div><div class="bubble">${e(m.texto).replace(/\n/g,'<br>')}<div class="msg-meta">${e(String(m.ahora_sim).slice(11,16))}${m.id_pedido?' · #'+e(corto(m.id_pedido)):''}</div></div></div>`).join(''):`<div class="chat-row agent"><div class="avatar">A</div><div class="bubble">Hola. Pregúntame «Resumen financiero», «¿Cómo va la rentabilidad del pedido?», «Validar adelanto pedido #XXXX», «Autorizar factura pedido #XXXX», «Registrar cobro pedido #XXXX ref OP-123» o «Pagar CXP-OC-2026-004 ref TRF-123».</div></div>`}</div>
    ${fin?.pendiente_chat?`<div class="notice warn chat-pend"><b>Esperando tu confirmación:</b> ${h.esc(fin.pendiente_chat.desc)}</div>`:''}${chipsHtml(fin?.sugerencias||['Resumen financiero'],'data-fin-msg',h,{destino:'#finChatMsg'})}
    ${fin?.historico?'<p class="ef-muted">Modo histórico: solo lectura.</p>':`<form class="composer" id="finChatForm"><textarea id="finChatMsg" name="mensaje" required maxlength="500" aria-label="Mensaje de finanzas" placeholder="Ej. Registrar cobro pedido #${e(corto(ui.id_pedido||''))} ref OP-123"></textarea><button type="submit" aria-label="Enviar">➤</button></form>`}</section>`;
}

export function vistaFinanzasModulo(fin,rec,h,ui={}){
  const tab=ui.tab==='general'?'general':'pedido';
  const head=h.head('🏦','Agente de Finanzas','Recomienda la factura, controla cobros y reúne los costos de todos los agentes · la persona autoriza');
  if(ui.error)return head+`<div class="notice error">${h.esc(ui.error)}</div>`;
  if(!fin)return head+tabs(tab,h)+'<div class="loader"><div class="spin"></div><p>Consolidando finanzas…</p></div>';
  const hist=fin.historico?`<div class="wms-historico" style="margin-bottom:12px"><b>Modo histórico</b> Se muestran facturas, cobros y pagos hasta la hora elegida; lo posterior no se borra.</div>`:'';
  const cuerpo=tab==='general'?general(fin,h):vistaPedidoFin(rec,h,{historico:fin.historico})+(ui.operacion||'');
  return head+hist+tabs(tab,h)+cuerpo+chat(fin,h,ui);
}
