// ============================================================
// tests/data_formatting.test.js — formatAnswerForExport & computeSurveyAnalytics
// Tests serialización de todos los tipos de respuesta y analíticas avanzadas
// ============================================================
import assert from 'assert';
import { loadModule } from './loader.js';

export async function runDataFormattingTests() {
  console.log('\n--- 10. PRUEBAS DE FORMATO DE RESPUESTAS Y ANALÍTICAS AVANZADAS ---');

  const { exports: data } = loadModule('data.js');
  const { formatAnswerForExport, computeSurveyAnalytics } = data;

  // ----------------------------------------------------------------
  // Test 1: formatAnswerForExport — valores vacíos / nulos
  // ----------------------------------------------------------------
  assert.strictEqual(formatAnswerForExport({}, undefined), 'Sin respuesta');
  assert.strictEqual(formatAnswerForExport({}, null), 'Sin respuesta');
  assert.strictEqual(formatAnswerForExport({}, ''), 'Sin respuesta');
  console.log('  ✓ formatAnswerForExport: valores vacíos → "Sin respuesta"');

  // ----------------------------------------------------------------
  // Test 2: formatAnswerForExport — tipos primitivos
  // ----------------------------------------------------------------
  assert.strictEqual(formatAnswerForExport({ type: 'text' }, 'Hola mundo'), 'Hola mundo');
  assert.strictEqual(formatAnswerForExport({ type: 'number' }, 42), '42');
  assert.strictEqual(formatAnswerForExport({ type: 'date' }, '2026-11-19'), '2026-11-19');
  assert.strictEqual(formatAnswerForExport({ type: 'time' }, '14:30'), '14:30');
  assert.strictEqual(formatAnswerForExport({ type: 'email' }, 'test@oppros.com'), 'test@oppros.com');
  assert.strictEqual(formatAnswerForExport({ type: 'rating' }, 4), '4');
  assert.strictEqual(formatAnswerForExport({ type: 'nps' }, 9), '9');
  assert.strictEqual(formatAnswerForExport({ type: 'yes_no' }, 'Sí'), 'Sí');
  console.log('  ✓ formatAnswerForExport: tipos primitivos (text, number, date, time, email, rating, nps, yes_no)');

  // ----------------------------------------------------------------
  // Test 3: formatAnswerForExport — arrays (multi-choice, ranking, image multi)
  // ----------------------------------------------------------------
  assert.strictEqual(
    formatAnswerForExport({ type: 'multi' }, ['A', 'B', 'C']),
    'A; B; C'
  );
  assert.strictEqual(
    formatAnswerForExport({ type: 'ranking' }, ['Primero', 'Segundo', 'Tercero']),
    'Primero; Segundo; Tercero'
  );
  assert.strictEqual(
    formatAnswerForExport({ type: 'image_choice' }, ['Imagen A', 'Imagen C']),
    'Imagen A; Imagen C'
  );
  assert.strictEqual(formatAnswerForExport({ type: 'multi' }, []), 'Sin respuesta');
  console.log('  ✓ formatAnswerForExport: arrays (multi, ranking, image_choice multi)');

  // ----------------------------------------------------------------
  // Test 4: formatAnswerForExport — Quiz single choice
  // ----------------------------------------------------------------
  const qQuizSingle = {
    type: 'quiz',
    quizOpts: [{ label: 'París', points: 10 }, { label: 'Madrid', points: 0 }]
  };
  const quizSingleAns = { selectedIdx: 0, points: 10 };
  const result = formatAnswerForExport(qQuizSingle, quizSingleAns);
  assert.ok(result.includes('París'), 'debe incluir la etiqueta de la opción');
  assert.ok(result.includes('+10 pts'), 'debe incluir los puntos');
  console.log('  ✓ formatAnswerForExport: Quiz single (label + pts)');

  // ----------------------------------------------------------------
  // Test 5: formatAnswerForExport — Quiz multi choice
  // ----------------------------------------------------------------
  const qQuizMulti = {
    type: 'quiz',
    quizOpts: [{ label: 'A', points: 5 }, { label: 'B', points: 3 }, { label: 'C', points: 0 }]
  };
  const quizMultiAns = { selectedIdxs: [0, 1], points: 8 };
  const resultM = formatAnswerForExport(qQuizMulti, quizMultiAns);
  assert.ok(resultM.includes('A'), 'debe incluir opción A');
  assert.ok(resultM.includes('B'), 'debe incluir opción B');
  assert.ok(resultM.includes('+8 pts'), 'debe incluir 8 puntos totales');
  console.log('  ✓ formatAnswerForExport: Quiz multi (labels + pts totales)');

  // ----------------------------------------------------------------
  // Test 6: formatAnswerForExport — Matrix como objeto row→col
  // ----------------------------------------------------------------
  const qMatrix = { type: 'matrix', matrixRows: ['F1', 'F2'], matrixCols: ['C1', 'C2'] };
  const matrixAns = { F1: 'C2', F2: 'C1' };
  const matrixResult = formatAnswerForExport(qMatrix, matrixAns);
  assert.ok(matrixResult.includes('F1:C2'), `Matrix debe incluir F1:C2, got: ${matrixResult}`);
  assert.ok(matrixResult.includes('F2:C1'), 'Matrix debe incluir F2:C1');
  console.log('  ✓ formatAnswerForExport: Matrix (pares fila:col)');

  // ----------------------------------------------------------------
  // Test 7: computeSurveyAnalytics — adquisición por plataforma
  // ----------------------------------------------------------------
  const surveyBase = {
    questions: [{ id: 'q1', type: 'text', text: 'Texto libre' }]
  };

  const now = new Date();
  const makeTimestamp = (hour) => {
    const d = new Date(now);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };

  const responses = [
    { platform: 'app', channel: 'direct', durationSeconds: 30, timestamp: makeTimestamp(9), answers: { q1: 'R1' } },
    { platform: 'embed', channel: 'mi-blog.com', durationSeconds: 60, timestamp: makeTimestamp(14), answers: { q1: 'R2' } },
    { platform: 'popup', channel: 'mi-blog.com', durationSeconds: 45, timestamp: makeTimestamp(20), answers: {} },
    { platform: 'app', channel: 'facebook', durationSeconds: 20, timestamp: makeTimestamp(3), answers: { q1: 'R4' } },
  ];

  const analytics = computeSurveyAnalytics(surveyBase, responses);
  assert.strictEqual(analytics.totalResponses, 4);
  assert.strictEqual(analytics.acquisition.platforms.app.count, 2);
  assert.strictEqual(analytics.acquisition.platforms.embed.count, 1);
  assert.strictEqual(analytics.acquisition.platforms.popup.count, 1);
  console.log('  ✓ computeSurveyAnalytics: plataformas de adquisición (app, embed, popup)');

  // ----------------------------------------------------------------
  // Test 8: computeSurveyAnalytics — canales de origen
  // ----------------------------------------------------------------
  const channels = analytics.acquisition.channels;
  const blogChannel = channels.find(c => c.channel === 'mi-blog.com');
  assert.ok(blogChannel, 'canal mi-blog.com debe estar presente');
  assert.strictEqual(blogChannel.count, 2, 'mi-blog.com aparece 2 veces (embed + popup)');
  const fbChannel = channels.find(c => c.channel === 'facebook');
  assert.ok(fbChannel, 'canal facebook debe estar presente');
  assert.strictEqual(fbChannel.count, 1);
  console.log('  ✓ computeSurveyAnalytics: canales de origen agrupados correctamente');

  // ----------------------------------------------------------------
  // Test 9: computeSurveyAnalytics — horas pico por franja horaria
  // ----------------------------------------------------------------
  // hour 9 → mañana, hour 14 → tarde, hour 20 → noche, hour 3 → madrugada
  assert.strictEqual(analytics.peakHours.manana.count, 1);
  assert.strictEqual(analytics.peakHours.tarde.count, 1);
  assert.strictEqual(analytics.peakHours.noche.count, 1);
  assert.strictEqual(analytics.peakHours.madrugada.count, 1);
  console.log('  ✓ computeSurveyAnalytics: horas pico (mañana, tarde, noche, madrugada)');

  // ----------------------------------------------------------------
  // Test 10: computeSurveyAnalytics — duración promedio
  // ----------------------------------------------------------------
  // avg = (30+60+45+20)/4 = 38.75 ≈ 39s
  assert.strictEqual(analytics.avgDurationSec, 39);
  assert.strictEqual(analytics.avgDurationStr, '39s');
  console.log('  ✓ computeSurveyAnalytics: duración promedio calculada correctamente (39s)');

  // ----------------------------------------------------------------
  // Test 11: computeSurveyAnalytics — tasa de abandono (drop-off)
  // ----------------------------------------------------------------
  // 4 responses × 1 question = 4 expected; 3 answered (popup has empty answers)
  // dropRate = round((4-3)/4 * 100) = 25%
  assert.strictEqual(analytics.dropOffRateStr, '25%', `drop-off debe ser 25%, got ${analytics.dropOffRateStr}`);
  console.log('  ✓ computeSurveyAnalytics: tasa de abandono 25% calculada correctamente');

  // ----------------------------------------------------------------
  // Test 12: computeSurveyAnalytics — quiz con puntajes
  // ----------------------------------------------------------------
  const quizSurvey = {
    isQuiz: true,
    questions: [{ id: 'q1', type: 'quiz', quizOpts: [{ label: 'A', points: 10 }] }]
  };
  const quizResponses = [
    { quizScore: 10, durationSeconds: 20 },
    { quizScore: 5, durationSeconds: 30 },
    { quizScore: 10, durationSeconds: 25 }
  ];
  const quizAnalytics = computeSurveyAnalytics(quizSurvey, quizResponses);
  assert.strictEqual(quizAnalytics.totalResponses, 3);
  assert.strictEqual(parseFloat(quizAnalytics.avgQuizScore), 8.3);
  console.log('  ✓ computeSurveyAnalytics: promedio de puntaje quiz 8.3/10');

  // ----------------------------------------------------------------
  // Test 13: computeSurveyAnalytics — NPS detallado
  // ----------------------------------------------------------------
  const npsSurvey = {
    questions: [{ id: 'q_nps', type: 'nps', text: 'NPS Score' }]
  };
  const npsResponses = [
    { answers: { q_nps: 10 } }, // promotor
    { answers: { q_nps: 9 } },  // promotor
    { answers: { q_nps: 7 } },  // pasivo
    { answers: { q_nps: 6 } },  // detractor
    { answers: { q_nps: 2 } },  // detractor
  ];
  const npsAnalytics = computeSurveyAnalytics(npsSurvey, npsResponses);
  // npsData is at the top level
  assert.ok(npsAnalytics.npsData, 'npsData debe estar presente');
  assert.strictEqual(npsAnalytics.npsData.promoters.count, 2, '2 promotores (9 y 10)');
  assert.strictEqual(npsAnalytics.npsData.passives.count, 1, '1 pasivo (7)');
  assert.strictEqual(npsAnalytics.npsData.detractors.count, 2, '2 detractores (6 y 2)');
  // NPS = %Promotors - %Detractors = round(2/5*100) - round(2/5*100) = 40 - 40 = 0
  assert.strictEqual(npsAnalytics.npsData.score, 0, `NPS score esperado 0, got ${npsAnalytics.npsData.score}`);
  console.log('  ✓ computeSurveyAnalytics: NPS Score (0), promotores(2), pasivos(1), detractores(2)');

  return { passed: 13 };
}
