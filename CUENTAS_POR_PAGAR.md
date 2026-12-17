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
- **Catálogo y precios por proveedor:** el proveedor solo puede ofrecer insumos ya configurados en Gloria (envases y aditivos; la leche queda fuera) y fija **su propio precio** (sin IGV, máx. 10× la referencia). Cada cambio de precio queda en historial y rige solo para órdenes nuevas. El plazo de entrega y la condición de pago siguen siendo los del insumo (política de Gloria). El proveedor habitual de cada insumo es siempre el predeterminado: MRP y programa lo usan (con su precio vigente); Compras puede elegir otro proveedor en «Nueva OC manual» y la orden conserva ese precio y proveedor hasta la factura, la CxP y el asiento de compra. Limitaciones: el costo estándar usa el precio de referencia (la variación de precio no se muestra) y los camiones de proveedores nuevos usan la ruta del origen habitual.
- **Aceptación de la orden:** las órdenes que aprueba Compras quedan «Esperando aceptación del proveedor». Solo el proveedor la acepta, desde su portal; recién entonces se paga el adelanto (si aplica) y se despacha. Las del programa semanal y las sembradas no la necesitan, y las que genera el MRP las acepta el proveedor simulado a los 30 min. Por ahora no existe el rechazo.
- **Nombres del menú:** «Portal de clientes», «Portal de proveedores», «Jefatura de Finanzas» (antes «Finanzas», la evaluación de líneas de crédito) y «Jefatura de Finanzas · Topes y casos» (antes «Jefatura de Finanzas»).
- **Reorganización del menú de Finanzas:** «Finanzas · Cuentas por pagar» y «Finanzas · Cuentas por cobrar» son botones dentro de Agentes → Agente de Finanzas (ya no están sueltos a la izquierda). La bandeja de cobros, adelantos y facturación salió de «Finanzas generales» y vive en Cuentas por cobrar. La Jefatura de Finanzas (pestaña superior y menú) reúne en un solo lugar las solicitudes de crédito y, en «Casos y parámetros de pago», los casos escalados de Cuentas por pagar y los parámetros FIN (los únicos editables hoy: `lote_pago_max`, `pago_ventana_dias`, tolerancias de cotejo, `caja_minima` y `caja_horizonte_dias`).

## Kardex valorizado de insumos

En Abastecimiento (Compras) hay una sección «Kardex valorizado de insumos» para los 5 envases y aditivos (la leche se controla por litros en los silos). Cada insumo muestra saldo, costo promedio ponderado y valor, con sus movimientos: saldo inicial, entradas por OC (cantidad conforme al precio de esa OC, sin IGV, es decir al del proveedor elegido) y salidas a producción (al costo promedio del momento). Se deriva del mismo libro de movimientos que el inventario, por lo que las cantidades coinciden y respeta el reloj simulado. Limitaciones: el costo estándar de Finanzas sigue usando el precio de referencia (la diferencia llega por el ajuste descrito abajo) y todavía no se concilia el valor total del kardex contra la cuenta 25, porque esa cuenta no tiene saldo de apertura de los insumos.

## Indicadores gerenciales, controles y costo real

- **Consumo al costo del kardex.** Cuando una orden de producción termina, el asiento `PROD:` sigue entrando a costo estándar. Un asiento aparte `VARC:<OP>` ajusta la diferencia entre el costo promedio del kardex y el estándar de los envases y aditivos consumidos: si costó menos, Dr 25 / Cr 69; si costó más, Dr 69 / Cr 25. Es idempotente y el costo de ventas del libro refleja así el precio real del proveedor elegido.
- **Cuentas por cobrar** (Agentes → Agente de Finanzas): DSO (por cobrar ÷ ventas facturadas en 30 días, o los días que lleve la simulación, × días), mediana de horas desde la entrega aceptada hasta la factura y lista de entregas aceptadas aún sin facturar (alerta si pasan de 24 h). Código en `public/fin-indicadores.js`.
- **Contabilidad → Controles y análisis:** conciliación de la cuenta 42 con la lista de cuentas por pagar (compras de insumos y leche menos pagos, descontando los anticipos aún sin factura) y puente del flujo operativo del mes anterior al periodo actual. Si el mes anterior no tiene movimientos, la pantalla lo avisa.
- **Finanzas generales → Margen bruto por producto:** ventas, costo estándar, utilidad y margen por producto, y el puente desde la utilidad bruta a precio de lista hasta la real (precio negociado, descuentos y variación de precio de insumos). Con un solo periodo con datos no se puede separar volumen de tasa de mezcla; eso requiere comparar dos periodos.

