import {chipsHtml} from './chat-sugerencias.js?v=3';
// Finanzas Operativas y Gerenciales. Pestaña A: finanzas generales (KPIs, P&L, presupuesto, tesorería CxC/CxP).
// Pestaña B: radiografía financiera del pedido (cascada, costeo por producto, WMS/TMS, flujo del dinero y asiento PCGE).
import {economiaPedido,flujoPedido,asientoPedido,BASE,FIJOS,PRESUPUESTO_MES,CAJA_INICIAL,WMS_CAJA,MARGEN_MINIMO,PRECIO_LISTA,NOMBRE_PRD} from './fin-modelo.js?v=2';

const N=n=>(Number(n)||0).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const S=n=>(n<0?'− ':'')+'S/ '+N(Math.abs(n));
const K=n=>{const a=Math.abs(n);return (n<0?'− ':'')+'S/ '+(a>=1e6?(a/1e6).toFixed(2)+' M':a>=1e4?(a/1e3).toFixed(1)+' mil':N(a));};
const corto=id=>String(id||'').slice(0,8).toUpperCase();

function tabs(tab,h){
  return `<div class="fin-tabs">${[['general','A · Finanzas generales','Gerencial y tesorería global'],['pedido','B · Radiografía del pedido','Unit economics y costeo por orden'],['conta','C · Contabilidad','Libro diario y balance de comprobación']].map(([k,t,s])=>`<button type="button" class="fin-tab ${tab===k?'activa':''}" data-fin-tab="${k}"><b>${t}</b><small>${s}</small></button>`).join('')}</div>`;
}
const kpi=(t,v,sub,cls='')=>`<article class="fin-kpi ${cls}"><small>${t}</small><strong>${v}</strong><span>${sub}</span></article>`;

// ---------- Pestaña A ----------
function general(fin,h,ui){
  const g=fin.general,e=h.esc,pr=g.presupuesto,ej=Math.min(100,pr.ejecucion_pct);
  const kpis=`<section class="fin-kpis">
    ${kpi('💰 Caja disponible',K(g.caja.saldo),`Inicial ${K(g.caja.inicial)} · cobros +${K(g.caja.cobros)} · pagos −${K(g.caja.pagos)}`,g.caja.saldo<0?'malo':'')}
    ${kpi('📥 Cuentas por cobrar',K(g.cxc.pendiente),g.cxc.vencido>0?`⚠️ Vencido ${K(g.cxc.vencido)}`:'Sin deuda vencida',g.cxc.vencido>0?'alerta':'')}
    ${kpi('📤 Cuentas por pagar',K(g.cxp.pendiente),`Proveedores + leche CAL · NC-PROV −${K(g.cxp.nc_prov)}`)}
    ${kpi('📈 EBITDA',K(g.ebitda),`Margen EBITDA ${g.margen_ebitda_pct} % · operativo ${g.margen_operativo_pct} %`,g.ebitda<0?'malo':'bueno')}
    ${kpi('🧾 Utilidad neta',K(g.utilidad_neta),`Después de IR 29.5 % · ROE anualizado ${g.indicadores.roe_anual_pct} %`,g.utilidad_neta<0?'malo':'')}
    <article class="fin-kpi ${pr.ejecucion_pct>105?'alerta':''}"><small>🎯 Ejecución presupuestal</small><strong>${pr.ejecucion_pct} %</strong><div class="fin-barra"><i style="width:${ej}%"></i></div><span>Real ${K(pr.real)} vs. plan ${K(pr.plan)} (de ${K(pr.mensual)}/mes)</span></article>
  </section>
  <div class="fin-indicadores"><span>Liquidez corriente <b>${g.indicadores.liquidez}</b></span><span>Capital de trabajo <b>${K(g.indicadores.capital_trabajo)}</b></span><span>Inventario de insumos <b>${K(g.indicadores.inventario)}</b></span><span>Periodo <b>${e(g.periodo.nombre)}</b> · día ${Math.floor(g.periodo.dias_transcurridos)+1} de ${g.periodo.dias_mes} (${Math.round(g.periodo.fraccion*100)} % del mes)</span></div>`;
  const alertas=g.alertas.length?`<div class="notice warn fin-alertas"><b>Control de gestión (Mg. Patricia Delgado):</b><ul>${g.alertas.slice(0,6).map(a=>`<li>${e(a)}</li>`).join('')}</ul></div>`:'';
  const filas=g.pl.map(x=>`<tr class="${x.total?'fin-total':''} ${x.final?'fin-final':''}"><td>${e(x.t)}</td><td class="num">${S(x.v)}</td><td class="num">${x.pct!==undefined?x.pct+' %':''}</td></tr>`).join('');
  const det=g.pl.filter(x=>x.det).map(x=>`<tr class="fin-subtit"><td colspan="2">${e(x.t)}</td></tr>${x.det.map(([t,v])=>`<tr><td class="fin-sang">${e(t)}</td><td class="num">${S(v)}</td></tr>`).join('')}`).join('');
  const pyl=`<section class="card ef-panel"><h2>Estado de Resultados Gerencial <small>· mes en curso, en tiempo real con el reloj de la simulación</small></h2>
    <div class="table-wrap"><table class="data-table fin-pl"><thead><tr><th>Concepto</th><th class="num">S/</th><th class="num">% ventas</th></tr></thead><tbody>${filas}</tbody></table></div>
    <details class="fin-mas" ${ui.det_pl?'open':''} data-fin-det="pl"><summary>+ Más detalle · composición de cada partida</summary><div class="table-wrap"><table class="data-table fin-pl"><tbody>${det}</tbody></table></div>
    <p class="ef-muted">Costos de producción (inventariables, NIIF/PCGE): MD + MOD + CIF + mantenimiento → Costo de Ventas. Gastos operativos (OPEX): almacenamiento, distribución, administración y ventas. La base corporativa representa el resto del portafolio de Gloria (supuesto de la demo: ventas de ${K(BASE.ventas_mes)}/mes con margen bruto de ${BASE.margen_bruto*100} %).</p></details></section>`;
  const presup=`<section class="card ef-panel"><h2>Control presupuestario · real vs. presupuesto</h2><p class="ef-muted">Presupuesto operativo mensual (OPEX + compras de insumos) ${S(PRESUPUESTO_MES)}, prorrateado al ${Math.round(g.periodo.fraccion*100)} % del mes.</p>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Partida</th><th class="num">Presupuesto</th><th class="num">Real</th><th class="num">Desviación</th></tr></thead><tbody>${pr.partidas.map(p=>`<tr><td>${e(p.nombre)}</td><td class="num">${S(p.plan)}</td><td class="num">${S(p.real)}</td><td class="num ${p.desv_pct>10?'fin-mal':p.desv<0?'fin-bien':''}">${p.desv>=0?'+':''}${p.desv_pct} %</td></tr>`).join('')}</tbody><tfoot><tr><td><b>Total</b></td><td class="num"><b>${S(pr.plan)}</b></td><td class="num"><b>${S(pr.real)}</b></td><td class="num"><b>${pr.ejecucion_pct} %</b></td></tr></tfoot></table></div></section>`;
  return kpis+alertas+`<div class="fin-grid">${pyl}${presup}</div>`+tesoreria(fin,h,ui)+cartera(fin,h)+supuestos(fin,h,ui);
}
function tesoreria(fin,h,ui){
  const e=h.esc,hist=fin.historico;
  const cxc=fin.cxc.length?`<div class="table-wrap"><table class="data-table"><thead><tr><th>Pedido / cliente</th><th>Factura</th><th>Condición</th><th class="num">Monto</th><th class="num">Cobrado</th><th class="num">Saldo</th><th>Vence</th><th>Línea de crédito</th><th>Acción</th></tr></thead><tbody>${fin.cxc.map(c=>`<tr class="${c.vencida?'fin-vencida':''}"><td><b>#${e(c.pedido)}</b><br><small>${e(c.cliente)}</small></td><td>${e(c.factura)}</td><td>${e(c.condicion==='CREDITO'?'Crédito':c.condicion==='ANTICIPO'?'Adelanto':'Contado')}</td><td class="num">${S(c.monto)}</td><td class="num">${S(c.cobrado)}</td><td class="num"><b>${S(c.saldo)}</b></td><td>${h.day(c.vencimiento)}${c.vencida?' ⚠️':''}</td><td><small>${c.linea?`${S(c.deuda)} de ${S(c.linea)}`:'Sin línea'}</small></td>
      <td>${c.saldo>0&&!hist?`<div class="fin-accion">${h.button('Proponer pago por lote',`data-abas="proponer_lote" data-cxp="${e(c.id)}"`,'primary sm')}</div>`:c.saldo>0?'—':h.badge('Pagada','success')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="ef-muted">Sin cuentas por pagar.</p>';
  return `<section class="card ef-panel fin-tesoreria"><h2>Bandeja operativa de Tesorería <small>· C.P.C. Roberto Chávez (OP-FIN-02)</small></h2>
    <h3>Cuentas por cobrar (clientes)</h3>${cxc}${adel}${fac}
    <h3>Cuentas por pagar (Abastecimiento y leche CAL)</h3><details class="fin-mas" ${ui.det_cxp?'open':''} data-fin-det="cxp"><summary>+ Ver ${fin.cxp.length} cuentas por pagar · saldo ${S(fin.general.cxp.pendiente)}</summary>${cxp}</details></section>`;
}
function cartera(fin,h){
  const e=h.esc;if(!fin.pedidos.length)return '';
  return `<section class="card ef-panel"><h2>Rentabilidad por pedido</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Pedido</th><th>Cliente</th><th>Base</th><th class="num">Venta neta</th><th class="num">Contribución</th><th class="num">Utilidad neta</th><th></th></tr></thead><tbody>${fin.pedidos.map(p=>`<tr><td><b>#${e(p.pedido)}</b></td><td>${e(p.cliente)}</td><td><small>${e(p.base==='PROYECTADO'?'Proyectado':p.base==='ENTREGADO'?'Entregado':'Facturado')}</small></td><td class="num">${S(p.venta_neta||0)}</td><td class="num ${p.cumple?'fin-bien':'fin-mal'}">${S(p.contribucion||0)} · ${p.margen_contribucion_pct} %</td><td class="num">${S(p.utilidad_neta||0)}</td><td>${h.button('Radiografía →',`data-fin-pedido="${e(p.id_pedido)}"`,'outline sm')}</td></tr>`).join('')}</tbody></table></div></section>`;
}
function supuestos(fin,h,ui){
  const e=h.esc;
  return `<details class="card wms-detalle-pedido" ${ui.det_sup?'open':''} data-fin-det="sup"><summary>+ Más detalle · parámetros maestros, costo estándar por caja y supuestos corporativos</summary>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Producto</th><th class="num">Precio lista FP&A</th><th class="num">MD</th><th class="num">MOD</th><th class="num">CIF</th><th class="num">Costo total</th><th>Línea / CIF</th></tr></thead><tbody>${Object.entries(fin.costos).map(([k,c])=>`<tr><td><b>${k}</b> ${e(NOMBRE_PRD[k])}<br><small>${c.md_detalle.map(x=>`${x.concepto} ${x.cant} × ${x.precio.toFixed(2)}`).join(' + ')}</small></td><td class="num">${S(PRECIO_LISTA[k])}</td><td class="num">${S(c.md)}</td><td class="num">${S(c.mod)}</td><td class="num">${S(c.cif)}</td><td class="num"><b>${S(c.total)}</b></td><td><small>${e(c.linea)} · ${e(c.cif_txt)}</small></td></tr>`).join('')}</tbody></table></div>
    <p class="ef-muted">Gastos logísticos variables: WMS ${S(WMS_CAJA.frio)}/caja en cámara fría (ALM-FRIO) y ${S(WMS_CAJA.seco)}/caja en cámara seca (ALM-ATE); TMS con el costo real de la ruta de Google Maps (diésel S/ 16.50/gal + peajes + tripulación S/ 28/h + desvíos). Mantenimiento PM: S/ 1,450 semanal y S/ 4,800 mensual.</p>
    <p class="ef-muted">Gastos fijos mensuales: ${FIJOS.map(f=>`${e(f.nombre)} ${S(f.mes)}`).join(' · ')} · intereses S/ 28,000. Caja inicial ${S(CAJA_INICIAL)}. Supuestos de balance de la demo: patrimonio ${K(BASE.patrimonio)}, deuda de corto plazo ${K(BASE.deuda_cp)}, CxC corporativas ${K(BASE.cxc_corp)}, inventario corporativo ${K(BASE.inventario_corp)}, CxP corporativas ${K(BASE.cxp_corp)}.</p></details>`;
}

// ---------- Pestaña B ----------
function radiografia(fin,rec,h,ui){
  const e=h.esc;
  const selector=fin?.pedidos?.length>1?`<label class="fin-selector">Pedido <select data-fin-sel>${fin.pedidos.map(p=>`<option value="${e(p.id_pedido)}" ${p.id_pedido===rec?.pedido?.id_pedido?'selected':''}>#${e(p.pedido)} · ${e(p.cliente)}</option>`).join('')}</select></label>`:'';
  if(!rec)return selector+'<div class="card empty">Selecciona o registra un pedido para ver su radiografía financiera.</div>';
  const eco=economiaPedido(rec),flujo=flujoPedido(rec),asientos=asientoPedido(rec,eco);
  const base={PROYECTADO:'Proyección con las cajas pedidas (aún sin entrega)',ENTREGADO:'Sobre las cajas entregadas con POD',FACTURADO:'Sobre las cajas facturadas'}[eco.base];
  const pasos=[['Ingreso facturado total (con IGV 18 %)',eco.facturado_con_igv||eco.total_con_igv,'ing',eco.facturado_con_igv?'':'(proyectado)'],['(−) IGV 18 % (débito fiscal, cuenta 40)',-(eco.facturado_con_igv?eco.facturado_con_igv-eco.facturado_base:eco.igv),'neu'],
    ['Venta bruta a precio de pedido',eco.venta_bruta,'ing'],['(−) Descuento comercial / notas de crédito',-eco.descuento,'gas'],['(=) Venta neta (sin IGV)',eco.venta_neta,'tot'],
    ['(−) Costo de producción de los lotes (MD + MOD + CIF)',-eco.cogs.total,'gas'],['(=) Utilidad bruta',eco.utilidad_bruta,'tot',eco.margen_bruto_pct+' %'],
    ['(−) Costo logístico almacén (WMS)',-eco.wms.total,'gas'],['(−) Costo de distribución (TMS · Google Maps)',-eco.tms_total,'gas'],['(=) Margen de contribución',eco.contribucion,'tot',eco.margen_contribucion_pct+' %'],
    [`(−) Gastos de administración y ventas asignados (ABC ${eco.tasa_fijos_pct} % de la venta)`,-eco.gastos_asignados,'gas'],[`(−) Costo financiero del crédito (${eco.dias_credito} días)`,-eco.financiero,'gas'],['(=) Utilidad antes de impuestos',eco.uai,'tot'],['(−) Impuesto a la Renta 29.5 %',-eco.ir,'gas'],['(=) UTILIDAD NETA DEL PEDIDO',eco.utilidad_neta,'fin',eco.margen_neto_pct+' %']];
  const max=Math.max(...pasos.map(p=>Math.abs(p[1])),1);
  const cascada=`<section class="card ef-panel"><h2>Cascada financiera del pedido #${e(corto(rec.pedido.id_pedido))} <small>· ${e(base)}</small></h2>
    <div class="fin-cascada">${pasos.map(([t,v,c,x])=>`<div class="fin-paso ${c}"><span>${e(t)}</span><div class="fin-cbar"><i style="width:${Math.max(1,Math.round(100*Math.abs(v)/max))}%"></i></div><b>${S(v)}</b><small>${e(x||'')}</small></div>`).join('')}</div>
    <div class="notice ${eco.cumple_umbral?'success':'error'}" style="margin-top:10px"><b>Rentabilidad marginal:</b> margen de contribución ${eco.margen_contribucion_pct} % ${eco.cumple_umbral?`≥ ${MARGEN_MINIMO*100} %: cumple el umbral de Mg. Patricia Delgado.`:`< ${MARGEN_MINIMO*100} %: no cumple; una excepción comercial sería rechazada.`}</div>
    ${eco.alertas.map(a=>`<div class="notice warn">⚠️ ${e(a)}</div>`).join('')}</section>`;
  const productos=`<section class="card ef-panel"><h2>Costo de producción por producto</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Producto</th><th class="num">Cajas</th><th class="num">Precio neto</th><th class="num">Venta neta</th><th class="num">MD</th><th class="num">MOD</th><th class="num">CIF</th><th class="num">Costo</th><th class="num">Margen / caja</th></tr></thead><tbody>${eco.lineas.map(l=>`<tr><td><b>${e(l.id_producto)}</b> ${e(l.nombre)}<br><small>Lista FP&A ${S(l.precio_lista)} · ${l.camara==='frio'?'Cámara fría':'Cámara seca'}</small></td><td class="num">${l.cajas}</td><td class="num">${S(l.precio*(1-l.descuento_pct/100))}</td><td class="num">${S(l.neta)}</td><td class="num">${S(l.md)}</td><td class="num">${S(l.mod)}</td><td class="num">${S(l.cif)}</td><td class="num"><b>${S(l.costo)}</b></td><td class="num ${l.margen_unit<0?'fin-mal':'fin-bien'}">${S(l.margen_unit)}</td></tr>`).join('')}</tbody></table></div>
    <details class="fin-mas" ${ui.det_log?'open':''} data-fin-det="log"><summary>+ Más detalle · logística WMS y TMS del pedido</summary>
      <ul class="fin-lista">${eco.lineas.map(l=>`<li>WMS ${e(l.nombre)}: ${l.cajas} cajas × ${S(WMS_CAJA[l.camara])} (${l.camara==='frio'?'ALM-FRIO':'ALM-ATE'}: picking de Sebastián/Pedro, montacargas y energía) = ${S(l.wms)}${l.cajas_merma?` · merma no recuperable ${l.cajas_merma} cajas = ${S(l.merma)}`:''}</li>`).join('')}
      ${eco.tms.map(t=>`<li>TMS ${e(t.guia)} · ${e(t.vehiculo)} (${e(t.placa)}) · ${t.km} km · ${t.min} min: diésel ${t.galones} gal = ${S(t.combustible)} + peajes ${S(t.peajes)} + tripulación Marcos/Diego ${S(t.tripulacion)} = ${S(t.plan)}${t.sobrecosto?` + sobrecosto ${S(t.sobrecosto)} (${e(t.notas.join('; '))})`:''} → <b>${S(t.total)}</b> ${t.google?'(Google Maps)':'(estimado)'}</li>`).join('')||'<li>Sin ruta TMS planificada todavía: el costo de distribución se suma cuando Transporte elige la ruta.</li>'}</ul></details></section>`;
  const flujoH=`<section class="card ef-panel"><h2>Trazabilidad contable y flujo de caja del pedido</h2><ol class="fin-flujo">${flujo.map(x=>`<li class="${x.hecho?'hecho':''} ${x.na?'na':''}"><b>${e(x.titulo)}</b><small>${e(x.detalle)}</small></li>`).join('')}</ol>
    <details class="fin-mas" ${ui.det_asiento?'open':''} data-fin-det="asiento"><summary>+ Ver asiento contable (PCGE)</summary>${asientos.length?asientos.map(a=>{const d=a.lineas.reduce((s,l)=>s+l.debe,0),hb=a.lineas.reduce((s,l)=>s+l.haber,0);return `<div class="fin-asiento"><b>${e(a.glosa)}</b>${a.fecha?` <small>${h.day(a.fecha)}</small>`:''}<table class="data-table"><thead><tr><th>Cuenta</th><th>Denominación</th><th class="num">Debe</th><th class="num">Haber</th></tr></thead><tbody>${a.lineas.map(l=>`<tr><td>${e(l.cuenta)}</td><td>${e(l.nombre)}</td><td class="num">${l.debe?N(l.debe):''}</td><td class="num">${l.haber?N(l.haber):''}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">Sumas iguales</td><td class="num">${N(d)}</td><td class="num">${N(hb)}</td></tr></tfoot></table></div>`;}).join(''):'<p class="ef-muted">Aún no hay asientos: se generan con la factura (12/40/70), el costo de ventas (69/21), los gastos logísticos (63/42 y 95/79) y el cobro (10/12).</p>'}</details></section>`;
  return selector+cascada+`<div class="fin-grid">${productos}${flujoH}</div>`;
}

// ---------- chat ----------
function chat(fin,h,ui){
  const e=h.esc,msgs=fin?.chat||[];
  return `<section class="card ef-panel ef-wms-chat"><h2>Chat SIE · Finanzas</h2><p class="ef-muted">Mg. Patricia Delgado (OP-FIN-01, FP&A) · C.P.C. Roberto Chávez (OP-FIN-02, Crédito y Tesorería). Reglas + DeepSeek; las acciones quedan en la bitácora del pedido.</p>
    <div class="chat-messages fin-chat">${msgs.length?msgs.map(m=>`<div class="chat-row ${m.rol==='usuario'?'client':'agent'}"><div class="avatar">${m.rol==='usuario'?'F':'A'}</div><div class="bubble">${e(m.texto).replace(/\n/g,'<br>')}<div class="msg-meta">${e(String(m.ahora_sim).slice(11,16))}${m.id_pedido?' · #'+e(corto(m.id_pedido)):''}</div></div></div>`).join(''):`<div class="chat-row agent"><div class="avatar">A</div><div class="bubble">Hola. Pregúntame «Resumen financiero», «¿Cómo va la rentabilidad del pedido?», «¿Cómo va el presupuesto del mes?», «Validar adelanto pedido #XXXX», «Autorizar factura pedido #XXXX», «Registrar cobro pedido #XXXX ref OP-123» o «Pagar CXP-OC-2026-004 ref TRF-123».</div></div>`}</div>
    ${fin?.pendiente_chat?`<div class="notice warn chat-pend"><b>Esperando tu confirmación:</b> ${h.esc(fin.pendiente_chat.desc)}</div>`:''}${chipsHtml(fin?.sugerencias||['Resumen financiero'],'data-fin-msg',h,{destino:'#finChatMsg'})}
    ${fin?.historico?'<p class="ef-muted">Modo histórico: solo lectura.</p>':`<form class="composer" id="finChatForm"><textarea id="finChatMsg" name="mensaje" required maxlength="500" aria-label="Mensaje de finanzas" placeholder="Ej. Registrar cobro pedido #${e(corto(ui.id_pedido||''))} ref OP-123"></textarea><button type="submit" aria-label="Enviar">➤</button></form>`}</section>`;
}

// ---------- Pestaña C: Contabilidad (módulo de Finanzas; cuentas PCGE a 2 dígitos) ----------
function contabilidad(fin,h){
  const e=h.esc,c=fin.conta;
  if(!c)return '<p class="ef-muted">Sin datos contables.</p>';
  const b=c.balance,M=x=>S(x/100),dia=iso=>String(iso).startsWith('0000')?'Apertura':String(iso).slice(8,10)+'/'+String(iso).slice(5,7)+' '+String(iso).slice(11,16);
  const filas=b.filas.map(f=>`<tr><td><b>${e(f.cuenta)}</b> ${e(f.nombre)}</td><td class="num">${M(f.debe_cent)}</td><td class="num">${M(f.haber_cent)}</td><td class="num">${f.saldo_deudor_cent?M(f.saldo_deudor_cent):'—'}</td><td class="num">${f.saldo_acreedor_cent?M(f.saldo_acreedor_cent):'—'}</td></tr>`).join('');
  const diario=c.diario.map(a=>`<details class="fin-mas"><summary><b>${e(a.id)}</b> · ${dia(a.fecha_sim)} · ${e(a.tipo)} · ${e(a.glosa)}</summary><div class="table-wrap"><table class="data-table"><thead><tr><th>Cuenta</th><th class="num">Debe</th><th class="num">Haber</th><th>Nota</th></tr></thead><tbody>${a.lineas.map(l=>`<tr><td>${e(l.cuenta)} ${e((c.plan.find(p=>p.c===l.cuenta)||{}).n||'')}</td><td class="num">${l.debe_cent?M(l.debe_cent):''}</td><td class="num">${l.haber_cent?M(l.haber_cent):''}</td><td><small>${e(l.nota||'')}</small></td></tr>`).join('')}</tbody></table></div></details>`).join('');
  return `<section class="card ef-panel"><h2>Balance de comprobación <small>· ${c.total_asientos} asientos</small></h2>
    <div class="notice ${b.cuadra?'success':'error'}">${b.cuadra?'✅ Cuadra: total debe = total haber ('+M(b.total_debe_cent)+')':'⛔ Descuadrado: debe '+M(b.total_debe_cent)+' ≠ haber '+M(b.total_haber_cent)}</div>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Cuenta</th><th class="num">Debe</th><th class="num">Haber</th><th class="num">Saldo deudor</th><th class="num">Saldo acreedor</th></tr></thead><tbody>${filas}</tbody><tfoot><tr><th>Totales</th><th class="num">${M(b.total_debe_cent)}</th><th class="num">${M(b.total_haber_cent)}</th><th class="num">${M(b.total_deudor_cent)}</th><th class="num">${M(b.total_acreedor_cent)}</th></tr></tfoot></table></div>
    <p class="ef-muted">Cada movimiento económico deja su asiento al ocurrir: ventas, cobros, compras facturadas por el proveedor, leche, pagos, producción terminada, costo de ventas, almacén (WMS), transporte (TMS) y mantenimiento. El asiento de apertura usa los saldos base de la demo. Planilla, depreciación, intereses, impuesto y los estados financieros llegan en la siguiente fase.</p></section>
    <section class="card ef-panel"><h2>Libro diario <small>· últimos ${c.diario.length} asientos</small></h2>${diario||'<p class="ef-muted">Aún no hay asientos.</p>'}</section>`;
}
export function vistaFinanzasModulo(fin,rec,h,ui={}){
  const tab=ui.tab||'general';
  const head=h.head('🏦','Finanzas Operativas y Gerenciales','Control de gestión (FP&A), tesorería, crédito y cobranzas · integra Comercial, Abastecimiento, Producción, WMS y TMS');
  if(ui.error)return head+`<div class="notice error">${h.esc(ui.error)}</div>`;
  if(!fin)return head+tabs(tab,h)+'<div class="loader"><div class="spin"></div><p>Consolidando finanzas…</p></div>';
  const hist=fin.historico?`<div class="wms-historico" style="margin-bottom:12px"><b>Modo histórico</b> Se muestran asientos, facturas, cobros y pagos hasta la hora elegida; lo posterior no se borra.</div>`:'';
  const cuerpo=tab==='general'?general(fin,h,ui):tab==='conta'?contabilidad(fin,h):radiografia(fin,rec,h,ui)+(ui.operacion||'');
  return head+hist+tabs(tab,h)+cuerpo+chat(fin,h,ui);
}
