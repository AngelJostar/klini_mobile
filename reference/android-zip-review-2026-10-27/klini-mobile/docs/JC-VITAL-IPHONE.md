# JC Vital V8 en iPhone

Expo Go permite probar las pantallas de Klini, pero no contiene el módulo nativo del SDK JC Vital. La conexión Bluetooth requiere instalar una compilación de la aplicación Klini que incluya ese módulo.

## Instalación actualizada el 5 de diciembre de 2026

Build 26, perfil `standalone`, distribución interna para iPhone físico, bundle `mx.klini.review`:

https://expo.dev/accounts/guillermogherzigs-team/projects/klini/builds/7f2d1081-1185-4c84-bb60-bde0b2e4c464

La compilación terminó correctamente el 5 de diciembre de 2026 a las 18:02:43, hora de Ciudad de México. Usa la misma firma, perfil de aprovisionamiento y dispositivo de la versión23, sin modificar credenciales o facturación. Su resultado y la inspección del instalador se registran en `docs/VALIDACION.md`. Una compilación terminada no acredita continuidad Bluetooth ni aplicación de intervalos en el brazalete físico.

La versión26 incorpora la tarjeta de seguro con logotipos Klini/aseguradora, franja curva turquesa y datos reales de la póliza; la demo identifica AXA como ejemplo. Red médica usa Médicos/Hospitales, lista/mapa, búsquedas y filtros independientes, fotos circulares de médicos y logotipos locales de hospitales en lista/mapa/ficha. También incluye el directorio compacto con retratos circulares, selector de ciudad y WebView nativo, las pantallas de servicios integrales, parámetros personales/hospitalarios y accesos del perfil médico. El acceso independiente Dispositivos médicos de Tu espacio se retiró; los equipos siguen en Parámetros corporales. Se abre como Klini desde su icono, sin Expo Go, servidor de desarrollo ni red local compartida. Las calles del mapa requieren internet. El código de JC Vital conserva las correcciones20; Transtek mantiene su bloqueo hasta disponer del SDK corregido del fabricante.

QR y guía breve: `artifacts/iphone-installable26-20261205/`. El iPhone debe ser el ya registrado en el perfil de instalación interna. Abre el enlace en Safari y pulsa Install/Instalar para actualizar Klini; no borres la aplicación anterior si deseas conservar sus registros locales.

Esta actualización conserva las mejoras de detección y las pantallas homologadas18. Corrige la desconexión que provocaba salir de Parámetros o llevar Klini a segundo plano. Ante pérdida de señal, intenta reconectar al mismo equipo vinculado, sin obligar a buscarlo otra vez. Una consulta sin respuesta ya no desconecta por sí sola un enlace sano.

La ventana conectada conserva las cuatro filas (Pasos, Sueño, Oxigenación, Temperatura), Sin lectura cuando falta un dato y consulta/guardado del vínculo automáticos. Agrega **Frecuencia de registros** para elegir cada **5, 15, 30 o 60 minutos**. El ajuste programa frecuencia cardiaca, oxigenación y temperatura, todo el día y todos los días. Pasos y sueño se registran según el firmware. Solo se confirma la frecuencia después de leer y comprobar los tres ajustes reales del brazalete.

La versión 20 permite elegir una frecuencia mientras consulta el ajuste actual y volver/cerrar durante esa consulta sin desconectar. Si falla la consulta inicial, se puede aplicar explícitamente el intervalo elegido; una escritura incompleta exige volver a consultar antes de reintentar. La ventana distingue Consultando de Confirmando y deja de esperar al vencer el plazo.

También corrige las consultas que no llegaban a oxigenación y temperatura cuando otra categoría no respondía. En primer plano actualiza los datos recibidos periódicamente y tras confirmar un ajuste; el historial conserva las distintas mediciones de la sesión sin duplicar las devueltas otra vez. Valores iguales con horas distintas siguen siendo registros diferentes. La hora es la de la medición del brazalete; programar un intervalo no crea una lectura inmediata.

## Prueba del equipo

La versión18 homologa las diez pantallas de parámetros con ese diseño y selector. En **Archivo → Parámetros corporales**, abre cualquier parámetro y toca el botón bajo su lectura para elegir una fuente compatible. Cada parámetro guarda su elección de forma independiente por perfil. Los equipos que aparecen únicamente en ejemplos del historial se identifican como ejemplos o registros guardados; no se presentan como conexiones reales. Peso, presión arterial y glucosa mantienen sus fuentes manuales o guardadas; JC Vital se ofrece solo para los cinco parámetros que el SDK ya consulta. Los filtros generales siguen permitiendo buscar otros orígenes guardados sin cambiar las fuentes seleccionadas.

Después de vincular el equipo, abre cualquier parámetro compatible y toca el botón centrado bajo la lectura para elegir el JC concreto. El equipo elegido muestra Sin lectura si todavía no ha devuelto ese parámetro; no usa valores de otro dispositivo. Los registros anteriores conservan su origen. Las muestras nativas siguen siendo temporales; Agregar registro permite guardar una captura Manual.

1. Abre el enlace de instalación en Safari del iPhone registrado e instala o actualiza Klini.
2. Abre la aplicación **Klini** desde el iPhone. El QR anterior de Expo Go sigue abriendo Expo Go y no cambia sus módulos nativos.
3. Ten el brazalete cargado y cerca del teléfono, con Bluetooth activado. Si otra aplicación lo mantiene conectado, desconéctalo de ella antes de buscarlo desde Klini.
4. En el perfil titular, abre **Archivo → Parámetros corporales → Dispositivos vinculados → JC Vital V8**.
5. Autoriza Bluetooth cuando iOS lo solicite, busca el equipo y selecciona el brazalete real de la lista.
6. Después de confirmar la conexión, los registros existentes se consultan automáticamente y el vínculo se conserva. Las cuatro filas permanecen visibles aunque falten datos; las lecturas siguen siendo temporales en la pantalla. No es necesario pulsar Guardar vínculo o Consultar registros.
7. Abre **Frecuencia de registros** y elige un intervalo; puedes seleccionarlo mientras se consulta el ajuste actual. Pulsa **Aplicar frecuencia** cuando el canal quede libre y espera la confirmación. Si falla la consulta inicial, puedes reintentar o aplicar tu elección. Si falla la escritura o el equipo no confirma las tres categorías, vuelve a consultar antes de reintentar: algunas podrían haber cambiado.
8. Cierra Parámetros, vuelve a abrirlo y lleva Klini a segundo plano. Con el equipo cerca, la sesión debe conservarse; después de una pérdida real de señal mostrará Reconectando hasta recuperar el mismo equipo. **Desconectar brazalete** detiene los intentos y conserva la asociación.
9. Para comprobar los registros, mantén Klini activa, selecciona el mismo JC Vital como fuente del parámetro y espera que el equipo genere y devuelva una nueva medición. El historial debe añadir su hora real, aunque el valor sea igual al anterior. Al regresar del segundo plano se consulta de nuevo. El historial de la sesión es temporal y no acredita que el firmware esté midiendo si no ha devuelto datos.

La integración consulta batería, frecuencia cardiaca, pasos, último intervalo de sueño, oxigenación y temperatura si el dispositivo devuelve esos datos. No inicia una medición instantánea, no actualiza firmware y no completa valores ausentes. El nuevo intervalo modifica únicamente la programación automática documentada. La biblioteca del proveedor es para iPhone arm64, no para iOS Simulator.

La continuidad depende de batería, Bluetooth y alcance. Si fuerzas el cierre de Klini, esta integración requiere volver a abrirla para reanudar. Los registros y ajustes consultados permanecen temporales en el teléfono, sin enviarse a servidores, IA o Apple Salud; la programación aplicada se conserva en el brazalete.

Guía técnica y procedencia del SDK: `modules/klini-jc-vital/README.md`.
