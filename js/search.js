// ============================================================
// OPPROS — DEDICATED SEARCH & EXPLORER MODULE (MercadoLibre Style)
// ============================================================

import { getPublicSurveys } from './data.js';
import { t } from './i18n.js?v=3';

let _searchSurveysCache = [];
let _activeCategoryFilter = 'all';
let _activeStatusFilter = 'active'; // 'all' | 'active' | 'with_limit'
let _activeTypeFilter = 'all'; // 'all' | 'quiz'
let _activeSortOrder = 'recent'; // 'recent' | 'popular' | 'alpha'
let _searchQueryText = '';
let _searchDebounceTimer = null;

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const CATEGORIES = [
  { id: 'all', icon: 'ti-layout-grid' },
  { id: 'educacion', icon: 'ti-school' },
  { id: 'tecnologia', icon: 'ti-code' },
  { id: 'negocios', icon: 'ti-briefcase' },
  { id: 'entretenimiento', icon: 'ti-device-gamepad-2' },
  { id: 'salud', icon: 'ti-heart-rate-monitor' },
  { id: 'opinion', icon: 'ti-users' },
  { id: 'ciencia', icon: 'ti-flask' },
  { id: 'otros', icon: 'ti-layout-grid' }
];

export async function renderSearchScreen(initialQuery = '', initialCategory = 'all') {
  const container = document.getElementById('search-screen');
  if (!container) return;

  if (initialQuery) _searchQueryText = initialQuery;
  if (initialCategory) _activeCategoryFilter = initialCategory;

  container.innerHTML = `
    <nav>
      <div class="nav-logo" onclick="goToHome()" style="cursor:pointer;display:flex;align-items:center;gap:8px">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0">
          <rect x="2.5" y="2.5" width="19" height="19" rx="6.5" fill="var(--primary)" fill-opacity="0.18" stroke="var(--primary)" stroke-width="2"/>
          <path d="M7.5 12L10.5 15L16.5 8.5" stroke="var(--primary)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span style="font-weight:700;font-size:16px;letter-spacing:-0.02em;color:var(--text)">OPPROS</span>
      </div>
      <button class="nav-btn" onclick="appBack('#home')" title="Volver"><i class="ti ti-arrow-left"></i><span class="nav-txt"> Volver</span></button>
      <div class="nav-spacer"></div>
      <a href="https://cafecito.app/dachmathcompany" target="_blank" rel="noopener noreferrer" class="nav-btn nav-mobile-hide" style="text-decoration:none;background:linear-gradient(135deg, #FF813F 0%, #FF5A00 100%);color:white;border:none;display:inline-flex;align-items:center;gap:6px" title="Comprar un cafecito">
        <i class="ti ti-cup"></i><span class="nav-txt"> Comprar cafecito</span>
      </a>
      <button class="nav-btn primary" onclick="requireLoginThenCreate()">
        <i class="ti ti-plus"></i><span class="nav-txt"> ${t('nav.createSurvey')}</span>
      </button>
    </nav>

    <div class="search-screen-container" style="max-width:1200px;margin:0 auto;padding:1.5rem 1rem 4rem">
      
      <!-- TOP SEARCH BAR -->
      <div class="search-top-box" style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;margin-bottom:1.5rem;box-shadow:0 4px 20px rgba(0,0,0,0.05)">
        <div class="search-top-row" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
          <div class="search-top-input-wrap" style="flex:1;position:relative;min-width:240px">
            <i class="ti ti-search" style="position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--text3);font-size:1.2rem"></i>
            <input 
              id="search-screen-input" 
              type="text" 
              class="form-input" 
              placeholder="${t('search.inputPlaceholder')}" 
              value="${escapeHtml(_searchQueryText)}"
              style="padding-left:42px;height:46px;font-size:15px;border-radius:var(--radius)"
              oninput="handleSearchInputChange(this.value)"
            >
          </div>
          <button class="btn-sm primary search-top-btn" onclick="triggerSearchNow()" style="height:46px;padding:0 24px;font-size:14px;font-weight:600">
            <i class="ti ti-search"></i> ${t('search.searchBtn')}
          </button>
        </div>
      </div>

      <!-- MAIN EXPLORER LAYOUT -->
      <div class="search-layout-grid">
        
        <!-- SIDEBAR FILTERS -->
        <aside class="search-sidebar-box" style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;box-shadow:0 2px 8px rgba(0,0,0,0.03)">
          
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem;padding-bottom:0.75rem;border-bottom:1px solid var(--border)">
            <span style="font-weight:700;font-size:14px;color:var(--text);display:flex;align-items:center;gap:6px">
              <i class="ti ti-filter"></i> ${t('search.filtersTitle')}
            </span>
            <button class="btn-sm" onclick="resetAllSearchFilters()" style="font-size:11px;padding:2px 8px">${t('search.clearFilters')}</button>
          </div>

          <!-- CATEGORY FILTER -->
          <div class="search-filter-group" style="margin-bottom:1.5rem">
            <div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px">${t('search.categories')}</div>
            <div class="search-filter-pills-row">
              ${CATEGORIES.map(cat => `
                <button 
                  class="search-cat-btn ${cat.id === _activeCategoryFilter ? 'active' : ''}" 
                  onclick="setSearchCategoryFilter('${cat.id}')"
                >
                  <i class="ti ${cat.icon}"></i> ${t('categories.' + cat.id)}
                </button>
              `).join('')}
            </div>
          </div>

          <!-- STATUS / DISPONIBILIDAD -->
          <div class="search-filter-group" style="margin-bottom:1.5rem">
            <div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px">${t('search.availability')}</div>
            <div class="search-filter-pills-row">
              <button class="search-cat-btn ${_activeStatusFilter === 'active' ? 'active' : ''}" onclick="setSearchStatusFilter('active')">
                <i class="ti ti-activity"></i> ${t('search.onlyActive')}
              </button>
              <button class="search-cat-btn ${_activeStatusFilter === 'all' ? 'active' : ''}" onclick="setSearchStatusFilter('all')">
                <i class="ti ti-world"></i> ${t('search.allSurveys')}
              </button>
            </div>
          </div>

          <!-- TIPO DE ENCUESTA -->
          <div class="search-filter-group" style="margin-bottom:1.5rem">
            <div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px">${t('search.type')}</div>
            <div class="search-filter-pills-row">
              <button class="search-cat-btn ${_activeTypeFilter === 'all' ? 'active' : ''}" onclick="setSearchTypeFilter('all')">
                <i class="ti ti-files"></i> ${t('search.allTypes')}
              </button>
              <button class="search-cat-btn ${_activeTypeFilter === 'quiz' ? 'active' : ''}" onclick="setSearchTypeFilter('quiz')">
                <i class="ti ti-trophy"></i> ${t('search.onlyQuizzes')}
              </button>
            </div>
          </div>

        </aside>

        <!-- RESULTS CONTENT AREA -->
        <main class="search-main-results">
          
          <!-- RESULTS HEADER (COUNTER + SORTING) -->
          <div class="search-results-header" style="display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1rem;flex-wrap:wrap">
            <div id="search-results-counter" style="font-size:14px;color:var(--text2)">
              ${t('feed.loading')}
            </div>
            
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:13px;color:var(--text3);font-weight:500">${t('search.sortBy')}</span>
              <select class="form-select" id="search-sort-select" style="font-size:13px;padding:6px 12px;width:auto" onchange="setSearchSortOrder(this.value)">
                <option value="recent">${t('search.recent')}</option>
                <option value="oldest">${t('search.oldest')}</option>
                <option value="popular">${t('search.popular')}</option>
                <option value="alpha">${t('search.alpha')}</option>
              </select>
            </div>
          </div>

          <!-- ACTIVE FILTER PILLS -->
          <div id="search-active-pills" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:1rem"></div>

          <!-- RESULTS GRID -->
          <div id="search-results-grid" class="search-results-grid">
            ${_searchSurveysCache.length > 0 ? '' : renderSearchSkeletons(6)}
          </div>

        </main>
      </div>
            ${_searchSurveysCache.length > 0 ? '' : renderSearchSkeletons(6)}
          </div>

        </main>
      </div>

    </div>
  `;

  if (window.showScreen) window.showScreen('search-screen');
  
  if (_searchSurveysCache.length > 0) {
    applySearchFiltersAndRender();
  }
  loadSearchData();
}

function renderSearchSkeletons(count = 6) {
  return Array.from({ length: count }).map(() => `
    <div class="skeleton-feed-card">
      <div class="skeleton-feed-card-header">
        <div class="skeleton-icon skeleton-shimmer"></div>
        <div class="skeleton-badge skeleton-shimmer"></div>
      </div>
      <div class="skeleton-feed-card-body">
        <div class="skeleton-title skeleton-shimmer"></div>
        <div class="skeleton-desc skeleton-shimmer"></div>
        <div class="skeleton-desc-sub skeleton-shimmer"></div>
        <div class="skeleton-meta skeleton-shimmer"></div>
      </div>
    </div>
  `).join('');
}

async function loadSearchData() {
  try {
    _searchSurveysCache = await getPublicSurveys();
    applySearchFiltersAndRender();
  } catch (e) {
    const grid = document.getElementById('search-results-grid');
    if (grid) grid.innerHTML = `<p class="text-muted">${t('search.noResultsTitle')}</p>`;
  }
}

function applySearchFiltersAndRender() {
  const grid = document.getElementById('search-results-grid');
  const counter = document.getElementById('search-results-counter');
  const pills = document.getElementById('search-active-pills');
  if (!grid) return;

  let filtered = [..._searchSurveysCache];

  // 1. Text Query Filter
  if (_searchQueryText.trim()) {
    const q = _searchQueryText.toLowerCase().trim();
    filtered = filtered.filter(s => {
      const titleMatch = (s.title || '').toLowerCase().includes(q);
      const descMatch = (s.description || '').toLowerCase().includes(q);
      const ownerMatch = (s.ownerName || '').toLowerCase().includes(q);
      const catMatch = (s.category || '').toLowerCase().includes(q);
      const qTextMatch = (s.questions || []).some(quest => (quest.text || '').toLowerCase().includes(q));
      return titleMatch || descMatch || ownerMatch || catMatch || qTextMatch;
    });
  }

  // 2. Category Filter
  if (_activeCategoryFilter !== 'all') {
    filtered = filtered.filter(s => (s.category || 'otros') === _activeCategoryFilter);
  }

  // 3. Status Filter
  if (_activeStatusFilter === 'active') {
    filtered = filtered.filter(s => s.status === 'active');
  }

  // 4. Type Filter
  if (_activeTypeFilter === 'quiz') {
    filtered = filtered.filter(s => s.isQuiz === true);
  }

  // 5. Sorting
  if (_activeSortOrder === 'recent') {
    filtered.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } else if (_activeSortOrder === 'oldest') {
    filtered.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  } else if (_activeSortOrder === 'popular') {
    filtered.sort((a, b) => (b.responseCount || 0) - (a.responseCount || 0));
  } else if (_activeSortOrder === 'alpha') {
    filtered.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  }

  // Update counter
  if (counter) {
    counter.innerHTML = t('search.resultsFound', { count: filtered.length, s: filtered.length !== 1 ? 's' : '' });
  }

  // Update Active Filter Pills
  if (pills) {
    let pillsHTML = '';
    if (_searchQueryText) {
      pillsHTML += `<span class="search-pill">"${escapeHtml(_searchQueryText)}" <i class="ti ti-x" onclick="clearSearchText()"></i></span>`;
    }
    if (_activeCategoryFilter !== 'all') {
      pillsHTML += `<span class="search-pill">${t('categories.' + _activeCategoryFilter)} <i class="ti ti-x" onclick="setSearchCategoryFilter('all')"></i></span>`;
    }
    if (_activeTypeFilter === 'quiz') {
      pillsHTML += `<span class="search-pill"><i class="ti ti-trophy"></i> ${t('search.onlyQuizzes')} <i class="ti ti-x" onclick="setSearchTypeFilter('all')"></i></span>`;
    }
    pills.innerHTML = pillsHTML;
  }

  // Render Grid Cards
  if (!filtered.length) {
    grid.innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:4rem 1rem;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg)">
        <i class="ti ti-search-off" style="font-size:3rem;color:var(--text3);margin-bottom:1rem"></i>
        <h3>${t('search.noResultsTitle')}</h3>
        <p class="text-muted" style="margin-bottom:1.5rem">${t('search.noResultsDesc')}</p>
        <button class="btn-sm primary" onclick="resetAllSearchFilters()">${t('search.clearFilters')}</button>
      </div>
    `;
    return;
  }

  const categoryMeta = {
    educacion:       { icon: 'ti-school',             color: '#6366F1' },
    tecnologia:      { icon: 'ti-code',               color: '#0284C7' },
    negocios:        { icon: 'ti-briefcase',          color: '#D97706' },
    entretenimiento: { icon: 'ti-device-gamepad-2',   color: '#9333EA' },
    salud:           { icon: 'ti-heart-rate-monitor', color: '#E11D48' },
    opinion:         { icon: 'ti-users',              color: '#059669' },
    ciencia:         { icon: 'ti-flask',              color: '#2563EB' },
    otros:           { icon: 'ti-layout-grid',        color: '#EA580C' }
  };

  grid.innerHTML = filtered.map(s => {
    const safeTitle = escapeHtml(s.title);
    const safeDesc = escapeHtml(s.description || t('meta.noDesc'));
    const catKey = s.category && categoryMeta[s.category] ? s.category : 'otros';
    const meta = categoryMeta[catKey];
    const color = s.color || meta.color;
    const catIcon = meta.icon;

    const questionsTxt = t('feed.questionsCount', { count: s.questions?.length||0 });
    const responsesTxt = t('feed.responsesCount', { count: s.responseCount||0 });
    const takeTxt = s.isQuiz ? `<i class="ti ti-trophy"></i> ${t('feed.takeQuiz')}` : `<i class="ti ti-send"></i> ${t('feed.takeSurvey')}`;

    return `
      <div class="feed-card" style="--card-color:${color};--card-glow:${color}33;" onclick="takeSurvey('${s.id}','${s._ownerId || s.ownerId || ''}')">
        <div class="feed-card-header">
          <div class="feed-card-icon-badge">
            <i class="ti ${catIcon}"></i>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <span class="feed-category-pill"><i class="ti ${catIcon}"></i> ${t('categories.' + catKey)}</span>
            ${s.isQuiz ? `<span class="feed-quiz-badge"><i class="ti ti-trophy"></i> Quiz</span>` : ''}
          </div>
        </div>
        <div class="feed-card-body">
          <h3 class="feed-card-title">${safeTitle}</h3>
          <p class="feed-card-desc">${safeDesc}</p>
          <div class="feed-card-meta">
            <span><i class="ti ti-help-circle"></i> ${questionsTxt}</span>
            <span><i class="ti ti-message-dots" style="color:var(--primary)"></i> ${responsesTxt}</span>
            <span><i class="ti ti-user"></i> ${escapeHtml(s.ownerName || 'Usuario')}</span>
          </div>
        </div>
        <div class="feed-card-footer">
          <button class="feed-card-btn" onclick="event.stopPropagation();takeSurvey('${s.id}','${s._ownerId || s.ownerId || ''}')">
            ${takeTxt}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// Global Handlers
window.handleSearchInputChange = function(val) {
  _searchQueryText = val;
  clearTimeout(_searchDebounceTimer);
  _searchDebounceTimer = setTimeout(() => {
    applySearchFiltersAndRender();
  }, 200);
};

window.triggerSearchNow = function() {
  applySearchFiltersAndRender();
};

window.setSearchCategoryFilter = function(catId) {
  _activeCategoryFilter = catId;
  document.querySelectorAll('.search-cat-btn[onclick*="setSearchCategoryFilter"]').forEach(btn => {
    const isThis = btn.getAttribute('onclick')?.includes(`'${catId}'`);
    btn.classList.toggle('active', !!isThis);
    if (isThis) {
      try { btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (_) {}
    }
  });
  applySearchFiltersAndRender();
};

window.setSearchStatusFilter = function(st) {
  _activeStatusFilter = st;
  document.querySelectorAll('.search-cat-btn[onclick*="setSearchStatusFilter"]').forEach(btn => {
    const isThis = btn.getAttribute('onclick')?.includes(`'${st}'`);
    btn.classList.toggle('active', !!isThis);
    if (isThis) {
      try { btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (_) {}
    }
  });
  applySearchFiltersAndRender();
};

window.setSearchTypeFilter = function(tp) {
  _activeTypeFilter = tp;
  document.querySelectorAll('.search-cat-btn[onclick*="setSearchTypeFilter"]').forEach(btn => {
    const isThis = btn.getAttribute('onclick')?.includes(`'${tp}'`);
    btn.classList.toggle('active', !!isThis);
    if (isThis) {
      try { btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (_) {}
    }
  });
  applySearchFiltersAndRender();
};

window.setSearchSortOrder = function(ord) {
  _activeSortOrder = ord;
  applySearchFiltersAndRender();
};

window.clearSearchText = function() {
  _searchQueryText = '';
  const input = document.getElementById('search-screen-input');
  if (input) input.value = '';
  applySearchFiltersAndRender();
};

window.resetAllSearchFilters = function() {
  _searchQueryText = '';
  _activeCategoryFilter = 'all';
  _activeStatusFilter = 'active';
  _activeTypeFilter = 'all';
  _activeSortOrder = 'recent';

  const input = document.getElementById('search-screen-input');
  if (input) input.value = '';

  document.querySelectorAll('.search-cat-btn[onclick*="setSearchCategoryFilter"]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('onclick')?.includes("'all'"));
  });
  document.querySelectorAll('.search-cat-btn[onclick*="setSearchStatusFilter"]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('onclick')?.includes("'active'"));
  });
  document.querySelectorAll('.search-cat-btn[onclick*="setSearchTypeFilter"]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('onclick')?.includes("'all'"));
  });

  applySearchFiltersAndRender();
};
