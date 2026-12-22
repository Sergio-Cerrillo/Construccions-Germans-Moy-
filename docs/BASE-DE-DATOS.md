# Base de datos: diagnóstico y primera instalación

## Situación real del proyecto

El área privada autentica con Supabase y usa dos perfiles. Dirección gestiona clientes, documentos comerciales, obras y empleados. Operario consulta sus obras asignadas y gestiona su fichaje, solicitudes y documentación laboral. La ficha de empleado y el usuario de Auth son entidades enlazadas. Nóminas y los partes de obra de la demostración quedan fuera del panel operativo.

## Inventario y modelo propuesto

| Funcionalidad existente | Tablas preparadas | Decisión / trabajo pendiente |
| --- | --- | --- |
| CRM: solicitudes, seguimiento, responsable y notas | contacts, leads, lead_notes | Separar cliente fiscal de oportunidad comercial. Contacto público mediante endpoint validado y limitado, sin acceso anónimo directo a tablas. |
| Presupuestos: capítulos, mediciones, costes, precios, descuentos, IVA, versiones, impresión, aceptación | quotes, quote_lines | UUID interno y código comercial separado; `code + version` único. Snapshot de cliente y condiciones. Pendiente bloquear versiones aceptadas y conversión atómica a obra. |
| Obras: avance, equipo, tareas, diario, hitos, incidencias, posventa | jobs, job_financials, job_members, job_tasks, job_entries | Equipo muchos a muchos. Cifras económicas separadas del detalle visible al operario. Pendiente flujo de entrega/garantías estructurado. |
| Agenda: visitas, entregas, turnos, recursos | calendar_events, equipment | Fechas con zona horaria. Pendiente reservas y prevención de solapes de persona/recurso. |
| Personal y formación | employees, employee_rates, employee_training | Persona separada del usuario; costes históricos restringidos a administración; múltiples formaciones. Pendiente altas/edición e invitaciones. |
| Fichajes y correcciones | shifts, shift_corrections | Un único turno abierto por empleado. Historial de correcciones. Pendiente RPC de entrada/salida con hora del servidor y exportación de horas reales. |
| Partes: horas, extras, dietas e incidencias, aprobación con coste | work_reports, job_costs | Pendiente aprobación atómica usando tarifa histórica, coste congelado y origen único. No recalcular costes antiguos al cambiar tarifas. |
| Vacaciones y ausencias, aprobación y agenda | absences | Pendiente validación de solapes, saldo/calendario laboral y sincronización atómica con agenda. |
| Nóminas: borrador, revisión, pago, impresión | payrolls, documents | Solo nómina propia o administración. Es registro operativo; el cálculo salarial real y las remesas no están implementados. |
| Facturas emitidas/recibidas, rectificaciones, cobros parciales | invoices, invoice_lines, payments | Líneas e impuestos por partida; saldos derivados de pagos. Pendiente series/contador atómico, redondeo, signos de rectificativas, bloqueo de emitidas y validación fiscal antes de emitir facturas reales. |
| Compras y recepciones parciales | purchase_orders, purchase_lines, stock_movements | Pedidos con múltiples partidas y proveedor como contacto. Pendiente vincular conciliación de factura a recepciones. |
| Materiales y almacenes | materials, warehouses, stock_movements | Stock derivado de movimientos por almacén, no un número editable paralelo. Pendiente función transaccional de recepción/consumo y bloqueo para evitar stock negativo. |
| Documentación: categorías, versiones, caducidad, archivos | documents + bucket privado | Metadatos en Postgres y binarios en Storage. Visibilidad admin/obra/empleado; pendiente UI de subida y descarga firmada. |
| Inicio, informes, márgenes, actividad y ajustes | consultas sobre tablas, audit_log, company_settings | Pendiente vistas/consultas paginadas con RLS. Auditoría sin copiar nóminas ni contenido sensible a un registro común. |

## Riesgos detectados al trasladar la demo

- La recepción incrementa stock y coste de obra; una factura recibida vuelve a incrementar el coste. Hay que conciliar ambos orígenes: una factura de material ya imputado no genera un gasto nuevo. `job_costs` tiene referencias únicas por origen, pero la conciliación entre factura y recepción necesita una RPC y una relación explícita en la siguiente iteración.
- `actualCost`, `paid`, stock y movimientos mantienen cifras duplicadas. En real se derivarán de costes, pagos y movimientos; no importar ambos como importes acumulados independientes.
- `transact()` es atómico solo dentro de un navegador. En Supabase cada comando compuesto debe convertirse en una transacción/RPC con bloqueos e idempotencia: aprobar parte, aceptar/conversionar presupuesto, registrar cobro, recibir pedido y aprobar ausencia. Un conjunto de llamadas REST independientes no basta.
- El código no puede seguir descargando un `DemoState` global con nóminas y tarifas de todos. Cargar por módulo y sesión, con paginación y permisos en servidor/base de datos.
- Los códigos aleatorios actuales no son numeración de facturas. No importar DEMO/PRE/OBR como claves primarias ni emitir documentos fiscales con los flujos actuales.
- Los arrays anidados (partidas, equipo, notas, tareas) pasan a tablas relacionadas. Las cadenas vacías de relaciones/fechas pasan a NULL. Dinero usa numeric y fechas de eventos/fichajes timestamptz; los días de vacaciones usan date.

## Alcance de la primera migración

`supabase/migrations/202611230001_initial.sql` crea el modelo normalizado, relaciones, restricciones, índices, auditoría básica, bucket privado de 20 MiB por archivo y RLS. Está pensado para **una empresa por proyecto Supabase**. No añade una estructura multiempresa que hoy no necesita el producto.

Administración/dirección pueden consultar e insertar/editar datos de negocio. No se permite borrar desde la API. Los perfiles y roles solo se crean/modifican por SQL administrativo o futuro backend de confianza: ningún usuario puede ascenderse a sí mismo. Un usuario de Auth sin perfil activo no obtiene datos. El operario y jefe de obra leen datos propios y obras asignadas, sin tarifas/costes ni CRM. Los permisos específicos del jefe de obra se ampliarán cuando existan las RPC correspondientes.

**Esta migración es una base inicial, no el backend terminado.** Las escrituras operativas de empleados permanecen cerradas: aún no hay RPC para fichar, solicitar vacaciones o enviar partes. Tampoco hay garantías de ciclo de vida para escrituras directas de administración (inmutabilidad de facturas, solapes, sobrecobros, recepción excesiva). Antes de conectar cada pantalla real, implementar sus RPC, limitar escritura directa sobre sus tablas y verificar permisos. No usar la consola de datos como sustituto de estos flujos de producción.

La auditoría registra actor, tabla, identificador textual y operación para tablas de negocio; no conserva valores anteriores ni modificaciones de perfiles/Auth. `shift_corrections` necesitará escritura obligatoria desde la RPC de corrección; el trigger actual no la genera automáticamente.

## Configurar el proyecto existente de Supabase

1. Copiar `.env.example` a `.env.local`. Completar URL y clave **publishable** desde Connect/API en Supabase. Repetir en Vercel para cada entorno y reiniciar/redeplegar. No hace falta contraseña Postgres ni `service_role` para estos clientes.
2. En SQL Editor de una base vacía, ejecutar íntegro `supabase/migrations/202611230001_initial.sql`. Va en transacción y se ejecuta una sola vez. Los cambios posteriores irán en nuevas migraciones, sin editar las ya aplicadas.
3. En Authentication, configurar Site URL y las URLs de redirección del dominio local/producción para el futuro login. Desactivar registro público si solo se invitará al personal. Crear/invitar la cuenta administradora.
4. Sustituir el email de `supabase/manual/01_bootstrap_admin.sql` y ejecutarlo. No contiene contraseñas ni inserta usuarios manualmente en Auth.
5. Ejecutar `supabase/manual/02_verify.sql` y revisar tablas, RLS y bucket. El SQL Editor usa privilegios elevados y por sí solo no prueba los permisos de un empleado.
6. Antes de datos personales reales: comprobar con sesiones separadas que anónimo y usuario sin perfil no leen datos; empleado A no ve nómina/documentos/fichajes de B; tampoco costes de obra, aunque esté asignado; usuario inactivo pierde acceso; intento de editar rol y aprobar su propio parte falla. Probar duplicación/concurrencia en las futuras RPC.

La configuración añade clientes browser/server con cookies y middleware de refresco para Next.js 15 (`middleware.ts`). No protege todavía `/admin` con login real y no cambia `DemoProvider`. Tener variables configuradas no cambia automáticamente la fuente de datos. No almacenar datos reales en la demo durante esta fase.

No se ha ejecutado nada en tu Supabase: faltan URL/clave y acceso a ese proyecto. No hay datos ficticios en el SQL ni seed automático. Tras instalar, generar tipos desde el esquema con Supabase CLI (`supabase gen types typescript --project-id TU_PROJECT_REF --schema public`) y tipar los clientes al implementar el primer módulo; por ahora no hay repositorios de datos de producción.

## Documentos y volumen

En Postgres solo se guardan ruta, nombre, tipo, tamaño, versión y vínculos. No guardar base64 en columnas. El bucket es privado: las políticas cruzan `documents.object_path` con la visibilidad y la sesión. Solo administración puede subir/editar; no se da DELETE por API. Primero crear metadatos y después subir a esa ruta; si falla, limpiar metadatos desde el flujo de servidor. Usar rutas UUID y nombres de archivo seguros; descargas con URL firmada de corta duración.

Propuesta inicial: contratos/licencias/planos/actas/prevención/fotos por obra, formación por empleado y nóminas privadas por empleado. Las categorías son texto para poder ajustarlas. La caducidad es opcional; una foto o un plano no necesita fecha inventada. No publicar nóminas como documentos de obra.

Como referencia de planificación, 1.000 PDFs de 500 KB ocupan unos 500 MB; 1.000 fotos de 3 MB, unos 3 GB. Son estimaciones, no cuotas del plan. Comprimir fotos y revisar límites/retención/backups en el plan contratado antes de cargas masivas. Storage y Postgres tienen consumos distintos.

## Orden de transición recomendado

1. Auth real, protección de rutas, perfil y empleado; eliminar selector libre de roles en el entorno real.
2. Alta de personal, fichajes, ausencias/vacaciones y exportación de horas; RPC y pruebas de identidad/concurrencia.
3. CRM y formulario público con validación y control de abuso.
4. Presupuestos versionados, obras, equipo, agenda y partes con aprobación/costes.
5. Compras/stock/gastos conciliados; después facturación/cobros y nóminas documentales.
6. Documentación por permisos e informes derivados.

Para importar datos reales preparar lotes revisados y un mapa de IDs externos a UUID; empezar por empleados/clientes/proveedores, continuar obras y relaciones y finalizar saldos iniciales identificados. No migrar automáticamente los registros ficticios de `initialDemo()` ni el snapshot completo de localStorage. Mantener entornos de prueba y producción separados.

Referencias oficiales consultadas: [clientes SSR y cookies](https://supabase.com/docs/guides/auth/server-side/creating-a-client), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [metadatos de Storage](https://supabase.com/docs/guides/storage/schema/design).

## Verificación local

`npm run test:database` ejecuta la migración completa sobre PostgreSQL embebido (PGlite) con un esquema mínimo que simula Auth/Storage. Comprueba RLS entre empleados, aislamiento de costes/nóminas/documentos, lectura privada de objetos, acceso de administración, denegación de perfiles ausentes/inactivos, escalada de rol y escritura de fichajes desde empleados. No sustituye una prueba contra los servicios Auth/Storage reales de Supabase.

`npm run typecheck` comprueba los clientes y middleware TypeScript.

### Reparación de auditoría (segunda migración)

Después de la migración inicial, ejecutar `supabase/migrations/202611230002_audit_record_id_text.sql` antes del bootstrap del administrador. Corrige la auditoría de `company_settings`, cuyo ID es booleano, usando identificadores de auditoría de tipo text. Conserva los UUID existentes como texto. Si el bootstrap falló por este error, su transacción se revirtió: repetir el script completo después de la reparación. Las pruebas reproducen el fallo original y comprueban INSERT/UPDATE/DELETE tras repararlo.

### Acceso privado

La cabecera enlaza a `/login`. Se accede con correo y contraseña de Supabase Auth; `/admin` valida la identidad en el servidor y consulta el perfil activo en `public.profiles`. Aplica las migraciones hasta `202611260022_admin_roles_and_jobs.sql`. Los roles de base de datos son `admin` (Dirección) y `worker` (Operario). La migración conserva cuentas y fichas, convierte `director` en `admin` y `site_manager` en `worker`. El navegador no puede elegir el rol.

Aplicar también `supabase/migrations/202611230003_profile_self_read.sql` en el editor SQL de Supabase: permite consultar el perfil propio sin conceder escritura. Crear las cuentas en Auth y asignar sus perfiles desde administración de la base de datos; no existe registro público. Los usuarios sin perfil activo no pueden entrar.

El área privada ya no carga datos ficticios ni permite guardar operaciones de los módulos todavía sin conectar. Personal consulta los empleados reales con RLS y permite crear cuentas.


### Crear trabajadores desde Personal

1. Aplicar las migraciones `202611230003_profile_self_read.sql` y `202611230004_create_worker.sql` después de las dos primeras migraciones.
2. Configurar `SUPABASE_SECRET_KEY` (o `SUPABASE_SERVICE_ROLE_KEY` para claves antiguas) **solo en el servidor**, en `.env.local` y en las variables de despliegue. Reiniciar el servidor. Nunca usar un prefijo `NEXT_PUBLIC_` para esta clave.
3. Entrar con una cuenta activa de Dirección. En Personal → Crear trabajador, completar nombre, correo, contraseña de al menos 12 caracteres y, opcionalmente, puesto.
4. El servidor crea la cuenta de Auth y la RPC inserta atómicamente perfil `worker` y empleado vinculado. El rol no procede del formulario. Si falla la RPC, se intenta retirar exclusivamente la cuenta recién creada; si esa limpieza falla, la interfaz informa de la cuenta pendiente, que no tiene perfil ni acceso.
5. La cuenta puede entrar en `/login`. No se envían correos automáticamente. Comunicar las credenciales por un canal privado. Esta versión no ofrece recuperación de contraseña ni cambio obligatorio en el primer acceso.

La RPC solo es ejecutable por `service_role` y vuelve a comprobar que el administrador solicitante siga activo. Las pruebas cubren denegación a llamadas directas desde cuentas autenticadas, rechazo de actores trabajadores, creación vinculada y duplicados.

La limpieza afecta a los registros demo cargados en la interfaz y a las claves locales antiguas al abrir la web. No ejecuta DELETE ni TRUNCATE sobre datos de Supabase. El fixture `initialDemo()` se conserva para las pruebas de los módulos anteriores.

El alta de trabajadores usa nombre y puesto, sin agrupaciones. En bases existentes, aplicar `supabase/migrations/202611230005_worker_fields.sql` para actualizar la función de alta.

### Eliminación de presupuestos y clientes

Aplicar `supabase/migrations/202611240013_crm_deletion.sql` después de las migraciones anteriores para habilitar los botones de eliminación. Las RPC comprueban que la cuenta sea de Dirección o Administración y ejecutan cada eliminación en una única transacción.

En Presupuestos, «Eliminar presupuesto» elimina el presupuesto y sus partidas tras confirmar. Se bloquea si tiene una obra vinculada al presupuesto o al encargo, o versiones posteriores. En la ficha del CRM, «Eliminar cliente» elimina la solicitud, sus notas y sus encargos vacíos; se bloquea si existen presupuestos, obras o documentos asociados. Los contactos contables se conservan. No se conceden permisos DELETE generales por API.

Los módulos vuelven a consultar los datos al entrar; guardar o eliminar recarga las colecciones afectadas. Recargar la página también consulta la base de datos. Presupuestos no muestra los filtros globales de obra/estado ni el botón de actualización manual.

`node scripts/quote-database.test.mjs` comprueba permisos, registros vinculados, eliminación de partidas y limpieza de notas/encargos.

### Listado de presupuestos y eliminación de obras

Presupuestos abre con un listado de Activos (borradores, enviados y aceptados cuyas obras no se hayan entregado). Todos permite consultar también rechazados, caducados y los de obras entregadas. La búsqueda incluye nombre del cliente, título y número. El editor solo se abre al seleccionar un presupuesto. Nuevo presupuesto crea siempre un encargo independiente para el cliente elegido; añadir presupuestos al mismo encargo sigue disponible desde la ficha del CRM.

Aplicar `supabase/migrations/202611240014_delete_job.sql` para habilitar Obras → ficha → Eliminar obra, restringido a Dirección y Administración. Requiere confirmación escrita y elimina tareas, diario, asignaciones, planificación y resumen financiero en una transacción. Conserva el presupuesto, el encargo y el cliente. Se bloquea si hay facturas, compras, movimientos, costes, partes o documentos; en esos casos se puede marcar la obra como Entregada para conservar su historial. Después de eliminar una obra sin estos registros, se puede eliminar su presupuesto.

Pruebas: `node scripts/quote-database.test.mjs`, `node --test scripts/crm-actions.test.cjs scripts/quote-visibility.test.mjs scripts/crm-resources.test.mjs`.

### Eliminación completa de una obra

La migración `202611240015_delete_job_cascade.sql` sustituye el bloqueo anterior por eliminación completa. La interfaz llama a `delete_job_cascade`; `delete_job` también delega en la misma función. Conserva el cliente, el encargo y sus presupuestos. Borra facturas, pagos, rectificativas vinculadas (sin obra propia o de la misma obra), partidas de factura, compras, partidas de compra, movimientos propios, costes, partes, metadatos de documentos, planificación, tareas, diario, equipo y resumen financiero antes de borrar la obra. La confirmación enumera estos registros y requiere escribir ELIMINAR.

La eliminación es atómica en Postgres. Los registros de otras obras se conservan; los movimientos ajenos que referencian líneas de compra eliminadas pierden solamente esa referencia. Cualquier otra relación externa inesperada revierte toda la operación, sin borrados parciales.

Los archivos físicos de documentos se registran en `job_deletion_files` dentro de la transacción. Después de confirmar el borrado en Postgres, el servidor los elimina de Storage con la clave privada y limpia la cola. Si Storage falla o falta la clave privada, quedan pendientes y se reintentan en futuras eliminaciones; los metadatos ya eliminados impiden su consulta desde la aplicación. La cola no tiene acceso para cuentas autenticadas; solo el servidor con service_role puede leerla y limpiarla.

Aplicar esta migración después de las anteriores para activar el nuevo comportamiento. No basta con reiniciar Next.js. La interfaz recarga obras y facturas después de eliminar.

### Espacio centrado en la ficha del cliente

Aplicar `supabase/migrations/202611240016_client_workspace.sql` para activar la interfaz simplificada. Conserva y relaciona los datos existentes: facturas antiguas se asocian al cliente/presupuesto desde su obra o contacto; los PDF externos se siguen consultando desde sus encargos internos, sin exigir al usuario crear uno. No borra clientes, obras, presupuestos ni facturas.

Añade historial con autor/tipo, eventos vinculables a clientes y facturación independiente de obras. Las funciones `workspace_quote_create` y `workspace_quote_assign` permiten crear presupuestos sin cliente y asociarlos después. `workspace_client_update` guarda estado y observación de forma atómica. `workspace_client_documents` resuelve la carpeta interna de PDF externos. `workspace_event_save/delete` permite citas sin obra ni responsable. `workspace_invoice_save/issue/pay` permite facturas directas de cliente, facturas de presupuesto, anticipos mediante varias facturas y gastos de proveedores. Los pagos se limitan al saldo y son idempotentes; no ejecutan operaciones bancarias.

Las funciones se restringen a Dirección/Administración mediante `private.is_admin()`. Las notas automáticas se guardan en la misma transacción que el documento. Los disparadores conservan observaciones iniciales y registran presupuestos, citas, facturas y cobros. Las colecciones afectadas se vuelven a consultar después de guardar, al entrar al módulo y al recargar la página.

Validación: `npm run test:workspace`. Cubre la creación sin cliente, asignación posterior, clientes habituales con varios presupuestos, PDF externos, historial, agenda sin obra, facturación directa/por presupuesto, facturas parciales, gastos, pagos parciales, reintentos y denegación a usuarios sin permisos.


## Ampliación de gestión laboral

Las migraciones `202611260019_workforce.sql`, `202611260020_workforce_documents.sql` y `202611260021_workforce_history.sql` incorporan las operaciones laborales y sus permisos sin borrar registros existentes. Deben aplicarse en orden después de la migración 18 y validarse primero en un entorno de pruebas. No se han ejecutado contra el Supabase remoto. Véase [Gestión laboral](GESTION-LABORAL.md) para configuración, pruebas, copia de seguridad y límites de la entrega.
