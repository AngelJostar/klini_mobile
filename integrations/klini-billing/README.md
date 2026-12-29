# Klini · Suscripción web de IA Integrada

Módulo para el portal Laravel 12 del paciente. Precio mensual de **$199 MXN con IVA incluido** por cuenta. La página de Stripe presenta los métodos habilitados y compatibles con el dispositivo, incluido Apple Pay cuando corresponda. La contratación web es independiente de las recargas de billetera, la prueba Apple Pay del iPhone y los datos del simulador.

## Qué habilita

- `GET /patient/suscripcion` presenta el plan a pacientes autenticados con correo verificado. Excluye cuentas de demostración, de revisión sin contraseña e inactivas.
- `POST /patient/suscripcion/checkout` requiere consentimiento de renovación, usa el precio y el cliente del servidor y redirige a Stripe Checkout. La sesión se vincula al usuario mediante el identificador aleatorio del pedido. El navegador no aporta el importe ni el propietario.
- `POST /patient/suscripcion/portal` abre el portal del cliente correspondiente para consultar facturas, gestionar el método de pago y cancelar. Detener ventas nuevas no desactiva esta ruta.
- `POST /api/integrations/stripe/subscriptions` recibe eventos firmados de Stripe. Verifica la sesión, la suscripción y la factura. Tanto el webhook como el retorno autenticado consultan a Stripe. Una URL de éxito o un formulario enviado no conceden acceso.
- `GET /api/mobile/v1/subscription` devuelve el estado del titular con Sanctum y el permiso de paciente. No entrega enlaces de cobro ni identificadores bancarios.
- `GET /patient/suscripcion/espacio` permite al titular consultar texto con OpenAI y almacenar archivos. Tras el vencimiento puede descargar o eliminar sus archivos existentes. Solo una suscripción vigente habilita nuevas consultas y cargas.
- En **Superadministrador → Aplicación móvil → Billetera y planes → IA Integrada · Venta web** se verifican y activan las altas o se pausan. Requiere el permiso de actualizar la configuración. El control solo afecta a la combinación actual de cuenta, entorno y precio. No cancela renovaciones ni sesiones de pago abiertas.

## Integración

El módulo es un paquete Composer con descubrimiento automático de `KliniBillingServiceProvider`. Requiere el portal de pacientes de Klini, su modelo de usuario, sus controles de superadministrador, roles y auditoría. Se probó contra el proyecto local `dr-sam` en modo aislado. La rama de referencia del servidor es `API`. Subir el ZIP o publicar en GitHub por sí solo no instala el módulo.

### Comprobación privada en el VPS de klini.us

**Instalación actual en CloudPanel.** El proveedor de Laravel depende de la carpeta privada `/home/klini/klini-billing-vps-1.0.1/klini-billing-1.0.1`. Conservarla al limpiar descargas o publicar cambios del sitio. El proveedor original está respaldado en `deploy/original-provider.php`. La preparación, la migración de las tres tablas y la comprobación de arranque ya se completaron en el VPS. No repetir el instalador ni añadir otro proveedor con Composer en esta instalación.

El archivo local `deploy/install-paused.php` corresponde al instalador de una sola ejecución que se colocó por separado en el VPS. Valida el contenido exacto de los 495 archivos del ZIP de producción 1.0.1 y el proveedor original antes de hacer cambios. No se debe usar con otro paquete. La copia de `AppServiceProvider.php` que se publicó conserva los ajustes del sitio y aporta valores de pausa mientras la caché anterior no incluya la configuración del módulo.

Al cambiar las variables en el servidor hay que renovar la caché de configuración de Laravel y verificar las rutas. Para comprobar el estado efectivo se puede conservar el informe anterior con otro nombre y repetir `php8.5 deploy/check.php --after` desde la carpeta privada del módulo. No abrir altas hasta verificar el acceso a la IA, el almacenamiento y la firma de Stripe. En caso de revertir la instalación antes de la primera venta, comparar el proveedor actual con el respaldo y restaurar solo si no hay ediciones posteriores. Conservar las tablas y los archivos privados.

### Instalación manual alternativa en un VPS nuevo

El ZIP para VPS incluye el SDK de Stripe y su cargador aislado. La carpeta de destino es `/home/klini/klini-billing-1.0.1`, fuera de `htdocs`. No reemplazar el directorio `vendor` del sitio. La extracción no cambia ninguna ruta, base de datos ni configuración de Laravel.

Desde una consola del usuario `klini`, ejecutar `php8.5 ~/klini-billing-1.0.1/deploy/check.php`. Revisar `deploy/readiness.json` dentro del módulo. El valor `step=complete` indica que la revisión terminó. Comprobar las banderas de versión y entorno, URL canónica, acceso de revisión deshabilitado, rutas del portal, permisos, esquema, extensión de Stripe y espacio disponible. Las banderas de variables presentes en disco pueden diferir de la configuración que usa el proceso cuando hay caché. El informe no contiene los valores de las claves.

Para una instalación sin modificar las dependencias del sitio, usar una copia de la versión activa con respaldos y sin altas habilitadas. Solo si el sitio aún no usa otro SDK de Stripe y no hay colisiones de clases o rutas, agregar en `AppServiceProvider::register()` de la copia lo siguiente, conservando la lógica existente.

```php
require_once '/home/klini/klini-billing-1.0.1/vendor/autoload.php';
$this->app->register(\App\Providers\KliniBillingServiceProvider::class);
```

Desde la raíz de esa versión de Laravel, revisar el resultado de `php8.5 artisan migrate --path=/home/klini/klini-billing-1.0.1/database/migrations --realpath --pretend --force`. Tras verificar destino, respaldo y las tres tablas nuevas del paso 3, aplicar únicamente esas migraciones quitando `--pretend`. Reconstruir la configuración con `php8.5 artisan config:cache` y después las rutas si el sitio las guarda en caché. Comprobar `php8.5 artisan route:list --name=klini.billing` antes de publicar. Este método sustituye la instalación por Composer del paso 2.

Al publicar la versión con ventas en pausa, ejecutar `php8.5 ~/klini-billing-1.0.1/deploy/check.php --after`. Comprobar en `deploy/installed.json` la carga del proveedor, las rutas, las tablas y la configuración efectiva de Laravel. Esta segunda revisión no carga manualmente el módulo. Cada informe se escribe una sola vez. Para obtener uno nuevo, renombrar el anterior dentro de la carpeta privada. Continuar con las verificaciones de los pasos 4 y 5.

### Publicación manual en CloudPanel

1. Como usuario de sitio `klini`, verificar que el sitio apunta a `~/htdocs/klini.us/public`. Respaldar la versión activa, la configuración y la base de datos antes de cambiar el servidor. Verificar PHP de 64 bits, Laravel 12 y las extensiones de Composer. Trabajar en una copia de la versión activa y preservar los cambios locales del servidor.
2. Extraer el paquete en `packages/klini-billing` dentro de la nueva versión, fuera de `public`. Desde la raíz de Laravel registrar el repositorio local y resolver únicamente las dependencias del paquete. Revisar los cambios de Composer antes de publicar.

```sh
composer config repositories.klini-billing '{"type":"path","url":"packages/klini-billing","options":{"symlink":false,"versions":{"klini/billing":"1.0.1"}}}'
composer require klini/billing:1.0.1 --no-update
composer update klini/billing --with-dependencies --no-dev --no-interaction --prefer-dist
php artisan route:list --name=klini.billing
php artisan migrate --path=vendor/klini/billing/database/migrations --pretend
```

3. Confirmar que la migración añade únicamente `klini_subscriptions`, `klini_billing_events` y `klini_plan_files`. Ejecutar `php artisan migrate --path=vendor/klini/billing/database/migrations --force` solo en el destino confirmado. Refrescar las cachés de configuración y rutas de la versión según el procedimiento del sitio.
4. Publicar inicialmente con las altas en pausa. Configurar los secretos en el VPS, crear el destino de eventos en Stripe y conservar la clave de firma en el servidor. Comprobar que el endpoint HTTPS rechaza cuerpos sin firma y acepta eventos válidos. Verificar la entrega con datos sintéticos y cobros de prueba en un entorno separado. No generar pagos ficticios en producción.
5. En producción habilitar la configuración del servidor, verificar la URL del paciente y abrir **Verificar y activar venta** desde Billetera y planes. Si falla alguna comprobación, las altas siguen pausadas. Para revertir la publicación, pausar las altas y mantener operativo el acceso ya adquirido, el portal de cancelación y los eventos. Conservar los datos y las claves de cifrado.

La URL canónica del portal es `APP_URL`, HTTPS en producción. Las claves son exclusivas del servidor. No deben incluirse en el repositorio, el cliente Expo, los registros ni las capturas.

| Configuración de servidor | Función |
|---|---|
| `KLINI_BILLING_LIVE` | Debe coincidir con el entorno de Laravel y de Stripe. Desactivado inicialmente. |
| `KLINI_BILLING_ACCOUNT`, `KLINI_BILLING_SECRET` | Identificador de la cuenta y clave restringida del servidor. |
| `KLINI_BILLING_PRICE`, `KLINI_BILLING_PRODUCT` | El precio mensual de 19900 centavos y el producto ya están referenciados en la configuración de producción. Para las pruebas se deben usar identificadores independientes. |
| `KLINI_BILLING_PORTAL` | Configuración de cliente con cancelación al final del periodo y sin cambio de plan. |
| `KLINI_BILLING_WEBHOOK`, `KLINI_BILLING_WEBHOOK_SECRET` | Identificador y secreto de firma del endpoint de suscripciones, independientes de la billetera. |
| `KLINI_BILLING_TAX_CODE`, `KLINI_BILLING_TAX_MODE` | [Categoría de Stripe](https://docs.stripe.com/api/tax_codes) `txcd_10103000` confirmada por el comercio. El modo `external` deja el IVA incluido a cargo de Farmasoma. Se valida `clave_prod_serv=43231500` en el producto. El módulo no emite CFDI ni efectúa retenciones o declaraciones fiscales. |
| `KLINI_PLAN_OPENAI_KEY`, `KLINI_PLAN_OPENAI_MODEL` | Credenciales privadas y modelo compatible con Responses. Se admiten las variables existentes `OPENAI_API_KEY` y `OPENAI_MODEL` si las del plan no están definidas. |
| `KLINI_BILLING_FULFILLMENT_READY` | Activar al verificar en el servidor el modelo, la entrega de beneficios y la capacidad de almacenamiento. |
| `KLINI_BILLING_ENABLED` | Permite altas. Apagado de forma predeterminada. |

La API de Stripe se consulta en la versión `2026-12-16.endive`. Registrar el webhook para la cuenta directa con eventos completos en esa versión. La lista exacta se define en [SubscriptionEvents](app/Services/KliniBilling/SubscriptionEvents.php). La clave restringida necesita consultar la cuenta, precio, producto, configuración de portal, webhook, sesiones de Checkout, suscripciones, facturas y cargos, y crear sesiones de Checkout y del portal. Con Stripe Tax también necesita consultar configuración y registros fiscales.

## Datos y capacidad

El espacio usa el disco local privado de Laravel, normalmente `storage/app/private`, con volumen persistente, permiso de escritura para PHP y copias de seguridad. Mantener el volumen y `APP_KEY` entre versiones. Al rotar claves conservar las anteriores mediante `APP_PREVIOUS_KEYS`. La cuota lógica por titular es de 5 000 000 000 bytes. Planificar además el espacio del cifrado, cargas temporales y respaldos. Los PDF, PNG y JPEG admiten hasta 10 000 000 bytes cada uno. Verificar `upload_max_filesize` de al menos 10M y `post_max_size` y `client_max_body_size` de al menos 12M en PHP y nginx.

El paciente autoriza cada envío de texto. Las llamadas usan Responses con `store=false` y sin adjuntos. Revisar los [controles de datos de OpenAI](https://developers.openai.com/api/docs/guides/your-data) y excluir los cuerpos de las peticiones y respuestas de los registros de infraestructura y depuración. La aplicación no solicita identificadores personales en la consulta.

## Operación

La referencia local y los parámetros quedan registrados antes de solicitar Checkout. Un reintento utiliza la misma clave de idempotencia. Si se desconoce el resultado después de 23 horas, conciliar la operación en Stripe antes de reabrir una compra. No se crea automáticamente otra sesión en ese caso. Los reembolsos, las alertas de fraude y las disputas suspenden la autorización para revisión. Conservar el portal para gestionar la suscripción y revisar en Stripe si procede cancelarla. La expiración del acceso se calcula con el periodo de la factura pagada.

Antes de publicar la página comercial, verificar con una cuenta de pruebas que el servicio en producción tiene un mecanismo equivalente para conceder, renovar y revocar derechos. Registrar solo el identificador técnico de compra en Stripe. No incluir expedientes, consultas ni diagnósticos. Los abonos bancarios son independientes del alta de la suscripción.

## Verificación local

Desde la raíz de `klini_mobile`, ejecutar `composer install --working-dir=integrations/klini-billing --no-scripts --no-plugins` con PHP 8.3 y luego `& .\integrations\klini-billing\qa\run.ps1`. El arnés utiliza SQLite en memoria, datos sintéticos y la fuente del backend local en modo lectura. Desactiva tráfico externo y sustituye el adaptador de Stripe únicamente dentro de las pruebas. Las pruebas de integración no realizan cargos, no publican la página ni prueban el abono en el banco.

Referencias de Stripe para [Checkout y suscripciones](https://docs.stripe.com/billing/subscriptions/build-subscriptions), [eventos de facturación](https://docs.stripe.com/billing/subscriptions/webhooks) y [gestión del cliente](https://docs.stripe.com/customer-management).
