// ============================================================
// tests/syntax.test.js — Native syntax check using node --check
// ============================================================
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

export async function runSyntaxTests() {
  console.log('\n--- 1. VERIFICACIÓN DE SINTAXIS Y COMPILACIÓN ---');
  const rootDir = process.cwd();
  const rootFiles = fs.readdirSync(rootDir).filter(f => f.endsWith('.js')).map(f => path.join(rootDir, f));
  const coreDir = path.join(rootDir, 'core');
  const coreFiles = fs.existsSync(coreDir) ? fs.readdirSync(coreDir).filter(f => f.endsWith('.js')).map(f => path.join(coreDir, f)) : [];
  const jsDir = path.join(rootDir, 'js');
  const jsSubFiles = fs.existsSync(jsDir) ? fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).map(f => path.join(jsDir, f)) : [];
  const jsFiles = [...rootFiles, ...coreFiles, ...jsSubFiles];

  let passed = 0;
  let failed = 0;

  for (const fullPath of jsFiles) {
    const relName = path.relative(rootDir, fullPath);
    try {
      execFileSync(process.execPath, ['--check', fullPath], { stdio: 'pipe' });
      console.log(`  ✓ ${relName}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ ${relName}: ${err.message}`);
      failed++;
    }
  }

  if (failed > 0) {
    throw new Error(`Fallaron ${failed} archivos en la prueba de sintaxis.`);
  }
  console.log(`Todos los ${passed} archivos JavaScript compilan sin errores.`);
  return { passed, failed };
}

if (process.argv[1]?.endsWith('syntax.test.js')) {
  runSyntaxTests().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
