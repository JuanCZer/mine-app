# Plan de implementación: apartado 1.4

**Goal:** adaptar la presentación del formulario de evidencias a un modal con cancelación real y mostrar autoría/fecha existentes.
**Architecture:** `EvidencePanel` mantiene su formulario y salida; un modo modal se activa únicamente para 1.4. El editor añade identidad y hora al borrador; la API devuelve autoría confiable y conserva metadatos existentes.
**Tech Stack:** Angular, formularios reactivos, `dialog`, diccionarios EN/ESP, ASP.NET y PostgreSQL.
**Spec:** `docs/superpowers/specs/2026-11-27-evidence-modal-design.md`.

## Restricciones

Trabajo sobre `main` local, preservando cambios anteriores. Sin commit/push ni ejecución de SQL sobre datos del usuario. No cambiar fuentes, validaciones operativas ni reglas del flujo. Mantener el guardado explícito del borrador.

## Tareas

- [x] Pruebas de modal: aceptar una sola vez, cancelar/Escape sin salida, reabrir limpio, cambio de contexto/idioma, solo lectura y foco.
- [x] Separar plantilla y estilos de `evidence-panel.ts`; implementar el modal y la tarjeta 1.4 sin modificar el modo inline de las demás fases.
- [x] Mostrar autoría/fecha en las nuevas entradas y conservar los metadatos al guardar. Probar que la autoría enviada por el cliente no sustituye la autenticada y que guardar de nuevo no reescribe la autoría histórica.
- [x] Ejecutar pruebas apropiadas, compilación y revisión independiente.
- [ ] Comprobación visual en Safari: pendiente de restablecer la sesión local; la carga nueva redirige a login.
- [x] Documentar límites de datos históricos y estado final; no publicar.

## Riesgos de revisión

Cancelar no debe marcar la fase como modificada por sí mismo. Aceptar no debe provocar peticiones de guardado. No mantener un modal abierto al cambiar incidencia/fase ni perder otros borradores. No mostrar como autor de entradas históricas al usuario que las consulta. No sobrescribir creador/fecha al volver a guardar. Referencias largas y diálogo móvil deben seguir siendo legibles.

## Verificación y límites

- Cliente: 190 pruebas aprobadas, 27 archivos. Las pruebas nuevas cubren aceptación, cancelación, Escape, idioma, foco y conservación de la captura ante deshabilitación temporal; las pruebas de autoría y foco fallaron antes de la corrección y pasaron después.
- API e importación: 41 pruebas aprobadas con proveedor JSON y archivos aislados. Incluyen rechazo de autoría del cliente, conservación de metadatos al guardar y ausencia histórica de autoría/fecha. Las pruebas de autoría y conservación de fecha fallaron antes del cambio y pasaron después.
- Compilación Angular de producción y compilación .NET correctas, sin advertencias ni errores. `git diff --check` correcto.
- Revisión independiente sin defectos bloqueantes. El esquema existente tiene la restricción necesaria para el upsert y el rol runtime puede consultar el nombre del autor. No se ejecutaron las consultas nuevas contra un PostgreSQL real; no hay un servidor local de pruebas disponible y no se usó la DB del usuario para probar.
- La hora de aceptación proviene del navegador; no se presenta como hora de auditoría autenticada por el servidor. No se reconstruyen metadatos históricos que ya se hubieran perdido.
- La revisión encontró y corrigió posteriormente un caso de captura parcial: cerrar el modal por deshabilitación temporal conserva los campos; Cancelar/Escape o cambio de incidencia los descartan. Prueba observada fallar y luego pasar; suite completa nuevamente aprobada.
- Safari: se abrió una pestaña independiente, que mostró login por sesión caducada. Se conservaron los borradores de las pestañas anteriores al cancelar sus avisos de salida. Se pidió al usuario iniciar sesión sin compartir credenciales; no se introdujeron ni guardaron evidencias desde el navegador.
- Cambios locales en `main`, sin commit, push, despliegue ni migración SQL.
