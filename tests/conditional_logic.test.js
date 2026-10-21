// ============================================================
// tests/conditional_logic.test.js — Conditional branching & cascades
// ============================================================
import assert from 'assert';
import { loadModule } from './loader.js';

export async function runConditionalLogicTests() {
  console.log('\n--- 4. PRUEBAS DEL MOTOR DE LÓGICA CONDICIONAL ---');

  const { exports: data } = loadModule('data.js');
  const { getVisibleQuestions, checkRuleMatch } = data;

  // Test 1: Operadores básicos en checkRuleMatch
  assert.strictEqual(checkRuleMatch('Sí', 'equals', 'sí'), true);
  assert.strictEqual(checkRuleMatch('No', 'equals', 'sí'), false);
  assert.strictEqual(checkRuleMatch('No', 'not_equals', 'sí'), true);
  assert.strictEqual(checkRuleMatch('Experto en JS', 'contains', 'JS'), true);
  assert.strictEqual(checkRuleMatch('Experto en Python', 'contains', 'JS'), false);
  assert.strictEqual(checkRuleMatch('Algo', 'answered', ''), true);
  assert.strictEqual(checkRuleMatch('', 'answered', ''), false);
  assert.strictEqual(checkRuleMatch(25, 'gte', '18'), true);
  assert.strictEqual(checkRuleMatch(15, 'lt', '18'), true);
  console.log('  ✓ Operadores básicos de coincidencia y normalización');

  // Test 2: Dependencias lineales y en cascada
  const questions = [
    { id: 'q1', text: '¿Tienes vehículo?' },
    {
      id: 'q2',
      text: '¿Qué tipo de vehículo?',
      condition: { questionId: 'q1', operator: 'equals', value: 'Sí' }
    },
    {
      id: 'q3',
      text: '¿Qué marca de auto?',
      condition: { questionId: 'q2', operator: 'equals', value: 'Auto' }
    }
  ];

  // Caso A: q1 no respondida -> sólo q1 visible
  let visible = getVisibleQuestions(questions, {});
  assert.deepStrictEqual([...visible], ['q1']);
  console.log('  ✓ Sin respuestas iniciales: sólo preguntas raíz visibles');

  // Caso B: q1 = 'No' -> q2 y q3 ocultas
  visible = getVisibleQuestions(questions, { q1: 'No' });
  assert.deepStrictEqual([...visible], ['q1']);
  console.log('  ✓ Condición no cumplida: preguntas dependientes ocultas');

  // Caso C: q1 = 'Sí' -> q1 y q2 visibles, q3 oculta
  visible = getVisibleQuestions(questions, { q1: 'Sí' });
  assert.deepStrictEqual([...visible], ['q1', 'q2']);
  console.log('  ✓ Condición cumplida: siguiente nivel visible');

  // Caso D: q1 = 'Sí', q2 = 'Auto' -> q1, q2 y q3 visibles
  visible = getVisibleQuestions(questions, { q1: 'Sí', q2: 'Auto' });
  assert.deepStrictEqual([...visible], ['q1', 'q2', 'q3']);
  console.log('  ✓ Cascada profunda activada correctamente');

  // Caso E: q1 cambia a 'No' teniendo respuestas en q2 y q3 -> q2 y q3 se ocultan de inmediato
  visible = getVisibleQuestions(questions, { q1: 'No', q2: 'Auto', q3: 'Toyota' });
  assert.deepStrictEqual([...visible], ['q1']);
  console.log('  ✓ Invalidez en cascada: al ocultarse el padre, los hijos se ocultan automáticamente');

  // Test 3: Reglas múltiples con conditionLogic ('all' y 'any')
  const multiRuleQ = [
    { id: 'qA', text: 'Edad' },
    { id: 'qB', text: 'País' },
    {
      id: 'qC_ALL',
      text: 'Votante en Argentina',
      conditionLogic: 'all',
      conditions: [
        { questionId: 'qA', operator: 'gte', value: '18' },
        { questionId: 'qB', operator: 'equals', value: 'Argentina' }
      ]
    },
    {
      id: 'qD_ANY',
      text: 'Descuento Joven o Extranjero',
      conditionLogic: 'any',
      conditions: [
        { questionId: 'qA', operator: 'lt', value: '25' },
        { questionId: 'qB', operator: 'not_equals', value: 'Argentina' }
      ]
    }
  ];

  // Solo cumple edad
  let resMulti = getVisibleQuestions(multiRuleQ, { qA: 20, qB: 'Chile' });
  assert.ok(!resMulti.has('qC_ALL'), 'AND no debe cumplirse');
  assert.ok(resMulti.has('qD_ANY'), 'OR debe cumplirse por edad < 25');

  // Cumple ambos
  resMulti = getVisibleQuestions(multiRuleQ, { qA: 30, qB: 'Argentina' });
  assert.ok(resMulti.has('qC_ALL'), 'AND debe cumplirse con ambos');
  assert.ok(!resMulti.has('qD_ANY'), 'OR no debe cumplirse');
  console.log('  ✓ Lógica combinada AND (all) y OR (any) evaluada con éxito');

  return { passed: 6, failed: 0 };
}

if (process.argv[1]?.endsWith('conditional_logic.test.js')) {
  runConditionalLogicTests().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
