# Pruebas de gestión laboral

Ejecución local del 26 de noviembre de 2026. No se han modificado Auth, Storage ni datos del Supabase real. Los datos ficticios de prueba sólo existen en PostgreSQL embebido y en los documentos de prueba bajo `tmp/pdfs/laboral`; no se incluyen como datos de la aplicación.

## Resultados ejecutados

| Comprobación | Resultado | Alcance |
| --- | --- | --- |
| `npm run test:workforce` | Superado | Integración PostgreSQL/PGlite de todas las migraciones, más 10 pruebas de exportación, ruta y componentes |
| `npm run typecheck` | Superado | TypeScript, rutas, interfaces y acciones |
| `SC_NEXT_DIST_DIR=.next-check npm run build` | Superado | Compilación Next.js de producción y comprobación de tipos integrada |
| `npm run test:workspace` | Superado | Flujo PostgreSQL de clientes, presupuestos, citas, cobros y gastos; 43 pruebas adicionales |
| `npm run test:pdf` | Superado, 13 pruebas | PDF comerciales, permisos, importes y documentos existentes |
| `npm run test:editors` | Superado, 4 pruebas | Editores, filtros y descuentos existentes |
| `npm run test:database` | Superado | Migración inicial, RLS, roles, perfiles inactivos y Storage privado |
| Pruebas adicionales de fechas, CRM, numeración, facturas, presupuestos, construcción y muro | Superado, 37 pruebas | Archivos enumerados en la sección siguiente |
| Prueba HTTP de producción local | Superado | Portada, recursos, redirecciones, `/admin`, `/admin/inspeccion` y exportación protegidos |
| Integridad de XLSX con `zipfile` y `ElementTree` | Superado | CRC ZIP, XML, Unicode y ausencia de fórmulas ejecutables |
| Renderizado PDF con PDFKit de macOS | Realizado | PDF largo multipágina; se inspeccionaron visualmente páginas representativas |

La revisión visual del PDF utilizó la herramienta nativa PDFKit porque Poppler no está instalado. No se confunde la validación de estructura con pruebas del navegador o del Supabase desplegado.

Pruebas adicionales ejecutadas:

```sh
node --test scripts/dates.test.mjs scripts/crm.test.mjs \
  scripts/document-number.test.mjs scripts/invoice-defaults.test.mjs \
  scripts/quote-database.test.mjs scripts/quote-visibility.test.mjs \
  scripts/proposals.test.mjs scripts/construction.test.mjs \
  scripts/wall-opening.test.mjs
```

## Cobertura de la ampliación

La integración SQL comprueba entrada, salida, descanso, retorno, persistencia tras recarga de datos, reintento con la misma clave, rechazo de estado obsoleto de otro dispositivo y protección de escritura directa. Los fichajes se identifican por la sesión, sin permitir seleccionar otro empleado.

Comprueba saldo insuficiente, reserva única al aprobar, resolución repetida, cancelación y devolución, Agenda derivada sin duplicados, modificación aprobada con devolución y nueva reserva atómicas, historial propio y rechazo de consulta ajena. Las comunicaciones de IT y permisos comunicados se registran sin un rechazo discrecional posterior. Un reintento no reactiva una autorización cancelada.

Los casos temporales incluyen tramos partidos, jornada nocturna repartida entre fechas, cambios oficiales de hora de marzo/octubre, tiempo absoluto frente a hora local, festivos individuales, jornadas de fin de semana, Canarias, descansos computables y no computables, ausencia parcial y clasificación proporcional de horas reconocidas entre días.

Las correcciones conservan la entrada original. Una salida olvidada aprobada cierra el estado operativo sin inventar una salida original y permite comenzar otro tramo. La desactivación impide fichar y conserva el histórico.

Las pruebas verifican también puesta a disposición del resumen mensual, recepción propia, rechazo de acuse ajeno, concesión temporal de lectura, límites de fechas y revocación. La concesión no entrega motivos de ausencias ni saldos. Las plantillas de turnos son idempotentes. Las propuestas no cambian las fechas originales hasta su aceptación y crean una nueva solicitud pendiente.

La ruta de exportación se prueba con dobles controlados del adaptador: rechaza anónimos, auditoría solicitada por un trabajador, formatos inválidos y errores SQL; registra las fichas realmente autorizadas y evita caché. El aislamiento real de empleados se comprueba en SQL, no mediante el doble del adaptador.

Dos pruebas de renderizado de componentes verifican las acciones disponibles tras reconstruir una jornada trabajando, en descanso o finalizada. Se utilizan datos de prueba y un adaptador controlado; no son pruebas de navegador.

Los documentos se generan con descripciones largas para comprobar paginación y estructura. El CSV protege texto que podría interpretarse como fórmula. El XLSX usa celdas de texto explícitas y conserva caracteres especiales.

## Fallos detectados y corregidos

- Firma incompleta al revocar permisos de una función SQL auxiliar.
- Referencias SQL ambiguas a `request_id`, `period` y un registro local.
- Reintento de permiso comunicado que podía reactivar su ausencia cancelada.
- Conflicto entre el índice anterior de jornadas abiertas y el cierre por corrección; se reemplazó el índice sin borrar filas.
- Dos fichajes reales podían compartir resolución temporal y violar la restricción de duración positiva. Se admite duración cero conservando ambos instantes del servidor, sin sumar tiempo inventado.
- Clasificación de un tramo nocturno asignada íntegramente al día inicial; ahora se distribuye por tiempo efectivo.
- Aviso de descanso basado en el total del día en vez de la continuidad del tramo; se calcula sobre intervalos continuados.
- Pérdida del estilo de navegación por un contenedor adicional; se conserva la estructura de los botones existentes.
- Las palabras largas del PDF se cortaban carácter a carácter; se prioriza corte por palabras.

## Comprobaciones pendientes

No hay un script de linter independiente configurado en `package.json`. La compilación ejecuta las comprobaciones integradas que Next.js tiene disponibles; no se afirma una ejecución independiente de ESLint.

No se han ejecutado pruebas completas de navegador con cuentas reales, teléfonos físicos, sesiones simultáneas contra PostgreSQL de Supabase, subida y descarga reales en Storage, fallos reales de red ni carga de grandes plantillas. La herramienta de navegador devolvió que su host de acceso no está disponible. La prueba HTTP anónima pasó contra el servidor local de producción: comprobó portada, recursos, redirecciones, páginas privadas y rechazo de exportación sin sesión. Fue necesario ejecutar esa prueba fuera del sandbox porque inicialmente no permitía abrir el puerto local 3310. No sustituye los casos con sesión real.

Los tests de idempotencia y estado obsoleto son reales contra PostgreSQL embebido; no constituyen una prueba de carrera con múltiples conexiones. Las transacciones, bloqueos e índices se han implementado, pero su comportamiento bajo carga debe validarse en staging.

No se han probado copias remotas, restauración, escaneo antimalware, recepción de correo o push, ni el cumplimiento de un convenio concreto. No se ha desplegado la aplicación ni aplicado las migraciones remotas.

## Aceptación en Supabase de pruebas

1. Aplicar las tres migraciones en una copia de pruebas y vincular al menos dos trabajadores y un administrador.
2. Desde dos sesiones reales, fichar, recargar, cambiar de dispositivo, descansar y salir. Repetir acciones con fallo de red y comprobar el último evento y los originales.
3. Confirmar con una sesión ajena que UUID manipulados no permiten consultar, descargar, corregir ni autorizar registros de otro empleado.
4. Solicitar, aprobar, modificar y cancelar vacaciones; verificar libro de saldo, disponibilidad y Agenda en cada operación.
5. Probar permisos comunicados, verificados y sujetos a autorización, ausencia parcial e IT concurrente con vacaciones, con revisión de asesoría.
6. Adjuntar PDF/PNG/JPEG válidos e inválidos; comprobar RLS de Storage, enlaces breves, trazabilidad y eliminación autorizada.
7. Probar un resumen de contrato parcial y el acuse; documentar qué ocurre cuando se aprueba una corrección posterior a una entrega.
8. Conceder y revocar acceso de inspección, probar límites de fechas y caducidad con la cuenta destinataria.
9. En escritorio y móvil, verificar foco, teclado, desplegable, menú contraído, tablas, calendarios, acciones y estados vacíos/error.
10. Repetir creación, edición y eliminación de citas de clientes, visitas y eventos de obra, además de presupuestos, facturas y gastos existentes.
