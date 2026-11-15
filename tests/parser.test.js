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

  // 3. Prueba de Tiempo Límite / Autoentrega
  const timeESDL = `
[ENCUESTA]
titulo: Examen Cronometrado con Autoentrega
tiempo_limite: 15 min

[PREGUNTAS]
Q: ¿Pregunta 1?
tipo: texto
`;
  const timeParsed = parseSurveyText(timeESDL);
  assert.strictEqual(timeParsed.survey.timeLimit, 900, '15 min deben ser 900 segundos');
  console.log('  ✓ Tiempo límite y autoentrega parseados correctamente (15 min -> 900s)');

  const timeSecsESDL = `
[ENCUESTA]
titulo: Test Rápido
autoentrega: 300 seg

[PREGUNTAS]
Q: ¿Pregunta?
tipo: texto
`;
  const timeSecsParsed = parseSurveyText(timeSecsESDL);
  assert.strictEqual(timeSecsParsed.survey.timeLimit, 300, '300 seg deben ser 300 segundos');
  console.log('  ✓ Alias autoentrega y segundos soportados (300 seg -> 300s)');

  // 4. Prueba de Rangos de Aprobación de Examen
  const examApprovalESDL = `
[ENCUESTA]
titulo: Examen de Historia
aprobacion: 60 | Aprobado: Pasaste la materia | Desaprobado: Tenés que recuperar

[PREGUNTAS]
Q: ¿Año de la Revolución de Mayo?
tipo: numero
correcta: 1810
puntos: 100
`;
  const examParsed = parseSurveyText(examApprovalESDL);
  assert.strictEqual(examParsed.survey.isQuiz, true, 'Debe activar isQuiz');
  assert.strictEqual(examParsed.survey.quizResults.length, 2, 'Debe generar 2 rangos (Desaprobado y Aprobado)');
  assert.strictEqual(examParsed.survey.quizResults[0].title, 'Desaprobado');
  assert.strictEqual(examParsed.survey.quizResults[0].maxScore, 59);
  assert.strictEqual(examParsed.survey.quizResults[1].title, 'Aprobado');
  assert.strictEqual(examParsed.survey.quizResults[1].minScore, 60);
  console.log('  ✓ Rangos automáticos de aprobación de examen configurados con éxito');

  // 5. Prueba de Rangos de Fandom / Tests de personalidad con títulos personalizados
  const fanTestESDL = `
[ENCUESTA]
titulo: ¿Qué tan fan de Star Wars sos?
duracion: 10m

[PREGUNTAS]
Q: ¿Quién es el padre de Luke Skywalker?
tipo: una opcion
opciones: Darth Vader | Obi-Wan | Yoda
correcta: Darth Vader
puntos: 5

Q: ¿En qué año se estrenó Episodio IV?
tipo: numero
correcta: 1977
puntos: 5

[RANGOS]
rango: 0-3 | Fan Casual | Has visto las películas pero no mucho más | #F59E0B
rango: 4-7 | Caballero Jedi | Conocés los personajes y la historia galáctica | #10B981
rango: 8-10 | Maestro Yoda | ¡Sos una enciclopedia viviente del universo Star Wars! | #6366F1
`;
  const fanParsed = parseSurveyText(fanTestESDL);
  assert.strictEqual(fanParsed.survey.timeLimit, 600, '10m debe ser 600 segundos');
  assert.strictEqual(fanParsed.survey.isQuiz, true, 'RANGOS debe activar isQuiz');
  assert.strictEqual(fanParsed.survey.quizResults.length, 3, 'Debe contener los 3 rangos de fandom');
  assert.strictEqual(fanParsed.survey.quizResults[0].title, 'Fan Casual');
  assert.strictEqual(fanParsed.survey.quizResults[0].minScore, 0);
  assert.strictEqual(fanParsed.survey.quizResults[0].maxScore, 3);
  assert.strictEqual(fanParsed.survey.quizResults[1].title, 'Caballero Jedi');
  assert.strictEqual(fanParsed.survey.quizResults[2].title, 'Maestro Yoda');
  assert.strictEqual(fanParsed.survey.quizResults[2].color, '#6366F1');
  console.log('  ✓ Rangos y títulos para test de fans parseados a la perfección');

  // Pruebas de Modo Paso a Paso (stepMode)
  const stepESDL = `
[ENCUESTA]
titulo: Encuesta Paso a Paso
paso_a_paso: si
[PREGUNTAS]
Q: Primera pregunta
tipo: texto
`;
  const stepParsed = parseSurveyText(stepESDL);
  assert.strictEqual(stepParsed.survey.stepMode, true, 'paso_a_paso: si debe activar stepMode');

  const defaultStepParsed = parseSurveyText(`[ENCUESTA]\ntitulo: Clásica\n[PREGUNTAS]\nQ: Pregunta\ntipo: texto`);
  assert.strictEqual(defaultStepParsed.survey.stepMode, false, 'stepMode debe ser false por defecto');

  const serializedStep = serializeSurvey(stepParsed.survey);
  assert.ok(serializedStep.includes('paso_a_paso: si'), 'serializeSurvey debe incluir paso_a_paso: si');

  const reParsedStep = parseSurveyText(serializedStep);
  assert.strictEqual(reParsedStep.survey.stepMode, true, 'El roundtrip de serialización debe conservar stepMode');
  console.log('  ✓ Modo paso a paso (stepMode) parseado y serializado correctamente');

  // Pruebas de Quiz con cualquier tipo y adaptabilidad universal
  const quizUniversalESDL = `
[ENCUESTA]
titulo: Examen Universal
ver_respuestas: si
[PREGUNTAS]
Q: Pregunta tipo quiz con opciones estándar
tipo: quiz
opciones: Madrid | París | Berlín
correcta: París
puntos: 10

Q: Pregunta tipo quiz que era matriz
tipo: quiz
filas: A | B
columnas: 1 | 2
correcta: A=1 | B=2
puntos: 5
`;
  const quizUniversalParsed = parseSurveyText(quizUniversalESDL);
  assert.strictEqual(quizUniversalParsed.survey.isQuiz, true, 'isQuiz debe inferirse automáticamente');
  assert.strictEqual(quizUniversalParsed.survey.allowReviewAnswers, true, 'ver_respuestas debe parsearse correctamente');
  
  const qQuizConverted = quizUniversalParsed.survey.questions[0];
  assert.ok(qQuizConverted.quizOpts && qQuizConverted.quizOpts.length === 3, 'quizOpts debe haberse autogenerado');
  assert.strictEqual(qQuizConverted.quizOpts[1].isCorrect, true);
  assert.strictEqual(qQuizConverted.quizOpts[1].points, 10);
  assert.strictEqual(qQuizConverted.quizOpts[0].points, 0);

  const qMatrixConverted = quizUniversalParsed.survey.questions[1];
  assert.strictEqual(qMatrixConverted.type, 'matrix', 'tipo: quiz con filas debe adaptarse a matrix');
  assert.strictEqual(qMatrixConverted.points, 5);
  console.log('  ✓ Quiz universal: cualquier tipo de pregunta soportado y autoadaptado con éxito');

  // Pruebas de tolerancia para IA: viñetas y letras multilínea
  const aiGeneratedESDL = `
[ENCUESTA]
titulo: Examen Generado por IA
[PREGUNTAS]
Q: ¿Cuál es la capital de Francia?
A) Madrid
B) París (correcta)
C) Roma
D) Berlín
puntos: 5

Q: ¿Cuál de estos es un lenguaje compilado?
- JavaScript
- Python
- Rust
- PHP
correcta: Rust
puntos: 4

Q: ¿En qué continente queda Egipto?
A: Asia
B: Europa
C: África
D: Oceanía
correcta: C
puntos: 3
`;
  const aiParsed = parseSurveyText(aiGeneratedESDL);
  assert.strictEqual(aiParsed.survey.questions.length, 3, 'Debe parsear las 3 preguntas generadas por IA');

  // Pregunta 1 con letras y marca (correcta)
  const qAI1 = aiParsed.survey.questions[0];
  assert.strictEqual(qAI1.type, 'single', 'Debe auto-promover a single');
  assert.strictEqual(qAI1.options.length, 4);
  assert.strictEqual(qAI1.options[1], 'París');
  assert.strictEqual(qAI1.correctAnswers[0], 'París');
  assert.strictEqual(qAI1.hasCorrectAnswer, true);

  // Pregunta 2 con viñetas '-'
  const qAI2 = aiParsed.survey.questions[1];
  assert.strictEqual(qAI2.type, 'single');
  assert.strictEqual(qAI2.options.length, 4);
  assert.strictEqual(qAI2.options[2], 'Rust');
  assert.strictEqual(qAI2.correctAnswers[0], 'Rust');

  // Pregunta 3 con 'A: ...' y 'correcta: C' normalizado a 'África'
  const qAI3 = aiParsed.survey.questions[2];
  assert.strictEqual(qAI3.type, 'single');
  assert.strictEqual(qAI3.options.length, 4);
  assert.strictEqual(qAI3.options[2], 'África');
  assert.strictEqual(qAI3.correctAnswers[0], 'África', 'correcta: C debe normalizarse al texto de la opción C');
  console.log('  ✓ Tolerancia IA: viñetas, letras A) B) C) y normalización de respuestas correctas');

  return { passed: 14, failed: 0 };
}

if (process.argv[1]?.endsWith('parser.test.js')) {
  runParserTests().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
