# Contabilidad (módulo de Finanzas)

La contabilidad es un **módulo dentro de Finanzas**, no un agente. Cada movimiento económico deja un asiento de partida doble con cuentas PCGE a **2 dígitos**, la hora simulada del hecho y el documento de origen (en la glosa y en `doc`).

## Reglas
- **Partida doble:** `debe = haber`, cuentas del plan (`public/conta-modelo.js`), importes en céntimos enteros.
- **Idempotente:** cada evento tiene clave única (`VENTA:<id>`, `COBRO:<id>`, `COMPRA:<OC>`, `LECHE:<cisterna>`, `PAGO:<referencia>`, `ABONO-EXC:<id>`, `APERTURA`). Contabilizar dos veces no duplica.
- **Solo altas:** triggers impiden `UPDATE`/`DELETE` en `conta_asiento` y `conta_linea`; un error se corrige con un contra-asiento.
- **Reloj simulado:** `leerConta` filtra por `fecha_sim`; el modo histórico oculta lo posterior sin borrar nada.
- **Cuándo se contabiliza:** `contabilizar(q,ahora)` corre al sincronizar Abastecimiento, tras cada acción de pedido (`api/recorrido.js`) y en cada lectura de Finanzas. Las facturas, cobros y pagos ya existen en sus tablas; el asiento se genera a partir de ellas, no en la misma transacción de cada módulo. Si falla, la siguiente lectura lo reintenta.

### Fase 1 (hecha): eventos y cuentas
| Evento | Debe / Haber |
|---|---|
| Apertura (saldos base de la demo) | 10, 12, 21, 33 / 42, 45, 50 |
| Factura de venta | 12 / 70 + 40 |
| Cobro | 10 / 12 |
| Abono excedente del cliente | 10 / 12 (su aplicación posterior no mueve caja) |
| Compra (cotejo aprobado del proveedor) | 25 (o 24) + 40 / 42 |
| Liquidación de leche (CAL) | 24 / 42 |
| Pago a proveedor (incluye adelantos) | 42 / 10 |

La pestaña **C · Contabilidad** de Finanzas muestra el balance de comprobación y el libro diario.

## Fase 2 (hecha): Almacén, Producción, Transporte y Mantenimiento
| Evento | Fuente | Debe / Haber |
|---|---|---|
| Producción terminada (OP con lote, a costo estándar) | `plan_produccion` (`fin` ≤ reloj) | 21 + 62 + 63 / 24, 25, 41, 42 y 79 |
| Costo de ventas | entregas/facturas del pedido × costo estándar | 69 / 21 |
| Merma de producto rechazado | pedido | 65 / 21 |
| Almacén (WMS) | operación del pedido | 63 / 42 |
| Transporte (TMS) | costo de ruta y sobrecostos de las guías | 63 / 42 |
| Mantenimiento | cada OT preventiva ejecutada | 69 / 42 |

- **Producción:** el producto terminado entra con MD + MOD + CIF. Los materiales salen de 24/25; MOD y CIF se devengan (41/42) y se absorben con la **79**, que neutraliza ese gasto en resultados para que el costo vaya al inventario y llegue a 69 al vender.
- **Por pedido (costo de ventas, merma, WMS, TMS):** los importes salen de `economiaPedido`, la misma fuente del P&L. Se contabilizan **por diferencia** con lo ya registrado: si el devengado sube se agrega un asiento; si baja, un contra-asiento. Es idempotente y nunca edita asientos anteriores. Se ejecuta tras cada acción del pedido y en cada lectura de Finanzas; la hora del asiento es la del registro.
- **Mantenimiento:** la suma de OT ejecutadas coincide con el costo de mantenimiento del P&L de Finanzas.
- **Devengado, no pagado:** MOD, CIF, almacén, transporte y mantenimiento quedan en 41/42 (por pagar). Todavía no hay asiento de su pago, y la caja de Finanzas tampoco los resta.
- No se da de baja el producto de un lote bloqueado o rechazado por Calidad (queda en 21).

## Pendiente (fases siguientes)
- Planilla y gastos fijos, depreciación (68/39), intereses (67), impuesto a la renta (88/40), el pago de lo devengado y el asiento mensual del resto del portafolio. Hasta entonces la caja del libro **no coincide** con la caja de Finanzas, que suma ese portafolio.
- Estado de resultados, balance general, flujo de efectivo, cambios en el patrimonio y proyección de caja, derivados de los asientos.
- Los saldos de apertura son supuestos de la demo (`BASE` en `public/fin-modelo.js`); el activo fijo neto es la cifra que cuadra el asiento.

## Pruebas
`tests/conta_modelo.test.js` (modelo puro) y `tests/cxp_integracion.test.js` (PostgreSQL real, con `PG_TEST_URL`): balance cuadrado, idempotencia, solo altas, ventas/cobros/abono excedente, compras y pagos, y modo histórico.
