import { loadModule } from './loader.js';
// Test formatAnswerForExport
const { exports: data } = loadModule('data.js');
console.log('empty string:', JSON.stringify(data.formatAnswerForExport({}, '')));
console.log('null:', JSON.stringify(data.formatAnswerForExport({}, null)));
console.log('undefined:', JSON.stringify(data.formatAnswerForExport({}, undefined)));
// Test i18n keys
const { exports: i18n } = loadModule('i18n.js', {
  navigator: { language: 'es' },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  document: { querySelectorAll: () => [], getElementById: () => null }
});
const keysToTry = ['nav.home','feed.share','feed.emptyTitle','builder.addQuestion','survey.submit','take.submit','form.submit'];
for (const k of keysToTry) {
  console.log(`t('${k}') =`, i18n.t(k));
}
// Test getQuestionOptionLabels with object options
const { getQuestionOptionLabels } = data;
const result = getQuestionOptionLabels({ type: 'multi', options: [{ text: 'Uno' }, { label: 'Dos' }] });
console.log('multi options:', JSON.stringify(result));
