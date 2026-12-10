# Transtek en Klini

## Modelo confirmado y teléfono de prueba — 2 de diciembre de 2026

El usuario confirmó **Transtek SFY62** mediante una fotografía de su ficha y utilizará la báscula **únicamente en iPhone**. La ficha entregada indica conexión Bluetooth, unidades kg/lb, capacidad de 180 kg e incremento anunciado de 50 g. La [página del fabricante para SFY62](https://es.transtekmed.com/product/transtek-body-fat-scale-sfy62) coincide en el modelo, electrodos y anuncio de 50 g; esto no acredita por sí solo exactitud clínica ni compatibilidad del firmware con el SDK recibido.

SFY62 identifica el modelo objetivo; no sustituye el ID Bluetooth descubierto ni autoriza vincular otro dispositivo. La recepción de Peso estable y la lista de composición corporal disponibles para esta unidad siguen pendientes de confirmar con el SDK corregido y una prueba física. No se atribuyen a SFY62 todos los parámetros descritos genéricamente en el manual.

## Estado actual: conexión física bloqueada

El módulo y el flujo de Peso están preparados, pero las operaciones físicas se bloquean antes de inicializar el SDK suministrado. Ambas plataformas devuelven `supported=false` y `SDK_REQUIRES_UPDATE` con el motivo: «La conexión Transtek requiere una versión corregida del SDK del fabricante.» No hay opción de usuario o variable de entorno que omita este bloqueo.

La revisión estática confirmó dos problemas del proveedor:

- iOS: `LSDeviceInfo.toString` incluye `password`; las confirmaciones de vinculación y registros normales pasan por `printNormalEvent` hasta un `NSLog` incondicional. Desactivar `saveDebugMessage` elimina la captura de archivos, no esa salida.
- Android: el logger público se puede desactivar, pero el parser de protocolos A6 imprime bytes decodificados de autenticación y mediciones con `System.out`, fuera de ese control.

No se ejecutó el SDK con un dispositivo, ni se utilizaron contraseñas o mediciones reales en estas comprobaciones. No se modificaron binarios del fabricante, ni se añadieron interceptores, swizzles o accesos privados para ocultar sus registros. Evidencia reproducible en `test-results/transtek-ios-native/` y `test-results/transtek-native-android/`.

También se revisaron las versiones anteriores suministradas Android 2.4.3-build30 e iOS 2.3.4-build1: conservan las mismas rutas de registro de autenticación/contraseña. El paquete incluye otras versiones antiguas y fuentes de un demo Android API27; estas últimas también registran payloads y no constituyen una sustitución compatible y corregida. No se intentó un port independiente ni se presentaron versiones antiguas no auditadas como seguras.

Para habilitar la conexión se necesita un SDK corregido o un control público del fabricante que suprima efectivamente estos registros. Con SFY62 ya identificado, falta confirmar su compatibilidad de protocolo/firmware, compilar Klini para iPhone y probar la vinculación/medición física. La compilación Kotlin aislada está aprobada; Swift/Objective-C aún requieren Xcode. Expo Go permite revisar las pantallas y no contiene este módulo nativo.

## Integración preparada

Archivo → Parámetros corporales → Dispositivos vinculados contiene Transtek, junto al brazalete y Apple Salud. Peso conserva el diseño compartido, añade la fuente Transtek por ID exacto y muestra hasta dos decimales de la lectura nativa. Los ejemplos de «Báscula inteligente» siguen siendo registros anteriores, sin convertirse en conexiones reales.

La sesión de la báscula es independiente de JC Vital. Las preferencias `autoConnect` son exclusivas por proveedor, de modo que no se apaga el brazalete al seleccionar una báscula. La asociación pública mantiene el esquema anterior y se guarda con el escritor FIFO por perfil; las credenciales nunca se guardan en AppState o AsyncStorage.

El puente distingue la conexión GATT de la confirmación de protocolo del SDK. Una báscula dormida puede seguir vinculada y aparecer En espera; no se promete un enlace físico permanente. La selección de usuario, código o confirmación de vinculación requiere una solicitud real con nonce del SDK. No se selecciona automáticamente el usuario 1 ni se copian los datos demográficos ficticios del demo. Los procedimientos que requieren información adicional aún no implementada se rechazan explícitamente.

Las credenciales privadas tienen restauración por campos permitidos: Keychain de este dispositivo en iOS y AES-GCM con Android Keystore en Android. Solo se carga el vínculo de propietario/dispositivo autorizado después de hidratar el store. Desvincular guarda primero la eliminación pública; después retira la credencial local. No se borran mediciones del equipo ni se ejecuta un restablecimiento de fábrica.

## Pesos y fechas

`LSScaleWeight.weight` ya está en kilogramos; la bandera de unidad indica presentación del equipo y no causa una segunda conversión. `isRealtimeData=true` es una vista previa y no un registro final. Solo el peso estable se incorpora al último valor y al historial temporal, filtrando propietario, dispositivo y usuario de la báscula.

El SDK entrega `utc` en segundos Unix. Una fecha válida se convierte al calendario local; cero o un valor inválido permanecen sin fecha. Nunca se usa la recepción como fecha de medición. El historial en memoria conserva hasta 1000 lecturas fechadas por identidad real y deduplica lotes repetidos. Lecturas iguales con horas distintas permanecen separadas.

Mientras una operación confirma el usuario nativo, se pueden retener hasta 64 DTO públicos saneados sin mostrarlos. Solo se publican los del usuario confirmado por el resultado de vinculación o snapshot; un evento de estado no cambia esa autorización. La cola nativa de segundo plano también es temporal, limitada y exclusiva de propietario/dispositivo/usuario; se entrega únicamente tras `resume` explícito desde JavaScript activo. No se despierta JavaScript para recibir pesos ni se envían muestras a servidores, IA o Apple Salud.

## Alcance

Esta fase prepara únicamente Peso. El manual también describe impedancia y parámetros de composición corporal, algunos calculados con una biblioteca BIA separada y datos de perfil. No se añadieron cálculos de grasa, músculo, agua, metabolismo, ECG ni parámetros que el modelo no haya acreditado. Tampoco hay actualizaciones de firmware, comandos de calibración, Wi-Fi, servicios remotos o mediciones artificiales.

Versiones, procedencia y hashes de los binarios originales se conservan en `android/libs/NOTICE.md` e `ios/vendor/NOTICE.md`. El ZIP completo, demos, archivos de firma y auditorías quedan fuera de cualquier paquete de aplicación.
