# Espacio de gestión centrado en clientes

El área privada tiene dos perfiles. **Dirección** gestiona Clientes, Presupuestos, Facturas emitidas, Gastos, Empleados, Agenda y Obras. **Operario** consulta sus obras asignadas y su agenda, y utiliza su fichaje, solicitudes y documentos laborales. Nóminas, Materiales, Documentación general e Informes heredados quedan fuera de la navegación operativa.

La migración `202611260022_admin_roles_and_jobs.sql` unifica `director` y `admin` en `admin`, y pasa `site_manager` a `worker`. Conserva las cuentas y sus fichas. Aplícala junto al despliegue de la aplicación después de validarla en una copia de pruebas. Las obras se pueden archivar y restaurar. El borrado definitivo está protegido en base de datos si la obra tiene historial económico. Las asignaciones se actualizan en una transacción y se rechazan si otro usuario ha cambiado el equipo desde que se abrió la ficha.


## Flujo principal

- **Clientes**: lista con búsqueda local y filtro de estado. Cada ficha tiene Resumen, Presupuestos, Facturas e Historial. Desde ella se crean presupuestos y facturas, se adjuntan PDF externos, se programan citas y se añaden observaciones.
- **Crear presupuesto**: crea un documento independiente, con cliente opcional. Los documentos sin asignar permanecen visibles. Un presupuesto guardado permite descargar el PDF, asignarlo después y preparar facturas sin crear obras. Los documentos asignados se consultan desde la ficha del cliente.
- **Facturas emitidas / Gastos**: documentos en borrador, confirmación y registro de cobros o pagos parciales. Las facturas emitidas pueden partir de un presupuesto o directamente de un cliente. Las recibidas usan un proveedor y no necesitan cliente ni obra.
- **Agenda**: vistas semanal y mensual, navegación por fechas y detalle del día. Los eventos tienen título, tipo, inicio/fin, cliente opcional, ubicación y observaciones. En móvil la semana actúa como selector de día y el detalle se muestra debajo. Las fechas se presentan en la zona local; los eventos se guardan con desplazamiento horario.
- **Historial**: notas con fecha y autor, cambios de estado, presupuestos, PDF externos, facturas, cobros y citas. Las notas históricas existentes se conservan.

Aplicar `supabase/migrations/202611240016_client_workspace.sql` después de las migraciones anteriores para habilitar este flujo en Supabase. No introduce datos ficticios ni elimina datos existentes.

## Organización del código

Los identificadores internos conservan los nombres anteriores para mantener compatibles permisos y enlaces: `CRM y clientes` muestra Clientes y `Compras` muestra Gastos. Los componentes de facturas emitidas y recibidas comparten `facturacion/view.tsx` e `invoice-list.tsx`.

- `crm/view.tsx`: listado y ficha del cliente.
- `crm/client-tools.ts`: estados, alta de cliente y formulario de citas compartido.
- `crm/client-attachments.tsx`: documentos externos; conserva el almacenamiento privado existente.
- `presupuestos/view.tsx`: creación y documentos sin asignar.
- `presupuestos/quote-detail.tsx`: editor, PDF y asignación.
- `agenda/calendar.ts`: fechas y selección de eventos por día.
- `agenda/view.tsx`: calendario y detalle del día.
- `inicio/workspace-dashboard.tsx`: accesos rápidos, saldos y próximas citas.
- `shared/state/crm-resources.ts`: colecciones que se consultan al navegar o guardar. Las operaciones que generan historial también recargan clientes.

Las carpetas de los módulos anteriores se conservan para compatibilidad. Autenticación y RLS siguen comprobándose en el servidor. Las funciones SQL validan permisos y ejecutan las operaciones compuestas en transacciones.

## Comprobaciones

`npm run test:workspace` comprueba el flujo contra PostgreSQL embebido y las acciones de servidor, relaciones, adjuntos, calendarios, importes e idempotencia de los cobros. `npm run typecheck` y `npm run build` comprueban TypeScript y la compilación Next.js. Las pruebas no modifican el Supabase real.

## PDF de presupuestos y facturas

Las acciones de estos documentos descargan PDF desde `/api/presupuestos/[id]/pdf` y `/api/facturas/[id]/pdf`. Las rutas comprueban la sesión activa y el rol antes de consultar exclusivamente el documento solicitado. Las facturas usan la instantánea del cliente guardada al emitir, con los datos de contacto actuales como respaldo si faltan campos históricos. No se exponen costes internos.

`lib/documents/commercial-pdf.ts` concentra identidad, tipografía, márgenes, cabeceras, tablas, totales y paginación A4. Los adaptadores `quote-pdf.ts` e `invoice-pdf.ts` mantienen los cálculos de cada dominio; las facturas incluyen descuentos, IVA desglosado, referencia de presupuesto y cobros/pagos registrados. Los botones de imprimir de estos apartados se sustituyen por descarga de PDF; las vistas imprimibles de otros módulos se conservan.

`npm run test:pdf` comprueba generación, paginación, cálculos, identidad del cliente y permisos de descarga. `node scripts/commercial-pdf-preview.cjs` genera muestras con datos ficticios en `output/pdf/` y casos largos en `tmp/pdfs/commercial/` para revisión visual. No requiere cambios en el esquema de Supabase.

### Observaciones y estados de cobro

La migración `202611250017_quote_notes_invoice_payments.sql` permite guardar las observaciones del presupuesto en la columna existente `quotes.terms`. `workspace_save_quote` guarda partidas y observaciones en una transacción; `workspace_quote_header` permite actualizar número y observaciones de un presupuesto aceptado sin modificar sus partidas. El editor muestra las observaciones al pie y el PDF las reproduce.

Los PDF de presupuesto no muestran «Preparado para», versión ni la etiqueta Borrador. Los títulos de sección forman una cabecera continua con su tabla de partidas. Las facturas no imprimen la palabra Borrador. En la plataforma el estado se calcula por saldo: Pendiente de cobro/Cobrada o Pendiente de pago/Pagada, con Anulada y Rectificativa separadas. Las facturas guardadas pendientes se incluyen en los saldos de clientes y del inicio. El primer cobro/pago confirma el registro dentro de la misma transacción; un importe inválido no cambia el estado ni guarda movimientos. Los reintentos siguen siendo idempotentes.

Las funciones conservan la autorización de administración y el historial. Aplicar la migración 17 después de la 16. Las pruebas de `scripts/client-workspace.test.mjs` verifican guardado, límites, notas de presupuestos aceptados y cobros directos sin confirmación intermedia. `scripts/invoice-status.test.cjs` verifica las etiquetas y filtros de saldo.

### Observaciones de facturas y tarjetas de importes

Aplicar `supabase/migrations/202611250018_invoice_notes.sql` para guardar observaciones libres en facturas. `workspace_invoice_save_with_notes` guarda factura y texto en una transacción; `workspace_invoice_notes` permite editar sólo las observaciones, también después de un cobro, sin tocar partidas, estado ni movimientos. El PDF muestra únicamente ese texto y omite por completo el apartado si está vacío. No imprime etiquetas de cobro ni resúmenes automáticos de pagado/pendiente.

En Facturas emitidas, la tarjeta «Facturado» sigue el criterio de cobros solicitado: importe efectivamente cobrado, incluidos parciales. «Pendiente de cobro» contiene exclusivamente el saldo restante; no se duplica el total de las facturas pendientes en ambas tarjetas. Se excluyen anuladas y rectificativas del cálculo de cobros. Los gastos conservan sus tarjetas independientes.

Los presupuestos usan cabecera compacta: referencia más pequeña y datos del cliente en la columna derecha. Los documentos no muestran el texto decorativo «Importes en euros». Los importes monetarios de las tablas mantienen sus unidades. La migración 18 se puede ejecutar varias veces sin recrear datos.

### Acciones de documentos

`shared/ui/document-action.tsx` unifica botones y enlaces de presupuestos y facturas: iconos Lucide, misma altura y tamaño de letra, estados de foco/hover y énfasis verde para Crear factura y Pagado. En las listas se agrupan dentro de `.document-actions`; en móvil las acciones secundarias comparten fila y la principal ocupa la siguiente, manteniendo el orden de tabulación.

El botón Pagado abre la confirmación del importe pendiente y conserva los cobros/pagos parciales. Las observaciones se editan desde Editar. Cuando el documento ya está confirmado o tiene cobros, el editor bloquea los datos financieros y guarda únicamente las observaciones mediante `invoice.notes`; no permite sobrescribir partidas ni movimientos. Este cambio reutiliza las funciones de la migración 18.

### Editor común de documentos

Las acciones de presupuestos y facturas se llaman Modificar. Ambas abren `shared/ui/document-editor.tsx`: modal nativo accesible con cabecera y total persistentes, cuerpo desplazable y barra de guardado fija. Comparten secciones, controles, tablas, observaciones, resumen y botón Guardar cambios. El cierre por botón, Escape o fondo pide descartar cuando hay cambios sin guardar; se bloquea durante el guardado y restaura el foco al cerrar. Guardar mantiene el editor abierto.

Los presupuestos se abren mediante `AdminContext.openQuote` desde la ficha del cliente, sin navegar fuera de ella. Crear presupuesto conserva el formulario de creación y abre el mismo modal al completar el alta o seleccionar un documento sin asignar. Las facturas conservan el bloqueo de sus importes cuando corresponda; las observaciones siguen editándose desde el mismo modal mediante la función existente. No requiere otra migración.

`npm run test:editors` comprueba la estructura modal común, los nombres de acciones, la asociación de los botones de guardado con sus formularios y la edición de observaciones en facturas protegidas.

### Filtros de clientes y descuento junto al total

Clientes muestra En seguimiento, Cliente y Archivado. Los valores históricos Nueva/Pendiente de contactar se presentan como En seguimiento, sin eliminar fichas ni exigir una migración. La búsqueda y el selector de estado se agrupan en el panel desplegable Filtros, con controles alineados, indicador de filtros activos y limpieza conjunta.

`DocumentTotals` incluye el único control de descuento general de cada editor, situado junto a base imponible, IVA y total. Los cambios actualizan el borrador y los importes inmediatamente mediante los cálculos existentes. El control respeta el bloqueo de los documentos protegidos y el guardado en curso. En móvil se dispone sobre los totales.

### Gestión laboral integrada

Personal conserva su identificador y se presenta como el desplegable Empleados entre Gastos y Agenda. Añade fichajes reales, descansos, solicitudes y autorizaciones unificadas, vacaciones, disponibilidad, permisos, documentos privados e informes CSV/PDF/Excel. Las ausencias confirmadas se proyectan en la Agenda existente sin convertirse en citas editables.

Aplicar las migraciones 19, 20 y 21 en un entorno de pruebas antes de activar el módulo. No se han aplicado a producción. Consultar [documentación técnica y funcional](../../docs/GESTION-LABORAL.md), [matriz normativa](../../docs/GESTION-LABORAL-CUMPLIMIENTO.md) e [informe de pruebas](../../docs/GESTION-LABORAL-PRUEBAS.md). Ejecutar `npm run test:workforce` para comprobar las operaciones aisladas y exportaciones.

### Eliminar empleados

Aplicar `supabase/migrations/202612230027_delete_employee.sql` después de la migración 26. Dirección puede confirmar la eliminación desde Plantilla o desde el resumen de la ficha. La opción se muestra para empleados activos o inactivos, salvo cuentas de administración. Una jornada en curso debe quedar cerrada primero.

La eliminación retira al empleado de la plantilla, desactiva el perfil, revoca sus permisos temporales de consulta y libera las asignaciones en obras abiertas, tareas pendientes de esas obras y citas en curso o futuras. Se conservan el historial laboral, los documentos y la identidad de Supabase Auth. El correo sigue reservado. Para una baja temporal, desmarcar «Empleado activo» en Editar datos.
