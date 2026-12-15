// ============================================================
// builder.js — Survey builder logic
// ============================================================

import { uid, getSurveyById, saveSurveyItem, showScreen, getQuestionOptionLabels } from './data.js';
import { currentUser } from './firebase-config.js';
import { t } from './i18n.js?v=3';

let currentSurvey = null;
let selectedQIdx = null;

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

function getQTypeLabel(type) {
  return t('questionTypes.' + type) || type;
}

// Types that produce discrete answers usable in conditions
const CONDITIONABLE_TYPES = ['single','yes_no','dropdown','multi','rating','nps','text','textarea','email','number','quiz','image_choice','likert','probabilidad'];

export async function newSurvey() {
  // If user not logged in, prompt login first
  const user = currentUser ? currentUser() : null;
  if (!user && window.openUserLogin) {
    window.openUserLogin();
    return;
  }

  // Al pulsar 'Nueva encuesta', siempre crear una encuesta fresca y en blanco desde cero
  try {
    localStorage.removeItem('oppros_builder_draft');
  } catch(e) {}

  currentSurvey = {
    id: uid(),
    title: t('builder.mySurvey') || 'Mi encuesta',
    description: '',
    questions: [],
    status: 'draft',
    visibility: 'public',
    thanks: t('survey.thankYou') || '¡Muchas gracias por participar!',
    showProgress: true,
    allowEdit: false,
    responseLimit: 0,
    closeDate: '',
    createdAt: Date.now(),
    isQuiz: false,
    allowReviewAnswers: false,
    quizResults: [],
    isProfileTest: false,
    profileResults: [],
    ownerId: user ? user.uid : null,
    ownerName: user ? (user.displayName || user.email) : null
  };
  selectedQIdx = null;
  window.currentSurvey = currentSurvey;

  renderBuilder();
  if (!window._navigatingFromHash && location.hash !== '#builder') {
    location.hash = '#builder';
  }
  showScreen('builder-screen');

  const statusEl = document.getElementById('builder-status');
  if (statusEl) statusEl.textContent = 'Sin guardar';
}

export function resetBuilderSurvey() {
  const confirmMsg = t('builder.confirmReset') || '¿Estás seguro de que deseas borrar toda la encuesta y empezar de cero? Se perderán las preguntas no guardadas.';
  if (!confirm(confirmMsg)) return;

  const user = currentUser ? currentUser() : null;
  try {
    localStorage.removeItem('oppros_builder_draft');
  } catch(e) {}

  currentSurvey = {
    id: uid(),
    title: t('builder.mySurvey') || 'Mi encuesta',
    description: '',
    questions: [],
    status: 'draft',
    visibility: 'public',
    thanks: t('survey.thankYou') || '¡Muchas gracias por participar!',
    showProgress: true,
    allowEdit: false,
    responseLimit: 0,
    closeDate: '',
    createdAt: Date.now(),
    isQuiz: false,
    allowReviewAnswers: false,
    quizResults: [],
    isProfileTest: false,
    profileResults: [],
    ownerId: user ? user.uid : null,
    ownerName: user ? (user.displayName || user.email) : null
  };
  selectedQIdx = null;
  window.currentSurvey = currentSurvey;

  if (location.hash !== '#builder') {
    location.hash = '#builder';
  }

  renderBuilder();

  const statusEl = document.getElementById('builder-status');
  if (statusEl) statusEl.textContent = 'Sin guardar';

  const msg = t('builder.resetSuccess') || '✓ Encuesta borrada. Empezando de cero.';
  if (window.showToast) {
    window.showToast(msg);
  } else {
    alert(msg);
  }
}

export async function editSurvey(id) {
  const survey = await getSurveyById(id);
  if (!survey) return;
  loadSurveyObjectToBuilder(survey);
}

export function loadSurveyObjectToBuilder(surveyObj) {
  if (!surveyObj) return;
  // Borrar completamente la encuesta anterior y reemplazar con la nueva
  currentSurvey = JSON.parse(JSON.stringify(surveyObj));
  if (!currentSurvey.id) currentSurvey.id = uid();
  if (!Array.isArray(currentSurvey.questions)) currentSurvey.questions = [];
  window.currentSurvey = currentSurvey;
  selectedQIdx = null;

  // Persistir inmediatamente como borrador local
  autoSaveDraft();

  // Renderizar canvas completo y panel lateral
  renderBuilder();
  if (typeof updateSettingsPanel === 'function') {
    updateSettingsPanel();
  }

  // Prevenir que el listener hashchange intente buscar la encuesta por red
  window._navigatingFromHash = true;
  const targetHash = currentSurvey.id ? `#builder/${currentSurvey.id}` : '#builder';
  if (location.hash !== targetHash) {
    location.hash = targetHash;
  }
  showScreen('builder-screen');

  setTimeout(() => {
    window._navigatingFromHash = false;
  }, 120);
}
window.loadSurveyObjectToBuilder = loadSurveyObjectToBuilder;

function autoSaveDraft() {
  if (!currentSurvey) return;
  try {
    localStorage.setItem('oppros_builder_draft', JSON.stringify({
      survey: currentSurvey,
      savedAt: Date.now()
    }));
  } catch(e) {}
}

window.restoreDraftInBuilder = function() {
  try {
    const raw = localStorage.getItem('oppros_builder_draft');
    if (raw) {
      const data = JSON.parse(raw);
      if (data.survey) {
        currentSurvey = data.survey;
        renderBuilder();
        alert('✓ Borrador restaurado con éxito.');
      }
    }
  } catch (e) {}
};

window.discardDraftInBuilder = function() {
  localStorage.removeItem('oppros_builder_draft');
  renderBuilder();
};

function renderBuilder() {
  if (!currentSurvey) return;
  const elTitle = document.getElementById('survey-title'); if (elTitle) elTitle.value = currentSurvey.title || '';
  const elDesc = document.getElementById('survey-desc'); if (elDesc) elDesc.value = currentSurvey.description || '';
  const elStatus = document.getElementById('survey-status'); if (elStatus) elStatus.value = currentSurvey.status || 'draft';
  const catSelect = document.getElementById('survey-category');
  if (catSelect) catSelect.value = currentSurvey.category || 'otros';
  const colorPicker = document.getElementById('survey-color');
  const colorHex = document.getElementById('survey-color-hex');
  if (colorPicker) colorPicker.value = currentSurvey.color || '#C86A08';
  if (colorHex) colorHex.value = currentSurvey.color || '#C86A08';
  const elThanks = document.getElementById('survey-thanks'); if (elThanks) elThanks.value = currentSurvey.thanks || '';
  const visSelect = document.getElementById('survey-visibility');
  if (visSelect) visSelect.value = currentSurvey.visibility || 'public';
  const restrictedEmailsEl = document.getElementById('survey-restricted-emails');
  if (restrictedEmailsEl) restrictedEmailsEl.value = (currentSurvey.restrictedEmails || []).join(', ');
  if (window.updateVisibilityHint) window.updateVisibilityHint(currentSurvey.visibility || 'public');
  const elLimit = document.getElementById('survey-response-limit'); if (elLimit) elLimit.value = currentSurvey.responseLimit || 0;
  const timeLimitEl = document.getElementById('survey-time-limit');
  if (timeLimitEl) timeLimitEl.value = currentSurvey.timeLimit ? Math.round(currentSurvey.timeLimit / 60) : 0;
  const elClose = document.getElementById('survey-close-date'); if (elClose) elClose.value = currentSurvey.closeDate || '';
  const allowEditToggle = document.getElementById('allow-edit-toggle');
  if (allowEditToggle) allowEditToggle.className = 'toggle-switch' + (currentSurvey.allowEdit ? ' on' : '');
  const requireLoginToggle = document.getElementById('require-login-toggle');
  if (requireLoginToggle) requireLoginToggle.className = 'toggle-switch' + (currentSurvey.requireLogin ? ' on' : '');
  const showProgressToggle = document.getElementById('show-progress-toggle');
  if (showProgressToggle) showProgressToggle.className = 'toggle-switch' + (currentSurvey.showProgress !== false ? ' on' : '');
  const stepModeToggle = document.getElementById('step-mode-toggle');
  if (stepModeToggle) stepModeToggle.className = 'toggle-switch' + (currentSurvey.stepMode ? ' on' : '');
  const isQuizToggle = document.getElementById('is-quiz-toggle');
  if (isQuizToggle) isQuizToggle.className = 'toggle-switch' + (currentSurvey.isQuiz ? ' on' : '');
  const allowReviewToggle = document.getElementById('allow-review-toggle');
  if (allowReviewToggle) allowReviewToggle.className = 'toggle-switch' + (currentSurvey.allowReviewAnswers ? ' on' : '');
  const quizSection = document.getElementById('quiz-results-section');
  if (quizSection) quizSection.style.display = currentSurvey.isQuiz ? 'block' : 'none';
  renderQuizResultsEditor();

  const isProfileToggle = document.getElementById('is-profile-test-toggle');
  if (isProfileToggle) isProfileToggle.className = 'toggle-switch' + (currentSurvey.isProfileTest ? ' on' : '');
  const profileSection = document.getElementById('profile-results-section');
  if (profileSection) profileSection.style.display = currentSurvey.isProfileTest ? 'block' : 'none';
  renderProfileResultsEditor();

  renderQuestions();
  updateSettingsPanel();
}

function renderQuestions() {
  const container = document.getElementById('questions-container');
  const empty = document.getElementById('empty-canvas');
  if (!container || !currentSurvey) return;
  const qs = currentSurvey.questions || [];
  if (empty) empty.style.display = qs.length ? 'none' : 'block';

  container.innerHTML = qs.map((q, i) => {
    // Build condition summary label
    let condLabel = '';
    const rules = Array.isArray(q.conditions) && q.conditions.length > 0 ? q.conditions : (q.condition?.questionId ? [q.condition] : []);
    if (rules.length > 0) {
      const opLabels = { equals:'=', not_equals:'≠', contains:t('builder.contains')||'contiene', not_contains:'no contiene', gt:'>', gte:'≥', lt:'<', lte:'≤', answered:t('builder.wasAnswered')||'respondida', not_answered:'vacía' };
      const ruleStrs = rules.map(r => {
        const sourceQ = qs.find(x => x.id === r.questionId);
        const op = opLabels[r.operator] || r.operator;
        const val = ['answered','not_answered'].includes(r.operator) ? '' : ` "${r.value || ''}"`;
        return `P${qs.indexOf(sourceQ)+1} ${op}${val}`;
      });
      const joinStr = q.conditionLogic === 'any' ? ' O ' : ' Y ';
      condLabel = `<span class="q-type-tag" style="background:#FDF4FF;color:#7C3AED" title="${t('builder.conditionalLogic')}"><i class="ti ti-git-branch" style="font-size:9px"></i> Si ${ruleStrs.join(joinStr)}</span>`;
    }

    return `
    <div class="question-card ${selectedQIdx === i ? 'selected' : ''}" onclick="selectQuestion(${i})">
      <div class="q-number">
        <span>${t('builder.question')} ${i+1}</span>
        <span class="q-type-tag">${getQTypeLabel(q.type)}</span>
        ${q.required ? `<span class="q-type-tag" style="background:#FEE2E2;color:#991B1B">${t('builder.required')}</span>` : ''}
        ${condLabel}
      </div>
      <input class="q-text-input" type="text" value="${(q.text||'').replace(/"/g,'&quot;')}" placeholder="${t('builder.questionPlaceholder')}" onchange="updateQuestion(${i},'text',this.value)" onclick="event.stopPropagation()">
      <div class="q-preview">${renderQPreview(q, i)}</div>
      <div class="q-actions">
        <button class="btn-sm" onclick="event.stopPropagation(); moveQ(${i},-1)" ${i===0?'disabled':''}><i class="ti ti-chevron-up"></i></button>
        <button class="btn-sm" onclick="event.stopPropagation(); moveQ(${i},1)" ${i===qs.length-1?'disabled':''}><i class="ti ti-chevron-down"></i></button>
        <button class="btn-sm" onclick="event.stopPropagation(); duplicateQ(${i})"><i class="ti ti-copy"></i></button>
        <button class="btn-sm q-delete" onclick="event.stopPropagation(); deleteQ(${i})"><i class="ti ti-trash"></i> ${t('actions.delete')}</button>
      </div>
    </div>`;
  }).join('');
}

function renderQPreview(q, i) {
  const showCorrect = q.hasCorrectAnswer;
  const correctSet = new Set(Array.isArray(q.correctAnswers) ? q.correctAnswers.map(x => String(x).trim().toLowerCase()) : []);
  const textCorrectBadge = (showCorrect && Array.isArray(q.correctAnswers) && q.correctAnswers.length)
    ? `<div style="margin-top:6px;font-size:11px;color:#059669;font-weight:600;display:flex;align-items:center;gap:4px"><i class="ti ti-check"></i> Correcta: ${escapeHtml(q.correctAnswers.join(' | '))}</div>`
    : '';

  switch(q.type) {
    case 'text': return `<input class="take-input" placeholder="Respuesta corta..." disabled style="background:var(--surface2)">${textCorrectBadge}`;
    case 'textarea': return `<textarea class="take-input take-textarea" placeholder="Respuesta larga..." disabled style="background:var(--surface2)"></textarea>${textCorrectBadge}`;
    case 'email': return `<input class="take-input" placeholder="email@ejemplo.com" type="email" disabled style="background:var(--surface2)">${textCorrectBadge}`;
    case 'number': return `<input class="take-input" placeholder="123" type="number" disabled style="background:var(--surface2)">${textCorrectBadge}`;
    case 'date': return `<input class="take-input" type="date" disabled style="background:var(--surface2)">${textCorrectBadge}`;
    case 'time': return `<input class="take-input" type="time" disabled style="background:var(--surface2)">${textCorrectBadge}`;
    case 'yes_no': {
      const yesCorrect = showCorrect && correctSet.has('sí');
      const noCorrect = showCorrect && correctSet.has('no');
      const yesStyle = yesCorrect ? 'background:var(--success-bg,#ECFDF5);border-color:var(--success-border,#6EE7B7);color:var(--success-text,#065F46);font-weight:600' : '';
      const noStyle = noCorrect ? 'background:var(--success-bg,#ECFDF5);border-color:var(--success-border,#6EE7B7);color:var(--success-text,#065F46);font-weight:600' : '';
      return `<div style="display:flex;gap:8px">
        <div class="take-option" style="flex:1;justify-content:center;${yesStyle}"><input type="radio" disabled> <span style="${yesCorrect ? 'color:var(--success-text,#065F46)' : ''}">Sí</span> ${yesCorrect ? '<span style="color:var(--success-text,#059669);font-size:11px;font-weight:700;margin-left:4px">✓ Correcta</span>' : ''}</div>
        <div class="take-option" style="flex:1;justify-content:center;${noStyle}"><input type="radio" disabled> <span style="${noCorrect ? 'color:var(--success-text,#065F46)' : ''}">No</span> ${noCorrect ? '<span style="color:var(--success-text,#059669);font-size:11px;font-weight:700;margin-left:4px">✓ Correcta</span>' : ''}</div>
      </div>`;
    }
    case 'single': case 'dropdown': {
      const opts = q.options || ['Opción 1', 'Opción 2'];
      if (q.type === 'dropdown') {
        return `<select class="take-input" disabled><option>Selecciona una opción</option>${opts.map(o=>`<option>${escapeHtml(o)}</option>`).join('')}</select>`
          + (showCorrect && correctSet.size ? `<div style="margin-top:6px;font-size:11px;color:var(--success-text,#059669);font-weight:600"><i class="ti ti-check"></i> Correcta: ${[...correctSet].join(', ')}</div>` : '');
      }
      return opts.map((o, optIdx) => {
        const isCorrect = showCorrect && correctSet.has(String(o).trim().toLowerCase());
        const correctStyle = isCorrect ? 'background:var(--success-bg,#ECFDF5);border-color:var(--success-border,#6EE7B7);color:var(--success-text,#065F46);font-weight:600' : '';
        const profId = currentSurvey.isProfileTest && q.optionProfiles ? q.optionProfiles[optIdx] : null;
        const profObj = profId && currentSurvey.profileResults ? currentSurvey.profileResults.find(p => p.id === profId) : null;
        const profBadge = profObj
          ? `<span style="margin-left:auto;font-size:10px;padding:2px 6px;border-radius:4px;background:${profObj.color||'#2563EB'}18;color:${profObj.color||'#2563EB'};font-weight:600"><i class="ti ti-id-badge"></i> ${escapeHtml(profObj.title||profObj.id)}</span>`
          : '';
        return `<div class="take-option" style="${correctStyle}">
          <input type="radio" disabled> <span style="${isCorrect ? 'color:var(--success-text,#065F46)' : ''}">${escapeHtml(o)}</span>
          ${isCorrect ? '<span style="margin-left:auto;font-size:11px;color:var(--success-text,#059669);font-weight:700">✓ Correcta</span>' : ''}
          ${profBadge}
        </div>`;
      }).join('');
    }
    case 'multi': {
      const opts = q.options || ['Opción 1', 'Opción 2'];
      return opts.map((o, optIdx) => {
        const isCorrect = showCorrect && correctSet.has(String(o).trim().toLowerCase());
        const correctStyle = isCorrect ? 'background:var(--success-bg,#ECFDF5);border-color:var(--success-border,#6EE7B7);color:var(--success-text,#065F46);font-weight:600' : '';
        const profId = currentSurvey.isProfileTest && q.optionProfiles ? q.optionProfiles[optIdx] : null;
        const profObj = profId && currentSurvey.profileResults ? currentSurvey.profileResults.find(p => p.id === profId) : null;
        const profBadge = profObj
          ? `<span style="margin-left:auto;font-size:10px;padding:2px 6px;border-radius:4px;background:${profObj.color||'#2563EB'}18;color:${profObj.color||'#2563EB'};font-weight:600"><i class="ti ti-id-badge"></i> ${escapeHtml(profObj.title||profObj.id)}</span>`
          : '';
        return `<div class="take-option" style="${correctStyle}">
          <input type="checkbox" disabled> <span style="${isCorrect ? 'color:var(--success-text,#065F46)' : ''}">${escapeHtml(o)}</span>
          ${isCorrect ? '<span style="margin-left:auto;font-size:11px;color:var(--success-text,#059669);font-weight:700">✓ Correcta</span>' : ''}
          ${profBadge}
        </div>`;
      }).join('');
    }
    case 'slider': {
      const min = q.sliderMin ?? 0, max = q.sliderMax ?? 100, step = q.sliderStep ?? 1;
      return `<div class="slider-preview">
        <input type="range" min="${min}" max="${max}" step="${step}" value="${Math.round((min+max)/2)}" disabled>
        <div class="slider-labels"><span>${q.labelLeft || min}</span><span>${q.labelRight || max}</span></div>
      </div>${textCorrectBadge}`;
    }
    case 'rating': {
      const n = q.stars || 5;
      return `<div class="rating-preview">${Array.from({length:n},(_,k)=>`<span class="rating-star ${k<3?'active':''}" style="font-size:20px">★</span>`).join('')}</div>${textCorrectBadge}`;
    }
    case 'nps': return `<div class="nps-grid">${Array.from({length:11},(_,k)=>`<button class="nps-btn" disabled>${k}</button>`).join('')}</div>${textCorrectBadge}`;
    case 'image_choice': {
      const opts = q.imageOpts || [{label:'Opción A',imageUrl:''},{label:'Opción B',imageUrl:''}];
      return `<div class="image-choice-grid">${opts.map(o=>{
        const isCorrect = showCorrect && correctSet.has(String(o.label).trim().toLowerCase());
        const profObj = currentSurvey.isProfileTest && o.profileId && currentSurvey.profileResults
          ? currentSurvey.profileResults.find(p => p.id === o.profileId) : null;
        const profBadge = profObj
          ? `<span style="display:block;font-size:10px;padding:2px 4px;border-radius:4px;background:${profObj.color||'#2563EB'}18;color:${profObj.color||'#2563EB'};font-weight:600;margin-top:2px"><i class="ti ti-id-badge"></i> ${escapeHtml(profObj.title||profObj.id)}</span>`
          : '';
        const imgContent = o.imageUrl
          ? `<img src="${o.imageUrl}" alt="${escapeHtml(o.label || '')}" style="width:100%;height:80px;object-fit:cover;">`
          : `<div class="image-placeholder"><i class="ti ti-photo" style="font-size:24px"></i></div>`;
        return `<div class="image-choice-item" style="${isCorrect ? 'border:2px solid #10B981;background:#ECFDF5' : ''}">${imgContent}<p>${escapeHtml(o.label || '')} ${isCorrect ? '<span style="color:#059669;font-weight:700">✓</span>' : ''}</p>${profBadge}</div>`;
      }).join('')}</div>`;
    }
    case 'matrix': {
      const rows = q.matrixRows || ['Fila 1'], cols = q.matrixCols || ['Col 1','Col 2'];
      const matBadge = (showCorrect && q.correctAnswers && typeof q.correctAnswers === 'object' && Object.keys(q.correctAnswers).length)
        ? `<div style="margin-top:6px;font-size:11px;color:#059669;font-weight:600"><i class="ti ti-check"></i> Respuestas correctas configuradas (${Object.keys(q.correctAnswers).length} filas)</div>`
        : '';
      return `<table class="matrix-table"><tr><th></th>${cols.map(c=>`<th>${escapeHtml(c)}</th>`).join('')}</tr>${rows.map(r=>`<tr><td style="text-align:left">${escapeHtml(r)}</td>${cols.map(()=>`<td><input type="radio" disabled></td>`).join('')}</tr>`).join('')}</table>${matBadge}`;
    }
    case 'ranking': {
      const items = q.rankingItems || ['Elemento 1','Elemento 2','Elemento 3'];
      const rankBadge = (showCorrect && Array.isArray(q.correctAnswers) && q.correctAnswers.length)
        ? `<div style="margin-top:6px;font-size:11px;color:#059669;font-weight:600"><i class="ti ti-check"></i> Orden correcto: ${escapeHtml(q.correctAnswers.join(' → '))}</div>`
        : '';
      return `<div>${items.map((item,k)=>`<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--border);border-radius:6px;margin-bottom:4px;font-size:13px"><span style="color:var(--text3)">${k+1}.</span> ${escapeHtml(item)}</div>`).join('')}</div>${rankBadge}`;
    }
    case 'quiz': {
      const opts = q.quizOpts || [{label:'Opción A',points:0},{label:'Opción B',points:1}];
      const multi = q.quizMulti;
      return opts.map((o,k) => {
        const isCorrect = showCorrect && correctSet.has(String(o.label).trim().toLowerCase());
        const profObj = currentSurvey.isProfileTest && o.profileId && currentSurvey.profileResults
          ? currentSurvey.profileResults.find(p => p.id === o.profileId) : null;
        const profBadge = profObj
          ? `<span style="font-size:10px;padding:2px 6px;border-radius:4px;background:${profObj.color||'#2563EB'}18;color:${profObj.color||'#2563EB'};font-weight:600"><i class="ti ti-id-badge"></i> ${escapeHtml(profObj.title||profObj.id)}</span>`
          : '';
        return `<div class="take-option" style="justify-content:space-between;${isCorrect ? 'background:#ECFDF5;border-color:#6EE7B7' : ''}">
          <span><input type="${multi?'checkbox':'radio'}" disabled> ${escapeHtml(o.label || '')}</span>
          <span style="display:flex;gap:4px;align-items:center">
            ${profBadge}
            ${isCorrect ? '<span style="font-size:11px;color:#059669;font-weight:600">✓</span>' : ''}
            <span class="q-type-tag" style="background:#EEF2FF;color:#4F46E5">${o.points} pts</span>
          </span>
        </div>`;
      }).join('');
    }
    case 'likert': {
      const opts = q.likertOpts || ['Muy de acuerdo','De acuerdo','Neutral','En desacuerdo','Muy en desacuerdo'];
      return `<div style="display:flex;gap:6px;flex-wrap:wrap">${opts.map(o => `<div style="flex:1;min-width:0;text-align:center;padding:6px 4px;border:1px solid var(--border);border-radius:6px;font-size:11px;background:var(--surface2);color:var(--text2)">${escapeHtml(o)}</div>`).join('')}</div>`;
    }
    case 'probabilidad': {
      const opts = q.probOpts || ['Sí','Probablemente sí','Probablemente no','No'];
      return `<div style="display:flex;gap:6px;flex-wrap:wrap">${opts.map(o => `<div style="flex:1;min-width:0;text-align:center;padding:6px 4px;border:1px solid var(--border);border-radius:6px;font-size:11px;background:var(--surface2);color:var(--text2)">${escapeHtml(o)}</div>`).join('')}</div>`;
    }
    default: return '';
  }
}

function addQuestion(type) {
  const q = { id: uid(), type, text: '', required: false, condition: null };
  if (['single','multi','dropdown'].includes(type)) q.options = ['Opción 1','Opción 2'];
  if (type === 'slider') { q.sliderMin = 0; q.sliderMax = 100; q.sliderStep = 1; }
  if (type === 'rating') { q.stars = 5; }
  if (type === 'image_choice') { q.imageOpts = [{label:'Opción A',imageUrl:''},{label:'Opción B',imageUrl:''}]; }
  if (type === 'matrix') { q.matrixRows = ['Fila 1','Fila 2']; q.matrixCols = ['Columna 1','Columna 2']; }
  if (type === 'ranking') { q.rankingItems = ['Elemento 1','Elemento 2','Elemento 3']; }
  if (type === 'quiz') { q.quizOpts = [{label:'Opción A',points:0},{label:'Opción B',points:1}]; q.quizMulti = false; }
  if (type === 'likert') { q.likertOpts = ['Muy de acuerdo','De acuerdo','Neutral','En desacuerdo','Muy en desacuerdo']; }
  if (type === 'probabilidad') { q.probOpts = ['Sí','Probablemente sí','Probablemente no','No']; }
  currentSurvey.questions.push(q);
  selectedQIdx = currentSurvey.questions.length - 1;
  renderQuestions();
  selectQuestion(selectedQIdx);
  document.getElementById('builder-status').textContent = 'Sin guardar';
  if (window.innerWidth <= 768 && typeof window.closeBuilderPanels === 'function') {
    window.closeBuilderPanels();
  }
}

function selectQuestion(i) {
  selectedQIdx = i;
  renderQuestions();
  updateSettingsPanel();
}

function updateQuestion(i, key, val) {
  currentSurvey.questions[i][key] = val;
  document.getElementById('builder-status').textContent = 'Sin guardar';
}

function deleteQ(i) {
  // Remove condition references to deleted question
  const deletedId = currentSurvey.questions[i].id;
  currentSurvey.questions.splice(i, 1);
  currentSurvey.questions.forEach(q => {
    if (q.condition && q.condition.questionId === deletedId) q.condition = null;
    if (Array.isArray(q.conditions)) {
      q.conditions = q.conditions.filter(c => c && c.questionId !== deletedId);
      if (q.conditions.length === 0) {
        q.conditions = null;
        q.condition = null;
      }
    }
  });
  selectedQIdx = null;
  renderQuestions();
  updateSettingsPanel();
}

function moveQ(i, dir) {
  const qs = currentSurvey.questions;
  const ni = i + dir;
  if (ni < 0 || ni >= qs.length) return;
  [qs[i], qs[ni]] = [qs[ni], qs[i]];
  selectedQIdx = ni;
  renderQuestions();
}

function duplicateQ(i) {
  const q = JSON.parse(JSON.stringify(currentSurvey.questions[i]));
  q.id = uid();
  q.condition = null;
  q.conditions = null; // Don't carry over conditions to duplicate
  currentSurvey.questions.splice(i+1, 0, q);
  selectedQIdx = i+1;
  renderQuestions();
}

function updateSettingsPanel() {
  const placeholder = document.getElementById('q-settings-placeholder');
  const content = document.getElementById('q-settings-content');
  if (selectedQIdx === null || !currentSurvey.questions[selectedQIdx]) {
    placeholder.style.display = 'block';
    content.style.display = 'none';
    return;
  }
  placeholder.style.display = 'none';
  content.style.display = 'block';
  const q = currentSurvey.questions[selectedQIdx];

  const rt = document.getElementById('qs-required-toggle');
  rt.className = 'toggle-switch' + (q.required ? ' on' : '');
  document.getElementById('qs-desc').value = q.description || '';

  document.getElementById('choice-options').style.display = ['single','multi','dropdown'].includes(q.type) ? 'block' : 'none';
  document.getElementById('slider-options').style.display = q.type === 'slider' ? 'block' : 'none';
  document.getElementById('rating-options').style.display = q.type === 'rating' ? 'block' : 'none';
  document.getElementById('matrix-options').style.display = q.type === 'matrix' ? 'block' : 'none';
  document.getElementById('image-options').style.display = q.type === 'image_choice' ? 'block' : 'none';
  document.getElementById('ranking-options').style.display = q.type === 'ranking' ? 'block' : 'none';
  document.getElementById('quiz-options').style.display = q.type === 'quiz' ? 'block' : 'none';

  if (['single','multi','dropdown'].includes(q.type)) renderChoiceEditor(q);
  if (q.type === 'slider') {
    document.getElementById('qs-min').value = q.sliderMin ?? 0;
    document.getElementById('qs-max').value = q.sliderMax ?? 100;
    document.getElementById('qs-step').value = q.sliderStep ?? 1;
    document.getElementById('qs-label-left').value = q.labelLeft || '';
    document.getElementById('qs-label-right').value = q.labelRight || '';
  }
  if (q.type === 'rating') {
    document.getElementById('qs-stars').value = q.stars || 5;
  }
  if (q.type === 'matrix') renderMatrixEditor(q);
  if (q.type === 'image_choice') renderImageEditor(q);
  if (q.type === 'ranking') renderRankingEditor(q);
  if (q.type === 'quiz') renderQuizEditor(q);
  const likertOpts = document.getElementById('likert-options');
  if (likertOpts) likertOpts.style.display = q.type === 'likert' ? 'block' : 'none';
  const probOpts = document.getElementById('prob-options');
  if (probOpts) probOpts.style.display = q.type === 'probabilidad' ? 'block' : 'none';
  if (q.type === 'likert') renderLikertEditor(q);
  if (q.type === 'probabilidad') renderProbEditor(q);

  // Render correct answer section
  renderCorrectAnswerPanel(q);

  // Render conditional logic section
  renderConditionEditor(q);
}

// ============================================================
// CORRECT ANSWER PANEL
// ============================================================
function renderCorrectAnswerPanel(q) {
  let panel = document.getElementById('correct-answer-section');
  if (!panel) return;

  panel.style.display = 'block';

  const enabled = !!q.hasCorrectAnswer;
  const correctSet = new Set(Array.isArray(q.correctAnswers) ? q.correctAnswers.map(x => String(x).trim().toLowerCase()) : []);
  const rawCorrectList = Array.isArray(q.correctAnswers) ? q.correctAnswers : [];

  let inputHtml = '';
  if (enabled) {
    if (['single', 'multi', 'dropdown', 'quiz', 'yes_no', 'image_choice', 'likert', 'probabilidad'].includes(q.type)) {
      let opts = [];
      if (q.type === 'yes_no') opts = ['Sí', 'No'];
      else if (q.type === 'quiz') opts = (q.quizOpts || []).map(o => o.label || 'Opción');
      else if (q.type === 'image_choice') opts = (q.imageOpts || []).map(o => o.label || 'Opción');
      else if (q.type === 'likert') opts = q.likertOpts || ['Muy de acuerdo','De acuerdo','Neutral','En desacuerdo','Muy en desacuerdo'];
      else if (q.type === 'probabilidad') opts = q.probOpts || ['Sí','Probablemente sí','Probablemente no','No'];
      else opts = q.options || [];

      if (!opts.length) {
        inputHtml = '<p class="text-muted" style="font-size:11px;margin-top:8px">Agregá opciones a la pregunta primero.</p>';
      } else {
        inputHtml = `
          <div style="margin-top:10px">
            <label class="form-label" style="display:flex;justify-content:space-between;align-items:center">
              <span>Marcar opción(es) correcta(s):</span>
              <span style="font-size:11px;color:var(--text3);font-weight:400">Podés marcar varias</span>
            </label>
            ${opts.map(o => {
              const isChecked = correctSet.has(String(o).trim().toLowerCase());
              return `
              <label style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:6px;cursor:pointer;margin-bottom:4px;border:1px solid ${isChecked ? 'var(--success-border, #10B981)' : 'var(--border)'};background:${isChecked ? 'var(--success-bg, #ECFDF5)' : 'transparent'};color:${isChecked ? 'var(--success-text, #065F46)' : 'var(--text)'};font-size:13px">
                <input type="checkbox"
                  name="correct-opt"
                  value="${String(o).replace(/"/g, '&quot;')}"
                  ${isChecked ? 'checked' : ''}
                  onchange="toggleCorrectOption('${escapeJs(o)}', this.checked)">
                <span style="flex:1;color:${isChecked ? 'var(--success-text, #065F46)' : 'var(--text)'};font-weight:${isChecked ? '600' : 'normal'}">${escapeHtml(o)}</span>
                ${isChecked ? '<span style="color:var(--success-text, #059669);font-size:11px;font-weight:700">✓ Correcta</span>' : ''}
              </label>`;
            }).join('')}
          </div>
        `;
      }
    } else if (['text', 'textarea', 'email'].includes(q.type)) {
      const valStr = rawCorrectList.join(' | ');
      inputHtml = `
        <div style="margin-top:10px">
          <label class="form-label">Respuesta(s) esperada(s):</label>
          <input type="text" class="take-input" value="${escapeHtml(valStr)}" placeholder="Ej: Buenos Aires | Bs As" oninput="setCorrectAnswersText(this.value)">
          <span class="text-muted" style="font-size:11px;margin-top:4px;display:block">Podés separar múltiples respuestas aceptadas con <code>|</code> o comas. La corrección no distingue mayúsculas ni minúsculas.</span>
        </div>
      `;
    } else if (['number', 'slider'].includes(q.type)) {
      const val = rawCorrectList[0] !== undefined ? rawCorrectList[0] : '';
      inputHtml = `
        <div style="margin-top:10px">
          <label class="form-label">Valor numérico exacto:</label>
          <input type="number" class="take-input" value="${val}" placeholder="Ej: 42" oninput="setCorrectAnswersNumber(this.value)">
          <span class="text-muted" style="font-size:11px;margin-top:4px;display:block">El encuestado deberá responder exactamente este valor numérico.</span>
        </div>
      `;
    } else if (q.type === 'date') {
      const val = rawCorrectList[0] || '';
      inputHtml = `
        <div style="margin-top:10px">
          <label class="form-label">Fecha esperada:</label>
          <input type="date" class="take-input" value="${val}" onchange="setCorrectAnswersText(this.value)">
        </div>
      `;
    } else if (q.type === 'time') {
      const val = rawCorrectList[0] || '';
      inputHtml = `
        <div style="margin-top:10px">
          <label class="form-label">Hora esperada:</label>
          <input type="time" class="take-input" value="${val}" onchange="setCorrectAnswersText(this.value)">
        </div>
      `;
    } else if (q.type === 'rating') {
      const maxStars = q.stars || 5;
      inputHtml = `
        <div style="margin-top:10px">
          <label class="form-label">Estrellas consideradas correctas:</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${Array.from({ length: maxStars }, (_, k) => {
              const starVal = String(k + 1);
              const isChecked = correctSet.has(starVal);
              return `
                <button type="button" class="btn-sm" style="padding:6px 10px;font-size:12px;font-weight:700;border:1px solid ${isChecked ? 'var(--success-border, #10B981)' : 'var(--border)'};background:${isChecked ? 'var(--success-bg, #ECFDF5)' : 'var(--surface2)'};color:${isChecked ? 'var(--success-text, #065F46)' : 'var(--text)'};cursor:pointer;border-radius:6px" onclick="toggleCorrectOption('${starVal}', ${!isChecked})">
                  ${starVal} ★ ${isChecked ? '✓' : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (q.type === 'nps') {
      inputHtml = `
        <div style="margin-top:10px">
          <label class="form-label">Puntajes NPS considerados correctos (0 a 10):</label>
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            ${Array.from({ length: 11 }, (_, k) => {
              const valStr = String(k);
              const isChecked = correctSet.has(valStr);
              return `
                <button type="button" class="btn-sm" style="padding:4px 8px;font-size:11px;font-weight:700;border:1px solid ${isChecked ? 'var(--success-border, #10B981)' : 'var(--border)'};background:${isChecked ? 'var(--success-bg, #ECFDF5)' : 'var(--surface2)'};color:${isChecked ? 'var(--success-text, #065F46)' : 'var(--text)'};cursor:pointer;border-radius:4px" onclick="toggleCorrectOption('${valStr}', ${!isChecked})">
                  ${k} ${isChecked ? '✓' : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (q.type === 'matrix') {
      const rows = q.matrixRows || ['Fila 1'];
      const cols = q.matrixCols || ['Columna 1', 'Columna 2'];
      const matAnswers = (q.correctAnswers && typeof q.correctAnswers === 'object' && !Array.isArray(q.correctAnswers)) ? q.correctAnswers : {};
      inputHtml = `
        <div style="margin-top:10px">
          <label class="form-label">Seleccioná la columna correcta para cada fila:</label>
          ${rows.map(r => {
            const currentSelected = matAnswers[r] || '';
            return `
              <div style="margin-bottom:8px">
                <span style="font-size:12px;font-weight:600;display:block;margin-bottom:2px">${escapeHtml(r)}</span>
                <select class="take-input" onchange="setCorrectMatrixCol('${escapeJs(r)}', this.value)">
                  <option value="">-- Sin columna correcta --</option>
                  ${cols.map(c => `<option value="${escapeHtml(c)}" ${currentSelected === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                </select>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (q.type === 'ranking') {
      const items = q.rankingItems || ['Elemento 1', 'Elemento 2'];
      if (!Array.isArray(q.correctAnswers) || q.correctAnswers.length !== items.length) {
        q.correctAnswers = [...items];
      }
      inputHtml = `
        <div style="margin-top:10px">
          <label class="form-label">Orden correcto esperado (1° al último):</label>
          <div style="display:flex;flex-direction:column;gap:4px">
            ${q.correctAnswers.map((item, idx) => `
              <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--surface2);font-size:13px">
                <span style="font-weight:700;color:var(--primary);width:20px">${idx + 1}.</span>
                <span style="flex:1">${escapeHtml(item)}</span>
                <button type="button" class="btn-sm" style="padding:2px 6px" onclick="moveCorrectRankingItem(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}><i class="ti ti-chevron-up"></i></button>
                <button type="button" class="btn-sm" style="padding:2px 6px" onclick="moveCorrectRankingItem(${idx}, 1)" ${idx === q.correctAnswers.length - 1 ? 'disabled' : ''}><i class="ti ti-chevron-down"></i></button>
              </div>
            `).join('')}
          </div>
          <span class="text-muted" style="font-size:11px;margin-top:4px;display:block">Usá las flechas para definir la secuencia exacta esperada.</span>
        </div>
      `;
    }

    inputHtml += `
      <div class="form-group" style="margin-top:12px;padding-top:10px;border-top:1px dashed var(--border)">
        <label class="form-label">Puntaje por responder correctamente:</label>
        <input type="number" class="take-input" min="0" value="${q.points ?? 1}" oninput="setQuestionPoints(Number(this.value))">
        <span class="text-muted" style="font-size:11px;margin-top:3px;display:block">Puntos que suma esta pregunta en el examen/quiz.</span>
      </div>
    `;
  }

  panel.innerHTML = `
    <div class="panel-title"><i class="ti ti-check" style="font-size:12px;color:#059669"></i> Respuesta correcta</div>
    <div class="form-group">
      <div class="toggle">
        <label class="form-label" style="margin:0">Habilitar respuesta correcta</label>
        <button class="toggle-switch ${enabled ? 'on' : ''}" onclick="toggleHasCorrectAnswer()"></button>
      </div>
      <span class="text-muted" style="font-size:11px;margin-top:3px;display:block">Permite evaluar y medir aciertos para esta pregunta en análisis, reportes y cuestionarios.</span>
    </div>
    ${inputHtml}`;
}

function toggleHasCorrectAnswer() {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  q.hasCorrectAnswer = !q.hasCorrectAnswer;
  if (!q.hasCorrectAnswer) {
    q.correctAnswers = [];
  } else {
    if (q.type === 'ranking' && Array.isArray(q.rankingItems)) {
      q.correctAnswers = [...q.rankingItems];
    } else if (q.type === 'matrix') {
      q.correctAnswers = {};
    } else if (!Array.isArray(q.correctAnswers)) {
      q.correctAnswers = [];
    }
  }
  updateSettingsPanel();
  renderQuestions();
}

function toggleCorrectOption(optLabel, checked) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  if (!Array.isArray(q.correctAnswers)) q.correctAnswers = [];
  if (checked) {
    if (!q.correctAnswers.includes(optLabel)) q.correctAnswers.push(optLabel);
  } else {
    q.correctAnswers = q.correctAnswers.filter(x => x !== optLabel);
  }
  updateSettingsPanel();
  renderQuestions();
}

function updateSelectedQPreview() {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  const cards = document.querySelectorAll('.question-card');
  if (cards && cards[selectedQIdx]) {
    const previewEl = cards[selectedQIdx].querySelector('.q-preview');
    if (previewEl) previewEl.innerHTML = renderQPreview(q, selectedQIdx);
  }
}

function setCorrectAnswersText(val) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  if (!val || !val.trim()) {
    q.correctAnswers = [];
  } else {
    if (val.includes('|')) {
      q.correctAnswers = val.split('|').map(s => s.trim()).filter(Boolean);
    } else if (val.includes(',')) {
      q.correctAnswers = val.split(',').map(s => s.trim()).filter(Boolean);
    } else {
      q.correctAnswers = [val.trim()];
    }
  }
  const status = document.getElementById('builder-status');
  if (status) status.textContent = 'Sin guardar';
  updateSelectedQPreview();
}

function setCorrectAnswersNumber(val) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  if (val === '' || isNaN(Number(val))) {
    q.correctAnswers = [];
  } else {
    q.correctAnswers = [Number(val)];
  }
  const status = document.getElementById('builder-status');
  if (status) status.textContent = 'Sin guardar';
  updateSelectedQPreview();
}

function setCorrectMatrixCol(row, col) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  if (!q.correctAnswers || typeof q.correctAnswers !== 'object' || Array.isArray(q.correctAnswers)) {
    q.correctAnswers = {};
  }
  if (col) {
    q.correctAnswers[row] = col;
  } else {
    delete q.correctAnswers[row];
  }
  renderQuestions();
}

function moveCorrectRankingItem(fromIdx, dir) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  if (!Array.isArray(q.correctAnswers)) {
    q.correctAnswers = [...(q.rankingItems || [])];
  }
  const toIdx = fromIdx + dir;
  if (toIdx < 0 || toIdx >= q.correctAnswers.length) return;
  const [item] = q.correctAnswers.splice(fromIdx, 1);
  q.correctAnswers.splice(toIdx, 0, item);
  updateSettingsPanel();
  renderQuestions();
}

function setQuestionPoints(pts) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  q.points = Math.max(0, pts || 0);
  const status = document.getElementById('builder-status');
  if (status) status.textContent = 'Sin guardar';
  updateSelectedQPreview();
}

// ============================================================
// CONDITIONAL LOGIC EDITOR
// ============================================================
function renderConditionEditor(q) {
  const panel = document.getElementById('condition-options');
  if (!panel) return;

  const qs = currentSurvey.questions;
  const myIdx = qs.indexOf(q);
  // Any question prior to this one is a candidate condition source!
  const candidates = qs.slice(0, myIdx);

  if (candidates.length === 0) {
    panel.innerHTML = '<p class="text-muted" style="font-size:11px">Agregá preguntas anteriores para poder crear condiciones de visibilidad.</p>';
    return;
  }

  // Normalize rules list (supports q.conditions array and q.condition single object)
  let rules = [];
  if (Array.isArray(q.conditions) && q.conditions.length > 0) {
    rules = q.conditions;
  } else if (q.condition && q.condition.questionId) {
    rules = [ q.condition ];
  }

  const active = rules.length > 0;
  const conditionLogic = q.conditionLogic || 'all';

  if (!active) {
    panel.innerHTML = `
      <div class="form-group">
        <div class="toggle" style="margin-bottom:4px">
          <label class="form-label" style="margin:0">Activar condición</label>
          <button class="toggle-switch" id="cond-toggle" onclick="toggleCondition()"></button>
        </div>
      </div>`;
    return;
  }

  const rulesHtml = rules.map((r, rIdx) => {
    const sourceId = r.questionId || '';
    const operator = r.operator || 'equals';
    const value = r.value || '';
    const sourceQ = candidates.find(x => x.id === sourceId);

    const isNumeric = sourceQ && ['rating','nps','number','slider'].includes(sourceQ.type);
    
    const operatorOptions = [
      { v: 'equals', l: 'es igual a' },
      { v: 'not_equals', l: 'no es igual a' },
      { v: 'contains', l: 'contiene' },
      { v: 'not_contains', l: 'no contiene' },
      { v: 'answered', l: 'fue respondida' },
      { v: 'not_answered', l: 'está vacía / no respondida' },
      ...(isNumeric ? [
        { v: 'gt', l: 'es mayor a' },
        { v: 'gte', l: 'es mayor o igual a' },
        { v: 'lt', l: 'es menor a' },
        { v: 'lte', l: 'es menor o igual a' }
      ] : [])
    ];

    const optionLabels = sourceQ ? getQuestionOptionLabels(sourceQ) : [];
    let valueInput = '';
    if (optionLabels.length > 0) {
      valueInput = `
        <select class="form-select" id="cond-val-${rIdx}" onchange="applyCondition()">
          <option value="">— Seleccionar opción —</option>
          ${optionLabels.map(opt => `<option value="${opt.replace(/"/g,'&quot;')}" ${opt === value ? 'selected' : ''}>${opt}</option>`).join('')}
        </select>`;
    } else {
      valueInput = `<input class="form-input" id="cond-val-${rIdx}" type="text" value="${(value || '').replace(/"/g,'&quot;')}" placeholder="Valor..." onchange="applyCondition()">`;
    }

    const showValue = !['answered', 'not_answered'].includes(operator);

    return `
      <div style="background:var(--surface2);padding:10px;border-radius:8px;border:1px solid var(--border);margin-bottom:8px;position:relative">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <strong style="font-size:11px;color:var(--text2)">Regla ${rIdx + 1}</strong>
          ${rules.length > 1 ? `<button class="btn-sm danger" onclick="removeConditionRule(${rIdx})" title="Eliminar regla" style="padding:2px 6px;font-size:10px"><i class="ti ti-x"></i></button>` : ''}
        </div>
        <div class="form-group" style="margin-bottom:6px">
          <label class="form-label" style="font-size:11px">Pregunta fuente</label>
          <select class="form-select" id="cond-source-${rIdx}" onchange="applyCondition(); updateSettingsPanel()">
            <option value="">— Seleccionar pregunta —</option>
            ${candidates.map(c => `<option value="${c.id}" ${c.id === sourceId ? 'selected' : ''}>${qs.indexOf(c) + 1}. ${c.text || '(sin texto)'}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom:6px">
          <label class="form-label" style="font-size:11px">Condición</label>
          <select class="form-select" id="cond-op-${rIdx}" onchange="applyCondition(); updateSettingsPanel()">
            ${operatorOptions.map(o => `<option value="${o.v}" ${o.v === operator ? 'selected' : ''}>${o.l}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" id="cond-val-group-${rIdx}" style="display:${showValue ? 'block' : 'none'};margin-bottom:4px">
          <label class="form-label" style="font-size:11px">Valor comparado</label>
          ${valueInput}
        </div>
      </div>
    `;
  }).join('');

  panel.innerHTML = `
    <div class="form-group">
      <div class="toggle" style="margin-bottom:8px">
        <label class="form-label" style="margin:0">Activar condición</label>
        <button class="toggle-switch on" id="cond-toggle" onclick="toggleCondition()"></button>
      </div>
    </div>
    <div id="cond-fields">
      ${rules.length > 1 ? `
        <div class="form-group" style="margin-bottom:10px">
          <label class="form-label" style="font-size:11px">Cumplimiento de reglas</label>
          <select class="form-select" id="cond-logic" onchange="applyCondition()">
            <option value="all" ${conditionLogic === 'all' ? 'selected' : ''}>Todas las reglas (Y / AND)</option>
            <option value="any" ${conditionLogic === 'any' ? 'selected' : ''}>Al menos una regla (O / OR)</option>
          </select>
        </div>
      ` : ''}

      ${rulesHtml}

      <div style="display:flex;gap:6px;margin-top:6px">
        <button class="btn-sm" onclick="addConditionRule()" style="flex:1;font-size:11px"><i class="ti ti-plus"></i> Agregar regla</button>
        <button class="btn-sm danger" onclick="removeCondition()" style="font-size:11px"><i class="ti ti-trash"></i> Quitar todo</button>
      </div>
    </div>`;
}

function toggleCondition() {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  const hasRules = (Array.isArray(q.conditions) && q.conditions.length > 0) || (q.condition && q.condition.questionId);
  if (hasRules) {
    q.condition = null;
    q.conditions = null;
  } else {
    q.conditions = [ { questionId: '', operator: 'equals', value: '' } ];
    q.conditionLogic = 'all';
  }
  updateSettingsPanel();
  renderQuestions();
}

function addConditionRule() {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  if (!Array.isArray(q.conditions)) {
    q.conditions = q.condition && q.condition.questionId ? [ q.condition ] : [];
  }
  q.conditions.push({ questionId: '', operator: 'equals', value: '' });
  q.conditionLogic = q.conditionLogic || 'all';
  updateSettingsPanel();
  renderQuestions();
}

function removeConditionRule(rIdx) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  if (Array.isArray(q.conditions)) {
    q.conditions.splice(rIdx, 1);
    if (q.conditions.length === 0) {
      q.conditions = null;
      q.condition = null;
    }
  }
  updateSettingsPanel();
  renderQuestions();
}

function applyCondition() {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  
  let rules = Array.isArray(q.conditions) && q.conditions.length > 0 ? q.conditions : (q.condition ? [q.condition] : []);
  if (rules.length === 0) rules = [ { questionId: '', operator: 'equals', value: '' } ];

  const logicEl = document.getElementById('cond-logic');
  if (logicEl) q.conditionLogic = logicEl.value;

  rules.forEach((r, rIdx) => {
    const sourceEl = document.getElementById(`cond-source-${rIdx}`);
    const opEl = document.getElementById(`cond-op-${rIdx}`);
    const valEl = document.getElementById(`cond-val-${rIdx}`);
    if (sourceEl) r.questionId = sourceEl.value;
    if (opEl) r.operator = opEl.value;
    if (valEl) r.value = valEl.value;
  });

  q.conditions = rules;
  // Keep q.condition populated with first rule for backwards compatibility
  q.condition = rules[0] || null;

  renderQuestions();
}

function removeCondition() {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  q.condition = null;
  q.conditions = null;
  updateSettingsPanel();
  renderQuestions();
}

// ============================================================
// TOGGLE FUNCTIONS
// ============================================================
function toggleRequired() {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  q.required = !q.required;
  const toggle = document.getElementById('qs-required-toggle');
  toggle.className = 'toggle-switch' + (q.required ? ' on' : '');
  renderQuestions();
}

function toggleAllowEdit() {
  currentSurvey.allowEdit = !currentSurvey.allowEdit;
  const toggle = document.getElementById('allow-edit-toggle');
  toggle.className = 'toggle-switch' + (currentSurvey.allowEdit ? ' on' : '');
}

function toggleStepMode() {
  if (!currentSurvey) return;
  currentSurvey.stepMode = !currentSurvey.stepMode;
  const toggle = document.getElementById('step-mode-toggle');
  if (toggle) toggle.className = 'toggle-switch' + (currentSurvey.stepMode ? ' on' : '');
}

function toggleAllowReview() {
  if (!currentSurvey) return;
  currentSurvey.allowReviewAnswers = !currentSurvey.allowReviewAnswers;
  const toggle = document.getElementById('allow-review-toggle');
  if (toggle) toggle.className = 'toggle-switch' + (currentSurvey.allowReviewAnswers ? ' on' : '');
}
window.toggleAllowReview = toggleAllowReview;

// ============================================================
// SLIDER / RATING / MATRIX / IMAGE / RANKING SETTINGS
// ============================================================
function applySliderSettings() {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  q.sliderMin = parseFloat(document.getElementById('qs-min').value);
  q.sliderMax = parseFloat(document.getElementById('qs-max').value);
  q.sliderStep = parseFloat(document.getElementById('qs-step').value);
  q.labelLeft = document.getElementById('qs-label-left').value;
  q.labelRight = document.getElementById('qs-label-right').value;
  renderQuestions();
}

function applyRatingSettings() {
  if (selectedQIdx === null) return;
  currentSurvey.questions[selectedQIdx].stars = parseInt(document.getElementById('qs-stars').value);
  renderQuestions();
}

function renderMatrixEditor(q) {
  const rowsList = document.getElementById('matrix-rows-list');
  const colsList = document.getElementById('matrix-cols-list');
  rowsList.innerHTML = (q.matrixRows || []).map((r, i) => `<div class="option-item"><input class="option-input" value="${r}" onchange="matrixRowChange(${i},this.value)"><button onclick="matrixRowDel(${i})" style="border:none;background:none;color:var(--text3);cursor:pointer"><i class="ti ti-x"></i></button></div>`).join('');
  colsList.innerHTML = (q.matrixCols || []).map((c, i) => `<div class="option-item"><input class="option-input" value="${c}" onchange="matrixColChange(${i},this.value)"><button onclick="matrixColDel(${i})" style="border:none;background:none;color:var(--text3);cursor:pointer"><i class="ti ti-x"></i></button></div>`).join('');
}
function addMatrixRow() { if(selectedQIdx===null)return; const q=currentSurvey.questions[selectedQIdx]; q.matrixRows=q.matrixRows||[]; q.matrixRows.push('Nueva fila'); renderMatrixEditor(q); renderQuestions(); }
function addMatrixCol() { if(selectedQIdx===null)return; const q=currentSurvey.questions[selectedQIdx]; q.matrixCols=q.matrixCols||[]; q.matrixCols.push('Nueva col'); renderMatrixEditor(q); renderQuestions(); }
function matrixRowChange(i,v){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].matrixRows[i]=v;}
function matrixColChange(i,v){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].matrixCols[i]=v;}
function matrixRowDel(i){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].matrixRows.splice(i,1);renderMatrixEditor(currentSurvey.questions[selectedQIdx]);renderQuestions();}
function matrixColDel(i){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].matrixCols.splice(i,1);renderMatrixEditor(currentSurvey.questions[selectedQIdx]);renderQuestions();}
function applyMatrixSettings(){renderQuestions();}

function renderImageEditor(q) {
  const list = document.getElementById('image-opts-list');
  const profiles = currentSurvey?.isProfileTest && Array.isArray(currentSurvey.profileResults) ? currentSurvey.profileResults : [];
  list.innerHTML = (q.imageOpts || []).map((o, i) => `<div style="flex-direction:column;align-items:stretch;gap:6px;padding:8px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px;display:flex">
    <div style="display:flex;gap:6px;align-items:center">
      <input class="option-input" style="flex:1" value="${(o.label||'').replace(/"/g,'&quot;')}" onchange="imageOptChange(${i},'label',this.value)" placeholder="Etiqueta de la opción">
      <button onclick="imageOptDel(${i})" style="border:none;background:none;color:var(--text3);cursor:pointer;flex-shrink:0"><i class="ti ti-x"></i></button>
    </div>
    <input class="option-input" value="${(o.imageUrl||'').replace(/"/g,'&quot;')}" onchange="imageOptChange(${i},'imageUrl',this.value)" placeholder="URL de imagen (https://...)">
    ${profiles.length ? `
      <div style="display:flex;align-items:center;gap:6px;font-size:11px">
        <i class="ti ti-id-badge" style="color:#2563EB"></i>
        <span style="color:var(--text3);white-space:nowrap">Perfil asignado:</span>
        <select class="option-input" style="flex:1;height:26px;padding:2px 6px;font-size:11px" onchange="imageOptChange(${i},'profileId',this.value)">
          <option value="">-- Sin perfil --</option>
          ${profiles.map(p => `<option value="${p.id}" ${o.profileId === p.id ? 'selected' : ''}>${escapeHtml(p.title || p.id)}</option>`).join('')}
        </select>
      </div>
    ` : ''}
    ${o.imageUrl ? `<img src="${o.imageUrl}" alt="" style="width:100%;height:60px;object-fit:cover;border-radius:6px;border:1px solid var(--border)">` : `<div style="height:40px;background:var(--surface2);border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--text3)"><i class="ti ti-photo"></i>&nbsp;Sin imagen</div>`}
  </div>`).join('');
}
function addImageOpt(){if(selectedQIdx===null)return;const q=currentSurvey.questions[selectedQIdx];q.imageOpts=q.imageOpts||[];q.imageOpts.push({label:'Nueva opción',imageUrl:''});renderImageEditor(q);renderQuestions();}
function imageOptChange(i,k,v){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].imageOpts[i][k]=v;renderImageEditor(currentSurvey.questions[selectedQIdx]);renderQuestions();}
function imageOptDel(i){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].imageOpts.splice(i,1);renderImageEditor(currentSurvey.questions[selectedQIdx]);renderQuestions();}
function toggleImageMulti(){if(selectedQIdx===null)return;const q=currentSurvey.questions[selectedQIdx];q.imageMulti=!q.imageMulti;document.getElementById('img-multi-toggle').className='toggle-switch'+(q.imageMulti?' on':'');}
function applyImageSettings(){renderQuestions();}

// ============================================================
// CHOICE OPTIONS EDITOR (single / multi / dropdown)
// ============================================================
function renderChoiceEditor(q) {
  const list = document.getElementById('choice-opts-list');
  if (!list) return;
  const profiles = currentSurvey?.isProfileTest && Array.isArray(currentSurvey.profileResults) ? currentSurvey.profileResults : [];
  list.innerHTML = (q.options || []).map((opt, i) => `
    <div class="option-item" style="flex-direction:column;align-items:stretch;gap:4px">
      <div style="display:flex;gap:6px;align-items:center">
        <input class="option-input" style="flex:1" value="${opt.replace(/"/g, '&quot;')}"
          onchange="choiceOptChange(${i}, this.value)"
          placeholder="Opción ${i + 1}">
        <button onclick="choiceOptDel(${i})" style="border:none;background:none;color:var(--text3);cursor:pointer;flex-shrink:0">
          <i class="ti ti-x"></i>
        </button>
      </div>
      ${profiles.length ? `
        <div style="display:flex;align-items:center;gap:6px;font-size:11px;padding-left:2px">
          <i class="ti ti-id-badge" style="color:#2563EB"></i>
          <span style="color:var(--text3);white-space:nowrap">Perfil asignado:</span>
          <select class="option-input" style="flex:1;height:26px;padding:2px 6px;font-size:11px" onchange="choiceOptProfileChange(${i}, this.value)">
            <option value="">-- Sin perfil --</option>
            ${profiles.map(p => `<option value="${p.id}" ${q.optionProfiles?.[i] === p.id ? 'selected' : ''}>${escapeHtml(p.title || p.id)}</option>`).join('')}
          </select>
        </div>
      ` : ''}
    </div>`).join('');
}

function addChoiceOpt() {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  q.options = q.options || [];
  q.options.push(`Opción ${q.options.length + 1}`);
  if (q.optionProfiles) q.optionProfiles.push('');
  renderChoiceEditor(q);
  renderQuestions();
}

function choiceOptChange(i, val) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  // If this option was marked as correct, update the label there too
  if (q.correctAnswers) {
    const old = q.options[i];
    q.correctAnswers = q.correctAnswers.map(x => x === old ? val : x);
  }
  q.options[i] = val;
  renderQuestions();
}

function choiceOptProfileChange(i, val) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  if (!q.optionProfiles) q.optionProfiles = [];
  q.optionProfiles[i] = val || '';
  renderQuestions();
}

function choiceOptDel(i) {
  if (selectedQIdx === null) return;
  const q = currentSurvey.questions[selectedQIdx];
  const removed = q.options[i];
  q.options.splice(i, 1);
  if (q.optionProfiles) q.optionProfiles.splice(i, 1);
  if (q.correctAnswers) q.correctAnswers = q.correctAnswers.filter(x => x !== removed);
  renderChoiceEditor(q);
  renderQuestions();
}

function renderRankingEditor(q) {
  const list = document.getElementById('ranking-opts-list');
  list.innerHTML = (q.rankingItems || []).map((r, i) => `<div class="option-item"><input class="option-input" value="${r}" onchange="rankingOptChange(${i},this.value)"><button onclick="rankingOptDel(${i})" style="border:none;background:none;color:var(--text3);cursor:pointer"><i class="ti ti-x"></i></button></div>`).join('');
}
function addRankingOpt(){if(selectedQIdx===null)return;const q=currentSurvey.questions[selectedQIdx];q.rankingItems=q.rankingItems||[];q.rankingItems.push('Nuevo elemento');renderRankingEditor(q);renderQuestions();}
function rankingOptChange(i,v){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].rankingItems[i]=v;}
function rankingOptDel(i){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].rankingItems.splice(i,1);renderRankingEditor(currentSurvey.questions[selectedQIdx]);renderQuestions();}
function applyRankingSettings(){renderQuestions();}

// ============================================================
// QUIZ QUESTION EDITOR
// ============================================================
function renderQuizEditor(q) {
  const panel = document.getElementById('quiz-opts-list');
  if (!panel) return;
  const multi = q.quizMulti || false;
  document.getElementById('quiz-multi-toggle').className = 'toggle-switch' + (multi ? ' on' : '');
  const profiles = currentSurvey?.isProfileTest && Array.isArray(currentSurvey.profileResults) ? currentSurvey.profileResults : [];
  panel.innerHTML = (q.quizOpts || []).map((o, i) => `
    <div style="display:flex;flex-direction:column;gap:4px;padding:6px;border:1px solid var(--border);border-radius:6px;margin-bottom:6px">
      <div style="display:flex;gap:6px;align-items:center">
        <input class="option-input" style="flex:1" value="${(o.label||'').replace(/"/g,'&quot;')}" onchange="quizOptChange(${i},'label',this.value)" placeholder="Opción">
        <input class="option-input" style="width:64px;text-align:center" type="number" value="${o.points||0}" onchange="quizOptChange(${i},'points',Number(this.value))" placeholder="Pts" title="Puntos por esta opción">
        <span style="font-size:11px;color:var(--text3);white-space:nowrap">pts</span>
        <button onclick="quizOptDel(${i})" style="border:none;background:none;color:var(--text3);cursor:pointer"><i class="ti ti-x"></i></button>
      </div>
      ${profiles.length ? `
        <div style="display:flex;align-items:center;gap:6px;font-size:11px">
          <i class="ti ti-id-badge" style="color:#2563EB"></i>
          <span style="color:var(--text3)">Perfil:</span>
          <select class="option-input" style="flex:1;height:26px;padding:2px 6px;font-size:11px" onchange="quizOptChange(${i},'profileId',this.value)">
            <option value="">-- Sin perfil --</option>
            ${profiles.map(p => `<option value="${p.id}" ${o.profileId === p.id ? 'selected' : ''}>${escapeHtml(p.title || p.id)}</option>`).join('')}
          </select>
        </div>
      ` : ''}
    </div>`).join('');
}
function addQuizOpt(){if(selectedQIdx===null)return;const q=currentSurvey.questions[selectedQIdx];q.quizOpts=q.quizOpts||[];q.quizOpts.push({label:'Nueva opción',points:0});renderQuizEditor(q);renderQuestions();}
function quizOptChange(i,k,v){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].quizOpts[i][k]=v;renderQuestions();}
function quizOptDel(i){if(selectedQIdx===null)return;currentSurvey.questions[selectedQIdx].quizOpts.splice(i,1);renderQuizEditor(currentSurvey.questions[selectedQIdx]);renderQuestions();}
function toggleQuizMulti(){if(selectedQIdx===null)return;const q=currentSurvey.questions[selectedQIdx];q.quizMulti=!q.quizMulti;document.getElementById('quiz-multi-toggle').className='toggle-switch'+(q.quizMulti?' on':'');renderQuestions();}

// ============================================================
// QUIZ RESULTS EDITOR (global de la encuesta)
// ============================================================
function toggleIsQuiz() {
  currentSurvey.isQuiz = !currentSurvey.isQuiz;
  const toggle = document.getElementById('is-quiz-toggle');
  if (toggle) toggle.className = 'toggle-switch' + (currentSurvey.isQuiz ? ' on' : '');
  const section = document.getElementById('quiz-results-section');
  if (section) section.style.display = currentSurvey.isQuiz ? 'block' : 'none';
  renderQuestions();
}

function renderQuizResultsEditor() {
  const list = document.getElementById('quiz-results-list');
  if (!list) return;
  const results = currentSurvey.quizResults || [];
  list.innerHTML = results.map((r, i) => `
    <div style="border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:8px;background:var(--surface2)">
      <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
        <input class="option-input" style="flex:1;font-weight:600" value="${(r.title||'').replace(/"/g,'&quot;')}" onchange="quizResultChange(${i},'title',this.value)" placeholder="Nombre del resultado (ej: Experto)">
        <button onclick="quizResultDel(${i})" style="border:none;background:none;color:var(--text3);cursor:pointer"><i class="ti ti-x"></i></button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:6px">
        <div style="flex:1"><label style="font-size:11px;color:var(--text3)">Desde (pts)</label><input class="option-input" type="number" value="${r.minScore??0}" onchange="quizResultChange(${i},'minScore',Number(this.value))"></div>
        <div style="flex:1"><label style="font-size:11px;color:var(--text3)">Hasta (pts)</label><input class="option-input" type="number" value="${r.maxScore??100}" onchange="quizResultChange(${i},'maxScore',Number(this.value))"></div>
      </div>
      <textarea class="form-textarea" style="min-height:56px;font-size:12px" placeholder="Descripción del resultado..." onchange="quizResultChange(${i},'description',this.value)">${r.description||''}</textarea>
      <div style="display:flex;gap:6px;margin-top:6px;align-items:center">
        <label style="font-size:11px;color:var(--text3);white-space:nowrap">Color:</label>
        <input type="color" value="${r.color||'#4F46E5'}" onchange="quizResultChange(${i},'color',this.value)" style="width:36px;height:28px;border:1px solid var(--border);border-radius:4px;cursor:pointer;padding:2px">
        <input class="option-input" style="flex:1" value="${(r.imageUrl||'').replace(/"/g,'&quot;')}" onchange="quizResultChange(${i},'imageUrl',this.value)" placeholder="URL imagen resultado (opcional)">
      </div>
    </div>`).join('');
}
function addQuizResult(){
  if(!currentSurvey.quizResults) currentSurvey.quizResults=[];
  currentSurvey.quizResults.push({title:'Nuevo resultado',minScore:0,maxScore:10,description:'',color:'#C86A08',imageUrl:''});
  renderQuizResultsEditor();
}
function quizResultChange(i,k,v){if(!currentSurvey.quizResults)return;currentSurvey.quizResults[i][k]=v;}
function quizResultDel(i){currentSurvey.quizResults.splice(i,1);renderQuizResultsEditor();}

// ============================================================
// PROFILE TEST RESULTS EDITOR (tests de personalidad / liderazgo / personajes)
// ============================================================
function toggleIsProfileTest() {
  currentSurvey.isProfileTest = !currentSurvey.isProfileTest;
  const toggle = document.getElementById('is-profile-test-toggle');
  if (toggle) toggle.className = 'toggle-switch' + (currentSurvey.isProfileTest ? ' on' : '');
  const section = document.getElementById('profile-results-section');
  if (section) section.style.display = currentSurvey.isProfileTest ? 'block' : 'none';
  if (currentSurvey.isProfileTest && (!currentSurvey.profileResults || !currentSurvey.profileResults.length)) {
    currentSurvey.profileResults = [
      { id: 'perfil_a', title: 'Perfil A', description: 'Descripción o rasgos característicos del perfil A...', color: '#2563EB', imageUrl: '' },
      { id: 'perfil_b', title: 'Perfil B', description: 'Descripción o rasgos característicos del perfil B...', color: '#10B981', imageUrl: '' }
    ];
  }
  renderProfileResultsEditor();
  renderQuestions();
  updateSettingsPanel();
}

function renderProfileResultsEditor() {
  const list = document.getElementById('profile-results-list');
  if (!list) return;
  const profiles = currentSurvey.profileResults || [];
  list.innerHTML = profiles.map((p, i) => `
    <div style="border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:8px;background:var(--surface2)">
      <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
        <input class="option-input" style="flex:1;font-weight:600" value="${(p.title||'').replace(/"/g,'&quot;')}" onchange="profileResultChange(${i},'title',this.value)" placeholder="Nombre del perfil (ej: Líder Visionario)">
        <button onclick="profileResultDel(${i})" style="border:none;background:none;color:var(--text3);cursor:pointer" title="Eliminar perfil"><i class="ti ti-x"></i></button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:6px">
        <div style="flex:1">
          <label style="font-size:11px;color:var(--text3)">ID identificador</label>
          <input class="option-input" value="${(p.id||'').replace(/"/g,'&quot;')}" onchange="profileResultChange(${i},'id',this.value)" placeholder="id_perfil">
        </div>
      </div>
      <textarea class="form-textarea" style="min-height:56px;font-size:12px" placeholder="Descripción o rasgos del perfil..." onchange="profileResultChange(${i},'description',this.value)">${p.description||''}</textarea>
      <div style="display:flex;gap:6px;margin-top:6px;align-items:center">
        <label style="font-size:11px;color:var(--text3);white-space:nowrap">Color:</label>
        <input type="color" value="${p.color||'#2563EB'}" onchange="profileResultChange(${i},'color',this.value)" style="width:36px;height:28px;border:1px solid var(--border);border-radius:4px;cursor:pointer;padding:2px">
        <input class="option-input" style="flex:1" value="${(p.imageUrl||'').replace(/"/g,'&quot;')}" onchange="profileResultChange(${i},'imageUrl',this.value)" placeholder="URL imagen / avatar (opcional)">
      </div>
    </div>`).join('');
}

function addProfileResult() {
  if (!currentSurvey.profileResults) currentSurvey.profileResults = [];
  const nextIdx = currentSurvey.profileResults.length + 1;
  currentSurvey.profileResults.push({
    id: `perfil_${nextIdx}`,
    title: `Nuevo Perfil ${nextIdx}`,
    description: '',
    color: '#2563EB',
    imageUrl: ''
  });
  renderProfileResultsEditor();
  renderQuestions();
  updateSettingsPanel();
}

function profileResultChange(i, k, v) {
  if (!currentSurvey.profileResults || !currentSurvey.profileResults[i]) return;
  if (k === 'id') {
    const oldId = currentSurvey.profileResults[i].id;
    const newId = String(v || '').trim().toLowerCase().replace(/\s+/g, '_') || `p_${Date.now()}`;
    currentSurvey.profileResults[i].id = newId;
    (currentSurvey.questions || []).forEach(q => {
      if (Array.isArray(q.optionProfiles)) {
        q.optionProfiles = q.optionProfiles.map(id => id === oldId ? newId : id);
      }
      if (Array.isArray(q.quizOpts)) {
        q.quizOpts.forEach(o => { if (o.profileId === oldId) o.profileId = newId; });
      }
      if (Array.isArray(q.imageOpts)) {
        q.imageOpts.forEach(o => { if (o.profileId === oldId) o.profileId = newId; });
      }
    });
  } else {
    currentSurvey.profileResults[i][k] = v;
  }
  renderQuestions();
}

function profileResultDel(i) {
  if (!currentSurvey.profileResults) return;
  const removed = currentSurvey.profileResults.splice(i, 1)[0];
  if (removed?.id) {
    (currentSurvey.questions || []).forEach(q => {
      if (Array.isArray(q.optionProfiles)) {
        q.optionProfiles = q.optionProfiles.map(id => id === removed.id ? '' : id);
      }
      if (Array.isArray(q.quizOpts)) {
        q.quizOpts.forEach(o => { if (o.profileId === removed.id) o.profileId = ''; });
      }
      if (Array.isArray(q.imageOpts)) {
        q.imageOpts.forEach(o => { if (o.profileId === removed.id) o.profileId = ''; });
      }
    });
  }
  renderProfileResultsEditor();
  renderQuestions();
  updateSettingsPanel();
}

// ============================================================
// LIKERT EDITOR
// ============================================================
function renderLikertEditor(q) {
  const container = document.getElementById('likert-opts-list');
  if (!container) return;
  const opts = q.likertOpts || [];
  container.innerHTML = opts.map((o, i) => `
    <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
      <input class="opt-input" value="${escapeHtml(o)}" placeholder="Opción ${i+1}"
        onchange="likertOptChange(${i},this.value)" style="flex:1">
      <button class="btn-sm q-delete" onclick="likertOptDel(${i})"><i class="ti ti-trash"></i></button>
    </div>`).join('');
}
function addLikertOpt() { if(selectedQIdx===null)return; const q=currentSurvey.questions[selectedQIdx]; if(!q.likertOpts)q.likertOpts=[]; q.likertOpts.push('Nueva opción'); renderLikertEditor(q); renderQuestions(); }
function likertOptChange(i,v){ if(selectedQIdx===null)return; currentSurvey.questions[selectedQIdx].likertOpts[i]=v; renderQuestions(); }
function likertOptDel(i){ if(selectedQIdx===null)return; currentSurvey.questions[selectedQIdx].likertOpts.splice(i,1); renderLikertEditor(currentSurvey.questions[selectedQIdx]); renderQuestions(); }
window.addLikertOpt=addLikertOpt; window.likertOptChange=likertOptChange; window.likertOptDel=likertOptDel;

// ============================================================
// PROBABILIDAD EDITOR
// ============================================================
function renderProbEditor(q) {
  const container = document.getElementById('prob-opts-list');
  if (!container) return;
  const opts = q.probOpts || [];
  container.innerHTML = opts.map((o, i) => `
    <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
      <input class="opt-input" value="${escapeHtml(o)}" placeholder="Opción ${i+1}"
        onchange="probOptChange(${i},this.value)" style="flex:1">
      <button class="btn-sm q-delete" onclick="probOptDel(${i})"><i class="ti ti-trash"></i></button>
    </div>`).join('');
}
function addProbOpt() { if(selectedQIdx===null)return; const q=currentSurvey.questions[selectedQIdx]; if(!q.probOpts)q.probOpts=[]; q.probOpts.push('Nueva opción'); renderProbEditor(q); renderQuestions(); }
function probOptChange(i,v){ if(selectedQIdx===null)return; currentSurvey.questions[selectedQIdx].probOpts[i]=v; renderQuestions(); }
function probOptDel(i){ if(selectedQIdx===null)return; currentSurvey.questions[selectedQIdx].probOpts.splice(i,1); renderProbEditor(currentSurvey.questions[selectedQIdx]); renderQuestions(); }
window.addProbOpt=addProbOpt; window.probOptChange=probOptChange; window.probOptDel=probOptDel;

// ============================================================
// SAVE / PREVIEW
// ============================================================
async function saveSurvey() {
  if (!currentSurvey) return;
  const titleEl = document.getElementById('survey-title');
  currentSurvey.title = titleEl ? titleEl.value || 'Sin título' : (currentSurvey.title || 'Sin título');
  const descEl = document.getElementById('survey-desc');
  if (descEl) currentSurvey.description = descEl.value;
  const statusEl = document.getElementById('survey-status');
  if (statusEl) currentSurvey.status = statusEl.value;
  const catEl = document.getElementById('survey-category');
  if (catEl) currentSurvey.category = catEl.value || 'otros';
  const colorEl = document.getElementById('survey-color');
  if (colorEl) currentSurvey.color = colorEl.value || '#C86A08';
  const thanksEl = document.getElementById('survey-thanks');
  if (thanksEl) currentSurvey.thanks = thanksEl.value;
  const limitEl = document.getElementById('survey-response-limit');
  if (limitEl) currentSurvey.responseLimit = parseInt(limitEl.value) || 0;
  const timeLimitEl = document.getElementById('survey-time-limit');
  const timeLimitMin = timeLimitEl ? parseInt(timeLimitEl.value || '0', 10) : 0;
  currentSurvey.timeLimit = (timeLimitMin > 0 ? timeLimitMin * 60 : 0);
  const closeEl = document.getElementById('survey-close-date');
  if (closeEl) currentSurvey.closeDate = closeEl.value || '';
  const progToggle = document.getElementById('show-progress-toggle');
  if (progToggle) currentSurvey.showProgress = progToggle.classList.contains('on');
  const stepToggle = document.getElementById('step-mode-toggle');
  if (stepToggle) currentSurvey.stepMode = stepToggle.classList.contains('on');
  const allowToggle = document.getElementById('allow-edit-toggle');
  if (allowToggle) currentSurvey.allowEdit = allowToggle.classList.contains('on');
  const quizToggle = document.getElementById('is-quiz-toggle');
  if (quizToggle) currentSurvey.isQuiz = quizToggle.classList.contains('on');
  const profileToggle = document.getElementById('is-profile-test-toggle');
  if (profileToggle) currentSurvey.isProfileTest = profileToggle.classList.contains('on');
  const allowReviewToggle = document.getElementById('allow-review-toggle');
  if (allowReviewToggle) currentSurvey.allowReviewAnswers = allowReviewToggle.classList.contains('on');
  const visEl = document.getElementById('survey-visibility');
  if (visEl) currentSurvey.visibility = visEl.value || 'public';
  const reqToggle = document.getElementById('require-login-toggle');
  if (reqToggle) currentSurvey.requireLogin = reqToggle.classList.contains('on');

  if (currentSurvey.visibility === 'private_access') {
    currentSurvey.requireLogin = true;
    const rawRestricted = document.getElementById('survey-restricted-emails')?.value || '';
    currentSurvey.restrictedEmails = rawRestricted
      .split(/[\n,]/)
      .map(e => e.trim().toLowerCase())
      .filter(Boolean);
  }

  // Validate correct answers
  const invalidQs = (currentSurvey.questions || [])
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => {
      if (!q.hasCorrectAnswer) return false;
      if (q.type === 'matrix') {
        const correctObj = q.correctAnswers;
        if (!correctObj || typeof correctObj !== 'object' || Array.isArray(correctObj)) return true;
        const rows = q.matrixRows || [];
        return rows.some(r => !correctObj[r]);
      }
      return !q.correctAnswers || (Array.isArray(q.correctAnswers) && q.correctAnswers.length === 0);
    });

  if (invalidQs.length > 0) {
    const nums = invalidQs.map(({ i }) => `P${i + 1}`).join(', ');
    alert(`⚠️ Las siguientes preguntas tienen "Respuesta correcta" activada pero no tienen configurada su respuesta correcta: ${nums}\n\nConfigurá la respuesta correcta en cada una antes de guardar.`);
    selectQuestion(invalidQs[0].i);
    return;
  }

  // Validate condition rules (must only reference prior questions)
  const allQs = currentSurvey.questions || [];
  for (let i = 0; i < allQs.length; i++) {
    const q = allQs[i];
    const rules = Array.isArray(q.conditions) && q.conditions.length > 0 ? q.conditions : (q.condition?.questionId ? [q.condition] : []);
    const invalidRule = rules.find(r => {
      if (!r || !r.questionId) return false;
      const srcIdx = allQs.findIndex(x => x.id === r.questionId);
      return srcIdx >= i || srcIdx === -1;
    });
    if (invalidRule) {
      alert(`⚠️ La pregunta P${i + 1} tiene una condición que depende de una pregunta posterior o eliminada.\n\nPor favor ajustá sus reglas condicionales antes de guardar.`);
      selectQuestion(i);
      return;
    }
  }
  // Set owner if not already set
  if (!currentSurvey.ownerId) {
    const user = currentUser ? currentUser() : null;
    if (user) { currentSurvey.ownerId = user.uid; currentSurvey.ownerName = user.displayName || user.email; }
  }

  try {
    await saveSurveyItem(currentSurvey);
    try { localStorage.removeItem('oppros_builder_draft'); } catch(e) {}
    const bStatus = document.getElementById('builder-status');
    if (bStatus) bStatus.textContent = t('builder.saved');
  } catch(err) {
    console.error('[saveSurvey] Error:', err);
    alert('Ocurrió un error al guardar la encuesta: ' + (err.message || err));
  }
}

window.setSurveyColorPreset = function(hex) {
  if (!hex) return;
  const picker = document.getElementById('survey-color');
  const txt = document.getElementById('survey-color-hex');
  if (picker) picker.value = hex;
  if (txt) txt.value = hex;
  if (currentSurvey) currentSurvey.color = hex;
};

window.publishSurveyFromBuilder = async function() {
  const statusEl = document.getElementById('survey-status');
  if (statusEl) statusEl.value = 'active';
  await saveSurvey();
  alert(t('builder.publishedSuccess'));
  const user = currentUser ? currentUser() : null;
  if (user && window.renderProfileScreen) {
    window.renderProfileScreen(user.uid);
  }
};

async function previewSurvey() {
  await saveSurvey();
  takeSurvey(currentSurvey.id, currentSurvey.ownerId);
}
window._renderBuilder   = renderBuilder;
window.addQuestion      = addQuestion;
window.saveSurvey       = saveSurvey;
window.previewSurvey    = previewSurvey;
window.editSurvey       = editSurvey;
window.newSurvey        = newSurvey;
window.resetBuilderSurvey = resetBuilderSurvey;
// Pregunta — interacción en canvas
window.selectQuestion   = selectQuestion;
window.updateQuestion   = updateQuestion;
window.moveQ            = moveQ;
window.duplicateQ       = duplicateQ;
window.deleteQ          = deleteQ;
// Panel de settings
window.toggleRequired   = toggleRequired;
window.toggleAllowEdit  = toggleAllowEdit;
window.toggleStepMode   = toggleStepMode;
window.applySliderSettings  = applySliderSettings;
window.applyRatingSettings  = applyRatingSettings;
// Condicional
window.toggleCondition  = toggleCondition;
window.applyCondition   = applyCondition;
window.removeCondition  = removeCondition;
window.addConditionRule = addConditionRule;
window.removeConditionRule = removeConditionRule;
window.updateSettingsPanel = updateSettingsPanel;
// Matriz
window.addMatrixRow     = addMatrixRow;
window.addMatrixCol     = addMatrixCol;
window.matrixRowChange  = matrixRowChange;
window.matrixColChange  = matrixColChange;
window.matrixRowDel     = matrixRowDel;
window.matrixColDel     = matrixColDel;
window.applyMatrixSettings = applyMatrixSettings;
// Imagen
window.addImageOpt      = addImageOpt;
window.imageOptChange   = imageOptChange;
window.imageOptDel      = imageOptDel;
window.toggleImageMulti = toggleImageMulti;
window.applyImageSettings = applyImageSettings;
// Ranking
window.addRankingOpt    = addRankingOpt;
window.rankingOptChange = rankingOptChange;
window.rankingOptDel    = rankingOptDel;
window.applyRankingSettings = applyRankingSettings;
// Quiz pregunta
window.addQuizOpt       = addQuizOpt;
window.quizOptChange    = quizOptChange;
window.quizOptDel       = quizOptDel;
window.toggleQuizMulti  = toggleQuizMulti;
// Quiz global
window.toggleIsQuiz     = toggleIsQuiz;
window.addQuizResult    = addQuizResult;
window.quizResultChange = quizResultChange;
window.quizResultDel    = quizResultDel;
// Profile global
window.toggleIsProfileTest       = toggleIsProfileTest;
window.renderProfileResultsEditor= renderProfileResultsEditor;
window.addProfileResult          = addProfileResult;
window.profileResultChange       = profileResultChange;
window.profileResultDel          = profileResultDel;
window.choiceOptProfileChange    = choiceOptProfileChange;
window.toggleHasCorrectAnswer = toggleHasCorrectAnswer;
window.toggleCorrectOption    = toggleCorrectOption;
window.setCorrectAnswersText  = setCorrectAnswersText;
window.setCorrectAnswersNumber= setCorrectAnswersNumber;
window.setCorrectMatrixCol    = setCorrectMatrixCol;
window.moveCorrectRankingItem = moveCorrectRankingItem;
window.setQuestionPoints      = setQuestionPoints;
// Choice options (single/multi/dropdown)
window.addChoiceOpt    = addChoiceOpt;
window.choiceOptChange = choiceOptChange;
window.choiceOptDel    = choiceOptDel;
// Visibility hint
window.updateVisibilityHint = function(val) {
  const hint = document.getElementById('visibility-hint');
  if (hint) {
    const hints = {
      public: t('privacy.publicDesc'),
      private_link: t('privacy.linkDesc'),
      private_access: t('privacy.accessDesc')
    };
    hint.textContent = hints[val] || '';
  }
  const group = document.getElementById('restricted-emails-group');
  if (group) group.style.display = (val === 'private_access') ? 'block' : 'none';
};

