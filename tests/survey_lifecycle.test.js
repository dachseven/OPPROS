// ============================================================
// tests/survey_lifecycle.test.js — Survey Lifecycle, Status & Limits
// Tests isSurveyOpen, getSurveyClosedReason, uid, getQuestionOptionLabels
// ============================================================
import assert from 'assert';
import { loadModule } from './loader.js';

export async function runSurveyLifecycleTests() {
  console.log('\n--- 9. PRUEBAS DE CICLO DE VIDA Y ESTADO DE ENCUESTAS ---');

  const { exports: data } = loadModule('data.js');
  const { isSurveyOpen, getSurveyClosedReason, uid, getQuestionOptionLabels } = data;

  // ----------------------------------------------------------------
  // Test 1: isSurveyOpen — casos básicos de estado
  // ----------------------------------------------------------------
  assert.strictEqual(isSurveyOpen(null), false, 'null survey → closed');
  assert.strictEqual(isSurveyOpen({ status: 'draft' }), false, 'draft → closed');
  assert.strictEqual(isSurveyOpen({ status: 'closed' }), false, 'closed status → closed');
  assert.strictEqual(isSurveyOpen({ status: 'active' }), true, 'active, no limits → open');
  console.log('  ✓ isSurveyOpen: estados básicos (null, draft, closed, active)');

  // ----------------------------------------------------------------
  // Test 2: isSurveyOpen — límite de respuestas
  // ----------------------------------------------------------------
  const surveyWithLimit = { status: 'active', responseLimit: 10 };
  assert.strictEqual(isSurveyOpen(surveyWithLimit, 9), true, '9/10 → still open');
  assert.strictEqual(isSurveyOpen(surveyWithLimit, 10), false, '10/10 → limit reached');
  assert.strictEqual(isSurveyOpen(surveyWithLimit, 15), false, '15/10 → over limit');
  assert.strictEqual(isSurveyOpen({ status: 'active', responseLimit: 0 }, 999), true, 'limit=0 means no limit');
  console.log('  ✓ isSurveyOpen: límite de respuestas respetado correctamente');

  // ----------------------------------------------------------------
  // Test 3: isSurveyOpen — closeDate vencida y futura
  // ----------------------------------------------------------------
  const pastDate = new Date(Date.now() - 86400000 * 2).toISOString().slice(0, 10); // 2 days ago
  const futureDate = new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10); // 5 days ahead

  const surveyExpired = { status: 'active', closeDate: pastDate };
  const surveyFuture = { status: 'active', closeDate: futureDate };
  assert.strictEqual(isSurveyOpen(surveyExpired), false, 'past closeDate → closed');
  assert.strictEqual(isSurveyOpen(surveyFuture), true, 'future closeDate → open');
  console.log('  ✓ isSurveyOpen: fecha de cierre (pasada y futura) correctamente evaluada');

  // ----------------------------------------------------------------
  // Test 4: getSurveyClosedReason — mensajes de cierre
  // ----------------------------------------------------------------
  assert.ok(getSurveyClosedReason(null).includes('no encontrada'));
  assert.ok(getSurveyClosedReason({ status: 'draft' }).includes('borrador'));
  assert.ok(getSurveyClosedReason({ status: 'closed' }).includes('cerrada'));
  assert.ok(getSurveyClosedReason({ status: 'active', closeDate: pastDate }).includes('cerró'));
  assert.ok(getSurveyClosedReason({ status: 'active', responseLimit: 5 }, 5).includes('límite'));
  assert.strictEqual(getSurveyClosedReason({ status: 'active' }), null, 'active open survey → null reason');
  console.log('  ✓ getSurveyClosedReason: mensajes específicos para cada causa de cierre');

  // ----------------------------------------------------------------
  // Test 5: uid — unicidad y formato
  // ----------------------------------------------------------------
  const ids = new Set();
  for (let i = 0; i < 100; i++) ids.add(uid());
  assert.strictEqual(ids.size, 100, 'uid() genera IDs únicos');
  for (const id of ids) {
    assert.strictEqual(typeof id, 'string');
    assert.ok(id.length >= 8, 'uid tiene longitud mínima');
  }
  console.log('  ✓ uid(): 100 IDs únicos generados sin colisión');

  // ----------------------------------------------------------------
  // Test 6: getQuestionOptionLabels — todos los tipos de pregunta
  // ----------------------------------------------------------------
  assert.deepEqual(getQuestionOptionLabels(null), []);
  assert.deepEqual(getQuestionOptionLabels({ type: 'yes_no' }), ['Sí', 'No']);
  assert.deepEqual(
    getQuestionOptionLabels({ type: 'single', options: ['A', 'B', 'C'] }),
    ['A', 'B', 'C']
  );
  assert.deepEqual(
    getQuestionOptionLabels({ type: 'multi', options: [{ text: 'Uno' }, { label: 'Dos' }] }),
    ['Uno', 'Dos']
  );
  assert.deepEqual(
    getQuestionOptionLabels({ type: 'dropdown', options: ['X', 'Y'] }),
    ['X', 'Y']
  );
  assert.deepEqual(
    getQuestionOptionLabels({ type: 'image_choice', imageOpts: [{ label: 'Img A' }, {}] }),
    ['Img A', 'Opción 2']
  );
  assert.deepEqual(
    getQuestionOptionLabels({ type: 'quiz', quizOpts: [{ label: 'Q1' }, { label: 'Q2' }] }),
    ['Q1', 'Q2']
  );
  assert.deepEqual(
    getQuestionOptionLabels({ type: 'matrix', matrixCols: ['C1', 'C2', 'C3'] }),
    ['C1', 'C2', 'C3']
  );
  assert.deepEqual(
    getQuestionOptionLabels({ type: 'ranking', rankingItems: ['Alfa', 'Beta', 'Gamma'] }),
    ['Alfa', 'Beta', 'Gamma']
  );
  assert.deepEqual(getQuestionOptionLabels({ type: 'text' }), [], 'text → no options');
  assert.deepEqual(getQuestionOptionLabels({ type: 'rating' }), [], 'rating → no options');
  console.log('  ✓ getQuestionOptionLabels: retorna etiquetas correctas para los 10 tipos');

  // ----------------------------------------------------------------
  // Test 7: Encuesta con múltiples restricciones combinadas
  // ----------------------------------------------------------------
  const combo = { status: 'active', responseLimit: 50, closeDate: futureDate };
  assert.strictEqual(isSurveyOpen(combo, 49), true, 'ambas restricciones OK → open');
  assert.strictEqual(isSurveyOpen(combo, 50), false, 'límite alcanzado con fecha futura → closed');
  const comboExpired = { status: 'active', responseLimit: 50, closeDate: pastDate };
  assert.strictEqual(isSurveyOpen(comboExpired, 1), false, 'fecha vencida, pese a límite no alcanzado → closed');
  console.log('  ✓ Restricciones combinadas (límite + fecha) evaluadas correctamente');

  return { passed: 7 };
}
