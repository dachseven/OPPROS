// Shared theme + bilingual (ES/EN) helper for OPPROS SEO use-case pages
(function () {
  const STORAGE_LANG = 'oppros_lang';

  function detectLang() {
    try {
      const q = new URLSearchParams(window.location.search).get('lang');
      if (q === 'en' || q === 'es') {
        localStorage.setItem(STORAGE_LANG, q);
        return q;
      }
      const saved = localStorage.getItem(STORAGE_LANG);
      if (saved === 'en' || saved === 'es') return saved;
      if (navigator.language && navigator.language.toLowerCase().startsWith('en')) return 'en';
    } catch (e) {}
    return 'es';
  }

  let currentLang = detectLang();

  function applyTranslations() {
    const dict = (window.PAGE_I18N && window.PAGE_I18N[currentLang]) || {};
    document.documentElement.lang = currentLang;

    if (dict._title) document.title = dict._title;
    if (dict._description) {
      const m = document.querySelector('meta[name="description"]');
      if (m) m.setAttribute('content', dict._description);
    }

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (dict[key] !== undefined) el.innerHTML = dict[key];
    });

    document.querySelectorAll('.lang-toggle-label').forEach((el) => {
      el.textContent = currentLang.toUpperCase();
    });
  }

  window.togglePageLanguage = function () {
    currentLang = currentLang === 'es' ? 'en' : 'es';
    try { localStorage.setItem(STORAGE_LANG, currentLang); } catch (e) {}
    applyTranslations();
  };

  window.togglePageTheme = function () {
    const root = document.documentElement;
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('oppros_theme', next); } catch (e) {}
    const icon = document.getElementById('page-theme-icon');
    if (icon) {
      icon.className = next === 'dark' ? 'ti ti-sun' : 'ti ti-moon';
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const icon = document.getElementById('page-theme-icon');
    if (icon) icon.className = isDark ? 'ti ti-sun' : 'ti ti-moon';
    applyTranslations();
  });
})();
