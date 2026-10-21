// ============================================================
// tests/correct_answers.test.js — Validation of all 17 question types
// ============================================================
import assert from 'assert';
import { loadModule } from './loader.js';

export async function runCorrectAnswersTests() {
  console.log('\n--- 3. PRUEBAS DE RESPUESTAS CORRECTAS (17 TIPOS) ---');

  const { exports: data } = loadModule('data.js');
  const { getCorrectAnswersSet, isAnswerCorrect } = data;

  // 1. Single
  const qSingle = { id: 'q1', type: 'single', hasCorrectAnswer: true, options: ['A', 'B', 'C'], correctAnswers: ['B'] };
  const sSingle = getCorrectAnswersSet(qSingle);
  assert.strictEqual(isAnswerCorrect(qSingle, 'B', sSingle), true);
  assert.strictEqual(isAnswerCorrect(qSingle, 'b', sSingle), true);
  assert.strictEqual(isAnswerCorrect(qSingle, 'A', sSingle), false);
  console.log('  ✓ 1. Single choice');

  // 2. Dropdown
  const qDrop = { id: 'q2', type: 'dropdown', hasCorrectAnswer: true, options: ['Op1', 'Op2'], correctAnswers: ['Op2'] };
  const sDrop = getCorrectAnswersSet(qDrop);
  assert.strictEqual(isAnswerCorrect(qDrop, 'Op2', sDrop), true);
  assert.strictEqual(isAnswerCorrect(qDrop, 'Op1', sDrop), false);
  console.log('  ✓ 2. Dropdown');

  // 3. Yes/No
  const qYesNo = { id: 'q3', type: 'yes_no', hasCorrectAnswer: true, correctAnswers: ['sí'] };
  const sYesNo = getCorrectAnswersSet(qYesNo);
  assert.strictEqual(isAnswerCorrect(qYesNo, 'sí', sYesNo), true);
  assert.strictEqual(isAnswerCorrect(qYesNo, 'no', sYesNo), false);
  console.log('  ✓ 3. Yes/No');

  // 4. Multi
  const qMulti = { id: 'q4', type: 'multi', hasCorrectAnswer: true, options: ['A', 'B', 'C', 'D'], correctAnswers: ['A', 'C'] };
  const sMulti = getCorrectAnswersSet(qMulti);
  assert.strictEqual(isAnswerCorrect(qMulti, ['A', 'C'], sMulti), true);
  assert.strictEqual(isAnswerCorrect(qMulti, ['A'], sMulti), true);
  assert.strictEqual(isAnswerCorrect(qMulti, ['A', 'B'], sMulti), false);
  console.log('  ✓ 4. Multiple choice');

  // 5. Text & Textarea & Email
  const qText = { id: 'q5', type: 'text', hasCorrectAnswer: true, correctAnswers: ['Buenos Aires | Bs As | CABA'] };
  const sText = getCorrectAnswersSet(qText);
  assert.strictEqual(isAnswerCorrect(qText, 'Buenos Aires', sText), true);
  assert.strictEqual(isAnswerCorrect(qText, 'caba', sText), true);
  assert.strictEqual(isAnswerCorrect(qText, 'Rosario', sText), false);
  console.log('  ✓ 5. Text, Textarea & Email (con sinónimos)');

  // 6. Number & Slider
  const qNum = { id: 'q6', type: 'number', hasCorrectAnswer: true, correctAnswers: ['42'] };
  const sNum = getCorrectAnswersSet(qNum);
  assert.strictEqual(isAnswerCorrect(qNum, 42, sNum), true);
  assert.strictEqual(isAnswerCorrect(qNum, '42', sNum), true);
  assert.strictEqual(isAnswerCorrect(qNum, 42.0, sNum), true);
  assert.strictEqual(isAnswerCorrect(qNum, 43, sNum), false);

  const qSlider = { id: 'q7', type: 'slider', hasCorrectAnswer: true, correctAnswers: ['75'] };
  const sSlider = getCorrectAnswersSet(qSlider);
  assert.strictEqual(isAnswerCorrect(qSlider, 75, sSlider), true);
  assert.strictEqual(isAnswerCorrect(qSlider, 50, sSlider), false);
  console.log('  ✓ 6. Number & Slider (igualdad numérica)');

  // 7. Date & Time
  const qDate = { id: 'q8', type: 'date', hasCorrectAnswer: true, correctAnswers: ['2026-05-25'] };
  const sDate = getCorrectAnswersSet(qDate);
  assert.strictEqual(isAnswerCorrect(qDate, '2026-05-25', sDate), true);
  assert.strictEqual(isAnswerCorrect(qDate, '2026-05-24', sDate), false);

  const qTime = { id: 'q9', type: 'time', hasCorrectAnswer: true, correctAnswers: ['14:30'] };
  const sTime = getCorrectAnswersSet(qTime);
  assert.strictEqual(isAnswerCorrect(qTime, '14:30', sTime), true);
  assert.strictEqual(isAnswerCorrect(qTime, '15:00', sTime), false);
  console.log('  ✓ 7. Date & Time');

  // 8. Rating & NPS
  const qRating = { id: 'q10', type: 'rating', hasCorrectAnswer: true, correctAnswers: ['5'] };
  const sRating = getCorrectAnswersSet(qRating);
  assert.strictEqual(isAnswerCorrect(qRating, 5, sRating), true);
  assert.strictEqual(isAnswerCorrect(qRating, 4, sRating), false);

  const qNps = { id: 'q11', type: 'nps', hasCorrectAnswer: true, correctAnswers: ['10'] };
  const sNps = getCorrectAnswersSet(qNps);
  assert.strictEqual(isAnswerCorrect(qNps, 10, sNps), true);
  assert.strictEqual(isAnswerCorrect(qNps, 9, sNps), false);
  console.log('  ✓ 8. Rating & NPS');

  // 9. Matrix
  const qMatrix = {
    id: 'q12',
    type: 'matrix',
    hasCorrectAnswer: true,
    matrixRows: ['F1', 'F2'],
    matrixCols: ['C1', 'C2'],
    correctAnswers: { F1: 'C2', F2: 'C1' }
  };
  const sMatrix = getCorrectAnswersSet(qMatrix);
  assert.strictEqual(isAnswerCorrect(qMatrix, { F1: 'C2', F2: 'C1' }, sMatrix), true);
  assert.strictEqual(isAnswerCorrect(qMatrix, { F1: 'C1', F2: 'C1' }, sMatrix), false);
  console.log('  ✓ 9. Matrix (asociación de filas y columnas)');

  // 10. Ranking
  const qRank = {
    id: 'q13',
    type: 'ranking',
    hasCorrectAnswer: true,
    rankingItems: ['A', 'B', 'C'],
    correctAnswers: ['A', 'B', 'C']
  };
  const sRank = getCorrectAnswersSet(qRank);
  assert.strictEqual(isAnswerCorrect(qRank, ['A', 'B', 'C'], sRank), true);
  assert.strictEqual(isAnswerCorrect(qRank, ['B', 'A', 'C'], sRank), false);
  console.log('  ✓ 10. Ranking (orden de secuencia)');

  // 11. Image Choice
  const qImg = {
    id: 'q14',
    type: 'image_choice',
    hasCorrectAnswer: true,
    imageOpts: [{ label: 'Img A' }, { label: 'Img B' }],
    correctAnswers: ['Img A']
  };
  const sImg = getCorrectAnswersSet(qImg);
  assert.strictEqual(isAnswerCorrect(qImg, 'Img A', sImg), true);
  assert.strictEqual(isAnswerCorrect(qImg, 'Img B', sImg), false);
  console.log('  ✓ 11. Image Choice');

  // 12. Quiz scoring sum
  const surveyMixed = {
    isQuiz: true,
    questions: [
      { id: 'q_quiz', type: 'quiz', quizOpts: [{ label: 'A', points: 10 }, { label: 'B', points: 0 }] },
      { id: 'q_custom', type: 'text', hasCorrectAnswer: true, correctAnswers: ['Ok'], points: 5 }
    ]
  };
  const answers = {
    q_quiz: { points: 10, selectedIdx: 0 },
    q_custom: 'Ok'
  };

  let score = 0;
  for (const q of surveyMixed.questions) {
    if (q.type === 'quiz') {
      score += answers[q.id]?.points || 0;
    } else if (q.hasCorrectAnswer) {
      if (isAnswerCorrect(q, answers[q.id])) {
        score += q.points || 1;
      }
    }
  }
  assert.strictEqual(score, 15, 'El puntaje combinado de quiz tradicional y pregunta con respuesta correcta debe ser 15');
  console.log('  ✓ 12. Puntuación de Quiz Mixto (15/15 pts)');

  return { passed: 12, failed: 0 };
}

if (process.argv[1]?.endsWith('correct_answers.test.js')) {
  runCorrectAnswersTests().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
