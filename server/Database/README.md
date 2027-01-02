# Base de datos PostgreSQL

## Actualizar una base existente antes del despliegue

Para una instalación nueva use [el esquema completo](#instalación-completa). En una base existente con administración de usuarios instalada, confirme destino y respaldo recuperable. Ensaye los tres pasos en una copia con el DBA. Ejecútelos desde la raíz con el servicio administrativo de libpq ya seleccionado y deténgase ante el primer error. La aplicación y el pipeline de despliegue no ejecutan migraciones sobre la base del servidor.

1. Aplique el [parche de permisos DB-06](#permisos-de-catálogos-db-06) y haga la comprobación de rol indicada abajo.
2. Ejecute primero el inventario de [pares de coordenadas](../../docs/runbooks/incident-coordinate-pair.sql). Si encuentra pares parciales, el script aborta. Acuerde la corrección de cada caso con el custodio del dato. No complete coordenadas con ceros.
3. Ejecute [el cambio de fechas y magnitudes](../../docs/runbooks/incident-event-time.sql) en una ventana de mantenimiento. Añade una zona opcional por fase y elimina la escala fija de las doce mediciones decimales de las fases 1, 2 y 4. Si ya aplicó la versión que modificaba solo tres columnas, vuelva a ejecutar el script actualizado. El cambio evita redondeos nuevos. Los decimales ya perdidos requieren cotejo con la fuente original. Las operaciones de tabla requieren bloqueos. El límite de espera por bloqueo es de cinco segundos.

```sh
psql -X -v ON_ERROR_STOP=1 -f docs/runbooks/catalog-option-lock-fix.sql &&
psql -X -v ON_ERROR_STOP=1 -f docs/runbooks/incident-coordinate-pair.sql &&
psql -X -v ON_ERROR_STOP=1 -f docs/runbooks/incident-event-time.sql
```

Cada script confirma su propia transacción. En el último resultado, `unresolved` cuenta horas originales sin instante y `normalized_without_zone` cuenta horas locales con instante previo sin zona documentada. Conserve los originales y solicite la zona al responsable del sitio. La API mantiene el instante existente si la hora y la zona no se editan. La migración no puede recuperar decimales redondeados en el pasado.

Después de actualizar, compruebe que `GET /api/health` devuelve `200` y que se pueden guardar y recargar las cuatro fases, incluidos los valores positivos inferiores a 0.0005. El código `incident_schema_unavailable` requiere revisar la conexión principal, la función de catálogos, las columnas de zona, los permisos de lectura y actualización y los tipos de las doce mediciones. La restricción de pares se verifica por separado. Antes de volver a una API anterior, confirme la compatibilidad con los datos nuevos. Evite eliminar columnas o redondear valores para revertir la aplicación.

## Diagnóstico de Incidencias antes y después de los parches

Para investigar un `503 incident_schema_unavailable`, seleccione el servicio de libpq del usuario de incidencias de la API. Use una conexión con [TLS verificado](../../docs/runbooks/postgresql-remoto-tls-identidad.md) en bases remotas. Ejecute en una sesión nueva la [consulta de solo lectura](../../docs/runbooks/incident-release-check.sql).

```sh
psql -X -w -v ON_ERROR_STOP=1 -f docs/runbooks/incident-release-check.sql
```

| Control | Resultado esperado | Qué revisar si difiere |
|---|---|---|
| `catalog_lock` | `t`, `t`, `0` | Función instalada, ejecución permitida y cero tablas de catálogos editables por el usuario de la API. Ver DB-06. |
| `coordinate_errors` | `0`, `0` | Pares incompletos y datos fuera de rango. Resolver con el responsable antes de aplicar el cambio. |
| `coordinate_constraint` | Restricción validada que exige ambas coordenadas nulas o ambas presentes y dentro de rango | Comparar la definición con [el parche](../../docs/runbooks/incident-coordinate-pair.sql). Cero errores en los datos actuales no demuestra que la regla esté instalada. |
| `event_time_zones` | `2` | Lectura y actualización de las columnas de zona en las fases 1 y 3. |
| `numeric_columns` | `12` | Tipo `numeric` sin escala fija en las fases 1, 2 y 4. |

El resultado incluye metadatos y recuentos. El inventario de coordenadas lee la tabla de incidencias y puede tardar en bases grandes. Si una consulta supera 30 segundos o falla, el diagnóstico está incompleto. Repítalo en una ventana adecuada. La salida de `psql` confirma que se ejecutaron las consultas. Compruebe cada resultado y complete las verificaciones de la API y de permisos descritas aquí.

## Permisos de catálogos DB-06

Antes de publicar la API que llama a `app.lock_catalog_option`, aplique
[catalog-option-lock-fix.sql](../../docs/runbooks/catalog-option-lock-fix.sql)
en la base principal de incidencias. El parche es transaccional y repetible.
Conserva los datos y las semillas actuales. Una instalación nueva ya incluye
este cambio en `apply.sql`.

1. Confirme la base de destino y el respaldo. Use una sesión dedicada de administración
   de PostgreSQL. El parche se probó con un administrador de clúster en PostgreSQL 17.6.
   Se necesita crear y transferir la función a un rol aislado sin miembros ni permiso
   de creación en el esquema. La cuenta de ejecución de la API carece de esas facultades.
2. Desde la raíz, con la conexión administrativa ya configurada en un servicio de
   libpq y TLS verificado para conexiones remotas, ejecute el archivo. También
   puede ejecutar su contenido completo en una sesión nueva de su cliente SQL.

   ```sh
   psql -X -v ON_ERROR_STOP=1 -f docs/runbooks/catalog-option-lock-fix.sql
   ```

3. Compruebe el resultado con el mismo usuario de conexión que emplea la API.
   Verifique que la primera consulta devuelva una fila y la segunda, cero.

   ```sql
   BEGIN;
   SELECT code FROM app.lock_catalog_option('soils', 'andosol', 'indications');
   SELECT count(*) AS tablas_editables
   FROM pg_catalog.pg_partition_tree('app.catalog_options') AS t
   WHERE pg_catalog.has_any_column_privilege(current_user, t.relid, 'UPDATE,INSERT')
      OR pg_catalog.has_table_privilege(current_user, t.relid, 'DELETE,TRUNCATE');
   ROLLBACK;
   ```

4. Complete los pasos de coordenadas y fechas antes de actualizar la API. En preproducción guarde y valide las
   cuatro fases, confirme la revisión y compruebe el historial tras volver a abrirlas.

La [consulta con bloqueo](https://www.postgresql.org/docs/17/sql-select.html)
requiere permiso de actualización en una columna. Solo el rol técnico
`gds_catalog_lock_owner` recibe `UPDATE (version)` para ese fin. No le asigne miembros.
`gds_app_runtime` recibe ejecución de la función. Si la comprobación de privilegios
falla, revise la configuración con el DBA antes de continuar.

**Reversión.** Un error durante el parche revierte la transacción al cerrar
la sesión. Si debe revertir la API tras confirmar el SQL, conserve la función
hasta retirar todas las instancias que dependan de ella. El lector anterior
puede reproducir el 503. Para volver al estado anterior de la base ensaye primero
la restauración del respaldo en un entorno aislado. El rol es común al clúster.

## Instalación completa

La base completa se entrega en un único archivo autocontenido: `apply.sql`; no
depende de otros SQL ni usa `\ir`. Desde la raíz del repositorio, ejecútelo con:

```sh
npm run db:apply
```

El wrapper lee únicamente `POSTGRES_DEPLOY_URL` de `server/.env`, permite que una
variable ya inyectada tenga precedencia y usa `util.parseEnv`; no usa `source` ni
`eval`. Entrega la conexión a `psql` mediante `PGDATABASE`, nunca en argumentos ni
logs del wrapper, e invoca `psql` con un arreglo de argumentos y `shell: false`.
Antes de iniciar `psql`, exige una URL `postgres://` o `postgresql://` con un único
`sslmode=verify-full`; modos ausentes, débiles, duplicados o ambiguos fallan sin
reproducir la cadena.
La variable de conexión runtime no se copia al proceso de despliegue. Se requiere
que `psql` esté disponible en `PATH`.

El archivo usa una sola transacción y ejecuta, en este orden, identidad, catálogos, incidencias y fases, evidencias y auditoría, soporte de importación, guardas de flujo, semillas de catálogos, roles SQL, validación de integridad y reporte de conciliación. Es repetible: las estructuras están protegidas con `IF NOT EXISTS` y las semillas usan `ON CONFLICT`.

Después de importar datos heredados, vuelva a ejecutar el mismo `apply.sql`. La última sección presenta los totales por lote y las discrepancias; salvo el resumen de lotes, los resultados de conciliación deben quedar vacíos antes del corte. No hay un segundo archivo SQL que copiar o ejecutar.

La conexión se proporciona al proceso y nunca se guarda en el repositorio. En la primera instalación use una conexión administrativa capaz de crear extensiones, esquemas, tablas, funciones, triggers y roles `NOLOGIN`; después use la conexión de despliegue propietaria de los objetos. No ejecute el archivo con la cuenta runtime. La API usa `ConnectionStrings__Postgres`; `ConnectionStrings__Catalogs` es opcional y, si se omite, los catálogos usan la conexión principal.

La API valida ambas cadenas antes de atender solicitudes. Fuera de `Development` y
`Testing` exige `Ssl Mode=VerifyFull`; cualquier entorno rechaza
`Trust Server Certificate=true`. Identity, catálogos, incidencias y auditoría usan
los `NpgsqlDataSource` compartidos que nacen de esa única validación. Cuando la
conexión de catálogos no se configura por separado, reutiliza el mismo pool.
`Development` y `Testing` permiten temporalmente otro modo y emiten una advertencia
fija que no contiene host, usuario ni cadena. Esta excepción no convierte una
sesión en segura: el servidor actual todavía no ofrece TLS y debe corregirse antes
de ejecutar la aplicación en Production/Staging.

El procedimiento completo de ensayo, importación, conciliación, corte y restauración está en [Runbook de corte](../../docs/runbooks/postgresql-cutover.md). Las pruebas estáticas del repositorio no sustituyen una instalación limpia y una segunda ejecución contra PostgreSQL aislado.
