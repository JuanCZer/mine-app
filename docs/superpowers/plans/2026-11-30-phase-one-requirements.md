# Requisitos por sección — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mostrar una entrada por sección pendiente en «Requisitos para validar» de Fase 1.

**Architecture:** Adaptador de presentación que reutiliza `notePhaseIssues` con identificadores estables. La plantilla consume los grupos para mostrar el resumen; la validación conserva su lista original.

**Tech Stack:** Angular, TypeScript, Less, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-phase-one-requirements-design.md`

## Global Constraints

Trabajar sobre los cambios existentes de `main`. No modificar condiciones de validación, API, DB, controles, guardado o navegación. EN/ESP desde el diccionario. Aplicar únicamente a Fase 1. No guardar datos durante la revisión visual. Sin publicación.

## Review Focus

- Varios requisitos de la misma sección producen una sola fila.
- Completar o retirar datos actualiza el resumen sin cambiar el borrador.
- Traducciones no cambian agrupación ni estados.
- Referencias sin captura no se convierten en bloqueos.
- Otras fases y los botones conservan sus condiciones actuales.

### Task 1: Agrupación y presentación

**Files:** Crear `client/app/components/notes/phase-one-requirements.ts` y `note-phase-validation.less`; modificar `note-phase-editor.ts`, `note-phase-editor.html`, `note-phase-editor.less`, `note-phase-editor.spec.ts` y `client/app/core/i18n/workflow-dictionary.ts`.

**Interfaces:** `phaseOnePendingSections(note: Note, data: NotePhaseData): PhaseOneSectionId[]`, donde `PhaseOneSectionId` es `'1.1' | '1.2' | '1.3' | '1.4' | '1.5'`. Consumir `notePhaseIssues` sin modificarlo. El editor expone `pendingSections` como proyección computada para Fase 1.

- [x] Añadir pruebas de integración: borrador incompleto presenta cuatro grupos al estar completos los datos generales; cambiar estos datos añade/quita 1.1; varios faltantes de 1.2 producen una fila; completar/retirar las casillas existentes quita/reincorpora 1.5; cambio EN/ESP conserva borrador y cantidad; otras fases mantienen lista original.
- [x] Ejecutar las pruebas y observar fallo por ausencia del resumen agrupado.
- [x] Implementar la proyección y el mapeo exhaustivo de los requisitos actuales a sus secciones, según la ubicación de cada control.
- [x] Integrar lista visible y contador de secciones con traducciones y nombres de los encabezados actuales. Mantener las condiciones de botones y los avisos independientes.
- [x] Ejecutar las pruebas focalizadas; resultado esperado: aprobadas.

### Task 2: Verificación y entrega

- [x] Comparar el validador, controles y métodos de guardado/validación con el estado previo; resultado esperado: sin cambios.
- [x] Ejecutar `npm test -- --watch=false`, `npm run build` y `git diff --check`; resultado esperado: sin errores.
- [x] Revisar el cambio de forma independiente y corregir defectos relevantes.
- [x] Revisar UI local si la sesión permite acceder y registrar resultados o impedimento concreto.
- [x] Entregar el resultado, el plan y los límites de verificación; mantener cambios locales sin publicar.

## Registro

Alcance definido por la petición actual y el rediseño de Fase 1 ya en curso. Se aplica la autorización previa de trabajar en `main`; no se trasladan ni descartan modificaciones existentes. El contador del navegador de fases continúa contando requisitos: esta tarea cambia únicamente el apartado solicitado, cuyo contador se denomina explícitamente «secciones pendientes».

Verificación del 30 de noviembre de 2026:

- Antes del cambio, cuatro pruebas nuevas fallaron por ausencia de la lista agrupada; la prueba de conservación de otras fases pasó. Después, 15/15 pruebas focalizadas y 195/195 pruebas del cliente, en 27 archivos, aprobadas.
- Comparación con instantáneas previas: validador, formularios y métodos/condiciones de guardado y validación idénticos.
- Revisión independiente: mapa completo de las 23 claves existentes de Fase 1, con ubicación correcta de cada grupo; sin defectos concretos. Reglas de dominio preexistentes fuera del alcance; comprobaciones visuales y de ejecución realizadas por el implementador.
- La primera compilación detectó 69 bytes sobre el presupuesto de la hoja del editor. Se trasladó íntegro el bloque de estilos del panel a `note-phase-validation.less`; la compilación posterior terminó sin advertencias. Formato Prettier y `git diff --check` aprobados.
- Safari local, pestaña nueva autenticada: resumen visible con cinco secciones, numeración/etiquetas legibles y sin superposición en escritorio. No se capturaron ni guardaron datos. Se conservaron los borradores de las otras pestañas. No se afirma una comprobación móvil ni visual en inglés; EN/ESP y conservación de borrador se verificaron por pruebas automatizadas.
- No se modificó API/DB, no hay SQL que ejecutar. Cambios locales en `main`, sin commit, push o despliegue.

## Ampliación a Fases 2, 3 y 4 — 25 de diciembre de 2026

Solicitud: aplicar el mismo resumen por sección a las fases restantes. Se amplía el alcance original de este plan, conservando los grupos de Fase 1.

- [x] Generalizar la proyección a `phaseRequirementSummary` en `client/app/components/notes/phase-requirements.ts`, que sustituye al archivo `phase-one-requirements.ts`.
- [x] Agrupar los requisitos según los dos bloques principales existentes de cada fase: información (`2.1`, `3.1`, `4.1`) y evidencias (`2.2`, `3.2`, `4.2`). La sección `1.1` pertenece únicamente a Fase 1; los datos generales pendientes se avisan por separado en las demás fases. No inventar subdivisiones de dominio.
- [x] Aplicar lista visible, contador de secciones y disposición lateral responsive a todas las fases. Añadir numeración y encabezados coincidentes a los bloques existentes, con textos EN/ESP.
- [x] Conservar condiciones, controles, borradores, validación y guardado. Los mensajes repetidos de evidencias se deduplican en una fila.
- [x] Sustituir la prueba del comportamiento anterior por tres casos de integración, uno por fase. Fallaron inicialmente por ausencia del resumen; después pasaron los 17 casos del editor.
- [x] Verificar suite completa: 197 pruebas aprobadas en 27 archivos, compilación de producción sin advertencias, Prettier y `git diff --check` correctos.
- [x] Comparar con HEAD: validador idéntico, mismos atributos de todos los controles y mismos métodos/condiciones de guardado y validación. Sin modificaciones de API/DB.
- [ ] Revisión visual autenticada de las fases restantes: la pestaña nueva de Safari en localhost redirige a `/login?returnUrl=%2Fincidencias`. No se modificó la pestaña de producción ni se introdujeron datos.

El resumen utiliza las reglas existentes exclusivamente para presentar sus resultados. Los avisos independientes de datos sin guardar y los contadores de requisitos de la navegación mantienen su comportamiento. El modo de consulta conserva una columna; en anchos reducidos el panel queda en el flujo normal. Cambios locales en `main`, sin commit ni push realizados durante esta ampliación.

Corrección solicitada el mismo día: el primer agrupador añadía `1.1` a las fases 2–4 cuando faltaban datos generales. Ahora el resumen devuelve por separado las secciones locales y el aviso general; `1.1` no aparece ni cuenta en las otras fases. Se conserva el aviso de guardado existente cuando corresponde y se evita mostrar una lista vacía o declarar información completa si quedan requisitos generales. Las tres pruebas de regresión reprodujeron la fila adicional antes del arreglo; la verificación final aprobó 197 pruebas y compilación sin advertencias. No se cambió la validación original ni se realizó una nueva revisión visual autenticada.
