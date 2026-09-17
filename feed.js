// ============================================================
// feed.js — Home feed: encuestas públicas, búsqueda, hero
// ============================================================

import { getSurveys, getPublicSurveys, getResponses, getAllResponses } from './data.js';
import { showScreen } from './data.js';
import { currentUser } from './firebase-config.js';
import { t } from './i18n.js';

// ============================================================
// RENDER HOME SCREEN
// ============================================================

export async function renderHomeScreen() {
  const screen = document.getElementById('home-screen');
  if (!screen) return;

  const content = document.getElementById('home-dynamic-content');
  if (!content) return;

  const faqItems = [
    {
      q: '¿Es gratis usar OPPROS?',
      a: 'Sí, OPPROS es completamente gratuito. Podés crear encuestas, recolectar respuestas y ver estadísticas sin ningún costo.'
    },
    {
      q: '¿Necesito una cuenta para responder encuestas?',
      a: 'No necesariamente. Las encuestas públicas pueden responderse sin cuenta. Sin embargo, el creador puede configurar una encuesta para que requiera inicio de sesión, en cuyo caso necesitarás loguearte con Google.'
    },
    {
      q: '¿Necesito cuenta para crear encuestas?',
      a: 'Sí. Para crear y gestionar encuestas necesitás iniciar sesión con Google. Esto permite que tus encuestas estén asociadas a tu perfil y puedas gestionarlas desde cualquier dispositivo.'
    },
    {
      q: '¿Quién puede ver mis encuestas?',
      a: 'Depende de la configuración de privacidad que elijas: <strong>Pública</strong> — aparece en el feed y cualquiera puede responderla. <strong>Privada con link</strong> — solo quienes tengan el link pueden acceder. <strong>Acceso restringido</strong> — solo los emails que vos autoricés pueden responder.'
    },
    {
      q: '¿Mis respuestas son anónimas?',
      a: 'Si respondés sin iniciar sesión, tus respuestas son completamente anónimas. Si iniciaste sesión, el creador de la encuesta puede ver tu nombre y email si así lo configuró.'
    },
    {
      q: '¿Puedo editar mi respuesta después de enviarla?',
      a: 'Solo si el creador de la encuesta habilitó la opción "Permitir editar respuesta". En ese caso, podés volver a tu perfil → Mis respuestas y modificar tu entrada.'
    },
    {
      q: '¿Qué tipos de preguntas puedo crear?',
      a: 'OPPROS soporta más de 15 tipos: texto corto y largo, opción única y múltiple, desplegable, sí/no, deslizador, calificación por estrellas, NPS (0-10), número, fecha, hora, email, elección por imagen, matriz, ranking y quiz/test con puntaje.'
    },
    {
      q: '¿Puedo exportar los resultados?',
      a: 'Sí. Desde tu perfil o el panel de tu encuesta podés descargar todas las respuestas en formato CSV, compatible con Excel, Google Sheets o cualquier herramienta de análisis.'
    },
    {
      q: '¿Mis datos están seguros?',
      a: 'Los datos se almacenan en Firebase (Google Cloud), con cifrado en tránsito y en reposo. Nunca vendemos ni compartimos tus datos con terceros. Podés eliminar tus encuestas y respuestas en cualquier momento.'
    },
    {
      q: '¿Puedo crear un quiz con puntaje?',
      a: 'Sí. Activá el "Modo Test / Quiz" al crear tu encuesta. Podés asignar puntos a cada opción y definir rangos de resultado personalizados que se muestran al finalizar (ej: "Experto: 25-30 pts").'
    },
    {
      q: '¿Puedo limitar el número de respuestas o poner una fecha de cierre?',
      a: 'Sí. Al configurar tu encuesta podés establecer un límite de respuestas (ej: máximo 100) y/o una fecha de cierre automática. La encuesta se cierra automáticamente al alcanzar cualquiera de los dos límites.'
    },
    {
      q: '¿Qué es la lógica condicional?',
      a: 'Es una función que permite mostrar u ocultar preguntas según las respuestas anteriores. Por ejemplo: "Mostrar P3 solo si en P1 respondieron Malo". Así las encuestas se adaptan a cada participante.'
    },
    {
      q: '¿Puedo importar una encuesta generada por IA?',
      a: 'Sí. OPPROS tiene un formato propio llamado ESDL. Descargá la guía de formato, pasásela a ChatGPT, Gemini, Claude o cualquier IA, pedile que genere la encuesta en ese formato y luego importala con un solo clic desde tu perfil o al crear una nueva encuesta.'
    }
  ];

  content.innerHTML = `
    <div class="home-sections">

      <!-- SEARCH BAR -->
      <div class="search-wrap">
        <div class="search-bar">
          <i class="ti ti-search" style="color:var(--text3);font-size:18px"></i>
          <input type="text" id="feed-search" placeholder="${t('feed.searchPlaceholder')}" oninput="filterFeed(this.value)" autocomplete="off">
        </div>
      </div>

      <!-- FEATURED / RECENT PUBLIC SURVEYS -->
      <div class="feed-section">
        <div class="section-header">
          <h2><i class="ti ti-flame" style="color:#F59E0B;font-size:18px"></i> ${t('feed.popularSurveys')}</h2>
          <span class="text-muted" id="feed-count"></span>
        </div>
        <div id="public-feed-grid" class="feed-grid">
          <div class="feed-loading">
            <div class="spinner"></div>
            <p>${t('feed.loading')}</p>
          </div>
        </div>
      </div>

      <!-- HOW IT WORKS -->
      <div class="how-section">
        <h2 style="text-align:center;margin-bottom:2rem">${t('howItWorks.title')}</h2>
        <div class="how-grid">
          <div class="how-card">
            <div class="how-icon"><i class="ti ti-login"></i></div>
            <h3>${t('howItWorks.step1Title')}</h3>
            <p>${t('howItWorks.step1Desc')}</p>
          </div>
          <div class="how-card">
            <div class="how-icon"><i class="ti ti-clipboard-list"></i></div>
            <h3>${t('howItWorks.step2Title')}</h3>
            <p>${t('howItWorks.step2Desc')}</p>
          </div>
          <div class="how-card">
            <div class="how-icon"><i class="ti ti-share"></i></div>
            <h3>${t('howItWorks.step3Title')}</h3>
            <p>${t('howItWorks.step3Desc')}</p>
          </div>
          <div class="how-card">
            <div class="how-icon"><i class="ti ti-chart-bar"></i></div>
            <h3>${t('howItWorks.step4Title')}</h3>
            <p>${t('howItWorks.step4Desc')}</p>
          </div>
        </div>
      </div>

      <!-- PRIVACY TYPES -->
      <div class="privacy-section">
        <h2 style="text-align:center;margin-bottom:2rem">${t('privacy.title')}</h2>
        <div class="privacy-grid">
          <div class="privacy-card">
            <div class="privacy-icon" style="background:#ECFDF5;color:#10B981"><i class="ti ti-world"></i></div>
            <h3>${t('privacy.publicTitle')}</h3>
            <p>${t('privacy.publicDesc')}</p>
          </div>
          <div class="privacy-card">
            <div class="privacy-icon" style="background:#EFF6FF;color:#3B82F6"><i class="ti ti-link"></i></div>
            <h3>${t('privacy.linkTitle')}</h3>
            <p>${t('privacy.linkDesc')}</p>
          </div>
          <div class="privacy-card">
            <div class="privacy-icon" style="background:#FFF7ED;color:#F59E0B"><i class="ti ti-lock"></i></div>
            <h3>${t('privacy.accessTitle')}</h3>
            <p>${t('privacy.accessDesc')}</p>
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

  // Load public surveys async
  loadPublicFeed();
}

// ============================================================
// PUBLIC FEED — F1: shuffle, ownerName, empty state con botón
// ============================================================

let _allPublicSurveys = [];

// Fisher-Yates shuffle
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function loadPublicFeed() {
  const grid = document.getElementById('public-feed-grid');
  if (!grid) return;

  try {
    const surveys = await getPublicSurveys();
    _allPublicSurveys = shuffleArray(surveys);

    const count = document.getElementById('feed-count');
    if (count) count.textContent = t('feed.surveysCount', { count: _allPublicSurveys.length, s: _allPublicSurveys.length !== 1 ? 's' : '' });

    renderFeedGrid(_allPublicSurveys);
  } catch(e) {
    if (grid) grid.innerHTML = `<p class="text-muted">${t('feed.emptyTitle')}</p>`;
  }
}

function renderFeedGrid(surveys) {
  const grid = document.getElementById('public-feed-grid');
  if (!grid) return;

  if (!surveys.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <i class="ti ti-search-off"></i>
        <h3>${t('feed.emptyTitle')}</h3>
        <p>${t('feed.emptyDesc')}</p>
        <button class="hero-btn white" onclick="requireLoginThenCreate()" style="margin-top:1rem;background:var(--primary);color:white">
          <i class="ti ti-plus"></i> ${t('hero.loggedCreate')}
        </button>
      </div>`;
    return;
  }

  grid.innerHTML = surveys.map(s => renderFeedCard(s)).join('');
}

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
  const typeIcons = {
    quiz: 'ti-trophy', text: 'ti-text-size', single: 'ti-circle-dot',
    multi: 'ti-checkbox', rating: 'ti-star', nps: 'ti-chart-line',
    slider: 'ti-adjustments-horizontal'
  };
  const questionTypes = [...new Set((s.questions||[]).map(q => q.type))];
  const mainIcon = typeIcons[questionTypes[0]] || 'ti-clipboard-list';
  const isQuiz = s.isQuiz;
  const colors = ['#C86A08','#0C6E67','#127336','#AF3809','#A90E33','#8B48B9','#C53372','#5E44C4'];
  const color = s.color || colors[Math.abs(s.id?.charCodeAt(0)||0) % colors.length];

  const ownerLine = s.ownerName
    ? `<span><i class="ti ti-user"></i> ${escapeHtml(s.ownerName)}</span>`
    : '';

  const safeTitle = escapeHtml(s.title);
  const safeDesc = escapeHtml(s.description || t('meta.noDesc'));

  const categoryIcons = {
    educacion: 'ti-school', tecnologia: 'ti-device-laptop', negocios: 'ti-briefcase',
    entretenimiento: 'ti-device-gamepad-2', salud: 'ti-heart-rate-monitor',
    opinion: 'ti-speakerphone', ciencia: 'ti-flask', otros: 'ti-box'
  };
  const catKey = s.category && categoryIcons[s.category] ? s.category : 'otros';
  const catLabel = `<i class="ti ${categoryIcons[catKey]}"></i> ${t('categories.' + catKey)}`;

  const questionsTxt = t('feed.questionsCount', { count: s.questions?.length||0 });
  const responsesTxt = t('feed.responsesCount', { count: s.responseCount||0 });
  const takeTxt = isQuiz ? `<i class="ti ti-trophy"></i> ${t('feed.takeQuiz')}` : `<i class="ti ti-send"></i> ${t('feed.takeSurvey')}`;

  return `
    <div class="feed-card" onclick="takeSurvey('${s.id}','${s._ownerId || s.ownerId || ''}')">
      <div class="feed-card-header" style="background:linear-gradient(135deg,${color}22,${color}11)">
        <div class="feed-card-icon" style="color:${color}"><i class="ti ${mainIcon}"></i></div>
        <div style="display:flex;gap:6px;align-items:center">
          <span class="badge" style="font-size:11px;background:var(--surface);color:var(--text2);border:1px solid var(--border)">${catLabel}</span>
          ${isQuiz ? `<span class="feed-quiz-badge"><i class="ti ti-trophy"></i> Quiz</span>` : ''}
        </div>
      </div>
      <div class="feed-card-body">
        <h3 class="feed-card-title">${safeTitle}</h3>
        <p class="feed-card-desc">${safeDesc}</p>
        <div class="feed-card-meta">
          <span><i class="ti ti-help-circle"></i> ${questionsTxt}</span>
          <span><i class="ti ti-message-dots" style="color:var(--primary)"></i> ${responsesTxt}</span>
          ${ownerLine}
          ${s.closeDate ? `<span><i class="ti ti-calendar"></i> ${t('feed.closesOn', { date: new Date(s.closeDate).toLocaleDateString() })}</span>` : ''}
        </div>
      </div>
      <div class="feed-card-footer">
        <button class="feed-card-btn" style="background:${color};color:white" onclick="event.stopPropagation();takeSurvey('${s.id}','${s._ownerId || s.ownerId || ''}')">
          ${takeTxt}
        </button>
        <button class="feed-card-share" onclick="event.stopPropagation();shareSurveyFromFeed('${s.id}')" title="${t('feed.share')}">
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
    const filtered = q
      ? _allPublicSurveys.filter(s =>
          s.title?.toLowerCase().includes(q) ||
          s.description?.toLowerCase().includes(q) ||
          s.ownerName?.toLowerCase().includes(q)
        )
      : _allPublicSurveys;
    renderFeedGrid(filtered);
    const count = document.getElementById('feed-count');
    if (count) count.textContent = t('feed.surveysCount', { count: filtered.length, s: filtered.length !== 1 ? 's' : '' });
  }, 100);
};

window.shareSurveyFromFeed = function(id) {
  const survey = _allPublicSurveys.find(s => s.id === id);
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
