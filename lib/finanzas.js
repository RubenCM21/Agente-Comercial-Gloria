// Finanzas Operativas y Gerenciales: consolida Comercial, Abastecimiento, Producción/Mantenimiento, WMS y TMS.
// Lee cada pedido con su seguimiento (que ya respeta el modo histórico), arma el P&L, la caja, CxC/CxP y el
// presupuesto; y atiende el chat SIE de Finanzas (Patricia Delgado – FP&A; Roberto Chávez – Crédito y Tesorería).
import {consulta} from './db.js';
import {falla} from './http.js';
import {conRepo} from './recorrido-db.js';
import {conWMS} from './wms.js';
import {seguimiento,registrarAnticipo,intentarFacturar,validarAbonoConEvidencia} from './recorrido.js';
import {prepararAbas,sincronizarAbas,leerAbas,accionAbas} from './abastecimiento.js';
import {INSUMOS} from '../public/abas-modelo.js';
import {economiaPedido,finanzasGenerales,flujoPedido,PERSONAL_FIN,MARGEN_MINIMO,costoEstandar,NOMBRE_PRD,periodo} from '../public/fin-modelo.js';

const r2=n=>Math.round((Number(n)||0)*100)/100;
const S=n=>'S/ '+r2(n).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const corto=id=>String(id||'').slice(0,8).toUpperCase();

async function prepararChat(q){
  await q(`CREATE TABLE IF NOT EXISTS fin_chat(id serial PRIMARY KEY,rol text NOT NULL,texto text NOT NULL,id_pedido text,ahora_sim text NOT NULL)`);
}
async function pedidosSesion(){
  return consulta(`SELECT p.id_pedido,p.id_cliente,p.estado,p.forma_pago,p.total,c.razon_social,c.linea_credito,c.deuda_vigente,c.plazo_credito_dias
    FROM pedidos p JOIN clientes c ON c.id_cliente=p.id_cliente WHERE p.estado<>'ANULADO' ORDER BY p.creado_en DESC,p.id_pedido LIMIT 40`);
}
// Estado financiero completo de la empresa a la hora consultada.
export async function leerFinanzas({ahora,historico=false,sesion}){
  const lista=await pedidosSesion();
  const recs=lista.length?await conRepo(async repo=>{const r=[];for(const p of lista)r.push(await seguimiento(repo,p.id_pedido));return r;},{lectura:true}):[];
  const abas=await conWMS(async q=>{await prepararAbas(q,sesion);if(!historico)await sincronizarAbas(q,ahora);return leerAbas(q,ahora,{historico});});
  const chat=await conWMS(async q=>{await prepararChat(q);return (await q('SELECT rol,texto,id_pedido,ahora_sim FROM fin_chat WHERE ahora_sim<=$1 ORDER BY id DESC LIMIT 40',[ahora])).reverse();});
  const hoy=String(ahora).slice(0,10);
  const pedidos=recs.map((rec,i)=>{const p=lista[i];rec.cliente={...(rec.cliente||{}),plazo_credito_dias:Number(p.plazo_credito_dias||0)};return {p,rec,eco:economiaPedido(rec)};});
  // CxC con saldo a la hora consultada (monto − cobros visibles).
  const cxc=pedidos.flatMap(({p,rec})=>(rec.cuentas_por_cobrar||[]).map(c=>{const cob=r2((rec.cobros||[]).filter(x=>x.id_cxc===c.id).reduce((s,x)=>s+Number(x.monto),0)),saldo=r2(Math.max(0,Number(c.monto)-cob));
    return {id:c.id,id_pedido:p.id_pedido,pedido:corto(p.id_pedido),cliente:p.razon_social,condicion:p.forma_pago,factura:(rec.facturas||[]).find(f=>f.id===c.id_factura)?.numero||'—',monto:Number(c.monto),cobrado:cob,saldo,vencimiento:c.vencimiento,vencida:saldo>0&&c.vencimiento<hoy,
      linea:Number(p.linea_credito||0),deuda:Number(p.deuda_vigente||0)};}));
  const adelantos=pedidos.filter(({rec})=>Number(rec.finanzas?.pendiente||0)>0&&rec.pedido?.forma_pago==='ANTICIPO'&&!(rec.guias||[]).some(g=>g.estado!=='EMITIDA')).map(({p,rec})=>({id_pedido:p.id_pedido,pedido:corto(p.id_pedido),cliente:p.razon_social,porcentaje:rec.finanzas.porcentaje,requerido:rec.finanzas.requerido,validado:rec.finanzas.validado,pendiente:rec.finanzas.pendiente}));
  const porFacturar=pedidos.filter(({rec})=>rec.decision_factura?.estado==='PUEDE_FACTURARSE').map(({p,rec})=>({id_pedido:p.id_pedido,pedido:corto(p.id_pedido),cliente:p.razon_social,cajas:rec.decision_factura.aceptadas}));
  const cxp=(abas.cxp||[]).map(c=>({id:c.id,tipo:c.tipo,ref:c.ref,proveedor:c.proveedor,concepto:c.concepto,condicion:c.condicion,vencimiento:c.vencimiento,original:c.original_cent/100,descuento:(c.descuento_cent||0)/100,neto:c.neto_cent/100,pagado:c.pagado_cent/100,saldo:c.saldo_cent/100,estado:c.estado,vencida:c.saldo_cent>0&&c.vencimiento<hoy}));
  const pagosCxP=r2(cxp.reduce((s,c)=>s+c.pagado,0));
  const per=periodo(ahora);
  const comprasPeriodo=r2((abas.ocs||[]).filter(o=>o.factura_sim&&o.factura_sim>=per.inicio&&o.factura_sim<=ahora).reduce((s,o)=>s+(o.neto_cent||0)/100/1.18,0));
  const inventarioValor=r2(Object.keys(INSUMOS).reduce((s,k)=>s+(abas.inventario?.[k]?.stock||0)*INSUMOS[k].precio,0));
  const gen=finanzasGenerales({pedidos,cxc,cxp,pagosCxP,comprasPeriodo,inventarioValor},ahora);
  const resumen=pedidos.map(({p,rec,eco})=>({id_pedido:p.id_pedido,pedido:corto(p.id_pedido),cliente:p.razon_social,forma_pago:p.forma_pago,estado:p.estado,base:eco?.base,venta_neta:eco?.venta_neta,contribucion:eco?.contribucion,margen_contribucion_pct:eco?.margen_contribucion_pct,utilidad_neta:eco?.utilidad_neta,cumple:eco?.cumple_umbral,flujo:flujoPedido(rec).filter(x=>x.hecho&&!x.na).length}));
  return {ahora,historico,general:gen,cxc,cxp,adelantos,por_facturar:porFacturar,pedidos:resumen,personal:PERSONAL_FIN,costos:Object.fromEntries(Object.keys(NOMBRE_PRD).map(k=>[k,costoEstandar(k)])),chat};
}

// ---------- Chat SIE de Finanzas ----------
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').trim();
const OPERATIVO=/\b(rack|pasillo|ubicacion|montacarga|picking|pallet|ruta|camion|conductor|gps|placa|cisterna|silo|lote|anden)\b/;
function elegirPedido(texto,fin,idActual){
  const t=String(texto).toUpperCase(),cands=fin.pedidos;
  for(const m of t.matchAll(/#?\b([0-9A-F]{4,8})\b/g)){const p=cands.find(x=>x.id_pedido.toUpperCase().startsWith(m[1]));if(p)return p;}
  return cands.find(x=>x.id_pedido===idActual)||cands[0]||null;
}
const ref=t=>{const m=String(t).toUpperCase().match(/\b(?:REF(?:ERENCIA)?|OP(?:ERACION)?)[:\s#]*([A-Z0-9][A-Z0-9._/-]{2,40})/);return m?m[1]:null;};
const monto=t=>{const m=String(t).replace(/(\d),(\d{3})\b/g,'$1$2').match(/(?:s\/\s*|por\s+|monto\s+)(\d+(?:\.\d{1,2})?)/i);return m?Number(m[1]):null;};

function resumenPedido(fin,p,rec,eco){
  if(!eco)return 'No tengo datos de ese pedido.';
  const est=eco.base==='PROYECTADO'?'(proyección con lo pedido; aún sin entrega)':eco.base==='ENTREGADO'?'(sobre lo entregado)':'(sobre lo facturado)';
  return `Pedido ${p.pedido} · ${p.cliente} ${est}\n• Venta neta ${S(eco.venta_neta)} (con IGV ${S(eco.total_con_igv)})\n• Costo de producción ${S(eco.cogs.total)} → Utilidad bruta ${S(eco.utilidad_bruta)} (${eco.margen_bruto_pct} %)\n• Logística WMS ${S(eco.wms.total)} + TMS ${S(eco.tms_total)}${eco.tms_sobrecosto?` (incluye sobrecosto ${S(eco.tms_sobrecosto)})`:''}\n• Margen de contribución ${S(eco.contribucion)} (${eco.margen_contribucion_pct} %) ${eco.cumple_umbral?'✅ sobre el umbral de 18 %':'⚠️ bajo el umbral de 18 %'}\n• Utilidad neta del pedido ${S(eco.utilidad_neta)} (${eco.margen_neto_pct} %) tras gastos asignados ${S(eco.gastos_asignados)} e IR 29.5 %\n• Cobranza: cobrado ${S(eco.cobrado)} · saldo ${S(eco.saldo)}${eco.alertas.length?'\n⚠️ '+eco.alertas.join('\n⚠️ '):''}\n— Mg. Patricia Delgado (OP-FIN-01)`;
}
function resumenGeneral(g){
  return `Resumen financiero · ${g.periodo.nombre} (día ${Math.floor(g.periodo.dias_transcurridos)+1} de ${g.periodo.dias_mes})\n• Ventas netas ${S(g.ventas)} · EBITDA ${S(g.ebitda)} (${g.margen_ebitda_pct} %) · Utilidad neta ${S(g.utilidad_neta)}\n• Caja disponible ${S(g.caja.saldo)} · CxC ${S(g.cxc.pendiente)} (vencido ${S(g.cxc.vencido)}) · CxP ${S(g.cxp.pendiente)}\n• Liquidez corriente ${g.indicadores.liquidez} · Capital de trabajo ${S(g.indicadores.capital_trabajo)} · ROE anualizado ${g.indicadores.roe_anual_pct} %\n• Ejecución presupuestal ${g.presupuesto.ejecucion_pct} % del prorrateo (${S(g.presupuesto.real)} de ${S(g.presupuesto.plan)})\n— Mg. Patricia Delgado (OP-FIN-01)`;
}
function resumenPresupuesto(g){
  return `Presupuesto de ${g.periodo.nombre}: ${S(g.presupuesto.mensual)} al mes; prorrateado a hoy ${S(g.presupuesto.plan)}, ejecutado ${S(g.presupuesto.real)} (${g.presupuesto.ejecucion_pct} %).\n${g.presupuesto.partidas.map(x=>`• ${x.nombre}: real ${S(x.real)} vs. plan ${S(x.plan)} (${x.desv>=0?'+':''}${x.desv_pct} %)`).join('\n')}${g.alertas.length?'\nAlertas:\n⚠️ '+g.alertas.slice(0,5).join('\n⚠️ '):'\nSin desviaciones relevantes.'}\n— Mg. Patricia Delgado (OP-FIN-01)`;
}
async function deepseek(mensaje,estado,env=process.env){
  if(!env.DEEPSEEK_API_KEY)return null;
  const system=`Eres el Agente de Finanzas de Gloria (Planta Huachipa). Hablan contigo Mg. Patricia Delgado (FP&A) y C.P.C. Roberto Chávez (Crédito, Cobranzas y Tesorería).
Responde en español, breve y claro, usando SOLO el ESTADO (no inventes cifras). Explica conceptos financieros (margen bruto, contribución, EBITDA, IGV 18 %, IR 29.5 %, PCGE) si los piden.
No ejecutas acciones: si piden validar, facturar, cobrar o pagar, indica la frase exacta del comando (p. ej. "Validar adelanto pedido #ABCD1234", "Autorizar factura pedido #ABCD1234", "Registrar cobro pedido #ABCD1234 ref OP-123", "Pagar CXP-OC-2026-004 ref TRF-88").
Si preguntan por racks, rutas, camiones o lotes, indica con amabilidad que eso lo ven Almacén (WMS) o Transporte (TMS).
ESTADO: ${JSON.stringify(estado).slice(0,5000)}`;
  try{
    const res=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',signal:AbortSignal.timeout(9000),headers:{Authorization:'Bearer '+env.DEEPSEEK_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({model:env.DEEPSEEK_MODEL||'deepseek-flash',temperature:0.2,max_tokens:500,thinking:{type:'disabled'},messages:[{role:'system',content:system},{role:'user',content:String(mensaje).slice(0,500)}]})});
    if(!res.ok)return null;const t=(await res.json()).choices?.[0]?.message?.content;return typeof t==='string'&&t.trim()?t.trim().slice(0,1200):null;
  }catch{return null;}
}
// Interpreta el mensaje: comandos con autorización humana explícita (quien escribe es el responsable) o consultas.
export async function chatFinanzas({mensaje,id_pedido,ahora,sesion,requiere_autorizacion=true}){
  const texto=String(mensaje||'').trim();if(!texto||texto.length>500)falla('Mensaje inválido (máximo 500 caracteres).');
  const m=norm(texto);
  const fin=await leerFinanzas({ahora,sesion});
  const p=elegirPedido(texto,fin,id_pedido);
  const recDe=async id=>conRepo(repo=>seguimiento(repo,id),{lectura:true});
  const base={requiere_autorizacion,tms:requiere_autorizacion};
  let respuesta,motor='reglas',accion=null;
  try{
    if(OPERATIVO.test(m)&&!/(costo|gasto|margen|rentab|factur|cobr|pag)/.test(m))
      respuesta='Esa consulta es operativa: la ubicación de racks, lotes y picking la ve el Agente de Almacén (WMS); rutas, camiones y conductores, el Agente de Transporte (TMS). Aquí vemos su impacto en costos, márgenes y caja.';
    else if(/validar (el )?adelanto/.test(m)){
      if(!p)falla('No hay pedidos en esta simulación.');
      const rec=await recDe(p.id_pedido),pend=Number(rec.finanzas?.pendiente||0);
      if(rec.pedido.forma_pago!=='ANTICIPO'||pend<=0)respuesta=`El pedido ${p.pedido} no tiene un adelanto pendiente.`;
      else{const r=ref(texto)||`ADEL-${p.pedido}-${String(ahora).slice(5,16).replace(/[-T:]/g,'')}`;
        const out=await conRepo(repo=>registrarAnticipo(repo,{...base,id_pedido:p.id_pedido,monto:pend,referencia:r}));accion='registrar_anticipo';
        respuesta=`✅ C.P.C. Roberto Chávez (OP-FIN-02) validó el adelanto de ${S(pend)} del pedido ${p.pedido} (ref. ${r}). Factura de anticipo ${out.factura?.numero||''} emitida; Transporte ya puede confirmar la salida.`;}
    }
    else if(/ampliar (la )?(linea de )?credito/.test(m)){
      if(!p)falla('No hay pedidos en esta simulación.');
      const extra=monto(texto)||5000;const [c]=await consulta('UPDATE clientes SET linea_credito=linea_credito+$2 WHERE id_cliente=(SELECT id_cliente FROM pedidos WHERE id_pedido=$1) RETURNING razon_social,linea_credito,deuda_vigente',[p.id_pedido,extra]);
      await conRepo(repo=>repo.insertar('bitacora_eventos',{id_pedido:p.id_pedido,agente:'Agente de Finanzas',rol:'Crédito y Cobranzas',actor:'C.P.C. Roberto Chávez (OP-FIN-02)',accion:`Amplió la línea de crédito de ${c.razon_social} en ${S(extra)} (nueva línea ${S(c.linea_credito)})`,detalle:{tipo:'LINEA_CREDITO_AMPLIADA',monto:extra},fecha_sim:String(ahora).slice(0,10)}));
      accion='ampliar_credito';respuesta=`✅ Línea de crédito de ${c.razon_social} ampliada en ${S(extra)}: nueva línea ${S(c.linea_credito)}, deuda vigente ${S(c.deuda_vigente)}, disponible ${S(Number(c.linea_credito)-Number(c.deuda_vigente))}. — C.P.C. Roberto Chávez (OP-FIN-02)`;
    }
    else if(/autorizar (la )?factura/.test(m)){
      if(!p)falla('No hay pedidos en esta simulación.');
      const out=await conRepo(repo=>intentarFacturar(repo,{...base,id_pedido:p.id_pedido,autoriza:true}));accion='facturar';
      respuesta=out.bloqueado?`⛔ No se emitió la factura del pedido ${p.pedido}: ${out.mensaje}`:out.factura?`✅ Factura electrónica ${out.factura.numero} emitida por ${S(out.factura.total)} tras verificar el POD. Se creó la cuenta por cobrar. — C.P.C. Roberto Chávez (OP-FIN-02)`:'La entrega ya estaba cubierta por el anticipo; no se emitió una factura duplicada.';
    }
    else if(/registrar (el )?(cobro|abono)/.test(m)){
      if(!p)falla('No hay pedidos en esta simulación.');
      const c=fin.cxc.find(x=>x.id_pedido===p.id_pedido&&x.saldo>0);
      if(!c)respuesta=`El pedido ${p.pedido} no tiene cuentas por cobrar con saldo.`;
      else{const r=ref(texto);if(!r)respuesta=`Para registrar el cobro de ${c.factura} (saldo ${S(c.saldo)}) indica la referencia bancaria, por ejemplo: "Registrar cobro pedido #${p.pedido} ref OP-12345".`;
        else{const imp=Math.min(c.saldo,monto(texto)||c.saldo);const out=await conRepo(repo=>validarAbonoConEvidencia(repo,{...base,id_pedido:p.id_pedido,id_cxc:c.id,monto:imp,referencia:r,fecha:String(ahora).slice(0,10)}));accion='registrar_cobro';
          respuesta=out.bloqueado?`⛔ ${out.mensaje}`:`✅ Cobro de ${S(imp)} registrado en ${c.factura} (ref. ${r}). Saldo ${S(Math.max(0,c.saldo-imp))}. La caja sube en ${S(imp)}. — C.P.C. Roberto Chávez (OP-FIN-02)`;}}
    }
    else if(/pagar\s+cxp-/.test(m)||/\bpagar (la )?(cuenta|oc|cxp)/.test(m)){
      const id=(texto.toUpperCase().match(/CXP-(?:TRL-)?[A-Z0-9-]+/)||[])[0];const c=fin.cxp.find(x=>x.id===id)||fin.cxp.find(x=>id&&x.id.endsWith(id.replace(/^CXP-/,'')));
      if(!c)respuesta='Indica la cuenta por pagar, por ejemplo: "Pagar CXP-OC-2026-004 ref TRF-123".';
      else if(c.saldo<=0)respuesta=`${c.id} ya está pagada.`;
      else{const r=ref(texto);if(!r)respuesta=`Para pagar ${c.id} (saldo ${S(c.saldo)}) indica la referencia de la transferencia: "Pagar ${c.id} ref TRF-123".`;
        else{const imp=Math.min(c.saldo,monto(texto)||c.saldo);const out=await conWMS(async q=>{await prepararAbas(q,sesion);return accionAbas(q,{accion:'abas_abonar',id_cxp:c.id,monto:imp,referencia:r},ahora);});accion='pagar_cxp';
          respuesta=`✅ ${out.mensaje} Egreso de caja ${S(imp)} a ${c.proveedor}${c.descuento?` (ya descontada la nota de reclamo NC-PROV de ${S(c.descuento)})`:''}. — C.P.C. Roberto Chávez (OP-FIN-02)`;}}
    }
    else if(/presupuesto/.test(m))respuesta=resumenPresupuesto(fin.general);
    else if(/descuento/.test(m)&&p&&/\d/.test(m)){
      const d=Number((m.match(/(\d+(?:\.\d+)?)\s*%/)||[])[1]);
      if(!Number.isFinite(d))respuesta='Indica el porcentaje de descuento, por ejemplo: "¿Un descuento de 8 % mantiene el margen?".';
      else{const rec=await recDe(p.id_pedido);const sim={...rec,lineas:rec.lineas.map(l=>({...l,descuento_pct:d}))};const e=economiaPedido(sim);
        respuesta=`Con ${d} % de descuento, el pedido ${p.pedido} tendría margen de contribución ${S(e.contribucion)} (${e.margen_contribucion_pct} %). ${e.cumple_umbral?'✅ Se mantiene ≥ 18 %: Mg. Patricia Delgado puede aprobar la excepción comercial.':'⛔ Queda por debajo de 18 %: Mg. Patricia Delgado rechaza la excepción comercial.'}`;}
    }
    else if(/rentabilidad|margen|utilidad del pedido|resumen del pedido|como va el pedido/.test(m)&&p){const rec=await recDe(p.id_pedido);respuesta=resumenPedido(fin,p,rec,economiaPedido(rec));}
    else if(/resumen financiero|como va(n)? (la empresa|las finanzas)|estado de resultados|ebitda|caja/.test(m))respuesta=resumenGeneral(fin.general);
    else{const ia=await deepseek(texto,{general:{...fin.general,pl:fin.general.pl.map(x=>[x.t,x.v])},pedido:p&&fin.pedidos.find(x=>x.id_pedido===p.id_pedido),cxc:fin.cxc.slice(0,8),cxp:fin.cxp.filter(x=>x.saldo>0).slice(0,8),adelantos:fin.adelantos,por_facturar:fin.por_facturar});
      if(ia){respuesta=ia;motor='DeepSeek + reglas';}
      else respuesta='Puedo ayudarte con: «Resumen financiero», «¿Cómo va la rentabilidad del pedido?», «¿Cómo va el presupuesto del mes?», «Validar adelanto pedido #XXXX», «Ampliar crédito cliente por S/ 5000», «Autorizar factura pedido #XXXX», «Registrar cobro pedido #XXXX ref OP-123», «Pagar CXP-OC-2026-004 ref TRF-123» o «¿Un descuento de 8 % mantiene el margen?».';}
  }catch(e){respuesta='⛔ '+(e.message||'No se pudo completar la operación.');}
  await conWMS(async q=>{await prepararChat(q);await q('INSERT INTO fin_chat(rol,texto,id_pedido,ahora_sim) VALUES($1,$2,$3,$4),($5,$6,$3,$4)',['usuario',texto,p?.id_pedido||null,ahora,'agente',respuesta]);});
  // La consulta y su respuesta quedan en la bitácora del pedido (auditoría).
  if(p)await conRepo(repo=>repo.insertar('bitacora_eventos',{id_pedido:p.id_pedido,agente:'Agente de Finanzas',rol:'Chat SIE Finanzas',actor:'Finanzas (chat)',accion:`Chat: «${texto.slice(0,120)}» → ${respuesta.split('\n')[0].slice(0,160)}`,detalle:{tipo:'CHAT_FINANZAS',accion,motor},fecha_sim:String(ahora).slice(0,10)})).catch(()=>{});
  return {mensaje:respuesta,motor,accion};
}
