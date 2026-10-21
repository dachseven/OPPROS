// ============================================================
// tests/syntax.test.js — Native syntax check using node --check
// ============================================================
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

export async function runSyntaxTests() {
  console.log('\n--- 1. VERIFICACIÓN DE SINTAXIS Y COMPILACIÓN ---');
  const rootDir = process.cwd();
  const jsFiles = fs.readdirSync(rootDir).filter(f => f.endsWith('.js'));

  let passed = 0;
  let failed = 0;

  for (const file of jsFiles) {
    const fullPath = path.join(rootDir, file);
    try {
      execFileSync(process.execPath, ['--check', fullPath], { stdio: 'pipe' });
      console.log(`  ✓ ${file}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ ${file}: ${err.message}`);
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
