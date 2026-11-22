// ============================================================
// tests/run_all.js — Master test runner for OPPROS test suite
// ============================================================
import { runSyntaxTests } from './syntax.test.js';
import { runParserTests } from './parser.test.js';
import { runCorrectAnswersTests } from './correct_answers.test.js';
import { runConditionalLogicTests } from './conditional_logic.test.js';
import { runBuilderFlowTests } from './builder_flow.test.js';
import { runAnalyticsTests } from './analytics.test.js';
import { runCoreClassesTests } from './core_classes.test.js';
import { runResilienceAndLockingTests } from './resilience_and_locking.test.js';
import { runSurveyLifecycleTests } from './survey_lifecycle.test.js';
import { runDataFormattingTests } from './data_formatting.test.js';
import { runEmbedQuestionTypesTests } from './embed_question_types.test.js';
import { runI18nAndFeedTests } from './i18n_and_feed.test.js';

async function main() {
  console.log('====================================================');
  console.log('🚀 INICIANDO SUITE COMPLETA DE PRUEBAS OPPROS');
  console.log('====================================================');

  const start = Date.now();
  let totalPassed = 0;
  let totalFailed = 0;

  const suites = [
    { name: 'Sintaxis de Archivos JS', fn: runSyntaxTests },
    { name: 'Parser & Serializador ESDL', fn: runParserTests },
    { name: 'Respuestas Correctas (17 tipos)', fn: runCorrectAnswersTests },
    { name: 'Motor de Lógica Condicional', fn: runConditionalLogicTests },
    { name: 'Flujo y Borrador del Constructor', fn: runBuilderFlowTests },
    { name: 'Motor de Analíticas y Reportes', fn: runAnalyticsTests },
    { name: 'Sistema de Clases y Modelos OPPROS', fn: runCoreClassesTests },
    { name: 'Resiliencia Anti-Rotura y Bloqueo de Funciones', fn: runResilienceAndLockingTests },
    { name: 'Ciclo de Vida y Estado de Encuestas', fn: runSurveyLifecycleTests },
    { name: 'Formato de Respuestas y Analíticas Avanzadas', fn: runDataFormattingTests },
    { name: 'Tipos de Preguntas en Embebido (17 tipos)', fn: runEmbedQuestionTypesTests },
    { name: 'Internacionalización (i18n) y Feed', fn: runI18nAndFeedTests },
  ];

  for (const suite of suites) {
    try {
      const res = await suite.fn();
      totalPassed += (res?.passed || 1);
    } catch (err) {
      console.error(`\n❌ ERROR EN SUITE "${suite.name}":\n`, err);
      totalFailed++;
    }
  }

  const duration = ((Date.now() - start) / 1000).toFixed(2);
  console.log('\n====================================================');
  if (totalFailed === 0) {
    console.log(`✅ TODAS LAS SUITES PASARON CON ÉXITO (${totalPassed} pruebas) en ${duration}s.`);
    console.log('====================================================\n');
    process.exit(0);
  } else {
    console.error(`❌ FALLARON ${totalFailed} SUITES DE PRUEBA.`);
    console.log('====================================================\n');
    process.exit(1);
  }
}

main();
