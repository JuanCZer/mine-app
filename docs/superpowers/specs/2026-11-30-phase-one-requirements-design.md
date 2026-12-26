# Requisitos de Fase 1 agrupados por sección

## Objetivo

Simplificar «Requisitos para validar»: mostrar una sola fila por sección pendiente (1.1–1.5), aunque tenga varios requisitos incompletos. Las secciones completas no aparecen. La petición del usuario prevalece sobre las filas completas y la repetición de 1.2 del PDF.

## Presentación

- Lista siempre visible, ordenada por número de sección, con el mismo aspecto para todas las filas.
- Nombres tomados de los encabezados actuales del diccionario: 1.1 Anomalía y ubicación; 1.2 Levantamientos LiDAR; 1.3 Información complementaria; 1.4 Evidencias; 1.5 Resultado y transferencia.
- Contador de secciones pendientes, con singular/plural y traducción EN/ESP.
- Una sección permanece visible hasta que desaparezcan todos sus requisitos actuales. Si vuelve a tener pendientes, reaparece una sola vez.
- Cuando no hay pendientes, conservar el mensaje actual de información completa. Los avisos de cambios sin guardar, evidencia sin aceptar y restricciones de validación siguen siendo independientes.

## Enfoque

Se utilizará una proyección de presentación sobre `notePhaseIssues`, que ya admite un diccionario. Un diccionario interno de identificadores permite obtener claves estables, sin comparar mensajes traducidos y sin duplicar ni modificar las condiciones existentes. La proyección asigna las claves a las secciones y elimina duplicados.

Se descarta agrupar buscando palabras en los mensajes: los textos se editan y traducen. También se descarta reescribir el validador o su contrato, porque el cambio solicitado afecta al resumen visual.

## Límites

Solo el panel de Fase 1. Las demás fases y sus contadores conservan su comportamiento. `issues()` sigue siendo la fuente original de la validación y del botón; la lista agrupada no decide si se puede validar. No cambiar navegación, borradores, formularios, API, datos persistidos ni DB. Los datos pendientes de definición del PDF no se convierten en requisitos nuevos. Conservar el trabajo local existente en `main`.

## Comprobación

Verificar agrupación sin duplicados, orden estable, desaparición/reaparición de una sección, traducción conservando borradores, ausencia de cambios en validación y presentación anterior de otras fases. Revisar visualmente si la sesión local está disponible; documentar el límite si abre el login.
