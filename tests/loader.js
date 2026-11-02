// ============================================================
// tests/loader.js — Pure Node test loader for browser ESM files
// ============================================================
import fs from 'fs';
import path from 'path';
import vm from 'vm';

export function loadModule(filename, injected = {}) {
  let fullPath = path.isAbsolute(filename) ? filename : path.join(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) {
    const jsPath = path.join(process.cwd(), 'js', path.basename(filename));
    if (fs.existsSync(jsPath)) fullPath = jsPath;
  }
  let code = fs.readFileSync(fullPath, 'utf8');

  // If root file is an export proxy to js/, load target implementation
  const exportProxyMatch = code.match(/export\s+\*\s+from\s+['"]\.\/(js\/[^'"]+)['"]/);
  if (exportProxyMatch) {
    fullPath = path.join(process.cwd(), exportProxyMatch[1]);
    code = fs.readFileSync(fullPath, 'utf8');
  }

  // Strip all imports (browser https and relative paths)
  code = code.replace(/import\s+[\s\S]*?from\s+["'][^"']+["'];?/g, '');

  const exportsObj = {};
  const storage = {};

  const context = vm.createContext({
    console,
    Set, Map, Array, Object, String, Number, Boolean, Date, Math, RegExp,
    parseFloat, parseInt, isNaN, isFinite, JSON,
    exports: exportsObj,
    window: {},
    document: {
      getElementById: (id) => ({
        value: '', innerHTML: '', textContent: '', style: {},
        classList: { add: () => {}, remove: () => {} },
        scrollIntoView: () => {}
      }),
      querySelectorAll: () => [],
      querySelector: () => null
    },
    location: { hash: '' },
    localStorage: {
      getItem: (k) => storage[k] || null,
      setItem: (k, v) => { storage[k] = v; },
      removeItem: (k) => { delete storage[k]; }
    },
    confirm: () => true,
    alert: () => {},
    showScreen: () => {},
    t: (k) => k,
    uid: () => 'uid_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    currentUser: () => ({ uid: 'user_1', displayName: 'Test User', email: 'test@test.com' }),
    ...injected
  });

  // Convert exports
  code = code.replace(/export\s+async\s+function\s+([a-zA-Z0-9_$]+)/g, 'async function $1');
  code = code.replace(/export\s+function\s+([a-zA-Z0-9_$]+)/g, 'function $1');
  code = code.replace(/export\s+const\s+([a-zA-Z0-9_$]+)/g, 'const $1');

  // Collect function names and attach them to exports
  const funcMatches = [...code.matchAll(/(?:async\s+)?function\s+([a-zA-Z0-9_$]+)/g)].map(m => m[1]);
  const exportAssignments = funcMatches.map(fn => `try { exports.${fn} = ${fn}; } catch(e){}`).join('\n');

  vm.runInContext(code + '\n' + exportAssignments, context);

  return { exports: exportsObj, context };
}
