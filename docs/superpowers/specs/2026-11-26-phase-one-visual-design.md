# Rediseño visual de Fase 1

Fecha: 26 de noviembre de 2026. Alcance acordado: presentación general y referencias pendientes para revisión del PM.

La referencia visual es `Fase 1 · Indicios tempranos (rediseño).pdf`, páginas 1–2. Se adopta su jerarquía de tarjetas, superficies oscuras planas, acento cian, navegación horizontal y panel lateral. El documento original `GDS SEDENA INTEGRACION .pdf`, páginas 7–10, se consultó para identificar diferencias de nomenclatura; no constituye una instrucción para ampliar funcionalidades.

- Conservar los controles, valores, validaciones, API y almacenamiento actuales.
- Conservar navegación libre, borradores y selector EN/ESP.
- No agregar captura, reglas, cálculo, integración o almacenamiento para los campos del diseño que no tienen equivalencia confirmada.
- Mostrar sus nombres en un bloque informativo claramente separado de los formularios: «Pendientes de definición». No son requisitos para guardar ni validar.
- No simular autoguardado, firmas, clasificación oficial, conversión de coordenadas ni exportación PDF.
- Propuesta inicial: lista de incidencias en desplegable nativo. Al retomar, la vista tenía modificaciones locales que retiraban esa lista; se conservaron sin revertirlas.
- En pantallas estrechas, apilar tarjetas y panel lateral; conservar etiquetas, foco visible y contenido legible.
- Todos los textos nuevos proceden del diccionario bilingüe.

Las preguntas para producto se documentan en `docs/data/phase-one-pm-review.md`. Esta entrega no necesita SQL ni cambios de base de datos.

Actualización del 27 de noviembre: por solicitud del usuario, los catálogos se refrescan al entrar a la fase. Se retira el botón permanente de actualización; el botón de reintento solo aparece si falla la carga. Este cambio conserva valores, API y reglas de guardado.

Segunda actualización del 27 de noviembre, apartado 1.1: adaptar únicamente la disposición visual y las etiquetas de los cinco controles existentes al PDF. Detección y MGRS aparecen como referencias sin control de captura; el identificador automático y el catálogo de áreas se señalan como diferencias del diseño. El mapa operativo no se implementa. Se comprueba la presencia del worker ya configurado en el paquete compilado, sin cambiar la integración actual ni afirmar que se probó un despliegue real.

Tercera actualización del 27 de noviembre, apartado 1.2: aplicar el mismo alcance de presentación autorizado para 1.1. Organizar las referencias existentes en dos bloques, «Línea base» y «Comparación», y conservar todos los controles actuales de 1.2, sus valores y validaciones. Mostrar fecha/fuente de línea base, piloto/operador, altitud AGL y densidad por superficie como referencias pendientes, sin captura. Conservar viento en nudos y advertir la diferencia con la etiqueta del diseño, sin convertir valores. Mantener las especificaciones ya existentes separadas visualmente de los bloques de referencias. No añadir cálculos, fuentes de datos, reglas, operaciones, DTO ni SQL. Reutilizar tarjetas, colores y diccionario bilingüe; apilar columnas en anchos pequeños.

Apartado 1.5: adaptar únicamente la presentación de las tres casillas existentes a filas con título, estado visible y apariencia de control «Confirmar / Retirar». Se mantienen los mismos `input type="checkbox"`, controles reactivos y semántica de teclado; no se añaden acciones, firmas ni transferencias. El título será «Resultado y transferencia». El ID de recepción y la autoría/fecha individual se presentan como referencias pendientes sin captura. Los cambios de las casillas continúan formando parte del borrador y no equivalen a la validación de fase. Los estilos específicos de esta tarjeta se separan de la hoja general del editor para mantener delimitado el ajuste visual.
