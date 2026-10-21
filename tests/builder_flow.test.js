// ============================================================
// tests/builder_flow.test.js — Builder interactions & draft lifecycle
// ============================================================
import assert from 'assert';
import { loadModule } from './loader.js';

export async function runBuilderFlowTests() {
  console.log('\n--- 5. PRUEBAS DEL FLUJO DEL CONSTRUCTOR (BUILDER) ---');

  let confirmAnswer = true;
  const storage = {};

  const { exports: builder, context } = loadModule('builder.js', {
    confirm: (msg) => confirmAnswer,
    localStorage: {
      getItem: (k) => storage[k] || null,
      setItem: (k, v) => { storage[k] = v; },
      removeItem: (k) => { delete storage[k]; }
    }
  });

  // 1. newSurvey siempre arranca en blanco
  storage['oppros_builder_draft'] = JSON.stringify({
    survey: { id: 'old_survey_draft', questions: [{ id: 'q1', text: 'Vieja' }] },
    savedAt: Date.now()
  });

  await context.exports.newSurvey();

  assert.strictEqual(storage['oppros_builder_draft'], undefined, 'El borrador anterior debe ser eliminado al iniciar nueva encuesta');
  assert.strictEqual(context.window.currentSurvey.questions.length, 0, 'La nueva encuesta debe tener 0 preguntas');
  assert.notStrictEqual(context.window.currentSurvey.id, 'old_survey_draft', 'El ID debe ser completamente nuevo');
  console.log('  ✓ newSurvey genera una encuesta limpia y vacía el borrador');

  // 2. Agregar preguntas de diferentes tipos
  context.window.addQuestion('text');
  context.window.addQuestion('single');
  context.window.addQuestion('matrix');
  assert.strictEqual(context.window.currentSurvey.questions.length, 3, 'Deben existir 3 preguntas añadidas');
  console.log('  ✓ Adición de preguntas al canvas sin errores');

  // 3. Configurar respuesta correcta en pregunta
  context.window.selectQuestion(1);
  context.window.toggleHasCorrectAnswer();
  context.window.setQuestionPoints(5);
  context.window.toggleCorrectOption('Opción 1', true);

  const qTarget = context.window.currentSurvey.questions[1];
  assert.strictEqual(qTarget.hasCorrectAnswer, true);
  assert.strictEqual(qTarget.points, 5);
  console.log('  ✓ Configuración de respuestas correctas y puntajes en el canvas');

  // 4. Probar resetBuilderSurvey con confirmación
  confirmAnswer = true;
  context.window.resetBuilderSurvey();
  assert.strictEqual(context.window.currentSurvey.questions.length, 0, 'resetBuilderSurvey confirmado debe reiniciar a 0 preguntas');
  console.log('  ✓ resetBuilderSurvey confirmado reinicia la encuesta a blanco');

  // 5. Probar resetBuilderSurvey con cancelación
  context.window.addQuestion('date');
  confirmAnswer = false;
  context.window.resetBuilderSurvey();
  assert.strictEqual(context.window.currentSurvey.questions.length, 1, 'Si se cancela el reinicio, las preguntas deben conservarse');
  console.log('  ✓ Cancelación de reinicio protege el trabajo actual');

  return { passed: 5, failed: 0 };
}

if (process.argv[1]?.endsWith('builder_flow.test.js')) {
  runBuilderFlowTests().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
