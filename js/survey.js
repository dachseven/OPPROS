// ============================================================
// survey.js — Responder encuestas con auth, consentimiento y anti-duplicado
// ============================================================

import { getSurveyById, getResponses, addResponse, editResponse as editResponseInDb, checkUserResponded, getSurveyClosedReason, getVisibleQuestions, uid, addSurveyFeedback, showScreen, getCorrectAnswersSet, isAnswerCorrect } from './data.js';
import { currentUser, loginWithGoogle, isAdmin } from './firebase-config.js';
import { t } from './i18n.js?v=3';


let takeSurveyData = null;
let takeAnswers = {};
let takeEditResponseId = null;
let takeStartTime = null;
let takeTimerInterval = null;
let takeCurrentStep = 0;
let currentDisplayedStepQId = null;

function clearTakeTimer() {
  if (takeTimerInterval) {
    clearInterval(takeTimerInterval);
    takeTimerInterval = null;
  }
}

function startSurveyTimer(timeLimitSeconds) {
  clearTakeTimer();
  function updateTimer() {
    if (!takeStartTime) return;
    const elapsed = Math.floor((Date.now() - takeStartTime) / 1000);
    const left = Math.max(0, timeLimitSeconds - elapsed);
    const el = document.getElementById('take-timer-countdown');
    const badge = document.getElementById('take-timer-badge');

    if (el) {
      const mins = Math.floor(left / 60).toString().padStart(2, '0');
      const secs = (left % 60).toString().padStart(2, '0');
      el.textContent = `${mins}:${secs}`;
    }

    if (badge && left <= 60) {
      badge.style.borderColor = 'var(--danger)';
      badge.style.color = 'var(--danger)';
    }

    if (left <= 0) {
      clearTakeTimer();
      alert('⏰ ¡Se ha agotado el tiempo límite! Tus respuestas recopiladas serán enviadas automáticamente.');
      if (window.submitSurvey) window.submitSurvey(true);
    }
  }
  updateTimer();
  takeTimerInterval = setInterval(updateTimer, 1000);
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeJs(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '&quot;')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
}

// ============================================================
// ORIGIN & PLATFORM TRACKING
// ============================================================
let currentSessionOrigin = null;

export function detectResponseOrigin() {
  if (currentSessionOrigin) return currentSessionOrigin;

  const searchParams = new URLSearchParams(window.location.search);
  let hashQuery = '';
  if (window.location.hash.includes('?')) {
    hashQuery = window.location.hash.split('?')[1];
  }
  const hashParams = new URLSearchParams(hashQuery);

  let isIframe = false;
  try {
    isIframe = window.self !== window.top;
  } catch (e) {
    isIframe = true;
  }
  const isPopup = searchParams.get('popup') === 'true' || hashParams.get('popup') === 'true' || searchParams.get('mode') === 'popup';

  let platform = 'app';
  if (isIframe) {
    platform = isPopup ? 'popup' : 'embed';
  }

  let channel = searchParams.get('src') || searchParams.get('utm_source') ||
                hashParams.get('src') || hashParams.get('utm_source');

  const ref = document.referrer;
  let referrerHostname = '';
  if (ref) {
    try {
      const refUrl = new URL(ref);
      if (refUrl.hostname !== window.location.hostname) {
        referrerHostname = refUrl.hostname.replace(/^www\./, '');
      }
    } catch(e) {}
  }

  if (!channel) {
    if (referrerHostname) {
      if (referrerHostname.includes('whatsapp') || referrerHostname.includes('wa.me')) channel = 'whatsapp';
      else if (referrerHostname.includes('twitter') || referrerHostname.includes('t.co') || referrerHostname.includes('x.com')) channel = 'x';
      else if (referrerHostname.includes('instagram')) channel = 'instagram';
      else if (referrerHostname.includes('facebook') || referrerHostname.includes('fb.com')) channel = 'facebook';
      else if (referrerHostname.includes('linkedin') || referrerHostname.includes('lnkd.in')) channel = 'linkedin';
      else if (referrerHostname.includes('google')) channel = 'google';
      else channel = referrerHostname;
    } else {
      channel = isIframe ? (isPopup ? 'popup' : 'embed') : 'direct';
    }
  }

  // Normalizar nombres
  if (channel === 'fb') channel = 'facebook';
  if (channel === 'twitter') channel = 'x';

  currentSessionOrigin = {
    platform,
    channel,
    referrer: ref || null
  };
  return currentSessionOrigin;
}
window.detectResponseOrigin = detectResponseOrigin;

// ============================================================
// INICIAR ENCUESTA
// ============================================================
export async function takeSurvey(id, ownerUid = null) {
  // Capturar origen antes de que posibles reescrituras de hash limpien query params
  detectResponseOrigin();

  // getSurveyById busca por owner explícito si viene en el link; si no, usa fallback compatible.
  takeSurveyData = await getSurveyById(id, ownerUid);
  if (!takeSurveyData) {
    showSurveyClosed('La encuesta no existe o ya no se encuentra disponible.');
    return;
  }
  const s = takeSurveyData;
  if (!Array.isArray(s.questions)) s.questions = [];

  const ownerPart = (ownerUid || s._ownerId || s.ownerId) ? `${ownerUid || s._ownerId || s.ownerId}/` : '';
  const expectedHash = `#survey/${ownerPart}${id}`;
  if (!window._navigatingFromHash && location.hash !== expectedHash) {
    location.hash = expectedHash;
  }

  // Para verificar límite de respuestas usamos responseCount del doc de la encuesta.
  const respsCount = typeof s.responseCount === 'number'
    ? s.responseCount
    : (currentUser() ? (await getResponses(id, s._ownerId)).length : 0);

  const isRestricted = s.visibility === 'private_access';
  const requiresAuth = s.requireLogin || isRestricted;

  // Admin puede siempre responder/previsualizar
  if (!isAdmin()) {
    const reason = getSurveyClosedReason(s, respsCount);
    if (reason) { showSurveyClosed(reason); return; }

    // Si la encuesta requiere login o es de acceso restringido
    if (requiresAuth) {
      const user = currentUser();
      if (!user) {
        showConsentAndLogin(s);
        return;
      }

      // Validar lista de emails autorizados en visibilidad restringida
      const isOwner = (s._ownerId === user.uid || s.ownerId === user.uid);
      if (isRestricted && !isOwner) {
        const allowedList = (s.restrictedEmails || []).map(e => e.trim().toLowerCase());
        const userEmail = (user.email || '').toLowerCase();
        if (allowedList.length > 0 && !allowedList.includes(userEmail)) {
          showSurveyClosed(`Acceso restringido: La cuenta (${escapeHtml(user.email)}) no se encuentra autorizada para responder esta encuesta.`);
          return;
        }
      }

      // Verificar si ya respondió
      const alreadyAnswered = await checkUserResponded(id, s._ownerId);
      if (alreadyAnswered) {
        showSurveyClosed('Ya enviaste una respuesta a esta encuesta. Solo se permite una respuesta por cuenta.');
        return;
      }

      // Mostrar pantalla de consentimiento antes de responder
      showConsentScreen(s, () => {
        takeAnswers = {};
        takeEditResponseId = null;
        takeCurrentStep = 0;
        renderTakeSurvey();
        showScreen('take-screen');
      });
      return;
    }
  }

  takeAnswers = {};
  takeEditResponseId = null;
  takeCurrentStep = 0;
  renderTakeSurvey();
  showScreen('take-screen');
}

// ============================================================
// PANTALLA DE CONSENTIMIENTO + LOGIN
// ============================================================
function showConsentAndLogin(survey) {
  showScreen('take-screen');
  const safeTitle = escapeHtml(survey.title || '');
  const wrapper = document.getElementById('take-wrapper');
  if (!wrapper) return;
  wrapper.innerHTML = `
    <div class="thank-you" style="border-color:var(--border2);max-width:500px">
      <i class="ti ti-shield-check" style="color:#6D28D9;font-size:2.5rem"></i>
      <h2>${t('survey.loginRequiredTitle')}</h2>
      <p style="margin-bottom:1.5rem">${safeTitle}</p>
      <div style="background:#F5F3FF;border:1px solid #DDD6FE;border-radius:12px;padding:1.25rem;text-align:left;margin-bottom:1.5rem">
        <p style="font-weight:600;margin-bottom:0.75rem;color:#5B21B6"><i class="ti ti-info-circle"></i> ${t('survey.sharedInfoTitle')}</p>
        <ul style="margin:0;padding-left:1.25rem;font-size:13px;color:var(--text2);line-height:1.8">
          <li>${t('survey.sharedInfo1')}</li>
          <li>${t('survey.sharedInfo2')}</li>
          <li>${t('survey.sharedInfo3')}</li>
          <li>${t('survey.sharedInfo4')}</li>
        </ul>
        <p style="font-size:12px;color:var(--text3);margin-top:0.75rem">${t('survey.sharedNotice')}</p>
      </div>
      <button class="submit-btn" style="max-width:320px;display:flex;align-items:center;gap:10px;justify-content:center" onclick="loginAndTakeSurvey('${survey.id}','${survey._ownerId || survey.ownerId || ''}')">
        <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#fff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#fff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#fff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
        ${t('survey.loginGoogleBtn')}
      </button>
      <button class="nav-btn" onclick="appBack('#home')" style="margin-top:10px;width:100%;justify-content:center">${t('actions.cancel')}</button>
    </div>`;
}

function showConsentScreen(survey, onAccept) {
  const user = currentUser();
  const userName = escapeHtml(user?.displayName || user?.email || 'Usuario');
  const userEmail = escapeHtml(user?.email || '');
  const userPhoto = user?.photoURL || '';
  const surveyTitle = escapeHtml(survey.title || '');
  showScreen('take-screen');
  const wrapper = document.getElementById('take-wrapper');
  if (!wrapper) return;
  wrapper.innerHTML = `
    <div class="thank-you" style="border-color:var(--border2);max-width:500px">
      ${userPhoto ? `<img src="${userPhoto}" style="width:56px;height:56px;border-radius:50%;margin-bottom:0.5rem;object-fit:cover">` : ''}
      <h2>${t('survey.helloUser', { name: userName })}</h2>
      ${userEmail ? `<p style="color:var(--text3);margin-bottom:1.5rem">${userEmail}</p>` : ''}
      <div style="background:#F5F3FF;border:1px solid #DDD6FE;border-radius:12px;padding:1.25rem;text-align:left;margin-bottom:1.5rem">
        <p style="font-weight:600;margin-bottom:0.75rem;color:#5B21B6"><i class="ti ti-shield-check"></i> ${t('survey.consentTitle')}</p>
        <ul style="margin:0;padding-left:1.25rem;font-size:13px;color:var(--text2);line-height:1.8">
          <li>Nombre: <strong>${userName}</strong></li>
          <li>Email: <strong>${userEmail}</strong></li>
          <li>Tus respuestas a <strong>${surveyTitle}</strong></li>
        </ul>
        <p style="font-size:12px;color:var(--text3);margin-top:0.75rem">${t('survey.consentNotice')}</p>
      </div>
      <button class="submit-btn" style="max-width:300px" id="consent-accept-btn">
        ${t('survey.consentBtn')} <i class="ti ti-arrow-right" style="margin-left:6px"></i>
      </button>
      <button class="nav-btn" onclick="appBack('#home')" style="margin-top:10px;width:100%;justify-content:center">${t('actions.cancel')}</button>
    </div>`;
  const acceptBtn = document.getElementById('consent-accept-btn');
  if (acceptBtn) acceptBtn.onclick = onAccept;
}

window.loginAndTakeSurvey = async function(surveyId, ownerUid = null) {
  try {
    await loginWithGoogle();
    await takeSurvey(surveyId, ownerUid);
  } catch (e) {
    alert('Error al iniciar sesión: ' + e.message);
  }
};

// ============================================================
// EDIT MODE
// ============================================================
export async function editResponseMode(surveyId, responseId, ownerUid = null) {
  takeSurveyData = await getSurveyById(surveyId, ownerUid);
  if (!takeSurveyData) return;
  const responses = await getResponses(surveyId, takeSurveyData._ownerId);
  const response = responses.find(r => r.id === responseId);
  if (!response) return;

  takeAnswers = JSON.parse(JSON.stringify(response.answers || {}));
  takeEditResponseId = responseId;
  renderTakeSurvey(true);
  showScreen('take-screen');
}

function showSurveyClosed(reason) {
  showScreen('take-screen');
  const wrapper = document.getElementById('take-wrapper');
  if (!wrapper) return;
  wrapper.innerHTML = `
    <div class="thank-you" style="border-color:var(--border2)">
      <i class="ti ti-lock" style="color:var(--text3)"></i>
      <h2>${t('survey.closedTitle')}</h2>
      <p>${reason}</p>
      <button class="submit-btn" onclick="appBack('#home')" style="margin-top:1.5rem;max-width:300px">${t('survey.backHome')}</button>
    </div>`;
}

// ============================================================
// RENDER
// ============================================================
function renderTakeSurvey(editMode = false) {
  const s = takeSurveyData;
  if (!s) return;
  currentDisplayedStepQId = null;
  if (!Array.isArray(s.questions)) s.questions = [];
  const wrapper = document.getElementById('take-wrapper');
  if (!wrapper) return;

  const editBanner = editMode
    ? `<div style="background:#FEF9C3;border:1px solid #FDE047;border-radius:8px;padding:10px 14px;margin-bottom:1rem;font-size:13px;color:#713F12;display:flex;align-items:center;gap:8px"><i class="ti ti-edit"></i> ${t('survey.editModeNotice')}</div>`
    : '';

  const user = currentUser();
  const userBanner = (user && !editMode && s.requireLogin)
    ? `<div style="display:flex;align-items:center;gap:10px;padding:10px 14px;background:var(--surface2);border-radius:8px;margin-bottom:1rem;font-size:13px">
        <img src="${user.photoURL || ''}" style="width:28px;height:28px;border-radius:50%;object-fit:cover">
        <span>${t('survey.respondingAs')} <strong>${user.displayName}</strong> · ${user.email}</span>
       </div>`
    : '';

  takeStartTime = Date.now();
  const hasTimeLimit = s.timeLimit && s.timeLimit > 0;
  const timerBadgeHtml = hasTimeLimit
    ? `<div id="take-timer-badge" class="take-timer-badge" style="display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;padding:10px 16px;background:var(--surface2);border:1.5px solid var(--primary);border-radius:var(--radius-lg);margin-bottom:1.5rem;font-weight:700;color:var(--primary);font-size:15px;box-shadow:0 4px 12px rgba(0,0,0,0.05);transition:all .3s">
        <i class="ti ti-alarm" style="font-size:1.2rem"></i>
        <span>${t('survey.timeRemaining')} <strong id="take-timer-countdown">--:--</strong></span>
        <span style="font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:12px;background:var(--primary-light);color:var(--primary);border:1px solid var(--primary);display:inline-flex;align-items:center;gap:4px">
          <i class="ti ti-clock-play"></i> Autoentrega
        </span>
       </div>`
    : '';

  const isStep = !editMode && s.stepMode === true;

  const progressHtml = isStep
    ? `<div class="step-progress-wrapper" style="margin-bottom:1.5rem">
         <div class="step-progress-bar">
           <div class="step-progress-fill" id="take-progress-fill" style="width:0%"></div>
         </div>
         <div class="step-progress-meta" style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--text3);font-weight:600;margin-top:6px">
           <span id="step-progress-label">Pregunta 1 de ${s.questions.length}</span>
           <span id="step-progress-percent">0%</span>
         </div>
       </div>`
    : (s.showProgress !== false ? '<div class="progress-bar"><div class="progress-fill" id="take-progress" style="width:0%"></div></div>' : '');

  const stepNavHtml = isStep
    ? `<div class="step-nav-buttons" id="step-nav" style="display:flex;gap:12px;align-items:center;margin-top:1.5rem">
         <button type="button" class="btn-secondary" id="step-prev-btn" onclick="stepPrev()" style="display:none;padding:12px 20px;border-radius:var(--radius);font-weight:600;align-items:center;gap:6px">
           <i class="ti ti-arrow-left"></i> Anterior
         </button>
         <button type="button" class="btn-primary" id="step-next-btn" onclick="stepNext()" style="padding:12px 24px;border-radius:var(--radius);font-weight:600;display:inline-flex;align-items:center;gap:6px;margin-left:auto">
           Siguiente <i class="ti ti-arrow-right"></i>
         </button>
       </div>`
    : '';

  const submitStyle = isStep ? 'style="display:none"' : '';

  wrapper.innerHTML = `
    ${editBanner}${userBanner}${timerBadgeHtml}
    <div class="take-header">
      <h1>${escapeHtml(s.title || '')}</h1>
      ${s.description ? `<p>${escapeHtml(s.description)}</p>` : ''}
    </div>
    ${progressHtml}
    <div id="take-questions">
      ${s.questions.map((q, i) => renderTakeQuestion(q, i)).join('')}
    </div>
    ${stepNavHtml}
    <button class="submit-btn" ${submitStyle} onclick="submitSurvey()">${editMode ? '<i class="ti ti-device-floppy" style="margin-right:6px"></i> ' + t('survey.saveChanges') : t('survey.submitAnswers') + ' <i class="ti ti-send" style="margin-left:6px"></i>'}</button>
  `;

  if (hasTimeLimit && !editMode) {
    startSurveyTimer(s.timeLimit);
  } else {
    clearTakeTimer();
  }

  if (editMode) {
    s.questions.forEach(q => {
      const a = takeAnswers[q.id];
      if (a !== undefined && a !== null) setTimeout(() => prefillAnswer(q, a), 50);
    });
  }
  refreshVisibility();
}

function prefillAnswer(q, a) {
  switch (q.type) {
    case 'yes_no': setYesNo(q.id, a); break;
    case 'likert': { const k = (q.likertOpts||[]).indexOf(a); if(k>=0) setScaleOpt(q.id, a, k, 'likert'); break; }
    case 'probabilidad': { const k = (q.probOpts||[]).indexOf(a); if(k>=0) setScaleOpt(q.id, a, k, 'prob'); break; }
    case 'single': if (q.options) { const k = q.options.indexOf(a); if (k >= 0) setSingle(q.id, a, k); } break;
    case 'multi':
      if (Array.isArray(a) && q.options) a.forEach(val => { const k = q.options.indexOf(val); if (k >= 0) { const el = document.getElementById(`multi-${q.id}-${k}`); if (el && !el.classList.contains('selected')) toggleMulti(q.id, val, el); } });
      break;
    case 'rating': if (a) setRating(q.id, a, q.stars || 5); break;
    case 'nps': if (a !== undefined) setNPS(q.id, a); break;
    case 'slider': { const sl = document.getElementById(`slider-${q.id}`); const sv = document.getElementById(`sval-${q.id}`); if (sl) sl.value = a; if (sv) sv.textContent = a; break; }
    case 'text': case 'textarea': case 'email': case 'number': case 'date': case 'time': { const el = document.querySelector(`[onchange*="setAnswer('${q.id}'"]`); if (el) el.value = a; break; }
    case 'dropdown': { const sel = document.querySelector(`select[onchange*="${q.id}"]`); if (sel) sel.value = a; break; }
    case 'matrix': {
      if (a && typeof a === 'object') {
        const rows = q.matrixRows || [];
        const cols = q.matrixCols || [];
        if (a.row && a.col) {
          const ri = rows.indexOf(a.row);
          const ci = cols.indexOf(a.col);
          if (ri >= 0 && ci >= 0) {
            const el = document.getElementById(`matrix-${q.id}-${ri}-${ci}`);
            if (el) el.checked = true;
          }
        } else {
          Object.entries(a).forEach(([r, c]) => {
            const ri = rows.indexOf(r);
            const ci = cols.indexOf(c);
            if (ri >= 0 && ci >= 0) {
              const el = document.getElementById(`matrix-${q.id}-${ri}-${ci}`);
              if (el) el.checked = true;
            }
          });
        }
      }
      break;
    }
    case 'ranking': {
      if (Array.isArray(a)) {
        takeAnswers[q.id] = a;
        if (typeof renderRankingDOM === 'function') {
          renderRankingDOM(q.id);
        }
      }
      break;
    }
    case 'quiz': {
      if (a && typeof a === 'object') {
        if (q.quizMulti && Array.isArray(a.selectedIdxs)) {
          a.selectedIdxs.forEach(k => {
            const el = document.getElementById(`quiz-${q.id}-${k}`);
            if (el && !el.classList.contains('selected')) toggleQuizMulti(q.id, k, el);
          });
        } else if (a.selectedIdx !== undefined) {
          setQuizSingle(q.id, a.selectedIdx);
        }
      }
      break;
    }
    case 'image_choice': {
      const opts = q.imageOpts || [];
      if (q.imageMulti && Array.isArray(a)) {
        a.forEach(label => {
          const k = opts.findIndex(o => o.label === label);
          if (k >= 0) {
            const el = document.getElementById(`imgc-${q.id}-${k}`);
            if (el && !el.classList.contains('selected')) toggleImageChoice(q.id, k, el);
          }
        });
      } else if (typeof a === 'string') {
        const k = opts.findIndex(o => o.label === a);
        if (k >= 0) setImageChoice(q.id, k);
      }
      break;
    }
  }
}

function renderTakeQuestion(q, i) {
  const required = q.required ? '<span class="required">*</span>' : '';
  const desc = q.description ? `<p class="desc">${escapeHtml(q.description)}</p>` : '';
  let input = '';

  switch (q.type) {
    case 'text':
      input = `<input class="take-input" type="text" placeholder="Tu respuesta..." maxlength="250" value="${escapeHtml(takeAnswers[q.id]||'')}" oninput="takeAnswers['${q.id}']=this.value;updateProgress()" onchange="setAnswer('${q.id}',this.value)">`;
      break;
    case 'email':
      input = `<input class="take-input" type="email" placeholder="email@ejemplo.com" maxlength="120" value="${escapeHtml(takeAnswers[q.id]||'')}" oninput="takeAnswers['${q.id}']=this.value;updateProgress()" onchange="setAnswer('${q.id}',this.value)">`;
      break;
    case 'number':
      input = `<input class="take-input" type="number" placeholder="Ingresa un número" min="-9007199254740991" max="9007199254740991" value="${takeAnswers[q.id]!==undefined?takeAnswers[q.id]:''}" oninput="takeAnswers['${q.id}']=this.value;updateProgress()" onchange="setAnswer('${q.id}',this.value)">`;
      break;
    case 'date':
      input = `<input class="take-input" type="date" value="${takeAnswers[q.id]||''}" oninput="takeAnswers['${q.id}']=this.value;updateProgress()" onchange="setAnswer('${q.id}',this.value)">`;
      break;
    case 'time':
      input = `<input class="take-input" type="time" value="${takeAnswers[q.id]||''}" oninput="takeAnswers['${q.id}']=this.value;updateProgress()" onchange="setAnswer('${q.id}',this.value)">`;
      break;
    case 'textarea':
      input = `<textarea class="take-input take-textarea" placeholder="Escribe tu respuesta..." maxlength="2000" oninput="takeAnswers['${q.id}']=this.value;updateProgress()" onchange="setAnswer('${q.id}',this.value)">${escapeHtml(takeAnswers[q.id]||'')}</textarea>`;
      break;
    case 'yes_no':
      input = `<div style="display:flex;gap:10px">
        <div class="take-option" id="yn-yes-${q.id}" onclick="setYesNo('${q.id}','Sí')" style="flex:1;justify-content:center"><i class="ti ti-thumb-up" style="margin-right:6px"></i> Sí</div>
        <div class="take-option" id="yn-no-${q.id}" onclick="setYesNo('${q.id}','No')" style="flex:1;justify-content:center"><i class="ti ti-thumb-down" style="margin-right:6px"></i> No</div>
      </div>`;
      break;
    case 'likert': {
      const lopts = q.likertOpts || ['Muy de acuerdo','De acuerdo','Neutral','En desacuerdo','Muy en desacuerdo'];
      input = `<div style="display:flex;gap:6px;flex-wrap:wrap">${lopts.map((o,k) =>
        `<div class="take-option" id="likert-${q.id}-${k}" onclick="setScaleOpt('${q.id}','${escapeJs(o)}',${k},'likert')"
          style="flex:1;min-width:0;text-align:center;justify-content:center;font-size:12px">${escapeHtml(o)}</div>`).join('')}</div>`;
      break;
    }
    case 'probabilidad': {
      const popts = q.probOpts || ['Sí','Probablemente sí','Probablemente no','No'];
      input = `<div style="display:flex;gap:6px;flex-wrap:wrap">${popts.map((o,k) =>
        `<div class="take-option" id="prob-${q.id}-${k}" onclick="setScaleOpt('${q.id}','${escapeJs(o)}',${k},'prob')"
          style="flex:1;min-width:0;text-align:center;justify-content:center;font-size:12px">${escapeHtml(o)}</div>`).join('')}</div>`;
      break;
    }
    case 'single':
      input = (q.options || []).map((opt, k) => `<div class="take-option" id="single-${q.id}-${k}" onclick="setSingle('${q.id}','${escapeJs(opt)}',${k})"><input type="radio" name="${q.id}"> ${escapeHtml(opt)}</div>`).join('');
      break;
    case 'multi':
      input = (q.options || []).map((opt, k) => `<div class="take-option" id="multi-${q.id}-${k}" onclick="toggleMulti('${q.id}','${escapeJs(opt)}',this)"><input type="checkbox" id="chk-${q.id}-${k}"> ${escapeHtml(opt)}</div>`).join('');
      break;
    case 'dropdown':
      input = `<select class="take-input" onchange="setAnswer('${q.id}',this.value);refreshVisibility();updateProgress()">
        <option value="">Selecciona una opción</option>
        ${(q.options||[]).map(o=>`<option ${o===takeAnswers[q.id]?'selected':''}>${escapeHtml(o)}</option>`).join('')}
      </select>`;
      break;
    case 'slider':
      input = `<div style="padding:0.5rem 0">
        <input type="range" style="width:100%" min="${q.sliderMin||0}" max="${q.sliderMax||100}" step="${q.sliderStep||1}" value="${takeAnswers[q.id]??q.sliderMin??0}" id="slider-${q.id}"
          oninput="setAnswer('${q.id}',Number(this.value));document.getElementById('sval-${q.id}').textContent=this.value;refreshVisibility();updateProgress()">
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text3);margin-top:4px">
          <span>${escapeHtml(String(q.labelLeft||q.sliderMin||0))}</span>
          <span id="sval-${q.id}" style="font-weight:600;color:var(--primary)">${takeAnswers[q.id]??q.sliderMin??0}</span>
          <span>${escapeHtml(String(q.labelRight||q.sliderMax||100))}</span>
        </div>
      </div>`;
      break;
    case 'rating': {
      const total = q.stars || 5;
      input = `<div style="display:flex;gap:6px" id="rating-${q.id}">
        ${Array.from({length:total},(_,k)=>`<span class="take-star" id="star-${q.id}-${k}" onclick="setRating('${q.id}',${k+1},${total})" style="font-size:1.8rem;cursor:pointer">★</span>`).join('')}
      </div>`;
      break;
    }
    case 'nps':
      input = `<div style="display:flex;gap:4px;flex-wrap:wrap">
        ${Array.from({length:11},(_,k)=>`<button class="take-nps-btn" id="nps-${q.id}-${k}" onclick="setNPS('${q.id}',${k})">${k}</button>`).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text3);margin-top:6px"><span>Muy improbable</span><span>Muy probable</span></div>`;
      break;
    case 'quiz': {
      const opts = q.quizOpts || [];
      const multi = q.quizMulti;
      if (multi) {
        input = opts.map((o, k) => `<div class="take-option" id="quiz-${q.id}-${k}" onclick="toggleQuizMulti('${q.id}',${k},this)"><input type="checkbox" id="qchk-${q.id}-${k}"> ${escapeHtml(o.label || '')}</div>`).join('');
      } else {
        input = opts.map((o, k) => `<div class="take-option" id="quiz-${q.id}-${k}" onclick="setQuizSingle('${q.id}',${k})"><input type="radio" name="quiz-${q.id}"> ${escapeHtml(o.label || '')}</div>`).join('');
      }
      break;
    }
    case 'matrix': {
      const rows = q.matrixRows || ['Fila 1'];
      const cols = q.matrixCols || ['Columna 1', 'Columna 2'];
      const currentAns = takeAnswers[q.id];
      input = `<div style="overflow-x:auto">
        <table class="matrix-table" style="width:100%;border-collapse:collapse;font-size:13px">
          <tr>
            <th style="padding:8px;border:1px solid var(--border);text-align:left;background:var(--surface2)"></th>
            ${cols.map(c => `<th style="padding:8px;border:1px solid var(--border);background:var(--surface2);font-weight:600;text-align:center">${escapeHtml(c)}</th>`).join('')}
          </tr>
          ${rows.map((r, ri) => {
            const rowVal = typeof currentAns === 'object' && currentAns !== null ? (currentAns[r] ?? (currentAns.row === r ? currentAns.col : undefined)) : undefined;
            return `
            <tr>
              <td style="padding:8px;border:1px solid var(--border);background:var(--surface2);font-weight:500">${escapeHtml(r)}</td>
              ${cols.map((c, ci) => {
                const isChecked = rowVal === c;
                return `
                <td style="padding:8px;border:1px solid var(--border);text-align:center">
                  <input type="radio" name="matrix-${q.id}-${ri}" id="matrix-${q.id}-${ri}-${ci}" ${isChecked ? 'checked' : ''} onchange="setMatrixAnswer('${q.id}','${escapeJs(r)}','${escapeJs(c)}',this)" style="cursor:pointer">
                </td>
              `;}).join('')}
            </tr>
          `;}).join('')}
        </table>
      </div>`;
      break;
    }
    case 'ranking': {
      const items = q.rankingItems || ['Elemento 1', 'Elemento 2'];
      if (!takeAnswers[q.id] || !Array.isArray(takeAnswers[q.id]) || takeAnswers[q.id].length === 0) {
        takeAnswers[q.id] = [...items];
      }
      const answer = takeAnswers[q.id];
      input = `<div class="ranking-container" id="ranking-${q.id}" style="display:flex;flex-direction:column;gap:8px">
        ${answer.map((item, k) => `
          <div class="ranking-item" id="rank-${q.id}-${k}" draggable="true" ondragstart="rankingDragStart(event,'${q.id}')" ondragover="rankingDragOver(event)" ondrop="rankingDrop(event,'${q.id}',${k})" ondragend="rankingDragEnd(event)" style="
            display:flex;
            align-items:center;
            gap:10px;
            padding:10px 12px;
            border:1px solid var(--border);
            border-radius:8px;
            background:var(--surface2);
            cursor:move;
            user-select:none;
            transition:background 0.2s
          ">
            <span style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:var(--primary);color:white;font-weight:600;font-size:12px;flex-shrink:0">${k+1}</span>
            <span style="flex:1;font-weight:500;font-size:14px">${escapeHtml(item)}</span>
            <div style="display:flex;align-items:center;gap:4px">
              <button type="button" class="btn-sm" style="padding:2px 6px;font-size:12px;cursor:pointer;color:var(--text)" onclick="event.stopPropagation();moveRankingItem('${q.id}',${k},-1)" ${k===0?'disabled style="opacity:0.3;cursor:not-allowed;color:var(--text)"':''} title="Subir"><i class="ti ti-chevron-up" style="color:var(--text)"></i></button>
              <button type="button" class="btn-sm" style="padding:2px 6px;font-size:12px;cursor:pointer;color:var(--text)" onclick="event.stopPropagation();moveRankingItem('${q.id}',${k},1)" ${k===answer.length-1?'disabled style="opacity:0.3;cursor:not-allowed;color:var(--text)"':''} title="Bajar"><i class="ti ti-chevron-down" style="color:var(--text)"></i></button>
              <i class="ti ti-arrows-move" style="color:var(--text3);cursor:grab;font-size:16px;margin-left:4px" title="Arrastrar para ordenar"></i>
            </div>
          </div>
        `).join('')}
      </div>`;
      break;
    }
    case 'image_choice': {
      const opts = q.imageOpts || [];
      const multi = q.imageMulti;
      input = `<div class="image-choice-grid">${opts.map((o, k) => {
        const imgContent = o.imageUrl
          ? `<img src="${o.imageUrl}" alt="${escapeHtml(o.label || '')}" style="width:100%;height:100px;object-fit:cover;">`
          : `<div style="height:100px;background:var(--surface2);display:flex;align-items:center;justify-content:center;color:var(--text3)"><i class="ti ti-photo" style="font-size:28px"></i></div>`;
        return `<div class="image-choice-item" id="imgc-${q.id}-${k}" onclick="${multi?`toggleImageChoice('${q.id}',${k},this)`:`setImageChoice('${q.id}',${k})`}" style="cursor:pointer">${imgContent}<p>${escapeHtml(o.label || '')}</p></div>`;
      }).join('')}</div>`;
      break;
    }
    default:
      input = `<input class="take-input" type="text" placeholder="Tu respuesta..." onchange="setAnswer('${q.id}',this.value)" oninput="updateProgress()">`;
  }

  return `<div class="take-card" id="take-card-${q.id}">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
      <span class="take-question-badge">Pregunta ${i+1}</span>
      ${required}
    </div>
    <h3 class="take-question-text" style="font-size:16px;font-weight:700;line-height:1.4;margin:0 0 10px;color:var(--text)">${escapeHtml(q.text || '(sin texto)')}</h3>
    ${desc}
    ${input}
  </div>`;
}

// ============================================================
// ANSWER HANDLERS (globales para el HTML inline)
// ============================================================
window.setAnswer = (id, val) => { takeAnswers[id] = val; refreshVisibility(); updateProgress(); };

window.setYesNo = (id, val) => {
  takeAnswers[id] = val;
  ['yes','no'].forEach(k => { const el = document.getElementById(`yn-${k}-${id}`); if(el) el.classList.remove('selected'); });
  const el = document.getElementById(`yn-${val==='Sí'?'yes':'no'}-${id}`);
  if(el) el.classList.add('selected');
  refreshVisibility(); updateProgress();
};

window.setScaleOpt = (id, val, k, prefix) => {
  takeAnswers[id] = val;
  document.querySelectorAll(`[id^="${prefix}-${id}-"]`).forEach(el => el.classList.remove('selected'));
  const el = document.getElementById(`${prefix}-${id}-${k}`);
  if(el) el.classList.add('selected');
  refreshVisibility(); updateProgress();
};

window.setSingle = (id, val, k) => {
  takeAnswers[id] = val;
  document.querySelectorAll(`[id^="single-${id}-"]`).forEach(el => el.classList.remove('selected'));
  const el = document.getElementById(`single-${id}-${k}`);
  if(el) { el.classList.add('selected'); el.querySelector('input').checked = true; }
  refreshVisibility(); updateProgress();
};

window.toggleMulti = (id, val, el) => {
  if(!takeAnswers[id]) takeAnswers[id] = [];
  const idx = takeAnswers[id].indexOf(val);
  if(idx>=0) { takeAnswers[id].splice(idx,1); el.classList.remove('selected'); el.querySelector('input').checked=false; }
  else { takeAnswers[id].push(val); el.classList.add('selected'); el.querySelector('input').checked=true; }
  refreshVisibility(); updateProgress();
};

window.setRating = (id, val, total) => {
  takeAnswers[id] = val;
  for(let i=0;i<total;i++) { const s = document.getElementById(`star-${id}-${i}`); if(s) s.className='take-star'+(i<val?' active':''); }
  refreshVisibility(); updateProgress();
};

window.setNPS = (id, val) => {
  takeAnswers[id] = val;
  for(let i=0;i<=10;i++) { const b = document.getElementById(`nps-${id}-${i}`); if(b) b.className='take-nps-btn'+(i===val?' selected':''); }
  refreshVisibility(); updateProgress();
};

// Quiz single choice
window.setQuizSingle = (id, optIdx) => {
  const q = takeSurveyData.questions.find(x => x.id === id);
  if (!q) return;
  takeAnswers[id] = { selectedIdx: optIdx, points: (q.quizOpts[optIdx]||{}).points || 0 };
  document.querySelectorAll(`[id^="quiz-${id}-"]`).forEach(el => el.classList.remove('selected'));
  const el = document.getElementById(`quiz-${id}-${optIdx}`);
  if (el) { el.classList.add('selected'); el.querySelector('input').checked = true; }
  refreshVisibility(); updateProgress();
};

// Quiz multi choice
window.toggleQuizMulti = (id, optIdx, el) => {
  const q = takeSurveyData.questions.find(x => x.id === id);
  if (!q) return;
  if (!takeAnswers[id]) takeAnswers[id] = { selectedIdxs: [], points: 0 };
  const ans = takeAnswers[id];
  const idx = ans.selectedIdxs.indexOf(optIdx);
  if (idx >= 0) {
    ans.selectedIdxs.splice(idx, 1);
    el.classList.remove('selected');
    el.querySelector('input').checked = false;
  } else {
    ans.selectedIdxs.push(optIdx);
    el.classList.add('selected');
    el.querySelector('input').checked = true;
  }
  ans.points = ans.selectedIdxs.reduce((sum, i) => sum + ((q.quizOpts[i]||{}).points || 0), 0);
  refreshVisibility(); updateProgress();
};

// Image choice single
window.setImageChoice = (id, optIdx) => {
  const q = takeSurveyData.questions.find(x => x.id === id);
  if (!q) return;
  takeAnswers[id] = (q.imageOpts[optIdx]||{}).label || `Opción ${optIdx+1}`;
  document.querySelectorAll(`[id^="imgc-${id}-"]`).forEach(el => el.classList.remove('selected'));
  const el = document.getElementById(`imgc-${id}-${optIdx}`);
  if (el) el.classList.add('selected');
  refreshVisibility(); updateProgress();
};

// Image choice multi
window.toggleImageChoice = (id, optIdx, el) => {
  const q = takeSurveyData.questions.find(x => x.id === id);
  if (!q) return;
  if (!takeAnswers[id]) takeAnswers[id] = [];
  const label = (q.imageOpts[optIdx]||{}).label || `Opción ${optIdx+1}`;
  const idx = takeAnswers[id].indexOf(label);
  if (idx >= 0) { takeAnswers[id].splice(idx, 1); el.classList.remove('selected'); }
  else { takeAnswers[id].push(label); el.classList.add('selected'); }
  refreshVisibility(); updateProgress();
};

// Matrix answer handler
window.setMatrixAnswer = (id, row, col, el) => {
  if (typeof takeAnswers[id] !== 'object' || takeAnswers[id] === null || takeAnswers[id].row !== undefined) {
    const prev = (takeAnswers[id] && takeAnswers[id].row) ? { [takeAnswers[id].row]: takeAnswers[id].col } : {};
    takeAnswers[id] = prev;
  }
  takeAnswers[id][row] = col;
  refreshVisibility();
  updateProgress();
};

// Ranking drag-drop & mobile move handlers
let rankingDragData = null;
window.rankingDragStart = (e, id) => {
  const item = e.target.closest('.ranking-item');
  if (!item) return;
  rankingDragData = { id, index: parseInt(item.id.split('-').pop(), 10) };
  if (e.dataTransfer) {
    e.dataTransfer.setData('text/plain', String(rankingDragData.index));
    e.dataTransfer.effectAllowed = 'move';
  }
  item.style.opacity = '0.5';
};

window.rankingDragOver = (e) => {
  e.preventDefault();
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'move';
  }
};

function renderRankingDOM(id) {
  const container = document.getElementById(`ranking-${id}`);
  if (!container || !takeAnswers[id] || !Array.isArray(takeAnswers[id])) return;
  const arr = takeAnswers[id];
  container.innerHTML = arr.map((item, k) => `
    <div class="ranking-item" id="rank-${id}-${k}" draggable="true" ondragstart="rankingDragStart(event,'${id}')" ondragover="rankingDragOver(event)" ondrop="rankingDrop(event,'${id}',${k})" ondragend="rankingDragEnd(event)" style="
      display:flex;
      align-items:center;
      gap:10px;
      padding:10px 12px;
      border:1px solid var(--border);
      border-radius:8px;
      background:var(--surface2);
      cursor:move;
      user-select:none;
      transition:background 0.2s
    ">
      <span style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:var(--primary);color:white;font-weight:600;font-size:12px;flex-shrink:0">${k+1}</span>
      <span style="flex:1;font-weight:500;font-size:14px">${escapeHtml(item)}</span>
      <div style="display:flex;align-items:center;gap:4px">
        <button type="button" class="btn-sm" style="padding:2px 6px;font-size:12px;cursor:pointer;color:var(--text)" onclick="event.stopPropagation();moveRankingItem('${id}',${k},-1)" ${k===0?'disabled style="opacity:0.3;cursor:not-allowed;color:var(--text)"':''} title="Subir"><i class="ti ti-chevron-up" style="color:var(--text)"></i></button>
        <button type="button" class="btn-sm" style="padding:2px 6px;font-size:12px;cursor:pointer;color:var(--text)" onclick="event.stopPropagation();moveRankingItem('${id}',${k},1)" ${k===arr.length-1?'disabled style="opacity:0.3;cursor:not-allowed;color:var(--text)"':''} title="Bajar"><i class="ti ti-chevron-down" style="color:var(--text)"></i></button>
        <i class="ti ti-arrows-move" style="color:var(--text3);cursor:grab;font-size:16px;margin-left:4px" title="Arrastrar para ordenar"></i>
      </div>
    </div>
  `).join('');
}
window.renderRankingDOM = renderRankingDOM;

window.moveRankingItem = (id, fromIndex, direction) => {
  if (!takeSurveyData) return;
  const q = takeSurveyData.questions.find(x => x.id === id);
  if (!q) return;
  if (!takeAnswers[id] || !Array.isArray(takeAnswers[id])) {
    takeAnswers[id] = [...(q.rankingItems || [])];
  }
  const toIndex = fromIndex + direction;
  if (toIndex < 0 || toIndex >= takeAnswers[id].length) return;

  const [item] = takeAnswers[id].splice(fromIndex, 1);
  takeAnswers[id].splice(toIndex, 0, item);

  renderRankingDOM(id);
  refreshVisibility();
  updateProgress();
};

window.rankingDrop = (e, id, dropIndex) => {
  e.preventDefault();
  if (!rankingDragData || rankingDragData.id !== id) return;
  const dragIndex = rankingDragData.index;
  if (dragIndex === dropIndex) return;
  
  if (!takeAnswers[id]) takeAnswers[id] = [...(takeSurveyData.questions.find(q => q.id === id)?.rankingItems || [])];
  if (!Array.isArray(takeAnswers[id])) return;
  
  const [dragged] = takeAnswers[id].splice(dragIndex, 1);
  takeAnswers[id].splice(dropIndex, 0, dragged);
  
  renderRankingDOM(id);
  refreshVisibility();
  updateProgress();
};

window.rankingDragEnd = (e) => {
  const item = e.target.closest('.ranking-item');
  if (item) item.style.opacity = '1';
  rankingDragData = null;
};

function showStepQuestion(visibleQs) {
  if (!takeSurveyData || !visibleQs || !visibleQs.length) return;
  if (takeCurrentStep < 0) takeCurrentStep = 0;
  if (takeCurrentStep >= visibleQs.length) takeCurrentStep = visibleQs.length - 1;

  const currentQ = visibleQs[takeCurrentStep];
  const total = visibleQs.length;
  const isFirst = takeCurrentStep === 0;
  const isLast = takeCurrentStep === total - 1;

  const isDifferentQuestion = (currentDisplayedStepQId !== currentQ.id);

  if (isDifferentQuestion) {
    // Ocultar todas las preguntas en el DOM
    takeSurveyData.questions.forEach(q => {
      const card = document.getElementById(`take-card-${q.id}`);
      if (card) {
        card.style.display = 'none';
        card.classList.remove('step-slide-in');
      }
    });

    // Mostrar solo la pregunta activa y reproducir la animación de entrada
    const activeCard = document.getElementById(`take-card-${currentQ.id}`);
    if (activeCard) {
      activeCard.style.display = '';
      activeCard.classList.remove('step-slide-in');
      void activeCard.offsetWidth; // Forzar reflow para reiniciar animación al entrar
      activeCard.classList.add('step-slide-in');
      activeCard.addEventListener('animationend', () => {
        activeCard.classList.remove('step-slide-in');
      }, { once: true });
      const numSpan = activeCard.querySelector('.take-question-badge') || activeCard.querySelector('.q-number');
      if (numSpan) numSpan.textContent = `Pregunta ${takeCurrentStep + 1} de ${total}`;
    }
    currentDisplayedStepQId = currentQ.id;
  } else {
    // Misma pregunta: el usuario está respondiendo, eligiendo o escribiendo.
    // Se mantiene intacta en pantalla sin alterar clases de animación ni forzar reflow.
    const activeCard = document.getElementById(`take-card-${currentQ.id}`);
    if (activeCard && activeCard.style.display === 'none') {
      activeCard.style.display = '';
    }
    const numSpan = activeCard ? (activeCard.querySelector('.take-question-badge') || activeCard.querySelector('.q-number')) : null;
    if (numSpan) numSpan.textContent = `Pregunta ${takeCurrentStep + 1} de ${total}`;
  }

  // Actualizar barra de progreso y contador
  const pct = Math.round(((takeCurrentStep + 1) / total) * 100);
  const fill = document.getElementById('take-progress-fill');
  if (fill) fill.style.width = pct + '%';
  const label = document.getElementById('step-progress-label');
  if (label) label.textContent = `Pregunta ${takeCurrentStep + 1} de ${total}`;
  const pctLabel = document.getElementById('step-progress-percent');
  if (pctLabel) pctLabel.textContent = pct + '%';

  // Mostrar / Ocultar botones de navegación
  const prevBtn = document.getElementById('step-prev-btn');
  const nextBtn = document.getElementById('step-next-btn');
  const submitBtn = document.querySelector('.submit-btn');

  if (prevBtn) prevBtn.style.display = isFirst ? 'none' : 'inline-flex';
  if (nextBtn) nextBtn.style.display = isLast ? 'none' : 'inline-flex';
  if (submitBtn) submitBtn.style.display = isLast ? 'flex' : 'none';
}
window.showStepQuestion = showStepQuestion;

function isQuestionAnswered(q) {
  if (!q) return true;
  const a = takeAnswers[q.id];
  if (a === undefined || a === null || a === '') return false;
  if (Array.isArray(a) && a.length === 0) return false;
  if (q.type === 'matrix' && (typeof a !== 'object' || Object.keys(a).length === 0)) return false;
  if (typeof a === 'object' && a !== null && a.selectedIdxs !== undefined && a.selectedIdxs.length === 0) return false;
  return true;
}

function stepNext() {
  if (!takeSurveyData || !takeSurveyData.stepMode) return;
  const visibleIds = getVisibleQuestions(takeSurveyData.questions, takeAnswers);
  const visibleQs = takeSurveyData.questions.filter(q => visibleIds.has(q.id));
  const currentQ = visibleQs[takeCurrentStep];

  // Si la pregunta actual es obligatoria y no está respondida, alertar y no avanzar
  if (currentQ && currentQ.required && !isQuestionAnswered(currentQ)) {
    const card = document.getElementById(`take-card-${currentQ.id}`);
    if (card) {
      card.classList.add('step-required-error');
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => card.classList.remove('step-required-error'), 2500);
    }
    alert(`La pregunta "${currentQ.text || 'Pregunta'}" es obligatoria.`);
    return;
  }

  if (takeCurrentStep < visibleQs.length - 1) {
    takeCurrentStep++;
    // Recalcular visibles por si una respuesta desbloqueó nuevas preguntas condicionales
    const updatedIds = getVisibleQuestions(takeSurveyData.questions, takeAnswers);
    const updatedQs = takeSurveyData.questions.filter(q => updatedIds.has(q.id));
    showStepQuestion(updatedQs);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
window.stepNext = stepNext;

function stepPrev() {
  if (!takeSurveyData || !takeSurveyData.stepMode) return;
  if (takeCurrentStep > 0) {
    takeCurrentStep--;
    const visibleIds = getVisibleQuestions(takeSurveyData.questions, takeAnswers);
    const visibleQs = takeSurveyData.questions.filter(q => visibleIds.has(q.id));
    showStepQuestion(visibleQs);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
window.stepPrev = stepPrev;

function refreshVisibility() {
  if(!takeSurveyData) return;
  const visibleIds = getVisibleQuestions(takeSurveyData.questions, takeAnswers);

  // En modo paso a paso (y no editando respuesta previa):
  if (takeSurveyData.stepMode && !takeEditResponseId) {
    const visibleQs = takeSurveyData.questions.filter(q => visibleIds.has(q.id));
    if (takeCurrentStep >= visibleQs.length) {
      takeCurrentStep = Math.max(0, visibleQs.length - 1);
    }
    showStepQuestion(visibleQs);
    return;
  }

  let visCount = 0;
  takeSurveyData.questions.forEach(q => {
    const card = document.getElementById(`take-card-${q.id}`);
    if(!card) return;
    if(!visibleIds.has(q.id)) {
      card.style.display='none';
    } else {
      card.style.display='';
      visCount++;
      const numSpan = card.querySelector('.q-number');
      if (numSpan) numSpan.textContent = visCount;
    }
  });
  updateProgress();
}
window.refreshVisibility = refreshVisibility;

function updateProgress() {
  if(!takeSurveyData) return;
  if (takeSurveyData.stepMode && !takeEditResponseId) return;
  const visibleIds = getVisibleQuestions(takeSurveyData.questions, takeAnswers);
  const visible = takeSurveyData.questions.filter(q => visibleIds.has(q.id));
  const answered = visible.filter(q => { const v=takeAnswers[q.id]; return v!==undefined&&v!==null&&v!==''&&!(Array.isArray(v)&&v.length===0); }).length;
  const bar = document.getElementById('take-progress');
  if(bar) bar.style.width = Math.round((answered/visible.length)*100)+'%';
}
window.updateProgress = updateProgress;

// ============================================================
// OFFLINE QUEUE RESILIENCE HANDLER
// ============================================================
export async function syncOfflineResponsesQueue() {
  try {
    const raw = localStorage.getItem('oppros_offline_responses');
    if (!raw) return;
    const queue = JSON.parse(raw);
    if (!Array.isArray(queue) || !queue.length) return;

    const remaining = [];
    for (const item of queue) {
      try {
        await addResponse(item.surveyId, item.responseData, item.ownerId);
      } catch (e) {
        remaining.push(item);
      }
    }

    if (remaining.length) {
      localStorage.setItem('oppros_offline_responses', JSON.stringify(remaining));
    } else {
      localStorage.removeItem('oppros_offline_responses');
    }
  } catch (e) {}
}

window.addEventListener('online', () => {
  syncOfflineResponsesQueue();
});

// ============================================================
// ============================================================
// REVIEW ANSWERS (post-examen, solo lectura)
// ============================================================
function showAnswerReview(s, cleanAnswers, visibleIds, quizScore, totalPossible) {
  const wrapper = document.getElementById('take-wrapper');
  if (!wrapper) return;

  const norm = (v) => String(v ?? '').trim().toLowerCase();

  const questionRows = (s.questions || [])
    .filter(q => visibleIds.has(q.id) && (q.hasCorrectAnswer || q.type === 'quiz'))
    .map((q, idx) => {
      const ans = cleanAnswers[q.id];
      const correctSet = getCorrectAnswersSet(q);
      const correct = isAnswerCorrect(q, ans, correctSet);

      // Format user answer for display
      let userAnsHtml = '';
      if (ans === undefined || ans === null || ans === '') {
        userAnsHtml = `<em style="color:var(--text3)">Sin responder</em>`;
      } else if (q.type === 'quiz' && typeof ans === 'object') {
        const opts = q.quizOpts || [];
        if (ans.selectedIdx !== undefined) {
          userAnsHtml = escapeHtml(opts[ans.selectedIdx]?.label ?? `Opción ${ans.selectedIdx + 1}`);
        } else if (Array.isArray(ans.selectedIdxs)) {
          userAnsHtml = ans.selectedIdxs.map(i => escapeHtml(opts[i]?.label ?? `Opción ${i + 1}`)).join(', ') || '<em>Ninguna</em>';
        }
      } else if (q.type === 'matrix' && typeof ans === 'object') {
        userAnsHtml = Object.entries(ans).map(([r, c]) => `${escapeHtml(r)} → ${escapeHtml(c)}`).join('<br>');
      } else if (q.type === 'ranking' && Array.isArray(ans)) {
        userAnsHtml = ans.map((item, i) => `${i + 1}. ${escapeHtml(item)}`).join(', ');
      } else if (Array.isArray(ans)) {
        userAnsHtml = ans.map(a => escapeHtml(String(a))).join(', ');
      } else {
        userAnsHtml = escapeHtml(String(ans));
      }

      // Format correct answer for display
      let correctAnsHtml = '';
      if (q.type === 'quiz') {
        const opts = q.quizOpts || [];
        const correctOpts = opts.filter(o => o.isCorrect || (o.points && o.points > 0));
        correctAnsHtml = correctOpts.map(o => escapeHtml(o.label || '')).join(', ') || '—';
      } else if (q.type === 'matrix' && typeof q.correctAnswers === 'object' && !Array.isArray(q.correctAnswers)) {
        correctAnsHtml = Object.entries(q.correctAnswers).map(([r, c]) => `${escapeHtml(r)} → ${escapeHtml(c)}`).join('<br>');
      } else if (q.type === 'ranking' && Array.isArray(q.correctAnswers)) {
        correctAnsHtml = q.correctAnswers.map((item, i) => `${i + 1}. ${escapeHtml(item)}`).join(', ');
      } else if (Array.isArray(q.correctAnswers)) {
        correctAnsHtml = q.correctAnswers.map(a => escapeHtml(String(a))).join(', ');
      } else if (q.correctAnswers) {
        correctAnsHtml = escapeHtml(String(q.correctAnswers));
      }

      const pts = q.type === 'quiz'
        ? (correct ? Math.max(...(q.quizOpts || []).map(o => o.points || 0)) : 0)
        : (q.points && q.points > 0 ? q.points : 1);

      const statusIcon = correct
        ? `<span style="color:var(--success,#127336);font-weight:700"><i class="ti ti-circle-check"></i> Correcto</span>`
        : `<span style="color:var(--danger,#A90E33);font-weight:700"><i class="ti ti-circle-x"></i> Incorrecto</span>`;

      return `
        <div style="
          border:1px solid ${correct ? 'var(--success,#127336)' : 'var(--danger,#A90E33)'};
          background:${correct ? 'rgba(18,115,54,0.06)' : 'rgba(169,14,51,0.06)'};
          border-radius:var(--radius-lg,12px);
          padding:1rem 1.25rem;
          margin-bottom:0.75rem;
        ">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px">
            <div style="font-weight:600;font-size:14px;color:var(--text);line-height:1.4">
              <span style="color:var(--text3);font-size:12px;font-weight:400">P${idx + 1}. </span>${escapeHtml(q.text || '')}
            </div>
            <div style="flex-shrink:0;font-size:12px">${statusIcon}</div>
          </div>
          <div style="font-size:13px;color:var(--text2);display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px">
            <div>
              <div style="font-size:11px;font-weight:600;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:2px">Tu respuesta</div>
              <div style="color:var(--text)">${userAnsHtml}</div>
            </div>
            ${!correct && correctAnsHtml ? `<div>
              <div style="font-size:11px;font-weight:600;color:var(--success,#127336);text-transform:uppercase;letter-spacing:.5px;margin-bottom:2px">Respuesta correcta</div>
              <div style="color:var(--text)">${correctAnsHtml}</div>
            </div>` : '<div></div>'}
          </div>
          <div style="text-align:right;font-size:12px;color:var(--text3);margin-top:6px">
            ${correct ? `+${pts} pt${pts !== 1 ? 's' : ''}` : `0 / ${pts} pt${pts !== 1 ? 's' : ''}`}
          </div>
        </div>`;
    });

  wrapper.innerHTML = `
    <div class="thank-you" style="max-width:640px;text-align:left">
      <div style="text-align:center;margin-bottom:1.5rem">
        <i class="ti ti-clipboard-check" style="color:var(--primary);font-size:3rem"></i>
        <h2 style="margin:0.5rem 0">Revisión de respuestas</h2>
        <div style="font-size:1.5rem;font-weight:700;color:var(--primary)">${quizScore} <span style="font-size:1rem;color:var(--text3);font-weight:400">/ ${totalPossible} pts</span></div>
      </div>
      ${questionRows.length ? questionRows.join('') : '<p style="color:var(--text3);text-align:center">No hay preguntas con respuestas correctas configuradas.</p>'}
      <div style="text-align:center;margin-top:1.5rem">
        <button class="submit-btn" onclick="appBack('#home')" style="max-width:300px">${t('survey.backHome')}</button>
      </div>
    </div>`;
}
window._showAnswerReview = showAnswerReview;

// ============================================================
// SUBMIT
// ============================================================
window.submitSurvey = async function(isAutoSubmit = false) {
  clearTakeTimer();
  const s = takeSurveyData;
  if (!s) return;
  if (!Array.isArray(s.questions)) s.questions = [];
  const visibleIds = getVisibleQuestions(s.questions, takeAnswers);
  const btn = document.querySelector('.submit-btn');

  // Rate Limiting: Cooldown de 3 segundos entre envíos locales
  const lastSubmitTs = Number(localStorage.getItem('oppros_last_submit_ts') || 0);
  if (!isAutoSubmit && Date.now() - lastSubmitTs < 3000) {
    alert('Por favor aguardá unos segundos antes de enviar otra respuesta.');
    return;
  }

  if (!isAutoSubmit) {
    for(const q of s.questions) {
      if(!visibleIds.has(q.id)) continue;
      // Auto-populate default ranking order if untouched
      if (q.type === 'ranking' && (!takeAnswers[q.id] || !Array.isArray(takeAnswers[q.id]) || !takeAnswers[q.id].length)) {
        takeAnswers[q.id] = [...(q.rankingItems || [])];
      }
      if (!q.required) continue;
      const a = takeAnswers[q.id];
      const isMatrixEmpty = q.type === 'matrix' && (!a || typeof a !== 'object' || Object.keys(a).length === 0);
      const isQuizEmpty = typeof a === 'object' && a !== null && a.selectedIdxs !== undefined && a.selectedIdxs.length === 0;
      const isEmpty = isMatrixEmpty || a === undefined || a === null || a === '' || (Array.isArray(a) && !a.length) || isQuizEmpty;
      if(isEmpty) {
        if (s.stepMode && !takeEditResponseId) {
          const visibleQs = s.questions.filter(x => visibleIds.has(x.id));
          const targetIdx = visibleQs.findIndex(x => x.id === q.id);
          if (targetIdx >= 0) {
            takeCurrentStep = targetIdx;
            showStepQuestion(visibleQs);
          }
        }
        const card = document.getElementById(`take-card-${q.id}`);
        if(card) { card.scrollIntoView({behavior:'smooth',block:'center'}); card.style.borderColor='var(--danger)'; setTimeout(()=>card.style.borderColor='',2000); }
        alert(`La pregunta "${q.text||'Pregunta'}" es obligatoria.`);
        return;
      }
    }
  }

  const durationSeconds = Math.max(1, Math.round((Date.now() - (takeStartTime || Date.now())) / 1000));

  // Anti-Bot: rechazar envíos en menos de 1.5s para encuestas de varias preguntas
  if (!isAutoSubmit && s.questions.length >= 3 && durationSeconds < 2) {
    alert('Completado demasiado rápido. Por favor tómate un momento para revisar tus respuestas antes de enviar.');
    return;
  }

  localStorage.setItem('oppros_last_submit_ts', Date.now());

  // Deshabilitar botón inmediatamente para evitar duplicados
  if(btn) { btn.disabled = true; btn.innerHTML = '<i class="ti ti-loader ti-spin"></i> Guardando respuestas...'; }

  // Calculate quiz score if it's a quiz or has results configured
  const hasQuizEvaluation = s.isQuiz || (s.quizResults && s.quizResults.length > 0);
  let quizScore = 0;
  if (hasQuizEvaluation) {
    for (const q of (s.questions || [])) {
      if (!visibleIds.has(q.id)) continue;
      const a = takeAnswers[q.id];
      if (a === undefined || a === null || a === '') continue;
      if (q.type === 'quiz') {
        quizScore += (a.points || 0);
      } else if (q.hasCorrectAnswer) {
        const correctSet = getCorrectAnswersSet(q);
        if (isAnswerCorrect(q, a, correctSet)) {
          quizScore += (q.points && q.points > 0 ? q.points : 1);
        }
      }
    }
  }

  // Profile Test evaluation (leadership, personality, characters)
  const hasProfileEvaluation = Boolean(s.isProfileTest && Array.isArray(s.profileResults) && s.profileResults.length > 0);
  let profileScores = {};
  let resultProfile = null;
  let profileAffinities = {};

  if (hasProfileEvaluation) {
    s.profileResults.forEach(p => {
      if (p && p.id) profileScores[p.id] = 0;
    });

    for (const q of (s.questions || [])) {
      if (!visibleIds.has(q.id)) continue;
      const a = takeAnswers[q.id];
      if (a === undefined || a === null || a === '') continue;

      if (q.type === 'quiz' && Array.isArray(q.quizOpts)) {
        const selIdxs = Array.isArray(a?.selectedIdxs)
          ? a.selectedIdxs
          : (typeof a?.selectedIdx === 'number' ? [a.selectedIdx] : (typeof a === 'number' ? [a] : []));
        selIdxs.forEach(idx => {
          const opt = q.quizOpts[idx];
          if (opt && opt.profileId) {
            profileScores[opt.profileId] = (profileScores[opt.profileId] || 0) + (Number(opt.points) || 1);
          }
        });
      } else if (q.type === 'image_choice' && Array.isArray(q.imageOpts)) {
        const selectedArr = Array.isArray(a) ? a : [a];
        selectedArr.forEach(item => {
          const opt = q.imageOpts.find((o, idx) => o.url === item || o.label === item || idx === item || String(idx) === String(item));
          if (opt && opt.profileId) {
            profileScores[opt.profileId] = (profileScores[opt.profileId] || 0) + (Number(opt.points) || 1);
          }
        });
      } else if (Array.isArray(q.options) && Array.isArray(q.optionProfiles)) {
        const selectedArr = Array.isArray(a) ? a : [a];
        selectedArr.forEach(item => {
          const optIdx = q.options.findIndex((optStr, idx) => optStr === item || idx === item || String(idx) === String(item));
          if (optIdx !== -1) {
            const profId = q.optionProfiles[optIdx];
            if (profId) {
              profileScores[profId] = (profileScores[profId] || 0) + (Number(q.points) || 1);
            }
          }
        });
      }
    }

    let winnerId = null;
    let maxPts = -Infinity;
    let totalPts = 0;
    for (const [profId, pts] of Object.entries(profileScores)) {
      totalPts += pts;
      if (pts > maxPts) {
        maxPts = pts;
        winnerId = profId;
      }
    }
    resultProfile = s.profileResults.find(p => p.id === winnerId) || s.profileResults[0];

    for (const p of s.profileResults) {
      if (!p || !p.id) continue;
      const pts = profileScores[p.id] || 0;
      profileAffinities[p.id] = totalPts > 0 ? Math.round((pts / totalPts) * 100) : (s.profileResults.length > 0 ? Math.round(100 / s.profileResults.length) : 0);
    }
  }

  const user = currentUser();

  // Filter answers to include only questions that are currently visible
  const cleanAnswers = {};
  s.questions.forEach(q => {
    if (visibleIds.has(q.id)) {
      if (q.type === 'ranking' && (!takeAnswers[q.id] || !Array.isArray(takeAnswers[q.id]) || !takeAnswers[q.id].length)) {
        takeAnswers[q.id] = [...(q.rankingItems || [])];
      }
      if (takeAnswers[q.id] !== undefined) {
        cleanAnswers[q.id] = takeAnswers[q.id];
      }
    }
  });

  // Store review data for post-submission answer review
  if (s.allowReviewAnswers) {
    window._reviewSurvey = s;
    window._reviewAnswers = JSON.parse(JSON.stringify(cleanAnswers));
    window._reviewVisibleIds = visibleIds;
  }

  try {
    const originInfo = detectResponseOrigin();
    const responseData = {
      id: uid(),
      timestamp: Date.now(),
      durationSeconds: durationSeconds,
      userName: user?.displayName || 'Anónimo',
      userEmail: user?.email || '',
      userPhoto: user?.photoURL || '',
      userId: user?.uid || null,
      surveyTitle: s.title || '',
      surveyOwnerId: s._ownerId || s.ownerId || '',
      answers: JSON.parse(JSON.stringify(cleanAnswers)),
      platform: originInfo.platform,
      channel: originInfo.channel,
      origin: originInfo.platform,
      source: originInfo.channel,
      referrer: originInfo.referrer,
      ...(hasQuizEvaluation ? { quizScore } : {}),
      ...(hasProfileEvaluation ? {
        isProfileTest: true,
        resultProfile: {
          id: resultProfile?.id,
          title: resultProfile?.title || resultProfile?.id,
          description: resultProfile?.description || '',
          color: resultProfile?.color || '#2563EB',
          imageUrl: resultProfile?.imageUrl || ''
        },
        profileScores,
        profileAffinities
      } : {})
    };

    try {
      if(takeEditResponseId) {
        await editResponseInDb(s.id, takeEditResponseId, {
          answers: JSON.parse(JSON.stringify(cleanAnswers)),
          durationSeconds: durationSeconds,
          editedAt: Date.now(),
          ...(hasQuizEvaluation ? { quizScore } : {}),
          ...(hasProfileEvaluation ? {
            isProfileTest: true,
            resultProfile: {
              id: resultProfile?.id,
              title: resultProfile?.title || resultProfile?.id,
              description: resultProfile?.description || '',
              color: resultProfile?.color || '#2563EB',
              imageUrl: resultProfile?.imageUrl || ''
            },
            profileScores,
            profileAffinities
          } : {})
        }, s._ownerId);
      } else {
        await addResponse(s.id, responseData, s._ownerId);
      }
    } catch (netErr) {
      // Guardar en cola offline en caso de fallo de red
      let queue = [];
      try {
        queue = JSON.parse(localStorage.getItem('oppros_offline_responses') || '[]');
      } catch(e) { queue = []; }
      queue.push({ surveyId: s.id, ownerId: s._ownerId, responseData, timestamp: Date.now() });
      localStorage.setItem('oppros_offline_responses', JSON.stringify(queue));
    }

    const wrapper = document.getElementById('take-wrapper');
    if (!wrapper) return;
    const isEdit = !!takeEditResponseId;

    const feedbackBoxHtml = `
      <div style="margin-top:1.5rem;padding:1.25rem;background:var(--surface2);border:1px solid var(--border);border-radius:var(--radius-lg);text-align:left">
        <h4 style="margin:0 0 6px;font-size:14px;color:var(--text);display:flex;align-items:center;gap:6px">
          <i class="ti ti-message-dots" style="color:var(--primary);font-size:1.1rem"></i> ${t('survey.anonymousFeedbackTitle')}
        </h4>
        <p style="font-size:12px;color:var(--text2);margin-bottom:10px;line-height:1.4">
          ${t('survey.anonymousFeedbackDesc')}
        </p>
        <textarea id="take-feedback-input" class="form-textarea" placeholder="${t('survey.anonymousFeedbackPlaceholder')}" maxlength="500" rows="3" style="font-size:13px;width:100%;margin-bottom:10px"></textarea>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button class="btn-primary-sm" id="take-feedback-btn" onclick="sendTakeFeedback('${s.id}', '${s._ownerId || s.ownerId || ''}')">
            <i class="ti ti-send"></i> ${t('survey.sendFeedbackBtn')}
          </button>
          <span id="take-feedback-status" style="font-size:12px"></span>
        </div>
      </div>
    `;

    // Show profile test result screen (liderazgo, arquetipos, personajes)
    if (hasProfileEvaluation && !isEdit && resultProfile) {
      const affinitiesHtml = Object.keys(profileAffinities).length > 1
        ? `<div style="margin-top:1.5rem;text-align:left;background:var(--surface2);border:1px solid var(--border);border-radius:12px;padding:14px">
            <div style="font-size:12px;font-weight:700;color:var(--text);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.5px;display:flex;align-items:center;gap:6px">
              <i class="ti ti-chart-bar" style="color:var(--primary)"></i> Afinidad con otros perfiles
            </div>
            ${s.profileResults.map(p => `
              <div style="margin-bottom:8px">
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px">
                  <span style="font-weight:600;color:var(--text);display:flex;align-items:center;gap:6px">
                    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color || '#2563EB'}"></span>
                    ${escapeHtml(p.title || p.id)}
                  </span>
                  <span style="font-weight:700;color:${p.color || 'var(--primary)'}">${profileAffinities[p.id] || 0}%</span>
                </div>
                <div style="height:7px;background:var(--border);border-radius:4px;overflow:hidden">
                  <div style="height:100%;width:${profileAffinities[p.id] || 0}%;background:${p.color || '#2563EB'};border-radius:4px;transition:width 0.5s ease"></div>
                </div>
              </div>
            `).join('')}
           </div>`
        : '';

      const profileCardHtml = `
        <div style="margin:1.5rem 0;padding:1.75rem 1.25rem;border-radius:16px;border:2px solid ${resultProfile.color || '#2563EB'};background:${resultProfile.color || '#2563EB'}15;text-align:center">
          ${resultProfile.imageUrl ? `<img src="${resultProfile.imageUrl}" alt="${escapeHtml(resultProfile.title)}" style="width:120px;height:120px;object-fit:cover;border-radius:50%;margin-bottom:1rem;border:3px solid ${resultProfile.color || '#2563EB'};box-shadow:0 4px 12px rgba(0,0,0,0.1)">` : ''}
          <div style="display:inline-block;padding:3px 10px;border-radius:20px;background:${resultProfile.color || '#2563EB'}25;color:${resultProfile.color || '#2563EB'};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px">
            <i class="ti ti-id-badge"></i> Tu resultado
          </div>
          <div style="font-size:1.6rem;font-weight:800;color:${resultProfile.color || '#2563EB'};margin-bottom:0.75rem">${escapeHtml(resultProfile.title || resultProfile.id)}</div>
          ${resultProfile.description ? `<p style="color:var(--text);font-size:14px;line-height:1.6;margin:0 0 10px">${escapeHtml(resultProfile.description)}</p>` : ''}
          ${affinitiesHtml}
        </div>
      `;

      wrapper.innerHTML = `<div class="thank-you" style="max-width:580px">
        <i class="ti ti-award" style="color:${resultProfile.color || '#2563EB'};font-size:3rem"></i>
        <h2>${t('survey.testCompleted') || '¡Test completado!'}</h2>
        ${profileCardHtml}
        ${feedbackBoxHtml}
        <p style="color:var(--text3);font-size:13px;margin-top:1rem">${s.thanks || t('survey.thankYou')}</p>
        <button class="submit-btn" onclick="appBack('#home')" style="margin-top:0.75rem;max-width:300px">${t('survey.backHome')}</button>
      </div>`;
      return;
    }

    // Show quiz result screen (aprobación, escalas de evaluación, tests de fans)
    const totalPossible = hasQuizEvaluation ? (s.questions || []).filter(q => visibleIds.has(q.id)).reduce((sum, q) => {
      if (q.type === 'quiz') {
        if (!q.quizOpts || !q.quizOpts.length) return sum;
        const maxPts = Math.max(...q.quizOpts.map(o => o.points || 0));
        return sum + (isFinite(maxPts) ? maxPts : 0);
      }
      if (q.hasCorrectAnswer) {
        return sum + (q.points && q.points > 0 ? q.points : 1);
      }
      return sum;
    }, 0) : 0;

    if (hasQuizEvaluation && !isEdit && s.quizResults && s.quizResults.length > 0) {
      let matchedResult = s.quizResults
        .find(r => quizScore >= (r.minScore ?? 0) && quizScore <= (r.maxScore ?? Infinity));

      // Si el puntaje obtenido excede o queda por debajo de los rangos declarados, asignar el extremo más cercano
      if (!matchedResult && s.quizResults.length > 0) {
        const sorted = [...s.quizResults].sort((a, b) => (b.maxScore ?? 0) - (a.maxScore ?? 0));
        if (quizScore >= (sorted[0].maxScore ?? 0)) {
          matchedResult = sorted[0];
        } else {
          matchedResult = sorted[sorted.length - 1];
        }
      }

      const resultHtml = matchedResult
        ? `<div style="margin:1.5rem 0;padding:1.5rem;border-radius:16px;border:2px solid ${matchedResult.color||'#4F46E5'};background:${matchedResult.color||'#4F46E5'}18;text-align:center">
            ${matchedResult.imageUrl ? `<img src="${matchedResult.imageUrl}" alt="${matchedResult.title}" style="width:120px;height:120px;object-fit:cover;border-radius:50%;margin-bottom:1rem;border:3px solid ${matchedResult.color||'#4F46E5'}">` : ''}
            <div style="font-size:1.4rem;font-weight:700;color:${matchedResult.color||'#4F46E5'};margin-bottom:0.5rem">${escapeHtml(matchedResult.title)}</div>
            ${matchedResult.description ? `<p style="color:var(--text2);font-size:14px;line-height:1.6">${escapeHtml(matchedResult.description)}</p>` : ''}
            <div style="margin-top:0.5rem;font-size:12px;color:var(--text3)">${matchedResult.minScore ?? 0}–${(matchedResult.maxScore ?? Infinity) >= 99999 ? '∞' : (matchedResult.maxScore ?? '?')} pts</div>
           </div>`
        : '';
      wrapper.innerHTML = `<div class="thank-you" style="max-width:560px">
        <i class="ti ti-trophy" style="color:#F59E0B;font-size:3rem"></i>
        <h2>${t('survey.testCompleted')}</h2>
        <div style="font-size:2.5rem;font-weight:700;color:var(--primary);margin:0.5rem 0">${quizScore}<span style="font-size:1rem;color:var(--text3);font-weight:400"> / ${totalPossible} pts</span></div>
        ${resultHtml}
        ${feedbackBoxHtml}
        <p style="color:var(--text3);font-size:13px;margin-top:1rem">${s.thanks || t('survey.thankYou')}</p>
        ${s.allowReviewAnswers ? `<button class="btn-secondary" onclick="window._showAnswerReview(window._reviewSurvey, window._reviewAnswers, window._reviewVisibleIds, ${quizScore}, ${totalPossible})" style="margin-top:1rem;max-width:300px;width:100%;display:flex;align-items:center;justify-content:center;gap:8px"><i class="ti ti-eye-check"></i> Ver mis respuestas</button>` : ''}
        <button class="submit-btn" onclick="appBack('#home')" style="margin-top:0.75rem;max-width:300px">${t('survey.backHome')}</button>
      </div>`;
      return;
    }

    wrapper.innerHTML = `<div class="thank-you" style="max-width:580px">
      <i class="ti ti-circle-check"></i>
      <h2>${isEdit ? '¡Respuesta actualizada!' : (s.thanks || t('survey.thankYou'))}</h2>
      <p>${isEdit ? 'Los cambios han sido guardados correctamente.' : 'Tus respuestas han sido guardadas correctamente.'}</p>
      ${!isEdit ? feedbackBoxHtml : ''}
      ${!isEdit && s.allowReviewAnswers && hasQuizEvaluation ? `<button class="btn-secondary" onclick="window._showAnswerReview(window._reviewSurvey, window._reviewAnswers, window._reviewVisibleIds, ${quizScore}, ${totalPossible})" style="margin-top:1rem;max-width:300px;width:100%;display:flex;align-items:center;justify-content:center;gap:8px"><i class="ti ti-eye-check"></i> Ver mis respuestas</button>` : ''}
      <button class="submit-btn" onclick="appBack('#home')" style="margin-top:0.75rem;max-width:300px">${isEdit ? t('survey.backPanel') : t('survey.backHome')}</button>
    </div>`;
  } catch(e) {
    if(btn) { btn.disabled=false; btn.textContent='Enviar respuestas'; }
    alert('Error al guardar: ' + e.message);
  }
};

window.takeSurvey = takeSurvey;
window._takeSurvey = takeSurvey;
window.editResponseMode = editResponseMode;
window._editResponseMode = editResponseMode;
window._renderTakeSurvey = () => { if (takeSurveyData) renderTakeSurvey(!!takeEditResponseId); };

window.sendTakeFeedback = async function(surveyId, ownerUid) {
  const input = document.getElementById('take-feedback-input');
  const btn = document.getElementById('take-feedback-btn');
  const status = document.getElementById('take-feedback-status');
  const text = input ? input.value.trim() : '';

  if (!text) {
    if (status) { status.textContent = 'Por favor escribí un comentario.'; status.style.color = 'var(--danger)'; }
    return;
  }

  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ti ti-loader ti-spin"></i> Enviando...'; }
  try {
    await addSurveyFeedback(surveyId, text, ownerUid);
    if (input) input.value = '';
    if (status) { status.textContent = '¡Comentario anónimo enviado con éxito!'; status.style.color = 'var(--success)'; }
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ti ti-check"></i> Enviado'; }
  } catch (e) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ti ti-send"></i> Reintentar'; }
    if (status) { status.textContent = 'Error al enviar: ' + e.message; status.style.color = 'var(--danger)'; }
  }
};
