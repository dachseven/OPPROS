// ============================================================
// tests/parser.test.js — ESDL Parser & Serializer Comprehensive Test
// ============================================================
import assert from 'assert';
import { loadModule } from './loader.js';

export async function runParserTests() {
  console.log('\n--- 2. PRUEBAS DEL PARSER Y SERIALIZADOR ESDL ---');

  const { exports: parser } = loadModule('parser.js');
  const { parseSurveyText, serializeSurvey } = parser;

  const testESDL = `
[ENCUESTA]
titulo: Evaluación Integral de Prueba
descripcion: Encuesta para probar parsing y respuestas correctas
categoria: educacion
estado: active
visibilidad: public

[PREGUNTAS]
Q: ¿Cuál es el océano más grande del planeta?
tipo: una opcion
opciones: Pacífico | Atlántico | Índico | Ártico
correcta: Pacífico
puntos: 5

Q: Escribe las siglas de la capital federal de Argentina
tipo: texto
correcta: CABA | Bs As | Ciudad de Buenos Aires
puntos: 3

Q: ¿Cuáles de estos son lenguajes de programación?
tipo: multiple
opciones: Python | HTML | Rust | CSS
correcta: Python | Rust
puntos: 4

Q: Asocia cada país con su capital
tipo: matriz
filas: Argentina | Francia | Japón
columnas: Buenos Aires | París | Tokio
correcta: Argentina=Buenos Aires | Francia=París | Japón=Tokio
puntos: 6

Q: Ordena cronológicamente
tipo: ranking
elementos: Primero | Segundo | Tercero
correcta: Primero | Segundo | Tercero
puntos: 2

Q: ¿Cuántos lados tiene un pentágono?
tipo: numero
correcta: 5
puntos: 1

Q: Pregunta tradicional de Quiz
tipo: quiz
quiz_opciones: A=10 | B=0
`;

  // 1. Parse
  const parseResult = parseSurveyText(testESDL);
  assert.strictEqual(parseResult.errors.length, 0, `El parser no debería arrojar errores: ${JSON.stringify(parseResult.errors)}`);
  assert.strictEqual(parseResult.survey.questions.length, 7, 'Debe haber 7 preguntas');
  console.log('  ✓ Parseo de ESDL exitoso (7 preguntas, 0 errores)');

  const qs = JSON.parse(JSON.stringify(parseResult.survey.questions));

  // Single
  assert.strictEqual(qs[0].hasCorrectAnswer, true);
  assert.deepStrictEqual(qs[0].correctAnswers, ['Pacífico']);
  assert.strictEqual(qs[0].points, 5);
  console.log('  ✓ Opción única con respuesta correcta y puntos');

  // Text
  assert.strictEqual(qs[1].hasCorrectAnswer, true);
  assert.deepStrictEqual(qs[1].correctAnswers, ['CABA', 'Bs As', 'Ciudad de Buenos Aires']);
  assert.strictEqual(qs[1].points, 3);
  console.log('  ✓ Texto con sinónimos múltiples');

  // Multi
  assert.strictEqual(qs[2].hasCorrectAnswer, true);
  assert.deepStrictEqual(qs[2].correctAnswers, ['Python', 'Rust']);
  assert.strictEqual(qs[2].points, 4);
  console.log('  ✓ Selección múltiple con múltiples correctas');

  // Matrix
  assert.strictEqual(qs[3].hasCorrectAnswer, true);
  assert.deepStrictEqual(qs[3].correctAnswers, {
    Argentina: 'Buenos Aires',
    Francia: 'París',
    Japón: 'Tokio'
  });
  assert.strictEqual(qs[3].points, 6);
  console.log('  ✓ Matriz convertida a mapa clave=valor');

  // Ranking
  assert.strictEqual(qs[4].hasCorrectAnswer, true);
  assert.deepStrictEqual(qs[4].correctAnswers, ['Primero', 'Segundo', 'Tercero']);
  assert.strictEqual(qs[4].points, 2);
  console.log('  ✓ Ranking con orden correcto');

  // Number
  assert.strictEqual(qs[5].hasCorrectAnswer, true);
  assert.deepStrictEqual(qs[5].correctAnswers, ['5']);
  assert.strictEqual(qs[5].points, 1);
  console.log('  ✓ Número con respuesta exacta');

  // 2. Serialize and Re-parse
  const serialized = serializeSurvey(parseResult.survey);
  assert.ok(serialized.includes('correcta: Pacífico'), 'Debe serializar correcta');
  assert.ok(serialized.includes('puntos: 5'), 'Debe serializar puntos');
  assert.ok(serialized.includes('Argentina=Buenos Aires'), 'Debe serializar matriz asociativa');

  const reparseResult = parseSurveyText(serialized);
  assert.strictEqual(reparseResult.errors.length, 0);
  assert.strictEqual(reparseResult.survey.questions.length, 7);
  const reparseQs = JSON.parse(JSON.stringify(reparseResult.survey.questions));
  assert.deepStrictEqual(reparseQs[3].correctAnswers, qs[3].correctAnswers);
  console.log('  ✓ Serialización bidireccional y re-parseo sin pérdidas');

  return { passed: 7, failed: 0 };
}

if (process.argv[1]?.endsWith('parser.test.js')) {
  runParserTests().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
