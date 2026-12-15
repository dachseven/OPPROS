// ============================================================
// data.js — Data layer: encuestas por usuario + helpers
// Estructura Firestore: users/{uid}/surveys/{id}/responses/{rid}
// ============================================================

import {
  fetchSurveys, fetchSurvey, saveSurveyToDb, deleteSurveyFromDb,
  fetchResponses, saveResponse, updateResponseInDb,
  deleteResponseFromDb, hasUserResponded, fetchPublicSurveys,
  fetchSurveysByOwner, fetchAllSurveysAdmin, fetchResponsesByUser,
  addFeedbackToDb, getFeedbackFromDb, deleteFeedbackFromDb,
  currentUser
} from './firebase-config.js';

// ============================================================
// CACHE — se invalida al cambiar de usuario o tras 45s de TTL
// ============================================================
let _surveysCache = null;          // encuestas del usuario actual
let _surveysCacheTime = 0;
let _responsesCache = {};          // { surveyId: [responses] }
let _responsesCacheTime = {};      // { cacheKey: timestamp }
let _publicSurveysCache = null;    // encuestas públicas del feed
let _publicSurveysCacheTime = 0;

const CACHE_TTL_MS = 45000; // 45 segundos

// Invalida todo el cache (llamar en login/logout)
export function invalidateAllCache() {
  _surveysCache = null;
  _surveysCacheTime = 0;
  _responsesCache = {};
  _responsesCacheTime = {};
  _publicSurveysCache = null;
  _publicSurveysCacheTime = 0;
}

// Invalida solo el cache público (útil al cambiar auth sin logout completo)
export function invalidatePublicCache() {
  _publicSurveysCache = null;
  _publicSurveysCacheTime = 0;
}

// ============================================================
// SURVEYS — propias del usuario autenticado
// ============================================================

/** Devuelve las encuestas del usuario logueado */
export async function getSurveys() {
  const now = Date.now();
  if (_surveysCache && (now - _surveysCacheTime < CACHE_TTL_MS)) return _surveysCache;
  _surveysCache = await fetchSurveys();
  _surveysCacheTime = now;
  return _surveysCache;
}

/** Busca una encuesta por id (puede ser propia o ajena para responder) */
export async function getSurveyById(id, ownerUid = null) {
  return await fetchSurvey(id, ownerUid);
}

/** Busca una encuesta por id y dueño explícito. Útil para links #survey/{owner}/{id}. */
export async function getSurveyByOwnerAndId(ownerUid, id) {
  return await fetchSurvey(id, ownerUid);
}

/** Guarda un array de encuestas (usado en import/seed bulk).
 *  Solo guarda encuestas cuyo ownerId coincide con el usuario actual. */
export async function saveSurveys(surveys) {
  const u = currentUser();
  for (const s of surveys) {
    if (!s.ownerId && u) s.ownerId = u.uid;
    await saveSurveyToDb(s);
  }
  invalidateAllCache();
}

/** Guarda una encuesta individual */
export async function saveSurvey(survey) {
  const u = currentUser();
  if (!survey.ownerId && u) survey.ownerId = u.uid;
  await saveSurveyToDb(survey);
  invalidateAllCache();
}

/** Alias de saveSurvey — upsert atómico de una sola encuesta (usado en builder.js) */
export const saveSurveyItem = saveSurvey;

/** Elimina una encuesta del usuario actual */
export async function deleteSurvey(id) {
  await deleteSurveyFromDb(id);
  invalidateAllCache();
}

// ============================================================
// SURVEYS — acceso público / por propietario
// ============================================================

/** Devuelve todas las encuestas activas+públicas (feed y buscador) */
export async function getPublicSurveys(maxLimit = 50) {
  const now = Date.now();
  if (_publicSurveysCache && (now - _publicSurveysCacheTime < CACHE_TTL_MS)) return _publicSurveysCache;
  _publicSurveysCache = await fetchPublicSurveys(maxLimit);
  _publicSurveysCacheTime = now;
  return _publicSurveysCache;
}

/** Devuelve las encuestas de un usuario específico (perfil ajeno) */
export async function getSurveysByOwner(ownerUid) {
  return await fetchSurveysByOwner(ownerUid);
}

/** Devuelve TODAS las encuestas de todos los usuarios (solo superadmin) */
export async function getAllSurveysAdmin() {
  return await fetchAllSurveysAdmin();
}

// ============================================================
// RESPONSES
// Necesitan el _ownerId de la encuesta para construir la ruta correcta.
// ============================================================

/**
 * Obtiene las respuestas de una encuesta.
 * @param {string} surveyId
 * @param {string} ownerUid - uid del dueño de la encuesta
 */
export async function getResponses(surveyId, ownerUid) {
  const cacheKey = `${ownerUid}:${surveyId}`;
  const now = Date.now();
  if (_responsesCache[cacheKey] && (now - (_responsesCacheTime[cacheKey] || 0) < CACHE_TTL_MS)) {
    return _responsesCache[cacheKey];
  }
  try {
    _responsesCache[cacheKey] = await fetchResponses(surveyId, ownerUid);
    _responsesCacheTime[cacheKey] = now;
  } catch (err) {
    if (err.code === 'permission-denied') {
      console.warn('[getResponses] Sin permisos para leer respuestas de', surveyId, '— devolviendo []');
      return [];
    }
    throw err;
  }
  return _responsesCache[cacheKey];
}

/**
 * Obtiene respuestas para múltiples encuestas en PARALELO.
 * @param {Array<{id, _ownerId}>} surveys
 */
export async function getAllResponses(surveys) {
  const normalizedSurveys = surveys.map(s =>
    typeof s === 'string' ? { id: s, _ownerId: null } : s
  );

  const result = {};
  await Promise.all(normalizedSurveys.map(async s => {
    result[s.id] = await getResponses(s.id, s._ownerId);
  }));
  return result;
}

/** Devuelve las respuestas enviadas por un usuario en encuestas de cualquier perfil. */
export async function getResponsesByUser(userUid) {
  return await fetchResponsesByUser(userUid);
}

/**
 * Agrega una respuesta a una encuesta.
 * @param {string} surveyId
 * @param {object} response
 * @param {string} ownerUid - uid del dueño de la encuesta
 */
export async function addResponse(surveyId, response, ownerUid) {
  await saveResponse(surveyId, response, ownerUid);
  const cacheKey = `${ownerUid}:${surveyId}`;
  delete _responsesCache[cacheKey];
}

export async function editResponse(surveyId, responseId, updates, ownerUid) {
  await updateResponseInDb(surveyId, responseId, updates, ownerUid);
  const cacheKey = `${ownerUid}:${surveyId}`;
  delete _responsesCache[cacheKey];
}

export async function removeResponse(surveyId, responseId, ownerUid) {
  await deleteResponseFromDb(surveyId, responseId, ownerUid);
  const cacheKey = `${ownerUid}:${surveyId}`;
  delete _responsesCache[cacheKey];
}

export async function checkUserResponded(surveyId, ownerUid) {
  const u = currentUser();
  if (!u || !ownerUid) return false;
  return await hasUserResponded(surveyId, u.uid, ownerUid);
}

// ============================================================
// ANONYMOUS FEEDBACK DATA HELPERS
// ============================================================

export async function addSurveyFeedback(surveyId, text, ownerUid) {
  return await addFeedbackToDb(surveyId, text, ownerUid);
}

export async function getSurveyFeedback(surveyId, ownerUid) {
  return await getFeedbackFromDb(surveyId, ownerUid);
}

export async function deleteSurveyFeedback(surveyId, feedbackId, ownerUid) {
  return await deleteFeedbackFromDb(surveyId, feedbackId, ownerUid);
}

// ============================================================
// UID helper
// ============================================================
export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ============================================================
// SURVEY STATUS HELPERS
// ============================================================

export function isSurveyOpen(survey, responseCount) {
  if (!survey) return false;
  if (survey.status !== 'active') return false;
  if (survey.closeDate) {
    const close = new Date(survey.closeDate);
    close.setHours(23, 59, 59, 999);
    if (Date.now() > close.getTime()) return false;
  }
  if (survey.responseLimit && survey.responseLimit > 0) {
    if ((responseCount || 0) >= survey.responseLimit) return false;
  }
  return true;
}

export function getSurveyClosedReason(survey, responseCount) {
  if (!survey) return 'Encuesta no encontrada.';
  if (survey.status === 'draft') return 'Esta encuesta es un borrador y no está disponible.';
  if (survey.status === 'closed') return 'Esta encuesta ha sido cerrada por el administrador.';
  if (survey.closeDate) {
    const close = new Date(survey.closeDate);
    close.setHours(23, 59, 59, 999);
    if (Date.now() > close.getTime())
      return `Esta encuesta cerró el ${new Date(survey.closeDate).toLocaleDateString('es')}.`;
  }
  if (survey.responseLimit && survey.responseLimit > 0) {
    if ((responseCount || 0) >= survey.responseLimit)
      return `Esta encuesta alcanzó su límite de ${survey.responseLimit} respuestas.`;
  }
  return null;
}

// Helper to extract option labels from any question type
export function getQuestionOptionLabels(q) {
  if (!q) return [];
  if (q.type === 'yes_no') return ['Sí', 'No'];
  if (q.type === 'single' || q.type === 'multi' || q.type === 'dropdown') {
    return (q.options || []).map(opt => typeof opt === 'object' ? (opt.text || opt.label || opt.id) : String(opt));
  }
  if (q.type === 'image_choice') {
    return (q.imageOpts || []).map((opt, idx) => opt.label || `Opción ${idx + 1}`);
  }
  if (q.type === 'quiz') {
    return (q.quizOpts || []).map((opt, idx) => opt.label || `Opción ${idx + 1}`);
  }
  if (q.type === 'matrix') {
    return (q.matrixCols || []);
  }
  if (q.type === 'ranking') {
    return (q.rankingItems || []);
  }
  if (q.type === 'likert') {
    return (q.likertOpts && q.likertOpts.length) ? q.likertOpts : ['Muy de acuerdo', 'De acuerdo', 'Neutral', 'En desacuerdo', 'Muy en desacuerdo'];
  }
  if (q.type === 'probabilidad') {
    return (q.probOpts && q.probOpts.length) ? q.probOpts : ['Sí', 'Probablemente sí', 'Probablemente no', 'No'];
  }
  return [];
}

function checkRuleMatch(rawAnswer, operator, targetValue, sourceQ) {
  let isAnswered = false;
  let values = [];

  if (rawAnswer !== undefined && rawAnswer !== null && rawAnswer !== '') {
    if (Array.isArray(rawAnswer)) {
      if (rawAnswer.length > 0) {
        isAnswered = true;
        values = rawAnswer.map(v => typeof v === 'object' ? (v.label || v.text || JSON.stringify(v)) : String(v));
      }
    } else if (typeof rawAnswer === 'object') {
      // Quiz single choice
      if (rawAnswer.selectedIdx !== undefined) {
        isAnswered = true;
        const optLabel = sourceQ?.quizOpts?.[rawAnswer.selectedIdx]?.label;
        if (optLabel !== undefined) values.push(String(optLabel));
        values.push(String(rawAnswer.selectedIdx));
      }
      // Quiz multi choice
      else if (Array.isArray(rawAnswer.selectedIdxs)) {
        if (rawAnswer.selectedIdxs.length > 0) {
          isAnswered = true;
          rawAnswer.selectedIdxs.forEach(idx => {
            const optLabel = sourceQ?.quizOpts?.[idx]?.label;
            if (optLabel !== undefined) values.push(String(optLabel));
            values.push(String(idx));
          });
        }
      }
      // Matrix choice (single row or multi-row map)
      else if (rawAnswer.col !== undefined) {
        isAnswered = true;
        values.push(String(rawAnswer.col));
        if (rawAnswer.row !== undefined) values.push(`${rawAnswer.row}: ${rawAnswer.col}`);
      }
      // Matrix multi-row map: { [row]: col } or generic object
      else {
        const entries = Object.entries(rawAnswer);
        if (entries.length > 0) {
          isAnswered = true;
          for (const [k, v] of entries) {
            if (v !== undefined && v !== null && v !== '') {
              values.push(String(v));
              values.push(`${k}: ${v}`);
            }
          }
        }
        const valStr = rawAnswer.label || rawAnswer.text || rawAnswer.value;
        if (valStr !== undefined && !values.includes(String(valStr))) {
          isAnswered = true;
          values.push(String(valStr));
        }
      }
    } else {
      isAnswered = true;
      values.push(String(rawAnswer));
    }
  }

  if (operator === 'answered') return isAnswered;
  if (operator === 'not_answered') return !isAnswered;

  if (!isAnswered) return false;

  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const targetStr = norm(targetValue);

  switch (operator) {
    case 'equals':
    case 'is':
      return values.some(v => norm(v) === targetStr);

    case 'not_equals':
    case 'is_not':
      return values.every(v => norm(v) !== targetStr);

    case 'contains':
    case 'includes':
      return values.some(v => norm(v).includes(targetStr));

    case 'not_contains':
      return !values.some(v => norm(v).includes(targetStr));

    case 'gt': {
      const numTarget = Number(targetValue);
      return values.some(v => !isNaN(Number(v)) && Number(v) > numTarget);
    }
    case 'gte': {
      const numTarget = Number(targetValue);
      return values.some(v => !isNaN(Number(v)) && Number(v) >= numTarget);
    }
    case 'lt': {
      const numTarget = Number(targetValue);
      return values.some(v => !isNaN(Number(v)) && Number(v) < numTarget);
    }
    case 'lte': {
      const numTarget = Number(targetValue);
      return values.some(v => !isNaN(Number(v)) && Number(v) <= numTarget);
    }
    default:
      return true;
  }
}

export function getVisibleQuestions(questions, answers) {
  if (!Array.isArray(questions)) return new Set();
  const visible = new Set();
  
  for (const q of questions) {
    if (!q || !q.id) continue;

    // Collect all condition rules
    const rules = [];
    if (Array.isArray(q.conditions) && q.conditions.length > 0) {
      rules.push(...q.conditions.filter(c => c && c.questionId));
    } else if (q.condition && q.condition.questionId) {
      rules.push(q.condition);
    }

    if (rules.length === 0) {
      visible.add(q.id);
      continue;
    }

    const logic = q.conditionLogic || 'all'; // 'all' (AND) or 'any' (OR)

    const evalRule = (rule) => {
      const { questionId, operator, value } = rule;
      // Cascading dependency check: source question must be visible!
      if (!visible.has(questionId)) {
        return false;
      }
      const rawAnswer = answers ? answers[questionId] : undefined;
      const sourceQ = questions.find(x => x.id === questionId);
      return checkRuleMatch(rawAnswer, operator, value, sourceQ);
    };

    let show = false;
    if (logic === 'any') {
      show = rules.some(evalRule);
    } else {
      show = rules.every(evalRule);
    }

    if (show) {
      visible.add(q.id);
    }
  }

  return visible;
}

// ============================================================
// EXPORT HELPERS & ADVANCED ANALYTICS
// ============================================================

export async function ensureXLSXLoaded() {
  if (window.XLSX) return window.XLSX;
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
    s.onload = () => resolve(window.XLSX);
    s.onerror = () => reject(new Error('No se pudo cargar la librería para exportar a Excel.'));
    document.head.appendChild(s);
  });
}

export function formatAnswerForExport(q, a) {
  if (a === undefined || a === null || a === '') return 'Sin respuesta';

  // Quiz single choice
  if (typeof a === 'object' && a !== null && a.selectedIdx !== undefined) {
    const idx = a.selectedIdx;
    const opts = q.quizOpts || q.options || [];
    const optObj = opts[idx];
    const text = (typeof optObj === 'object' && optObj !== null) ? (optObj.label || optObj.text || `Opción ${idx + 1}`) : (optObj || `Opción ${idx + 1}`);
    const pts = a.points !== undefined ? ` (+${a.points} pts)` : '';
    return `${text}${pts}`;
  }

  // Quiz multi choice
  if (typeof a === 'object' && a !== null && Array.isArray(a.selectedIdxs)) {
    const opts = q.quizOpts || q.options || [];
    const texts = a.selectedIdxs.map(idx => {
      const optObj = opts[idx];
      return (typeof optObj === 'object' && optObj !== null) ? (optObj.label || optObj.text || `Opción ${idx + 1}`) : (optObj || `Opción ${idx + 1}`);
    });
    const pts = a.points !== undefined ? ` (+${a.points} pts)` : '';
    return `${texts.join('; ')}${pts}`;
  }

  // Matrix
  if (typeof a === 'object' && a !== null && (a.row !== undefined || a.col !== undefined)) {
    return `${a.row || ''} -> ${a.col || ''}`;
  }

  // Array of values
  if (Array.isArray(a)) return a.length > 0 ? a.join('; ') : 'Sin respuesta';

  if (typeof a === 'object') return Object.entries(a).map(([k, v]) => `${k}:${v}`).join('; ');
  return String(a);
}

// ============================================================
// CORRECT ANSWER EVALUATION HELPERS
// ============================================================
export function getCorrectAnswersSet(q) {
  const correctSet = new Set();
  if (!q) return correctSet;

  if (q.hasCorrectAnswer) {
    if (Array.isArray(q.correctAnswers)) {
      q.correctAnswers.forEach(ans => {
        if (ans !== undefined && ans !== null && ans !== '') {
          const str = String(ans);
          if (str.includes('|')) {
            str.split('|').forEach(sub => {
              const trimmed = sub.trim().toLowerCase();
              if (trimmed) correctSet.add(trimmed);
            });
          } else {
            correctSet.add(str.trim().toLowerCase());
          }
        }
      });
    } else if (q.correctAnswers && typeof q.correctAnswers === 'object') {
      Object.entries(q.correctAnswers).forEach(([r, c]) => {
        if (c) correctSet.add(`${String(r).trim().toLowerCase()}:::${String(c).trim().toLowerCase()}`);
      });
    } else if (q.correctAnswers !== undefined && q.correctAnswers !== null && q.correctAnswers !== '') {
      const str = String(q.correctAnswers);
      if (str.includes('|')) {
        str.split('|').forEach(sub => {
          const trimmed = sub.trim().toLowerCase();
          if (trimmed) correctSet.add(trimmed);
        });
      } else {
        correctSet.add(str.trim().toLowerCase());
      }
    }
  }

  if (q.type === 'quiz' && Array.isArray(q.quizOpts)) {
    q.quizOpts.forEach((opt, idx) => {
      if (opt.isCorrect || (opt.points && opt.points > 0)) {
        if (opt.label) correctSet.add(String(opt.label).trim().toLowerCase());
        correctSet.add(String(idx));
      }
    });
  }

  if (q.correctAnswer) {
    const str = String(q.correctAnswer);
    if (str.includes('|')) {
      str.split('|').forEach(sub => {
        const trimmed = sub.trim().toLowerCase();
        if (trimmed) correctSet.add(trimmed);
      });
    } else {
      correctSet.add(str.trim().toLowerCase());
    }
  }

  return correctSet;
}

export function isAnswerCorrect(q, ans, correctSet = null) {
  if (ans === undefined || ans === null || ans === '') return false;
  if (!correctSet) correctSet = getCorrectAnswersSet(q);
  if (!q.hasCorrectAnswer && q.type !== 'quiz' && !q.correctAnswer) return false;

  const norm = s => String(s ?? '').trim().toLowerCase();

  // Quiz
  if (q.type === 'quiz' && typeof ans === 'object') {
    if (ans.selectedIdx !== undefined) {
      const opt = q.quizOpts?.[ans.selectedIdx];
      return !!(opt?.isCorrect || (opt?.points && opt.points > 0));
    }
    if (Array.isArray(ans.selectedIdxs)) {
      return ans.selectedIdxs.length > 0 && ans.selectedIdxs.some(idx => {
        const opt = q.quizOpts?.[idx];
        return !!(opt?.isCorrect || (opt?.points && opt.points > 0));
      });
    }
  }

  // Ranking
  if (q.type === 'ranking') {
    if (!Array.isArray(ans) || !Array.isArray(q.correctAnswers) || !q.correctAnswers.length) return false;
    if (ans.length !== q.correctAnswers.length) return false;
    return ans.every((item, idx) => norm(item) === norm(q.correctAnswers[idx]));
  }

  // Matrix
  if (q.type === 'matrix') {
    const target = q.correctAnswers;
    if (!target) return false;
    const rows = q.matrixRows || [];
    if (!rows.length) return false;
    if (typeof target === 'object' && !Array.isArray(target)) {
      return rows.every(r => {
        const expectedCol = target[r];
        if (!expectedCol) return false;
        const actualCol = typeof ans === 'object' ? (ans[r] ?? (ans.row === r ? ans.col : undefined)) : undefined;
        return norm(actualCol) === norm(expectedCol);
      });
    }
    return false;
  }

  // Number & Slider
  if (['number', 'slider'].includes(q.type)) {
    const numAns = parseFloat(ans);
    if (isNaN(numAns)) return false;
    if (Array.isArray(q.correctAnswers) && q.correctAnswers.length) {
      return q.correctAnswers.some(c => parseFloat(c) === numAns);
    }
    if (q.correctAnswer !== undefined) return parseFloat(q.correctAnswer) === numAns;
    return false;
  }

  // Array of answers (multi-choice, multi image_choice)
  if (Array.isArray(ans)) {
    if (!ans.length) return false;
    return ans.every(v => correctSet.has(norm(v)));
  }

  // Single-value answers (text, textarea, email, single, dropdown, yes_no, date, time, rating, nps, image_choice)
  return correctSet.has(norm(ans));
}

export function computeSurveyAnalytics(survey, responses = [], feedbackList = []) {
  const qs = survey.questions || [];
  const total = responses.length;

  // Durations
  const validDurations = responses.map(r => Number(r.durationSeconds)).filter(d => !isNaN(d) && d > 0);
  let avgDurationSec = 0;
  let avgDurationStr = '—';
  if (validDurations.length > 0) {
    avgDurationSec = Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length);
    if (avgDurationSec < 60) {
      avgDurationStr = `${avgDurationSec}s`;
    } else {
      const mins = Math.floor(avgDurationSec / 60);
      const secs = avgDurationSec % 60;
      avgDurationStr = secs > 0 ? `${mins}m ${secs}s` : `${mins} min`;
    }
  }

  // Drop-off
  let dropOffRateStr = '0%';
  if (survey.views && survey.views > total) {
    const rate = Math.round(((survey.views - total) / survey.views) * 100);
    dropOffRateStr = `${rate}%`;
  } else if (total > 0 && qs.length > 0) {
    const totalExpected = total * qs.length;
    let answered = 0;
    responses.forEach(r => {
      const ansObj = r.answers || {};
      qs.forEach(q => {
        const a = ansObj[q.id];
        if (a !== undefined && a !== null && a !== '' && (!Array.isArray(a) || a.length > 0)) {
          answered++;
        }
      });
    });
    if (totalExpected > 0) {
      const dropRate = Math.max(0, Math.round(((totalExpected - answered) / totalExpected) * 100));
      dropOffRateStr = `${dropRate}%`;
    }
  }

  // Quiz Average
  let avgQuizScore = null;
  if (survey.isQuiz) {
    const scores = responses.map(r => r.quizScore).filter(s => typeof s === 'number');
    if (scores.length) {
      const sum = scores.reduce((a, b) => a + b, 0);
      avgQuizScore = (sum / scores.length).toFixed(1);
    } else {
      avgQuizScore = '0';
    }
  }

  // Peak Hours
  let manana = 0, tarde = 0, noche = 0, madrugada = 0;
  responses.forEach(r => {
    if (!r.timestamp) return;
    const h = new Date(r.timestamp).getHours();
    if (h >= 6 && h < 12) manana++;
    else if (h >= 12 && h < 18) tarde++;
    else if (h >= 18 && h < 24) noche++;
    else madrugada++;
  });
  const totalSafe = total || 1;
  const peakHours = {
    manana: { count: manana, pct: Math.round((manana / totalSafe) * 100) },
    tarde: { count: tarde, pct: Math.round((tarde / totalSafe) * 100) },
    noche: { count: noche, pct: Math.round((noche / totalSafe) * 100) },
    madrugada: { count: madrugada, pct: Math.round((madrugada / totalSafe) * 100) }
  };

  // Acquisition Platforms & Channels
  let appCount = 0, embedCount = 0, popupCount = 0;
  const channelMap = {};
  responses.forEach(r => {
    const platform = r.platform || (r.origin === 'popup' || r.origin === 'embed' ? r.origin : 'app');
    let channel = r.channel || r.source || (platform === 'embed' ? 'embed' : platform === 'popup' ? 'popup' : 'direct');
    if (channel === 'fb') channel = 'facebook';
    if (channel === 'twitter') channel = 'x';
    if (channel === 'link' || !channel) channel = 'direct';

    if (platform === 'embed') embedCount++;
    else if (platform === 'popup') popupCount++;
    else appCount++;

    channelMap[channel] = (channelMap[channel] || 0) + 1;
  });

  const acquisition = {
    platforms: {
      app: { count: appCount, pct: Math.round((appCount / totalSafe) * 100) },
      embed: { count: embedCount, pct: Math.round((embedCount / totalSafe) * 100) },
      popup: { count: popupCount, pct: Math.round((popupCount / totalSafe) * 100) }
    },
    channels: Object.entries(channelMap).map(([ch, cnt]) => ({
      channel: ch,
      count: cnt,
      pct: Math.round((cnt / totalSafe) * 100)
    })).sort((a, b) => b.count - a.count)
  };

  // NPS
  let npsData = null;
  const npsQ = qs.find(q => q.type === 'nps');
  if (npsQ && total > 0) {
    const answers = responses.map(r => Number(r.answers?.[npsQ.id])).filter(v => !isNaN(v));
    if (answers.length) {
      let promoters = 0, passives = 0, detractors = 0;
      answers.forEach(v => {
        if (v >= 9) promoters++;
        else if (v >= 7) passives++;
        else detractors++;
      });
      const t = answers.length;
      const pctProm = Math.round((promoters / t) * 100);
      const pctPass = Math.round((passives / t) * 100);
      const pctDet = Math.round((detractors / t) * 100);
      npsData = {
        score: pctProm - pctDet,
        total: t,
        promoters: { count: promoters, pct: pctProm },
        passives: { count: passives, pct: pctPass },
        detractors: { count: detractors, pct: pctDet }
      };
    }
  }

  // Questions detailed breakdown
  const questionsAnalytics = qs.map((q, idx) => {
    const answers = responses.map(r => r.answers?.[q.id]).filter(a => a !== undefined && a !== null && a !== '');
    const totalAns = answers.length;
    const responseRate = total > 0 ? Math.round((totalAns / total) * 100) : 0;

    // Check correct answer set
    const correctSet = getCorrectAnswersSet(q);
    const hasCorrect = correctSet.size > 0 || (q.type === 'matrix' && q.hasCorrectAnswer) || (q.type === 'ranking' && q.hasCorrectAnswer);
    let correctCount = 0;
    if (hasCorrect && totalAns > 0) {
      correctCount = answers.filter(ans => isAnswerCorrect(q, ans, correctSet)).length;
    }
    const accuracyPct = totalAns > 0 ? Math.round((correctCount / totalAns) * 100) : 0;

    // Options breakdown
    let optionsBreakdown = [];
    let numStats = null;
    let matrixData = null;
    let rankingStats = null;
    let textStats = null;

    if (q.type === 'quiz') {
      const opts = q.quizOpts || [];
      const countMap = {};
      opts.forEach((o, i) => { countMap[o.label || `Opción ${i+1}`] = 0; });
      answers.forEach(item => {
        if (item && typeof item === 'object') {
          if (item.selectedIdx !== undefined) {
            const o = opts[item.selectedIdx];
            const lbl = o?.label || `Opción ${item.selectedIdx + 1}`;
            countMap[lbl] = (countMap[lbl] || 0) + 1;
          } else if (Array.isArray(item.selectedIdxs)) {
            item.selectedIdxs.forEach(i => {
              const o = opts[i];
              const lbl = o?.label || `Opción ${i + 1}`;
              countMap[lbl] = (countMap[lbl] || 0) + 1;
            });
          }
        } else if (item !== undefined && item !== null) {
          const s = String(item);
          countMap[s] = (countMap[s] || 0) + 1;
        }
      });
      optionsBreakdown = opts.map((opt, i) => {
        const lbl = opt.label || `Opción ${i+1}`;
        const cnt = countMap[lbl] || 0;
        return {
          label: lbl,
          count: cnt,
          pct: totalAns > 0 ? Math.round((cnt / totalAns) * 100) : 0,
          isCorrect: !!(opt.isCorrect || (opt.points && opt.points > 0)),
          points: opt.points || 0
        };
      });
    } else if (['single', 'dropdown', 'yes_no', 'multi', 'image_choice', 'likert', 'probabilidad'].includes(q.type)) {
      let opts = [];
      if (q.type === 'yes_no') opts = ['Sí', 'No'];
      else if (q.type === 'image_choice') opts = (q.imageOpts || []).map((o, i) => o.label || `Imagen ${i+1}`);
      else if (q.type === 'likert') opts = (q.likertOpts && q.likertOpts.length) ? q.likertOpts : ['Muy de acuerdo', 'De acuerdo', 'Neutral', 'En desacuerdo', 'Muy en desacuerdo'];
      else if (q.type === 'probabilidad') opts = (q.probOpts && q.probOpts.length) ? q.probOpts : ['Sí', 'Probablemente sí', 'Probablemente no', 'No'];
      else opts = q.options || [];

      const countMap = {};
      opts.forEach(o => { countMap[o] = 0; });
      answers.forEach(a => {
        if (Array.isArray(a)) {
          a.forEach(v => { const s = String(v); countMap[s] = (countMap[s] || 0) + 1; });
        } else {
          const s = String(a);
          countMap[s] = (countMap[s] || 0) + 1;
        }
      });
      optionsBreakdown = opts.map(opt => {
        const cnt = countMap[opt] || 0;
        return {
          label: opt,
          count: cnt,
          pct: totalAns > 0 ? Math.round((cnt / totalAns) * 100) : 0
        };
      });
    } else if (['rating', 'nps', 'slider', 'number'].includes(q.type)) {
      const nums = answers.map(Number).filter(n => !isNaN(n));
      let min = 0, max = 0, avg = '0', median = '0', mode = '—';
      if (nums.length) {
        const sortedNums = [...nums].sort((a, b) => a - b);
        min = sortedNums[0];
        max = sortedNums[sortedNums.length - 1];
        avg = (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1);
        const mid = Math.floor(sortedNums.length / 2);
        median = (sortedNums.length % 2 !== 0 ? sortedNums[mid] : (sortedNums[mid - 1] + sortedNums[mid]) / 2).toFixed(1).replace(/\.0$/, '');
      }
      const valMap = {};
      if (q.type === 'rating') {
        const stars = q.stars || q.maxStars || 5;
        for (let s = 1; s <= stars; s++) valMap[String(s)] = 0;
      } else if (q.type === 'nps') {
        for (let n = 0; n <= 10; n++) valMap[String(n)] = 0;
      }
      nums.forEach(n => { const k = String(n); valMap[k] = (valMap[k] || 0) + 1; });
      const sortedKeys = Object.keys(valMap).sort((a, b) => Number(a) - Number(b));
      let topK = sortedKeys[0] || '—', topV = -1;
      sortedKeys.forEach(k => { if (valMap[k] > topV) { topV = valMap[k]; topK = k; } });
      if (topV > 0) mode = topK;

      optionsBreakdown = sortedKeys.map(k => ({
        label: String(k),
        count: valMap[k],
        pct: totalAns > 0 ? Math.round((valMap[k] / totalAns) * 100) : 0
      }));
      numStats = { min, max, avg, median, mode };
    } else if (q.type === 'matrix') {
      const rows = q.matrixRows || [];
      const cols = q.matrixCols || [];
      const mData = [];
      const colTotals = {};
      cols.forEach(c => { colTotals[c] = 0; });
      rows.forEach(r => {
        cols.forEach(c => {
          const cnt = answers.filter(a => a && ((a.row === r && a.col === c) || a[r] === c)).length;
          colTotals[c] = (colTotals[c] || 0) + cnt;
          mData.push({
            row: r,
            col: c,
            count: cnt,
            pct: totalAns > 0 ? Math.round((cnt / totalAns) * 100) : 0
          });
        });
      });
      matrixData = mData;
      const totalMatrixSelections = Object.values(colTotals).reduce((a, b) => a + b, 0) || totalAns;
      optionsBreakdown = cols.map(c => ({
        label: c,
        count: colTotals[c] || 0,
        pct: totalMatrixSelections > 0 ? Math.round(((colTotals[c] || 0) / totalMatrixSelections) * 100) : 0
      }));
    } else if (q.type === 'ranking') {
      const items = q.rankingItems || [];
      const rStats = items.map(item => {
        let totalRank = 0, rankCount = 0, firstPlace = 0;
        answers.forEach(arr => {
          if (Array.isArray(arr)) {
            const idx = arr.indexOf(item);
            if (idx >= 0) {
              totalRank += (idx + 1);
              rankCount++;
              if (idx === 0) firstPlace++;
            }
          }
        });
        const avgRank = rankCount > 0 ? Number((totalRank / rankCount).toFixed(1)) : 999;
        return {
          item,
          avgRank: rankCount > 0 ? avgRank.toFixed(1) : '—',
          _sortRank: avgRank,
          firstPlace,
          firstPlacePct: totalAns > 0 ? Math.round((firstPlace / totalAns) * 100) : 0
        };
      });
      rStats.sort((a, b) => a._sortRank - b._sortRank);
      rankingStats = rStats.map(({ _sortRank, ...rest }) => rest);
      optionsBreakdown = rankingStats.map(st => ({
        label: st.item,
        count: st.firstPlace,
        pct: st.firstPlacePct,
        avgRank: st.avgRank
      }));
    } else if (['text', 'textarea', 'email', 'date', 'time'].includes(q.type)) {
      const freqMap = {};
      const displayMap = {};
      let totalLen = 0;
      answers.forEach(a => {
        const raw = String(a).trim();
        totalLen += raw.length;
        const normKey = ['date', 'time'].includes(q.type) ? raw : raw.toLowerCase();
        freqMap[normKey] = (freqMap[normKey] || 0) + 1;
        if (!displayMap[normKey]) displayMap[normKey] = raw;
      });
      const sortedEntries = Object.entries(freqMap).sort((a, b) => b[1] - a[1]);
      const maxSlices = 10;
      const topEntries = sortedEntries.slice(0, maxSlices);
      const restCount = sortedEntries.slice(maxSlices).reduce((sum, [, cnt]) => sum + cnt, 0);
      optionsBreakdown = topEntries.map(([k, cnt]) => ({
        label: displayMap[k].length > 40 ? displayMap[k].slice(0, 38) + '…' : displayMap[k],
        count: cnt,
        pct: totalAns > 0 ? Math.round((cnt / totalAns) * 100) : 0
      }));
      if (restCount > 0) {
        optionsBreakdown.push({
          label: 'Otras respuestas',
          count: restCount,
          pct: totalAns > 0 ? Math.round((restCount / totalAns) * 100) : 0
        });
      }
      const topEntry = sortedEntries[0];
      textStats = {
        uniqueCount: sortedEntries.length,
        avgLength: totalAns > 0 ? Math.round(totalLen / totalAns) : 0,
        topAnswer: topEntry ? displayMap[topEntry[0]] : '—',
        topAnswerPct: (topEntry && totalAns > 0) ? Math.round((topEntry[1] / totalAns) * 100) : 0
      };
    }

    return {
      id: q.id,
      index: idx + 1,
      text: q.text || `Pregunta ${idx + 1}`,
      type: q.type,
      totalAnswers: totalAns,
      responseRate,
      hasCorrect,
      correctCount,
      accuracyPct,
      options: optionsBreakdown,
      numStats,
      matrixData,
      rankingStats,
      textStats,
      textAnswers: ['text', 'textarea', 'email', 'date', 'time'].includes(q.type) ? answers.map(String) : []
    };
  });

  return {
    surveyTitle: survey.title || 'Sin título',
    surveyDesc: survey.description || '',
    status: survey.status || 'draft',
    createdAt: survey.createdAt ? new Date(survey.createdAt).toLocaleString('es') : 'Reciente',
    ownerName: survey.ownerName || 'Tú',
    totalResponses: total,
    avgDurationSec,
    avgDurationStr,
    dropOffRateStr,
    avgQuizScore,
    isQuiz: !!survey.isQuiz,
    feedbackCount: (feedbackList || []).length,
    peakHours,
    npsData,
    acquisition,
    questions: questionsAnalytics
  };
}

export function exportResponsesToCSV(survey, responses) {
  if (!responses || !responses.length) { alert('No hay respuestas para exportar.'); return; }
  const qs = survey.questions || [];
  const hasQuiz = !!survey.isQuiz;
  const headers = ['#', 'Fecha y Hora', 'Duración (seg)', 'Usuario', 'Email', 'Plataforma', 'Canal de Origen', 'Referrer', ...(hasQuiz ? ['Puntaje Quiz'] : []), ...qs.map((q, idx) => `P${idx+1}. ${q.text || q.id}`)];

  const rows = responses.map((r, i) => {
    const duration = r.durationSeconds ? `${r.durationSeconds}s` : 'N/A';
    const score = hasQuiz ? (r.quizScore !== undefined ? r.quizScore : 0) : null;
    const formattedAnswers = qs.map(q => formatAnswerForExport(q, r.answers?.[q.id]));
    const platform = r.platform || (r.origin === 'popup' || r.origin === 'embed' ? r.origin : 'app');
    const channel = r.channel || r.source || (platform === 'embed' ? 'embed' : platform === 'popup' ? 'popup' : 'direct');

    const cols = [
      i + 1,
      r.timestamp ? new Date(r.timestamp).toLocaleString('es') : 'N/A',
      duration,
      r.userName || 'Anónimo',
      r.userEmail || '',
      platform === 'embed' ? 'Embebido (iFrame)' : platform === 'popup' ? 'Pop-up / Widget' : 'App Web',
      channel,
      r.referrer || '',
      ...(hasQuiz ? [score] : []),
      ...formattedAnswers
    ];
    return cols.map(c => `"${String(c === undefined || c === null ? '' : c).replace(/"/g, '""')}"`).join(',');
  });

  const csv = [headers.map(h => `"${h.replace(/"/g, '""')}"`).join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const cleanTitle = (survey.title || 'encuesta').replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_ -]/g, '_').trim();
  a.download = `${cleanTitle}_respuestas.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportSurveyAnalyticsCSV(survey, responses) {
  if (!responses || !responses.length) {
    alert('No hay respuestas para exportar.');
    return;
  }
  const cleanTitle = (survey.title || 'encuesta').replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_ -]/g, '_').trim();
  const analytics = computeSurveyAnalytics(survey, responses);

  const lines = [];
  const addRow = (...cols) => {
    lines.push(cols.map(c => `"${String(c === undefined || c === null ? '' : c).replace(/"/g, '""')}"`).join(','));
  };

  addRow('REPORTE DE ANÁLISIS Y ESTADÍSTICAS - OPPROS');
  addRow('Título de la encuesta:', analytics.surveyTitle);
  if (analytics.surveyDesc) addRow('Descripción:', analytics.surveyDesc);
  addRow('Estado:', analytics.status);
  addRow('Creador:', analytics.ownerName);
  addRow('Fecha de creación:', analytics.createdAt);
  addRow('Fecha de exportación:', new Date().toLocaleString('es'));
  addRow('');

  addRow('--- MÉTRICAS CLAVE (KPIs) ---');
  addRow('Métrica', 'Valor');
  addRow('Total de Respuestas', analytics.totalResponses);
  addRow('Tiempo Promedio', analytics.avgDurationStr);
  addRow('Tasa de Abandono (Drop-off)', analytics.dropOffRateStr);
  addRow('Comentarios Anónimos', analytics.feedbackCount);
  if (analytics.isQuiz) addRow('Puntaje Promedio Quiz', `${analytics.avgQuizScore || 0} pts`);
  if (analytics.npsData) {
    addRow('Net Promoter Score (NPS)', `${analytics.npsData.score > 0 ? '+' : ''}${analytics.npsData.score} pts`);
    addRow('Promotores (9-10)', `${analytics.npsData.promoters.count} (${analytics.npsData.promoters.pct}%)`);
    addRow('Pasivos (7-8)', `${analytics.npsData.passives.count} (${analytics.npsData.passives.pct}%)`);
    addRow('Detractores (0-6)', `${analytics.npsData.detractors.count} (${analytics.npsData.detractors.pct}%)`);
  }
  addRow('');

  addRow('--- DISTRIBUCIÓN HORARIA ---');
  addRow('Horario', 'Respuestas', 'Porcentaje');
  addRow('Mañana (06 - 12h)', analytics.peakHours.manana.count, `${analytics.peakHours.manana.pct}%`);
  addRow('Tarde (12 - 18h)', analytics.peakHours.tarde.count, `${analytics.peakHours.tarde.pct}%`);
  addRow('Noche (18 - 24h)', analytics.peakHours.noche.count, `${analytics.peakHours.noche.pct}%`);
  addRow('Madrugada (00 - 06h)', analytics.peakHours.madrugada.count, `${analytics.peakHours.madrugada.pct}%`);
  addRow('');

  if (analytics.acquisition) {
    addRow('--- PLATAFORMAS Y CANALES DE ADQUISICIÓN ---');
    addRow('Plataforma', 'Respuestas', 'Porcentaje');
    addRow('App Web (Directa)', analytics.acquisition.platforms.app.count, `${analytics.acquisition.platforms.app.pct}%`);
    addRow('Embebido (iFrame)', analytics.acquisition.platforms.embed.count, `${analytics.acquisition.platforms.embed.pct}%`);
    addRow('Pop-up / Widget Flotante', analytics.acquisition.platforms.popup.count, `${analytics.acquisition.platforms.popup.pct}%`);
    addRow('');
    addRow('Canal de Llegada', 'Respuestas', 'Porcentaje');
    analytics.acquisition.channels.forEach(ch => {
      addRow(ch.channel, ch.count, `${ch.pct}%`);
    });
    addRow('');
  }

  addRow('--- ANÁLISIS DETALLADO POR PREGUNTA ---');
  analytics.questions.forEach((q) => {
    addRow(`P${q.index}. ${q.text}`, `Tipo: ${q.type}`, `Respuestas: ${q.totalAnswers} (${q.responseRate}%)`);
    if (q.hasCorrect) {
      addRow('Aciertos en opción correcta:', `${q.correctCount} de ${q.totalAnswers}`, `Efectividad: ${q.accuracyPct}%`);
    }
    if (q.numStats) {
      addRow('Estadísticas numéricas:', `Promedio: ${q.numStats.avg}`, `Mediana: ${q.numStats.median ?? '—'}`, `Mínimo: ${q.numStats.min}`, `Máximo: ${q.numStats.max}`, `Moda: ${q.numStats.mode ?? '—'}`);
    }
    if (q.textStats) {
      addRow('Estadísticas de texto:', `Únicas: ${q.textStats.uniqueCount}`, `Más frecuente: ${q.textStats.topAnswer} (${q.textStats.topAnswerPct}%)`, `Longitud prom.: ${q.textStats.avgLength} car.`);
    }
    if (q.rankingStats && q.rankingStats.length) {
      addRow('Puesto', 'Elemento', 'Posición promedio', '1º lugar', 'Porcentaje 1º lugar');
      q.rankingStats.forEach((st, rIdx) => addRow(`#${rIdx + 1}`, st.item, st.avgRank, st.firstPlace, `${st.firstPlacePct}%`));
    } else if (q.options && q.options.length) {
      if (analytics.isQuiz && q.type === 'quiz') {
        addRow('Opción', 'Votos', 'Porcentaje', 'Es Correcta', 'Puntos');
        q.options.forEach(opt => addRow(opt.label, opt.count, `${opt.pct}%`, opt.isCorrect ? 'SÍ' : 'NO', opt.points));
      } else {
        addRow('Opción / Valor', 'Votos', 'Porcentaje');
        q.options.forEach(opt => addRow(opt.label, opt.count, `${opt.pct}%`));
      }
    }
    if (q.matrixData && q.matrixData.length) {
      addRow('Fila', 'Columna', 'Respuestas', 'Porcentaje');
      q.matrixData.forEach(m => addRow(m.row, m.col, m.count, `${m.pct}%`));
    }
    if (q.textAnswers && q.textAnswers.length) {
      addRow('#', 'Respuestas Registradas');
      q.textAnswers.forEach((ans, aIdx) => addRow(aIdx + 1, ans));
    }
    addRow('');
  });

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cleanTitle}_analisis_estadisticas.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportUnifiedSurveyCSV(survey, responses, feedbackList = []) {
  if (!responses || !responses.length) {
    alert('No hay respuestas para exportar.');
    return;
  }
  const cleanTitle = (survey.title || 'encuesta').replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_ -]/g, '_').trim();
  const analytics = computeSurveyAnalytics(survey, responses, feedbackList);

  const lines = [];
  const addRow = (...cols) => {
    lines.push(cols.map(c => `"${String(c === undefined || c === null ? '' : c).replace(/"/g, '""')}"`).join(','));
  };

  // SECCIÓN 1: METADATOS Y RESUMEN
  addRow('================================================================');
  addRow('REPORTE INTEGRAL COMPLETO — OPPROS');
  addRow('================================================================');
  addRow('Título de la encuesta:', analytics.surveyTitle);
  if (analytics.surveyDesc) addRow('Descripción:', analytics.surveyDesc);
  addRow('Estado:', analytics.status);
  addRow('Creador:', analytics.ownerName);
  addRow('Fecha de creación:', analytics.createdAt);
  addRow('Fecha de exportación:', new Date().toLocaleString('es'));
  addRow('');

  // SECCIÓN 2: KPIS
  addRow('--- RESUMEN EJECUTIVO DE MÉTRICAS (KPIs) ---');
  addRow('Métrica', 'Valor');
  addRow('Total de Respuestas', analytics.totalResponses);
  addRow('Tiempo Promedio', analytics.avgDurationStr);
  addRow('Tasa de Abandono (Drop-off)', analytics.dropOffRateStr);
  addRow('Comentarios Anónimos', analytics.feedbackCount);
  if (analytics.isQuiz) addRow('Puntaje Promedio Quiz', `${analytics.avgQuizScore || 0} pts`);
  if (analytics.npsData) {
    addRow('Net Promoter Score (NPS)', `${analytics.npsData.score > 0 ? '+' : ''}${analytics.npsData.score} pts`);
  }
  addRow('');

  // SECCIÓN 3: ANÁLISIS DE PREGUNTAS
  addRow('--- ANÁLISIS Y DESGLOSE POR PREGUNTA ---');
  analytics.questions.forEach((q) => {
    addRow(`P${q.index}. ${q.text}`, `Tipo: ${q.type}`, `Respuestas: ${q.totalAnswers} (${q.responseRate}%)`);
    if (q.hasCorrect) {
      addRow('Aciertos en opción correcta:', `${q.correctCount} de ${q.totalAnswers}`, `Efectividad: ${q.accuracyPct}%`);
    }
    if (q.numStats) {
      addRow('Estadísticas numéricas:', `Promedio: ${q.numStats.avg}`, `Mediana: ${q.numStats.median ?? '—'}`, `Mínimo: ${q.numStats.min}`, `Máximo: ${q.numStats.max}`, `Moda: ${q.numStats.mode ?? '—'}`);
    }
    if (q.textStats) {
      addRow('Estadísticas de texto:', `Únicas: ${q.textStats.uniqueCount}`, `Más frecuente: ${q.textStats.topAnswer} (${q.textStats.topAnswerPct}%)`, `Longitud prom.: ${q.textStats.avgLength} car.`);
    }
    if (q.rankingStats && q.rankingStats.length) {
      addRow('Puesto', 'Elemento', 'Posición promedio', '1º lugar', 'Porcentaje 1º lugar');
      q.rankingStats.forEach((st, rIdx) => addRow(`#${rIdx + 1}`, st.item, st.avgRank, st.firstPlace, `${st.firstPlacePct}%`));
    } else if (q.options && q.options.length) {
      if (analytics.isQuiz && q.type === 'quiz') {
        addRow('Opción', 'Votos', 'Porcentaje', 'Es Correcta', 'Puntos');
        q.options.forEach(opt => addRow(opt.label, opt.count, `${opt.pct}%`, opt.isCorrect ? 'SÍ' : 'NO', opt.points));
      } else {
        addRow('Opción / Valor', 'Votos', 'Porcentaje');
        q.options.forEach(opt => addRow(opt.label, opt.count, `${opt.pct}%`));
      }
    }
    if (q.matrixData && q.matrixData.length) {
      addRow('Fila', 'Columna', 'Respuestas', 'Porcentaje');
      q.matrixData.forEach(m => addRow(m.row, m.col, m.count, `${m.pct}%`));
    }
    if (q.textAnswers && q.textAnswers.length) {
      addRow('#', 'Respuestas Registradas');
      q.textAnswers.forEach((ans, aIdx) => addRow(aIdx + 1, ans));
    }
    addRow('');
  });

  // SECCIÓN 4: TABLA MATRIZ DE RESPUESTAS INDIVIDUALES
  addRow('--- TABLA MATRIZ COMPLETA DE RESPUESTAS INDIVIDUALES ---');
  const qs = survey.questions || [];
  const hasQuiz = !!survey.isQuiz;
  const rawHeaders = ['#', 'Fecha y Hora', 'Duración (seg)', 'Usuario', 'Email', ...(hasQuiz ? ['Puntaje Quiz'] : []), ...qs.map((q, idx) => `P${idx+1}. ${q.text || q.id}`)];
  addRow(...rawHeaders);

  responses.forEach((r, i) => {
    const duration = r.durationSeconds ? `${r.durationSeconds}s` : 'N/A';
    const score = hasQuiz ? (r.quizScore !== undefined ? r.quizScore : 0) : null;
    const formattedAnswers = qs.map(q => formatAnswerForExport(q, r.answers?.[q.id]));
    const cols = [
      i + 1,
      r.timestamp ? new Date(r.timestamp).toLocaleString('es') : 'N/A',
      duration,
      r.userName || 'Anónimo',
      r.userEmail || '',
      ...(hasQuiz ? [score] : []),
      ...formattedAnswers
    ];
    addRow(...cols);
  });
  addRow('');

  // SECCIÓN 5: COMENTARIOS ANÓNIMOS
  if (feedbackList && feedbackList.length) {
    addRow('--- COMENTARIOS ANÓNIMOS REGISTRADOS ---');
    addRow('#', 'Fecha y Hora', 'Comentario Anónimo');
    feedbackList.forEach((f, i) => {
      addRow(i + 1, f.timestamp ? new Date(f.timestamp).toLocaleString('es') : 'N/A', f.text || '');
    });
  }

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cleanTitle}_reporte_completo.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function sanitizeExcelCellValue(val) {
  if (val === null || val === undefined) return '';
  let str = String(val);
  // Normalizar saltos de línea para que Excel no muestre caracteres rotos
  str = str.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Prevenir inyección de fórmulas en Excel (=, +, -, @) que rompen el archivo con #NAME? o avisos de corrupción
  if (/^[\=\+\-\@]/.test(str)) {
    if (!/^\-?\d+(\.\d+)?$/.test(str.trim())) {
      str = "'" + str;
    }
  }
  return str;
}

export async function exportSurveyToExcel(survey, responses, feedbackList = []) {
  if (!responses || !responses.length) {
    alert('No hay respuestas para exportar.');
    return;
  }

  let XLSX = window.XLSX;
  if (!XLSX) {
    try {
      XLSX = await ensureXLSXLoaded();
    } catch(err) {
      console.warn('SheetJS no disponible, exportando como CSV unificado:', err);
      exportUnifiedSurveyCSV(survey, responses, feedbackList);
      return;
    }
  }

  const wb = XLSX.utils.book_new();
  const analytics = computeSurveyAnalytics(survey, responses, feedbackList);
  const cleanTitle = (survey.title || 'encuesta').replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_ -]/g, '_').trim();

  // Reusable style tokens (Border frame, headers, zebra striping, text wrap)
  const thinBorder = {
    top: { style: 'thin', color: { rgb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
    left: { style: 'thin', color: { rgb: 'CBD5E1' } },
    right: { style: 'thin', color: { rgb: 'CBD5E1' } }
  };

  const headerBannerStyle = {
    font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: '1E293B' } }, // Dark navy
    border: thinBorder,
    alignment: { vertical: 'center', horizontal: 'center', wrapText: true }
  };

  const sectionHeaderStyle = {
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '1E3A8A' } }, // Navy blue
    fill: { fgColor: { rgb: 'DBEAFE' } }, // Soft blue
    border: thinBorder,
    alignment: { vertical: 'center', horizontal: 'left', wrapText: true }
  };

  const questionHeaderStyle = {
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '1E293B' } },
    fill: { fgColor: { rgb: 'EEF2FF' } }, // Soft indigo
    border: thinBorder,
    alignment: { vertical: 'center', horizontal: 'left', wrapText: true }
  };

  const tableHeaderStyle = {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'E2E8F0' } }, // Slate 200
    border: thinBorder,
    alignment: { vertical: 'center', horizontal: 'left', wrapText: true }
  };

  const primaryHeaderStyle = {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: '1E293B' } }, // Dark slate
    border: thinBorder,
    alignment: { vertical: 'center', horizontal: 'center', wrapText: true }
  };

  const dataCellStyle = {
    font: { name: 'Calibri', sz: 10, color: { rgb: '1E293B' } },
    fill: { fgColor: { rgb: 'FFFFFF' } },
    border: thinBorder,
    alignment: { vertical: 'top', horizontal: 'left', wrapText: true }
  };

  const altDataCellStyle = {
    font: { name: 'Calibri', sz: 10, color: { rgb: '1E293B' } },
    fill: { fgColor: { rgb: 'F8FAFC' } }, // Very light slate
    border: thinBorder,
    alignment: { vertical: 'top', horizontal: 'left', wrapText: true }
  };

  const metaLabelStyle = {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '334155' } },
    fill: { fgColor: { rgb: 'F1F5F9' } },
    border: thinBorder,
    alignment: { vertical: 'center', horizontal: 'left', wrapText: true }
  };

  const metaValueStyle = {
    font: { name: 'Calibri', sz: 10, color: { rgb: '1E293B' } },
    fill: { fgColor: { rgb: 'FFFFFF' } },
    border: thinBorder,
    alignment: { vertical: 'center', horizontal: 'left', wrapText: true }
  };

  // ----------------------------------------------------
  // HOJA 1: RESUMEN Y ANÁLISIS
  // ----------------------------------------------------
  const sheet1Data = [];
  const rowTypes1 = [];
  const sheet1Merges = [];

  const addSheet1Row = (cells, type, mergeConfig = null) => {
    const rIdx = sheet1Data.length;
    const fullRow = [cells[0] ?? '', cells[1] ?? '', cells[2] ?? '', cells[3] ?? '', cells[4] ?? ''];
    sheet1Data.push(fullRow);
    rowTypes1.push({ type, mergeConfig });
    if (mergeConfig) {
      sheet1Merges.push({ s: { r: rIdx, c: mergeConfig[0] }, e: { r: rIdx, c: mergeConfig[1] } });
    }
    return rIdx;
  };

  // 1. BANNER PRINCIPAL
  addSheet1Row(['REPORTE DE ANÁLISIS Y ESTADÍSTICAS — OPPROS', '', '', '', ''], 'banner', [0, 4]);

  // 2. METADATOS DE LA ENCUESTA (Cada metadato con su fila completa para que nunca se corte texto ni fechas)
  const exportDateStr = new Date().toLocaleString('es', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
  const statusLabel = analytics.status === 'active' ? 'Activa / Publicada' : (analytics.status === 'closed' ? 'Cerrada' : analytics.status);

  addSheet1Row(['Título de la encuesta:', analytics.surveyTitle, '', '', ''], 'meta', [1, 4]);
  if (analytics.surveyDesc) {
    addSheet1Row(['Descripción:', analytics.surveyDesc, '', '', ''], 'meta', [1, 4]);
  }
  addSheet1Row(['Estado de la encuesta:', statusLabel, '', '', ''], 'meta', [1, 4]);
  addSheet1Row(['Creador / Propietario:', analytics.ownerName, '', '', ''], 'meta', [1, 4]);
  addSheet1Row(['Fecha de creación:', analytics.createdAt, '', '', ''], 'meta', [1, 4]);
  addSheet1Row(['Fecha de exportación:', exportDateStr, '', '', ''], 'meta', [1, 4]);

  // Separador
  sheet1Data.push(['', '', '', '', '']);
  rowTypes1.push({ type: 'empty' });

  // 3. MÉTRICAS CLAVE (KPIs)
  addSheet1Row(['MÉTRICAS CLAVE (KPIs)', '', '', '', ''], 'section', [0, 4]);
  addSheet1Row(['Indicador / Métrica', 'Resultado', 'Detalle Adicional', '', ''], 'theader', [2, 4]);
  addSheet1Row(['Total de Respuestas', analytics.totalResponses, '100% de la muestra recolectada', '', ''], 'data', [2, 4]);
  addSheet1Row(['Tiempo Promedio de Respuesta', analytics.avgDurationStr, 'Duración media por encuestado', '', ''], 'data', [2, 4]);
  addSheet1Row(['Tasa de Abandono Estimada', analytics.dropOffRateStr, 'Porcentaje estimado que no completó', '', ''], 'data', [2, 4]);
  addSheet1Row(['Comentarios Anónimos', analytics.feedbackCount, 'Sugerencias registradas', '', ''], 'data', [2, 4]);
  if (analytics.isQuiz) {
    addSheet1Row(['Puntaje Promedio Quiz', `${analytics.avgQuizScore || 0} pts`, 'Puntuación promedio sobre 100%', '', ''], 'data', [2, 4]);
  }
  if (analytics.npsData) {
    addSheet1Row(['Net Promoter Score (NPS)', `${analytics.npsData.score > 0 ? '+' : ''}${analytics.npsData.score} pts`, 'NPS = % Promotores - % Detractores', '', ''], 'data', [2, 4]);
    addSheet1Row(['- Promotores (calificación 9-10)', analytics.npsData.promoters.count, `${analytics.npsData.promoters.pct}% de los encuestados`, '', ''], 'data', [2, 4]);
    addSheet1Row(['- Pasivos (calificación 7-8)', analytics.npsData.passives.count, `${analytics.npsData.passives.pct}% de los encuestados`, '', ''], 'data', [2, 4]);
    addSheet1Row(['- Detractores (calificación 0-6)', analytics.npsData.detractors.count, `${analytics.npsData.detractors.pct}% de los encuestados`, '', ''], 'data', [2, 4]);
  }

  // Separador
  sheet1Data.push(['', '', '', '', '']);
  rowTypes1.push({ type: 'empty' });

  // 4. DISTRIBUCIÓN HORARIA
  addSheet1Row(['DISTRIBUCIÓN DE PARTICIPACIÓN POR FRANJA HORARIA', '', '', '', ''], 'section', [0, 4]);
  addSheet1Row(['Franja Horaria', 'Rango Horario', 'Respuestas', 'Porcentaje', ''], 'theader', [3, 4]);
  addSheet1Row(['Mañana', '06:00 - 12:00 hs', analytics.peakHours.manana.count, `${analytics.peakHours.manana.pct}%`, ''], 'data', [3, 4]);
  addSheet1Row(['Tarde', '12:00 - 18:00 hs', analytics.peakHours.tarde.count, `${analytics.peakHours.tarde.pct}%`, ''], 'data', [3, 4]);
  addSheet1Row(['Noche', '18:00 - 24:00 hs', analytics.peakHours.noche.count, `${analytics.peakHours.noche.pct}%`, ''], 'data', [3, 4]);
  addSheet1Row(['Madrugada', '00:00 - 06:00 hs', analytics.peakHours.madrugada.count, `${analytics.peakHours.madrugada.pct}%`, ''], 'data', [3, 4]);

  // Separador
  sheet1Data.push(['', '', '', '', '']);
  rowTypes1.push({ type: 'empty' });

  // 5. DESGLOSE DETALLADO POR PREGUNTA
  addSheet1Row(['ANÁLISIS DETALLADO POR PREGUNTA', '', '', '', ''], 'section', [0, 4]);

  analytics.questions.forEach((q) => {
    // Título de la pregunta (banner suave)
    addSheet1Row([`P${q.index}. ${q.text}`, '', '', '', ''], 'qheader', [0, 4]);

    // Metadata de la pregunta
    const extraStat = q.hasCorrect
      ? `Efectividad: ${q.accuracyPct}% (${q.correctCount}/${q.totalAnswers})`
      : (q.numStats
        ? `Prom: ${q.numStats.avg} | Mediana: ${q.numStats.median ?? '—'} | Mín: ${q.numStats.min} | Máx: ${q.numStats.max} | Moda: ${q.numStats.mode ?? '—'}`
        : (q.textStats ? `Únicas: ${q.textStats.uniqueCount} | Líder: ${q.textStats.topAnswer} (${q.textStats.topAnswerPct}%)` : ''));
    addSheet1Row([`Tipo: ${q.type}`, `Total Respuestas: ${q.totalAnswers} (${q.responseRate}%)`, extraStat, '', ''], 'meta_sub', [2, 4]);

    if (q.rankingStats && q.rankingStats.length) {
      addSheet1Row(['Puesto', 'Elemento', 'Posición promedio', '1º lugar', 'Porcentaje 1º lugar'], 'theader');
      q.rankingStats.forEach((st, rIdx) => {
        addSheet1Row([`#${rIdx + 1}`, sanitizeExcelCellValue(st.item), st.avgRank, st.firstPlace, `${st.firstPlacePct}%`], 'data');
      });
    } else if (q.options && q.options.length) {
      if (analytics.isQuiz && q.type === 'quiz') {
        addSheet1Row(['Opción', 'Votos / Frecuencia', 'Porcentaje', 'Es Correcta', 'Puntos'], 'theader');
        q.options.forEach(opt => {
          addSheet1Row([sanitizeExcelCellValue(opt.label), opt.count, `${opt.pct}%`, opt.isCorrect ? 'SÍ' : 'NO', opt.points], 'data');
        });
      } else {
        addSheet1Row(['Opción / Valor', 'Votos / Frecuencia', 'Porcentaje', '', ''], 'theader', [2, 4]);
        q.options.forEach(opt => {
          addSheet1Row([sanitizeExcelCellValue(opt.label), opt.count, `${opt.pct}%`, '', ''], 'data', [2, 4]);
        });
      }
    }
    if (q.matrixData && q.matrixData.length) {
      addSheet1Row(['Fila / Criterio', 'Columna / Opción', 'Respuestas', 'Porcentaje', ''], 'theader', [3, 4]);
      q.matrixData.forEach(m => {
        addSheet1Row([sanitizeExcelCellValue(m.row), sanitizeExcelCellValue(m.col), m.count, `${m.pct}%`, ''], 'data', [3, 4]);
      });
    }
    if (q.textAnswers && q.textAnswers.length) {
      addSheet1Row(['#', 'Respuesta Registrada', '', '', ''], 'theader', [1, 4]);
      q.textAnswers.forEach((ans, aIdx) => {
        addSheet1Row([aIdx + 1, sanitizeExcelCellValue(ans), '', '', ''], 'data', [1, 4]);
      });
    }
    // Separador entre preguntas
    sheet1Data.push(['', '', '', '', '']);
    rowTypes1.push({ type: 'empty' });
  });

  const wsAnalysis = XLSX.utils.aoa_to_sheet(sheet1Data);
  wsAnalysis['!merges'] = sheet1Merges;
  wsAnalysis['!cols'] = [
    { wch: 38 }, // Col 0: Etiquetas completas sin corte ('Fecha de exportación:' cabe con holgura)
    { wch: 28 }, // Col 1: Conteos, rangos, valores
    { wch: 24 }, // Col 2: Porcentajes, detalles
    { wch: 18 }, // Col 3: Aciertos / opciones
    { wch: 18 }  // Col 4: Puntos / extras
  ];

  // Altura dinámica de filas para Hoja 1 para que ninguna celda combinada o texto se corte
  const sheet1RowHeights = [];
  sheet1Data.forEach((row, rIdx) => {
    const rowInfo = rowTypes1[rIdx];
    if (!rowInfo || rowInfo.type === 'empty') {
      sheet1RowHeights.push({ hpt: 14 });
      return;
    }
    const type = rowInfo.type;
    if (type === 'banner') {
      sheet1RowHeights.push({ hpt: 32 });
    } else if (type === 'section') {
      sheet1RowHeights.push({ hpt: 26 });
    } else if (type === 'qheader') {
      const qText = String(row[0] || '');
      const qLines = Math.max(1, Math.ceil(qText.length / 110));
      sheet1RowHeights.push({ hpt: Math.min(80, Math.max(26, qLines * 20)) });
    } else if (type === 'theader') {
      sheet1RowHeights.push({ hpt: 22 });
    } else if (type === 'meta') {
      const metaVal = String(row[1] || '');
      const lines = Math.max(1, Math.ceil(metaVal.length / 85));
      sheet1RowHeights.push({ hpt: Math.min(90, Math.max(22, lines * 19)) });
    } else {
      let maxCellLines = 1;
      row.forEach((cVal, cIdx) => {
        const text = String(cVal || '');
        const nlines = (text.match(/\n/g) || []).length + 1;
        const availableW = (rowInfo.mergeConfig && cIdx === 1) ? 85 : (wsAnalysis['!cols'][cIdx]?.wch || 25);
        const wlines = Math.ceil(text.length / Math.max(10, availableW - 2));
        maxCellLines = Math.max(maxCellLines, nlines, wlines);
      });
      const hpt = maxCellLines > 1 ? Math.min(140, Math.max(22, maxCellLines * 19)) : 22;
      sheet1RowHeights.push({ hpt });
    }
  });
  wsAnalysis['!rows'] = sheet1RowHeights;

  // Apply cell styles to Sheet 1 with full borders on every cell
  sheet1Data.forEach((row, rIdx) => {
    const rowInfo = rowTypes1[rIdx];
    if (!rowInfo || rowInfo.type === 'empty') return;
    const type = rowInfo.type;

    row.forEach((cellVal, cIdx) => {
      const cellRef = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
      if (!wsAnalysis[cellRef]) wsAnalysis[cellRef] = { t: 's', v: '' };

      if (type === 'banner') {
        wsAnalysis[cellRef].s = headerBannerStyle;
      } else if (type === 'section') {
        wsAnalysis[cellRef].s = sectionHeaderStyle;
      } else if (type === 'qheader') {
        wsAnalysis[cellRef].s = questionHeaderStyle;
      } else if (type === 'theader') {
        wsAnalysis[cellRef].s = tableHeaderStyle;
      } else if (type === 'data') {
        wsAnalysis[cellRef].s = (rIdx % 2 === 0) ? altDataCellStyle : dataCellStyle;
      } else if (type === 'meta') {
        wsAnalysis[cellRef].s = (cIdx === 0) ? metaLabelStyle : metaValueStyle;
      } else if (type === 'meta_sub') {
        wsAnalysis[cellRef].s = metaValueStyle;
      }
    });
  });

  XLSX.utils.book_append_sheet(wb, wsAnalysis, 'Resumen y Análisis');

  // ----------------------------------------------------
  // HOJA 2: RESPUESTAS INDIVIDUALES
  // ----------------------------------------------------
  const qs = survey.questions || [];
  const hasQuiz = !!survey.isQuiz;
  const rawHeaders = ['#', 'Fecha y Hora', 'Duración (seg)', 'Usuario', 'Email', ...(hasQuiz ? ['Puntaje Quiz'] : []), ...qs.map((q, i) => `P${i+1}. ${q.text || q.id}`)];

  const rawRows = responses.map((r, i) => {
    const duration = r.durationSeconds ? `${r.durationSeconds}s` : 'N/A';
    const score = hasQuiz ? (r.quizScore !== undefined ? r.quizScore : 0) : null;
    const formattedAnswers = qs.map(q => sanitizeExcelCellValue(formatAnswerForExport(q, r.answers?.[q.id])));
    const formattedDate = r.timestamp
      ? new Date(r.timestamp).toLocaleString('es', {
          day: '2-digit', month: '2-digit', year: 'numeric',
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        })
      : 'N/A';

    return [
      i + 1,
      formattedDate,
      duration,
      sanitizeExcelCellValue(r.userName || 'Anónimo'),
      sanitizeExcelCellValue(r.userEmail || ''),
      ...(hasQuiz ? [score] : []),
      ...formattedAnswers
    ];
  });

  const sheet2Data = [rawHeaders, ...rawRows];
  const wsResponses = XLSX.utils.aoa_to_sheet(sheet2Data);

  // Auto-calculated column widths with generous limits for long text responses
  const sheet2Cols = [
    { wch: 6 },  // #
    { wch: 24 }, // Fecha y Hora (suficiente ancho para evitar '###' bajo cualquier configuración regional)
    { wch: 15 }, // Duración
    { wch: 24 }, // Usuario
    { wch: 28 }  // Email
  ];
  if (hasQuiz) {
    sheet2Cols.push({ wch: 15 }); // Puntaje Quiz
  }
  qs.forEach((q, idx) => {
    const qHeaderLen = (`P${idx+1}. ${q.text || q.id}`).length;
    let maxAnsLen = 0;
    responses.forEach(r => {
      const ansStr = String(formatAnswerForExport(q, r.answers?.[q.id]) || '');
      if (ansStr.length > maxAnsLen) maxAnsLen = ansStr.length;
    });
    // Si la respuesta o pregunta es de texto largo, expandir hasta 65 caracteres de ancho
    const targetW = Math.max(18, Math.min(qHeaderLen + 4, 45), maxAnsLen + 3);
    const w = Math.min(65, Math.max(20, targetW));
    sheet2Cols.push({ wch: w });
  });
  wsResponses['!cols'] = sheet2Cols;

  // Freeze panes: Keep header row visible on scroll
  wsResponses['!views'] = [{ state: 'frozen', ySplit: 1 }];

  // Altura dinámica de filas para Hoja 2 para respuestas largas o multilínea
  const sheet2RowHeights = [{ hpt: 28 }]; // Fila de cabecera amplia
  sheet2Data.slice(1).forEach((row) => {
    let maxLines = 1;
    row.forEach((cellVal, cIdx) => {
      const strVal = String(cellVal || '');
      const colW = sheet2Cols[cIdx]?.wch || 25;
      const explicitNewlines = (strVal.match(/\n/g) || []).length + 1;
      const wrappedLines = Math.ceil(strVal.length / Math.max(10, colW - 2));
      const cellLines = Math.max(explicitNewlines, wrappedLines);
      if (cellLines > maxLines) maxLines = cellLines;
    });
    const hpt = maxLines > 1 ? Math.min(140, Math.max(24, maxLines * 18)) : 22;
    sheet2RowHeights.push({ hpt });
  });
  wsResponses['!rows'] = sheet2RowHeights;

  // Apply cell styles to Sheet 2
  sheet2Data.forEach((row, rIdx) => {
    row.forEach((cellVal, cIdx) => {
      const cellRef = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
      if (!wsResponses[cellRef]) wsResponses[cellRef] = { t: 's', v: '' };

      if (rIdx === 0) {
        wsResponses[cellRef].s = primaryHeaderStyle;
      } else {
        const isCenterCol = (cIdx === 0 || cIdx === 1 || cIdx === 2 || (hasQuiz && cIdx === 5));
        const baseStyle = (rIdx % 2 === 0) ? altDataCellStyle : dataCellStyle;
        wsResponses[cellRef].s = {
          ...baseStyle,
          alignment: {
            vertical: 'top',
            horizontal: isCenterCol ? 'center' : 'left',
            wrapText: true
          }
        };
      }
    });
  });

  XLSX.utils.book_append_sheet(wb, wsResponses, 'Respuestas Completas');

  // ----------------------------------------------------
  // HOJA 3: COMENTARIOS ANÓNIMOS (si existen)
  // ----------------------------------------------------
  if (feedbackList && feedbackList.length) {
    const fbHeaders = ['#', 'Fecha y Hora', 'Comentario Anónimo'];
    const fbRows = feedbackList.map((f, i) => [
      i + 1,
      f.timestamp
        ? new Date(f.timestamp).toLocaleString('es', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
          })
        : 'N/A',
      sanitizeExcelCellValue(f.text || '')
    ]);
    const sheet3Data = [fbHeaders, ...fbRows];
    const wsFeedback = XLSX.utils.aoa_to_sheet(sheet3Data);
    wsFeedback['!cols'] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 80 }
    ];
    wsFeedback['!views'] = [{ state: 'frozen', ySplit: 1 }];

    const sheet3RowHeights = [{ hpt: 28 }];
    sheet3Data.slice(1).forEach((row) => {
      const textVal = String(row[2] || '');
      const explicitNewlines = (textVal.match(/\n/g) || []).length + 1;
      const wrappedLines = Math.ceil(textVal.length / 75);
      const lines = Math.max(explicitNewlines, wrappedLines);
      const hpt = lines > 1 ? Math.min(140, Math.max(24, lines * 18)) : 22;
      sheet3RowHeights.push({ hpt });
    });
    wsFeedback['!rows'] = sheet3RowHeights;

    sheet3Data.forEach((row, rIdx) => {
      row.forEach((cellVal, cIdx) => {
        const cellRef = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
        if (!wsFeedback[cellRef]) wsFeedback[cellRef] = { t: 's', v: '' };

        if (rIdx === 0) {
          wsFeedback[cellRef].s = primaryHeaderStyle;
        } else {
          const isCenter = (cIdx === 0 || cIdx === 1);
          const baseStyle = (rIdx % 2 === 0) ? altDataCellStyle : dataCellStyle;
          wsFeedback[cellRef].s = {
            ...baseStyle,
            alignment: {
              vertical: 'top',
              horizontal: isCenter ? 'center' : 'left',
              wrapText: true
            }
          };
        }
      });
    });

    XLSX.utils.book_append_sheet(wb, wsFeedback, 'Comentarios Anónimos');
  }

  XLSX.writeFile(wb, `${cleanTitle}_analisis_completo.xlsx`);
}

export async function exportSurveyCSV(surveyId, ownerUid = null) {
  const survey = await getSurveyById(surveyId, ownerUid);
  if (!survey) return;
  const responses = await getResponses(surveyId, survey._ownerId || ownerUid);
  exportResponsesToCSV(survey, responses);
}

// ============================================================
// SCREEN MANAGEMENT & SPA ROUTING SYNC
// ============================================================
export function updateNavActiveState(screenId) {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.remove('active');
    const onclickStr = btn.getAttribute('onclick') || '';
    if (screenId === 'search-screen' && onclickStr.includes('renderSearchScreen')) {
      btn.classList.add('active');
    }
  });
}

export function showScreen(id) {
  if (id === 'admin-screen') {
    if (typeof window.isAdmin === 'function' && !window.isAdmin()) {
      window.location.replace('404.html');
      return;
    }
  }
  const el = document.getElementById(id);
  if (!el) return;

  const wasActive = el.classList.contains('active');
  if (!wasActive) {
    document.querySelectorAll('.screen').forEach(s => {
      if (s !== el) s.classList.remove('active');
    });
    el.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  updateNavActiveState(id);

  // Sincronizar hash de la URL para que el historial del navegador (atrás/adelante) funcione siempre
  if (!window._navigatingFromHash) {
    const screenToHash = {
      'home-screen': '#home',
      'search-screen': '#search',
      'profile-screen': '#profile',
      'builder-screen': '#builder',
      'admin-screen': '#admin',
      'login-screen': '#login'
    };
    const targetHash = screenToHash[id];
    if (targetHash && location.hash !== targetHash) {
      if (id === 'home-screen' && (!location.hash || location.hash === '#' || location.hash === '#home')) {
        // Ya estamos en la pantalla principal
      } else if (id === 'profile-screen' && location.hash.startsWith('#profile')) {
        // Ya estamos en alguna ruta de perfil (#profile o #profile/uid) — no sobreescribir con hash genérico
      } else {
        history.replaceState(null, '', targetHash);
      }
    }
  }
}
window.showScreen = showScreen;
window._showScreen = showScreen;
window.updateNavActiveState = updateNavActiveState;

/** Helper para convertir HEX (#RRGGBB o #RGB) a string RGB ('r, g, b') */
export function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string') return '200, 106, 8';
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  if (clean.length !== 6) return '200, 106, 8';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${isNaN(r) ? 200 : r}, ${isNaN(g) ? 106 : g}, ${isNaN(b) ? 8 : b}`;
}
window.hexToRgb = hexToRgb;


