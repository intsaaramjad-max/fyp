const ts = require('typescript');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');

// Load the production stores and client with a web platform and in-memory device storage.
const cache = new Map();
const storage = new Map();
global.sessionStorage = {
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
  getItem: key => storage.get(key) ?? null,
};
const platform = {
  'react-native': { Platform: { OS: 'web' } },
  'expo-secure-store': {},
  '@react-native-async-storage/async-storage': global.sessionStorage,
  '@/utils/alert': { showAlert() {} },
};
function load(id, directory = path.resolve(__dirname, '../src')) {
  if (platform[id]) return platform[id];
  if (!id.startsWith('@/') && !id.startsWith('.')) return require(id);
  if (id.endsWith('.png')) return { uri: '/fixture.png' };
  const base = id.startsWith('@/') ? path.resolve(__dirname, '../src', id.slice(2)) : path.resolve(directory, id);
  const file = ['.ts', '.tsx', '/index.ts', '/index.tsx', '.web.js', '.js'].map(ext => base + ext).find(existsSync);
  if (!file) throw new Error('Missing client module ' + id);
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  const js = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  new Function('require', 'exports', js)(name => load(name, path.dirname(file)), exports);
  return exports;
}
module.exports = { load, platform, storage };
