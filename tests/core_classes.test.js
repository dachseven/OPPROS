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

  // Test 2b: Likert & Probabilidad Questions
  const qLikert = new Question({
    id: 'q_likert_test',
    type: 'likert',
    text: '¿La plataforma es intuitiva?',
    likertOpts: ['Muy de acuerdo', 'De acuerdo', 'Neutral', 'En desacuerdo', 'Muy en desacuerdo']
  });
  assert.strictEqual(qLikert.type, 'likert');
  assert.deepStrictEqual(qLikert.getOptionLabels(), ['Muy de acuerdo', 'De acuerdo', 'Neutral', 'En desacuerdo', 'Muy en desacuerdo']);
  assert.strictEqual(qLikert.validateAnswer('Muy de acuerdo').valid, true);

  const qProb = new Question({
    id: 'q_prob_test',
    type: 'probabilidad',
    text: '¿Volverías a usar el servicio?',
    probOpts: ['Sí', 'Probablemente sí', 'Probablemente no', 'No']
  });
  assert.strictEqual(qProb.type, 'probabilidad');
  assert.deepStrictEqual(qProb.getOptionLabels(), ['Sí', 'Probablemente sí', 'Probablemente no', 'No']);
  assert.strictEqual(qProb.validateAnswer('Probablemente sí').valid, true);
  console.log('  ✓ Question: tipos likert y probabilidad con sus opciones correspondientes');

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

  // Test 9: Test de Perfiles / Arquetipos (Liderazgo, Personajes, Personalidad)
  const profileSurvey = new Survey({
    id: 's_leadership_test',
    title: 'Test de Estilo de Liderazgo',
    isProfileTest: true,
    profileResults: [
      { id: 'visionario', title: 'Líder Visionario', color: '#4F46E5' },
      { id: 'democratico', title: 'Líder Democrático', color: '#10B981' },
      { id: 'coach', title: 'Líder Coach', color: '#F59E0B' }
    ],
    questions: [
      new Question({
        id: 'q_decision',
        type: 'single',
        text: '¿Cómo tomás una decisión difícil?',
        options: [
          'Visualizo el objetivo a largo plazo e inspiro al equipo',
          'Pido opiniones a todos y buscamos consenso',
          'Ayudo a que cada miembro aprenda del proceso'
        ],
        optionProfiles: ['visionario', 'democratico', 'coach'],
        points: 1
      }),
      new Question({
        id: 'q_crisis',
        type: 'single',
        text: 'Ante una crisis imprevista:',
        options: [
          'Mantengo el foco en el futuro y transmito entusiasmo',
          'Convoco una reunión urgente para debatir juntos',
          'Acompaño individualmente a quienes necesitan apoyo'
        ],
        optionProfiles: ['visionario', 'democratico', 'coach'],
        points: 2
      })
    ]
  });

  assert.strictEqual(profileSurvey.isProfileTest, true);
  assert.strictEqual(profileSurvey.profileResults.length, 3);

  // Response: chooses visionario on q_decision (1 pt) and visionario on q_crisis (2 pts) => visionario wins (3 pts)
  const profileResp1 = new SurveyResponse({
    surveyId: profileSurvey.id,
    answers: {
      q_decision: 'Visualizo el objetivo a largo plazo e inspiro al equipo',
      q_crisis: 'Mantengo el foco en el futuro y transmito entusiasmo'
    }
  });

  const outcome1 = profileResp1.calculateProfileResult(profileSurvey);
  assert.strictEqual(outcome1.resultProfile.id, 'visionario');
  assert.strictEqual(outcome1.profileScores.visionario, 3);
  assert.strictEqual(outcome1.profileScores.democratico, 0);
  assert.strictEqual(outcome1.affinities.visionario, 100);

  // Response 2: chooses democratico on q_decision (1 pt) and democratico on q_crisis (2 pts)
  const profileResp2 = new SurveyResponse({
    surveyId: profileSurvey.id,
    answers: {
      q_decision: 'Pido opiniones a todos y buscamos consenso',
      q_crisis: 'Convoco una reunión urgente para debatir juntos'
    }
  });
  const outcome2 = profileResp2.calculateProfileResult(profileSurvey);
  assert.strictEqual(outcome2.resultProfile.id, 'democratico');
  assert.strictEqual(outcome2.profileScores.democratico, 3);

  // Analytics Engine for Profile Tests
  const profileAnalytics = AnalyticsEngine.computeSurveyAnalytics(profileSurvey, [
    { resultProfile: outcome1.resultProfile, profileScores: outcome1.profileScores },
    { resultProfile: outcome2.resultProfile, profileScores: outcome2.profileScores }
  ]);

  assert.ok(profileAnalytics.profileAnalytics);
  assert.strictEqual(profileAnalytics.profileAnalytics.totalEvaluated, 2);
  assert.strictEqual(profileAnalytics.profileAnalytics.breakdown.length, 3);
  console.log('  ✓ Perfiles y Arquetipos: cálculo de arquetipo ganador, afinidades y analíticas globales');

  return { passed: 9 };
}
