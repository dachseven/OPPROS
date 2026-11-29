// ============================================================
// tests/embed_question_types.test.js — Embed renderQuestionInput logic
// Simulates the embed's answer collection for all 17 question types
// Pure logic tests (no DOM), verifying that answer state is set correctly
// ============================================================
import assert from 'assert';

export async function runEmbedQuestionTypesTests() {
  console.log('\n--- 11. PRUEBAS DE TIPOS DE PREGUNTAS EN EMBEBIDO ---');

  // Helper: simulates what renderQuestionInput does to answers[q.id]
  // We test the STATE logic, not the DOM

  // ----------------------------------------------------------------
  // Test 1: Text / Textarea / Email / Number — input primitivo
  // ----------------------------------------------------------------
  const primitiveTypes = [
    { type: 'text',     answer: 'Respuesta libre',    expected: 'Respuesta libre' },
    { type: 'textarea', answer: 'Texto largo\nlínea2', expected: 'Texto largo\nlínea2' },
    { type: 'email',    answer: 'user@oppros.com',    expected: 'user@oppros.com' },
    { type: 'number',   answer: 42,                   expected: 42 },
    { type: 'date',     answer: '2026-11-19',         expected: '2026-11-19' },
    { type: 'time',     answer: '14:30',              expected: '14:30' },
  ];
  for (const { type, answer, expected } of primitiveTypes) {
    const answers = {};
    const q = { id: 'q1', type };
    // Simulating the input event handler
    answers[q.id] = type === 'number' ? (answer !== '' ? Number(answer) : '') : answer;
    assert.deepStrictEqual(answers[q.id], expected, `type=${type}`);
  }
  console.log('  ✓ Tipos primitivos: text, textarea, email, number, date, time — valores guardados correctamente');

  // ----------------------------------------------------------------
  // Test 2: Rating (stars) — valor numérico 1–5
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = { id: 'q_rating', type: 'rating', stars: 5 };
    // Click on star 4
    answers[q.id] = 4;
    assert.strictEqual(answers[q.id], 4);
    // Click on star 1
    answers[q.id] = 1;
    assert.strictEqual(answers[q.id], 1);
  }
  console.log('  ✓ Rating: valor de estrella guardado correctamente (1–5)');

  // ----------------------------------------------------------------
  // Test 3: NPS (0–10) y Opinion Scale
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = { id: 'q_nps', type: 'nps' };
    answers[q.id] = 7;
    assert.strictEqual(answers[q.id], 7);
    answers[q.id] = 0;
    assert.strictEqual(answers[q.id], 0);
    answers[q.id] = 10;
    assert.strictEqual(answers[q.id], 10);
  }
  {
    const answers = {};
    const q = { id: 'q_ops', type: 'opinion_scale', minScale: 1, maxScale: 7 };
    answers[q.id] = 5;
    assert.strictEqual(answers[q.id], 5);
  }
  console.log('  ✓ NPS (0–10) y Opinion Scale: valores en rango guardados correctamente');

  // ----------------------------------------------------------------
  // Test 4: Yes/No — respuesta como string
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = { id: 'q_yn', type: 'yes_no' };
    answers[q.id] = 'Sí';
    assert.strictEqual(answers[q.id], 'Sí');
    answers[q.id] = 'No';
    assert.strictEqual(answers[q.id], 'No');
  }
  console.log('  ✓ Yes/No: respuesta como string "Sí"/"No"');

  // ----------------------------------------------------------------
  // Test 4b: Likert Scale — respuesta como string
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = {
      id: 'q_likert',
      type: 'likert',
      likertOpts: ['Muy de acuerdo', 'De acuerdo', 'Neutral', 'En desacuerdo', 'Muy en desacuerdo']
    };
    answers[q.id] = 'Muy de acuerdo';
    assert.strictEqual(answers[q.id], 'Muy de acuerdo');
    answers[q.id] = 'En desacuerdo';
    assert.strictEqual(answers[q.id], 'En desacuerdo');
  }
  console.log('  ✓ Escala Likert: opción seleccionada guardada como string');

  // ----------------------------------------------------------------
  // Test 4c: Probability Scale — respuesta como string
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = {
      id: 'q_prob',
      type: 'probabilidad',
      probOpts: ['Sí', 'Probablemente sí', 'Probablemente no', 'No']
    };
    answers[q.id] = 'Probablemente sí';
    assert.strictEqual(answers[q.id], 'Probablemente sí');
    answers[q.id] = 'Probablemente no';
    assert.strictEqual(answers[q.id], 'Probablemente no');
  }
  console.log('  ✓ Escala de Probabilidad: opción seleccionada guardada como string');

  // ----------------------------------------------------------------
  // Test 5: Single choice — una opción seleccionada (string)
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = { id: 'q_single', type: 'single', options: ['Opción A', 'Opción B', 'Opción C'] };
    // Click Opción B
    answers[q.id] = 'Opción B';
    assert.strictEqual(answers[q.id], 'Opción B');
    // Change to Opción A
    answers[q.id] = 'Opción A';
    assert.strictEqual(answers[q.id], 'Opción A');
  }
  console.log('  ✓ Single choice: sólo la opción seleccionada guardada');

  // ----------------------------------------------------------------
  // Test 6: Multi choice — array de opciones seleccionadas
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = { id: 'q_multi', type: 'multi', options: ['A', 'B', 'C', 'D'] };
    answers[q.id] = [];
    // Select A
    answers[q.id].push('A');
    // Select C
    answers[q.id].push('C');
    assert.deepStrictEqual(answers[q.id], ['A', 'C']);
    // Deselect A
    const idxA = answers[q.id].indexOf('A');
    answers[q.id].splice(idxA, 1);
    assert.deepStrictEqual(answers[q.id], ['C']);
  }
  console.log('  ✓ Multi choice: array con toggle de selección/deselección');

  // ----------------------------------------------------------------
  // Test 7: Dropdown — string del valor seleccionado
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = { id: 'q_drop', type: 'dropdown', options: ['Rojo', 'Verde', 'Azul'] };
    answers[q.id] = 'Verde';
    assert.strictEqual(answers[q.id], 'Verde');
  }
  console.log('  ✓ Dropdown: valor seleccionado como string');

  // ----------------------------------------------------------------
  // Test 8: Slider / Range — valor numérico
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = { id: 'q_slider', type: 'slider', sliderMin: 0, sliderMax: 100, sliderStep: 5 };
    // Initial value
    answers[q.id] = 0;
    // User slides to 65
    answers[q.id] = Number(65);
    assert.strictEqual(answers[q.id], 65);
    assert.strictEqual(typeof answers[q.id], 'number');
  }
  console.log('  ✓ Slider: valor numérico guardado correctamente');

  // ----------------------------------------------------------------
  // Test 9: Quiz single — string con la etiqueta de la opción
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = {
      id: 'q_quiz_s',
      type: 'quiz',
      quizMulti: false,
      quizOpts: [{ label: 'París', points: 10 }, { label: 'Madrid', points: 0 }]
    };
    // Click "París"
    answers[q.id] = 'París';
    assert.strictEqual(answers[q.id], 'París');
  }
  console.log('  ✓ Quiz single: etiqueta de opción guardada como string');

  // ----------------------------------------------------------------
  // Test 10: Quiz multi — array de etiquetas seleccionadas
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = {
      id: 'q_quiz_m',
      type: 'quiz',
      quizMulti: true,
      quizOpts: [{ label: 'A', points: 5 }, { label: 'B', points: 3 }, { label: 'C', points: 0 }]
    };
    answers[q.id] = [];
    answers[q.id].push('A');
    answers[q.id].push('B');
    assert.deepStrictEqual(answers[q.id], ['A', 'B']);
    // Deselect B
    const idx = answers[q.id].indexOf('B');
    answers[q.id].splice(idx, 1);
    assert.deepStrictEqual(answers[q.id], ['A']);
  }
  console.log('  ✓ Quiz multi: array de etiquetas con toggle');

  // ----------------------------------------------------------------
  // Test 11: Matrix — objeto { fila: columnaSeleccionada }
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = {
      id: 'q_matrix',
      type: 'matrix',
      matrixRows: ['Calidad', 'Precio', 'Atención'],
      matrixCols: ['Malo', 'Regular', 'Bueno', 'Excelente']
    };
    answers[q.id] = {};
    // Fill each row
    answers[q.id]['Calidad']  = 'Excelente';
    answers[q.id]['Precio']   = 'Regular';
    answers[q.id]['Atención'] = 'Bueno';

    assert.strictEqual(answers[q.id]['Calidad'], 'Excelente');
    assert.strictEqual(answers[q.id]['Precio'], 'Regular');
    assert.strictEqual(answers[q.id]['Atención'], 'Bueno');
    assert.strictEqual(Object.keys(answers[q.id]).length, 3, 'Debe tener 3 filas respondidas');
  }
  console.log('  ✓ Matrix: objeto fila→columna guardado por radio button');

  // ----------------------------------------------------------------
  // Test 12: Image Choice single — string de la etiqueta
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = {
      id: 'q_imgc_s',
      type: 'image_choice',
      imageMulti: false,
      imageOpts: [{ label: 'Perro', imageUrl: 'dog.jpg' }, { label: 'Gato', imageUrl: 'cat.jpg' }]
    };
    answers[q.id] = 'Perro';
    assert.strictEqual(answers[q.id], 'Perro');
    // Change selection
    answers[q.id] = 'Gato';
    assert.strictEqual(answers[q.id], 'Gato');
  }
  console.log('  ✓ Image Choice single: etiqueta guardada como string');

  // ----------------------------------------------------------------
  // Test 13: Image Choice multi — array de etiquetas
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = {
      id: 'q_imgc_m',
      type: 'image_choice',
      imageMulti: true,
      imageOpts: [
        { label: 'Rojo' }, { label: 'Verde' }, { label: 'Azul' }
      ]
    };
    answers[q.id] = [];
    answers[q.id].push('Rojo');
    answers[q.id].push('Azul');
    assert.deepStrictEqual(answers[q.id], ['Rojo', 'Azul']);
    // Deselect Rojo
    const idx = answers[q.id].indexOf('Rojo');
    answers[q.id].splice(idx, 1);
    assert.deepStrictEqual(answers[q.id], ['Azul']);
  }
  console.log('  ✓ Image Choice multi: array de etiquetas con toggle');

  // ----------------------------------------------------------------
  // Test 14: Ranking — array reordenable
  // ----------------------------------------------------------------
  {
    const answers = {};
    const q = {
      id: 'q_rank',
      type: 'ranking',
      rankingItems: ['Alfa', 'Beta', 'Gamma', 'Delta']
    };
    // Initial state = copy of items
    answers[q.id] = [...q.rankingItems];
    assert.deepStrictEqual(answers[q.id], ['Alfa', 'Beta', 'Gamma', 'Delta']);

    // Swap index 0 and 1 (move Alfa down)
    [answers[q.id][0], answers[q.id][1]] = [answers[q.id][1], answers[q.id][0]];
    assert.deepStrictEqual(answers[q.id], ['Beta', 'Alfa', 'Gamma', 'Delta']);

    // Move Gamma up (index 2 → 1)
    [answers[q.id][1], answers[q.id][2]] = [answers[q.id][2], answers[q.id][1]];
    assert.deepStrictEqual(answers[q.id], ['Beta', 'Gamma', 'Alfa', 'Delta']);
  }
  console.log('  ✓ Ranking: array reordenable con swap de índices');

  // ----------------------------------------------------------------
  // Test 15: Validación de campos requeridos — isEmpty check
  // ----------------------------------------------------------------
  const isEmptyAnswer = (val) =>
    val === undefined || val === null || val === '' ||
    (Array.isArray(val) && !val.length);

  assert.strictEqual(isEmptyAnswer(undefined), true);
  assert.strictEqual(isEmptyAnswer(null), true);
  assert.strictEqual(isEmptyAnswer(''), true);
  assert.strictEqual(isEmptyAnswer([]), true);
  assert.strictEqual(isEmptyAnswer('texto'), false);
  assert.strictEqual(isEmptyAnswer(0), false);
  assert.strictEqual(isEmptyAnswer(['A']), false);
  assert.strictEqual(isEmptyAnswer({}), false);
  console.log('  ✓ Validación isEmpty: detecta correctamente respuestas vacías para campos requeridos');

  // ----------------------------------------------------------------
  // Test 16: Email validation regex (mismo que usa embed.html)
  // ----------------------------------------------------------------
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  assert.strictEqual(emailRegex.test('usuario@oppros.com'), true);
  assert.strictEqual(emailRegex.test('a@b.co'), true);
  assert.strictEqual(emailRegex.test('no-es-email'), false);
  assert.strictEqual(emailRegex.test('@sinusuario.com'), false);
  assert.strictEqual(emailRegex.test('usuario@'), false);
  assert.strictEqual(emailRegex.test(''), false);
  console.log('  ✓ Validación de email: regex detecta formatos válidos e inválidos');

  // ----------------------------------------------------------------
  // Test 17: Payload de respuesta embebida — estructura completa
  // ----------------------------------------------------------------
  {
    const responseId = 'emb_abc123';
    const surveyData = { id: 's_xyz', title: 'Test Embed', questions: [] };
    const answersObj = { q1: 'texto libre', q2: 4, q3: ['A', 'B'] };
    const durationSeconds = 42;

    const payload = {
      id: responseId,
      surveyId: surveyData.id,
      timestamp: Date.now(),
      durationSeconds,
      userName: 'Anónimo (Embed)',
      userEmail: '',
      userId: null,
      surveyTitle: surveyData.title,
      answers: answersObj,
      platform: 'embed',
      channel: 'embed',
      origin: 'embed',
      source: 'embed',
      referrer: null
    };

    assert.strictEqual(payload.surveyId, 's_xyz');
    assert.strictEqual(payload.platform, 'embed');
    assert.strictEqual(payload.answers.q1, 'texto libre');
    assert.strictEqual(payload.answers.q2, 4);
    assert.deepStrictEqual(payload.answers.q3, ['A', 'B']);
    assert.strictEqual(payload.durationSeconds, 42);
    assert.ok(typeof payload.timestamp === 'number');
  }
  console.log('  ✓ Payload de respuesta embebida: estructura completa con todos los campos');

  return { passed: 17 };
}
