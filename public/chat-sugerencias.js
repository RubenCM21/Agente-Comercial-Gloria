// Preguntas sugeridas de los chats: ordenadas según lo que el proceso necesita. Primero lo que espera una
// confirmación o validación; luego la acción siguiente del proceso; al final las consultas habituales.
const CLASE={confirmar:'primary',cancelar:'outline',accion:'secondary',completar:'outline',pregunta:'outline'};
export function chipsHtml(sugs,attr,h,{destino}={}){
  return `<div class="ef-shortcuts chat-sugs">${(sugs||[]).map(s=>{const x=typeof s==='string'?{texto:s,tipo:'pregunta'}:s;
    const a=x.tipo==='completar'?`data-chat-completar="${h.esc(x.texto)}" data-destino="${h.esc(destino||'')}"`:`${attr}="${h.esc(x.texto)}"`;
    return h.button((x.tipo==='completar'?'✏️ ':'')+x.texto,`${a} title="${h.esc(x.detalle||(x.tipo==='completar'?'Completa el dato que falta y envía':''))}"`,`${CLASE[x.tipo]||'outline'} sm chip-${x.tipo}`);}).join('')}</div>`;
}
export function sugerenciasAlmacen(rec){
  const r=[],t=rec?.orquestacion?.codigo;
  if(t==='PICKING_PENDIENTE'&&(rec.picking_borrador||[]).some(l=>l.reportado))r.push({texto:'Confirmar picking',tipo:'confirmar',detalle:'Registra las cantidades reportadas'});
  if(t==='EMBALAJE_PENDIENTE'||t==='PICKING_PENDIENTE'&&(rec.picking_borrador||[]).every(l=>l.reportado))r.push({texto:'Confirmar preparación y embalaje',tipo:'confirmar'});
  if((rec?.incidencias_picking||[]).some(i=>i.estado==='PENDIENTE'))r.push({texto:'Ver incidencias',tipo:'accion'});
  if(t==='PICKING_PENDIENTE')r.push({texto:'Encontré  cajas',tipo:'completar'});
  for(const q of ['¿Dónde están los lotes?','¿Cómo va el avance?','¿Existe otro lote disponible?','Ver incidencias'])if(!r.some(x=>x.texto===q))r.push({texto:q,tipo:'pregunta'});
  return r.slice(0,7);
}
export function sugerenciasTransporte(rec){
  const r=[],t=rec?.orquestacion?.codigo,gs=rec?.guias||[];
  if(gs.some(g=>(g.transporte?.incidentes||[]).some(i=>i.pendiente_aprobacion)))r.push({texto:'Aprobar desvío',tipo:'confirmar',detalle:'Fernando Ruiz aprueba la ruta alterna'});
  if(t==='GUIA_EMITIDA')r.push({texto:'Ya salí',tipo:'confirmar',detalle:'Confirma la carga y la salida con la guía'});
  if(t==='POD_PENDIENTE'||t==='POD_BLOQUEADO')r.push({texto:'Entregado a  a las ',tipo:'completar'});
  for(const q of ['¿Dónde estás?','¿Cuál es mi ETA?','Confirmar pago contra entrega'])r.push({texto:q,tipo:'pregunta'});
  return r.slice(0,6);
}
