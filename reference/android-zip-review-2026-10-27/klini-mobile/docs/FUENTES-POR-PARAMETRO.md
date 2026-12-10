# Selección de fuente por parámetro — traspaso a Codex

Fecha: 20 de noviembre de 2026.

## Proyecto correcto

Esta implementación pertenece a `reference/android-zip-review-2026-10-27/klini-mobile`, Expo 58.0.23, React Native 0.88.1 y HealthKit 16.2.0. El proyecto situado en la raíz usa Expo 55 y otra estructura. No reemplazar una aplicación por la otra ni copiar componentes sin adaptar sus contratos.

Las imágenes mencionadas en la solicitud no estaban adjuntas ni se identificaron en Library. El selector previo tampoco está en esta copia. Se conserva la ventana Apple Salud existente y se añade un paso interior por parámetro. La fidelidad al diseño solicitado queda pendiente de recibir las imágenes o el código de ese front end. Runway se comprobó disponible para contenido visual; no ofrece un conector HealthKit ni herramientas de compilación.

## Comportamiento implementado

1. Parámetros corporales → Apple Salud / administrar.
2. Activar la categoría y tocar su fuente, inicialmente «Automático · Apple Salud».
3. Consultar las fuentes accesibles de esa categoría con autorización de lectura de Apple.
4. Elegir una fuente. Volver al formulario conserva el borrador; cerrar toda la ventana cancela sus cambios. Guardar selección y activar confirma mediante el store y su cola de persistencia existente. Cualquier error de almacenamiento se presenta en la pantalla.
5. Cada categoría mantiene una asignación independiente. La fuente se aplica a la lectura actual, a cada página del historial y a las estadísticas diarias de pasos. Una selección ausente conserva el comportamiento automático anterior.
6. Si la fuente guardada desaparece, se muestra «Fuente no disponible». No se consulta otra fuente como sustituto. Puede reaparecer en una actualización posterior o cambiarse explícitamente a Automático.

## Contratos

`AppleHealthPreferences.sources?: Partial<Record<HealthCategory, {bundleIdentifier: string; name: string}>>`.

Se valida durante la hidratación con `isAppleHealthPreferences`; las preferencias anteriores sin `sources` continúan siendo válidas, sin migración destructiva ni cambio de versión de esquema. Se rechazan categorías desconocidas, objetos nativos, campos de mediciones y metadatos malformados. Solo el titular del iPhone puede consultar Salud; no se extiende el acceso a familiares ni profesionales.

Servicios:

```ts
listAppleHealthSources(category)
queryAppleHealth(categories, sources?)
queryAppleHealthHistory(id, from, to, excluded, snapshot, source?)
```

`appleHealthSources.ts` resuelve el `bundleIdentifier` guardado a un `SourceProxy` real mediante `querySources`. Nunca pasar objetos JSON ni `sources: []` como filtro nativo: la dependencia podría omitir ese predicado y ampliar la consulta. Las últimas lecturas filtradas usan `queryQuantitySamples` / `queryCategorySamples`, límite 1. Los pasos usan `cumulativeSum`, calendario local y filtro por fuente; no se suman intervalos crudos ni totales de fuentes distintas.

## Límites reales

- Fuente HealthKit significa escritor de datos: puede ser un dispositivo o una app. La dependencia actual no expone un predicado de identificador de dispositivo físico. Dos equipos que escriben bajo la misma fuente no pueden separarse con esta implementación.
- Solo se incluyen equipos cuyos datos estén disponibles en Apple Salud. No se añadieron conexiones Bluetooth, OAuth ni SDK de fabricantes. Los nombres Abbott, oxímetro o báscula que aparecen en datos de ejemplo no son conexiones reales.
- Expo Go permite recorrer la interfaz, pero no consultar fuentes ni lecturas reales. Se requiere la compilación iOS propia con HealthKit. Android y web muestran la indisponibilidad sin inventar conexiones.
- Permiso denegado y ausencia de muestras no son distinguibles de forma fiable mediante HealthKit. No presentar ausencia como cero ni como denegación confirmada.
- Las actualizaciones ocurren al abrir, reanudar y mientras la pantalla está activa, con observación y refresco existente de 60 segundos. No hay garantía de tiempo real ni ejecución continua en segundo plano.
- Sueño y actividad conservan su semántica de intervalos, no se convierten en totales nocturnos o diarios. Pasos sí es un total diario de la fuente elegida y puede diferir del consolidado de Salud.
- Las mediciones permanecen temporales en memoria; no se transmiten a IA ni al servidor. Solo se guardan preferencias e identidad de la fuente.

## Aplicar el paquete

El ZIP incluye `integration.patch`, los archivos finales seleccionados y un manifiesto SHA-256. No contiene `.env`, datos de Salud, certificados, perfiles de firma, sesiones, dependencias ni cambios de farmacia ajenos a esta tarea.

1. Abrir la carpeta de la app Expo 58 y revisar `git status`. Conservar los cambios existentes.
2. Ejecutar `git apply --check RUTA/integration.patch` desde esa carpeta. Si hay conflictos, revisar y trasladar los cambios manualmente; no usar restauraciones forzadas ni reemplazar archivos completos por defecto.
3. Si la comprobación pasa, ejecutar `git apply RUTA/integration.patch`. Las rutas son relativas a la app anidada. El parche no incluye los cambios de farmacia previos.
4. Si el destino es el proyecto raíz Expo 55, trasladar dominio, servicios y componentes a `src/features/body-parameters/` y adaptar imports/store. No aplicar el parche directamente ni cambiar el SDK para que encaje. Revisar primero las instrucciones y documentación de Expo 55.
5. Mantener las dependencias y plugins nativos ya presentes, especialmente la corrección de estadísticas consolidadas. No generar `ios/` manualmente.
6. Ejecutar `npm run typecheck`, `npm test`, `npm run lint` y la verificación visual. Para el script visual iniciar Metro en localhost:8123 con `EXPO_NO_DOTENV=1 EXPO_NO_CLIENT_ENV_VARS=1 npx expo start --web --localhost --port 8123 --go` (adaptar variables en PowerShell); `node --import tsx scripts/verify-apple-health-sources.ts` usa únicamente datos sintéticos.
7. Para probar interfaz en Expo Go: `npx expo start --go`; para Salud real instalar la versión interna iOS. Si se compila de nuevo, asignar un número mayor al último de Expo, conservar distribución interna y revisar el archivo de subida sin `.env` ni credenciales. No publicar en tienda ni abrir un túnel como parte del traspaso.

Prompt para Codex:

> Integra la selección de fuente por parámetro descrita en docs/FUENTES-POR-PARAMETRO.md. Primero verifica cuál de las dos apps estás editando y revisa su estado. Aplica el parche solo si git apply --check pasa; de lo contrario adapta cada cambio sin sobrescribir trabajo existente. Usa las imágenes o el front end que aporte Guillermo para homologar el selector: esta entrega no afirma haberlos recibido. Conserva el aislamiento de perfiles, la privacidad y los filtros coherentes para lectura actual, historial y pasos. No simules conectividad real en Expo Go. Ejecuta las pruebas y reporta límites nativos pendientes.

## Validación

- Suite automatizada: 516/516 pruebas aprobadas, incluidas ocho nuevas de fuentes y preferencias. El primer intento restringido falló por sockets de pruebas de otros servicios; el reintento autorizado pasó.
- TypeScript y ESLint de los archivos de integración: aprobados.
- Verificación de interfaz: 68 comprobaciones aprobadas en 320×640 y 390×844, con datos sintéticos y tráfico limitado a localhost. Se probaron selección por categoría, borrador/cancelación, carga, ausencia, error/reintento, fuente no disponible, navegación Atrás/Escape y guardado real desactivado en Expo Go. Se corrigió la semántica accesible de la selección. Las capturas internas no equivalen a probar HealthKit ni a comparar con las imágenes ausentes del usuario.
- Lint general ejecutado: cinco errores previos y tres avisos en DirectoryFlow, TeleconsultScreen y store; no se modificaron esas pantallas como parte de esta tarea.
- Exportación JavaScript iOS: aprobada. No sustituye una compilación firmada ni una prueba de HealthKit en un iPhone.
- Archivo de subida revisado: sin `.env`, credenciales de firma ni coincidencias de los patrones de claves examinados. El escaneo no es una auditoría exhaustiva de dependencias.
- Distribución interna consultada en Expo: PRIVATE. Esto restringe la página/metadatos; un artefacto descargado o su enlace directo no debe considerarse protegido de redistribución.
- Instalación y lecturas reales del iPhone: pendientes de la prueba del usuario.

## Estado del instalador

Se preparó el número iOS 14 y se intentó `eas build --platform ios --profile standalone --non-interactive --freeze-credentials --no-wait`. Expo confirmó las credenciales remotas existentes, el perfil ad hoc con el iPhone y la subida del código, pero rechazó el inicio del build por agotamiento del cupo mensual gratuito de iOS. Indicó renovación el 1 de diciembre de 2026. No se creó un instalador nuevo ni se modificó el plan de pago. No presentar un enlace de una versión anterior como si contuviera este cambio. El número 14 está preparado localmente, no acredita una versión compilada.
