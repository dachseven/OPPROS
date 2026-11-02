// ============================================================
// tests/resilience_and_locking.test.js — Resilience & Locking Suite
// Verifies anti-breakage behavior and immutability locks.
// ============================================================
import assert from 'assert';
import { FunctionLibrary } from '../core/FunctionLibrary.js';
import { Survey } from '../core/Survey.js';
import { Question } from '../core/Question.js';
import { SurveyResponse } from '../core/SurveyResponse.js';
import { ConditionEngine } from '../core/ConditionEngine.js';
import { AnalyticsEngine } from '../core/AnalyticsEngine.js';
import { ESDLParserEngine } from '../core/ESDLParserEngine.js';

export async function runResilienceAndLockingTests() {
  console.log('\n--- 8. PRUEBAS DE RESILIENCIA ANTI-ROTURA Y BLOQUEO DE FUNCIONES ---');

  // Test 1: Inmutabilidad estricta y bloqueo de FunctionLibrary
  assert.strictEqual(Object.isFrozen(FunctionLibrary), true);
  assert.strictEqual(FunctionLibrary.isLocked, true);

  // Intentar modificar o sabotear una función
  const originalCheck = FunctionLibrary.checkRuleMatch;
  try {
    FunctionLibrary.checkRuleMatch = () => false;
  } catch {
    // In strict mode it throws, which is expected
  }
  assert.strictEqual(FunctionLibrary.checkRuleMatch, originalCheck);

  // Intentar inyectar nuevas propiedades
  try {
    FunctionLibrary.hackedProperty = 'malicious';
  } catch {}
  assert.strictEqual(FunctionLibrary.hackedProperty, undefined);

  // Intentar borrar funciones
  try {
    delete FunctionLibrary.createSurvey;
  } catch {}
  assert.strictEqual(typeof FunctionLibrary.createSurvey, 'function');
  console.log('  ✓ Bloqueo / Freeze: la biblioteca es 100% inmutable y a prueba de manipulaciones');

  // Test 2: Resiliencia de ConditionEngine ante entradas patológicas
  assert.doesNotThrow(() => {
    ConditionEngine.checkRuleMatch(null, null, null);
    ConditionEngine.checkRuleMatch(undefined, 'invalid_op', NaN);
    ConditionEngine.checkRuleMatch({}, 'gt', 'text');
    ConditionEngine.checkRuleMatch([null, undefined], 'equals', 0);
    ConditionEngine.normalize(null);
    ConditionEngine.normalize(undefined);
    ConditionEngine.normalize(NaN);
    ConditionEngine.getVisibleQuestions(null, null);
    ConditionEngine.getVisibleQuestions([null, undefined, { id: null }, {}], null);
  });
  console.log('  ✓ Resiliencia: ConditionEngine no se rompe con inputs nulos, indefinidos o corruptos');

  // Test 3: Resiliencia de Question ante inputs inesperados
  assert.doesNotThrow(() => {
    const emptyQ = new Question(null);
    assert.strictEqual(emptyQ.type, 'text');
    assert.strictEqual(emptyQ.required, false);
    assert.strictEqual(emptyQ.validateAnswer(null).valid, true);
    assert.strictEqual(emptyQ.isAnswerCorrect(null), false);
    assert.strictEqual(emptyQ.formatAnswer(null), '');
    assert.strictEqual(emptyQ.formatAnswer([null, undefined]), '; ');
  });
  console.log('  ✓ Resiliencia: Question maneja valores nulos sin excepciones no controladas');

  // Test 4: Resiliencia de Survey ante datos corruptos
  assert.doesNotThrow(() => {
    const corruptSurvey = new Survey({
      title: null,
      questions: [null, undefined, { id: 'q1', text: null }]
    });
    assert.strictEqual(corruptSurvey.title, 'Nueva Encuesta');
    assert.strictEqual(corruptSurvey.questions.length, 1);
    assert.strictEqual(corruptSurvey.isOpen(), true);
    assert.strictEqual(corruptSurvey.calculateMaxScore(), 0);
    const val = corruptSurvey.validate();
    assert.strictEqual(val.valid, false); // Detecta que la pregunta no tiene texto
  });
  console.log('  ✓ Resiliencia: Survey se autorepara y filtra preguntas inválidas');

  // Test 5: Resiliencia de SurveyResponse con scoring sobre encuestas vacías
  assert.doesNotThrow(() => {
    const resp = new SurveyResponse(null);
    const score = resp.calculateScore(null);
    assert.strictEqual(score.score, 0);
    assert.strictEqual(score.maxScore, 0);
    assert.strictEqual(score.percentage, 100);
  });
  console.log('  ✓ Resiliencia: SurveyResponse calcula scoring seguro sobre encuestas nulas');

  // Test 6: Resiliencia de AnalyticsEngine ante conjuntos vacíos o corruptos
  assert.doesNotThrow(() => {
    const emptyAnalytics = AnalyticsEngine.computeSurveyAnalytics(null, null, null);
    assert.strictEqual(emptyAnalytics.totalResponses, 0);
    assert.strictEqual(emptyAnalytics.avgDurationStr, '—');
    assert.strictEqual(emptyAnalytics.peakHours.manana.count, 0);

    const corruptResponses = [null, { answers: null }, { answers: { q1: null }, durationSeconds: 'invalido' }];
    const corruptAnalytics = AnalyticsEngine.computeSurveyAnalytics({ questions: [{ id: 'q1' }] }, corruptResponses);
    assert.strictEqual(corruptAnalytics.totalResponses, 3);
  });
  console.log('  ✓ Resiliencia: AnalyticsEngine genera reportes estables aún con respuestas corruptas');

  // Test 7: Resiliencia de ESDLParserEngine y Sanitización XSS
  assert.doesNotThrow(() => {
    const emptyParse = ESDLParserEngine.parse(null);
    assert.ok(emptyParse.errors.length > 0);
    assert.strictEqual(emptyParse.survey.title, 'Encuesta Vacía');

    const emptySerialize = ESDLParserEngine.serialize(null);
    assert.ok(emptySerialize.includes('sin contenido'));

    const sanitized = ESDLParserEngine.sanitizeStr('<script>alert("xss")</script><b>Hola</b>', 50);
    assert.strictEqual(sanitized, 'Hola');
  });
  console.log('  ✓ Resiliencia: ESDLParserEngine previene inyecciones y sanitiza texto');

  return { passed: 7 };
}
