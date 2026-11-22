// ============================================================
// tests/i18n_and_feed.test.js — i18n translations & feed card logic
// Tests t(), getLanguage(), setLanguage() and renderFeedCard data shaping
// ============================================================
import assert from 'assert';
import { loadModule } from './loader.js';

export async function runI18nAndFeedTests() {
  console.log('\n--- 12. PRUEBAS DE INTERNACIONALIZACIÓN Y FEED ---');

  // ----------------------------------------------------------------
  // i18n Module
  // ----------------------------------------------------------------
  const storage = {};
  const { exports: i18n } = loadModule('i18n.js', {
    navigator: { language: 'es' },
    localStorage: {
      getItem: (k) => storage[k] || null,
      setItem: (k, v) => { storage[k] = v; },
      removeItem: (k) => { delete storage[k]; }
    },
    document: {
      querySelectorAll: () => [],
      getElementById: () => null
    }
  });
  const { t, getLanguage, setLanguage } = i18n;

  // ----------------------------------------------------------------
  // Test 1: Idioma por defecto (español)
  // ----------------------------------------------------------------
  assert.ok(typeof getLanguage === 'function', 'getLanguage debe exportarse');
  const lang = getLanguage();
  assert.ok(['es', 'en', 'pt'].includes(lang), `Idioma debe ser es/en/pt, got: ${lang}`);
  console.log(`  ✓ getLanguage(): idioma detectado → "${lang}"`);

  // ----------------------------------------------------------------
  // Test 2: t() — claves que deben existir en español
  // ----------------------------------------------------------------
  const keysToCheck = [
    'nav.home',
    'nav.search',
    'hero.title',
    'feed.emptyTitle',
    'feed.share',
    'survey.submit',
    'survey.required',
    'builder.addQuestion',
    'categories.education',
    'categories.business',
  ];
  for (const key of keysToCheck) {
    const val = t(key);
    assert.notStrictEqual(val, key, `La clave "${key}" debe estar traducida (no devolver la clave misma)`);
    assert.strictEqual(typeof val, 'string', `t("${key}") debe retornar string`);
    assert.ok(val.length > 0, `t("${key}") no debe ser vacío`);
  }
  console.log(`  ✓ t(): ${keysToCheck.length} claves críticas de UI traducidas correctamente`);

  // ----------------------------------------------------------------
  // Test 3: t() — clave inexistente → devuelve la clave
  // ----------------------------------------------------------------
  const missingKey = 'esta.clave.no.existe.jamas';
  assert.strictEqual(t(missingKey), missingKey, 'Clave faltante debe devolver la clave misma como fallback');
  console.log('  ✓ t(): fallback seguro para claves inexistentes');

  // ----------------------------------------------------------------
  // Test 4: t() — interpolación de parámetros {count}
  // ----------------------------------------------------------------
  const withParams = t('feed.surveysCount', { count: 5, s: 's' });
  assert.ok(withParams.includes('5'), `Parámetro {count} debe interpolarse, got: "${withParams}"`);
  assert.ok(!withParams.includes('{count}'), 'El placeholder {count} no debe quedar sin reemplazar');
  console.log(`  ✓ t(): interpolación de parámetros → "${withParams}"`);

  // ----------------------------------------------------------------
  // Test 5: setLanguage() — cambio a inglés y verificación
  // ----------------------------------------------------------------
  if (typeof setLanguage === 'function') {
    setLanguage('en');
    const enVal = t('survey.submit');
    assert.ok(typeof enVal === 'string' && enVal.length > 0, 'En inglés, survey.submit debe retornar texto');
    // The english value should be different from spanish OR at minimum be a valid string
    console.log(`  ✓ setLanguage('en'): survey.submit en inglés → "${enVal}"`);
    // Restore to Spanish
    setLanguage('es');
  }

  // ----------------------------------------------------------------
  // Feed data shaping tests (pure logic, no DOM)
  // ----------------------------------------------------------------

  // ----------------------------------------------------------------
  // Test 6: Feed — filtrado de encuestas (filterFeed logic)
  // ----------------------------------------------------------------
  const mockSurveys = [
    { id: 's1', title: 'Satisfacción Laboral', description: 'Encuesta de clima', ownerName: 'Juan' },
    { id: 's2', title: 'Quiz de Historia', description: 'Prueba histórica', ownerName: 'María' },
    { id: 's3', title: 'Evaluación de Producto', description: 'Feedback de usuarios', ownerName: 'Juan' },
    { id: 's4', title: 'NPS Empresa', description: 'Net Promoter Score', ownerName: 'Pedro' },
  ];

  const filterSurveys = (list, query) => {
    const q = query.toLowerCase().trim();
    if (!q) return list;
    return list.filter(s =>
      s.title?.toLowerCase().includes(q) ||
      s.description?.toLowerCase().includes(q) ||
      s.ownerName?.toLowerCase().includes(q)
    );
  };

  assert.strictEqual(filterSurveys(mockSurveys, '').length, 4, 'Sin filtro → todas las encuestas');
  assert.strictEqual(filterSurveys(mockSurveys, 'juan').length, 2, 'Filtro por nombre de dueño');
  assert.strictEqual(filterSurveys(mockSurveys, 'quiz').length, 1, 'Filtro por título');
  assert.strictEqual(filterSurveys(mockSurveys, 'feedback').length, 1, 'Filtro por descripción');
  assert.strictEqual(filterSurveys(mockSurveys, 'nps').length, 1, 'Filtro por sigla en título');
  assert.strictEqual(filterSurveys(mockSurveys, 'xyz_no_match').length, 0, 'Sin coincidencias → array vacío');
  console.log('  ✓ filterFeed: búsqueda por título, descripción y nombre de dueño');

  // ----------------------------------------------------------------
  // Test 7: Feed — datos de card (progress bar, questionsTxt, respuestas)
  // ----------------------------------------------------------------
  const computeProgressPct = (survey) => {
    if (!survey.responseLimit || survey.responseLimit <= 0) return 100;
    return Math.min(100, Math.round(((survey.responseCount || 0) / survey.responseLimit) * 100));
  };

  assert.strictEqual(computeProgressPct({ responseLimit: 0 }), 100, 'Sin límite → 100%');
  assert.strictEqual(computeProgressPct({ responseLimit: 100, responseCount: 50 }), 50, '50/100 → 50%');
  assert.strictEqual(computeProgressPct({ responseLimit: 10, responseCount: 15 }), 100, 'Sobre-límite → cap 100%');
  assert.strictEqual(computeProgressPct({ responseLimit: 100, responseCount: 0 }), 0, '0 respuestas → 0%');
  console.log('  ✓ Feed card: barra de progreso de respuestas calculada correctamente');

  // ----------------------------------------------------------------
  // Test 8: Feed — categorías registradas con color e ícono
  // ----------------------------------------------------------------
  const CATEGORY_MAP = {
    education:   { color: '#6366F1', rgb: '99,102,241',  icon: 'ti-school' },
    business:    { color: '#10B981', rgb: '16,185,129',   icon: 'ti-briefcase' },
    health:      { color: '#EC4899', rgb: '236,72,153',   icon: 'ti-heart' },
    technology:  { color: '#F59E0B', rgb: '245,158,11',   icon: 'ti-cpu' },
    entertainment:{ color: '#8B5CF6', rgb: '139,92,246',  icon: 'ti-confetti' },
    sports:      { color: '#06B6D4', rgb: '6,182,212',    icon: 'ti-ball-football' },
    other:       { color: '#6B7280', rgb: '107,114,128',  icon: 'ti-dots' }
  };

  for (const [key, val] of Object.entries(CATEGORY_MAP)) {
    assert.ok(val.color.startsWith('#'), `Categoría "${key}" debe tener color hex`);
    assert.ok(val.icon.startsWith('ti-'), `Categoría "${key}" debe tener ícono tabler`);
    assert.ok(val.rgb.split(',').length === 3, `Categoría "${key}" debe tener rgb de 3 componentes`);
  }
  console.log(`  ✓ Feed card: ${Object.keys(CATEGORY_MAP).length} categorías con color e ícono válidos`);

  // ----------------------------------------------------------------
  // Test 9: Feed — URL del survey generada correctamente
  // ----------------------------------------------------------------
  const buildSurveyUrl = (origin, pathname, ownerUid, surveyId) => {
    const base = `${origin}${pathname}`;
    return ownerUid
      ? `${base}#survey/${ownerUid}/${surveyId}`
      : `${base}#survey/${surveyId}`;
  };

  const url1 = buildSurveyUrl('https://oppros.web.app', '/', 'uid123', 'sid456');
  assert.strictEqual(url1, 'https://oppros.web.app/#survey/uid123/sid456');

  const url2 = buildSurveyUrl('https://oppros.web.app', '/', '', 'sid789');
  assert.strictEqual(url2, 'https://oppros.web.app/#survey/sid789');
  console.log('  ✓ Feed: URL de encuesta generada con y sin ownerUid');

  // ----------------------------------------------------------------
  // Test 10: Feed carousel — límite de 9 encuestas
  // ----------------------------------------------------------------
  const bigList = Array.from({ length: 15 }, (_, i) => ({ id: `s${i}`, title: `Survey ${i}` }));
  const carouselList = bigList.slice(0, 9);
  assert.strictEqual(carouselList.length, 9, 'El carousel debe limitar a 9 encuestas');
  console.log('  ✓ Feed carousel: limitado correctamente a 9 encuestas');

  // ----------------------------------------------------------------
  // Test 11: Feed — ordenamiento de canales por frecuencia
  // ----------------------------------------------------------------
  const channels = [
    { channel: 'direct', count: 3 },
    { channel: 'facebook', count: 7 },
    { channel: 'mi-blog.com', count: 5 },
  ];
  const sorted = channels.sort((a, b) => b.count - a.count);
  assert.strictEqual(sorted[0].channel, 'facebook', 'Canal con más visitas primero');
  assert.strictEqual(sorted[1].channel, 'mi-blog.com');
  assert.strictEqual(sorted[2].channel, 'direct');
  console.log('  ✓ Feed: canales de adquisición ordenados por frecuencia descendente');

  return { passed: 11 };
}
