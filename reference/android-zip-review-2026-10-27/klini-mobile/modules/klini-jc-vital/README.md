# JC Vital V8 en Klini

Módulo Expo local para los SDK Android 2.0 e iOS entregados por el usuario (2026-06-04). No requiere instalar paquetes JavaScript adicionales. El plugin `plugins/withJcVital.cjs` declara los permisos y el autolinking registra `KliniJCVital` en ambas plataformas.

## Uso

En el perfil general del titular: Archivo → Parámetros corporales → Dispositivos vinculados → JC Vital V8. Buscar pide permiso Bluetooth por acción explícita. Seleccionar un equipo encontrado valida los servicios FFF0/FFF6/FFF7; la interfaz indica conectado solo después de confirmar las notificaciones. La consulta y el guardado del vínculo se realizan automáticamente. No hay botones Guardar vínculo ni Consultar registros. Al abrir el equipo se muestran los parámetros disponibles con filas uniformes y Sin lectura cuando no se han recibido datos.

El nombre descubierto aparece bajo cada parámetro. Las lecturas del brazalete reemplazan temporalmente solo las filas correspondientes en Todos sin filtros. Sueño muestra el último intervalo recibido, nunca una duración nocturna inventada; Pasos conserva el total del día del registro. La fecha del brazalete se conserva separada de la recepción. Se elige el registro más reciente entre los recibidos, incluyendo sus segundos; la primera consulta puede ser parcial y no garantiza el historial completo.

La versión 20 conserva en memoria hasta 1.000 mediciones fechadas únicas, ordenadas de más reciente a más antigua. La identidad combina equipo, parámetro y fecha/hora real de medición: volver a recibir el mismo dato no crea un registro nuevo ni actualiza artificialmente su recepción. Los totales de pasos del mismo equipo y día se reemplazan, no se suman. Este historial temporal no añade persistencia clínica.

Las consultas de lectura piden batería, frecuencia cardiaca automática, pasos, sueño, oxigenación y temperatura. El historial de frecuencia cardiaca automática usa GetSingleHRDataWithMode/GetStaticHRWithMode, opcode 0x55; el fabricante lo distingue del historial continuo de ejercicio 0x54. Oxigenación automática usa 0x66 y temperatura 0x62. No se inicia una medición inmediata ni se inventa una lectura si el firmware no tiene registros. Peso, presión arterial y glucosa no se derivan del SDK.

## Conexión y sesión

La sesión del titular se mantiene por encima de la navegación mediante JcVitalProvider. Cerrar Parámetros o el pop-up no desconecta el brazalete. Antes de reanudar una conexión, espera la hidratación del store y valida el vínculo del titular y su preferencia autoConnect. La reconexión se limita al UUID iOS o MAC Android guardado; un nombre parecido o un periférico restaurado por el sistema no autoriza otro equipo. Los perfiles secundarios no reciben las lecturas del titular como propias.

Una pérdida real de enlace activa reintentos con el mismo equipo autorizado. La aceptación de resumeConnection significa que se registró la solicitud; Conectado requiere de nuevo el canal de notificaciones listo. Desconectar brazalete cancela los reintentos y guarda autoConnect=false, sin eliminar el vínculo. Volver a conectar es una acción explícita; desvincular elimina la asociación. Cambiar de titular, cerrar sesión o restablecer la sesión cancela el controlador anterior.

Pasar a segundo plano conserva el enlace BLE y cancela las consultas largas o cambios de configuración pendientes. La recepción y actualización de lecturas se realizan en primer plano. En iPhone se declara bluetooth-central y los periféricos restaurados permanecen pendientes de validación por la sesión del titular. Un cierre forzado requiere volver a abrir Klini; esta integración no garantiza conexión permanente si iOS termina la app, se apaga Bluetooth o el equipo queda fuera de alcance. En Android se conserva GATT mientras vive el proceso; no hay servicio en primer plano ni garantía de supervivencia tras terminar el proceso.

En primer plano, Klini consulta los registros cada 60 segundos y vuelve a consultarlos después de confirmar un cambio de frecuencia. Este sondeo es independiente del intervalo de medición del firmware. En segundo plano no se hacen lecturas de datos, no se programan despertares JavaScript y no se promete ejecución periódica de la app.

En iOS, una categoría que no responde después de confirmar la escritura ya no interrumpe el resto de la tanda: se intentan las seis consultas y al final se informa el resultado parcial, conservando los datos recibidos. Android ya enviaba las seis consultas según sus ACK GATT, sin depender de que frecuencia cardiaca devolviera una lectura. Las órdenes de historial siguen en modo 0, documentado por el fabricante como lectura desde los datos más recientes. Modo 2 está documentado como continuación de solo lectura, pero no se incorpora en esta actualización. Tampoco se agregan filtros de fecha inicial: el fabricante exige una fecha que coincida exactamente con un registro del equipo.

Las mediciones, batería, ajustes consultados y estado de conexión permanecen en memoria. No se guardan como registros clínicos ni se envían a servidores, IA o Apple Salud. El store conserva únicamente identificador, nombre, tipo, proveedor, fecha de vinculación y preferencia de reconexión, mediante su cola por perfil. Una asociación guardada no prueba que el equipo esté conectado.

## Frecuencia de registros

El botón Frecuencia de registros consulta la configuración del brazalete. El usuario puede aplicar una frecuencia de 5, 15, 30 o 60 minutos a frecuencia cardiaca, oxigenación y temperatura. Son opciones del producto, no límites mínimos o máximos de firmware acreditados por el SDK. Pasos y sueño siguen el funcionamiento automático del firmware y no reciben este intervalo.

Las opciones permiten elegir un borrador mientras se consulta la frecuencia actual. La consulta de solo lectura puede cancelarse al volver o cerrar, sin desconectar BLE ni cancelar las lecturas de historial. La capa JavaScript limita la consulta completa a 50 segundos y la aplicación del ajuste a 100 segundos; al cancelar o vencer el plazo solicita cancelRecordingSettings y descarta resultados tardíos de esa operación. La escritura GATT que ya salió conserva su propia confirmación y su dueño original.

Si falla únicamente la consulta inicial, se permite aplicar una elección explícita: no se presenta como frecuencia actual hasta comprobarla en el equipo. Si falla una escritura, puede haber cambios parciales; se descarta el valor actual anterior y se exige volver a consultar antes de un nuevo intento explícito. En todos los casos la confirmación final de las tres categorías es obligatoria.

El ajuste usa únicamente las órdenes documentadas 0x2A/0x2B: modo 2 (por intervalo), de 00:00 a 23:59 y los siete días (weekMask 127). Las tres categorías se configuran de forma secuencial. Después de cada ACK se consulta la categoría correspondiente; solo se confirma el resultado cuando las tres lecturas coinciden en modo, minutos, horario y días. El ACK del setter por sí solo no acredita un ajuste. Esta frecuencia modifica la programación automática del equipo; no es únicamente un temporizador de consulta de Klini.

La operación no es atómica. Si falla una categoría, las anteriores pueden haber cambiado: se informa que el ajuste no está confirmado y debe consultarse de nuevo. Un error o tiempo de espera de respuesta no desconecta un enlace sano. Una escritura GATT sin confirmación de transporte tiene su propio límite y recupera el canal antes de aceptar otra escritura; un ACK tardío conserva el dueño de la operación original. El cambio programa las próximas mediciones automáticas del firmware; no ordena una medición inmediata.

No se incluyen firmware, DFU, ECG, calibración, borrado, sincronización del reloj ni órdenes para iniciar sensores. Cambiar esta frecuencia no acredita exactitud clínica, disponibilidad de todos los sensores ni registro efectivo de una medición: la lectura recibida del dispositivo sigue siendo necesaria.

## Compilación y prueba física

Expo Go no incluye este módulo y no puede vincular el equipo. Las compilaciones nativas anteriores pueden carecer de las nuevas funciones de reconexión o intervalos; la interfaz pide actualizar en ese caso. La biblioteca iOS suministrada tiene únicamente arm64 para iPhone físico, sin variante Simulator. Su enlace es condicional a `iphoneos`; el Simulator devuelve no disponible. Se necesita una nueva compilación EAS para instalar los cambios nativos en el iPhone registrado. No basta recargar JavaScript.

Validación de esta actualización: compilación aislada `:klini-jc-vital:compileDebugKotlin` aprobada con Expo 58/RN 0.88.1/API 37; 12 pruebas puras de decodificación y transacciones aprobadas, sin ejecutar el SDK del fabricante ni BLE. Cubren límites de paquetes, BCD, intervalo LE16, identidad de categoría, ACK tardío, cancelación, tiempos de espera y confirmación de las tres configuraciones. Las comprobaciones estáticas de iOS no sustituyen la compilación Xcode ni la prueba física de continuidad e intervalos.

Antecedentes: el build 15 ajustó la detección al ejemplo del fabricante, con búsqueda en primer plano sin exigir FFF0 en el anuncio y recuperación de periféricos del sistema que ya exponen FFF0. Se muestran candidatos JCV8/JCVITAL o con servicio anunciado, con selección manual y validación GATT. Un periférico recuperado tiene señal desconocida y no se presenta como conectado a Klini. La búsqueda efectiva dura 15 segundos y se cancela en segundo plano; la preparación inicial de Bluetooth puede durar hasta 30 segundos. El usuario confirmó conexión física y recepción de pasos, último intervalo de sueño, oxigenación y temperatura.

La presentación 16 incorporó los cuatro renglones siempre visibles y retiró Guardar vínculo/Consultar registros. La versión 19 añadió la sesión global, reconexión por identidad autorizada y configuración comprobada del intervalo. La versión 20 conserva ese diseño, permite cancelar la consulta de ajustes, evita que una categoría sin respuesta bloquee las restantes y añade sondeo en primer plano e historial temporal sin duplicados. La confirmación física de versiones anteriores no acredita todavía estos cambios.

Archivos de procedencia y hashes: `android/libs/NOTICE.md` e `ios/vendor/NOTICE.md`. Los SDK ZIP, aplicaciones demo del fabricante, auditorías y proyectos nativos generados de comprobación quedan fuera del paquete EAS.
