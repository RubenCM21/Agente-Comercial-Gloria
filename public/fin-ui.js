import {chipsHtml} from './chat-sugerencias.js?v=3';
// Finanzas Operativas y Gerenciales. Pestaña A: finanzas generales (KPIs, P&L, presupuesto, tesorería CxC/CxP).
// Pestaña B: radiografía financiera del pedido (cascada, costeo por producto, WMS/TMS, flujo del dinero y asiento PCGE).
import {economiaPedido,flujoPedido,asientoPedido,BASE,FIJOS,PRESUPUESTO_MES,CAJA_INICIAL,WMS_CAJA,MARGEN_MINIMO,PRECIO_LISTA,NOMBRE_PRD} from './fin-modelo.js?v=2';

const N=n=>(Number(n)||0).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const S=n=>(n<0?'− ':'')+'S/ '+N(Math.abs(n));
const K=n=>{const a=Math.abs(n);return (n<0?'− ':'')+'S/ '+(a>=1e6?(a/1e6).toFixed(2)+' M':a>=1e4?(a/1e3).toFixed(1)+' mil':N(a));};
const corto=id=>String(id||'').slice(0,8).toUpperCase();

function tabs(tab,h){
  return `<div class="fin-tabs">${[['general','A · Finanzas generales','Gerencial y tesorería global'],['pedido','B · Radiografía del pedido','Unit economics y costeo por orden'],['conta','C · Contabilidad','Estados financieros, proyección de caja y libro diario']].map(([k,t,s])=>`<button type="button" class="fin-tab ${tab===k?'activa':''}" data-fin-tab="${k}"><b>${t}</b><small>${s}</small></button>`).join('')}</div>`;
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
  return kpis+alertas+`<div class="fin-grid">${pyl}${presup}</div>`+`<p class="ef-muted">Las cuentas por cobrar y por pagar tienen su propio menú dentro de Agentes → Agente de Finanzas.</p>`+margenProductos(fin,h)+cartera(fin,h)+supuestos(fin,h,ui);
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
// Indicadores de cobranza: DSO, entregas aceptadas sin factura y tiempo hasta la factura.
export function indicadoresCobranzaUI(fin,h){
  const e=h.esc,i=fin.indicadores;if(!i)return '';
  const tf=i.tiempo_factura,H=x=>x==null?'—':(x<1?'< 1 h':N(x)+' h');
  const lista=tf.sin_facturar.length?`<div class="table-wrap"><table class="data-table"><thead><tr><th>Pedido</th><th>Cliente</th><th class="num">Cajas aceptadas sin facturar</th><th class="num">Espera</th></tr></thead><tbody>${tf.sin_facturar.map(x=>`<tr><td><b>#${e(x.pedido)}</b></td><td>${e(x.cliente)}</td><td class="num">${x.cajas}</td><td class="num">${x.horas>24?'⚠️ ':''}${H(x.horas)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="ef-muted">No hay entregas aceptadas esperando factura.</p>';
  return `<section class="card ef-panel"><h2>Indicadores de cobranza</h2><section class="fin-kpis">
    ${kpi('⏱ DSO',i.dso==null?'—':N(i.dso)+' días',i.dso==null?'Sin ventas facturadas en la ventana':`Por cobrar ${K(i.saldo_cxc)} · facturado ${K(i.facturado_ventana)} en ${i.dias_ventana} d`)}
    ${kpi('🧾 Hasta la factura',H(tf.mediana_h),tf.facturados?`Mediana de ${tf.facturados} pedido(s) facturado(s) tras la entrega aceptada`:'Aún no hay pedidos facturados')}
    ${kpi('📦 Sin facturar',String(tf.sin_facturar.length),tf.sin_facturar_24h?`⚠️ ${tf.sin_facturar_24h} con más de 24 h de espera`:'Ninguno supera las 24 h',tf.sin_facturar_24h?'alerta':'')}</section>
    <p class="ef-muted">DSO = por cobrar ÷ ventas facturadas en la ventana × días de la ventana. Entrega aceptada sin factura = evidencia (POD) ya registrada y factura aún no emitida.</p>${lista}</section>`;
}
export function vistaCuentasPorCobrar(fin,h,ui={}){
  const head=h.head('▤','Finanzas · Cuentas por cobrar','Cobros, adelantos por validar y entregas listas para facturar · Agente de Finanzas');
  if(ui.error)return head+`<div class="notice error">${h.esc(ui.error)}</div>`;
  if(!fin)return head+'<div class="loader"><div class="spin"></div><p>Consolidando cuentas por cobrar…</p></div>';
  const hist=fin.historico?`<div class="wms-historico" style="margin-bottom:12px"><b>Modo histórico</b> Se muestran los cobros y facturas hasta la hora elegida; lo posterior no se borra.</div>`:'';
  const t=cobranzas(fin,h,ui),saldo=fin.general?.cxc?.pendiente;
  return head+hist+(saldo!=null?`<div class="notice">Por cobrar a clientes: <b>${S(saldo)}</b>${fin.general.cxc.vencido?` · vencido ${S(fin.general.cxc.vencido)}`:''}. Las cuentas por pagar están en «Finanzas · Cuentas por pagar».</div>`:'')+indicadoresCobranzaUI(fin,h)+t;
}
// Margen bruto por producto (costo estándar) y puente desde la utilidad bruta a precio de lista hasta la real.
export function margenProductos(fin,h){
  const e=h.esc,m=fin.margen;if(!m||!m.filas.length)return '';
  const f=m.filas.map(x=>`<tr><td><b>${e(x.nombre)}</b></td><td class="num">${N(x.cajas)}</td><td class="num">${S(x.ventas)}</td><td class="num">${S(x.costo)}</td><td class="num">${S(x.utilidad)}</td><td class="num">${N(x.margen_pct)} %</td></tr>`).join('');
  const p=m.puente,paso=(t,v)=>`<tr><td>${e(t)}</td><td class="num">${v?S(v):'—'}</td></tr>`;
  return `<section class="card ef-panel"><h2>Margen bruto por producto</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Producto</th><th class="num">Cajas</th><th class="num">Ventas netas</th><th class="num">Costo estándar</th><th class="num">Utilidad bruta</th><th class="num">Margen</th></tr></thead><tbody>${f}</tbody>
    <tfoot><tr class="fila-total"><td>Total</td><td class="num">${N(m.total.cajas)}</td><td class="num">${S(m.total.ventas)}</td><td class="num">${S(m.total.costo)}</td><td class="num">${S(m.total.utilidad)}</td><td class="num">${N(m.total.margen_pct)} %</td></tr></tfoot></table></div>
    <h3>De la utilidad bruta a precio de lista a la real</h3><div class="table-wrap"><table class="data-table"><tbody><tr class="fila-total"><td>Utilidad bruta a precio de lista y costo estándar</td><td class="num">${S(p.inicio)}</td></tr>${p.pasos.map(x=>paso(x.t,x.v)).join('')}<tr class="fila-total"><td>Utilidad bruta real</td><td class="num">${S(p.fin)}</td></tr></tbody></table></div>
    <p class="ef-muted">Con un solo periodo con datos no se puede separar volumen de tasa: este puente explica la brecha contra la lista. La variación de precio de insumos viene del kardex (compras a proveedores alternos).</p></section>`;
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
  const E=c.estados,tbl=(cab,filas,pie)=>`<div class="table-wrap"><table class="data-table"><thead><tr>${cab}</tr></thead><tbody>${filas}</tbody>${pie||''}</table></div>`;
  const fv=(t,v,cls)=>`<tr${cls?` class="${cls}"`:''}><td>${e(t)}</td><td class="num">${M(v)}</td></tr>`;
  const estadoRes=tbl('<th>Concepto</th><th class="num">Periodo</th>',E.resultados.filas.map(f=>fv(f.t,f.v,f.total?'fila-total':'')).join(''));
  const g=E.balance,sec=(t,l)=>l.length?`<tr><th colspan="2">${t}</th></tr>`+l.map(x=>fv(`${x.cuenta} ${x.nombre}`,x.v)).join(''):'';
  const balGen=tbl('<th>Concepto</th><th class="num">Importe</th>',sec('ACTIVO CORRIENTE',g.activo_corriente)+fv('Total activo corriente',g.total_activo_corriente,'fila-total')+sec('ACTIVO NO CORRIENTE',g.activo_no_corriente)+fv('TOTAL ACTIVO',g.total_activo,'fila-total')
    +sec('PASIVO CORRIENTE',g.pasivo_corriente)+fv('TOTAL PASIVO',g.total_pasivo,'fila-total')+sec('PATRIMONIO',g.patrimonio)+fv('TOTAL PATRIMONIO',g.total_patrimonio,'fila-total')+fv('TOTAL PASIVO + PATRIMONIO',g.total_pasivo+g.total_patrimonio,'fila-total'));
  const fl=E.flujo,blq=(t,l,tot)=>`<tr><th colspan="2">${t}</th></tr>`+(l.length?l.map(x=>fv(x.t,x.v)).join(''):'<tr><td colspan="2"><small>Sin movimientos</small></td></tr>')+fv('Flujo de '+t.toLowerCase(),tot,'fila-total');
  const flujo=tbl('<th>Concepto</th><th class="num">Importe</th>',fv('Saldo de efectivo al inicio del periodo',fl.saldo_inicial)+blq('Actividades de operación',fl.operacion,fl.total_operacion)+blq('Actividades de inversión',fl.inversion,fl.total_inversion)+blq('Actividades de financiamiento',fl.financiamiento,fl.total_financiamiento)+fv('Variación neta del efectivo',fl.variacion,'fila-total')+fv('SALDO DE EFECTIVO AL CIERRE',fl.saldo_final,'fila-total'));
  const pt=E.patrimonio,patr=tbl('<th>Movimiento</th><th class="num">Capital</th><th class="num">Resultados acumulados</th><th class="num">Resultado del periodo</th><th class="num">Total</th>',pt.filas.map((f,i)=>`<tr${i===0||i===pt.filas.length-1?' class="fila-total"':''}><td>${e(f.t)}</td><td class="num">${M(f.capital)}</td><td class="num">${M(f.acumulados)}</td><td class="num">${M(f.resultado)}</td><td class="num">${M(f.total)}</td></tr>`).join(''));
  const ok=(v,t)=>`<div class="notice ${v?'success':'error'}">${v?'✅':'⛔'} ${t}</div>`;
  const pr=c.proyeccion;
  const semanas=pr?[0,1,2,3,4].map(i=>pr.dias.slice(i*7,i*7+7)).filter(x=>x.length).map(d=>({desde:d[0].fecha,hasta:d[d.length-1].fecha,ent:d.reduce((a,x)=>a+x.entradas_cent,0),sal:d.reduce((a,x)=>a+x.salidas_cent,0),saldo:d[d.length-1].saldo_cent,bajo:d.some(x=>x.bajo_minimo)})):[];
  const proy=pr?`<div class="notice ${pr.alerta?'error':'success'}">${pr.alerta?`⚠️ ALERTA DE CAJA: el saldo cae por debajo de la caja mínima desde el ${e(pr.primer_dia_bajo_minimo)}.`:'✅ La caja se mantiene sobre la mínima en todo el horizonte.'} Saldo más bajo: <b>${M(pr.minimo.saldo_cent)}</b> el ${e(pr.minimo.fecha)}.</div>
    ${tbl('<th>Semana</th><th class="num">Entradas</th><th class="num">Salidas</th><th class="num">Saldo al cierre</th>',semanas.map(w=>`<tr${w.bajo?' class="fila-alerta"':''}><td>${e(w.desde)} → ${e(w.hasta)}</td><td class="num">${M(w.ent)}</td><td class="num">${M(w.sal)}</td><td class="num">${M(w.saldo)}</td></tr>`).join(''))}
    <p class="ef-muted">Parte del efectivo del libro (${M(pr.saldo_inicial_cent)}) y proyecta ${pr.horizonte} días: cobros de las cuentas por cobrar según su vencimiento, pagos a proveedores según el vencimiento de las cuentas por pagar (las vencidas, el primer día), planilla y gastos generales, intereses y el flujo neto del resto del portafolio. Lo vencido por cobrar (${M(pr.vencido_por_cobrar_cent)}) no se proyecta hasta que se cobre. El horizonte y la caja mínima los fija la Jefatura de Finanzas.</p>`:'';
  const cajaF=c.caja_finanzas,dif=cajaF==null?null:Math.round((c.caja_libro-cajaF)*100);
  const cp=c.conc_proveedores,pf=c.puente_flujo;
  const controles=`<section class="card ef-panel"><h2>Controles y análisis</h2>
    <h3>Cuenta 42 contra la lista de cuentas por pagar</h3>${cp?`${ok(cp.cuadra,cp.cuadra?'El libro de proveedores coincide con la lista de cuentas por pagar':'Diferencia de '+M(cp.diferencia_cent)+' entre el libro y la lista')}
    <div class="table-wrap"><table class="data-table"><tbody><tr><td>Libro: compras de insumos y leche menos pagos (cuenta 42)</td><td class="num">${M(cp.ledger_cent)}</td></tr><tr><td>Lista de cuentas por pagar (saldo)</td><td class="num">${M(cp.cxp_saldo_cent)}</td></tr><tr><td>(−) Anticipos pagados sin factura todavía</td><td class="num">${M(-cp.anticipos_cent)}</td></tr><tr class="fila-total"><td>Diferencia</td><td class="num">${M(cp.diferencia_cent)}</td></tr></tbody></table></div>
    <p class="ef-muted">No incluye el portafolio de apertura ni los devengos de personal y servicios, que también viven en la 42.</p>`:'<p class="ef-muted">Sin datos.</p>'}
    <h3>Puente del flujo operativo · mes anterior → periodo actual</h3>${pf?`${pf.sin_periodo_anterior?'<p class="ef-muted">El mes anterior no tiene movimientos: la simulación empezó en este periodo, así que todo el flujo aparece como variación.</p>':''}
    <div class="table-wrap"><table class="data-table"><tbody><tr class="fila-total"><td>Flujo operativo del mes anterior</td><td class="num">${M(pf.inicio)}</td></tr>${pf.pasos.map(x=>`<tr><td>${e(x.t)}</td><td class="num">${x.v>0?'+':''}${M(x.v)}</td></tr>`).join('')}<tr class="fila-total"><td>Flujo operativo del periodo actual</td><td class="num">${M(pf.fin)}</td></tr></tbody></table></div>`:''}</section>`;
  return `<section class="card ef-panel"><h2>Estados financieros <small>· ${e(c.periodo?.nombre||'')} · derivados del libro diario</small></h2>
    <p class="ef-muted">Se arman solos con los asientos: no hay cifras aparte. Los devengos del mes (planilla, depreciación, intereses, impuesto y el resto del portafolio) se prorratean con el reloj, igual que el P&amp;L gerencial, y el mes anterior se cierra completo.</p>
    <h3>1 · Estado de resultados</h3>${estadoRes}
    <h3>2 · Balance general</h3>${ok(g.cuadra,g.cuadra?'Activo = Pasivo + Patrimonio ('+M(g.total_activo)+')':'Descuadrado: activo '+M(g.total_activo)+' ≠ pasivo + patrimonio '+M(g.total_pasivo+g.total_patrimonio))}${balGen}
    <h3>3 · Flujo de efectivo (método directo)</h3>${ok(fl.cuadra,fl.cuadra?'El flujo concilia con el saldo de la cuenta 10 Efectivo':'El flujo no concilia con la cuenta 10')}${flujo}
    <h3>4 · Cambios en el patrimonio</h3>${ok(pt.cuadra,pt.cuadra?'Concilia con el patrimonio del balance general':'No concilia con el balance general')}${patr}</section>
    <section class="card ef-panel"><h2>Proyección de caja <small>· ${pr?pr.horizonte:30} días</small></h2>${proy||'<p class="ef-muted">Sin proyección.</p>'}
    ${dif==null?'':`<p class="ef-muted">Conciliación: efectivo del libro ${M(c.caja_libro*100)} · caja de Finanzas ${M(cajaF*100)} · diferencia ${M(dif)}. ${Math.abs(dif)<=100?'✅ Coinciden.':'Revisa los asientos de caja: la diferencia no debería existir salvo redondeos.'}</p>`}</section>
    ${controles}
    <section class="card ef-panel"><h2>Balance de comprobación <small>· ${c.total_asientos} asientos</small></h2>
    <div class="notice ${b.cuadra?'success':'error'}">${b.cuadra?'✅ Cuadra: total debe = total haber ('+M(b.total_debe_cent)+')':'⛔ Descuadrado: debe '+M(b.total_debe_cent)+' ≠ haber '+M(b.total_haber_cent)}</div>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Cuenta</th><th class="num">Debe</th><th class="num">Haber</th><th class="num">Saldo deudor</th><th class="num">Saldo acreedor</th></tr></thead><tbody>${filas}</tbody><tfoot><tr><th>Totales</th><th class="num">${M(b.total_debe_cent)}</th><th class="num">${M(b.total_haber_cent)}</th><th class="num">${M(b.total_deudor_cent)}</th><th class="num">${M(b.total_acreedor_cent)}</th></tr></tfoot></table></div>
    <p class="ef-muted">Cada movimiento económico deja su asiento al ocurrir: ventas, cobros, compras, leche, pagos, producción, costo de ventas, almacén, transporte, mantenimiento y los devengos mensuales. Cuentas de 2 dígitos (PCGE).</p></section>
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
