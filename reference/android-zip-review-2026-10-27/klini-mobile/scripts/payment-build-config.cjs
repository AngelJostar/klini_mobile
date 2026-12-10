/** Public release inputs only. This validator never reads or prints private credentials. */
function validateLivePaymentBuild(environment) {
  if (environment.EAS_BUILD_PROFILE !== 'payments-live') return;
  if (environment.EXPO_PUBLIC_PAYMENTS_MODE !== 'live'
    || environment.EXPO_PUBLIC_PAYMENTS_API_URL !== 'https://klini.us/api/mobile/v1'
    || environment.EXPO_PUBLIC_APPLE_MERCHANT_ID !== 'merchant.mx.klini.review') {
    throw new Error('La compilación payments-live requiere la API HTTPS de Klini, modo live y su Merchant ID.');
  }
  const publicVariablesDisabled = environment.EXPO_NO_CLIENT_ENV_VARS?.trim().toLowerCase();
  if (publicVariablesDisabled && !['0', 'false'].includes(publicVariablesDisabled)) {
    throw new Error('payments-live necesita incluir la configuración pública de pagos en el bundle.');
  }
  if (environment.EXPO_NO_DOTENV !== '1') {
    throw new Error('payments-live debe desactivar la carga de archivos .env locales.');
  }
  if (environment.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim()
    || environment.EXPO_PUBLIC_PAYMENTS_TEST_API_URL?.trim()
    || Object.entries(environment).some(([name, value]) => value && /^EXPO_PUBLIC_/.test(name)
      && (/(?:^|_)(?:SECRET|TOKEN|PASSWORD|PRIVATE|ACCESS_KEY)(?:_|$)/.test(name)
        || /^(?:(?:sk|rk)_(?:test|live)_|whsec_|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----)/.test(value.trim())))) {
    throw new Error('payments-live obtiene la clave pública de la API autenticada y no admite configuración de diagnóstico ni credenciales públicas.');
  }
}

module.exports = { validateLivePaymentBuild };
