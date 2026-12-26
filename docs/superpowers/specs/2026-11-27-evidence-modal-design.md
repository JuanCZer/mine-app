# Apartado 1.4: presentación y registro de evidencias

Alcance aprobado: botón «Agregar evidencia» en la cabecera de 1.4, modal con Fuente, Referencia/Folio y Descripción, y acciones Aceptar/Cancelar. El usuario confirmó mantener Descripción y añadir al borrador; el guardado continúa mediante «Guardar borrador».

- Conservar el formulario, catálogos y reglas actuales. Adaptar únicamente la interacción genérica del formulario y su presentación. No añadir fuentes, análisis ni capacidades operativas.
- Aceptar incorpora una fila al borrador y cierra el modal. Cancelar o Escape descarta la edición del modal, sin añadir datos ni guardar. Reabrir muestra un formulario vacío.
- El número 1.4 pertenece a la misma tarjeta que su título y botón. Las otras fases conservan el formulario en línea.
- Registrar usuario conectado y hora de aceptación en las entradas nuevas del borrador. Al persistir, el servidor establece la autoría desde la identidad autenticada; no confía en una autoría enviada por el navegador. No atribuir registros antiguos al usuario conectado.
- Exponer la autoría ya almacenada y conservarla en guardados posteriores. Reutilizar `created_by_user_id`, `recorded_at` y `recorded_at_original`; no añadir columnas ni migraciones. Si falta información histórica, mostrar que no está disponible.
- Mantener EN/ESP, foco inicial dentro del modal, retorno del foco al botón de apertura y comportamiento de solo lectura. Cerrar el modal si cambia el contexto o deja de ser editable.

Al cambiar de fase o deshabilitarse temporalmente la edición, cerrar el modal conserva su contenido pendiente. Solo Cancelar/Escape y el restablecimiento del contexto de incidencia lo descartan. Esto evita perder una captura parcial cuando se guarda otra fase.

Se elige `dialog` nativo, siguiendo el patrón existente de administración, y un formulario compartido entre la presentación modal e inline. Esto conserva los controles y evita duplicar validación. La lista muestra Fuente, Referencia/Folio y Registró; la descripción se conserva junto a la referencia.
