// ============================================================
// app-init.js — Initializes the social home on load
// ============================================================
import { disableDevTools } from './disable-devtools.js';
import { renderHomeScreen } from './feed.js?v=2.1';
import { renderNavUser, openUserLogin, closeUserLogin, doUserLogin, doUserLogout, renderProfileScreen, applyGlobalThemeConfig, getLastRenderedProfileUid } from './profile.js';
import { onUserChange, currentUser, fetchGlobalThemeFromDb, fetchHeroSurveyConfigFromDb, waitForAuth } from './firebase-config.js';
import { invalidateAllCache, getSurveyById, getPublicSurveys } from './data.js';
import { renderAnalysisScreen } from './analysis.js';
import { renderSearchScreen } from './search.js';
import { updateDOMTranslations } from './i18n.js';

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
    renderHeroSurveyMockup(survey);
  }
}

function renderHeroSurveyMockup(survey) {
  const container = document.getElementById('hero-embed-container');
  if (!container || !survey) return;

  const q1 = survey.questions[0] || {};
  const isQuiz = !!survey.isQuiz;
  const qType = q1.type || 'single';
  const color = survey.color || '#C86A08';

  let optionsHtml = '';
  if (['single', 'dropdown'].includes(qType) && q1.options && q1.options.length) {
    optionsHtml = q1.options.slice(0, 5).map((opt) => `
      <div class="mockup-option" onclick="selectHeroMockupOpt(this, false)">
        <div class="mockup-radio"></div>
        <span>${escapeHtml(opt)}</span>
      </div>
    `).join('');
  } else if (qType === 'multi' && q1.options && q1.options.length) {
    optionsHtml = q1.options.slice(0, 5).map((opt) => `
      <div class="mockup-option" onclick="selectHeroMockupMulti(this)">
        <div class="mockup-radio" style="border-radius:4px"></div>
        <span>${escapeHtml(opt)}</span>
      </div>
    `).join('');
  } else if (qType === 'quiz' && q1.quizOpts && q1.quizOpts.length) {
    optionsHtml = q1.quizOpts.slice(0, 5).map((opt) => `
      <div class="mockup-option" onclick="selectHeroMockupOpt(this, ${Number(opt.points) > 0})">
        <div class="mockup-radio"></div>
        <span>${escapeHtml(opt.label)}</span>
      </div>
    `).join('');
  } else if (qType === 'yes_no') {
    optionsHtml = `
      <div class="mockup-option" onclick="selectHeroMockupOpt(this, false)">
        <div class="mockup-radio"></div>
        <span>Sí</span>
      </div>
      <div class="mockup-option" onclick="selectHeroMockupOpt(this, false)">
        <div class="mockup-radio"></div>
        <span>No</span>
      </div>
    `;
  } else if (qType === 'rating') {
    const stars = q1.stars || 5;
    optionsHtml = `
      <div style="display:flex;gap:10px;justify-content:center;padding:12px 0" id="hero-rating-stars">
        ${Array.from({ length: stars }).map((_, i) => `
          <i class="ti ti-star" style="font-size:28px;color:var(--border2);cursor:pointer;transition:all .15s" onclick="selectHeroRating(this, ${i + 1})" onmouseover="highlightHeroRating(${i + 1})"></i>
        `).join('')}
      </div>
    `;
  } else if (qType === 'nps') {
    optionsHtml = `
      <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap;padding:8px 0" id="hero-nps-options">
        ${Array.from({ length: 11 }).map((_, i) => `
          <button type="button" class="mockup-nps-btn" onclick="selectHeroNps(this, ${i})" style="width:28px;height:30px;border:1px solid var(--border);border-radius:6px;background:var(--surface);font-weight:700;font-size:11.5px;color:var(--text);cursor:pointer;transition:all .15s">${i}</button>
        `).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text3);padding:0 4px">
        <span>Nada probable (0)</span>
        <span>Muy probable (10)</span>
      </div>
    `;
  } else if (qType === 'slider') {
    const min = q1.min ?? 0;
    const max = q1.max ?? 100;
    const step = q1.step ?? 1;
    const mid = Math.round((min + max) / 2);
    optionsHtml = `
      <div style="padding:10px 4px 6px">
        <input type="range" min="${min}" max="${max}" step="${step}" value="${mid}" style="width:100%;accent-color:${color};cursor:pointer" oninput="document.getElementById('hero-slider-val').textContent = this.value">
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text3);margin-top:6px">
          <span>${min}</span>
          <span style="font-weight:700;color:var(--text);font-size:14px" id="hero-slider-val">${mid}</span>
          <span>${max}</span>
        </div>
      </div>
    `;
  } else if (['text', 'textarea'].includes(qType)) {
    optionsHtml = `
      <div style="padding:6px 0">
        <input type="text" class="form-input" placeholder="${escapeHtml(q1.placeholder || 'Escribí tu respuesta de prueba acá...')}" style="width:100%;font-size:13px;padding:9px 12px;border-radius:8px">
      </div>
    `;
  } else {
    optionsHtml = `
      <div style="padding:14px;background:var(--surface2);border-radius:var(--radius);font-size:13px;color:var(--text2);margin-bottom:8px">
        Esta encuesta incluye preguntas interactivas avanzadas. Podés completarla tocando el botón de abajo.
      </div>
    `;
  }

  container.innerHTML = `
    <div class="survey-mockup" id="hero-survey-card" style="border-top:3px solid ${color}">
      <div class="mockup-label" style="background:${color}">${isQuiz ? '🏆 Quiz en vivo' : '✨ Encuesta en vivo'}</div>
      <div class="mockup-title" id="hero-survey-title">${escapeHtml(survey.title)}</div>
      <div class="mockup-desc" id="hero-survey-desc">${escapeHtml(survey.description || 'Respondé la primera pregunta para probarla')}</div>

      <div class="mockup-q-label" id="hero-survey-q-label">Pregunta 01 / ${survey.questions.length}</div>
      <div class="mockup-q-text" id="hero-survey-q-text">${escapeHtml(q1.text || 'Sin título de pregunta')}</div>

      <div class="mockup-options" id="hero-survey-options">
        ${optionsHtml}
      </div>

      <div class="mockup-nav">
        <span class="mockup-progress" id="hero-survey-progress">1 de ${survey.questions.length} preguntas</span>
        <button class="mockup-next" id="hero-survey-action-btn" onclick="openHeroSurveyFull()" style="background:${color}">
          Responder completa <i class="ti ti-arrow-right" style="font-size:13px"></i>
        </button>
      </div>
    </div>
  `;
}

window.selectHeroMockupOpt = function(el, isCorrect) {
  const container = document.getElementById('hero-survey-options');
  if (!container) return;
  container.querySelectorAll('.mockup-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');

  const btn = document.getElementById('hero-survey-action-btn');
  if (btn) {
    btn.style.transform = 'scale(1.04)';
    setTimeout(() => { btn.style.transform = 'none'; }, 200);
  }
};

window.selectHeroMockupMulti = function(el) {
  el.classList.toggle('selected');
};

window.selectHeroRating = function(el, val) {
  const starsWrap = document.getElementById('hero-rating-stars');
  if (!starsWrap) return;
  const stars = starsWrap.querySelectorAll('i');
  stars.forEach((s, idx) => {
    if (idx < val) {
      s.className = 'ti ti-star-filled';
      s.style.color = '#F59E0B';
    } else {
      s.className = 'ti ti-star';
      s.style.color = 'var(--border2)';
    }
  });
};

window.highlightHeroRating = function(val) {
  const starsWrap = document.getElementById('hero-rating-stars');
  if (!starsWrap) return;
  const stars = starsWrap.querySelectorAll('i');
  stars.forEach((s, idx) => {
    s.style.transform = idx < val ? 'scale(1.15)' : 'scale(1)';
  });
};

window.selectHeroNps = function(btn, val) {
  const container = document.getElementById('hero-nps-options');
  if (container) {
    container.querySelectorAll('.mockup-nps-btn').forEach(b => {
      b.style.background = 'var(--surface)';
      b.style.color = 'var(--text)';
      b.style.borderColor = 'var(--border)';
    });
    btn.style.background = 'var(--primary)';
    btn.style.color = '#fff';
    btn.style.borderColor = 'var(--primary)';
  }
};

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
  renderNavUser(user);
  updateHeroButtons(user);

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
