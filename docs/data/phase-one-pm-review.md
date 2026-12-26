# Fase 1: pendientes para revisar con el PM

Fuente: `Fase 1 · Indicios tempranos (rediseño).pdf`, páginas 1–2; contraste con la UI/DTO actuales y la matriz `phase-field-mapping.md`, basada en el PDF original `GDS SEDENA INTEGRACION .pdf`.

Este inventario describe diferencias de los documentos. Los nombres pendientes se muestran en la UI solo como referencia, sin captura ni guardado. No se agregan requisitos ni columnas y no hay SQL que ejecutar en esta entrega.

## Apartado 1.1: resultado de la adaptación visual

La nueva distribución conserva los cinco controles actuales: ID de alerta (`title`), corredor / área (`state`), latitud (`altitude`), longitud (`longitude`) y cambio observado (`content`). Sus valores, validaciones y guardado mantienen el comportamiento existente. Las etiquetas y los avisos están disponibles en español e inglés desde el diccionario.

Los puntos de 1.1 que requieren aclaración son:

- **Detección:** no hay una fecha independiente vinculada. La fecha del levantamiento comparativo no se ha tratado como equivalente.
- **Coordenada MGRS:** no tiene un campo vinculado. Se muestra únicamente como referencia pendiente.
- **ID automático:** existe el identificador editable; la generación automática del diseño no está implementada.
- **Catálogo de corredores:** existe el área como texto libre; no se ha confirmado un catálogo equivalente.

Detección y MGRS no admiten captura ni se incluyen en el guardado. Las diferencias de ID y catálogo describen comportamientos pendientes; no implican por sí mismas que sea necesario crear columnas nuevas.

No se integró el mapa operativo del diseño. La comprobación del worker se limitó a verificar que la configuración existente lo copia al paquete de producción; no constituye una prueba de despliegue ni de funcionamiento en el dominio.

## Apartado 1.2: resultado de la adaptación visual

La tarjeta «Levantamientos LiDAR» presenta «Línea base» y «Comparación» en dos paneles. Se conservan las referencias existentes, la fecha y fuente del levantamiento comparativo, la plataforma y la referencia del modelo 3D. Los otros controles actuales permanecen visibles y mantienen sus unidades, límites y guardado. No se copian los valores de ejemplo de la referencia.

Pendientes específicos para consultar con el PM:

| Referencia del diseño | Situación actual |
| --- | --- |
| Fecha de línea base | No existe como valor independiente de la referencia libre. |
| Fuente de línea base | No existe como selección independiente; la fuente actual pertenece al levantamiento comparativo. |
| Piloto / operador | No hay un campo equivalente; no se sustituye por el usuario conectado. |
| Altitud AGL (m) | No hay un campo equivalente. El nombre histórico `altitude` de 1.1 representa latitud. |
| Densidad (pts/m²) | No equivale al control existente de captura LiDAR en puntos/s. |
| Viento (km/h) | El control existente usa nudos. La UI conserva esa unidad y avisa de la diferencia; no convierte valores. |

Los cinco primeros elementos se muestran como referencias pendientes sin controles de captura. El viento mantiene su control existente. Este inventario no define columnas ni implica una migración: no hay SQL que ejecutar para esta adaptación visual.

## Apartado 1.4: modal y datos de registro

El botón «Agregar evidencia» se encuentra en la cabecera de la tarjeta 1.4. Abre un modal con Fuente, Referencia/Folio y Descripción, esta última conservada por confirmación del usuario. Aceptar añade una fila al borrador; la persistencia sigue ocurriendo al guardar el borrador de la fase. Cancelar o Escape vacía el formulario del modal sin añadir evidencia ni guardar.

Las nuevas entradas muestran el usuario conectado y la hora de aceptación. Al guardar, la API toma la identidad autenticada para establecer la autoría, devuelve el nombre almacenado del usuario y conserva creador/fecha en guardados posteriores. Se reutilizan las columnas existentes de evidencia: no hay migración ni SQL que ejecutar. La hora de aceptación procede del navegador; si una entrada nueva no la proporciona, el servidor asigna una hora de registro.

Las entradas históricas sin autoría o fecha muestran esa ausencia. El cambio no recupera autorías que una versión anterior ya hubiera sobrescrito. SHA-256 sigue pendiente de definición; no se inventan huellas ni se incorporan archivos. El texto «Capturó» de la cabecera general es independiente de la autoría por evidencia.

## Apartado 1.5: resultado de la adaptación visual

«Resultado y transferencia» presenta las tres confirmaciones existentes como filas con estado y apariencia «Confirmar / Retirar». Siguen siendo las mismas casillas nativas vinculadas al formulario: no se añadieron acciones de transferencia, firmas o validaciones. El cambio continúa formando parte del borrador y se conserva al guardarlo.

Los datos del diseño sin equivalencia confirmada son:

- **ID de recepción:** no existe un campo independiente; no equivale a la casilla de confirmación actual.
- **Autor y fecha por confirmación:** las casillas solo almacenan valores booleanos. La autoría/fecha de la validación general de fase y las de cada evidencia son datos diferentes y no se reutilizan como firmas de estas casillas.

Ambos puntos aparecen como referencias pendientes sin captura. No hay cambios de API o DB ni SQL que ejecutar para este ajuste.

## Coincidencias existentes

| Etiqueta de la referencia | Dato actual |
| --- | --- |
| ID de alerta | Título/identificador editable; no se genera automáticamente. |
| Corredor / área | Texto libre existente, no un catálogo. |
| Latitud / longitud | Coordenadas existentes; el nombre JSON histórico `altitude` significa latitud, no altura. |
| Cambio observado | Descripción existente. |
| Folios de línea base y comparación | Referencias existentes. |
| Fecha y hora de comparación / fuente | Fecha y fuente actuales del levantamiento comparativo. |
| Plataforma, modelo 3D | Selección y referencia existentes. |
| Suelo, temporada, variación, condiciones, firmas | Controles existentes; la opción «Otra» no tiene equivalencia confirmada. |
| Justificación sobre causas alternativas | Texto libre existente; no selección estructurada de causas. |
| Evidencias | Fuente, referencia, resumen y fecha existente. |
| Tres confirmaciones de resultado | Booleanos existentes; no registros individuales de firma. |

## Pendientes de definición

| Etiqueta o comportamiento del PDF | Diferencia observada / consulta para el PM |
| --- | --- |
| Clasificación / uso oficial | La cabecera es un marcador del diseño. ¿Cuál es el texto aprobado? |
| ID generado por el sistema | Actualmente editable. ¿La generación automática forma parte del alcance? |
| Detección | No hay fecha independiente con este nombre. ¿Es distinta de la fecha del levantamiento comparativo? |
| Catálogo de corredores | Actualmente texto libre. ¿Existe una fuente oficial de opciones? |
| Coordenada MGRS | No tiene control actual equivalente. Solicitar definición de producto. |
| Prioridad preliminar | No existe en Fase 1. No asumir que sea la prioridad de otra fase. |
| Fecha y fuente de línea base | No son valores separados en el modelo actual. ¿Son independientes de la referencia libre? |
| Piloto / operador | No hay selección equivalente. No asumir que sea el usuario conectado. |
| Altitud AGL | No equivale al campo JSON histórico `altitude`, que representa latitud. |
| Densidad (pts/m²) | No equivale a la captura actual expresada en puntos por segundo. |
| Viento (km/h) | La UI actual utiliza nudos. Confirmar la unidad que debe mostrarse antes de cambiarla. |
| Área alterada | No hay valor independiente equivalente. Solicitar definición de producto. |
| Firma «Otra» | No existe una opción actual equivalente. Solicitar definición de producto. |
| Causas alternativas descartadas | La referencia muestra opciones; actualmente solo hay texto libre. Confirmar si se conserva el texto. |
| Confianza del analista | No existe en Fase 1. No asumir equivalencia con prioridad o probabilidad. |
| SHA-256 | No aparece en el contrato de evidencia actual. ¿El dato se suministra desde el sistema de origen? |
| «Registró» / «Capturó» | «Registró» se incorpora en 1.4 usando la autoría existente. «Capturó» en la cabecera general sigue pendiente. No atribuir datos históricos ausentes al usuario conectado. |
| ID de recepción de VELES | No equivale a la confirmación booleana actual. Solicitar definición de producto. |
| Quién confirmó y cuándo por resultado | No existe una firma individual por cada casilla. La validación general de fase sí registra actor y fecha. |
| Guardado automático | Actualmente el guardado es explícito. Confirmar si el texto del diseño describe una función futura. |
| Exportar ficha PDF | No existe acción equivalente en esta vista. Confirmar alcance futuro. |

No se incorpora el bloqueo de Fase 2 que aparece en la referencia: contradice la navegación libre solicitada. Tampoco se copian los ejemplos de nombres, horarios, folios o «9 de 14» como datos reales.
