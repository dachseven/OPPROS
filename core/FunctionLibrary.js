// ============================================================
// core/FunctionLibrary.js — Central Mapped & Locked Function Library
// Immutable registry of all foundational OPPROS functions.
// Protected by recursive Object.freeze to guarantee runtime integrity.
// ============================================================

import { Survey } from './Survey.js';
import { Question } from './Question.js';
import { SurveyResponse } from './SurveyResponse.js';
import { ConditionEngine } from './ConditionEngine.js';
import { AnalyticsEngine } from './AnalyticsEngine.js';
import { ESDLParserEngine } from './ESDLParserEngine.js';

/**
 * Recursively freezes an object and its methods to prevent tampering or mutations.
 */
function deepFreeze(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  const propNames = Object.getOwnPropertyNames(obj);
  for (const name of propNames) {
    const value = obj[name];
    if (value && typeof value === 'object') {
      deepFreeze(value);
    }
  }
  return Object.freeze(obj);
}

/**
 * Escapes HTML characters safely.
 */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Construct Library
const rawLibrary = {
  version: '2.0.0',
  isLocked: true,

  // Domain Factories
  createSurvey: (data) => new Survey(data),
  createQuestion: (data) => new Question(data),
  createResponse: (data) => new SurveyResponse(data),

  // Validation
  validateSurvey: (survey) => {
    if (survey instanceof Survey) return survey.validate();
    return new Survey(survey).validate();
  },
  validateQuestion: (question) => {
    const q = question instanceof Question ? question : new Question(question);
    if (!q.text.trim()) return { valid: false, error: 'Texto de pregunta requerido' };
    return { valid: true };
  },
  validateAnswer: (question, answer) => {
    const q = question instanceof Question ? question : new Question(question);
    return q.validateAnswer(answer);
  },

  // ESDL DSL Operations
  parseESDL: (rawText) => ESDLParserEngine.parse(rawText),
  serializeESDL: (survey) => ESDLParserEngine.serialize(survey),

  // Condition & Logic Engine
  checkRuleMatch: (rawAnswer, operator, targetValue, sourceQ = null) =>
    ConditionEngine.checkRuleMatch(rawAnswer, operator, targetValue, sourceQ),
  getVisibleQuestions: (questions, answers) =>
    ConditionEngine.getVisibleQuestions(questions, answers),
  normalizeValue: (val) => ConditionEngine.normalize(val),

  // Scoring & Answer Checking
  isAnswerCorrect: (question, answer) => {
    const q = question instanceof Question ? question : new Question(question);
    return q.isAnswerCorrect(answer);
  },
  getCorrectAnswersSet: (question) => {
    const q = question instanceof Question ? question : new Question(question);
    return q.getCorrectAnswersSet();
  },
  getQuestionOptionLabels: (question) => {
    const q = question instanceof Question ? question : new Question(question);
    return q.getOptionLabels();
  },
  calculateResponseScore: (survey, response) => {
    const resp = response instanceof SurveyResponse ? response : new SurveyResponse(response);
    return resp.calculateScore(survey);
  },

  // Analytics & Metrics
  computeAnalytics: (survey, responses = [], feedback = []) =>
    AnalyticsEngine.computeSurveyAnalytics(survey, responses, feedback),
  calculateNPS: (survey, responses = []) =>
    AnalyticsEngine.calculateNPS(survey, responses),
  calculatePeakHours: (responses = []) =>
    AnalyticsEngine.calculatePeakHours(responses),
  calculateAcquisition: (responses = []) =>
    AnalyticsEngine.calculateAcquisition(responses),

  // Security & Sanitization
  sanitizeString: (str, maxLen = 500) => ESDLParserEngine.sanitizeStr(str, maxLen),
  sanitizeUrl: (url) => ESDLParserEngine.sanitizeUrl(url),
  sanitizeColor: (color) => ESDLParserEngine.sanitizeColor(color),
  escapeHtml: (str) => escapeHtml(str),

  // Lifecycle & Availability
  isSurveyOpen: (survey, count = 0) => {
    const s = survey instanceof Survey ? survey : new Survey(survey);
    return s.isOpen(count);
  },
  getSurveyClosedReason: (survey, count = 0) => {
    const s = survey instanceof Survey ? survey : new Survey(survey);
    return s.getClosedReason(count);
  },

  // Manifest of all locked functions
  getManifest: () => Object.freeze([
    { name: 'createSurvey', category: 'Domain Factory', signature: '(data: Object) => Survey' },
    { name: 'createQuestion', category: 'Domain Factory', signature: '(data: Object) => Question' },
    { name: 'createResponse', category: 'Domain Factory', signature: '(data: Object) => SurveyResponse' },
    { name: 'validateSurvey', category: 'Validation', signature: '(survey: Survey|Object) => { valid: boolean, errors: string[] }' },
    { name: 'validateQuestion', category: 'Validation', signature: '(question: Question|Object) => { valid: boolean, error?: string }' },
    { name: 'validateAnswer', category: 'Validation', signature: '(question: Question, answer: any) => { valid: boolean, error?: string }' },
    { name: 'parseESDL', category: 'ESDL Parser', signature: '(rawText: string) => { survey: Survey, errors: any[] }' },
    { name: 'serializeESDL', category: 'ESDL Serializer', signature: '(survey: Survey|Object) => string' },
    { name: 'checkRuleMatch', category: 'Logic Engine', signature: '(rawAnswer: any, operator: string, targetValue: any, sourceQ?: Object) => boolean' },
    { name: 'getVisibleQuestions', category: 'Logic Engine', signature: '(questions: Array, answers: Object) => Set<string>' },
    { name: 'normalizeValue', category: 'Logic Engine', signature: '(val: any) => string' },
    { name: 'isAnswerCorrect', category: 'Scoring', signature: '(question: Question|Object, answer: any, correctSet?: Set) => boolean' },
    { name: 'getCorrectAnswersSet', category: 'Scoring', signature: '(question: Question|Object) => Set<string>' },
    { name: 'getQuestionOptionLabels', category: 'Scoring', signature: '(question: Question|Object) => string[]' },
    { name: 'calculateResponseScore', category: 'Scoring', signature: '(survey: Survey|Object, response: SurveyResponse|Object) => Object' },
    { name: 'computeAnalytics', category: 'Analytics', signature: '(survey: Object, responses: Array, feedback?: Array) => Object' },
    { name: 'calculateNPS', category: 'Analytics', signature: '(survey: Object, responses: Array) => Object|null' },
    { name: 'calculatePeakHours', category: 'Analytics', signature: '(responses: Array) => Object' },
    { name: 'calculateAcquisition', category: 'Analytics', signature: '(responses: Array) => Object' },
    { name: 'sanitizeString', category: 'Security', signature: '(str: string, maxLen?: number) => string' },
    { name: 'sanitizeUrl', category: 'Security', signature: '(url: string) => string' },
    { name: 'sanitizeColor', category: 'Security', signature: '(color: string) => string' },
    { name: 'escapeHtml', category: 'Security', signature: '(str: string) => string' },
    { name: 'isSurveyOpen', category: 'Lifecycle', signature: '(survey: Object, count?: number) => boolean' },
    { name: 'getSurveyClosedReason', category: 'Lifecycle', signature: '(survey: Object, count?: number) => string|null' }
  ])
};

// Lock down the function library completely
export const FunctionLibrary = deepFreeze(rawLibrary);

// Attach to globalThis safely
if (typeof globalThis !== 'undefined') {
  try {
    Object.defineProperty(globalThis, 'OPPROS_FUNCTION_LIBRARY', {
      value: FunctionLibrary,
      writable: false,
      configurable: false,
      enumerable: true
    });
  } catch {
    // Already defined or restricted
  }
}
