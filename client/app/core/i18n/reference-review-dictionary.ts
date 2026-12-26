// Read-only inventory of labels from the supplied mockup, not a data contract.
export const es = {
  heading: 'Pendientes de definición',
  intro:
    'Referencias del diseño para revisar con el PM. No se capturan ni se guardan y no impiden guardar o validar los datos actuales.',
  expand: 'Ver {count} puntos del diseño por confirmar',
  status: 'Por confirmar con el PM',
  items: [
    { label: 'Clasificación / uso oficial', note: 'Texto de cabecera pendiente de aprobación.' },
    { label: 'ID generado por el sistema', note: 'El identificador actual es editable.' },
    { label: 'Detección', note: 'No hay una fecha independiente con este nombre.' },
    { label: 'Catálogo de corredores', note: 'El área actual se escribe como texto libre.' },
    { label: 'Coordenada MGRS', note: 'Sin equivalencia confirmada en el formulario actual.' },
    { label: 'Prioridad preliminar', note: 'Sin equivalencia confirmada en esta fase.' },
    {
      label: 'Fecha y fuente de línea base',
      note: 'No existen como valores separados de su referencia.',
    },
    { label: 'Piloto / operador', note: 'No se asume que sea el usuario conectado.' },
    { label: 'Altitud AGL', note: 'El nombre histórico altitude representa latitud, no altura.' },
    { label: 'Densidad (pts/m²)', note: 'No equivale al valor existente de puntos por segundo.' },
    { label: 'Viento (km/h)', note: 'El valor actual está expresado en nudos.' },
    { label: 'Área alterada', note: 'Sin equivalencia confirmada en el formulario actual.' },
    { label: 'Firma «Otra»', note: 'Opción sin equivalencia confirmada en el catálogo actual.' },
    {
      label: 'Causas alternativas descartadas',
      note: 'Actualmente se documentan mediante texto libre.',
    },
    { label: 'Confianza del analista', note: 'Sin equivalencia confirmada en esta fase.' },
    { label: 'SHA-256', note: 'No forma parte de los datos actuales de la evidencia.' },
    {
      label: '«Capturó» en la cabecera',
      note: 'Pendiente de definición. La autoría por evidencia ya se muestra en 1.4 cuando está disponible.',
    },
    { label: 'ID de recepción de VELES', note: 'No equivale a la confirmación actual.' },
    {
      label: 'Quién confirmó y cuándo',
      note: 'La validación de fase tiene autor y fecha; las casillas no tienen firma individual.',
    },
    { label: 'Guardado automático', note: 'El guardado actual es explícito.' },
    { label: 'Exportar ficha PDF', note: 'Acción sin equivalente en esta vista.' },
  ],
};

export const en: typeof es = {
  heading: 'Pending definition',
  intro:
    'Design references to review with the PM. These items are not collected or saved and do not prevent saving or validating the current data.',
  expand: 'View {count} design items to confirm',
  status: 'To confirm with the PM',
  items: [
    { label: 'Classification / official use', note: 'Header wording awaiting approval.' },
    { label: 'System-generated ID', note: 'The current identifier is editable.' },
    { label: 'Detection', note: 'There is no separate date with this name.' },
    { label: 'Corridor catalog', note: 'The current area is entered as free text.' },
    { label: 'MGRS coordinate', note: 'No confirmed equivalent in the current form.' },
    { label: 'Preliminary priority', note: 'No confirmed equivalent in this phase.' },
    {
      label: 'Baseline date and source',
      note: 'These do not exist as separate values from the reference.',
    },
    { label: 'Pilot / operator', note: 'This is not assumed to be the signed-in user.' },
    { label: 'AGL altitude', note: 'The legacy name altitude represents latitude, not height.' },
    {
      label: 'Density (pts/m²)',
      note: 'This is not equivalent to the existing points-per-second value.',
    },
    { label: 'Wind (km/h)', note: 'The current value is expressed in knots.' },
    { label: 'Altered area', note: 'No confirmed equivalent in the current form.' },
    {
      label: '“Other” signature',
      note: 'Option without a confirmed equivalent in the current catalog.',
    },
    { label: 'Ruled-out alternative causes', note: 'These are currently documented as free text.' },
    { label: 'Analyst confidence', note: 'No confirmed equivalent in this phase.' },
    { label: 'SHA-256', note: 'This is not part of the current evidence data.' },
    {
      label: '“Captured by” in the header',
      note: 'Pending definition. Per-evidence authorship is already shown in 1.4 when available.',
    },
    { label: 'VELES receipt ID', note: 'This is not equivalent to the current confirmation.' },
    {
      label: 'Who confirmed and when',
      note: 'Phase validation has an author and date; individual checkboxes do not.',
    },
    { label: 'Automatic saving', note: 'Saving is currently explicit.' },
    { label: 'Export PDF sheet', note: 'Action without an equivalent in this view.' },
  ],
};
