const { withAndroidManifest, withInfoPlist, createRunOncePlugin } = require('expo/config-plugins');

function withJcVital(config) {
  config = withInfoPlist(config, value => {
    value.modResults.NSBluetoothAlwaysUsageDescription = 'Klini usa Bluetooth para vincular tu brazalete JC Vital V8 y tu báscula Transtek, recibir sus registros y administrar la conexión que elijas.';
    const modes = value.modResults.UIBackgroundModes ?? [];
    value.modResults.UIBackgroundModes = [...new Set([...modes, 'bluetooth-central'])];
    return value;
  });
  return withAndroidManifest(config, value => {
    const manifest = value.modResults.manifest;
    const permissions = manifest['uses-permission'] ??= [];
    const add = (name, attributes = {}) => {
      const existing = permissions.find(item => item.$?.['android:name'] === name);
      if (existing) Object.assign(existing.$, attributes);
      else permissions.push({ $: { 'android:name': name, ...attributes } });
    };
    add('android.permission.BLUETOOTH', { 'android:maxSdkVersion': '30' });
    add('android.permission.BLUETOOTH_ADMIN', { 'android:maxSdkVersion': '30' });
    add('android.permission.ACCESS_FINE_LOCATION', { 'android:maxSdkVersion': '30' });
    add('android.permission.BLUETOOTH_SCAN', { 'android:usesPermissionFlags': 'neverForLocation' });
    add('android.permission.BLUETOOTH_CONNECT');
    const features = manifest['uses-feature'] ??= [];
    if (!features.some(item => item.$?.['android:name'] === 'android.hardware.bluetooth_le')) features.push({ $: { 'android:name': 'android.hardware.bluetooth_le', 'android:required': 'false' } });
    return value;
  });
}
module.exports = createRunOncePlugin(withJcVital, 'klini-jc-vital', '0.1.0');
