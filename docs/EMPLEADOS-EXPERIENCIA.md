# Simplificación del panel de Empleados

La administración se organiza ahora alrededor de consultar la plantilla, revisar jornadas y resolver solicitudes. Se conserva el desplegable Empleados y sus cinco accesos, con un único nivel de pestañas dentro de cada apartado.

## Cambios de uso

- Plantilla muestra tres indicadores, un aviso de solicitudes pendientes y una única lista de empleados. El alta se abre desde Añadir empleado. No se repiten listados ni filtros de fechas.
- La ficha de una persona se abre en un panel de detalle con resumen, jornadas, vacaciones y solicitudes y documentos. Los datos laborales y horarios se editan desde allí.
- Fichajes separa el estado de hoy del histórico. Los tramos, descansos y correcciones se consultan al abrir una jornada.
- Las autorizaciones se revisan desde Ver solicitud. El detalle reúne fechas, saldo, observaciones, coincidencias y documentos. Aprobar o rechazar abre un formulario con motivo, en vez de avisos emergentes del navegador.
- Los filtros adicionales y las fechas personalizadas se despliegan cuando se necesitan. La descarga PDF/Excel/CSV se agrupa en un menú.
- Configuración muestra accesos concretos a horarios, festivos, permisos, saldos y consultas autorizadas. Los formularios avanzados no aparecen en todas las pantallas.
- Documentos, catálogo de permisos y entregas mensuales se muestran por separado. Los resúmenes usan una tabla legible y las cuentas autorizadas se eligen por nombre.

## Implementación

La interfaz de administración se ha separado en `admin-view.tsx`, `admin-utils.ts` y `dialog.tsx`. Los formularios existentes se reutilizan desde `forms.tsx`. `view.tsx` conserva la vista personal y selecciona la interfaz según el rol recibido del servidor. `support.tsx` organiza cada herramienta por separado. El estilo se encuentra en `app/styles/labor-workspace.css` y sólo se aplica al nuevo espacio y sus diálogos.

El alta existente se reutiliza mediante el modo de sólo formulario de `PrivatePeople`. Se añadió una lectura autorizada de nombres de perfiles para sustituir la entrada manual de UUID al conceder consultas. No se cambian los roles ni las comprobaciones de escritura del servidor.

No se necesitan migraciones SQL nuevas para esta reorganización. Las operaciones siguen utilizando las funciones laborales existentes y las tablas que ya se prepararon.

Las pruebas de renderizado comprueban que Plantilla no repite la navegación, no muestra fechas innecesarias y no duplica el listado, y que la bandeja vacía no incluye formularios de archivos o entregas. Se comprueba también que un fichaje abierto conserva su estado visible durante una ausencia y que las solicitudes pendientes no descuentan saldo. La comprobación visual interactiva sigue pendiente por indisponibilidad del servicio de navegador.
