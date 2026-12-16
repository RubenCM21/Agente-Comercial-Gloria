# Cuentas por pagar y proveedores (sobre Abastecimiento)

Integración del flujo proveedor → orden → recepción → factura → cotejo → lote → pago, **sin crear un segundo sistema de órdenes**: las OC de insumos siguen en `abas_oc`, y los abonos siguen en `abas_oc.abonos` / `abas_cisterna.abonos`, de donde leen caja, P&L y presupuesto de Finanzas.

## Quién hace qué
| Paso | Actor | Acción |
|---|---|---|
| MRP y OC, recepción | Abastecimiento (sin cambios) | `abas_aprobar_oc`, `abas_recibir_oc` |
| Factura | **Proveedor** (en el automático, «Proveedor (simulado)») | `abas_factura_proveedor` |
| Cotejo a 3 vías | Reglas FIN-10 (`lib/cxp-reglas.js`) | OC · recepción (conformes) · factura. Si cuadra nace `CXP-<oc>`; si no, la factura queda en `INCIDENCIA` y se abre un caso |
| Pago | **Agente de Finanzas**, dentro de sus topes | `abas_proponer_lote` → `abas_aplicar_pago_lote` |
| Excepciones | **Jefatura de Finanzas** (persona) | `abas_decidir_caso`, `abas_fijar_parametro` |

`abas_facturar_oc` y `abas_abonar` ya **no** se pueden usar libremente (devuelven un error que explica el nuevo flujo). El actor lo fija el servidor según la acción; la IA no puede decidir casos ni fijar importes.

## Reglas (parámetros FIN editables por la Jefatura)
`lote_pago_max` (S/ 20 000), `pago_ventana_dias` (7), `cotejo_tolerancia_cantidad` (0), `cotejo_tolerancia_precio_pct` (0), `caja_minima` (0).
El agente autoriza si el proveedor tiene cuenta verificada, el lote cabe en el tope y la caja (la de `finanzasGenerales`) alcanza sin bajar de la mínima; si no, abre un caso `PAGO_ESCALADO` y **espera a la Jefatura** (la cuenta no se paga sola).

## Decisiones tomadas (por defecto; cambiables)
1. Las liquidaciones de leche de cisternas (CAL) son pago intragrupo: pasan por el agente pero **exentas del tope** del lote.
2. En una OC de Abastecimiento la CxP es siempre «conformes × precio»: la Jefatura **no puede aprobar** una factura con diferencias; solo la rechaza y el proveedor envía la corregida.
3. La Jefatura y el proveedor son **vistas propias** del menú (`Jefatura de Finanzas`, `Portal del proveedor`), no un tercer rol global, para no tocar los flujos de cliente/personal.
4. Los proveedores sembrados (uno por origen de `INSUMOS`) quedan con la cuenta **verificada** para que la demo fluya sola. `cambiarCuentaProveedor` (lib/cxp.js) la deja sin verificar y el siguiente pago escala.

## Datos
Tablas creadas al vuelo por `prepararCxp(q,sesion)` en el esquema de la simulación (no hay SQL aparte): `abas_proveedor`, `abas_factura_prov`, `abas_lote`, `abas_caso`, `abas_param`. Cada registro guarda su hora simulada y `leerCxp` filtra por el reloj (modo histórico). La bitácora de cada OC/cisterna sigue siendo su arreglo `eventos`.

## Pruebas
- `tests/cxp_reglas.test.js`: reglas puras.
- `tests/cxp_integracion.test.js`: flujo completo sobre PostgreSQL real (factura, incidencia, reemplazo, tope, caso, Jefatura, modo histórico, proceso automático, vistas). Corre solo con `PG_TEST_URL=postgres://… npm test`; sin esa variable se omite.

## Fuera de alcance (segunda parte)
Mora, prórrogas, notas de crédito, conciliación bancaria, proyección de caja, gastos, asientos y cierre; alta de proveedores desde la interfaz.

## Proveedores: alta, lista y portal externo
- **Personal de Gloria → «Proveedores»** (análogo a «Clientes»): lista con RUC, contacto, cuenta bancaria (verificada o no), productos, órdenes y saldo por pagar; formulario de alta (RUC único de 11 dígitos, razón social, contacto, correo, teléfono y CCI); «Verificar cuenta (Finanzas)» y «Cambiar cuenta». Un proveedor nuevo nace ACTIVO con la cuenta sin verificar, así que su primer pago escala hasta que Finanzas la verifique; cambiar la cuenta exige verificarla de nuevo.
- **Rol «Proveedor»** (al mismo nivel que «Cliente» y «Personal de Gloria»): menú propio con solo el portal. Ahí el proveedor ve sus datos, su catálogo, sus órdenes, envía su factura (cotejo a 3 vías) y consulta «Mis cobros». No ve cuentas por pagar internas, lotes ni topes. El selector de proveedor es de la simulación (no hay inicio de sesión).
- Pendiente: el catálogo de un proveedor nuevo sigue saliendo de `INSUMOS` (código); un proveedor recién creado aparece «Sin productos» y no recibe órdenes hasta que exista el alta de catálogo.
