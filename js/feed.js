// ============================================================
// feed.js — Home feed: encuestas públicas, búsqueda, hero
// ============================================================

import { getPublicSurveys, hexToRgb } from './data.js';
import { t, getLanguage } from './i18n.js?v=3';

// ============================================================
// RENDER HOME SCREEN
// ============================================================

function getFaqItems(lang) {
  if (lang === 'en') {
    return [
      {
        q: 'Is OPPROS really free to use?',
        a: 'Yes, completely free. You can create as many surveys, quizzes, or personality tests as you want, share them anywhere, and collect responses without response caps or monthly subscription fees.'
      },
      {
        q: 'Do people need to sign in to answer my survey?',
        a: 'No. Anyone can answer directly from their phone, tablet, or PC without creating an account. If you want to prevent someone from voting twice, you can toggle the "One response per Google account" option.'
      },
      {
        q: 'Can I set up quizzes that grade themselves automatically?',
        a: 'Yes. In Quiz Mode, you mark which answer is correct and assign point values. You can also set a countdown timer with automatic submission when time runs out, and customize result messages based on final scores.'
      },
      {
        q: 'How do personality or profile tests work?',
        a: 'You can enable Profile Test mode to assign each answer choice to a specific archetype or profile (such as leadership styles or personality traits). OPPROS totals the points, identifies the respondent’s dominant profile, and displays their affinity breakdown at the end.'
      },
      {
        q: 'Can I show or hide questions based on earlier answers?',
        a: 'Yes. You can add logic rules to any question to display it only when a respondent picked a specific answer earlier. This keeps questionnaires short and relevant for each person.'
      },
      {
        q: 'Can I embed a survey directly into my own website?',
        a: 'Yes. You can embed any survey as an inline responsive frame, a popup window, or a floating corner widget with a simple snippet of code that adjusts its height automatically.'
      },
      {
        q: 'How can I keep my survey private?',
        a: 'You have three options: Public (listed on the community feed), Private link (accessible only to people who have your direct link), or Restricted (only specific email addresses you authorize can open and answer it).'
      },
      {
        q: 'Can I download the answers to an Excel spreadsheet?',
        a: 'Yes. From the analytics dashboard, you can review live charts, response completion rates, average duration, and export the complete raw response table to Excel (.xlsx) or CSV with one click.'
      }
    ];
  }

  // Spanish (default)
  return [
    {
      q: '¿OPPROS es realmente gratis?',
      a: 'Sí, totalmente gratis. Podés crear todas las encuestas, cuestionarios con puntaje o tests de perfiles que necesites, compartirlos y recibir respuestas sin límites de participación ni tarifas mensuales.'
    },
    {
      q: '¿La gente necesita crearse una cuenta para responder?',
      a: 'No. Cualquier persona puede entrar desde su celular o computadora y responder directamente sin registrarse. Solo si vos querés asegurarte de que nadie responda dos veces, podés activar la opción de requerir 1 respuesta por cuenta de Google.'
    },
    {
      q: '¿Cómo funcionan los exámenes o quizzes con corrección automática?',
      a: 'Activás el Modo Quiz, marcás cuál es la opción correcta y cuántos puntos vale cada una. También podés poner un temporizador con entrega automática al terminar el tiempo y configurar mensajes según el puntaje alcanzado (por ejemplo: aprobado, excelente o reprobado).'
    },
    {
      q: '¿Cómo funcionan los tests de perfiles y personajes?',
      a: 'Podés activar la opción de Test de Perfiles y asignarle un perfil a cada respuesta (por ejemplo: estilos de liderazgo, roles en un equipo o qué personaje sos). Al terminar, el sistema calcula qué perfil obtuvo más afinidad y le muestra el resultado con su descripción y porcentaje.'
    },
    {
      q: '¿Puedo hacer que ciertas preguntas aparezcan solo según lo que respondió antes?',
      a: 'Sí. Con la lógica condicional podés indicar que una pregunta solo se muestre si el participante eligió una opción determinada antes. Así el cuestionario se adapta a cada persona y no se hace largo ni repetitivo.'
    },
    {
      q: '¿Puedo poner una encuesta adentro de mi propia página web?',
      a: 'Sí. Podés insertarla como un bloque integrado en tu página, como ventana emergente o como un botón flotante en una esquina. Se adapta sola a la pantalla del celular y no necesita barras de desplazamiento raras.'
    },
    {
      q: '¿Quién puede ver mi encuesta y cómo controlo la privacidad?',
      a: 'Vos elegís: podés hacerla Pública (para que aparezca en la página principal), Privada con enlace (solo la ven las personas a las que les mandes el link) o Restringida (solo los correos que vos autorices expresamente).'
    },
    {
      q: '¿Puedo descargar todas las respuestas a Excel?',
      a: 'Sí. Desde tu panel de análisis podés ver gráficos en tiempo real, tasas de respuesta y descargar toda la planilla completa en formato Excel (.xlsx) o CSV cuando quieras.'
    }
  ];
}

export async function renderHomeScreen() {
  const screen = document.getElementById('home-screen');
  if (!screen) return;

  const content = document.getElementById('home-dynamic-content');
  if (!content) return;

  const currentLang = typeof getLanguage === 'function' ? getLanguage() : 'es';
  const faqItems = getFaqItems(currentLang);

  content.innerHTML = `
    <div class="home-sections">

      <!-- SEARCH BAR -->
      <div class="search-wrap">
        <div class="search-bar">
          <i class="ti ti-search" style="color:var(--text3);font-size:18px"></i>
          <input type="text" id="feed-search" placeholder="${t('feed.searchPlaceholder')}" oninput="filterFeed(this.value)" autocomplete="off">
        </div>
      </div>

      <!-- MOBILE-ONLY TUTORIAL BANNER -->
      <a href="tutorial.html" class="mobile-tutorial-banner">
        <div style="width:40px;height:40px;flex-shrink:0;border-radius:10px;background:var(--primary);display:flex;align-items:center;justify-content:center;color:#fff;font-size:18px">
          <i class="ti ti-book"></i>
        </div>
        <div style="flex:1;min-width:0">
          <div style="font-size:13.5px;font-weight:800;color:var(--text);margin-bottom:2px">Guía completa de OPPROS</div>
          <div style="font-size:12px;color:var(--text3);line-height:1.4">Aprende a crear encuestas, tests, quizzes y más →</div>
        </div>
        <i class="ti ti-chevron-right" style="color:var(--primary);font-size:18px;flex-shrink:0"></i>
      </a>

      <!-- FEATURED / RECENT PUBLIC SURVEYS (CARRUSEL INFINITO) -->
      <!-- FEATURED / RECENT PUBLIC SURVEYS -->
      <div class="feed-section" id="public-feed-grid">
        <div class="section-header" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <h2><i class="ti ti-sparkles" style="color:var(--primary);font-size:20px"></i> ${t('feed.latestSurveys') || t('feed.popularSurveys')}</h2>
          <div style="display:flex;align-items:center;gap:10px">
            <span class="text-muted" id="feed-count"></span>
            <!-- Controles de navegaciÃ³n en cabecera para Desktop -->
            <div class="feed-carousel-header-controls" style="display:flex;align-items:center;gap:6px">
              <button type="button" class="nav-btn carousel-ctrl-btn" onclick="moveFeedCarousel(-1)" title="Anterior" aria-label="Anterior">
                <i class="ti ti-chevron-left"></i>
              </button>
              <button type="button" class="nav-btn carousel-ctrl-btn" onclick="moveFeedCarousel(1)" title="Siguiente" aria-label="Siguiente">
                <i class="ti ti-chevron-right"></i>
              </button>
            </div>
          </div>
        </div>

        <!-- 1. CARRUSEL DESKTOP: Pantallas medianas y grandes (tandas de 3 encuestas) -->
        <div class="feed-carousel-wrapper feed-carousel-desktop" id="feed-carousel-wrapper-desktop" onmouseenter="pauseFeedCarousel()" onmouseleave="resumeFeedCarousel()">
          <div class="feed-carousel-container">
            <button type="button" class="feed-carousel-arrow prev" id="feed-carousel-prev-desktop" onclick="moveFeedCarousel(-1)" aria-label="Anterior" title="Anterior">
              <i class="ti ti-chevron-left"></i>
            </button>
            <div class="feed-carousel-viewport">
              <div id="public-feed-carousel-desktop" class="feed-carousel-track desktop-track">
                ${renderSkeletonCards(3)}
              </div>
            </div>
            <button type="button" class="feed-carousel-arrow next" id="feed-carousel-next-desktop" onclick="moveFeedCarousel(1)" aria-label="Siguiente" title="Siguiente">
              <i class="ti ti-chevron-right"></i>
            </button>
          </div>
          <div class="feed-carousel-pagination" id="feed-carousel-pagination-desktop"></div>
        </div>

        <!-- 2. CARRUSEL MÃ“VIL: Pantallas de celular (estrictamente 1 encuesta a la vez, pasan las 9) -->
        <div class="feed-carousel-wrapper feed-carousel-mobile" id="feed-carousel-wrapper-mobile">
          <div class="mobile-carousel-box">
            <div class="mobile-carousel-topbar">
              <span class="mobile-carousel-badge" id="mobile-carousel-counter">
                <i class="ti ti-device-mobile"></i> <span id="mobile-counter-text">1 / 9</span>
              </span>
              <div class="mobile-carousel-actions">
                <button type="button" class="nav-btn carousel-ctrl-btn" onclick="moveFeedCarousel(-1)" aria-label="Anterior" title="Anterior">
                  <i class="ti ti-chevron-left"></i>
                </button>
                <button type="button" class="nav-btn carousel-ctrl-btn" onclick="moveFeedCarousel(1)" aria-label="Siguiente" title="Siguiente">
                  <i class="ti ti-chevron-right"></i>
                </button>
              </div>
            </div>
            <div class="feed-carousel-viewport mobile-viewport" id="mobile-carousel-viewport">
              <div id="public-feed-carousel-mobile" class="feed-carousel-track mobile-track">
                ${renderSkeletonCards(1, true)}
              </div>
            </div>
            <div class="feed-carousel-pagination" id="feed-carousel-pagination-mobile"></div>
          </div>
        </div>

        <!-- BOTONES DE CASOS DE USO (SEO + NAVEGACIÓN RÁPIDA) -->
        <div class="feed-usecases-bar" style="margin-top: 1.5rem; padding: 1.1rem 1.25rem; background: var(--surface); border: 1.5px solid var(--border); border-radius: var(--radius-lg, 10px); display: flex; flex-direction: column; gap: 0.75rem;">
          <div style="font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text3); display: flex; align-items: center; gap: 6px;">
            <i class="ti ti-compass" style="color: var(--primary);"></i>
            <span>${t('feed.useCasesLabel')}</span>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 8px;">
            <a href="para-profesores.html" class="nav-btn" style="text-decoration:none; font-size: 13px;"><i class="ti ti-school"></i><span>${t('feed.useCaseTeachers')}</span></a>
            <a href="para-alumnos.html" class="nav-btn" style="text-decoration:none; font-size: 13px;"><i class="ti ti-backpack"></i><span>${t('feed.useCaseStudents')}</span></a>
            <a href="para-feedback.html" class="nav-btn" style="text-decoration:none; font-size: 13px;"><i class="ti ti-message-heart"></i><span>${t('feed.useCaseFeedback')}</span></a>
            <a href="para-encuestas.html" class="nav-btn" style="text-decoration:none; font-size: 13px;"><i class="ti ti-clipboard-list"></i><span>${t('feed.useCaseSurveys')}</span></a>
            <a href="para-tests.html" class="nav-btn" style="text-decoration:none; font-size: 13px;"><i class="ti ti-trophy"></i><span>${t('feed.useCaseTests')}</span></a>
            <a href="para-autocorreccion.html" class="nav-btn" style="text-decoration:none; font-size: 13px;"><i class="ti ti-checks"></i><span>${t('feed.useCaseAutoGrade')}</span></a>
            <a href="embed-test.html" class="nav-btn" style="text-decoration:none; font-size: 13px;"><i class="ti ti-code"></i><span>${t('feed.useCaseEmbeds')}</span></a>
          </div>
        </div>
      </div>

      <!-- PLATFORM HIGHLIGHTS / FEATURES -->
      <div class="features-highlight-section" style="margin-bottom: 4rem;">
        <div style="text-align: center; max-width: 680px; margin: 0 auto 2.5rem;">
          <h2 style="font-size: 1.6rem; font-weight: 800; margin-bottom: 0.5rem; letter-spacing: -0.02em;">${t('features.sectionTitle')}</h2>
          <p style="color: var(--text3); font-size: 0.95rem;">${t('features.sectionSubtitle')}</p>
        </div>
        <div class="features-grid">
          <div class="uiverse-feature-card">
            <div class="uiverse-border"></div>
            <div class="uiverse-content">
              <div class="uiverse-logo">
                <div class="uiverse-logo-icon"><i class="ti ti-layout-grid"></i></div>
                <div class="uiverse-logo-title">17+ Tipos</div>
                <span class="uiverse-trail"></span>
              </div>
              <h3 class="uiverse-feature-heading">${t('features.f1Title')}</h3>
              <p class="uiverse-feature-desc">${t('features.f1Desc')}</p>
            </div>
            <span class="uiverse-bottom-text">FORMATOS & QUIZZES</span>
          </div>

          <div class="uiverse-feature-card">
            <div class="uiverse-border"></div>
            <div class="uiverse-content">
              <div class="uiverse-logo">
                <div class="uiverse-logo-icon"><i class="ti ti-code"></i></div>
                <div class="uiverse-logo-title">Widgets</div>
                <span class="uiverse-trail"></span>
              </div>
              <h3 class="uiverse-feature-heading">${t('features.f2Title')}</h3>
              <p class="uiverse-feature-desc">${t('features.f2Desc')}</p>
              <a href="embed-test.html" class="uiverse-feature-link">
                <span>${t('features.seeEmbedTutorial')}</span>
              </a>
            </div>
            <span class="uiverse-bottom-text">INTEGRACIÓN WEB</span>
          </div>

          <div class="uiverse-feature-card">
            <div class="uiverse-border"></div>
            <div class="uiverse-content">
              <div class="uiverse-logo">
                <div class="uiverse-logo-icon"><i class="ti ti-chart-dots"></i></div>
                <div class="uiverse-logo-title">Métricas</div>
                <span class="uiverse-trail"></span>
              </div>
              <h3 class="uiverse-feature-heading">${t('features.f3Title')}</h3>
              <p class="uiverse-feature-desc">${t('features.f3Desc')}</p>
            </div>
            <span class="uiverse-bottom-text">ANALYTICS & EXCEL</span>
          </div>

          <div class="uiverse-feature-card">
            <div class="uiverse-border"></div>
            <div class="uiverse-content">
              <div class="uiverse-logo">
                <div class="uiverse-logo-icon"><i class="ti ti-shield-check"></i></div>
                <div class="uiverse-logo-title">Seguridad</div>
                <span class="uiverse-trail"></span>
              </div>
              <h3 class="uiverse-feature-heading">${t('features.f4Title')}</h3>
              <p class="uiverse-feature-desc">${t('features.f4Desc')}</p>
            </div>
            <span class="uiverse-bottom-text">PRIVACIDAD TOTAL</span>
          </div>

          <div class="uiverse-feature-card">
            <div class="uiverse-border"></div>
            <div class="uiverse-content">
              <div class="uiverse-logo">
                <div class="uiverse-logo-icon"><i class="ti ti-git-branch"></i></div>
                <div class="uiverse-logo-title">Flujos</div>
                <span class="uiverse-trail"></span>
              </div>
              <h3 class="uiverse-feature-heading">${t('features.f5Title')}</h3>
              <p class="uiverse-feature-desc">${t('features.f5Desc')}</p>
              <a href="tutorial.html#logica-condicional" class="uiverse-feature-link">
                <span>${t('features.seeLogicTutorial')}</span>
              </a>
            </div>
            <span class="uiverse-bottom-text">LÓGICA CONDICIONAL</span>
          </div>

          <div class="uiverse-feature-card">
            <div class="uiverse-border"></div>
            <div class="uiverse-content">
              <div class="uiverse-logo">
                <div class="uiverse-logo-icon"><i class="ti ti-sparkles"></i></div>
                <div class="uiverse-logo-title">IA Copilot</div>
                <span class="uiverse-trail"></span>
              </div>
              <h3 class="uiverse-feature-heading">${t('features.f6Title')}</h3>
              <p class="uiverse-feature-desc">${t('features.f6Desc')}</p>
              <a href="javascript:void(0)" onclick="downloadGuide()" class="uiverse-feature-link">
                <span>${t('features.seeImportGuide')}</span>
              </a>
            </div>
            <span class="uiverse-bottom-text">ESDL & GENERACIÓN IA</span>
          </div>
        </div>
      </div>

      <!-- FAQ -->
      <div class="faq-section">
        <h2 style="text-align:center;margin-bottom:2rem">${t('feed.faqTitle')}</h2>
        <div class="faq-list" id="faq-list">
          ${faqItems.map((item, i) => `
            <div class="faq-item">
              <button class="faq-question" onclick="toggleFaq(${i})">
                <span>${item.q}</span>
                <i class="ti ti-chevron-down faq-icon" id="faq-icon-${i}"></i>
              </button>
              <div class="faq-answer" id="faq-answer-${i}">${item.a}</div>
            </div>
          `).join('')}
        </div>
      </div>

    </div>
  `;

  // NOVA STUDIO: reemplaza features + FAQ con layout editorial
  if (document.documentElement.getAttribute('data-ui-style') === 'nova') {
    injectNovaHomeLayout(faqItems);
  }

  // Load public surveys async
  loadPublicFeed();
}

// ============================================================
// NOVA STUDIO — LAYOUT EDITORIAL ALTERNATIVO
// Reemplaza features + FAQ con diseño de revista cuando
// data-ui-style="nova" está activo. Solo afecta Nova.
// ============================================================
function injectNovaHomeLayout(faqItems) {
  const container = document.getElementById('home-dynamic-content');
  if (!container) return;

  // ── Sección de features: 2 columnas editoriales ──────────────
  const featuresEl = container.querySelector('.features-highlight-section');
  if (featuresEl) {
    featuresEl.classList.add('nova-features-section');
    featuresEl.innerHTML = `
      <div class="nova-features-label">— ${t('features.sectionTitle')}</div>
      <div class="nova-features-grid">
        <div class="nova-feature-row">
          <div class="nova-feature-num">01</div>
          <div class="nova-feature-body">
            <div class="nova-feature-title">${t('features.f1Title')}</div>
            <div class="nova-feature-desc">${t('features.f1Desc')}</div>
          </div>
          <div class="nova-feature-icon"><i class="ti ti-layout-grid"></i></div>
        </div>
        <div class="nova-feature-row">
          <div class="nova-feature-num">02</div>
          <div class="nova-feature-body">
            <div class="nova-feature-title">${t('features.f2Title')}</div>
            <div class="nova-feature-desc">${t('features.f2Desc')}</div>
            <a href="embed-test.html" class="nova-feature-link">${t('features.seeEmbedTutorial')} →</a>
          </div>
          <div class="nova-feature-icon"><i class="ti ti-code"></i></div>
        </div>
        <div class="nova-feature-row">
          <div class="nova-feature-num">03</div>
          <div class="nova-feature-body">
            <div class="nova-feature-title">${t('features.f3Title')}</div>
            <div class="nova-feature-desc">${t('features.f3Desc')}</div>
          </div>
          <div class="nova-feature-icon"><i class="ti ti-chart-dots"></i></div>
        </div>
        <div class="nova-feature-row">
          <div class="nova-feature-num">04</div>
          <div class="nova-feature-body">
            <div class="nova-feature-title">${t('features.f4Title')}</div>
            <div class="nova-feature-desc">${t('features.f4Desc')}</div>
          </div>
          <div class="nova-feature-icon"><i class="ti ti-shield-check"></i></div>
        </div>
        <div class="nova-feature-row">
          <div class="nova-feature-num">05</div>
          <div class="nova-feature-body">
            <div class="nova-feature-title">${t('features.f5Title')}</div>
            <div class="nova-feature-desc">${t('features.f5Desc')}</div>
            <a href="tutorial.html#logica-condicional" class="nova-feature-link">${t('features.seeLogicTutorial')} →</a>
          </div>
          <div class="nova-feature-icon"><i class="ti ti-git-branch"></i></div>
        </div>
        <div class="nova-feature-row">
          <div class="nova-feature-num">06</div>
          <div class="nova-feature-body">
            <div class="nova-feature-title">${t('features.f6Title')}</div>
            <div class="nova-feature-desc">${t('features.f6Desc')}</div>
            <a href="javascript:void(0)" onclick="downloadGuide()" class="nova-feature-link">${t('features.seeImportGuide')} →</a>
          </div>
          <div class="nova-feature-icon"><i class="ti ti-file-spreadsheet"></i></div>
        </div>
      </div>
    `;
  }

  // ── Sección FAQ: layout editorial de dos columnas ─────────────
  const faqEl = container.querySelector('.faq-section');
  if (faqEl) {
    faqEl.classList.add('nova-faq-section');

    const half = Math.ceil(faqItems.length / 2);
    const leftItems  = faqItems.slice(0, half);
    const rightItems = faqItems.slice(half);

    const renderCol = (items, offset) => items.map((item, i) => {
      const idx = i + offset;
      return `
        <div class="nova-faq-item" id="nova-faq-item-${idx}">
          <button class="nova-faq-question" onclick="toggleNovaFaq(${idx})">
            <span class="nova-faq-q-num">${String(idx + 1).padStart(2, '0')}</span>
            <span class="nova-faq-q-text">${item.q}</span>
            <span class="nova-faq-q-icon">+</span>
          </button>
          <div class="nova-faq-answer" id="nova-faq-answer-${idx}">${item.a}</div>
        </div>`;
    }).join('');

    faqEl.innerHTML = `
      <div class="nova-faq-header">
        <span class="nova-faq-label">— ${t('feed.faqTitle')}</span>
        <h2 class="nova-faq-title">Todo lo que necesitás saber</h2>
      </div>
      <div class="nova-faq-columns">
        <div class="nova-faq-col">${renderCol(leftItems, 0)}</div>
        <div class="nova-faq-col">${renderCol(rightItems, half)}</div>
      </div>
    `;
  }

  // ── Carrusel: overlay de título editorial ─────────────────────
  const feedSection = container.querySelector('.feed-section');
  if (feedSection) {
    feedSection.classList.add('nova-feed-section');
    const header = feedSection.querySelector('.section-header');
    if (header) header.classList.add('nova-section-header');
  }

  // ── Search bar: estilo Nova ────────────────────────────────────
  const searchWrap = container.querySelector('.search-wrap');
  if (searchWrap) searchWrap.classList.add('nova-search-wrap');
}

window.toggleNovaFaq = function(i) {
  const item   = document.getElementById('nova-faq-item-' + i);
  const answer = document.getElementById('nova-faq-answer-' + i);
  if (!item || !answer) return;

  const isOpen = item.classList.contains('open');

  // cerrar todos
  document.querySelectorAll('.nova-faq-item').forEach(el => {
    el.classList.remove('open');
    const a = el.querySelector('.nova-faq-answer');
    if (a) a.style.maxHeight = '0';
    const icon = el.querySelector('.nova-faq-q-icon');
    if (icon) icon.textContent = '+';
  });

  if (!isOpen) {
    item.classList.add('open');
    answer.style.maxHeight = answer.scrollHeight + 'px';
    const icon = item.querySelector('.nova-faq-q-icon');
    if (icon) icon.textContent = '×';
  }
};


// ============================================================
// PUBLIC FEED — CARRUSEL INFINITO (Últimas 9 encuestas, 20s auto-rotate)
// ============================================================

// ============================================================
// PUBLIC FEED â€” CARRUSEL DE ENCUESTAS PÃšBLICAS
// (Desktop: 3 por vista | Celular: 1 por vista, pasan las 9)
// ============================================================

let _rawAllPublicSurveys = [];
let _allPublicSurveys = [];
let _carouselSurveys = [];
let _desktopIndex = 0;
let _mobileIndex = 0;
let _carouselTimer = null;
let _carouselHovered = false;
const CAROUSEL_INTERVAL_MS = 8500; // 8.5s auto-play para lectura cÃ³moda

// Skeleton placeholder para carga de tarjetas en carrusel
export function renderSkeletonCards(count = 3, isMobile = false) {
  const basis = isMobile ? '100%' : '33.333333%';
  return Array.from({ length: count }).map(() => `
    <div class="feed-carousel-slide" style="flex:0 0 ${basis} !important;width:${basis} !important;min-width:${basis} !important;max-width:${basis} !important;box-sizing:border-box !important;padding:0 4px !important;display:flex !important;">
      <div class="skeleton-feed-card" style="width:100%">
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
    </div>
  `).join('');
}

function isMobileMode() {
  return window.innerWidth <= 768;
}

function getDesktopTotalSteps() {
  if (!_carouselSurveys || !_carouselSurveys.length) return 0;
  return Math.ceil(_carouselSurveys.length / 3);
}

function getMobileTotalSteps() {
  if (!_carouselSurveys || !_carouselSurveys.length) return 0;
  return _carouselSurveys.length;
}

async function loadPublicFeed(forceRefresh = false) {
  const trackD = document.getElementById('public-feed-carousel-desktop');
  const trackM = document.getElementById('public-feed-carousel-mobile');
  if (!trackD && !trackM) return;

  // Stale-While-Revalidate: Si ya tenemos encuestas en memoria, actualizamos contador
  if (!forceRefresh && _allPublicSurveys && _allPublicSurveys.length > 0) {
    const count = document.getElementById('feed-count');
    if (count) count.textContent = t('feed.surveysCount', { count: _allPublicSurveys.length, s: _allPublicSurveys.length !== 1 ? 's' : '' });
    renderFeedCarousel(_allPublicSurveys);
  }

  try {
    const surveys = await getPublicSurveys();
    // Ordenar descendente: las mÃ¡s nuevas primero
    const sorted = [...(surveys || [])].sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB - tA;
    });

    _rawAllPublicSurveys = sorted;
    // LÃ­mite estricto: solo las Ãºltimas 9 encuestas pÃºblicas
    _allPublicSurveys = sorted.slice(0, 9);

    const count = document.getElementById('feed-count');
    if (count) count.textContent = t('feed.surveysCount', { count: _allPublicSurveys.length, s: _allPublicSurveys.length !== 1 ? 's' : '' });

    renderFeedCarousel(_allPublicSurveys);
  } catch(e) {
    console.error('Error al cargar feed pÃºblico:', e);
    const emptyMsg = `<p class="text-muted" style="padding:2rem;text-align:center">${t('feed.emptyTitle')}</p>`;
    if (trackD && (!_allPublicSurveys || _allPublicSurveys.length === 0)) trackD.innerHTML = emptyMsg;
    if (trackM && (!_allPublicSurveys || _allPublicSurveys.length === 0)) trackM.innerHTML = emptyMsg;
  }
}

function updateCarouselPosition(animate = true) {
  // 1. Carrusel Desktop (tandas de 3)
  const trackD = document.getElementById('public-feed-carousel-desktop');
  const dSteps = getDesktopTotalSteps();
  if (trackD && dSteps > 0) {
    _desktopIndex = ((_desktopIndex % dSteps) + dSteps) % dSteps;
    trackD.style.transition = animate ? 'transform 0.45s cubic-bezier(0.25, 1, 0.5, 1)' : 'none';
    trackD.style.transform = `translateX(-${_desktopIndex * 100}%)`;

    const dDots = document.querySelectorAll('#feed-carousel-pagination-desktop .feed-carousel-dot');
    dDots.forEach((dot, i) => {
      if (i === _desktopIndex) dot.classList.add('active');
      else dot.classList.remove('active');
    });
  }

  // 2. Carrusel MÃ³vil (1 por 1, pasan las 9)
  const trackM = document.getElementById('public-feed-carousel-mobile');
  const mSteps = getMobileTotalSteps();
  if (trackM && mSteps > 0) {
    _mobileIndex = ((_mobileIndex % mSteps) + mSteps) % mSteps;
    trackM.style.transition = animate ? 'transform 0.4s cubic-bezier(0.25, 1, 0.5, 1)' : 'none';
    trackM.style.transform = `translateX(-${_mobileIndex * 100}%)`;

    const mDots = document.querySelectorAll('#feed-carousel-pagination-mobile .feed-carousel-dot');
    mDots.forEach((dot, i) => {
      if (i === _mobileIndex) dot.classList.add('active');
      else dot.classList.remove('active');
    });

    const counterText = document.getElementById('mobile-counter-text');
    if (counterText) {
      counterText.textContent = `${_mobileIndex + 1} / ${mSteps}`;
    }
  }
}

function updateCarouselPagination() {
  const dSteps = getDesktopTotalSteps();
  const mSteps = getMobileTotalSteps();

  const pagD = document.getElementById('feed-carousel-pagination-desktop');
  if (pagD) {
    pagD.innerHTML = dSteps > 1
      ? Array.from({ length: dSteps }).map((_, i) => `
          <button type="button" class="feed-carousel-dot ${i === _desktopIndex ? 'active' : ''}" onclick="goToFeedSlide(${i}, 'desktop')" aria-label="Tanda ${i + 1}"></button>
        `).join('')
      : '';
  }

  const pagM = document.getElementById('feed-carousel-pagination-mobile');
  if (pagM) {
    pagM.innerHTML = mSteps > 1
      ? Array.from({ length: mSteps }).map((_, i) => `
          <button type="button" class="feed-carousel-dot ${i === _mobileIndex ? 'active' : ''}" onclick="goToFeedSlide(${i}, 'mobile')" aria-label="Encuesta ${i + 1}"></button>
        `).join('')
      : '';
  }

  const counterText = document.getElementById('mobile-counter-text');
  if (counterText && mSteps > 0) {
    counterText.textContent = `${_mobileIndex + 1} / ${mSteps}`;
  }
}

function startCarouselTimer() {
  stopCarouselTimer();
  const mSteps = getMobileTotalSteps();
  const dSteps = getDesktopTotalSteps();
  if (_carouselHovered || (mSteps <= 1 && dSteps <= 1)) return;

  _carouselTimer = setInterval(() => {
    window.moveFeedCarousel(1);
  }, CAROUSEL_INTERVAL_MS);
}

function stopCarouselTimer() {
  if (_carouselTimer) {
    clearInterval(_carouselTimer);
    _carouselTimer = null;
  }
}

function restartCarouselTimer() {
  stopCarouselTimer();
  startCarouselTimer();
}

function setupCarouselListeners() {
  const trackM = document.getElementById('public-feed-carousel-mobile');
  if (trackM && !trackM._carouselInitialized) {
    trackM._carouselInitialized = true;

    let touchStartX = 0;
    let touchStartY = 0;
    let isSwiping = false;

    trackM.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
      isSwiping = false;
      window.pauseFeedCarousel();
    }, { passive: true });

    trackM.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches[0]) {
        const curX = e.touches[0].clientX;
        if (Math.abs(curX - touchStartX) > 10) {
          isSwiping = true;
        }
      }
    }, { passive: true });

    trackM.addEventListener('touchend', (e) => {
      if (e.changedTouches && e.changedTouches[0]) {
        const endX = e.changedTouches[0].clientX;
        const endY = e.changedTouches[0].clientY;
        const diffX = endX - touchStartX;
        const diffY = endY - touchStartY;

        // Desplazar si el swipe horizontal supera 35px y supera al vertical
        if (Math.abs(diffX) > 35 && Math.abs(diffX) > Math.abs(diffY) * 1.2) {
          if (diffX < 0) {
            window.moveFeedCarousel(1);
          } else {
            window.moveFeedCarousel(-1);
          }
        }
      }
      setTimeout(() => { isSwiping = false; }, 120);
      window.resumeFeedCarousel();
    }, { passive: true });

    // Prevenir click accidental en tarjeta al realizar swipe
    trackM.addEventListener('click', (e) => {
      if (isSwiping) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }
}

function renderFeedCarousel(surveys) {
  const trackD = document.getElementById('public-feed-carousel-desktop');
  const trackM = document.getElementById('public-feed-carousel-mobile');
  const prevBtnD = document.getElementById('feed-carousel-prev-desktop');
  const nextBtnD = document.getElementById('feed-carousel-next-desktop');

  stopCarouselTimer();

  // Limitar estrictamente a las Ãºltimas 9 encuestas pÃºblicas
  const list = (surveys || []).slice(0, 9);
  _carouselSurveys = list;

  if (!list.length) {
    const emptyHtml = `
      <div class="empty-state" style="width:100%;margin:2rem 0">
        <i class="ti ti-search-off"></i>
        <h3>${t('feed.emptyTitle')}</h3>
        <p>${t('feed.emptyDesc')}</p>
        <button class="hero-btn white" onclick="requireLoginThenCreate()" style="margin-top:1rem;background:var(--primary);color:white">
          <i class="ti ti-plus"></i> ${t('hero.loggedCreate')}
        </button>
      </div>`;
    if (trackD) {
      trackD.style.transition = 'none';
      trackD.style.transform = 'none';
      trackD.innerHTML = emptyHtml;
    }
    if (trackM) {
      trackM.style.transition = 'none';
      trackM.style.transform = 'none';
      trackM.innerHTML = emptyHtml;
    }
    if (prevBtnD) prevBtnD.style.display = 'none';
    if (nextBtnD) nextBtnD.style.display = 'none';
    updateCarouselPagination();
    return;
  }

  // Generar HTML de diapositivas horizontales con estilos inline infalibles
  const desktopSlidesHtml = list.map(s => `
    <div class="feed-carousel-slide" style="flex:0 0 33.333333% !important;width:33.333333% !important;min-width:33.333333% !important;max-width:33.333333% !important;box-sizing:border-box !important;padding:0 8px !important;display:flex !important;">
      ${renderFeedCard(s)}
    </div>
  `).join('');

  const mobileSlidesHtml = list.map(s => `
    <div class="feed-carousel-slide" style="flex:0 0 100% !important;width:100% !important;min-width:100% !important;max-width:100% !important;box-sizing:border-box !important;padding:0 2px !important;display:flex !important;">
      ${renderFeedCard(s)}
    </div>
  `).join('');

  if (trackD) {
    trackD.style.cssText = "display:flex !important;flex-direction:row !important;flex-wrap:nowrap !important;width:100% !important;will-change:transform;";
    trackD.innerHTML = desktopSlidesHtml;
  }
  if (trackM) {
    trackM.style.cssText = "display:flex !important;flex-direction:row !important;flex-wrap:nowrap !important;width:100% !important;will-change:transform;";
    trackM.innerHTML = mobileSlidesHtml;
  }

  _desktopIndex = 0;
  _mobileIndex = 0;

  setupCarouselListeners();
  updateCarouselPagination();
  updateCarouselPosition(false);

  const dSteps = getDesktopTotalSteps();
  if (prevBtnD) prevBtnD.style.display = dSteps > 1 ? 'flex' : 'none';
  if (nextBtnD) nextBtnD.style.display = dSteps > 1 ? 'flex' : 'none';

  if (list.length > 1) {
    startCarouselTimer();
  }
}

window.moveFeedCarousel = function(direction) {
  if (isMobileMode()) {
    const mSteps = getMobileTotalSteps();
    if (mSteps <= 1) return;
    _mobileIndex = (_mobileIndex + direction + mSteps) % mSteps;
  } else {
    const dSteps = getDesktopTotalSteps();
    if (dSteps <= 1) return;
    _desktopIndex = (_desktopIndex + direction + dSteps) % dSteps;
  }
  updateCarouselPosition(true);
  restartCarouselTimer();
};

window.goToFeedSlide = function(targetIdx, mode) {
  if (mode === 'mobile' || (mode !== 'desktop' && isMobileMode())) {
    const mSteps = getMobileTotalSteps();
    if (mSteps <= 1) return;
    _mobileIndex = Math.max(0, Math.min(targetIdx, mSteps - 1));
  } else {
    const dSteps = getDesktopTotalSteps();
    if (dSteps <= 1) return;
    _desktopIndex = Math.max(0, Math.min(targetIdx, dSteps - 1));
  }
  updateCarouselPosition(true);
  restartCarouselTimer();
};

window.pauseFeedCarousel = function() {
  _carouselHovered = true;
  stopCarouselTimer();
};

window.resumeFeedCarousel = function() {
  _carouselHovered = false;
  const mSteps = getMobileTotalSteps();
  const dSteps = getDesktopTotalSteps();
  if (mSteps > 1 || dSteps > 1) {
    startCarouselTimer();
  }
};

// Reajustar al redimensionar u orientar el dispositivo
let _carouselResizeTimer = null;
window.addEventListener('resize', () => {
  if (_carouselResizeTimer) clearTimeout(_carouselResizeTimer);
  _carouselResizeTimer = setTimeout(() => {
    updateCarouselPosition(false);
  }, 100);
});
window.addEventListener('orientationchange', () => {
  setTimeout(() => {
    updateCarouselPosition(false);
  }, 150);
});

// Helper para sanitizar cadenas HTML
function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderFeedCard(s) {
  const isQuiz = s.isQuiz;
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
  const catKey = s.category && categoryMeta[s.category] ? s.category : 'otros';
  const meta = categoryMeta[catKey];
  const color = s.color || meta.color;
  const rgb = hexToRgb(color);
  const catIcon = meta.icon;

  const ownerLine = s.ownerName
    ? `<span><i class="ti ti-user"></i> ${escapeHtml(s.ownerName)}</span>`
    : '';

  const safeTitle = escapeHtml(s.title);
  const safeDesc = escapeHtml(s.description || t('meta.noDesc'));

  const questionsTxt = t('feed.questionsCount', { count: s.questions?.length||0 });
  const responsesTxt = t('feed.responsesCount', { count: s.responseCount||0 });
  const takeTxt = isQuiz ? `<i class="ti ti-trophy"></i> ${t('feed.takeQuiz')}` : `<i class="ti ti-send"></i> ${t('feed.takeSurvey')}`;
  const rCount = s.responseCount || 0;
  const progressPct = Math.min(100, Math.max(12, Math.round(rCount * 4)));

  return `
    <div class="feed-card card" style="--card-color:${color};--card-accent:${color};--card-accent-rgb:${rgb};--card-glow:rgba(${rgb},0.22);border:1px solid rgba(${rgb},0.22);" onclick="takeSurvey('${s.id}','${s._ownerId || s.ownerId || ''}')">
      <div class="feed-card-header card-header" style="background: linear-gradient(135deg, rgba(${rgb}, 0.15) 0%, rgba(${rgb}, 0.04) 100%);border-bottom:1px solid rgba(${rgb},0.15);">
        <div class="feed-card-icon-badge card-dot" style="background:${color};color:#ffffff;border:none;box-shadow:0 3px 10px rgba(${rgb},0.35);">
          <i class="ti ${catIcon}"></i>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <span class="feed-category-pill" style="border-color:rgba(${rgb}, 0.25);"><i class="ti ${catIcon}"></i> ${t('categories.' + catKey)}</span>
          ${isQuiz ? `<span class="feed-quiz-badge"><i class="ti ti-trophy"></i> Quiz</span>` : ''}
        </div>
      </div>
      <div class="feed-card-body card-body">
        <h3 class="feed-card-title card-title">${safeTitle}</h3>
        <p class="feed-card-desc" style="color:var(--text3);font-size:12.5px;line-height:1.5;margin-bottom:10px;">${safeDesc}</p>
        <div class="feed-card-meta card-meta">
          <span><i class="ti ti-help-circle"></i> ${questionsTxt}</span>
          <span><i class="ti ti-users" style="color:${color}"></i> ${responsesTxt}</span>
          ${ownerLine}
          ${s.closeDate ? `<span><i class="ti ti-calendar"></i> ${t('feed.closesOn', { date: new Date(s.closeDate).toLocaleDateString() })}</span>` : ''}
        </div>
        <div class="card-bar-wrap" style="margin-top:12px;height:3px;background:rgba(${rgb},0.12);border-radius:2px;overflow:hidden">
          <div class="card-bar" style="height:100%;background:${color};width:${progressPct}%;border-radius:2px;"></div>
        </div>
      </div>
      <div class="feed-card-footer card-actions" style="padding:10px 1.25rem 14px;border-top:1px solid var(--border);display:flex;gap:8px;align-items:center;">
        <button class="feed-card-btn card-btn card-btn-primary" style="flex:1;background:rgba(${rgb},0.12);border:1px solid rgba(${rgb},0.3);color:${color};font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px;padding:8px 14px;border-radius:var(--radius);cursor:pointer;transition:all .15s" onclick="event.stopPropagation();takeSurvey('${s.id}','${s._ownerId || s.ownerId || ''}')">
          ${takeTxt}
        </button>
        <button class="feed-card-share card-btn" style="width:38px;height:38px;display:flex;align-items:center;justify-content:center;border-radius:var(--radius);border:1px solid var(--border);background:var(--surface);color:var(--text2);cursor:pointer;transition:all .15s" onclick="event.stopPropagation();shareSurveyFromFeed('${s.id}')" title="${t('feed.share')}">
          <i class="ti ti-share"></i>
        </button>
      </div>
    </div>`;
}

// ============================================================
// SEARCH/FILTER (con debounce para máxima velocidad)
// ============================================================
let _filterTimer = null;
window.filterFeed = function(query) {
  clearTimeout(_filterTimer);
  _filterTimer = setTimeout(() => {
    const q = query.toLowerCase().trim();
    const sourceList = _rawAllPublicSurveys.length ? _rawAllPublicSurveys : _allPublicSurveys;
    const filtered = q
      ? sourceList.filter(s =>
          s.title?.toLowerCase().includes(q) ||
          s.description?.toLowerCase().includes(q) ||
          s.ownerName?.toLowerCase().includes(q)
        ).slice(0, 9)
      : _allPublicSurveys;
    renderFeedCarousel(filtered);
    const count = document.getElementById('feed-count');
    if (count) count.textContent = t('feed.surveysCount', { count: filtered.length, s: filtered.length !== 1 ? 's' : '' });
  }, 100);
};

window.shareSurveyFromFeed = function(id) {
  const survey = (_rawAllPublicSurveys.length ? _rawAllPublicSurveys : _allPublicSurveys).find(s => s.id === id);
  const ownerUid = survey?._ownerId || survey?.ownerId || '';
  const title = survey?.title || 'Encuesta OPPROS';
  if (window.openShareModal) {
    window.openShareModal(id, ownerUid, title);
  } else {
    const url = `${location.origin}${location.pathname}#survey/${ownerUid ? ownerUid + '/' : ''}${id}`;
    navigator.clipboard.writeText(url).then(() => alert('¡Link copiado!\n' + url));
  }
};

// ============================================================
// FAQ TOGGLE
// ============================================================
window.toggleFaq = function(i) {
  const answer = document.getElementById('faq-answer-' + i);
  const icon = document.getElementById('faq-icon-' + i);
  const isOpen = answer ? answer.classList.contains('open') : false;
  document.querySelectorAll('.faq-answer').forEach(a => a.classList.remove('open'));
  document.querySelectorAll('.faq-icon').forEach(ic => ic.style.transform = '');
  if (!isOpen && answer) {
    answer.classList.add('open');
    if (icon) icon.style.transform = 'rotate(180deg)';
  }
};
