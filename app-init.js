// ============================================================
// app-init.js — Initializes the social home on load
// ============================================================
import { disableDevTools } from './disable-devtools.js';
import { renderHomeScreen } from './feed.js';
import { renderNavUser, openUserLogin, closeUserLogin, doUserLogin, doUserLogout, renderProfileScreen } from './profile.js';
import { onUserChange, currentUser } from './firebase-config.js';
import { invalidateAllCache } from './data.js';
import { renderAnalysisScreen } from './analysis.js?v=3';
import { renderSearchScreen } from './search.js';
import { getLanguage, setLanguage, updateDOMTranslations, t } from './i18n.js';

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
  Promise.resolve(renderHomeScreen()).finally(() => { _renderingHome = false; });
}

// ============================================================
// F2 — Hero buttons: mostrar/ocultar según estado de auth
// ============================================================
function updateHeroButtons(user) {
  const heroGuest  = document.getElementById('hero-guest-btns');
  const heroLogged = document.getElementById('hero-logged-btns');
  if (!heroGuest || !heroLogged) return;

  if (user) {
    heroGuest.style.display  = 'none';
    heroLogged.style.display = 'flex';
  } else {
    heroGuest.style.display  = 'flex';
    heroLogged.style.display = 'none';
  }
}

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

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
  updateDOMTranslations();
  safeRenderHomeScreen();

  // Close login modal on backdrop click
  const modal = document.getElementById('user-login-modal');
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) closeUserLogin();
    });
  }

  // Handle hash-based routing (e.g. #survey/abc123)
  function handleHash() {
    const hash = location.hash;
    if (hash.startsWith('#survey/')) {
      const parts = hash.slice(8).split('/').filter(Boolean);
      const ownerUid = parts.length > 1 ? parts[0] : null;
      const id = parts.length > 1 ? parts[1] : parts[0];
      if (id && window.takeSurvey) window.takeSurvey(id, ownerUid);
    } else if (hash.startsWith('#analysis/')) {
      const parts = hash.slice(10).split('/').filter(Boolean);
      const ownerUid = parts.length > 1 ? parts[0] : null;
      const id = parts.length > 1 ? parts[1] : parts[0];
      if (id && window.renderAnalysisScreen) window.renderAnalysisScreen(id, ownerUid);
    } else if (hash.startsWith('#search')) {
      if (window.renderSearchScreen) window.renderSearchScreen();
    } else if (hash.startsWith('#profile/')) {
      const uid = hash.slice(9);
      renderProfileScreen(uid);
    }
  }
  window.addEventListener('hashchange', handleHash);
  if (location.hash) handleHash();
});

// Sync nav on auth state change + F2 hero buttons
onUserChange(user => {
  // FIX: invalidar todo el cache al cambiar auth para que el feed
  // se recargue con los permisos correctos del nuevo estado.
  invalidateAllCache();
  renderNavUser(user);
  updateHeroButtons(user);
  // Refrescar el home solo si está activo, para mostrar/ocultar
  // encuestas según los nuevos permisos del usuario.
  const homeScreen = document.getElementById('home-screen');
  if (homeScreen && homeScreen.classList.contains('active')) {
    safeRenderHomeScreen();
  }
});
