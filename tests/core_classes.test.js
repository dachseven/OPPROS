// ============================================================
// tests/core_classes.test.js — Core Domain Classes & Engines Test Suite
// ============================================================
import assert from 'assert';
import { Survey } from '../core/Survey.js';
import { Question } from '../core/Question.js';
import { SurveyResponse } from '../core/SurveyResponse.js';
import { ConditionEngine } from '../core/ConditionEngine.js';
import { AnalyticsEngine } from '../core/AnalyticsEngine.js';
import { ESDLParserEngine } from '../core/ESDLParserEngine.js';
import { FunctionLibrary } from '../core/FunctionLibrary.js';

export async function runCoreClassesTests() {
  console.log('\n--- 7. PRUEBAS DEL SISTEMA DE CLASES Y MODELOS OPPROS ---');

  // Test 1: Question Entity & Validation
  const q1 = new Question({
    id: 'q_email_test',
    type: 'email',
    text: 'Ingresa tu correo',
    required: true
  });
  assert.strictEqual(q1.type, 'email');
  assert.strictEqual(q1.validateAnswer('').valid, false);
  assert.strictEqual(q1.validateAnswer('invalido').valid, false);
  assert.strictEqual(q1.validateAnswer('usuario@oppros.com').valid, true);
  console.log('  ✓ Question: validación estricta y normalización de tipo');

  // Test 2: Question with scoring and correct answers
  const qQuiz = new Question({
    id: 'q_capital',
    type: 'radio',
    text: '¿Capital de Francia?',
    options: ['Madrid', 'París', 'Roma'],
    hasCorrectAnswer: true,
    correctAnswers: ['París'],
    points: 5
  });
  assert.strictEqual(qQuiz.isAnswerCorrect('París'), true);
  assert.strictEqual(qQuiz.isAnswerCorrect('parís'), true);
  assert.strictEqual(qQuiz.isAnswerCorrect('Madrid'), false);
  assert.strictEqual(qQuiz.points, 5);
  console.log('  ✓ Question: scoring y verificación de respuestas correctas');

  // Test 3: Survey Aggregate Lifecycle & Management
  const survey = new Survey({
    id: 's_test_100',
    title: 'Evaluación Técnica',
    status: 'active',
    isQuiz: true,
    passingScore: 70,
    questions: [q1, qQuiz]
  });
  assert.strictEqual(survey.questions.length, 2);
  assert.strictEqual(survey.calculateMaxScore(), 5);
  assert.strictEqual(survey.isOpen(), true);

  // Add question
  const qExtra = survey.addQuestion({
    id: 'q_extra',
    type: 'scale',
    text: 'Nivel de satisfacción',
    min: 1,
    max: 10
  });
  assert.strictEqual(survey.questions.length, 3);
  assert.strictEqual(survey.getQuestion('q_extra')?.type, 'scale');

  // Reorder
  survey.reorderQuestions(['q_extra', 'q_email_test', 'q_capital']);
  assert.strictEqual(survey.questions[0].id, 'q_extra');

  // Remove question
  const removed = survey.removeQuestion('q_extra');
  assert.strictEqual(removed?.id, 'q_extra');
  assert.strictEqual(survey.questions.length, 2);
  console.log('  ✓ Survey: gestión de preguntas, reordenamiento, estados y ciclo de vida');

  // Test 4: SurveyResponse & Automated Scoring
  const response = new SurveyResponse({
    surveyId: survey.id,
    answers: {
      q_email_test: 'contacto@oppros.com',
      q_capital: 'París'
    },
    durationSeconds: 45
  });
  const scoreResult = response.calculateScore(survey);
  assert.strictEqual(scoreResult.score, 5);
  assert.strictEqual(scoreResult.maxScore, 5);
  assert.strictEqual(scoreResult.percentage, 100);
  assert.strictEqual(scoreResult.isPassed, true);
  console.log('  ✓ SurveyResponse: cálculo exacto de puntajes, porcentaje y aprobación');

  // Test 5: ConditionEngine Multi-Rule & Cascades
  const condQuestions = [
    { id: 'q_role', text: 'Rol' },
    {
      id: 'q_admin_code',
      text: 'Código de acceso',
      condition: { questionId: 'q_role', operator: 'equals', value: 'Admin' }
    }
  ];
  let visible = ConditionEngine.getVisibleQuestions(condQuestions, { q_role: 'User' });
  assert.deepStrictEqual([...visible], ['q_role']);
  visible = ConditionEngine.getVisibleQuestions(condQuestions, { q_role: 'Admin' });
  assert.deepStrictEqual([...visible], ['q_role', 'q_admin_code']);
  console.log('  ✓ ConditionEngine: evaluación de ramificaciones condicionales');

  // Test 6: AnalyticsEngine computation
  const dManana = new Date(); dManana.setHours(9, 0, 0, 0);
  const dTarde = new Date(); dTarde.setHours(15, 0, 0, 0);
  const mockResponses = [
    { answers: { q_capital: 'París' }, durationSeconds: 30, timestamp: dManana.toISOString() },
    { answers: { q_capital: 'Madrid' }, durationSeconds: 60, timestamp: dTarde.toISOString() }
  ];
  const analytics = AnalyticsEngine.computeSurveyAnalytics(survey, mockResponses);
  assert.strictEqual(analytics.totalResponses, 2);
  assert.strictEqual(analytics.avgDurationSec, 45);
  assert.strictEqual(analytics.peakHours.manana.count, 1);
  assert.strictEqual(analytics.peakHours.tarde.count, 1);
  console.log('  ✓ AnalyticsEngine: agregación de métricas, promedios y horas pico');

  // Test 7: ESDLParserEngine Roundtrip
  const esdlSample = `[ENCUESTA]\ntitulo: Encuesta de Satisfacción\n\n[PREGUNTAS]\nQ: ¿Cómo calificarías el servicio?\ntipo: escala\n`;
  const parsedRes = ESDLParserEngine.parse(esdlSample);
  assert.strictEqual(parsedRes.survey.title, 'Encuesta de Satisfacción');
  assert.strictEqual(parsedRes.survey.questions.length, 1);
  const serialized = ESDLParserEngine.serialize(parsedRes.survey);
  assert.ok(serialized.includes('Encuesta de Satisfacción'));
  console.log('  ✓ ESDLParserEngine: parseo y serialización orientada a objetos');

  // Test 8: FunctionLibrary Facade
  assert.strictEqual(typeof FunctionLibrary.createSurvey, 'function');
  assert.strictEqual(typeof FunctionLibrary.checkRuleMatch, 'function');
  assert.strictEqual(typeof FunctionLibrary.computeAnalytics, 'function');
  const manifest = FunctionLibrary.getManifest();
  assert.ok(manifest.length >= 20);
  console.log(`  ✓ FunctionLibrary: ${manifest.length} funciones mapeadas y disponibles`);

  return { passed: 8 };
}
