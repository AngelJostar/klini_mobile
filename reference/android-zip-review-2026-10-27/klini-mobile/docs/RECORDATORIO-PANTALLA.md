# Pantalla de recordatorio de medicamento

Actualizada el 30 de noviembre de 2026 según la referencia visual del usuario: fondo azul oscuro, marca Klini, campana turquesa, hora grande, mensaje «Es hora de tomar tu [medicamento].», Tomar turquesa y Descartar gris azulado. La dosis literal y el indicador de demostración se conservan. Los nombres largos se ajustan y la pantalla permite desplazamiento interno, respetando áreas seguras y objetivos táctiles de al menos 44 puntos. El cierre X permite salir sin registrar una respuesta.

MedicationReminderView presenta datos de la ocurrencia y el estado actual; MedicationReminderScreen mantiene los handlers existentes. Tomar guarda taken; Descartar guarda skipped para esa ocurrencia, sin eliminar/desactivar la alerta, cambiar tratamiento o modificar dosis. Cerrar, Escape o Atrás no guardan una respuesta. Se mantienen la cola FIFO, la identidad por perfil/ocurrencia, el bloqueo durante guardado y el reintento tras error. No hay Modal nativo adicional, dependencia, permiso o cambio de programación de notificaciones.

La ruta existente se presenta con Klini en primer plano o al abrir un aviso válido. Esta pantalla de la app no reemplaza la presentación que iOS controla con la aplicación cerrada; las notificaciones del sistema conservan el texto genérico anterior. No se incorpora nombre/dosis a sus metadatos.

Validación:

- 34/34 pruebas existentes de medicationReminderActions y medicationReminderRuntime aprobadas.
- QA web real con AppProvider, MedicationReminderProvider y ruta, a 393×852, 320×640 y 320×400: 3/3 PASS. Hora/nombre/dosis actuales, nombre largo, pantalla completa, scroll/controles de 44 puntos, fallo de almacenamiento/reintento, Tomar/Descartar persistidos y cierre X/Escape/Atrás sin respuesta. Alerta/tratamiento intactos, cero errores JS y tráfico externo. Datos y reloj ficticios; no se emitieron notificaciones ni se tocaron datos del emulador.
- Capturas 393 y acciones 400 inspeccionadas. Evidencia test-results/reminder-screen/result.json y capturas del mismo directorio. Script tmp/verify-reminder-screen.ts. El verificador anterior se adaptó del cierre por backdrop al cierre explícito de la pantalla completa, sin repetir su recorrido entero de alta/edición.
- TypeScript y ESLint focal aprobados. La prueba de sonido/entrega y el comportamiento físico en iPhone permanecen pendientes de instalar la nueva compilación. La exportación final del proyecto la realiza el agente principal.
