# Gestión laboral integrada

La ampliación conecta la plataforma Next.js 15 y Supabase existente con fichajes, descansos, solicitudes, autorizaciones, saldos, disponibilidad y consultas laborales. No introduce autenticación independiente ni datos de demostración. La instalación remota y la aceptación con usuarios reales siguen pendientes; no se ha desplegado ni modificado el Supabase real.

## Análisis y decisiones

Se han reutilizado `profiles`, `employees`, `shifts`, `shift_corrections`, `absences`, `jobs`, `job_members` y Supabase Storage. La sesión sigue pasando por `getPrivateSession`, con perfiles activos Dirección, Administración, Jefe de obra y Operario. La plataforma corresponde a una empresa por proyecto Supabase.

La Agenda existente utiliza `calendar_events` y conserva su creación, edición, eliminación y vistas semanal/mensual. Los periodos laborales se añaden como proyección de `absences` mediante `labor_agenda`: no se copian a `calendar_events` y no se pueden editar como citas. La proyección omite motivos, justificantes y diagnósticos.

Varias pantallas anteriores de Personal eran una demostración sin escritura real. El acceso privado de Personal ahora utiliza el módulo laboral; el alta de trabajadores reutiliza la provisión existente. Los módulos ajenos no se han sustituido. El mínimo de contraseña del alta se ha alineado con el mensaje y el formulario: 12 caracteres.

El orden de trabajo ha sido: análisis y fuentes oficiales, modelo y permisos, operaciones SQL, cálculo de jornada, interfaces, Agenda, documentación privada, exportaciones, permisos de lectura, pruebas y documentación.

## Instalación y actualización

1. Disponer de una copia de seguridad consistente de la base de datos y del almacenamiento privado.
2. En un Supabase de pruebas, aplicar las migraciones existentes hasta la 18 y después, en orden, `202611260019_workforce.sql`, `202611260020_workforce_documents.sql` y `202611260021_workforce_history.sql`. Cada archivo usa transacciones. La migración 19 detecta jornadas abiertas duplicadas y se detiene sin borrar registros: revisarlas antes de continuar.
3. Mantener las variables de Supabase existentes. El alta de cuentas necesita la clave privada ya utilizada por `createWorker`; los fichajes, solicitudes y exportaciones usan la sesión del usuario y no necesitan una clave administrativa en el navegador.
4. Configurar fechas de incorporación, horarios, calendario, festivos y convenio de cada trabajador. No se han inventado asignaciones de vacaciones para los registros antiguos.
5. Revisar los saldos previos y registrar movimientos iniciales justificados. El devengo proporcional se registra expresamente; no se mezcla con una asignación anual ya concedida sin revisar el ajuste.
6. Ejecutar `npm run test:workforce`, `npm run typecheck` y `npm run build`. Realizar después las pruebas de aceptación en Supabase de pruebas indicadas en el informe de pruebas.
7. Desplegar únicamente cuando la empresa autorice la publicación y la migración de producción. Esa operación no se ha realizado.

Las migraciones se aplican una vez y quedan registradas en el historial de migraciones. No son un script de reinstalación. No se añaden dependencias. Para revertir la interfaz puede desplegarse la versión anterior, conservando las tablas nuevas; no eliminar tablas laborales como procedimiento de reversión.

## Arquitectura y archivos

- `features/admin/laboral/actions.ts`: acciones de servidor, sesión, RPC, validación de archivos y enlaces de descarga breves.
- `provider.tsx`: datos de servidor, filtros de fechas, refresco cada minuto cuando la pestaña está visible y bloqueo de operaciones simultáneas en la interfaz.
- `types.ts`: contratos de datos y etiquetas.
- `view.tsx`: fichaje, cronómetro, tablas, cuadrante, solicitudes, configuración y filtros.
- `support.tsx`: permisos versionados, justificantes, entregas mensuales y autorizaciones de consulta.
- `summary.tsx`: tarjeta discreta del inicio.
- `export.ts`, `lib/documents/labor-pdf.ts` y `lib/documents/labor-xlsx.ts`: informes CSV/PDF/XLSX con paginación y protección de fórmulas en CSV.
- `app/api/laboral/export/route.ts`: descarga autenticada.
- `app/admin/inspeccion/page.tsx`: consulta limitada de lectura con cuentas existentes.
- `scripts/workforce.test.mjs`, `scripts/workforce-export.test.cjs`, `scripts/workforce-route.test.cjs` y `scripts/workforce-ui.test.cjs`: pruebas aisladas, sin Supabase remoto.

Se han modificado `app/admin/page.tsx`, el menú de `features/admin/shell/admin-shell.tsx`, `features/admin/agenda/view.tsx` y su tipo de evento, estilos en `app/globals.css`, alta de personal y `package.json`. El informe jurídico y el de pruebas se encuentran junto a este archivo.

## Entidades nuevas y ampliadas

La migración 19 amplía empleados, jornadas, ausencias y correcciones. Añade horarios con vigencia, festivos, solicitudes unificadas, descansos, eventos de fichaje, libro de vacaciones, notificaciones, auditoría, clasificaciones de horas y claves de operaciones de configuración. La 20 añade catálogo de permisos, documentos y entregas mensuales. La 21 añade historial de solicitudes, concesiones temporales de lectura y registro de exportaciones.

Los eventos, correcciones, horarios, movimientos, clasificaciones y auditoría son de sólo adición para la aplicación. Los tramos originales no se sustituyen por sus correcciones. `closed_by_request` permite cerrar operativamente una jornada cuya salida declarada ha sido aprobada sin inventar un evento de salida online ni rellenar su salida original.

Los documentos usan el bucket privado `labor-documents`, dentro de Supabase Storage existente. El nombre de objeto se deriva del contenido para evitar duplicados por reintento. No se habilitan adjuntos para comunicaciones de IT. La revisión de conservación se marca por defecto a un año; ese valor es operativo y debe revisarse según finalidad, convenio y política aprobada. No constituye un plazo legal universal.

## Operaciones y rutas

Las páginas existentes siguen en `/admin?modulo=…`. Personal conserva `modulo=personal` y añade `empleados=Control de empleados`, `Fichajes`, `Vacaciones y ausencias`, `Autorizaciones` o `Informes`. El empleado utiliza Mi fichaje, Mi calendario y Mis solicitudes. Se mantienen los módulos que ya tenía autorizados.

RPC públicas: `labor_clock`, `labor_request`, `labor_resolve`, `labor_config`, `labor_load`, `labor_agenda`, `labor_support`, `labor_request_history`, `labor_report_access`, `labor_inspection` y `labor_export_access`. `labor_request_base` es interna y no se concede a usuarios. Los auxiliares de `private` no se exponen por PostgREST.

`GET /api/laboral/export` recibe `from`, `to`, `employee`, `kind=records|absences|audit` y `format=csv|pdf|xlsx`. La autorización se comprueba otra vez en SQL; un empleado no obtiene datos ajenos al cambiar el UUID. El parámetro `grant` selecciona una concesión específica y sólo permite registros horarios. Las respuestas usan `private, no-store`.

## Cálculos y consistencia

El servidor registra la hora online en UTC. El navegador sólo extrapola visualmente el cronómetro hasta el siguiente refresco. No guarda fichajes en almacenamiento local ni presenta como confirmado un fichaje fallido. El reintento conserva su clave mientras el componente sigue montado; si se recarga durante un fallo incierto, debe actualizarse el estado antes de repetir.

Cada operación bloquea la ficha del empleado; el fichaje también exige el identificador del último evento observado. Existen índices únicos para jornadas y descansos abiertos y claves de idempotencia. Las aprobaciones, modificaciones, reservas, devoluciones, notificaciones e historial se ejecutan en la misma transacción. La Agenda deriva del mismo estado confirmado.

El motor corta intervalos en medianoche local y calcula duraciones entre instantes, incluyendo cambios de hora. Separa trabajo efectivo, descansos computables/no computables, previsto, justificado, diferencia, nocturnidad y trabajo en festivo. El exceso no se convierte automáticamente en extraordinario. Las clasificaciones reconocidas se distribuyen proporcionalmente entre días de un tramo nocturno. La jornada real nunca se recorta por superar lo previsto.

Los calendarios semanales admiten plantillas reutilizables, varios turnos, días distintos de lunes a viernes, Canarias y turnos nocturnos. Los horarios y reglas de vacaciones tienen vigencia. Las unidades de cada solicitud se congelan al presentarla y su saldo sólo se reserva al aprobarse. Las vacaciones pendientes no descuentan. Una cancelación aprobada añade una devolución; no elimina el movimiento original. Las modificaciones requieren una nueva solicitud.

El devengo proporcional recorre los días de servicio y los horarios vigentes, divide por los días reales del año y registra sólo la diferencia respecto al devengo ya anotado. No reduce vacaciones por contrato parcial y no caduca saldos al acabar el año. Suspensiones y situaciones protegidas deben revisarse antes de registrar ajustes.

## Seguridad y permisos

Dirección y Administración gestionan la plantilla. Los demás perfiles operan sobre su propia ficha; Jefe de obra no adquiere automáticamente acceso laboral a todo su equipo. Los permisos comerciales anteriores se mantienen.

RLS limita las lecturas. Las escrituras de jornadas, ausencias y correcciones se han retirado de acceso directo; pasan por RPC con sesión y permisos. El historial de empleados inactivos permanece disponible a administración. El usuario con perfil inactivo pierde acceso.

Las concesiones para representantes o inspección usan cuentas existentes, un empleado, fechas delimitadas y caducidad máxima de 30 días. Son revocables y auditadas. No incluyen motivos de ausencias, saldos ni justificantes. No se entrega la clave de servicio ni un enlace público con registros.

No se introducen biometría, GPS, geolocalización ni vigilancia. Las descargas de justificantes registran acceso y generan un enlace de 60 segundos. La eliminación requiere administración y un motivo, revoca primero el acceso y registra la operación. Si falla el borrado físico, se informa para revisar Storage. La detección MIME y la firma del archivo no sustituyen un análisis antimalware.

## Uso del empleado

1. Iniciar sesión con las credenciales habituales y abrir Mi fichaje. Pulsar Fichar entrada, Iniciar descanso, Finalizar descanso o Fichar salida según el estado. Reanudar crea otro tramo. Cerrar sesión no termina la jornada.
2. Consultar Mis registros y elegir fechas. Descargar CSV, PDF o Excel. Los originales y las correcciones se muestran por separado.
3. Abrir Vacaciones y ausencias o Mi calendario y elegir fechas. Las solicitudes pendientes se diferencian de las confirmadas. Para un permiso, seleccionar el tipo que administración haya configurado. Una IT se comunica sin aprobación discrecional ni parte médico adjunto.
4. Solicitar una corrección indicando tramo, horas y motivo. Si no existe el tramo, elegir jornada olvidada. Una salida olvidada aprobada libera el estado operativo conservando la salida original vacía.
5. Consultar Mis solicitudes, su historial, resolución y documentos permitidos. Cancelar pendientes o solicitar modificación/cancelación de una autorización vigente.
6. Consultar el resumen mensual puesto a disposición y confirmar su recepción. El acuse no equivale a aceptación de la exactitud de las horas.

## Uso de administración

Control de empleados reúne plantilla, disponibilidad, horarios y configuración. La ficha filtra los registros de una persona y permite modificar datos laborales y asignar una nueva vigencia de horario. Autorizaciones es la única bandeja para revisión, documentación, aprobación, rechazo procedente, cancelación y modificación justificada. Las propuestas de fechas alternativas no cambian el periodo original hasta que se aceptan y se presenta la nueva solicitud; ésta conserva su procedimiento de resolución.

Antes de aprobar vacaciones, revisar saldo, coincidencias y conflictos con obras. El sistema rechaza nuevas asignaciones de obra que coincidan con una ausencia confirmada; si la ausencia se confirma después, muestra el conflicto sin borrar la asignación. Las asignaciones antiguas no conectadas del editor de demostración no se presentan como guardadas.

Fichajes permite revisar estado actual, registro, incidencias y clasificación de horas. Informes incluye consulta, auditoría y preparación de inspección. Para parciales, poner el resumen mensual a disposición y coordinar su entrega efectiva con nóminas. La instantánea entregada se conserva; las correcciones posteriores deben contrastarse con ella.

## Copia de seguridad y recuperación

Antes de una migración, exportar esquema y datos mediante las herramientas aprobadas de Supabase/PostgreSQL y copiar también los objetos de Storage y sus metadatos. Una copia de PostgreSQL no incluye por sí sola los archivos privados. Guardar las copias cifradas y con acceso restringido.

Restaurar primero en un entorno aislado, ejecutar la secuencia de migraciones que corresponda a esa copia y comprobar empleados, tramos, eventos, correcciones, libro de vacaciones, solicitudes, concesiones y objetos privados. Verificar las pruebas y el recuento de registros antes de una recuperación de producción. No se han configurado, ejecutado ni verificado copias remotas ni restauraciones reales.

## Alcance pendiente de aceptación

Esta entrega no acredita todos los criterios del encargo como cerrados. Quedan pendientes las pruebas reales de Supabase/Auth/Storage y navegador móvil, la validación del convenio, la equivalencia de días laborables, los pactos de complementarias y las reglas especiales de suspensiones/IT. El catálogo almacena duraciones y requisitos, pero no resuelve automáticamente todos los supuestos legales ni impide que una configuración manual sea jurídicamente incorrecta.

También requieren ampliación: cálculo avanzado de suspensiones y traspasos entre periodos, dotación mínima por equipos, alertas de puntualidad y límites anuales con todas sus excepciones, canales y frecuencia de recordatorios configurables, delegación laboral por equipos y corrección versionada de resúmenes ya entregados. Los informes disponibles son CSV, PDF y XLSX; los recordatorios actuales son internos y asociados a operaciones, no un servicio programado de avisos futuros.

Las tablas usan paginación en pantalla y periodos máximos de 367 días; los cálculos se realizan por empleado/día en PostgreSQL. Para plantillas o históricos muy grandes se necesita medir carga real y añadir paginación de servidor/materialización de cierres antes de afirmar escalabilidad a ese volumen. No hay una prueba de carga ni de concurrencia con varias conexiones reales.
