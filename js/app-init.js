// ============================================================
// app-init.js — Initializes the social home on load
// ============================================================
import { disableDevTools } from './disable-devtools.js';
import { renderHomeScreen } from './feed.js?v=2.3';
import { renderNavUser, openUserLogin, closeUserLogin, doUserLogin, doUserLogout, renderProfileScreen, applyGlobalThemeConfig, getLastRenderedProfileUid } from './profile.js';
import { onUserChange, currentUser, fetchGlobalThemeFromDb, fetchHeroSurveyConfigFromDb, fetchPlatformSurveyCount, waitForAuth, isAdmin } from './firebase-config.js';
import { invalidateAllCache, getSurveyById, getPublicSurveys, addResponse, uid } from './data.js';
import { renderAnalysisScreen } from './analysis.js';
import { renderSearchScreen } from './search.js';
import { updateDOMTranslations, toggleLanguage, t } from './i18n.js?v=3';
window.toggleLanguage = toggleLanguage;

// ============================================================
// GLOBAL THEME — Aplicar tema del admin a todos los usuarios
// Se lee desde Firestore al arrancar. El localStorage actúa
// como caché rápida para evitar flash de colores por defecto.
// ============================================================
(async function applyGlobalThemeOnLoad() {
  // 1. Aplica inmediatamente desde localStorage (sin flash)
  try {
    const cached = localStorage.getItem('oppros_admin_theme');
    if (cached) applyGlobalThemeConfig(JSON.parse(cached));
  } catch (e) {}

  // 2. Luego sincroniza desde Firestore (fuente de verdad global)
  try {
    const firestoreTheme = await fetchGlobalThemeFromDb();
    if (firestoreTheme) {
      localStorage.setItem('oppros_admin_theme', JSON.stringify(firestoreTheme));
      applyGlobalThemeConfig(firestoreTheme);
    } else {
      // El admin reseteó el tema: limpiar caché local también
      localStorage.removeItem('oppros_admin_theme');
    }
  } catch (e) {
    console.warn('[theme] No se pudo leer tema global, se usa caché local si existe:', e);
  }
})();

// ============================================================
// SECURITY — Deshabilitar DevTools en producción
// ============================================================
disableDevTools();

// ============================================================
// BUG 3 FIX — Guard contra recursión infinita / re-entradas
// ============================================================
let _renderingHome = false;
function safeRenderHomeScreen() {
  if (_renderingHome) return;
  _renderingHome = true;
  Promise.resolve(renderHomeScreen()).finally(() => {
    _renderingHome = false;
    initHeroSurvey();
  });
}

// ============================================================
// F2 — Hero buttons: mostrar/ocultar según estado de auth
// ============================================================
function updateHeroButtons(user) {
  const heroGuest  = document.getElementById('hero-guest-btns');
  const heroLogged = document.getElementById('hero-logged-btns');
  if (heroGuest && heroLogged) {
    if (user) {
      heroGuest.style.display  = 'none';
      heroLogged.style.display = 'flex';
    } else {
      heroGuest.style.display  = 'flex';
      heroLogged.style.display = 'none';
    }
  }
  initHeroSurvey();
}

let _cachedPlatformSurveyCount = null;
export async function updateHeroSurveyCount(forceFetch = false) {
  const el = document.getElementById('hero-real-stat');
  if (!el) return;
  try {
    if (forceFetch || _cachedPlatformSurveyCount === null) {
      const count = await fetchPlatformSurveyCount();
      if (typeof count === 'number' && !Number.isNaN(count)) {
        _cachedPlatformSurveyCount = count;
      }
    }
    if (typeof _cachedPlatformSurveyCount === 'number') {
      const key = _cachedPlatformSurveyCount === 1 ? 'hero.statCreatedOne' : 'hero.statCreatedMany';
      el.textContent = t(key, { count: _cachedPlatformSurveyCount.toLocaleString() });
    }
  } catch (e) {
    console.warn('[hero] No se pudo obtener el contador de encuestas:', e);
  }
}
window.updateHeroSurveyCount = updateHeroSurveyCount;

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ============================================================
// HERO SURVEY EMBEDDED — Carga y renderizado de la encuesta viva
// ============================================================
let _currentHeroSurvey = null;

export async function initHeroSurvey(forceRefresh = false) {
  const container = document.getElementById('hero-embed-container');
  if (!container) return;

  // 1. Obtener la configuración (caché local inmediato + sync con servidor)
  let heroConfig = null;
  try {
    const cached = localStorage.getItem('oppros_hero_survey_config');
    if (cached) heroConfig = JSON.parse(cached);
  } catch (e) {}

  if (!heroConfig || forceRefresh) {
    try {
      const serverConfig = await fetchHeroSurveyConfigFromDb();
      if (serverConfig) {
        heroConfig = serverConfig;
        localStorage.setItem('oppros_hero_survey_config', JSON.stringify(serverConfig));
      }
    } catch (e) {
      console.warn('[hero] No se pudo leer config de Firestore:', e);
    }
  }

  // 2. Determinar el survey ID con rotación activa entre visitas
  const user = currentUser ? currentUser() : null;
  let targetSurveyId = null;

  let pool = [];
  if (heroConfig && Array.isArray(heroConfig.pool) && heroConfig.pool.length > 0) {
    pool = heroConfig.pool;
  } else if (heroConfig && user && Array.isArray(heroConfig.poolLogged) && heroConfig.poolLogged.length > 0) {
    pool = heroConfig.poolLogged;
  } else if (heroConfig && !user && Array.isArray(heroConfig.poolGuest) && heroConfig.poolGuest.length > 0) {
    pool = heroConfig.poolGuest;
  }

  if (heroConfig && heroConfig.mode === 'single') {
    // Modo fijo: se usa la primera de la lista definida por el admin
    targetSurveyId = pool[0] || (user ? (heroConfig.loggedSurveyId || heroConfig.guestSurveyId) : heroConfig.guestSurveyId);
  } else if (pool.length > 0) {
    // Modo rotativo: rota entre las encuestas definidas por el admin en la lista
    if (pool.length === 1) {
      targetSurveyId = pool[0];
    } else {
      let lastSeen = null;
      try { lastSeen = sessionStorage.getItem('oppros_hero_last_seen_id'); } catch (_) {}
      const candidates = pool.filter(id => id && id !== lastSeen);
      const poolToPick = candidates.length > 0 ? candidates : pool;
      const randIdx = Math.floor(Math.random() * poolToPick.length);
      targetSurveyId = poolToPick[randIdx];
      try { sessionStorage.setItem('oppros_hero_last_seen_id', targetSurveyId); } catch (_) {}
    }
  } else if (heroConfig) {
    targetSurveyId = user ? (heroConfig.loggedSurveyId || heroConfig.guestSurveyId) : heroConfig.guestSurveyId;
  }

  // 3. Cargar la encuesta seleccionada
  let survey = null;
  if (targetSurveyId) {
    try {
      survey = await getSurveyById(targetSurveyId);
    } catch (e) {
      console.warn('[hero] Error al cargar encuesta objetivo:', e);
    }
  }

  // Si falló o no tiene preguntas, intentar con los demás IDs del pool
  if ((!survey || !survey.questions || !survey.questions.length) && pool.length > 1) {
    for (const altId of pool) {
      if (altId === targetSurveyId) continue;
      try {
        const altSurvey = await getSurveyById(altId);
        if (altSurvey && altSurvey.questions && altSurvey.questions.length) {
          survey = altSurvey;
          targetSurveyId = altId;
          break;
        }
      } catch (_) {}
    }
  }

  // Fallback seguro: primera encuesta pública disponible
  if (!survey || !survey.questions || !survey.questions.length) {
    try {
      const publicSurveys = await getPublicSurveys(5);
      if (publicSurveys && publicSurveys.length > 0) {
        survey = publicSurveys.find(s => s.questions && s.questions.length > 0);
      }
    } catch (_) {}
  }

  if (survey && survey.questions && survey.questions.length) {
    _currentHeroSurvey = survey;
    _heroSurveyStep = 0;
    _heroSurveyAnswers = {};
    _heroSurveyStartTime = Date.now();
    _heroSurveySubmitting = false;
    _heroSurveySubmitted = false;
    _heroSurveyResult = null;
    renderHeroActiveQuestion();
  } else {
    const container = document.getElementById('hero-embed-container');
    if (container) {
      container.innerHTML = `
        <div class="survey-mockup" id="hero-survey-card" style="text-align:center;padding:36px 20px">
          <div style="font-size:32px;margin-bottom:12px;color:var(--text3)"><i class="ti ti-notes"></i></div>
          <div class="mockup-title" style="font-size:16px;margin-bottom:6px">No hay encuestas públicas activas</div>
          <div style="font-size:12px;color:var(--text3);margin-bottom:18px">¡Sé el primero en crear una y compartirla con el mundo!</div>
          <button class="mockup-next" onclick="requireLoginThenCreate()" style="font-size:12.5px;padding:8px 16px;margin:0 auto">
            <i class="ti ti-plus"></i> Crear encuesta
          </button>
        </div>
      `;
    }
  }
}

let _heroSurveyStep = 0;
let _heroSurveyAnswers = {};
let _heroSurveyStartTime = null;
let _heroSurveySubmitting = false;
let _heroSurveySubmitted = false;
let _heroSurveyResult = null;
let _heroAutoAdvanceTimer = null;

function renderHeroActiveQuestion() {
  const container = document.getElementById('hero-embed-container');
  if (!container || !_currentHeroSurvey) return;

  if (_heroSurveySubmitted) {
    renderHeroCompletedState();
    return;
  }

  const survey = _currentHeroSurvey;
  const questions = survey.questions || [];
  const totalQ = questions.length;
  if (!totalQ) return;

  if (_heroSurveyStep >= totalQ) _heroSurveyStep = totalQ - 1;
  if (_heroSurveyStep < 0) _heroSurveyStep = 0;

  const q = questions[_heroSurveyStep] || {};
  const isQuiz = !!survey.isQuiz;
  const qType = q.type || 'single';
  const color = survey.color || '#C86A08';
  const isLast = _heroSurveyStep === totalQ - 1;
  const currentAns = _heroSurveyAnswers[q.id];

  const getOptLabel = (opt, idx) => {
    if (typeof opt === 'object' && opt !== null) {
      return opt.label || opt.text || opt.title || `Opción ${idx + 1}`;
    }
    return String(opt || `Opción ${idx + 1}`);
  };

  let optionsHtml = '';
  if (['single', 'dropdown', 'choice'].includes(qType)) {
    const rawOpts = (q.options && q.options.length) ? q.options : (q.quizOpts || ['Opción 1', 'Opción 2']);
    optionsHtml = rawOpts.slice(0, 6).map((opt, i) => {
      const lbl = getOptLabel(opt, i);
      const isSel = currentAns === lbl;
      return `
        <div class="mockup-option ${isSel ? 'selected' : ''}" onclick="selectHeroAnswer(this, '${escapeHtml(lbl)}', false)">
          <div class="mockup-radio"></div>
          <span>${escapeHtml(lbl)}</span>
        </div>
      `;
    }).join('');
  } else if (qType === 'multi') {
    const rawOpts = (q.options && q.options.length) ? q.options : ['Opción 1', 'Opción 2'];
    const selectedArr = Array.isArray(currentAns) ? currentAns : [];
    optionsHtml = rawOpts.slice(0, 6).map((opt, i) => {
      const lbl = getOptLabel(opt, i);
      const isSel = selectedArr.includes(lbl);
      return `
        <div class="mockup-option ${isSel ? 'selected' : ''}" onclick="toggleHeroMultiAnswer(this, '${escapeHtml(lbl)}')">
          <div class="mockup-radio" style="border-radius:4px"></div>
          <span>${escapeHtml(lbl)}</span>
        </div>
      `;
    }).join('');
  } else if (qType === 'quiz') {
    const qOpts = (q.quizOpts && q.quizOpts.length) ? q.quizOpts : (q.options || [{ label: 'Opción 1' }, { label: 'Opción 2' }]);
    optionsHtml = qOpts.slice(0, 6).map((opt, i) => {
      const lbl = getOptLabel(opt, i);
      const isSel = currentAns === lbl;
      return `
        <div class="mockup-option ${isSel ? 'selected' : ''}" onclick="selectHeroAnswer(this, '${escapeHtml(lbl)}', ${Number(opt?.points) > 0})">
          <div class="mockup-radio"></div>
          <span>${escapeHtml(lbl)}</span>
        </div>
      `;
    }).join('');
  } else if (qType === 'yes_no') {
    const isSi = currentAns === 'Sí';
    const isNo = currentAns === 'No';
    optionsHtml = `
      <div class="mockup-option ${isSi ? 'selected' : ''}" onclick="selectHeroAnswer(this, 'Sí', false)">
        <div class="mockup-radio"></div>
        <span>Sí</span>
      </div>
      <div class="mockup-option ${isNo ? 'selected' : ''}" onclick="selectHeroAnswer(this, 'No', false)">
        <div class="mockup-radio"></div>
        <span>No</span>
      </div>
    `;
  } else if (qType === 'likert') {
    const lopts = (q.likertOpts && q.likertOpts.length) ? q.likertOpts : ['Muy de acuerdo', 'De acuerdo', 'Neutral', 'En desacuerdo', 'Muy en desacuerdo'];
    optionsHtml = `
      <div style="display:flex;flex-direction:column;gap:6px;padding:4px 0">
        ${lopts.map((opt) => {
          const isSel = currentAns === opt;
          return `
            <div class="mockup-option ${isSel ? 'selected' : ''}" onclick="selectHeroAnswer(this, '${escapeHtml(opt)}', false)">
              <div class="mockup-radio"></div>
              <span>${escapeHtml(opt)}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (qType === 'probabilidad') {
    const popts = (q.probOpts && q.probOpts.length) ? q.probOpts : ['Sí', 'Probablemente sí', 'Probablemente no', 'No'];
    optionsHtml = `
      <div style="display:flex;flex-direction:column;gap:6px;padding:4px 0">
        ${popts.map((opt) => {
          const isSel = currentAns === opt;
          return `
            <div class="mockup-option ${isSel ? 'selected' : ''}" onclick="selectHeroAnswer(this, '${escapeHtml(opt)}', false)">
              <div class="mockup-radio"></div>
              <span>${escapeHtml(opt)}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (qType === 'rating') {
    const stars = q.stars || q.maxStars || 5;
    const currentVal = Number(currentAns) || 0;
    optionsHtml = `
      <div style="display:flex;gap:10px;justify-content:center;padding:12px 0" id="hero-rating-stars">
        ${Array.from({ length: stars }).map((_, i) => {
          const sVal = i + 1;
          const isFilled = sVal <= currentVal;
          return `
            <i class="ti ${isFilled ? 'ti-star-filled' : 'ti-star'}" style="font-size:28px;color:${isFilled ? '#F59E0B' : 'var(--border2)'};cursor:pointer;transition:all .15s" onclick="setHeroRatingAnswer(${sVal})" onmouseover="highlightHeroRating(${sVal})" onmouseleave="highlightHeroRating(${currentVal})"></i>
          `;
        }).join('')}
      </div>
    `;
  } else if (qType === 'nps') {
    optionsHtml = `
      <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap;padding:8px 0" id="hero-nps-options">
        ${Array.from({ length: 11 }).map((_, i) => {
          const isSel = currentAns === i;
          return `
            <button type="button" class="mockup-nps-btn" onclick="setHeroNpsAnswer(${i})" style="width:28px;height:30px;border:1px solid ${isSel ? color : 'var(--border)'};border-radius:6px;background:${isSel ? color : 'var(--surface)'};font-weight:700;font-size:11.5px;color:${isSel ? '#fff' : 'var(--text)'};cursor:pointer;transition:all .15s">${i}</button>
          `;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text3);padding:0 4px">
        <span>Nada probable (0)</span>
        <span>Muy probable (10)</span>
      </div>
    `;
  } else if (qType === 'opinion_scale') {
    const minS = q.minScale ?? 1;
    const maxS = q.maxScale ?? 5;
    const count = Math.max(2, Math.min(10, maxS - minS + 1));
    optionsHtml = `
      <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;padding:8px 0" id="hero-scale-options">
        ${Array.from({ length: count }).map((_, i) => {
          const val = minS + i;
          const isSel = currentAns === val;
          return `<button type="button" class="mockup-nps-btn" onclick="setHeroNpsAnswer(${val})" style="min-width:32px;height:32px;padding:0 8px;border:1px solid ${isSel ? color : 'var(--border)'};border-radius:6px;background:${isSel ? color : 'var(--surface)'};font-weight:700;font-size:12px;color:${isSel ? '#fff' : 'var(--text)'};cursor:pointer;transition:all .15s">${val}</button>`;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text3);padding:0 4px">
        <span>${escapeHtml(q.scaleLabels?.[0] || 'Bajo')}</span>
        <span>${escapeHtml(q.scaleLabels?.[1] || 'Alto')}</span>
      </div>
    `;
  } else if (qType === 'slider') {
    const min = q.min ?? q.sliderMin ?? 0;
    const max = q.max ?? q.sliderMax ?? 100;
    const step = q.step ?? q.sliderStep ?? 1;
    const mid = currentAns !== undefined ? currentAns : Math.round((min + max) / 2);
    optionsHtml = `
      <div style="padding:10px 4px 6px">
        <input type="range" min="${min}" max="${max}" step="${step}" value="${mid}" style="width:100%;accent-color:${color};cursor:pointer" oninput="setHeroSliderAnswer(this.value)">
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text3);margin-top:6px">
          <span>${min}</span>
          <span style="font-weight:700;color:var(--text);font-size:14px" id="hero-slider-val">${mid}</span>
          <span>${max}</span>
        </div>
      </div>
    `;
  } else if (['text', 'textarea'].includes(qType)) {
    const val = currentAns || '';
    optionsHtml = `
      <div style="padding:6px 0">
        <input type="text" id="hero-active-input" class="form-input" value="${escapeHtml(val)}" placeholder="${escapeHtml(q.placeholder || 'Escribí tu respuesta acá...')}" style="width:100%;font-size:13px;padding:9px 12px;border-radius:8px" oninput="setHeroTextAnswer(this.value)">
      </div>
    `;
  } else if (qType === 'email') {
    const val = currentAns || '';
    optionsHtml = `
      <div style="padding:6px 0;position:relative">
        <input type="email" id="hero-active-input" class="form-input" value="${escapeHtml(val)}" placeholder="${escapeHtml(q.placeholder || 'tu@email.com')}" style="width:100%;font-size:13px;padding:9px 12px 9px 36px;border-radius:8px" oninput="setHeroTextAnswer(this.value)">
        <i class="ti ti-mail" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--text3);font-size:15px"></i>
      </div>
    `;
  } else if (qType === 'number') {
    const val = currentAns !== undefined ? currentAns : '';
    optionsHtml = `
      <div style="padding:6px 0">
        <input type="number" id="hero-active-input" class="form-input" value="${escapeHtml(String(val))}" placeholder="${escapeHtml(q.placeholder || 'Ingresá un número...')}" style="width:100%;font-size:13px;padding:9px 12px;border-radius:8px" oninput="setHeroTextAnswer(this.value)">
      </div>
    `;
  } else if (qType === 'date') {
    const val = currentAns || '';
    optionsHtml = `
      <div style="padding:6px 0">
        <input type="date" id="hero-active-input" class="form-input" value="${escapeHtml(val)}" style="width:100%;font-size:13px;padding:9px 12px;border-radius:8px" onchange="setHeroTextAnswer(this.value)">
      </div>
    `;
  } else if (qType === 'time') {
    const val = currentAns || '';
    optionsHtml = `
      <div style="padding:6px 0">
        <input type="time" id="hero-active-input" class="form-input" value="${escapeHtml(val)}" style="width:100%;font-size:13px;padding:9px 12px;border-radius:8px" onchange="setHeroTextAnswer(this.value)">
      </div>
    `;
  } else if (qType === 'image_choice') {
    const imgOpts = (q.imageOpts && q.imageOpts.length) ? q.imageOpts : [{ label: 'Opción A' }, { label: 'Opción B' }];
    optionsHtml = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(95px, 1fr));gap:8px;padding:4px 0">
        ${imgOpts.slice(0, 4).map((opt, i) => {
          const lbl = getOptLabel(opt, i);
          const isSel = currentAns === lbl;
          return `
            <div class="mockup-option ${isSel ? 'selected' : ''}" onclick="selectHeroAnswer(this, '${escapeHtml(lbl)}', false)" style="display:flex;flex-direction:column;align-items:center;padding:8px;text-align:center;gap:6px">
              ${opt.imageUrl
                ? `<img src="${opt.imageUrl}" alt="" style="width:100%;height:56px;object-fit:cover;border-radius:6px">`
                : `<div style="height:56px;width:100%;background:var(--surface2);display:flex;align-items:center;justify-content:center;border-radius:6px;color:var(--text3)"><i class="ti ti-photo" style="font-size:22px"></i></div>`
              }
              <span style="font-size:11.5px;font-weight:600;line-height:1.2">${escapeHtml(lbl)}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (qType === 'matrix') {
    const rows = (q.matrixRows && q.matrixRows.length) ? q.matrixRows.slice(0, 3) : ['Aspecto 1', 'Aspecto 2'];
    const cols = (q.matrixCols && q.matrixCols.length) ? q.matrixCols.slice(0, 3) : ['Bajo', 'Medio', 'Alto'];
    const matAns = (typeof currentAns === 'object' && currentAns !== null) ? currentAns : {};
    optionsHtml = `
      <div style="padding:4px 0;overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:11.5px">
          <thead>
            <tr>
              <th style="padding:6px 4px;text-align:left;color:var(--text2)"></th>
              ${cols.map(c => `<th style="padding:6px 4px;text-align:center;font-weight:600;color:var(--text2)">${escapeHtml(c)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${rows.map((r, ri) => `
              <tr style="border-top:1px solid var(--border)">
                <td style="padding:6px 4px;font-weight:500;color:var(--text)">${escapeHtml(r)}</td>
                ${cols.map((c) => {
                  const isChecked = matAns[r] === c;
                  return `
                    <td style="padding:6px 4px;text-align:center">
                      <input type="radio" name="hero-mat-radio-${ri}" ${isChecked ? 'checked' : ''} style="accent-color:${color};cursor:pointer" onchange="setHeroMatrixAnswer('${escapeHtml(r)}', '${escapeHtml(c)}')">
                    </td>
                  `;
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } else if (qType === 'ranking') {
    const rankItems = Array.isArray(currentAns) ? currentAns : ((q.rankingItems && q.rankingItems.length) ? [...q.rankingItems.slice(0, 4)] : ['Elemento 1', 'Elemento 2', 'Elemento 3']);
    _heroSurveyAnswers[q.id] = rankItems;
    optionsHtml = `
      <div style="display:flex;flex-direction:column;gap:6px;padding:4px 0" id="hero-ranking-list">
        ${rankItems.map((item, i) => `
          <div class="mockup-option" style="display:flex;align-items:center;gap:8px;padding:8px 10px;justify-content:space-between">
            <div style="display:flex;align-items:center;gap:8px">
              <span style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:${color};color:#fff;font-size:11px;font-weight:700">${i + 1}</span>
              <span style="font-size:12.5px;font-weight:500">${escapeHtml(item)}</span>
            </div>
            <div style="display:flex;gap:5px">
              <button type="button" onclick="moveHeroRankingItem(${i}, -1)" style="border:1px solid var(--border2);background:var(--surface2);color:var(--text);border-radius:5px;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;transition:all .15s;${i === 0 ? 'opacity:0.25;pointer-events:none' : ''}" title="Subir">
                <i class="ti ti-chevron-up" style="color:var(--text);font-size:15px"></i>
              </button>
              <button type="button" onclick="moveHeroRankingItem(${i}, 1)" style="border:1px solid var(--border2);background:var(--surface2);color:var(--text);border-radius:5px;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;transition:all .15s;${i === rankItems.length - 1 ? 'opacity:0.25;pointer-events:none' : ''}" title="Bajar">
                <i class="ti ti-chevron-down" style="color:var(--text);font-size:15px"></i>
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  } else {
    const fallbackOpts = (q.options && q.options.length) ? q.options : ['Opción A', 'Opción B'];
    optionsHtml = fallbackOpts.slice(0, 4).map((opt, i) => {
      const lbl = getOptLabel(opt, i);
      const isSel = currentAns === lbl;
      return `
        <div class="mockup-option ${isSel ? 'selected' : ''}" onclick="selectHeroAnswer(this, '${escapeHtml(lbl)}', false)">
          <div class="mockup-radio"></div>
          <span>${escapeHtml(lbl)}</span>
        </div>
      `;
    }).join('');
  }

  const pct = Math.round(((_heroSurveyStep + 1) / totalQ) * 100);

  container.innerHTML = `
    <div class="survey-mockup" id="hero-survey-card" style="border-top:3px solid ${color}">
      <div class="mockup-title" id="hero-survey-title">${escapeHtml(survey.title)}</div>
      <div class="mockup-desc" id="hero-survey-desc">${escapeHtml(survey.description || 'Respondé directamente desde acá')}</div>

      <div style="width:100%;height:3px;background:var(--surface2);border-radius:2px;margin:0 0 14px;overflow:hidden">
        <div style="width:${pct}%;height:100%;background:${color};transition:width .25s ease"></div>
      </div>

      <div class="mockup-q-label" id="hero-survey-q-label">Pregunta ${(_heroSurveyStep + 1).toString().padStart(2, '0')} / ${totalQ.toString().padStart(2, '0')}</div>
      <div class="mockup-q-text" id="hero-survey-q-text">${escapeHtml(q.text || 'Sin título de pregunta')}${q.required ? ' <span style="color:#ef4444">*</span>' : ''}</div>
      ${q.description ? `<div style="font-size:12px;color:var(--text3);margin:-8px 0 12px">${escapeHtml(q.description)}</div>` : ''}

      <div class="mockup-options" id="hero-survey-options">
        ${optionsHtml}
      </div>
      <div id="hero-survey-warn" style="display:none;color:#ef4444;font-size:12px;font-weight:600;margin-top:6px"></div>

      <div class="mockup-nav">
        <div style="display:flex;align-items:center;gap:8px">
          ${_heroSurveyStep > 0 ? `
            <button type="button" class="mockup-prev" onclick="heroSurveyPrev()" style="border:1px solid var(--border);background:transparent;color:var(--text2);padding:6px 12px;border-radius:var(--radius);font-size:12px;font-weight:600;cursor:pointer">
              <i class="ti ti-chevron-left"></i> Anterior
            </button>
          ` : `
            <span class="mockup-progress" id="hero-survey-progress">${_heroSurveyStep + 1} de ${totalQ}</span>
          `}
        </div>

        <div style="display:flex;align-items:center;gap:8px">
          ${!isLast ? `
            <button class="mockup-next" id="hero-survey-action-btn" onclick="heroSurveyNext()" style="background:${color}">
              Siguiente <i class="ti ti-arrow-right"></i> <kbd style="font-size:10px;opacity:0.8;background:rgba(255,255,255,0.22);padding:1px 5px;border-radius:3px;font-family:monospace">↵</kbd>
            </button>
          ` : `
            <button class="mockup-next" id="hero-survey-action-btn" onclick="heroSurveySubmit()" style="background:${color}">
              <i class="ti ti-send"></i> Enviar <kbd style="font-size:10px;opacity:0.8;background:rgba(255,255,255,0.22);padding:1px 5px;border-radius:3px;font-family:monospace">↵</kbd>
            </button>
          `}
        </div>
      </div>
    </div>
  `;
}

function renderHeroCompletedState() {
  const container = document.getElementById('hero-embed-container');
  if (!container || !_currentHeroSurvey) return;

  const survey = _currentHeroSurvey;
  const isQuiz = !!survey.isQuiz;
  const color = survey.color || '#C86A08';
  const res = _heroSurveyResult || {};

  container.innerHTML = `
    <div class="survey-mockup" id="hero-survey-card" style="border-top:3px solid ${color};text-align:center;padding:34px 22px">
      <div style="width:60px;height:60px;border-radius:50%;background:${color}18;color:${color};display:flex;align-items:center;justify-content:center;margin:0 auto 16px;font-size:30px">
        <i class="ti ${isQuiz ? 'ti-trophy' : 'ti-circle-check'}"></i>
      </div>

      <div class="mockup-title" style="font-size:20px;margin-bottom:8px">
        ${isQuiz ? '¡Test completado con éxito!' : '¡Gracias por responder!'}
      </div>

      ${isQuiz ? `
        <div style="font-size:26px;font-weight:800;color:${color};margin:12px 0 6px">
          ${res.score ?? 0} / ${res.maxScore ?? 0} pts
        </div>
        <p style="font-size:13px;color:var(--text2);margin-bottom:20px">
          Tus respuestas fueron evaluadas en vivo directamente desde la portada.
        </p>
      ` : `
        <p style="font-size:13px;color:var(--text2);margin-bottom:20px">
          Tus respuestas fueron guardadas y registradas correctamente sin salir de la portada.
        </p>
      `}

      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
        <button class="mockup-next" onclick="restartHeroSurvey()" style="background:${color};font-size:12.5px;padding:8px 14px">
          <i class="ti ti-reload"></i> Responder otra vez
        </button>
        <button class="mockup-prev" onclick="openHeroSurveyFull()" style="border:1px solid var(--border);background:transparent;color:var(--text2);padding:8px 14px;border-radius:var(--radius);font-size:12.5px;font-weight:600;cursor:pointer">
          Ver en pantalla completa <i class="ti ti-arrow-right"></i>
        </button>
      </div>
    </div>
  `;
}

// ----------------------------------------------------------------
// Hero Survey Input Handlers
// ----------------------------------------------------------------
window.selectHeroAnswer = function(el, label, isCorrect) {
  if (!_currentHeroSurvey) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];
  if (!q) return;

  _heroSurveyAnswers[q.id] = label;

  const container = document.getElementById('hero-survey-options');
  if (container) {
    container.querySelectorAll('.mockup-option').forEach(o => o.classList.remove('selected'));
  }
  if (el) el.classList.add('selected');

  clearTimeout(_heroAutoAdvanceTimer);
  const totalQ = _currentHeroSurvey.questions.length;
  if (_heroSurveyStep < totalQ - 1) {
    _heroAutoAdvanceTimer = setTimeout(() => {
      window.heroSurveyNext();
    }, 280);
  }
};

window.toggleHeroMultiAnswer = function(el, label) {
  if (!_currentHeroSurvey) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];
  if (!q) return;

  let current = _heroSurveyAnswers[q.id];
  if (!Array.isArray(current)) current = [];

  const idx = current.indexOf(label);
  if (idx >= 0) {
    current.splice(idx, 1);
    if (el) el.classList.remove('selected');
  } else {
    current.push(label);
    if (el) el.classList.add('selected');
  }
  _heroSurveyAnswers[q.id] = current;
};

window.setHeroRatingAnswer = function(val) {
  if (!_currentHeroSurvey) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];
  if (!q) return;

  _heroSurveyAnswers[q.id] = Number(val);
  const starsWrap = document.getElementById('hero-rating-stars');
  if (starsWrap) {
    starsWrap.querySelectorAll('i').forEach((s, idx) => {
      if (idx < val) {
        s.className = 'ti ti-star-filled';
        s.style.color = '#F59E0B';
      } else {
        s.className = 'ti ti-star';
        s.style.color = 'var(--border2)';
      }
    });
  }

  clearTimeout(_heroAutoAdvanceTimer);
  const totalQ = _currentHeroSurvey.questions.length;
  if (_heroSurveyStep < totalQ - 1) {
    _heroAutoAdvanceTimer = setTimeout(() => {
      window.heroSurveyNext();
    }, 280);
  }
};

window.setHeroNpsAnswer = function(val) {
  if (!_currentHeroSurvey) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];
  if (!q) return;

  _heroSurveyAnswers[q.id] = Number(val);
  const container = document.getElementById('hero-nps-options') || document.getElementById('hero-scale-options');
  if (container) {
    const color = _currentHeroSurvey.color || '#C86A08';
    container.querySelectorAll('.mockup-nps-btn').forEach(b => {
      b.style.background = 'var(--surface)';
      b.style.color = 'var(--text)';
      b.style.borderColor = 'var(--border)';
    });
  }

  clearTimeout(_heroAutoAdvanceTimer);
  const totalQ = _currentHeroSurvey.questions.length;
  if (_heroSurveyStep < totalQ - 1) {
    _heroAutoAdvanceTimer = setTimeout(() => {
      window.heroSurveyNext();
    }, 280);
  }
};

window.setHeroSliderAnswer = function(val) {
  if (!_currentHeroSurvey) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];
  if (!q) return;

  _heroSurveyAnswers[q.id] = Number(val);
  const span = document.getElementById('hero-slider-val');
  if (span) span.textContent = val;
};

window.setHeroTextAnswer = function(val) {
  if (!_currentHeroSurvey) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];
  if (!q) return;
  _heroSurveyAnswers[q.id] = val;
};

window.setHeroMatrixAnswer = function(row, col) {
  if (!_currentHeroSurvey) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];
  if (!q) return;

  if (typeof _heroSurveyAnswers[q.id] !== 'object' || _heroSurveyAnswers[q.id] === null || Array.isArray(_heroSurveyAnswers[q.id])) {
    _heroSurveyAnswers[q.id] = {};
  }
  _heroSurveyAnswers[q.id][row] = col;
};

window.moveHeroRankingItem = function(fromIdx, dir) {
  if (!_currentHeroSurvey) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];
  if (!q) return;

  const items = _heroSurveyAnswers[q.id];
  if (!Array.isArray(items)) return;

  const targetIdx = fromIdx + dir;
  if (targetIdx < 0 || targetIdx >= items.length) return;

  const temp = items[fromIdx];
  items[fromIdx] = items[targetIdx];
  items[targetIdx] = temp;

  _heroSurveyAnswers[q.id] = items;
  renderHeroActiveQuestion();
};

window.highlightHeroRating = function(val) {
  const starsWrap = document.getElementById('hero-rating-stars');
  if (!starsWrap) return;
  const stars = starsWrap.querySelectorAll('i');
  stars.forEach((s, idx) => {
    s.style.transform = idx < val ? 'scale(1.15)' : 'scale(1)';
  });
};

// ----------------------------------------------------------------
// Hero Survey Step & Submit Actions
// ----------------------------------------------------------------
window.heroSurveyPrev = function() {
  clearTimeout(_heroAutoAdvanceTimer);
  if (_heroSurveyStep > 0) {
    _heroSurveyStep--;
    renderHeroActiveQuestion();
  }
};

window.heroSurveyNext = function() {
  clearTimeout(_heroAutoAdvanceTimer);
  if (!_currentHeroSurvey) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];
  if (!q) return;

  // Validar requerido
  const ans = _heroSurveyAnswers[q.id];
  const isEmpty = ans === undefined || ans === null || ans === '' || (Array.isArray(ans) && !ans.length);
  if (q.required && isEmpty) {
    const warnEl = document.getElementById('hero-survey-warn');
    if (warnEl) {
      warnEl.textContent = 'Esta pregunta es obligatoria para continuar.';
      warnEl.style.display = 'block';
    }
    const card = document.getElementById('hero-survey-card');
    if (card) {
      card.style.borderColor = '#ef4444';
      setTimeout(() => { card.style.borderColor = ''; }, 2000);
    }
    return;
  }

  const totalQ = _currentHeroSurvey.questions.length;
  if (_heroSurveyStep < totalQ - 1) {
    _heroSurveyStep++;
    renderHeroActiveQuestion();
    setTimeout(() => {
      const inp = document.getElementById('hero-active-input');
      if (inp) inp.focus();
    }, 60);
  }
};

window.heroSurveySubmit = async function() {
  clearTimeout(_heroAutoAdvanceTimer);
  if (!_currentHeroSurvey || _heroSurveySubmitting) return;
  const q = _currentHeroSurvey.questions?.[_heroSurveyStep];

  // Validar si la última pregunta era requerida
  if (q && q.required) {
    const ans = _heroSurveyAnswers[q.id];
    const isEmpty = ans === undefined || ans === null || ans === '' || (Array.isArray(ans) && !ans.length);
    if (isEmpty) {
      const warnEl = document.getElementById('hero-survey-warn');
      if (warnEl) {
        warnEl.textContent = 'Esta pregunta es obligatoria para enviar.';
        warnEl.style.display = 'block';
      }
      return;
    }
  }

  _heroSurveySubmitting = true;
  const btn = document.getElementById('hero-survey-action-btn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="ti ti-loader" style="animation:spin 1s linear infinite"></i> Enviando...';
  }

  // Evaluar puntaje quiz si aplica
  let score = 0;
  let maxScore = 0;
  if (_currentHeroSurvey.isQuiz) {
    (_currentHeroSurvey.questions || []).forEach(qu => {
      const pts = Number(qu.points) || 1;
      maxScore += pts;
      const ans = _heroSurveyAnswers[qu.id];
      if (qu.quizOpts && Array.isArray(qu.quizOpts)) {
        const match = qu.quizOpts.find(o => (typeof o === 'object' ? (o.label === ans || o.text === ans) : o === ans));
        if (match && Number(match.points) > 0) score += Number(match.points);
      } else if (qu.correctAnswer !== undefined) {
        if (String(ans || '').trim().toLowerCase() === String(qu.correctAnswer).trim().toLowerCase()) {
          score += pts;
        }
      }
    });
  }

  const user = currentUser ? currentUser() : null;
  const responseId = 'hero_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
  const responsePayload = {
    id: responseId,
    surveyId: _currentHeroSurvey.id,
    timestamp: Date.now(),
    durationSeconds: Math.max(1, Math.round((Date.now() - (_heroSurveyStartTime || Date.now())) / 1000)),
    userName: user?.displayName || 'Anónimo (Hero)',
    userEmail: user?.email || '',
    userId: user?.uid || null,
    surveyTitle: _currentHeroSurvey.title || '',
    answers: JSON.parse(JSON.stringify(_heroSurveyAnswers)),
    platform: 'app',
    channel: 'hero',
    origin: 'app',
    source: 'hero',
    ...(_currentHeroSurvey.isQuiz ? { quizScore: score } : {})
  };

  try {
    const ownerId = _currentHeroSurvey._ownerId || _currentHeroSurvey.ownerId;
    if (ownerId) {
      await addResponse(_currentHeroSurvey.id, responsePayload, ownerId);
    }
  } catch (err) {
    console.warn('[hero] Error al guardar respuesta en vivo, guardando offline:', err);
    try {
      const qOffline = JSON.parse(localStorage.getItem('oppros_offline_responses') || '[]');
      qOffline.push({
        surveyId: _currentHeroSurvey.id,
        ownerId: _currentHeroSurvey._ownerId || _currentHeroSurvey.ownerId,
        responseData: responsePayload,
        timestamp: Date.now()
      });
      localStorage.setItem('oppros_offline_responses', JSON.stringify(qOffline));
    } catch (_) {}
  }

  _heroSurveySubmitting = false;
  _heroSurveySubmitted = true;
  _heroSurveyResult = { score, maxScore, isQuiz: !!_currentHeroSurvey.isQuiz };
  renderHeroCompletedState();
};

window.restartHeroSurvey = function() {
  clearTimeout(_heroAutoAdvanceTimer);
  _heroSurveyStep = 0;
  _heroSurveyAnswers = {};
  _heroSurveyStartTime = Date.now();
  _heroSurveySubmitting = false;
  _heroSurveySubmitted = false;
  _heroSurveyResult = null;
  renderHeroActiveQuestion();
};

// Soporte global para pasar de pregunta o entregar con Enter
if (!window._heroEnterListenerRegistered) {
  window._heroEnterListenerRegistered = true;
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const heroCard = document.getElementById('hero-survey-card');
    if (!heroCard || !document.body.contains(heroCard)) return;

    const homeScreen = document.getElementById('home-screen');
    if (homeScreen && !homeScreen.classList.contains('active')) return;
    if (_heroSurveySubmitted || _heroSurveySubmitting) return;

    if (e.target && e.target.tagName === 'TEXTAREA' && e.shiftKey) return;

    e.preventDefault();
    const totalQ = _currentHeroSurvey?.questions?.length || 0;
    if (_heroSurveyStep < totalQ - 1) {
      window.heroSurveyNext();
    } else {
      window.heroSurveySubmit();
    }
  });
}

window.openHeroSurveyFull = function() {
  if (_currentHeroSurvey && _currentHeroSurvey.id) {
    if (window.takeSurvey) {
      window.takeSurvey(_currentHeroSurvey.id, _currentHeroSurvey._ownerId || _currentHeroSurvey.ownerId || '');
    }
  } else {
    const firstCard = document.querySelector('.feed-card');
    if (firstCard) firstCard.click();
    else if (window.renderSearchScreen) window.renderSearchScreen();
  }
};

window.initHeroSurvey = initHeroSurvey;

// Expose to global scope for HTML onclick handlers
window.renderHomeScreen     = safeRenderHomeScreen;
window.renderProfileScreen  = renderProfileScreen;
window.renderAnalysisScreen = renderAnalysisScreen;
window.openAnalysisScreen   = renderAnalysisScreen;
window.renderSearchScreen   = renderSearchScreen;
window.openSearchScreen     = renderSearchScreen;
window.openUserLogin        = openUserLogin;
window.closeUserLogin       = closeUserLogin;
window.doUserLogin          = doUserLogin;
window.doUserLogout         = doUserLogout;

// F4 — requireLoginThenCreate: crear encuesta solo si hay sesión
window.requireLoginThenCreate = function() {
  const user = currentUser ? currentUser() : null;
  if (user) {
    if (window.newSurvey) window.newSurvey();
  } else {
    if (window.openUserLogin) window.openUserLogin();
  }
};

// ============================================================
// MODAL & NAVIGATION HELPERS (SPA HISTORY & BACK BUTTON)
// ============================================================
export function closeAnyOpenModal() {
  let closed = false;

  // 1. Modal de exportación
  const exportModal = document.getElementById('export-modal-overlay');
  if (exportModal && exportModal.offsetParent !== null) {
    exportModal.remove();
    closed = true;
  }

  // 2. Modal de compartir
  const shareModal = document.getElementById('share-survey-modal');
  if (shareModal && (shareModal.classList.contains('open') || shareModal.offsetParent !== null)) {
    if (window.closeShareModal) window.closeShareModal();
    else { shareModal.classList.remove('open'); shareModal.style.display = 'none'; }
    closed = true;
  }

  // 3. Modal de login de usuario
  const loginModal = document.getElementById('user-login-modal');
  if (loginModal && (loginModal.classList.contains('open') || loginModal.offsetParent !== null)) {
    if (window.closeUserLogin) window.closeUserLogin();
    else { loginModal.classList.remove('open'); loginModal.style.display = 'none'; }
    closed = true;
  }

  // 4. Modal de guía ESDL
  const guideModal = document.getElementById('guide-modal') || document.getElementById('esdl-guide-modal');
  if (guideModal && (guideModal.classList.contains('open') || guideModal.offsetParent !== null)) {
    if (window.closeGuideModal) window.closeGuideModal();
    else { guideModal.classList.remove('open'); guideModal.style.display = 'none'; }
    closed = true;
  }

  // 5. Modal de importación
  const importModal = document.getElementById('import-modal');
  if (importModal && (importModal.classList.contains('open') || importModal.offsetParent !== null)) {
    if (window.closeImportModal) window.closeImportModal();
    else { importModal.classList.remove('open'); importModal.style.display = 'none'; }
    closed = true;
  }

  // 6. Modal de importación en perfil
  const importModalProfile = document.getElementById('import-modal-profile');
  if (importModalProfile && importModalProfile.offsetParent !== null) {
    if (window.closeImportModalProfile) window.closeImportModalProfile();
    else { importModalProfile.style.display = 'none'; }
    closed = true;
  }

  // 7. Modal de análisis de perfil
  const profileModal = document.getElementById('profile-analysis-modal');
  if (profileModal && profileModal.offsetParent !== null) {
    profileModal.remove();
    closed = true;
  }

  // 8. Modal de acciones de importación
  const actionModal = document.getElementById('import-action-modal');
  if (actionModal && (actionModal.classList.contains('open') || actionModal.offsetParent !== null)) {
    actionModal.classList.remove('open');
    actionModal.style.display = 'none';
    closed = true;
  }

  // 9. Overlay de paneles mobile en builder
  const panelOverlay = document.getElementById('panel-overlay');
  if (panelOverlay && panelOverlay.offsetParent !== null) {
    panelOverlay.click();
    closed = true;
  }

  return closed;
}
window.closeAnyOpenModal = closeAnyOpenModal;

export function pushModalHistory(modalName = 'modal') {
  try {
    if (!history.state || !history.state.modalOpen) {
      history.pushState({ modalOpen: true, modalName }, '');
    }
  } catch(e) {}
}
window.pushModalHistory = pushModalHistory;

// Pila de navegación interna de la aplicación (evita salir de la web al presionar "Volver")
window._appHistory = [];
let _lastTrackedHash = location.hash || '#home';

export function navigateToHash(hash) {
  const target = hash.startsWith('#') ? hash : `#${hash}`;
  if (location.hash === target) {
    handleHash();
  } else {
    location.hash = target;
  }
}
window.navigateToHash = navigateToHash;

export function appBack(fallbackHash = '#home') {
  // 1. Si hay un modal abierto, cerrarlo primero y permanecer en la pantalla actual
  if (closeAnyOpenModal()) return;

  const currentHash = location.hash || '#home';
  const isAtHome = !currentHash || currentHash === '#' || currentHash === '#home' || currentHash === '#/';

  // Si ya estamos en el home y el destino es home, asegurar que home esté activo
  if (isAtHome && (fallbackHash === '#home' || fallbackHash === '#')) {
    const home = document.getElementById('home-screen');
    if (home && !home.classList.contains('active')) {
      document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
      home.classList.add('active');
    }
    return;
  }

  // 2. Si tenemos historial interno registrado dentro de la SPA
  while (window._appHistory.length > 0) {
    const prev = window._appHistory.pop();
    if (prev && prev !== currentHash) {
      navigateToHash(prev);
      return;
    }
  }

  // 3. Si no hay historial interno previo (ej: entró por deep-link directo o recargó), ir al fallback seguro
  navigateToHash(fallbackHash);
}
window.appBack = appBack;
window._appBack = appBack;

export function goToHome() {
  if (window.closeAnyOpenModal) window.closeAnyOpenModal();
  navigateToHash('#home');
  const home = document.getElementById('home-screen');
  if (home && !home.classList.contains('active')) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    home.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  if (window.safeRenderHomeScreen) {
    window.safeRenderHomeScreen();
  } else if (window.renderHomeScreen) {
    window.renderHomeScreen();
  }
}
window.goToHome = goToHome;

// ============================================================
// ROUTING CENTRALIZADO Y CONTROL DE HISTORIAL
// ============================================================
async function handleHash() {
  window._navigatingFromHash = true;

  const rawHash = location.hash || '';
  const hash = rawHash.replace(/^#\/?/, ''); // quitar # o #/ inicial
  const hashPath = hash.split('?')[0]; // separar ruta de query params (ej: #survey/id?src=qr)

  // Registrar en el historial interno si navegamos a una pantalla diferente
  const currentNormalized = location.hash || '#home';
  if (_lastTrackedHash && _lastTrackedHash !== currentNormalized) {
    if (window._appHistory.length === 0 || window._appHistory[window._appHistory.length - 1] !== _lastTrackedHash) {
      window._appHistory.push(_lastTrackedHash);
      if (window._appHistory.length > 25) window._appHistory.shift();
    }
  }
  _lastTrackedHash = currentNormalized;

  try {
    if (!hashPath || hashPath === 'home') {
      const home = document.getElementById('home-screen');
      if (home && !home.classList.contains('active')) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        home.classList.add('active');
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      safeRenderHomeScreen();
    } else if (hashPath.startsWith('survey/')) {
      const parts = hashPath.slice(7).split('/').filter(Boolean);
      const ownerUid = parts.length > 1 ? parts[0] : null;
      const id = parts.length > 1 ? parts[1] : parts[0];
      if (id && window.takeSurvey) window.takeSurvey(id, ownerUid);
    } else if (hashPath.startsWith('analysis/')) {
      const parts = hashPath.slice(9).split('/').filter(Boolean);
      const ownerUid = parts.length > 1 ? parts[0] : null;
      const id = parts.length > 1 ? parts[1] : parts[0];
      if (id && window.renderAnalysisScreen) window.renderAnalysisScreen(id, ownerUid);
    } else if (hashPath.startsWith('embed/')) {
      const parts = hashPath.slice(6).split('/').filter(Boolean);
      const ownerUid = parts.length > 1 ? parts[0] : null;
      const id = parts.length > 1 ? parts[1] : parts[0];
      if (id) {
        window.location.href = window.location.origin + '/embed.html?id=' + id + (ownerUid ? '&owner=' + ownerUid : '');
      }
    } else if (hashPath.startsWith('search')) {
      if (window.renderSearchScreen) window.renderSearchScreen();
      else if (window.showScreen) window.showScreen('search-screen');
    } else if (hashPath.startsWith('profile')) {
      const parts = hashPath.slice(7).split('/').filter(Boolean);
      await waitForAuth();
      const user = currentUser();
      const uid = parts[0] || (user ? user.uid : null);
      if (window.renderProfileScreen) window.renderProfileScreen(uid);
      else if (window.showScreen) window.showScreen('profile-screen');
    } else if (hashPath.startsWith('builder')) {
      const parts = hashPath.slice(7).split('/').filter(Boolean);
      const id = parts[0] || null;
      // Si el builder ya tiene cargada exactamente esta encuesta en memoria (ej: recién importada), no volver a pedirla por red
      if (id && window.currentSurvey && window.currentSurvey.id === id) {
        if (window.showScreen) window.showScreen('builder-screen');
        return;
      }
      if (id && window.editSurvey) {
        window.editSurvey(id);
      } else {
        if (window.newSurvey) window.newSurvey();
        else if (window.showScreen) window.showScreen('builder-screen');
      }
    } else if (hashPath.startsWith('admin')) {
      await waitForAuth();
      const user = currentUser();
      if (!user || !isAdmin()) {
        window.location.replace('404.html');
        return;
      }
      const parts = hashPath.split('/');
      const subSection = parts[1] || 'hero';
      if (window.showScreen) window.showScreen('admin-screen');
      const targetSec = ['hero', 'theme', 'surveys', 'overview', 'embed-test'].includes(subSection) ? subSection : 'hero';
      const sidebarBtn = document.querySelector(`.sidebar-item[data-admin-sec="${targetSec}"]`) || document.querySelector(`.sidebar-item[onclick*="'${targetSec}'"]`);
      if (window.adminNav) window.adminNav(targetSec, sidebarBtn);
    } else if (hashPath.startsWith('login')) {
      if (window.showScreen) window.showScreen('login-screen');
    }
  } finally {
    setTimeout(() => {
      window._navigatingFromHash = false;
    }, 50);
  }
}
window.handleHash = handleHash;

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
  updateDOMTranslations();
  updateHeroSurveyCount();

  // Pre-seed del historial si se ingresó directamente con un enlace profundo (deep link).
  // Esto asegura que al pulsar "Atrás" en el navegador se regrese a #home de la app en vez de salir de la web.
  const initialHash = location.hash;
  if (initialHash && initialHash !== '#home' && initialHash !== '#' && initialHash !== '') {
    history.replaceState({ screen: 'home' }, '', '#home');
    history.pushState({ screen: 'deeplink' }, '', initialHash);
  }

  // Close login modal on backdrop click
  const modal = document.getElementById('user-login-modal');
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) closeUserLogin();
    });
  }

  // Interceptar el botón "Atrás" del navegador
  window.addEventListener('popstate', (e) => {
    // Si había un modal abierto y el usuario presionó 'Atrás', cerramos el modal y permanecemos en la pantalla
    if (closeAnyOpenModal()) {
      return;
    }
    handleHash();
  });

  window.addEventListener('hashchange', () => {
    handleHash();
  });

  // Scroll listener optimizado (60/120fps) para elevar nav glassmorphic al scrollear
  let _lastScrollY = 0;
  let _scrollTicking = false;
  window.addEventListener('scroll', () => {
    _lastScrollY = window.scrollY;
    if (!_scrollTicking) {
      window.requestAnimationFrame(() => {
        const isScrolled = _lastScrollY > 12;
        document.querySelectorAll('nav').forEach(n => {
          if (isScrolled) n.classList.add('scrolled');
          else n.classList.remove('scrolled');
        });
        _scrollTicking = false;
      });
      _scrollTicking = true;
    }
  }, { passive: true });

  // Renderizar la ruta inicial
  handleHash();
});

// Sync nav on auth state change + F2 hero buttons
onUserChange(user => {
  const currentHash = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
  if (currentHash.startsWith('admin')) {
    if (!user || !isAdmin()) {
      window.location.replace('404.html');
      return;
    }
  }

  renderNavUser(user);
  updateHeroButtons(user);
  updateHeroSurveyCount(true);

  // FIX: invalidar todo el cache al cambiar auth para que el feed
  // se recargue con los permisos correctos del nuevo estado.
  invalidateAllCache();

  // Refrescar el home solo si está activo
  const homeScreen = document.getElementById('home-screen');
  if (homeScreen && homeScreen.classList.contains('active')) {
    safeRenderHomeScreen();
  }

  // Refrescar el perfil solo si está activo y cambió el usuario autenticado
  const profileScreen = document.getElementById('profile-screen');
  if (profileScreen && profileScreen.classList.contains('active')) {
    const uid = user ? user.uid : null;
    if (uid && uid !== getLastRenderedProfileUid() && window.renderProfileScreen) {
      window.renderProfileScreen(uid);
    } else if (!uid) {
      if (window.showScreen) window.showScreen('home-screen');
      safeRenderHomeScreen();
    }
  }
});
