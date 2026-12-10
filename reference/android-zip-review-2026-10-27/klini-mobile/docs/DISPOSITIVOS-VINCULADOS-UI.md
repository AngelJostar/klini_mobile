# Dispositivos vinculados: interfaz

30 de noviembre de 2026. `LinkedDevicesRow` presenta una única fila pulsable con el total al extremo derecho. `LinkedDevicesPopup` recibe los equipos del perfil y su estado de conexión en memoria; cuenta todos los vínculos, incluidos los equipos sin conexión. No deduce conexión por la existencia de un vínculo ni crea equipos ficticios.

El popup presenta nombre, tipo e indicador textual «Conectado» o «Sin conexión · Vinculado». Los equipos JC Vital permiten administrar la conexión mediante el callback del padre. El control Desvincular también delega en el padre; el componente no elimina mediciones ni escribe almacenamiento. Los tipos anillo/báscula se pueden presentar sin atribuirles una integración nativa inexistente. Apple Salud es una sección separada suministrada por el padre, y no incrementa el total de equipos físicos. El acceso «Vincular JC Vital V8» conserva la integración implementada.

La propuesta Runway `80ebf5d1-dfa5-4d0a-9c20-943091778a96` terminó correctamente y fue inspeccionada. Usa la referencia del usuario y ejemplifica dos vínculos: anillo conectado y báscula sin conexión. Es una referencia de diseño; los ejemplos solo se usan en QA, no como estados reales o semilla del producto. La interfaz está implementada con componentes React Native.

## Comprobación

- TypeScript y ESLint de componente/verificador aprobados.
- `tmp/verify-linked-devices-popup.ts`: 3/3 tamaños aprobados, 393×852, 320×640 y 320×400. Fila completa pulsable, total2 aunque la báscula esté offline, Apple Salud y vinculación JC, callback Desvincular, estado ocupado/error/vacío, nombres largos, desplazamiento con15 equipos y objetivos de44puntos.
- Foco web contenido, Tab/Shift+Tab, Escape/X/fondo y restauración al acceso original comprobados. Ocupado bloquea cierre/acciones; no hay Modal nativo adicional. Capturas393 y400 inspeccionadas.
- Datos/transportes sintéticos, sin equipos reales conectados, cambios de localStorage, errores JavaScript o solicitudes externas. No acredita permisos ni Bluetooth de un dispositivo físico.

Evidencia: `test-results/linked-devices-popup/result.json` y seis capturas. La fixture temporal fue eliminada y su servidor8108 se cerró. Metro8096 se utilizó sin detenerlo ni reiniciarlo.

## Integración con perfil y persistencia

`tmp/verify-linked-devices-integration.ts`:2/2 tamaños aprobados (393×852 y320×640) usando BodyParametersScreen, AppProvider y el store real. Dos asociaciones sintéticas anillo/báscula permanecen sin conexión porque no existe transporte nativo activo; el total sigue siendo2. Se comprobó la fila única, Apple Salud solo dentro del popup, regreso desde información/opciones no disponibles en web y desde JC Vital no disponible, cierre sin escritura y recuperación de vínculos al recargar.

Desvincular: cancelar no cambia el estado; fallo sintético de localStorage revierte el vínculo y muestra error, y reintentar confirma exactamente una eliminación de asociación sin cambiar registros clínicos. Recargar conserva total1. Cambiar al familiar muestra0 y regresar al titular restaura1, sin herencia de equipos ni lecturas. Cero errores JavaScript o solicitudes externas. Capturas del menú393 y rollback320 inspeccionadas. Resultado en `test-results/linked-devices-integration/result.json`; fixture eliminada y servidor8108 cerrado, sin tocar Metro8096. TypeScript y lint del verificador aprobados. No acredita Bluetooth o HealthKit físicos.

## Disponibles en tabla — 30 de noviembre de 2026

El menú separa Vinculados de Disponibles. El estado vacío se reduce a una línea; se retiran la ilustración vacía y el botón grande inferior. Disponibles es una tabla de dos filas con iconos, nombres, controles y separadores: Apple Salud (contenido real de AppleHealthPanel) y JC Vital V8/Brazalete (fila completa pulsable). No se añaden fabricantes o modelos sin una integración implementada. Los vínculos existentes siguen mostrando nombre/estado y conservan su conteo independiente de Disponibles.

API del componente y los identificadores críticos se conservan; linked-devices-available y linked-devices-available-health identifican la tabla y su primera fila. El control JC mantiene linked-devices-add-jcvital. No se altera persistencia, escaneo o permisos. El control Apple Salud habilitado y sus requisitos de lectura se manejan en los componentes de Apple Salud del padre.

QA de tabla: tmp/verify-available-devices-table.ts, 3/3 tamaños PASS (393×852,320×640,320×400). Usa AppleHealthPanel real: botón y switch invocan opciones; el switch sigue apagado en web. Comprueba ambas filas, vínculos conectado/offline, total, vacío compacto, guardado ocupado/error, quince equipos y nombres largos, scroll hasta las opciones, controles de44puntos, foco/cierre/retorno, almacenamiento intacto y cero errores JavaScript o tráfico externo. La primera comprobación identificó objetivo de información de32px; se coordinó ampliación a44px con el padre y la repetición pasó. Capturas de vacío320×640 y lista320×400 inspeccionadas.

Evidencia: test-results/available-devices-table/result.json y seis capturas. Fixture temporal eliminada y servidor8109 cerrado; Metro8096 se reutilizó sin detenerlo ni reiniciarlo. TypeScript, ESLint focal y diff check aprobados. No se emitieron permisos, conectaron equipos físicos o solicitaron lecturas nativas.
