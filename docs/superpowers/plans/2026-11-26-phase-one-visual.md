# Phase One Visual Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Adaptar la presentación general a la referencia y señalar campos pendientes sin cambiar su funcionamiento.

**Architecture:** Plantillas y Less sobre los componentes actuales; bloque informativo independiente sin formulario ni salida de datos. Diccionario compartido EN/ESP.

**Tech Stack:** Angular, Less, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-26-phase-one-visual-design.md`

## Global Constraints

Trabajar en `main`, autorizado previamente. No modificar API, DTO, reglas, SQL ni datos. No añadir capacidades operativas. Preservar navegación libre, borradores y semántica de guardado. No crear métricas ni estados ficticios.

## Review Focus

- Borradores al cambiar idioma o fase, incluso antes de crear una incidencia.
- Bloque de pendientes distinguible de controles guardables; sin efecto en el payload.
- Formularios separados sin anidamiento, especialmente evidencias y datos generales.
- Anchos pequeños, ampliación del texto y nombres largos sin desbordamiento.
- Incidencias existentes, validadas o cerradas conservan comportamiento y acceso.

### Task 1: Inventario y bloque de revisión

**Files:** `docs/data/phase-one-pm-review.md`, `client/app/core/i18n/workflow-dictionary.ts`, `client/app/components/notes/reference-review.ts`, `reference-review.spec.ts`.

**Interfaces:** `ReferenceReview` consume el diccionario; no recibe valores, no expone eventos y no contiene controles de captura.

- [x] Documentar coincidencias y discrepancias observadas sin proponer nuevos campos SQL.
- [x] Prueba: pendientes visibles en ambos idiomas, sin controles ni peticiones HTTP.
- [x] Implementar bloque informativo traducible.
- [x] Ejecutar prueba focalizada y contrato del diccionario.

### Task 2: Presentación

**Files:** `client/app/pages/notes/notes.html`, `notes.less`; `client/app/components/notes/note-workflow.less`, `note-phase-editor.html`, `note-phase-editor.less`, `note-phase-editor.ts`.

**Interfaces:** conservar los formularios, valores y eventos actuales; añadir únicamente una entrada de visibilidad para refrescar catálogos. Incorporar `ReferenceReview` únicamente en Fase 1.

- [x] Lista de incidencias desplegable y encabezado compacto.
- [x] Navegación con pestañas visuales y foco visible; mismos botones y estado.
- [x] Tarjetas con separación clara y panel lateral de requisitos existentes.
- [x] Integrar pendientes fuera de formularios.
- [x] Ejecutar pruebas existentes de navegación, borradores y catálogos.

### Task 3: Verificación y entrega

- [x] Ejecutar `npm test -- --watch=false` y `npm run build`; resultado esperado: sin errores.
- [x] Inspeccionar UI en escritorio y ancho móvil si la sesión local permite acceder; documentar cualquier limitación.
- [x] Revisión independiente del diff completo y corrección de defectos relevantes.
- [x] Entregar lista de pendientes y estado de verificación. No ejecutar consultas SQL ni publicar.

## Ajuste solicitado el 27 de noviembre: catálogos automáticos

- [x] Reproducir con prueba la ausencia de una consulta nueva al volver a una fase.
- [x] Pasar `active` al editor y consultar catálogos al entrar o cambiar de contexto de edición.
- [x] Usar una recarga real, sin depender de la copia en caché. Escribir, traducir o recibir una respuesta no vuelve a disparar el efecto.
- [x] Retirar «Actualizar catálogos» y sus traducciones. Mantener «Reintentar» únicamente ante errores de carga.
- [x] Verificar conservación de borrador y evidencia incompleta.

## Verificación y decisiones

- Prueba nueva de recarga: falló inicialmente porque no se emitía la petición; pasó después del cambio.
- Pruebas del cliente: 182/182, 26 archivos. Compilación final de producción aprobada sin errores ni advertencias, incluido el ajuste de CSS del encabezado.
- Revisión independiente: sin defectos bloqueantes; confirmó los formularios separados, el inventario sin persistencia y el efecto sin bucles de recarga.
- Safari local: vista de escritorio, ancho móvil de 390 px, tarjetas, navegación Fase 1 → Fase 2 → Fase 1, ausencia del botón manual. Se corrigió la compresión del título móvil colocando idioma/usuario en una segunda fila; comprobación visual posterior correcta.
- Se conservaron las modificaciones locales aparecidas durante el trabajo: eliminación de la lista de incidencias y de párrafos introductorios, y cambios de estilo de navegación. La lista desplegable implementada inicialmente ya no forma parte del estado final de la vista.
- Los 21 puntos pendientes son un inventario textual del diseño, no un contrato de captura ni una migración. No se modificó SQL ni se escribieron datos de prueba en la base de datos.
- Cambios locales en `main`, sin commit ni push realizados por el agente.

## Ajuste visual 1.1 — 27 de noviembre

- [x] Adaptar etiquetas y disposición de ID/área, coordenadas y descripción; preservar los cinco controles y sus validaciones.
- [x] Mostrar Detección y MGRS como referencias sin captura. Explicar ID editable y área libre junto al formulario.
- [x] Completar inventario del apartado, sin proponer ni ejecutar SQL.
- [x] Verificar pruebas existentes de borradores/diccionario y compilación. Comprobar worker presente en el paquete sin modificar su integración.

Verificación del ajuste 1.1: 182 pruebas aprobadas en 26 archivos y compilación de producción sin errores ni advertencias. El worker `dist/mine-app/browser/assets/mapbox/mapbox-gl-csp-worker.js` existe y su SHA-256 coincide con el archivo del paquete instalado. Revisión visual en Safari local: etiquetas, controles existentes, referencias pendientes y panel de aclaraciones visibles sin superposiciones en el ancho inspeccionado. No se introdujeron datos ni se guardaron incidencias durante la revisión. No se implementó el mapa operativo ni se verificó un despliegue en producción.

## Ajuste visual 1.2 — 27 de noviembre

Archivos: `note-phase-editor.html`, `note-phase-editor.less`, `workflow-dictionary.ts` y `docs/data/phase-one-pm-review.md`. Se conserva el formulario y sus doce controles actuales en este apartado; las nuevas referencias son texto sin controles. Implementación directa sobre los cambios locales de `main`, sin commit ni push.

- [x] Distribuir las referencias en dos paneles y ordenar los controles existentes según la jerarquía visual de la referencia.
- [x] Mostrar pendientes sin captura y la diferencia de unidad del viento, con textos EN/ESP.
- [x] Documentar el inventario específico de 1.2 para el PM.
- [x] Comparar nombres y atributos de los controles antes/después; ejecutar pruebas existentes y compilación, y revisar la presentación local si la sesión está disponible.

No se añaden pruebas que reproduzcan el HTML para este cambio de presentación. La verificación usa la suite existente de formularios, borradores y diccionario, más inspección del diff y de la UI. Los datos pendientes no participan en guardado ni validación.

Verificación de 1.2: 182 pruebas aprobadas en 26 archivos; compilación final de producción aprobada sin advertencias. Se retiraron estilos del antiguo encabezado que ya no tenían elementos asociados y se reutilizaron estilos de tarjetas para respetar el presupuesto CSS. Comparación automática de la plantilla: mismos doce controles en 1.2, mismos atributos de controles y contenido desde 1.3 idéntico. Revisión independiente sin observaciones bloqueantes.

Safari local: carga limpia en una pestaña independiente, con textos en español y paneles visibles sin superposición. La pestaña anterior conservaba un borrador y bloqueaba la recarga completa, por lo que mostraba una actualización parcial con el diccionario anterior; se conservó ese borrador y no se guardaron ni descartaron datos. La nueva pestaña mostró las traducciones actuales. La revisión responsive de este ajuste es estática; no se afirma una nueva comprobación móvil. No se modificaron API, DTO, SQL, reglas o métodos de guardado.

## Ajuste visual 1.5

Archivos: `note-phase-editor.html`, `note-phase-editor.less`, nueva hoja `note-phase-confirmations.less` vinculada desde el decorador del editor, `workflow-dictionary.ts` y el inventario del PM. Sin cambios de lógica, API o almacenamiento. Los controles mantienen sus nombres, tipos y asociaciones al formulario.

- [x] Presentar las tres casillas en filas con estado textual y apariencia de acción, manteniendo foco y teclado nativos.
- [x] Adaptar el encabezado, los textos EN/ESP y las referencias pendientes sin captura.
- [x] Verificar controles antes/después, suite existente y compilación.
- [x] Documentar resultados y límites. Conservar cambios locales anteriores y no publicar.
- [ ] Comprobar visualmente la vista actualizada con una sesión local autenticada.

El cambio es de presentación: no se añaden pruebas que reproduzcan el HTML. Se ejecutan las pruebas de formularios/borradores y diccionario existentes, y se comprueba que las tres casillas siguen siendo los únicos controles de 1.5.

Verificación del 30 de noviembre de 2026: 190 pruebas aprobadas en 27 archivos; compilación de producción sin errores ni advertencias. La comparación con la plantilla anterior confirma los mismos tres controles y atributos; la clase del editor conserva su lógica y solo cambia la asociación de hojas de estilo. `git diff --check` aprobado. Revisión independiente sin observaciones bloqueantes: casillas nativas, foco visible, estilos delimitados y referencias pendientes sin captura.

La revisión visual de 1.5 queda pendiente: una pestaña nueva de Safari en `http://localhost:4200/incidencias` redirige al login porque la sesión local caducó. Las pestañas anteriores conservan borradores y no se recargaron ni descartaron sus datos. No se afirma una comprobación visual de escritorio o móvil de esta sección. Cambios locales en `main`, sin commit, push, despliegue ni SQL para este ajuste.
