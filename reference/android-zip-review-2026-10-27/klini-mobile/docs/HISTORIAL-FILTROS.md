# Filtros del historial

La ventana de filtros usa tres filas: Fecha, Especialidad e Institución u hospital. Cada fila abre su propio paso dentro del mismo popup; no inserta campos o listas en el historial ni agrega otro Modal nativo. ArchiveScreen monta HistoryFiltersPopup como hermano del panel y desactiva la interacción y accesibilidad del fondo mientras está abierto.

Especialidades e instituciones provienen de los registros guardados del perfil activo. La búsqueda ignora mayúsculas y acentos, conserva las etiquetas originales para la coincidencia exacta de filtros y permite Todas/Cualquiera. Las listas están virtualizadas. Los nombres de las referencias visuales no se agregan al catálogo clínico.

Fecha presenta Desde/Hasta y tres ruedas de día, mes y año. Abrir el paso y tocar Listo sin elegir conserva los límites vacíos. Tocar Desde/Hasta adopta la fecha mostrada; tocar una opción de la rueda también la selecciona. Cambiar mes/año ajusta el día al último válido, incluidos los años bisiestos. Quitar fechas limpia ambos límites del borrador. Listo valida el orden y conserva el rango en el borrador principal; Aplicar filtros lo confirma para la vista. Los extremos son inclusivos y siguen usando HistoryFilters/filterDateToISO/matchesHistoryFilters sin cambiar el estado persistido.

X, fondo o Escape en Filtros cancelan el borrador completo. Volver/fondo/Escape dentro de una selección regresan a Filtros; el borrador de fechas sin confirmar se descarta. Limpiar solo limpia el borrador: requiere Aplicar filtros. El teclado web tiene tres controles ajustables para las ruedas, con flechas arriba/abajo, sin recorrer cada año con Tab. En nativo se exponen acciones accesibles de incremento y decremento. La confirmación y el cambio de límite se bloquean brevemente mientras la rueda termina de moverse; una selección explícita interrumpe el movimiento y libera el control.

Referencia realizada con la habilidad Runway a partir de la imagen adjunta por el usuario: tarea `f82cd189-d164-47e5-9817-2babb4232fe5`. Se implementa con componentes React Native reales; la imagen generada no forma parte de la interfaz.

## Validación del 30 de noviembre de 2026

- TypeScript: `npm run typecheck`, sin errores.
- Lint focal: `npx expo lint --no-cache src/components/HistoryFiltersPopup.tsx src/components/HistoryFilterDateWheel.tsx scripts/verify-history.ts`, sin errores ni avisos.
- Dominio existente: `node --import tsx --test tests/history.test.ts`, 3/3.
- Interfaz: `node --import tsx tmp/verify-history-filters-simple.ts`, 3/3 en 393×852, 320×640 y 320×400. Comprueba cancelación, geometría del fondo, búsqueda, ausencia de coincidencias, fechas abiertas, rango inverso, combinación y limpieza explícita, ruedas por clic/desplazamiento/teclado, bisiestos y gesto en el límite. Usa un perfil ficticio aislado, comprueba almacenamiento intacto y bloquea cualquier solicitud externa. Resultado y capturas: `test-results/history-filters-simple/`.
- `scripts/verify-history.ts` y `tmp/verify-history-redesign.ts` se adaptaron al selector de fecha y a las opciones reales. No se volvió a ejecutar su recorrido completo de creación y uso compartido en este cambio; el nuevo verificador focal cubre el flujo de filtros.

La validación automatizada anterior corresponde a Chrome con React Native Web. No acredita VoiceOver físico ni la inercia de las ruedas en un iPhone real. Las comprobaciones nativas adicionales realizadas por la sesión principal se registran en docs/VALIDACION.md.
