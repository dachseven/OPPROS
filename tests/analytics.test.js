// ============================================================
// tests/analytics.test.js — Analytics engine, NPS, and accuracy tests
// ============================================================
import assert from 'assert';
import { loadModule } from './loader.js';

export async function runAnalyticsTests() {
  console.log('\n--- 6. PRUEBAS DEL MOTOR DE ANALÍTICAS Y REPORTES ---');

  const { exports: data } = loadModule('data.js');
  const { computeSurveyAnalytics } = data;

  const mockSurvey = {
    id: 's_analytics',
    title: 'Encuesta de Satisfacción y Rendimiento',
    views: 100,
    questions: [
      { id: 'q_nps', type: 'nps', text: '¿Recomendarías nuestro producto?' },
      { id: 'q_rate', type: 'rating', text: 'Calificación general' },
      {
        id: 'q_eval',
        type: 'single',
        text: '¿Cuál es la respuesta correcta?',
        hasCorrectAnswer: true,
        options: ['Correcta', 'Incorrecta'],
        correctAnswers: ['Correcta']
      }
    ]
  };

  const mockResponses = [
    {
      id: 'r1',
      durationSeconds: 60,
      answers: { q_nps: 10, q_rate: 5, q_eval: 'Correcta' }
    },
    {
      id: 'r2',
      durationSeconds: 120,
      answers: { q_nps: 9, q_rate: 4, q_eval: 'Correcta' }
    },
    {
      id: 'r3',
      durationSeconds: 90,
      answers: { q_nps: 6, q_rate: 3, q_eval: 'Incorrecta' }
    },
    {
      id: 'r4',
      durationSeconds: 50,
      answers: { q_nps: 2, q_rate: 2, q_eval: 'Incorrecta' }
    }
  ];

  const analytics = computeSurveyAnalytics(mockSurvey, mockResponses);

  // 1. Total respuestas y tasa de abandono
  assert.strictEqual(analytics.totalResponses, 4);
  assert.ok(analytics.dropOffRateStr.includes('%'));
  console.log('  ✓ Conteo total de respuestas y tasa de abandono');

  // 2. Duración promedio calculada
  // (60 + 120 + 90 + 50) / 4 = 320 / 4 = 80 segundos = 1m 20s
  assert.strictEqual(analytics.avgDurationStr, '1m 20s');
  console.log('  ✓ Duración promedio formateada correctamente (1m 20s)');

  // 3. Métricas de NPS
  // Promotores (9-10): r1 (10), r2 (9) = 2 (50%)
  // Pasivos (7-8): 0 (0%)
  // Detractores (0-6): r3 (6), r4 (2) = 2 (50%)
  // NPS Score = %Promotores - %Detractores = 50 - 50 = 0
  assert.ok(analytics.npsData, 'Debe existir npsData');
  assert.strictEqual(analytics.npsData.score, 0);
  assert.strictEqual(analytics.npsData.promoters.count, 2);
  assert.strictEqual(analytics.npsData.detractors.count, 2);
  console.log('  ✓ Cálculo de NPS Score (Promotores vs Detractores)');

  // 4. Preguntas analizadas
  assert.strictEqual(analytics.questions.length, 3);
  console.log('  ✓ Resumen detallado de las 3 preguntas analizadas');

  return { passed: 4, failed: 0 };
}

if (process.argv[1]?.endsWith('analytics.test.js')) {
  runAnalyticsTests().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
