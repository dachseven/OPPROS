// ============================================================
// app-init.js — Initializes the social home on load
// ============================================================
import { disableDevTools } from './disable-devtools.js';
import { renderHomeScreen } from './feed.js?v=2.1';
import { renderNavUser, openUserLogin, closeUserLogin, doUserLogin, doUserLogout, renderProfileScreen, applyGlobalThemeConfig, getLastRenderedProfileUid } from './profile.js';
import { onUserChange, currentUser, fetchGlobalThemeFromDb, waitForAuth } from './firebase-config.js';
import { invalidateAllCache } from './data.js';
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
      if (window.showScreen) window.showScreen('admin-screen');
      if (window.adminNav) window.adminNav('surveys', null);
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
