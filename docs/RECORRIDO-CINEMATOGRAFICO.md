# Sección cinematográfica de la portada

Se ha añadido una sección inicial a la portada existente. Las secciones anteriores, el menú, los enlaces, el formulario existente y el acceso privado se conservan. No se ha desplegado esta ampliación ni cambiado el backend para incorporarla.

## Archivos de la portada

- `components/company/moya-landing.tsx`: incorpora `MoyaCinema` antes de la apertura anterior y añade un destino para saltar al contenido existente.
- `components/company/moya-cinema.tsx` y `moya-cinema.css`: sección fija mediante sticky, escenas ligadas al scroll, navegación por escenas, alternativa estática y adaptación móvil.
- `components/company/cinema-model.ts`: posiciones de cámara y relación reversible entre scroll, textos y fotogramas.
- `components/company/cinema-sequence.ts`: lector de secuencias con cargas acotadas, caché limitada y descarte de repintados obsoletos.
- `public/images/recorrido-vivienda/`: versiones WebP de la imagen original y manifiesto de recursos.
- `scripts/cinema.test.cjs`: comprobaciones de reversibilidad, límites y recursos disponibles.

No se han instalado dependencias: GSAP y ScrollTrigger ya estaban en el proyecto. El trabajo de simplificación de Empleados, solicitado anteriormente, está separado en sus propios componentes y estilos.

## Estado del material

La sección usa actualmente la imagen original `Villa moderna de lujo al atardecer.png`, optimizada para escritorio y móvil, con encuadres suaves ligados al scroll. **No hay un vídeo generado ni un recorrido interior producido.** El manifiesto tiene `frameCount: 0` y la web no anuncia fotogramas inexistentes.

Los textos corresponden a servicios ya publicados: obra nueva, reformas integrales, interiorismo, cocinas y baños y decoración. No se añadió espacios exteriores como servicio independiente.

La propuesta inicial de dos referencias y tres clips se descartó por indicación del usuario. No se generaron las referencias y no se consumieron los 388 créditos presupuestados.

## Prueba económica solicitada

Se compararon presupuestos de Higgsfield con la imagen original:

| Modelo | Duración y parámetros | Presupuesto |
| --- | --- | ---: |
| Kling 3.0 Turbo | 5 s, 720p, 16:9 | 7,5 créditos |
| Veo 3.1 Lite | 6 s, sin audio, 16:9 | 9 créditos |
| Grok Video 1.5 | 5 s, 720p | 22,5 créditos |

El usuario autorizó expresamente **una única generación de Kling por 7,5 créditos**. Se solicitó un movimiento exterior lento hacia la terraza y piscina, preservando la arquitectura, sin entrar al interior, sin cortes y sin rediseñar la vivienda.

Higgsfield rechazó la petición porque este trabajo requiere un plan Basic o superior. No devolvió un vídeo. Se comprobó después que la cuenta seguía en plan Free con 10 créditos, el mismo saldo anterior. No se contrataron planes, no se cambió de modelo y no se reintentó la generación.

Para continuar se necesita resolver la disponibilidad de ese modelo en la cuenta. Cualquier cambio de modelo, variante o nueva generación fuera de la autorización concreta requiere otra aprobación del usuario. La producción completa se revisará por fases, después de evaluar la prueba.

## Comportamiento y comprobaciones

El scroll controla un progreso reversible; no se utiliza un vídeo en autoplay ni búsqueda arbitraria de tiempos comprimidos. La preparación para secuencias pinta los fotogramas en canvas y mantiene una caché de 12 imágenes en móvil y 18 en escritorio, con un máximo de tres cargas simultáneas. No se cargan fotogramas cuando el manifiesto no los declara.

Se conserva la imagen como alternativa si no hay secuencia. `prefers-reduced-motion` muestra la presentación estática; la misma alternativa se utiliza con ahorro de datos. Hay un enlace para continuar al contenido anterior y otro al contacto existente. Se conserva un único H1 en la portada.

TypeScript, compilación Next.js y las pruebas nuevas han pasado. La comprobación HTTP local confirmó portada 200, login 200, administración sin sesión 307 y exportación sin sesión 401; también confirmó el orden de las secciones y el enlace al contacto. La revisión visual interactiva no pudo ejecutarse porque el servicio de control de navegador/aplicaciones no estaba disponible. No se afirma una revisión de vídeo: la generación fue rechazada.
