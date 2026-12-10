/* Staging-only workaround for Expo58 Package refactor passing Windows paths
 * to tinyglobby. Do not load this from the production app or EAS builds. */
const Module = require('node:module');
const path = require('node:path');
const stage = path.resolve(__dirname, '../.expo/transtek-native-check/app');
if (path.resolve(process.cwd()) !== stage) throw new Error('Prebuild shim is restricted to Transtek staging.');
const originalLoad = Module._load;
const proxyCache = new WeakMap();
const normalize = pattern => Array.isArray(pattern) ? pattern.map(normalize) : typeof pattern === 'string' && /^[A-Za-z]:[\\/]/.test(pattern) ? pattern.replaceAll('\\', '/') : pattern;
Module._load = function(request, parent, isMain) {
  const value = originalLoad.call(this, request, parent, isMain);
  if (request !== 'tinyglobby') return value;
  if (!proxyCache.has(value)) {
    proxyCache.set(value, new Proxy(value, {
      get(target, key) {
        const member = Reflect.get(target, key);
        if (key !== 'glob' && key !== 'globSync') return member;
        return (patterns, ...args) => member.call(target, normalize(patterns), ...args);
      }
    }));
  }
  return proxyCache.get(value);
};
