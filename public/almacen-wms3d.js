// Simulación 3D del Almacén (Three.js r170, servido desde /vendor). Todo el movimiento se interpola en memoria
// a 60 FPS con el reloj de la simulación; los datos (lotes, pedido) llegan del servidor cada 8 s o tras una acción.
// Los recorridos van por pasillos en ángulo recto: nunca atraviesan racks.
import * as THREE from './vendor/three.module.min.js';
import {NAVES,coordPosicion,zonas,LAB,PLANTA,ruta,puntoEnRuta,tareaOtros,otrosProductos,montacargasEnRecarga,TIEMPOS_INGRESO,estadoLote,asignarPosicion,esOtros} from './wms-modelo.js?v=1';
import {ahoraSim,ahoraSimMin} from './reloj-sim.js?v=1';
import {aMin} from './produccion-plan.js?v=6';

const COLOR={EN_INSPECCION:0xf2b705,LIBERADO:0x1f9d55,RESERVADO:0x2563eb,BLOQUEADO:0xdc2626,EN_RECEPCION:0xf97316,OTROS:0xb8bfc9,OTROS_REC:0x9aa3ae,OTROS_ST:0x8b95a3};
let S=null;

// ---------- utilidades de geometría ----------
const mat=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:0.75,metalness:0.05,...o});
const caja=(w,h,d,m)=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
function etiqueta(texto,{color='#1e293b',fondo='rgba(255,255,255,.92)',escala=1,borde='#cbd5e1'}={}){
  const c=document.createElement('canvas'),x=c.getContext('2d'),f=34;x.font=`600 ${f}px Inter,system-ui,sans-serif`;
  const w=Math.ceil(x.measureText(texto).width)+36;c.width=w;c.height=f+26;
  x.font=`600 ${f}px Inter,system-ui,sans-serif`;x.fillStyle=fondo;x.strokeStyle=borde;x.lineWidth=3;
  const r=14;x.beginPath();x.roundRect(2,2,w-4,c.height-4,r);x.fill();x.stroke();x.fillStyle=color;x.textBaseline='middle';x.fillText(texto,18,c.height/2+1);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true}));s.renderOrder=10;
  s.scale.set(w/c.height*1.1*escala,1.1*escala,1);return s;
}
function persona(color,nombre){
  const g=new THREE.Group();
  const cuerpo=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.38,1.15,14),mat(color));cuerpo.position.y=0.85;
  const cabeza=new THREE.Mesh(new THREE.SphereGeometry(0.27,16,12),mat(0xf1c9a5));cabeza.position.y=1.68;
  const casco=new THREE.Mesh(new THREE.SphereGeometry(0.29,16,8,0,Math.PI*2,0,Math.PI/2),mat(nombre?0xffffff:0x9ca3af));casco.position.y=1.72;
  const piernas=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.26,0.4,12),mat(0x334155));piernas.position.y=0.2;
  g.add(cuerpo,cabeza,casco,piernas);
  if(nombre){const e=etiqueta(nombre,{escala:1.05,color:'#0f172a'});e.position.y=2.7;g.add(e);g.userData.etiqueta=e;}
  return g;
}
function montacargas(id,color=0xf5b800){
  const g=new THREE.Group();
  const base=caja(1.3,0.6,2,mat(color));base.position.y=0.45;
  const cabina=caja(1.2,1.1,0.9,mat(0x1f2937,{transparent:true,opacity:0.55}));cabina.position.set(0,1.25,0.35);
  const mastil=caja(1.0,2.6,0.12,mat(0x374151));mastil.position.set(0,1.35,-1.05);
  const horquilla=caja(0.9,0.08,1.1,mat(0x4b5563));horquilla.position.set(0,0.25,-1.6);
  const rueda=new THREE.CylinderGeometry(0.28,0.28,0.25,14),rm=mat(0x111827);
  for(const [x,z] of [[-0.62,0.6],[0.62,0.6],[-0.62,-0.6],[0.62,-0.6]]){const r=new THREE.Mesh(rueda,rm);r.rotation.z=Math.PI/2;r.position.set(x,0.28,z);g.add(r);}
  const luz=new THREE.Mesh(new THREE.SphereGeometry(0.12,10,8),new THREE.MeshBasicMaterial({color:0x22c55e}));luz.position.set(0,1.9,0.35);luz.visible=false;
  g.add(base,cabina,mastil,horquilla,luz);g.userData={tipo:'montacargas',id,luz,horquilla};
  const e=etiqueta(id,{escala:0.55,color:'#334155'});e.position.y=2.6;g.add(e);
  return g;
}
const geoPallet=new THREE.BoxGeometry(1.15,1,1.0),geoBase=new THREE.BoxGeometry(1.2,0.14,1.05),matBase=mat(0x9a6b3f);
const cacheMat=new Map();const matColor=c=>{if(!cacheMat.has(c))cacheMat.set(c,mat(c,{roughness:0.6}));return cacheMat.get(c);};
function pallet(color,alto=0.9){
  const g=new THREE.Group(),b=new THREE.Mesh(geoBase,matBase),m=new THREE.Mesh(geoPallet,matColor(color));
  m.scale.y=alto;m.position.y=0.07+alto/2;b.position.y=0.07;g.add(b,m);return g;
}
function camion(){
  const g=new THREE.Group();
  const remolque=caja(2.6,2.8,7.5,mat(0xf8fafc));remolque.position.set(0,1.9,-1);
  const franja=caja(2.62,0.35,7.52,mat(0x1d4ed8));franja.position.set(0,1.0,-1);
  const cab=caja(2.5,2.3,2.2,mat(0x1e3a8a));cab.position.set(0,1.55,-5.9);
  g.add(remolque,franja,cab);return g;
}

// ---------- escena estática ----------
function construir(){
  const wrap=document.createElement('div');wrap.className='wms3d-wrap';
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
  wrap.appendChild(renderer.domElement);
  const pop=document.createElement('div');pop.className='wms3d-pop';pop.hidden=true;wrap.appendChild(pop);
  const leyenda=document.createElement('div');leyenda.className='wms3d-leyenda';
  leyenda.innerHTML=[['#f97316','Recepción'],['#f2b705','En inspección'],['#1f9d55','Liberado'],['#2563eb','Reservado (pedido)'],['#dc2626','Bloqueado'],['#b8bfc9','Otros productos']].map(([c,t])=>`<span><i style="background:${c}"></i>${t}</span>`).join('');
  wrap.appendChild(leyenda);
  const scene=new THREE.Scene();scene.background=new THREE.Color(0xeef2f7);scene.fog=new THREE.Fog(0xeef2f7,140,330);
  const camera=new THREE.PerspectiveCamera(42,1,0.5,600);
  scene.add(new THREE.HemisphereLight(0xffffff,0x94a3b8,1.35));
  const sol=new THREE.DirectionalLight(0xffffff,1.3);sol.position.set(40,80,50);scene.add(sol);
  const suelo=new THREE.Mesh(new THREE.PlaneGeometry(700,700),mat(0xe2e8f0));suelo.rotation.x=-Math.PI/2;suelo.position.set(4,-0.01,-2);scene.add(suelo);
  const pista=new THREE.Mesh(new THREE.PlaneGeometry(120,10),mat(0xcbd5e1));pista.rotation.x=-Math.PI/2;pista.position.set(4,0,-31);scene.add(pista);
  const S0={wrap,renderer,scene,camera,pop,pick:[],actores:{},palletsGrupo:new THREE.Group(),otrosGrupo:new THREE.Group(),dinamico:new THREE.Group()};
  scene.add(S0.palletsGrupo,S0.otrosGrupo,S0.dinamico);
  for(const [alm,n] of Object.entries(NAVES)){
    const fria=alm==='ALM-FRIO',w=n.x1-n.x0,d=n.z1-n.z0,cx=(n.x0+n.x1)/2,cz=(n.z0+n.z1)/2;
    const piso=caja(w,0.12,d,mat(fria?0xdbeafe:0xfaf1e4));piso.position.set(cx,0.02,cz);scene.add(piso);
    const muro=mat(fria?0x93c5fd:0xfcd9a8,{transparent:true,opacity:0.32});
    for(const [x,z,ww,dd] of [[cx,n.z0,w,0.3],[n.x0,cz,0.3,d],[n.x1,cz,0.3,d]]){const m=caja(ww,3.2,dd,muro);m.position.set(x,1.6,z);scene.add(m);}
    // Frente abierto en recepción (lado de planta), con dos tramos de muro.
    for(const x of [n.x0+w*0.15,n.x1-w*0.15]){const m=caja(w*0.3,3.2,0.3,muro);m.position.set(x,1.6,n.z1);scene.add(m);}
    const luz=new THREE.PointLight(fria?0x8ec5ff:0xffc27a,fria?40:32,60,1.4);luz.position.set(cx,9,cz);scene.add(luz);
    const t=etiqueta(fria?'ALM-FRIO · Cámara Fría (2–6 °C)':'ALM-ATE · Cámara Seca',{escala:1.5,color:fria?'#1d4ed8':'#9a3412'});t.position.set(cx,5.2,n.z0);scene.add(t);
    const z=zonas(alm);
    const zona=(x,zz,ww,dd,c,txt)=>{const p=caja(ww,0.05,dd,mat(c,{transparent:true,opacity:0.55}));p.position.set(x,0.1,zz);scene.add(p);const e=etiqueta(txt,{escala:1.05});e.position.set(x,1.6,zz);scene.add(e);};
    zona(z.recepcion.x-3,z.recepcion.z,10,3.2,0xfed7aa,'Recepción');
    zona(z.staging.x,z.staging.z,w-10,3.4,0xc7d2fe,'Muelle · Staging / Salida');
    // Racks: parantes y largueros (2 niveles por bahía).
    const parante=mat(0x475569),larguero=mat(0xf08a24),ancho=(w-8)/n.bahias;
    for(let k=1;k<=n.racks;k++){
      const zr=-4-(k-1)*4.2;
      for(let b=0;b<=n.bahias;b++)for(const dz of [-0.55,0.55]){const p=caja(0.1,3.3,0.1,parante);p.position.set(n.x0+4+b*ancho,1.65,zr+dz);scene.add(p);}
      for(const y of [1.25,2.7])for(const dz of [-0.55,0.55]){const l=caja(w-8,0.1,0.08,larguero);l.position.set(cx,y,zr+dz);scene.add(l);}
      const e=etiqueta(`${n.prefijo}-${String(k).padStart(2,'0')}`,{escala:0.55,color:'#475569'});e.position.set(n.x0+2.6,3.6,zr);scene.add(e);
    }
    // Jaula segregada (bloqueados).
    const jaula=new THREE.Mesh(new THREE.BoxGeometry(5,2.6,3),new THREE.MeshBasicMaterial({color:0xdc2626,wireframe:true}));jaula.position.set(z.jaula.x,1.3,z.jaula.z);scene.add(jaula);
    const jp=caja(5,0.05,3,mat(0xfecaca,{transparent:true,opacity:0.6}));jp.position.set(z.jaula.x,0.11,z.jaula.z);scene.add(jp);
    const je=etiqueta('Jaula segregada',{escala:0.95,color:'#b91c1c'});je.position.set(z.jaula.x,3.2,z.jaula.z);scene.add(je);
    // Puertas de muelle y estación de carga de montacargas.
    for(let i=0;i<3;i++){const p=caja(3,2.8,0.2,mat(0x334155));p.position.set(n.x0+w*(i+1)/4,1.4,n.z0-0.05);scene.add(p);}
    const carga=caja(2.2,0.05,2.2,mat(0x86efac,{transparent:true,opacity:0.7}));carga.position.set(n.x0+2.4,0.1,n.z1-2.2);scene.add(carga);
    const ce=etiqueta('Carga de baterías',{escala:0.45,color:'#166534'});ce.position.set(n.x0+2.4,1.2,n.z1-2.2);scene.add(ce);
  }
  // Laboratorio de Calidad acristalado.
  const vidrio=new THREE.Mesh(new THREE.BoxGeometry(LAB.ancho,3,LAB.fondo),new THREE.MeshStandardMaterial({color:0x7dd3fc,transparent:true,opacity:0.18,roughness:0.1,metalness:0.2}));
  vidrio.position.set(LAB.x,1.5,LAB.z);vidrio.userData={tipo:'laboratorio'};scene.add(vidrio);S0.pick.push(vidrio);S0.labVidrio=vidrio;
  const marco=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(LAB.ancho,3,LAB.fondo)),new THREE.LineBasicMaterial({color:0x0284c7}));marco.position.copy(vidrio.position);scene.add(marco);
  const mesa=caja(4,0.9,1.2,mat(0xe5e7eb));mesa.position.set(LAB.x,0.45,LAB.z-2);scene.add(mesa);
  const equipo=caja(0.6,0.5,0.5,mat(0x0f766e));equipo.position.set(LAB.x-1,1.15,LAB.z-2);scene.add(equipo);
  const le=etiqueta('Laboratorio QM',{escala:1.2,color:'#0369a1'});le.position.set(LAB.x,3.8,LAB.z);scene.add(le);S0.labEtiqueta=le;
  // Planta: las tres líneas independientes al frente.
  const lineas=[['LP-01','Línea 1 · Leche fresca','Pasteurizador HTST + envasadora refrigerada. Entrega lotes a la Cámara Fría.',0x60a5fa],
    ['LP-02','Línea 2 · Leche entera UHT','Esterilizador UHT + envasadora aséptica. Entrega lotes a la Cámara Seca.',0xa78bfa],
    ['LP-03','Línea 3 · Leche evaporada','Evaporador al vacío + cerradora de latas + autoclave. Entrega lotes a la Cámara Seca.',0xfb923c]];
  S0.maquinas={};
  for(const [cod,nombre,funcion,c] of lineas){
    const g=new THREE.Group(),p=PLANTA[cod];g.position.set(p.x,0,p.z);
    const base=caja(10,0.3,5,mat(0xcbd5e1));base.position.y=0.15;g.add(base);
    const t1=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,3.6,20),mat(c,{metalness:0.4,roughness:0.35}));t1.position.set(-2.8,2.1,0);g.add(t1);
    const t2=new THREE.Mesh(new THREE.CylinderGeometry(0.8,0.8,2.6,20),mat(0xe2e8f0,{metalness:0.6,roughness:0.3}));t2.position.set(-0.6,1.6,0);g.add(t2);
    const env=caja(3,1.8,2.2,mat(0x94a3b8));env.position.set(2.6,1.2,0);g.add(env);
    const rot=new THREE.Mesh(new THREE.TorusGeometry(0.55,0.12,8,20),mat(0x0f172a));rot.position.set(2.6,2.4,1.15);g.add(rot);
    const cinta=caja(8,0.25,0.8,mat(0x334155));cinta.position.set(0,0.55,2.2);g.add(cinta);
    const e=etiqueta(`${cod} · ${nombre.split('· ')[1]}`,{escala:1.25});e.position.set(0,4.8,0);g.add(e);
    g.traverse(o=>{if(o.isMesh)o.userData={tipo:'maquina',codigo:cod,nombre,funcion};});
    scene.add(g);S0.pick.push(...g.children.filter(o=>o.isMesh));S0.maquinas[cod]={g,rot,t1};
  }
  // Rutas de planta a recepción (marcas en el piso).
  for(const [cod,alm] of [['LP-01','ALM-FRIO'],['LP-02','ALM-ATE'],['LP-03','ALM-ATE']]){
    const a=PLANTA[cod],b=zonas(alm).recepcion,len=Math.abs(a.z-b.z);
    const m=caja(0.35,0.03,len,mat(0x94a3b8));m.position.set(a.x,0.06,(a.z+b.z)/2);scene.add(m);
    const h=caja(Math.abs(a.x-b.x)+0.35,0.03,0.35,mat(0x94a3b8));h.position.set((a.x+b.x)/2,0.06,b.z+1.6);scene.add(h);
  }
  // Actores con ficha (operarios definidos) y anónimos de Otros productos.
  const A=S0.actores;
  for(const [id,c,n] of [['OP-WMS-REC',0x2563eb,'Carlos'],['OP-QM-01',0x14b8a6,'Dra. Elena'],['OP-WMS-SEB',0xf97316,'Sebastián'],['OP-WMS-DES',0x16a34a,'Pedro']]){
    const p=persona(c,n);p.traverse(o=>{if(o.isMesh)o.userData={tipo:'operario',id};});A[id]=p;scene.add(p);S0.pick.push(...p.children.filter(o=>o.isMesh));
  }
  for(let i=0;i<4;i++){const p=persona(0x9ca3af,null);p.traverse(o=>{if(o.isMesh)o.userData={tipo:'otros_operario'};});A['GRIS-'+i]=p;scene.add(p);S0.pick.push(...p.children.filter(o=>o.isMesh));}
  for(const n of Object.values(NAVES))for(const id of n.montacargas){const m=montacargas(id,id.endsWith('1')?0xf5b800:0xd4b24c);A[id]=m;scene.add(m);}
  S0.camionPedido=camion();S0.camionOtros=camion();S0.camionPedido.visible=S0.camionOtros.visible=false;scene.add(S0.camionPedido,S0.camionOtros);
  S0.cargaPallet=pallet(COLOR.EN_RECEPCION);S0.cargaPallet.visible=false;scene.add(S0.cargaPallet);
  S0.cargaOtros={};for(const id of ['MC-F2','MC-A2','MC-A3']){const p=pallet(COLOR.OTROS);p.visible=false;scene.add(p);S0.cargaOtros[id]=p;}
  // Cámara orbital propia (sin dependencias): arrastrar = girar, Mayús/derecho = desplazar, rueda = acercar.
  S0.orbita={target:new THREE.Vector3(4,0,-1),r:74,th:0,ph:0.86};S0.objetivo=null;
  instalarControles(S0);
  return S0;
}

function instalarControles(S0){
  const el=S0.renderer.domElement;let drag=null,movido=0;
  el.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey};movido=0;el.setPointerCapture(e.pointerId);});
  el.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;movido+=Math.abs(dx)+Math.abs(dy);S0.objetivo=null;
    const o=S0.orbita;if(drag.pan){const k=o.r/600,s=Math.sin(o.th),c=Math.cos(o.th);o.target.x-=(dx*c-dy*s)*k;o.target.z-=(dx*s+dy*c)*k;}
    else{o.th-=dx*0.005;o.ph=Math.max(0.25,Math.min(1.35,o.ph-dy*0.004));}});
  el.addEventListener('pointerup',e=>{const fue=drag&&movido<6;drag=null;if(fue)seleccionar(e);});
  el.addEventListener('contextmenu',e=>e.preventDefault());
  el.addEventListener('wheel',e=>{e.preventDefault();S0.objetivo=null;S0.orbita.r=Math.max(10,Math.min(170,S0.orbita.r*(1+Math.sign(e.deltaY)*0.08)));},{passive:false});
}
const PRESETS={
  panoramica:()=>({target:new THREE.Vector3(4,0,-1),r:74,th:0,ph:0.86}),
  fria:()=>({target:new THREE.Vector3(-24,0,-9),r:40,th:-0.32,ph:0.82}),
  seca:()=>({target:new THREE.Vector3(28,0,-9),r:46,th:0.3,ph:0.82}),
  lab:()=>({target:new THREE.Vector3(LAB.x,0.5,LAB.z),r:17,th:0.15,ph:0.85}),
  pedido:()=>{const p=S?.focoPedido||{x:28,z:-17};return {target:new THREE.Vector3(p.x,0,p.z),r:30,th:0.1,ph:0.8};}
};
export function vistaCamara(nombre){if(!S)return;const p=(PRESETS[nombre]||PRESETS.panoramica)();S.objetivo=p;}

// ---------- selección (Raycaster) ----------
const raycaster=new THREE.Raycaster(),puntero=new THREE.Vector2();
function seleccionar(e){
  const r=S.renderer.domElement.getBoundingClientRect();
  puntero.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
  raycaster.setFromCamera(puntero,S.camera);
  const hit=raycaster.intersectObjects(S.pick,false).find(h=>h.object.userData?.tipo);
  if(!hit){S.pop.hidden=true;return;}
  const html=S.opciones?.describir?.(hit.object.userData,S.datos)||'';
  if(!html){S.pop.hidden=true;return;}
  S.pop.innerHTML=`<button class="wms3d-cerrar" aria-label="Cerrar">✕</button>${html}`;S.pop.hidden=false;
  const x=Math.min(r.width-300,Math.max(8,e.clientX-r.left+12)),y=Math.min(r.height-60,Math.max(8,e.clientY-r.top-20));
  S.pop.style.left=x+'px';S.pop.style.top=y+'px';
}

// ---------- datos → pallets ----------
function lotesPropiosAhora(ahora){
  return (S.datos?.wms?.lotes||[]).filter(l=>Number(l.cajas)>0).map(l=>({...l,...estadoActual(l,ahora)}));
}
function estadoActual(l,ahora){const e=estadoLote(l,ahora);return {estado_wms:e.estado,subfase:e.subfase||null,pct_etapa:e.pct,pct_calidad:e.pct_calidad};}
function reconstruir(ahora){
  const G=S.palletsGrupo,O=S.otrosGrupo;
  S.pick=S.pick.filter(o=>!['lote','otros'].includes(o.userData?.tipo));
  G.clear();O.clear();
  const lotes=lotesPropiosAhora(ahora),ocupadas=new Set(lotes.filter(l=>/^[FA]-/.test(l.posicion||'')).map(l=>l.posicion));
  const enRec={'ALM-FRIO':0,'ALM-ATE':0},enJaula={'ALM-FRIO':0,'ALM-ATE':0};
  S.putaway=null;
  for(const l of lotes){
    const alm=l.almacen in NAVES?l.almacen:'ALM-ATE',z=zonas(alm);
    const color=l.subfase?COLOR.EN_RECEPCION:COLOR[l.estado_wms]||COLOR.LIBERADO;
    const p=pallet(color,0.55+Math.min(0.6,Number(l.cajas)/200));p.userData={tipo:'lote',id_lote:l.id_lote};
    p.children.forEach(m=>{m.userData={tipo:'lote',id_lote:l.id_lote};S.pick.push(m);});
    if(l.subfase==='PUTAWAY'){
      const destino=coordPosicion(l.posicion)||coordPosicion(asignarPosicion(alm,ocupadas));
      S.putaway={lote:l,alm,destino,desde:{x:z.recepcion.x-5+enRec[alm]*1.4,z:z.recepcion.z},pallet:p,color};
      continue;
    }
    if(l.subfase==='RECEPCION'){p.position.set(z.recepcion.x-5+(enRec[alm]++)*1.4,0.12,z.recepcion.z);}
    else if(l.estado_wms==='BLOQUEADO'){const i=enJaula[alm]++;p.position.set(z.jaula.x-1.5+(i%3)*1.4,0.12,z.jaula.z-0.6+Math.floor(i/3)*1.2);}
    else{const c=coordPosicion(l.posicion);if(!c)continue;p.position.set(c.x,c.y-0.5,c.z);}
    G.add(p);
  }
  // Otros productos (gris, sin ficha): ciclo diario determinista.
  const otros=otrosProductos(ahora,ocupadas);S.otros=otros;
  const st={'ALM-FRIO':0,'ALM-ATE':0},rc={'ALM-FRIO':0,'ALM-ATE':0};
  for(const l of otros.lotes){
    const z=zonas(l.almacen),p=pallet(String(l.posicion).startsWith('ST-')?COLOR.OTROS_ST:l.estado==='EN_RECEPCION'?COLOR.OTROS_REC:COLOR.OTROS,0.6+(l.cajas%3)*0.12);
    p.children.forEach(m=>{m.userData={tipo:'otros',almacen:l.almacen};S.pick.push(m);});
    if(String(l.posicion).startsWith('ST-')){const i=st[l.almacen]++;p.position.set(z.staging.x-(NAVES[l.almacen].x1-NAVES[l.almacen].x0-12)/2+(i%10)*2.2,0.12,z.staging.z-0.8+Math.floor(i/10)*1.6);}
    else if(l.estado==='EN_RECEPCION'){const i=rc[l.almacen]++;p.position.set(z.recepcion.x+2+(i%4)*1.4,0.12,z.recepcion.z-0.7+Math.floor(i/4)*1.3);}
    else{const c=coordPosicion(l.posicion);if(!c)continue;p.position.set(c.x,c.y-0.5,c.z);}
    O.add(p);
  }
  // Foco del pedido activo: centro de sus lotes reservados (o staging de la nave).
  const res=lotes.filter(l=>(l.pedidos||[]).some(x=>x.id_pedido===S.datos?.rec?.pedido?.id_pedido)).map(l=>coordPosicion(l.posicion)).filter(Boolean);
  S.focoPedido=res.length?{x:res.reduce((s,c)=>s+c.x,0)/res.length,z:res.reduce((s,c)=>s+c.z,0)/res.length}:null;
  S.reservasPedido=res;
}

// ---------- animación ----------
const ciclo=(ms,periodo)=>(ms%periodo)/periodo;
function colocar(obj,p,y=0){obj.position.set(p.x,y,p.z);if(p.dir!==undefined)obj.rotation.y=p.dir+Math.PI;}
function recorrido(obj,pts,f){colocar(obj,puntoEnRuta(pts,f));}
function idaVuelta(pts,f){return f<0.5?puntoEnRuta(pts,f*2):puntoEnRuta([...pts].reverse(),(f-0.5)*2);}
function animar(ms){
  const ahora=ahoraSim(),t=ahoraSimMin(),A=S.actores,rec=S.datos?.rec;
  if(!S.ultimo||Math.abs(t-S.ultimo)>=1||S.sucio){reconstruir(ahora);S.ultimo=t;S.sucio=false;}
  const zF=zonas('ALM-FRIO'),zA=zonas('ALM-ATE');
  // Montacargas: estacionados en carga; los que están en recarga muestran luz verde.
  const recarga=montacargasEnRecarga(ahora).map(r=>r.id);
  const parquear=(id,i)=>{const alm=id.startsWith('MC-F')?'ALM-FRIO':'ALM-ATE',n=NAVES[alm];colocar(A[id],{x:n.x0+1.6+i*1.6,z:n.z1-2.2+(i%2?0:0),dir:0});A[id].userData.luz.visible=recarga.includes(id)&&Math.floor(ms/500)%2===0;};
  ['MC-F1','MC-F2'].forEach((id,i)=>parquear(id,i));['MC-A1','MC-A2','MC-A3'].forEach((id,i)=>parquear(id,i));
  S.cargaPallet.visible=false;Object.values(S.cargaOtros).forEach(p=>p.visible=false);
  // Carlos: recepción y putaway del lote propio con el montacargas reservado a pedidos (MC-x1).
  const carlos=A['OP-WMS-REC'];
  if(S.putaway&&S.putaway.destino){
    const {lote,alm,destino,desde,color}=S.putaway,mc=A[alm==='ALM-FRIO'?'MC-F1':'MC-A1'],ing=TIEMPOS_INGRESO[lote.id_producto];
    const f=Math.max(0,Math.min(1,(t-aMin(lote.fin)-ing.recepcion)/ing.putaway));
    const pts=ruta(desde,{x:destino.x,z:destino.z,pasillo_z:destino.pasillo_z},alm);
    const p=f<0.7?puntoEnRuta(pts,f/0.7):puntoEnRuta([...pts].reverse(),(f-0.7)/0.3);
    colocar(mc,p);colocar(carlos,{x:p.x,z:p.z,dir:p.dir},0.75);
    if(f<0.7){S.cargaPallet.visible=true;S.cargaPallet.children[1].material=matColor(color);S.cargaPallet.position.set(p.x-Math.sin(p.dir)*1.6,0.35,p.z-Math.cos(p.dir)*1.6);S.cargaPallet.rotation.y=p.dir;}
  }else{
    const rec0=lotesPropiosAhora(ahora).find(l=>l.subfase==='RECEPCION'),z=rec0?zonas(rec0.almacen):zA;
    colocar(carlos,{x:z.recepcion.x+(rec0?Math.sin(ms/700)*1.2:4),z:z.recepcion.z+1.6,dir:0});
  }
  // Dra. Elena: activa en el laboratorio si hay lotes propios en cuarentena.
  const enQM=lotesPropiosAhora(ahora).filter(l=>l.estado_wms==='EN_INSPECCION');
  const elena=A['OP-QM-01'];
  if(enQM.length){const f=ciclo(ms,9000);const pts=[{x:LAB.x-3,z:LAB.z+1.5},{x:LAB.x-3,z:LAB.z-1},{x:LAB.x+2.5,z:LAB.z-1},{x:LAB.x+2.5,z:LAB.z+1.5},{x:LAB.x-3,z:LAB.z+1.5}];recorrido(elena,pts,f);}
  else colocar(elena,{x:LAB.x-1,z:LAB.z-1,dir:Math.PI});
  S.labVidrio.material.opacity=enQM.length?0.3+0.08*Math.sin(ms/400):0.14;S.labVidrio.material.color.setHex(enQM.length?0xfde68a:0x7dd3fc);
  // Sebastián: picking del pedido activo (lotes reservados ↔ staging) o embalaje en el muelle.
  const seb=A['OP-WMS-SEB'],pedro=A['OP-WMS-DES'];
  const almPed=(S.reservasPedido||[])[0]?.almacen||'ALM-ATE',zp=zonas(almPed);
  const preparado=rec&&rec.cifras?.preparado>=rec.cifras?.pedido;
  if(rec&&!preparado&&S.reservasPedido?.length){
    const n=S.reservasPedido.length,f=ciclo(ms,26000*n),i=Math.floor(f*n),c=S.reservasPedido[i];
    const pts=ruta({x:zp.staging.x,z:zp.staging.z},{x:c.x,z:c.z,pasillo_z:c.pasillo_z},almPed);colocar(seb,idaVuelta(pts,(f*n)%1));
  }else if(rec?.carga_pendiente&&!rec?.embalaje){colocar(seb,{x:zp.staging.x+Math.sin(ms/600)*1.5,z:zp.staging.z+0.6,dir:Math.PI});}
  else colocar(seb,{x:zp.staging.x-4,z:zp.staging.z+1.8,dir:0});
  // Pedro: plan de carga, guía y salida (camión en el muelle hasta la salida).
  const enMuelle=rec&&(rec.guia_pendiente||(rec.embalaje&&rec.carga_pendiente));
  S.camionPedido.visible=!!enMuelle;
  if(enMuelle){const dx=zp.staging.x+5;S.camionPedido.position.set(dx,0,NAVES[almPed].z0-5);S.camionPedido.rotation.y=Math.PI;
    const pts=[{x:zp.staging.x,z:zp.staging.z},{x:dx,z:zp.staging.z},{x:dx,z:NAVES[almPed].z0-0.8}];colocar(pedro,idaVuelta(pts,ciclo(ms,12000)));}
  else colocar(pedro,{x:zp.staging.x+6,z:zp.staging.z+1.2,dir:0});
  // Otros productos: un montacargas por nave como máximo (MC-x1 siempre queda libre para los pedidos).
  const tarea=tareaOtros(ahora);S.camionOtros.visible=tarea?.tipo==='SALIDA';
  if(S.camionOtros.visible){S.camionOtros.position.set(zA.staging.x-8,0,NAVES['ALM-ATE'].z0-5);S.camionOtros.rotation.y=Math.PI;}
  const grises=['GRIS-0','GRIS-1','GRIS-2','GRIS-3'].map(k=>A[k]);
  grises.forEach((g,i)=>colocar(g,{x:i<2?zF.recepcion.x+6+i*1.2:zA.recepcion.x+6+i*1.2,z:(i<2?zF:zA).recepcion.z+1.8,dir:0}));
  if(tarea){
    for(const [alm,mcIds,gi] of [['ALM-FRIO',['MC-F2'],0],['ALM-ATE',['MC-A2','MC-A3'],2]]){
      const mcId=mcIds.find(id=>!recarga.includes(id));if(!mcId)continue;
      const z=zonas(alm),objetivos=(S.otros?.lotes||[]).filter(l=>l.almacen===alm&&/^[FA]-/.test(l.posicion||'')).map(l=>coordPosicion(l.posicion));
      const c=objetivos[Math.floor(tarea.pct*7)%Math.max(1,objetivos.length)]||coordPosicion(`${NAVES[alm].prefijo}-01-01`);
      const viajes=tarea.tipo==='LIBERACION'?3:6,f=(tarea.pct*viajes)%1;
      let a=z.recepcion,b={x:c.x,z:c.z,pasillo_z:c.pasillo_z},carga=f<0.5;
      if(tarea.tipo==='STAGING'){a={x:c.x,z:c.z,pasillo_z:c.pasillo_z};b=z.staging;}
      if(tarea.tipo==='SALIDA'){a=z.staging;b={x:z.staging.x-8,z:NAVES[alm].z0-0.8};}
      if(tarea.tipo==='REABASTECIMIENTO'||tarea.tipo==='LIBERACION'){const c2=objetivos[(Math.floor(tarea.pct*7)+5)%Math.max(1,objetivos.length)]||c;a={x:c.x,z:c.z,pasillo_z:c.pasillo_z};b={x:c2.x,z:c2.z,pasillo_z:c2.pasillo_z};}
      const p=idaVuelta(ruta(a,b,alm),f);colocar(A[mcId],p);colocar(grises[gi],p,0.75);
      if(tarea.tipo==='LIBERACION'){colocar(grises[gi+1],idaVuelta(ruta(a,b,alm),(f+0.3)%1));}
      const cp=S.cargaOtros[mcId];if(cp&&carga){cp.visible=true;cp.position.set(p.x-Math.sin(p.dir)*1.6,0.35,p.z-Math.cos(p.dir)*1.6);cp.rotation.y=p.dir;}
    }
  }
  // Planta: la línea con una OP en proceso gira su envasadora y brilla.
  const ops=S.datos?.wms?.proximas_ops||[];
  for(const [cod,m] of Object.entries(S.maquinas)){
    const activa=ops.some(o=>o.linea===cod&&o.inicio<=ahora&&o.fin>ahora);
    m.rot.rotation.z+=activa?0.08:0;m.t1.material.emissive?.setHex(activa?0x1e3a8a:0x000000);
  }
  // Las etiquetas de los operarios miran siempre a la cámara (son sprites); la cámara sigue la órbita.
  const o=S.orbita;
  if(S.objetivo){const g=S.objetivo,k=0.08;o.target.lerp(g.target,k);o.r+=(g.r-o.r)*k;o.th+=(g.th-o.th)*k;o.ph+=(g.ph-o.ph)*k;if(Math.abs(g.r-o.r)<0.2&&o.target.distanceTo(g.target)<0.1)S.objetivo=null;}
  S.camera.position.set(o.target.x+o.r*Math.sin(o.ph)*Math.sin(o.th),o.target.y+o.r*Math.cos(o.ph),o.target.z+o.r*Math.sin(o.ph)*Math.cos(o.th));
  S.camera.lookAt(o.target);
}
function bucle(ms){
  requestAnimationFrame(bucle);
  if(!S||!S.wrap.isConnected)return;
  const w=S.wrap.clientWidth,h=S.wrap.clientHeight;
  if(w&&h&&(S.w!==w||S.h!==h)){S.renderer.setSize(w,h,false);S.camera.aspect=w/h;S.camera.updateProjectionMatrix();S.w=w;S.h=h;}
  try{animar(ms);}catch(e){if(!S.errorMostrado){console.error('Simulación 3D:',e);S.errorMostrado=true;}}
  S.renderer.render(S.scene,S.camera);
}

// ---------- API pública ----------
// Monta la escena (una sola vez) dentro de host. opciones.describir(userData,datos) devuelve el HTML del pop-up.
export function montar3D(host,opciones={}){
  if(!host)return false;
  if(!S){
    try{S=construir();}catch(e){host.innerHTML='<div class="notice warn">Este navegador no permite WebGL; la tabla de inventario sigue disponible.</div>';S=null;return false;}
    S.pop.addEventListener('click',e=>{if(e.target.closest('.wms3d-cerrar'))S.pop.hidden=true;else if(e.target.closest('[data-wms-mas]'))S.pop.classList.toggle('abierto');});
    requestAnimationFrame(bucle);
  }
  S.opciones=opciones;
  if(S.wrap.parentElement!==host)host.appendChild(S.wrap);
  return true;
}
export function actualizar3D(datos){if(!S)return;S.datos=datos;S.sucio=true;}
export const hay3D=()=>!!S;
