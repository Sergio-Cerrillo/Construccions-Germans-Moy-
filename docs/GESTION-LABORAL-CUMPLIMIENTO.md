# Revisión normativa de gestión laboral

Revisión realizada el 26 de noviembre de 2026. La matriz distingue funcionalidad técnica y validación jurídica; no certifica cumplimiento integral. La puesta en servicio requiere validar convenio, contratos, calendario, información al personal y procedimientos de conservación y entrega.

## Matriz de requisitos

La fecha de verificación de todas las filas es 2026-11-26. La vigencia indicada identifica la fuente consultada, no una decisión jurídica sobre cada caso individual.

| Requisito y fuente oficial | Artículo y vigencia de referencia | Cobertura técnica y evidencia | Estado y configuración pendiente |
| --- | --- | --- | --- |
| Registro diario y disponibilidad de registros. [Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) | 34.9; texto consolidado consultado, actualizado 25-11-2026 | `labor_clock`, eventos originales, tramos, correcciones y exportaciones autenticadas; pruebas de aislamiento | Implementado técnicamente; pendiente aceptación real y procedimiento interno |
| Conservación general de cuatro años. [Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) | 34.9, misma versión | Sin borrado ordinario de jornadas ni historial; empleado inactivo conserva registros | Parcial: validar archivo, bloqueo, borrado al finalizar obligaciones y copias externas |
| Registro y resumen mensual de contratos parciales. [Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a12) | 12.4.c, misma versión | Contrato parcial, totalización, instantánea entregada y acuse | Parcial: coordinar puesta a disposición con recibo salarial y pactos aplicables |
| Descansos generales de doce horas y quince minutos tras seis horas continuadas. [Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34) | 34.3–4, misma versión | Descansos reales y avisos de revisión; no se recortan fichajes | Parcial: particularidades del convenio, menores y jornadas especiales |
| Clasificación y límites de extraordinarias. [Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a35) | 35, misma versión | Excesos separados de clasificación; compensaciones anotadas | Parcial: excepciones, cómputo anual y régimen de complementarias requieren validación |
| Vacaciones mínimas de treinta días naturales; fechas conocidas con dos meses. [Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a38) | 38, misma versión | Calendario, libro de saldo, vigencias, solicitudes y resoluciones | Parcial: equivalencia laborables, acuerdo, aviso y situaciones protegidas |
| Registro fiel en trabajo a distancia. [Ley 10/2021](https://www.boe.es/buscar/act.php?id=BOE-A-2021-11472#a14) | 14; fuente publicada 10-07-2021, entrada general 11-07-2021 | Mismo registro web por sesión y hora del servidor | Validar aplicabilidad y negociación colectiva |
| Base jurídica del registro, minimización y confidencialidad. [Guía AEPD](https://www.aepd.es/guias/la-proteccion-de-datos-en-las-relaciones-laborales.pdf) | Apartado 4.8 y referencia al RGPD 6.1.c; guía actualizada diciembre 2025 | No se solicita consentimiento para fichar; RLS, permisos, Agenda sin motivos y Storage privado | Parcial: información al trabajador, registro de tratamientos y políticas de conservación |
| Garantías nacionales de protección de datos. [LO 3/2018](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673) | Texto consolidado consultado; actualización indicada 27-12-2025 | Acceso limitado, trazabilidad y revocación de concesiones | Requiere revisión jurídica y organizativa; no se ha realizado auditoría RGPD completa |
| No exigir copia del parte médico de IT. [Seguridad Social](https://revista.seg-social.es/detalle-noticia/-/asset_publisher/4za6PzqGypPA/content/novedades-incapacidad-temporal) | Cambio operativo desde 01-04-2023 | Comunicación directa, sin aprobación discrecional; adjuntos de IT bloqueados | Implementado en el flujo; la empresa mantiene su tramitación oficial por los canales correspondientes |
| Permisos y suspensiones. [Estatuto](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a37) | 37, 45, 46, 48 y 48 bis | Catálogo con vigencia, fundamento, duración, retribución y procedimiento | Configuración y validación jurídica pendientes; no hay resolución automática de todos los supuestos |

## Normas y convenio por validar

El convenio no se deduce del nombre comercial ni de la ubicación. Debe confirmar la empresa o su asesoría la actividad, ámbito territorial y convenio realmente aplicable. Los campos de convenio y jornada anual permanecen sin valores inventados. Tampoco se incorpora un catálogo cerrado de permisos cuya duración pudiera quedar obsoleta.

No se ha identificado mediante esta revisión limitada un formato nuevo de exportación que deba presentarse como formato oficial. Los PDF, CSV y Excel de la aplicación son informes propios. No se afirma haber agotado la revisión de reformas, normativa pendiente, jurisprudencia o especialidades sectoriales.

El acceso automatizado al texto del RGPD en EUR-Lex devolvió una comprobación de navegador. La referencia a la base jurídica del registro se ha contrastado mediante la guía oficial de AEPD; la verificación directa completa del Reglamento queda pendiente. La mera disponibilidad de las páginas del BOE no constituye una validación jurídica de los procedimientos concretos de la empresa.

## Condiciones organizativas antes de activar

- Confirmar convenio, contratos, pactos de complementarias, jornadas y equivalencia de vacaciones laborables.
- Revisar las reglas y los requisitos del catálogo para no reducir derechos legales. La aplicación almacena la configuración; no sustituye la interpretación jurídica de cada permiso.
- Aprobar información de privacidad, responsables de acceso, conservación diferenciada de justificantes, archivo y procedimientos de ejercicio de derechos.
- Verificar copias cifradas, restauración, HTTPS y configuración del proyecto Supabase en el entorno desplegado.
- Coordinar entrega de resúmenes con nóminas y validar el alcance y la duración de concesiones para representantes o inspección.
- Revisar manualmente coincidencias de IT con vacaciones y ajustes protegidos. La comunicación no cancela automáticamente derechos ni devuelve días sin una operación trazable.

## Buenas prácticas adicionales

Las claves de idempotencia, la comprobación del último evento observado, la proyección de Agenda sin duplicados, la separación entre tiempo real y previsto y el registro de accesos son controles técnicos adicionales. Los triggers y RLS protegen frente a usuarios de la aplicación; no se afirma inalterabilidad absoluta frente al propietario de PostgreSQL, administradores de infraestructura o restauraciones de copias.
