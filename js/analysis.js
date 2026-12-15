// ============================================================
// OPPROS — DEDICATED FULL-SCREEN ANALYSIS MODULE (Chart.js)
// ============================================================

import {
  getSurveyById, getResponses, removeResponse, exportSurveyCSV,
  getSurveyFeedback, deleteSurveyFeedback, exportSurveyToExcel,
  exportSurveyAnalyticsCSV, exportUnifiedSurveyCSV, exportResponsesToCSV,
  getCorrectAnswersSet, isAnswerCorrect
} from './data.js';
import { currentUser, isAdmin } from './firebase-config.js';
import { t } from './i18n.js?v=3';

let activeCharts = [];
let currentAnalysisSurvey = null;
let currentAnalysisResponses = [];
let currentAnalysisFeedback = [];
let currentAnalysisTab = 'stats'; // 'stats' | 'responses' | 'feedback'

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function destroyCharts() {
  activeCharts.forEach(c => {
    try { c.destroy(); } catch(e) {}
  });
  activeCharts = [];
}

export async function renderAnalysisScreen(surveyId, ownerUid = null) {
  window._currentAnalysisSurveyId = surveyId;
  destroyCharts();

  const container = document.getElementById('analysis-screen');
  if (!container) return;

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:center;min-height:60vh;color:var(--text3)">
      <div style="text-align:center">
        <i class="ti ti-loader" style="font-size:2.5rem;animation:spin 1s linear infinite;margin-bottom:1rem;color:var(--primary)"></i>
        <p style="font-size:1.1rem;font-weight:500">${t('analysis.loading')}</p>
      </div>
    </div>
  `;
  const ownerPart = ownerUid ? `${ownerUid}/` : '';
  const expectedHash = `#analysis/${ownerPart}${surveyId}`;
  if (!window._navigatingFromHash && location.hash !== expectedHash) {
    location.hash = expectedHash;
  }
  if (window.showScreen) window.showScreen('analysis-screen');

  try {
    const u = currentUser();
    const s = await getSurveyById(surveyId, ownerUid);

    if (!s) {
      container.innerHTML = `
        <div style="max-width:500px;margin:4rem auto;text-align:center;padding:2rem;background:var(--surface);border-radius:var(--radius-lg);border:1px solid var(--border)">
          <i class="ti ti-alert-circle" style="font-size:3rem;color:var(--warning);margin-bottom:1rem"></i>
          <h3>${t('analysis.notFoundTitle')}</h3>
          <p class="text-muted" style="margin-bottom:1.5rem">${t('analysis.notFoundDesc')}</p>
          <button class="nav-btn primary" onclick="appBack('#home')"><i class="ti ti-arrow-left"></i> ${t('survey.backHome')}</button>
        </div>
      `;
      return;
    }

    const isOwner = u ? (s._ownerId === u.uid || s.ownerId === u.uid) : false;
    const isSA = isAdmin();

    // STRICT PRIVACY CHECK: Only Creator or Superadmin can view stats & responses
    if (!isOwner && !isSA) {
      container.innerHTML = `
        <div style="max-width:550px;margin:5rem auto;text-align:center;padding:2.5rem;background:var(--surface);border-radius:var(--radius-lg);box-shadow:0 15px 40px rgba(0,0,0,0.1);border:1px solid var(--border)">
          <div style="width:64px;height:64px;border-radius:50%;background:#FEF2F2;color:#DC2626;display:flex;align-items:center;justify-content:center;margin:0 auto 1.25rem;font-size:2rem">
            <i class="ti ti-lock"></i>
          </div>
          <h2 style="font-size:1.5rem;font-weight:700;margin-bottom:0.5rem;color:var(--text)">${t('analysis.privateAccessTitle')}</h2>
          <p style="color:var(--text2);font-size:14px;line-height:1.6;margin-bottom:1.75rem">
            ${t('analysis.privateAccessDesc')}
          </p>
          <button class="nav-btn primary" onclick="appBack('#home')" style="margin:0 auto;display:inline-flex">
            <i class="ti ti-home"></i> ${t('survey.backHome')}
          </button>
        </div>
      `;
      return;
    }

    // Load responses & anonymous feedback
    const resps = await getResponses(surveyId, s._ownerId || ownerUid);
    let feedbackList = [];
    try {
      feedbackList = await getSurveyFeedback(surveyId, s._ownerId || ownerUid);
    } catch(e) {}

    currentAnalysisSurvey = s;
    currentAnalysisResponses = resps;
    currentAnalysisFeedback = feedbackList;

    // Metrics calculation: average duration & drop-off rate
    const validDurations = resps
      .map(r => Number(r.durationSeconds))
      .filter(d => !isNaN(d) && d > 0);

    let avgDurationStr = '—';
    if (validDurations.length > 0) {
      const avgSec = Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length);
      if (avgSec < 60) {
        avgDurationStr = `${avgSec}s`;
      } else {
        const mins = Math.floor(avgSec / 60);
        const secs = avgSec % 60;
        avgDurationStr = secs > 0 ? `${mins}m ${secs}s` : `${mins} min`;
      }
    }

    let dropOffRateStr = '0%';
    if (s.views && s.views > resps.length) {
      const rate = Math.round(((s.views - resps.length) / s.views) * 100);
      dropOffRateStr = `${rate}%`;
    } else if (resps.length > 0 && s.questions && s.questions.length > 0) {
      const totalExpected = resps.length * s.questions.length;
      let answered = 0;
      resps.forEach(r => {
        const ansObj = r.answers || {};
        s.questions.forEach(q => {
          const a = ansObj[q.id];
          if (a !== undefined && a !== null && a !== '' && (!Array.isArray(a) || a.length > 0)) {
            answered++;
          }
        });
      });
      if (totalExpected > 0) {
        const dropRate = Math.max(0, Math.round(((totalExpected - answered) / totalExpected) * 100));
        dropOffRateStr = `${dropRate}%`;
      }
    }

    // Compute profile test stats if applicable (Leadership, Personality, Characters)
    let profileStats = null;
    if (s.isProfileTest && Array.isArray(s.profileResults) && s.profileResults.length > 0) {
      const counts = {};
      s.profileResults.forEach(p => { if (p?.id) counts[p.id] = 0; });
      let totalAssigned = 0;
      resps.forEach(r => {
        const pid = r.resultProfile?.id;
        if (pid && counts[pid] !== undefined) {
          counts[pid]++;
          totalAssigned++;
        }
      });
      let predominant = null;
      let maxCount = -1;
      s.profileResults.forEach(p => {
        const c = counts[p.id] || 0;
        if (c > maxCount) {
          maxCount = c;
          predominant = p;
        }
      });
      profileStats = {
        counts,
        totalAssigned,
        predominant: maxCount > 0 ? predominant : null
      };
    }

    // Build Top Bar HTML
    const statusLabels = { active: t('status.active'), draft: t('status.draft'), closed: t('status.closed') };
    const statusClasses = { active: 'active', draft: 'draft', closed: 'closed' };
    const safeTitle = escapeHtml(s.title || t('meta.noDesc'));
    const safeDesc = escapeHtml(s.description || '');

    container.innerHTML = `
    <nav>
      <div class="nav-logo" onclick="goToHome()" style="cursor:pointer;display:flex;align-items:center;gap:8px">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0">
          <rect x="2.5" y="2.5" width="19" height="19" rx="6.5" fill="var(--primary)" fill-opacity="0.18" stroke="var(--primary)" stroke-width="2"/>
          <path d="M7.5 12L10.5 15L16.5 8.5" stroke="var(--primary)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span style="font-weight:700;font-size:16px;letter-spacing:-0.02em;color:var(--text)">OPPROS</span>
      </div>
      <button class="nav-btn" onclick="appBack('#profile')" title="${t('actions.back')}"><i class="ti ti-arrow-left"></i><span class="nav-txt"> Volver</span></button>
      <div class="nav-spacer"></div>
      <button class="nav-btn nav-mobile-hide" onclick="openShareModal('${s.id}', '${s._ownerId||''}', '${safeTitle.replace(/'/g, "\\'")}')" title="${t('actions.share')}">
        <i class="ti ti-share"></i><span class="nav-txt"> ${t('actions.share')}</span>
      </button>
      <button class="nav-btn primary" onclick="openExportModal()" title="${t('analysis.exportData') || 'Exportar'}">
        <i class="ti ti-download"></i><span class="nav-txt"> ${t('analysis.exportData') || 'Exportar'}</span>
      </button>
    </nav>

    <div style="max-width:1100px;margin:0 auto;padding:1.5rem 1rem 4rem">
      
      <!-- SURVEY HEADER CARD -->
      <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.5rem;margin-bottom:1.5rem;box-shadow:0 2px 8px rgba(0,0,0,0.04)">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap">
          <div>
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
              <h1 style="font-size:1.5rem;font-weight:700;margin:0;color:var(--text)">${safeTitle}</h1>
              <span class="badge ${statusClasses[s.status]||'draft'}">${statusLabels[s.status]||s.status}</span>
            </div>
            ${safeDesc ? `<p style="color:var(--text2);font-size:14px;margin:0 0 12px">${safeDesc}</p>` : ''}
            <div style="display:flex;gap:16px;font-size:13px;color:var(--text3);flex-wrap:wrap">
              <span><i class="ti ti-help-circle"></i> ${t('feed.questionsCount', { count: s.questions?.length||0 })}</span>
              <span><i class="ti ti-calendar"></i> ${s.createdAt ? new Date(s.createdAt).toLocaleDateString() : ''}</span>
              <span><i class="ti ti-user"></i> ${t('feed.ownerBy', { name: escapeHtml(s.ownerName || 'Tú') })}</span>
              ${s.timeLimit ? `<span><i class="ti ti-alarm"></i> ${Math.round(s.timeLimit/60)} min</span>` : ''}
              ${s.isProfileTest ? `<span style="color:#2563EB;font-weight:600"><i class="ti ti-id-badge"></i> Test de Perfiles</span>` : ''}
            </div>
          </div>
        </div>
      </div>

      <!-- KPI METRICS SUMMARY -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:1rem;margin-bottom:1.5rem">
        <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;display:flex;align-items:center;gap:1rem">
          <div style="width:48px;height:48px;border-radius:12px;background:linear-gradient(135deg, #EEF2FF, #E0E7FF);color:#4F46E5;display:flex;align-items:center;justify-content:center;font-size:1.5rem">
            <i class="ti ti-users"></i>
          </div>
          <div>
            <div style="font-size:1.5rem;font-weight:800;color:var(--text)">${resps.length}</div>
            <div style="font-size:12px;color:var(--text3);font-weight:500">${t('analysis.totalResponses')}</div>
          </div>
        </div>

        <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;display:flex;align-items:center;gap:1rem">
          <div style="width:48px;height:48px;border-radius:12px;background:linear-gradient(135deg, #EFF6FF, #DBEAFE);color:#2563EB;display:flex;align-items:center;justify-content:center;font-size:1.5rem">
            <i class="ti ti-clock"></i>
          </div>
          <div>
            <div style="font-size:1.5rem;font-weight:800;color:var(--text)">${avgDurationStr}</div>
            <div style="font-size:12px;color:var(--text3);font-weight:500">${t('analysis.avgTime')}</div>
          </div>
        </div>

        <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;display:flex;align-items:center;gap:1rem">
          <div style="width:48px;height:48px;border-radius:12px;background:linear-gradient(135deg, #FEF2F2, #FEE2E2);color:#DC2626;display:flex;align-items:center;justify-content:center;font-size:1.5rem">
            <i class="ti ti-trending-down"></i>
          </div>
          <div>
            <div style="font-size:1.5rem;font-weight:800;color:var(--text)">${dropOffRateStr}</div>
            <div style="font-size:12px;color:var(--text3);font-weight:500">${t('analysis.dropOff')}</div>
          </div>
        </div>

        <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;display:flex;align-items:center;gap:1rem">
          <div style="width:48px;height:48px;border-radius:12px;background:linear-gradient(135deg, #FEF3C7, #FDE68A);color:#D97706;display:flex;align-items:center;justify-content:center;font-size:1.5rem">
            <i class="ti ti-message-dots"></i>
          </div>
          <div>
            <div style="font-size:1.5rem;font-weight:800;color:var(--text)">
              ${feedbackList.length}
            </div>
            <div style="font-size:12px;color:var(--text3);font-weight:500">${t('analysis.anonymousFeedback')}</div>
          </div>
        </div>

        ${s.isQuiz ? `
        <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;display:flex;align-items:center;gap:1rem">
          <div style="width:48px;height:48px;border-radius:12px;background:linear-gradient(135deg, #F3E8FF, #E9D5FF);color:#7C3AED;display:flex;align-items:center;justify-content:center;font-size:1.5rem">
            <i class="ti ti-trophy"></i>
          </div>
          <div>
            <div style="font-size:1.5rem;font-weight:800;color:var(--text)">
              ${getQuizAverageScore(resps)} pts
            </div>
            <div style="font-size:12px;color:var(--text3);font-weight:500">${t('analysis.avgQuizScore')}</div>
          </div>
        </div>
        ` : ''}

        ${profileStats ? `
        <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;display:flex;align-items:center;gap:1rem">
          <div style="width:48px;height:48px;border-radius:12px;background:linear-gradient(135deg, #EFF6FF, #DBEAFE);color:#2563EB;display:flex;align-items:center;justify-content:center;font-size:1.5rem">
            <i class="ti ti-id-badge"></i>
          </div>
          <div>
            <div style="font-size:1.2rem;font-weight:800;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px">
              ${escapeHtml(profileStats.predominant?.title || profileStats.predominant?.id || 'Sin datos')}
            </div>
            <div style="font-size:12px;color:var(--text3);font-weight:500">Perfil Predominante</div>
          </div>
        </div>
        ` : ''}
      </div>

      <!-- TABS TOGGLE -->
      <div class="analysis-tabs-bar" style="display:flex;gap:8px;border-bottom:2px solid var(--border);margin-bottom:1.5rem;flex-wrap:wrap">
        <button id="atab-btn-stats" class="analysis-tab-btn active" onclick="switchAnalysisTab('stats')">
          <i class="ti ti-chart-pie"></i> ${t('analysis.tabStats')}
        </button>
        <button id="atab-btn-responses" class="analysis-tab-btn" onclick="switchAnalysisTab('responses')">
          <i class="ti ti-list"></i> ${t('analysis.tabResponses')} (${resps.length})
        </button>
        <button id="atab-btn-feedback" class="analysis-tab-btn" onclick="switchAnalysisTab('feedback')">
          <i class="ti ti-message-dots"></i> ${t('analysis.tabFeedback')} (${feedbackList.length})
        </button>
      </div>

      <!-- TAB CONTENT: STATS & CHARTS -->
      <div id="atab-content-stats" class="analysis-tab-content">
        ${renderQuestionsChartsHTML(s, resps)}
      </div>

      <!-- TAB CONTENT: INDIVIDUAL RESPONSES -->
      <div id="atab-content-responses" class="analysis-tab-content" style="display:none">
        ${renderIndividualResponsesHTML(s, resps, isOwner || isSA)}
      </div>

      <!-- TAB CONTENT: ANONYMOUS FEEDBACK -->
      <div id="atab-content-feedback" class="analysis-tab-content" style="display:none">
        ${renderFeedbackTabHTML(s, feedbackList, isOwner || isSA)}
      </div>

    </div>
  `;

    // Instantiate Chart.js charts after DOM elements are appended
    setTimeout(async () => {
      try {
        await ensureChartLoaded();
        initChartsForSurvey(s, resps);
      } catch (chartErr) {
        console.warn('[analysis] No se pudieron inicializar gráficos:', chartErr);
      }
    }, 50);

  } catch (err) {
    console.error('Error al renderizar pantalla de análisis:', err);
    container.innerHTML = `
      <div style="max-width:550px;margin:4rem auto;text-align:center;padding:2.5rem;background:var(--surface);border-radius:var(--radius-lg);border:1px solid var(--border)">
        <i class="ti ti-alert-triangle" style="font-size:3rem;color:var(--danger);margin-bottom:1rem"></i>
        <h3 style="margin-bottom:0.5rem">Error al cargar el análisis</h3>
        <p class="text-muted" style="margin-bottom:1.5rem">${escapeHtml(err.message || 'Ocurrió un error inesperado al cargar los datos.')}</p>
        <button class="nav-btn primary" onclick="appBack('#profile')"><i class="ti ti-arrow-left"></i> Volver a mi perfil</button>
      </div>
    `;
  }
}

function switchAnalysisTab(tab) {
  currentAnalysisTab = tab;
  document.querySelectorAll('.analysis-tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.analysis-tab-content').forEach(c => c.style.display = 'none');

  const btn = document.getElementById(`atab-btn-${tab}`);
  const content = document.getElementById(`atab-content-${tab}`);
  if (btn) {
    btn.classList.add('active');
    try { btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (_) {}
  }
  if (content) content.style.display = 'block';
}

function getQuizAverageScore(responses) {
  const scores = responses.map(r => r.quizScore).filter(s => typeof s === 'number');
  if (!scores.length) return '0';
  const sum = scores.reduce((a, b) => a + b, 0);
  return (sum / scores.length).toFixed(1);
}

function getPeakHoursHTML(responses) {
  if (!responses || !responses.length) return '';
  let manana = 0, tarde = 0, noche = 0, madrugada = 0;
  responses.forEach(r => {
    if (!r.timestamp) return;
    const h = new Date(r.timestamp).getHours();
    if (h >= 6 && h < 12) manana++;
    else if (h >= 12 && h < 18) tarde++;
    else if (h >= 18 && h < 24) noche++;
    else madrugada++;
  });
  const total = responses.length || 1;
  const pMan = Math.round((manana / total) * 100);
  const pTar = Math.round((tarde / total) * 100);
  const pNoc = Math.round((noche / total) * 100);
  const pMad = Math.round((madrugada / total) * 100);

  return `
    <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.5rem;margin-bottom:1.5rem;box-shadow:0 2px 8px rgba(0,0,0,0.03)">
      <h3 style="font-size:1.1rem;font-weight:700;margin:0 0 1rem;color:var(--text);display:flex;align-items:center;gap:8px">
        <i class="ti ti-clock-play" style="color:var(--primary)"></i> Distribución de Actividad por Horario
      </h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:1rem;text-align:center">
        <div style="background:var(--surface2);padding:1rem;border-radius:12px;border:1px solid var(--border)">
          <div style="font-size:1.5rem;margin-bottom:4px"><i class="ti ti-sun" style="color:#F59E0B"></i></div>
          <div style="font-weight:700;font-size:1.2rem;color:var(--text)">${pMan}%</div>
          <div style="font-size:11px;color:var(--text3)">Mañana (06 - 12h)</div>
          <div style="font-size:11px;color:var(--text2);margin-top:2px">${manana} resp.</div>
        </div>
        <div style="background:var(--surface2);padding:1rem;border-radius:12px;border:1px solid var(--border)">
          <div style="font-size:1.5rem;margin-bottom:4px"><i class="ti ti-sun-high" style="color:#EF4444"></i></div>
          <div style="font-weight:700;font-size:1.2rem;color:var(--text)">${pTar}%</div>
          <div style="font-size:11px;color:var(--text3)">Tarde (12 - 18h)</div>
          <div style="font-size:11px;color:var(--text2);margin-top:2px">${tarde} resp.</div>
        </div>
        <div style="background:var(--surface2);padding:1rem;border-radius:12px;border:1px solid var(--border)">
          <div style="font-size:1.5rem;margin-bottom:4px"><i class="ti ti-moon" style="color:#6366F1"></i></div>
          <div style="font-weight:700;font-size:1.2rem;color:var(--text)">${pNoc}%</div>
          <div style="font-size:11px;color:var(--text3)">Noche (18 - 24h)</div>
          <div style="font-size:11px;color:var(--text2);margin-top:2px">${noche} resp.</div>
        </div>
        <div style="background:var(--surface2);padding:1rem;border-radius:12px;border:1px solid var(--border)">
          <div style="font-size:1.5rem;margin-bottom:4px"><i class="ti ti-stars" style="color:#8B5CF6"></i></div>
          <div style="font-weight:700;font-size:1.2rem;color:var(--text)">${pMad}%</div>
          <div style="font-size:11px;color:var(--text3)">Madrugada (00 - 06h)</div>
          <div style="font-size:11px;color:var(--text2);margin-top:2px">${madrugada} resp.</div>
        </div>
      </div>
    </div>
  `;
}

function getNPSWidgetHTML(survey, responses) {
  const npsQ = (survey.questions || []).find(q => q.type === 'nps');
  if (!npsQ || !responses.length) return '';

  const answers = responses.map(r => Number(r.answers?.[npsQ.id])).filter(v => !isNaN(v));
  if (!answers.length) return '';

  let promoters = 0, passives = 0, detractors = 0;
  answers.forEach(v => {
    if (v >= 9) promoters++;
    else if (v >= 7) passives++;
    else detractors++;
  });

  const total = answers.length;
  const pctProm = Math.round((promoters / total) * 100);
  const pctPass = Math.round((passives / total) * 100);
  const pctDet = Math.round((detractors / total) * 100);
  const npsScore = pctProm - pctDet;
  const scoreColor = npsScore > 50 ? '#10B981' : npsScore > 0 ? '#F59E0B' : '#EF4444';

  return `
    <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.5rem;margin-bottom:1.5rem;box-shadow:0 2px 8px rgba(0,0,0,0.03)">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1rem;flex-wrap:wrap">
        <div>
          <span style="font-size:11px;font-weight:700;color:var(--primary);text-transform:uppercase">Métrica de Lealtad</span>
          <h3 style="font-size:1.2rem;font-weight:700;margin:2px 0 0;color:var(--text)">Net Promoter Score (NPS)</h3>
        </div>
        <div style="font-size:2rem;font-weight:800;color:${scoreColor}">${npsScore > 0 ? '+' : ''}${npsScore} pts</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;text-align:center">
        <div style="background:#ECFDF5;padding:12px;border-radius:10px;border:1px solid #A7F3D0">
          <div style="font-size:1.3rem;font-weight:700;color:#059669">${pctProm}%</div>
          <div style="font-size:12px;color:#047857;font-weight:600">Promotores (9-10)</div>
          <div style="font-size:11px;color:#065F46">${promoters} votos</div>
        </div>
        <div style="background:#FEF3C7;padding:12px;border-radius:10px;border:1px solid #FDE68A">
          <div style="font-size:1.3rem;font-weight:700;color:#D97706">${pctPass}%</div>
          <div style="font-size:12px;color:#B45309;font-weight:600">Pasivos (7-8)</div>
          <div style="font-size:11px;color:#92400E">${passives} votos</div>
        </div>
        <div style="background:#FEF2F2;padding:12px;border-radius:10px;border:1px solid #FECACA">
          <div style="font-size:1.3rem;font-weight:700;color:#DC2626">${pctDet}%</div>
          <div style="font-size:12px;color:#B91C1C;font-weight:600">Detractores (0-6)</div>
          <div style="font-size:11px;color:#991B1B">${detractors} votos</div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// ORIGIN & ACQUISITION CHANNELS HELPERS
// ============================================================
function getOriginDetails(r) {
  const platform = r.platform || (r.origin === 'popup' || r.origin === 'embed' ? r.origin : 'app');
  let channel = r.channel || r.source || (r.origin === 'popup' ? 'popup' : r.origin === 'embed' ? 'embed' : 'direct');

  if (channel === 'fb') channel = 'facebook';
  if (channel === 'twitter') channel = 'x';
  if (channel === 'link' || !channel) channel = 'direct';

  let platformLabel = 'App Web';
  let platformIcon = 'ti ti-device-laptop';
  let platformColor = '#6366F1';

  if (platform === 'embed') {
    platformLabel = 'Embebido (iFrame)';
    platformIcon = 'ti ti-code';
    platformColor = '#0284C7';
  } else if (platform === 'popup') {
    platformLabel = 'Pop-up / Widget';
    platformIcon = 'ti ti-app-window';
    platformColor = '#8B5CF6';
  }

  let channelLabel = 'Enlace directo';
  let channelIcon = 'ti ti-link';
  let channelColor = '#64748B';

  if (channel === 'qr') {
    channelLabel = 'Código QR';
    channelIcon = 'ti ti-qrcode';
    channelColor = '#059669';
  } else if (channel === 'whatsapp') {
    channelLabel = 'WhatsApp';
    channelIcon = 'ti ti-brand-whatsapp';
    channelColor = '#16A34A';
  } else if (channel === 'x') {
    channelLabel = 'X / Twitter';
    channelIcon = 'ti ti-brand-x';
    channelColor = '#0F172A';
  } else if (channel === 'linkedin') {
    channelLabel = 'LinkedIn';
    channelIcon = 'ti ti-brand-linkedin';
    channelColor = '#0284C7';
  } else if (channel === 'facebook') {
    channelLabel = 'Facebook';
    channelIcon = 'ti ti-brand-facebook';
    channelColor = '#2563EB';
  } else if (channel === 'instagram') {
    channelLabel = 'Instagram';
    channelIcon = 'ti ti-brand-instagram';
    channelColor = '#D946EF';
  } else if (channel === 'widget') {
    channelLabel = 'Widget';
    channelIcon = 'ti ti-app-window';
    channelColor = '#7C3AED';
  } else if (channel === 'embed' || channel === 'popup') {
    channelLabel = 'Embebido';
    channelIcon = 'ti ti-code';
    channelColor = '#0284C7';
  } else if (channel !== 'direct') {
    channelLabel = channel;
    channelIcon = 'ti ti-world';
    channelColor = '#475569';
  }

  return {
    platform,
    platformLabel,
    platformIcon,
    platformColor,
    channel,
    channelLabel,
    channelIcon,
    channelColor,
    referrer: r.referrer || null
  };
}

function renderOriginBadges(r) {
  const o = getOriginDetails(r);
  return `
    <div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap">
      <span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;padding:2px 8px;border-radius:12px;background:${o.platformColor}15;color:${o.platformColor};border:1px solid ${o.platformColor}30" title="Plataforma: ${o.platformLabel}">
        <i class="${o.platformIcon}"></i> ${o.platformLabel}
      </span>
      <span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;padding:2px 8px;border-radius:12px;background:${o.channelColor}15;color:${o.channelColor};border:1px solid ${o.channelColor}30" title="Canal: ${o.channelLabel}${o.referrer ? ' (' + escapeHtml(o.referrer) + ')' : ''}">
        <i class="${o.channelIcon}"></i> ${o.channelLabel}
      </span>
    </div>
  `;
}

function getOriginsAndPlatformsHTML(responses) {
  if (!responses || !responses.length) return '';

  const total = responses.length;
  let appCount = 0, embedCount = 0, popupCount = 0;
  const channelCounts = {};

  responses.forEach(r => {
    const o = getOriginDetails(r);
    if (o.platform === 'embed') embedCount++;
    else if (o.platform === 'popup') popupCount++;
    else appCount++;

    const chKey = o.channel;
    if (!channelCounts[chKey]) {
      channelCounts[chKey] = {
        label: o.channelLabel,
        icon: o.channelIcon,
        color: o.channelColor,
        count: 0
      };
    }
    channelCounts[chKey].count++;
  });

  const pApp = Math.round((appCount / total) * 100);
  const pEmb = Math.round((embedCount / total) * 100);
  const pPop = Math.round((popupCount / total) * 100);

  const sortedChannels = Object.values(channelCounts).sort((a, b) => b.count - a.count);

  return `
    <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.5rem;margin-bottom:1.5rem;box-shadow:0 2px 8px rgba(0,0,0,0.03)">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1.25rem;flex-wrap:wrap">
        <div>
          <span style="font-size:11px;font-weight:700;color:var(--primary);text-transform:uppercase;letter-spacing:.05em">Adquisición y Canales</span>
          <h3 style="font-size:1.2rem;font-weight:700;margin:2px 0 0;color:var(--text);display:flex;align-items:center;gap:8px">
            <i class="ti ti-route" style="color:var(--primary)"></i> Origen de las Respuestas
          </h3>
        </div>
        <span class="badge" style="background:var(--surface2);color:var(--text2);border:1px solid var(--border);font-size:12px">
          ${total} ${total === 1 ? 'respuesta' : 'respuestas'}
        </span>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:1.5rem">
        <!-- PLATAFORMAS -->
        <div style="background:var(--surface2);padding:1.25rem;border-radius:12px;border:1px solid var(--border)">
          <div style="font-weight:700;font-size:13px;color:var(--text);margin-bottom:12px;display:flex;align-items:center;gap:6px">
            <i class="ti ti-devices" style="color:var(--primary)"></i> Plataforma de Respuesta
          </div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <!-- App Web -->
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span style="color:var(--text);font-weight:600;display:flex;align-items:center;gap:6px">
                  <i class="ti ti-device-laptop" style="color:#6366F1"></i> App Web (Directa)
                </span>
                <span style="color:var(--text2);font-weight:700">${appCount} <span style="font-weight:400;color:var(--text3)">(${pApp}%)</span></span>
              </div>
              <div style="width:100%;height:6px;background:var(--border);border-radius:99px;overflow:hidden">
                <div style="width:${pApp}%;height:100%;background:#6366F1;border-radius:99px"></div>
              </div>
            </div>

            <!-- Embebido iFrame -->
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span style="color:var(--text);font-weight:600;display:flex;align-items:center;gap:6px">
                  <i class="ti ti-code" style="color:#0284C7"></i> Embebido (iFrame)
                </span>
                <span style="color:var(--text2);font-weight:700">${embedCount} <span style="font-weight:400;color:var(--text3)">(${pEmb}%)</span></span>
              </div>
              <div style="width:100%;height:6px;background:var(--border);border-radius:99px;overflow:hidden">
                <div style="width:${pEmb}%;height:100%;background:#0284C7;border-radius:99px"></div>
              </div>
            </div>

            <!-- Pop-up Modal / Widget -->
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span style="color:var(--text);font-weight:600;display:flex;align-items:center;gap:6px">
                  <i class="ti ti-app-window" style="color:#8B5CF6"></i> Pop-up / Widget Flotante
                </span>
                <span style="color:var(--text2);font-weight:700">${popupCount} <span style="font-weight:400;color:var(--text3)">(${pPop}%)</span></span>
              </div>
              <div style="width:100%;height:6px;background:var(--border);border-radius:99px;overflow:hidden">
                <div style="width:${pPop}%;height:100%;background:#8B5CF6;border-radius:99px"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- CANALES DE LLEGADA -->
        <div style="background:var(--surface2);padding:1.25rem;border-radius:12px;border:1px solid var(--border)">
          <div style="font-weight:700;font-size:13px;color:var(--text);margin-bottom:12px;display:flex;align-items:center;gap:6px">
            <i class="ti ti-click" style="color:var(--primary)"></i> Canal de Llegada (Cómo accedieron)
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:160px;overflow-y:auto;padding-right:4px">
            ${sortedChannels.map(ch => {
              const pct = Math.round((ch.count / total) * 100);
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;background:var(--surface);border:1px solid var(--border);border-radius:8px">
                  <span style="font-size:12px;color:var(--text);font-weight:600;display:inline-flex;align-items:center;gap:6px">
                    <i class="${ch.icon}" style="color:${ch.color};font-size:14px"></i> ${escapeHtml(ch.label)}
                  </span>
                  <div style="display:inline-flex;align-items:center;gap:6px">
                    <span style="font-size:11px;font-weight:700;color:var(--text2)">${ch.count} resp.</span>
                    <span style="font-size:11px;background:var(--surface2);padding:1px 6px;border-radius:6px;color:var(--text3);font-weight:600">${pct}%</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// PROFILE DISTRIBUTION WIDGET
// ============================================================
function getProfileDistributionHTML(survey, responses) {
  if (!survey.isProfileTest || !Array.isArray(survey.profileResults) || !survey.profileResults.length) return '';
  const profiles = survey.profileResults;
  const counts = {};
  profiles.forEach(p => { if (p?.id) counts[p.id] = 0; });
  let totalAssigned = 0;
  responses.forEach(r => {
    const pid = r.resultProfile?.id;
    if (pid && counts[pid] !== undefined) {
      counts[pid]++;
      totalAssigned++;
    }
  });

  return `
    <div class="analysis-question-card" style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.5rem;margin-bottom:1.5rem;box-shadow:0 2px 8px rgba(0,0,0,0.03)">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;margin-bottom:1rem">
        <div>
          <span style="font-size:12px;font-weight:700;color:#2563EB;text-transform:uppercase;letter-spacing:.05em"><i class="ti ti-id-badge"></i> Test de Perfiles / Arquetipos</span>
          <h3 style="font-size:1.2rem;font-weight:700;margin:2px 0 4px;color:var(--text)">Distribución de Perfiles y Resultados</h3>
          <p style="font-size:13px;color:var(--text3);margin:0">Proporción de participantes que obtuvieron cada perfil o personaje.</p>
        </div>
        <span class="badge" style="background:#EFF6FF;color:#2563EB;border:1px solid #BFDBFE;font-size:12px;font-weight:700">
          ${totalAssigned} evaluados
        </span>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:1.5rem;align-items:center">
        <div style="position:relative;height:240px;display:flex;align-items:center;justify-content:center">
          <canvas id="chart-canvas-profiles"></canvas>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px">
          ${profiles.map(p => {
            const count = counts[p.id] || 0;
            const pct = totalAssigned > 0 ? Math.round((count / totalAssigned) * 100) : 0;
            return `
              <div style="background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:10px 12px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                  <span style="font-weight:700;color:var(--text);font-size:13px;display:flex;align-items:center;gap:6px">
                    <span style="width:10px;height:10px;border-radius:50%;background:${p.color || '#2563EB'}"></span>
                    ${escapeHtml(p.title || p.id)}
                  </span>
                  <span style="font-weight:800;color:${p.color || '#2563EB'};font-size:13px">${count} (${pct}%)</span>
                </div>
                ${p.description ? `<p style="font-size:11px;color:var(--text3);margin:0 0 6px;line-height:1.4">${escapeHtml(p.description)}</p>` : ''}
                <div style="height:6px;background:var(--border);border-radius:3px;overflow:hidden">
                  <div style="height:100%;width:${pct}%;background:${p.color || '#2563EB'};border-radius:3px"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// RENDER CHARTS HTML
// ============================================================
function renderQuestionsChartsHTML(survey, responses) {
  if (!responses.length) {
    return `
      <div style="text-align:center;padding:3rem;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg)">
        <i class="ti ti-chart-bar-off" style="font-size:3rem;color:var(--text3);margin-bottom:1rem"></i>
        <h3 style="margin-bottom:0.5rem">Aún no hay respuestas</h3>
        <p class="text-muted">Compartí el enlace de la encuesta para empezar a recopilar datos y gráficos en tiempo real.</p>
      </div>
    `;
  }

  const questions = survey.questions || [];
  const profilesHTML = getProfileDistributionHTML(survey, responses);
  const originsHTML = getOriginsAndPlatformsHTML(responses);
  const peakHoursHTML = getPeakHoursHTML(responses);
  const npsWidgetHTML = getNPSWidgetHTML(survey, responses);

  const questionsHTML = questions.map((q, i) => {
    const qText = escapeHtml(q.text || `Pregunta ${i+1}`);
    const qDesc = escapeHtml(q.description || '');

    return `
      <div class="analysis-question-card" style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.5rem;margin-bottom:1.5rem;box-shadow:0 2px 8px rgba(0,0,0,0.03)">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;margin-bottom:1rem">
          <div>
            <span style="font-size:12px;font-weight:700;color:var(--primary);text-transform:uppercase;letter-spacing:.05em">Pregunta ${i+1}</span>
            <h3 style="font-size:1.2rem;font-weight:700;margin:2px 0 4px;color:var(--text)">${qText}</h3>
            ${qDesc ? `<p style="font-size:13px;color:var(--text3);margin:0">${qDesc}</p>` : ''}
          </div>
          <span class="badge" style="background:var(--surface2);color:var(--text2);border:1px solid var(--border);font-size:12px">
            ${q.type}
          </span>
        </div>

        <div id="q-analysis-body-${q.id}" class="q-analysis-body">
          <!-- Chart Canvas and Summary Table -->
          ${getQuestionAnalysisContentHTML(q, i, responses)}
        </div>
      </div>
    `;
  }).join('');

  return profilesHTML + originsHTML + peakHoursHTML + npsWidgetHTML + questionsHTML;
}

function getQuestionAnalysisContentHTML(q, i, responses) {
  // Extract all non-null answers for this question
  const answers = responses.map(r => r.answers?.[q.id]).filter(a => a !== undefined && a !== null && a !== '');

  if (!answers.length) {
    return `<p class="text-muted" style="font-size:13px;font-style:italic">Sin respuestas registradas para esta pregunta.</p>`;
  }

  // Determine visualization type
  const isPieChartType = ['single', 'yes_no', 'dropdown', 'image_choice', 'likert', 'probabilidad'].includes(q.type) || (q.type === 'quiz' && !q.quizMulti);
  const isBarChartType = ['multi', 'rating', 'nps', 'slider', 'number'].includes(q.type) || (q.type === 'quiz' && q.quizMulti);

  if (isPieChartType || isBarChartType) {
    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:1.5rem;align-items:center">
        <div style="position:relative;width:100%;max-width:380px;margin:0 auto;aspect-ratio:4/3;display:flex;align-items:center;justify-content:center">
          <canvas id="chart-canvas-${q.id}"></canvas>
        </div>
        <div id="chart-legend-${q.id}" style="width:100%">
          ${renderOptionSummaryTable(q, answers)}
        </div>
      </div>
    `;
  }

  // Text / Textarea / Email / Date / Time
  if (['text', 'textarea', 'email', 'date', 'time'].includes(q.type)) {
    const correctSet = getCorrectAnswersSet(q);
    const hasCorrect = q.hasCorrectAnswer || !!q.correctAnswer;
    const accuracyHtml = hasCorrect ? renderAccuracyBox(q, answers) : '';
    return `
      ${accuracyHtml}
      <div style="max-height:300px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:6px">
        ${answers.map(ans => {
          const isCorrect = hasCorrect && isAnswerCorrect(q, ans, correctSet);
          return `
          <div style="padding:10px 14px;background:${isCorrect ? 'var(--success-bg, #ECFDF5)' : 'var(--surface2)'};border-radius:var(--radius);border:1px solid ${isCorrect ? 'var(--success-border, #86EFAC)' : 'var(--border)'};font-size:14px;color:${isCorrect ? 'var(--success-text, #065F46)' : 'var(--text)'};word-break:break-word;display:flex;align-items:center;justify-content:space-between;gap:8px">
            <span style="${isCorrect ? 'color:var(--success-text, #065F46);font-weight:600;' : ''}">${escapeHtml(String(ans))}</span>
            ${isCorrect ? '<span class="correct-badge" style="background:var(--correct-badge-bg, #DCFCE7);color:var(--correct-badge-text, #15803D);border:1px solid var(--success-border, #86EFAC);padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:3px;flex-shrink:0"><i class="ti ti-circle-check"></i> Correcta</span>' : ''}
          </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // Matrix
  if (q.type === 'matrix') {
    const rows = q.matrixRows || [];
    const cols = q.matrixCols || [];
    const accuracyHtml = q.hasCorrectAnswer ? renderAccuracyBox(q, answers) : '';
    return `
      ${accuracyHtml}
      <div style="overflow-x:auto">
        <table class="data-table" style="width:100%;font-size:13px">
          <thead>
            <tr>
              <th>Fila</th>
              ${cols.map(c => `<th>${escapeHtml(c)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => {
              return `<tr>
                <td><strong>${escapeHtml(r)}</strong></td>
                ${cols.map(c => {
                  const count = answers.filter(a => a && ((a.row === r && a.col === c) || a[r] === c)).length;
                  const isCorrectCol = q.hasCorrectAnswer && q.correctAnswers && q.correctAnswers[r] === c;
                  return `<td style="${isCorrectCol ? 'background:var(--correct-row-bg, rgba(16,185,129,0.12));color:var(--success-text, #065F46);font-weight:700;' : ''}">${count} (${answers.length ? Math.round(count/answers.length*100) : 0}%) ${isCorrectCol ? '<span style="font-size:10px;margin-left:2px">✓</span>' : ''}</td>`;
                }).join('')}
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // Ranking
  if (q.type === 'ranking') {
    const items = q.rankingItems || [];
    const accuracyHtml = q.hasCorrectAnswer ? renderAccuracyBox(q, answers) : '';
    const stats = items.map(item => {
      let totalRank = 0;
      let rankCount = 0;
      let firstPlace = 0;
      answers.forEach(arr => {
        if (Array.isArray(arr)) {
          const idx = arr.indexOf(item);
          if (idx >= 0) {
            totalRank += (idx + 1);
            rankCount++;
            if (idx === 0) firstPlace++;
          }
        }
      });
      const avgRank = rankCount > 0 ? (totalRank / rankCount).toFixed(1) : '—';
      return { item, avgRank, firstPlace, rankCount };
    });
    stats.sort((a, b) => (parseFloat(a.avgRank) || 999) - (parseFloat(b.avgRank) || 999));
    return `
      ${accuracyHtml}
      <div style="overflow-x:auto">
        <table class="data-table" style="width:100%;font-size:13px">
          <thead>
            <tr>
              <th style="width:80px">Puesto</th>
              <th>Elemento</th>
              <th style="text-align:center">Posición promedio</th>
              <th style="text-align:center">1º lugar</th>
            </tr>
          </thead>
          <tbody>
            ${stats.map((st, idx) => `
              <tr>
                <td><span class="badge" style="background:var(--surface2);font-weight:700">#${idx + 1}</span></td>
                <td><strong>${escapeHtml(st.item)}</strong></td>
                <td style="text-align:center;font-weight:600">${st.avgRank}</td>
                <td style="text-align:center">${st.firstPlace} (${answers.length ? Math.round(st.firstPlace / answers.length * 100) : 0}%)</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  return `<p class="text-muted" style="font-size:13px">${answers.length} respuestas registradas.</p>`;
}

function renderAccuracyBox(q, answers) {
  const correctSet = getCorrectAnswersSet(q);
  const hasCorrect = q.hasCorrectAnswer || q.type === 'quiz' || !!q.correctAnswer;
  if (!hasCorrect || !answers.length) return '';

  const correctAnswersCount = answers.filter(ans => isAnswerCorrect(q, ans, correctSet)).length;
  const accuracyPct = Math.round((correctAnswersCount / answers.length) * 100);

  return `
    <div class="correct-accuracy-box" style="background:var(--success-bg, #ECFDF5);border:1px solid var(--success-border, #86EFAC);border-radius:10px;padding:10px 14px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
      <div style="display:flex;align-items:center;gap:8px;color:var(--success-text, #166534);font-weight:700;font-size:13px">
        <i class="ti ti-checkup-list" style="font-size:1.2rem;color:var(--success-text, #15803D)"></i>
        <span>${t('analysis.correctAccuracy') || 'Aciertos en opción correcta'}:</span>
      </div>
      <div style="display:flex;align-items:center;gap:6px">
        <span style="font-weight:800;font-size:14px;color:var(--success-text, #14532D)">${correctAnswersCount} / ${answers.length}</span>
        <span style="background:var(--success-text, #15803D);color:var(--surface, #ffffff);padding:2px 8px;border-radius:12px;font-weight:700;font-size:11px">${accuracyPct}%</span>
      </div>
    </div>
  `;
}

function renderOptionSummaryTable(q, answers) {
  let counts = {};
  let totalCount = 0;

  if (q.type === 'quiz') {
    (q.quizOpts || []).forEach((opt, idx) => {
      const label = opt.label || `Opción ${idx+1}`;
      counts[label] = 0;
    });
    answers.forEach(item => {
      if (item && typeof item === 'object') {
        if (item.selectedIdx !== undefined) {
          const opt = q.quizOpts?.[item.selectedIdx];
          const label = opt?.label || (opt !== undefined ? `Opción ${item.selectedIdx+1}` : null);
          if (label) { counts[label] = (counts[label] || 0) + 1; totalCount++; }
        } else if (Array.isArray(item.selectedIdxs)) {
          item.selectedIdxs.forEach(idx => {
            const opt = q.quizOpts?.[idx];
            const label = opt?.label || `Opción ${idx+1}`;
            if (label) { counts[label] = (counts[label] || 0) + 1; totalCount++; }
          });
        }
      } else if (item !== undefined && item !== null) {
        const s = String(item);
        counts[s] = (counts[s] || 0) + 1;
        totalCount++;
      }
    });
  } else if (q.type === 'multi') {
    (q.options || []).forEach(opt => { counts[opt] = 0; });
    answers.forEach(arr => {
      if (Array.isArray(arr)) {
        arr.forEach(val => { counts[val] = (counts[val] || 0) + 1; totalCount++; });
      }
    });
  } else if (['single', 'dropdown', 'yes_no', 'likert', 'probabilidad'].includes(q.type)) {
    const resolvedOpts = q.type === 'likert' ? (q.likertOpts || ['Muy de acuerdo','De acuerdo','Neutral','En desacuerdo','Muy en desacuerdo'])
      : q.type === 'probabilidad' ? (q.probOpts || ['Sí','Probablemente sí','Probablemente no','No'])
      : q.type === 'yes_no' ? ['Sí','No']
      : (q.options || []);
    resolvedOpts.forEach(opt => { counts[opt] = 0; });
    answers.forEach(val => {
      const s = String(val);
      counts[s] = (counts[s] || 0) + 1;
      totalCount++;
    });
  } else if (q.type === 'image_choice') {
    (q.imageOpts || []).forEach((opt, idx) => {
      const label = opt.label || `Imagen ${idx+1}`;
      counts[label] = 0;
    });
    answers.forEach(val => {
      const s = String(val);
      counts[s] = (counts[s] || 0) + 1;
      totalCount++;
    });
  } else if (['rating', 'nps', 'slider', 'number'].includes(q.type)) {
    answers.forEach(val => {
      const num = String(val);
      counts[num] = (counts[num] || 0) + 1;
      totalCount++;
    });
  }

  const palette = ['#C86A08', '#0C6E67', '#127336', '#AF3809', '#A90E33', '#8B48B9', '#C53372', '#5E44C4', '#D97706', '#0F766E'];
  const correctSet = getCorrectAnswersSet(q);
  const hasCorrect = correctSet.size > 0;
  const accuracyBox = renderAccuracyBox(q, answers);

  return `
    ${accuracyBox}
    <table class="data-table" style="width:100%;font-size:13px">
      <thead>
        <tr>
          <th>Opción</th>
          <th style="text-align:right">Respuestas</th>
          <th style="text-align:right">Porcentaje</th>
        </tr>
      </thead>
      <tbody>
        ${Object.keys(counts).map((key, idx) => {
          const count = counts[key];
          const pct = answers.length > 0 ? Math.round((count / answers.length) * 100) : 0;
          const color = palette[idx % palette.length];
          const isCorrect = hasCorrect && (
            correctSet.has(String(key).trim().toLowerCase()) ||
            (['number', 'slider'].includes(q.type) && isAnswerCorrect(q, key, correctSet))
          );
          const correctBadge = isCorrect ? `
            <span class="correct-badge" style="background:var(--correct-badge-bg, #DCFCE7);color:var(--correct-badge-text, #15803D);border:1px solid var(--success-border, #86EFAC);padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;margin-left:6px;display:inline-flex;align-items:center;gap:3px">
              <i class="ti ti-circle-check"></i> ${t('analysis.correctOption') || 'Opción Correcta'}
            </span>
          ` : '';

          return `
            <tr style="${isCorrect ? 'background:var(--correct-row-bg, rgba(16, 185, 129, 0.12));' : ''}">
              <td>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span style="width:12px;height:12px;border-radius:3px;background:${color};display:inline-block;flex-shrink:0"></span>
                  <span style="${isCorrect ? 'color:var(--success-text, #065F46);font-weight:700;' : 'color:var(--text);'}">${escapeHtml(key)}</span>
                  ${correctBadge}
                </div>
              </td>
              <td style="text-align:right;font-weight:600;${isCorrect ? 'color:var(--success-text, #065F46);' : 'color:var(--text);'}">${count}</td>
              <td style="text-align:right;${isCorrect ? 'color:var(--success-text, #065F46);font-weight:600;' : 'color:var(--text2);'}">${pct}%</td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

// ============================================================
// DYNAMIC LOADER FOR CHART.JS (Lazy loading sin bloquear la app)
// ============================================================
export async function ensureChartLoaded() {
  if (typeof window !== 'undefined' && window.Chart) return window.Chart;
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-chartjs]');
    if (existing) {
      if (window.Chart) return resolve(window.Chart);
      existing.addEventListener('load', () => resolve(window.Chart));
      existing.addEventListener('error', () => reject(new Error('Error al cargar Chart.js')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';
    s.setAttribute('data-chartjs', 'true');
    s.onload = () => resolve(window.Chart);
    s.onerror = () => reject(new Error('No se pudo cargar la librería de gráficos Chart.js'));
    document.head.appendChild(s);
  });
}

// ============================================================
// INITIALIZE CHART.JS CANVASES
// ============================================================
function initChartsForSurvey(survey, responses) {
  if (typeof Chart === 'undefined') return;

  const palette = ['#C86A08', '#0C6E67', '#127336', '#AF3809', '#A90E33', '#8B48B9', '#C53372', '#5E44C4', '#D97706', '#0F766E'];
  const isDarkMode = document.documentElement.getAttribute('data-theme') === 'dark';
  const textColor = isDarkMode ? '#E2E8F0' : '#1E293B';

  // Profile Distribution Chart (Leadership, Personality, Characters)
  const profileCanvas = document.getElementById('chart-canvas-profiles');
  if (profileCanvas && survey.isProfileTest && Array.isArray(survey.profileResults) && survey.profileResults.length) {
    const profCounts = {};
    survey.profileResults.forEach(p => { if (p?.id) profCounts[p.id] = 0; });
    responses.forEach(r => {
      const pid = r.resultProfile?.id;
      if (pid && profCounts[pid] !== undefined) profCounts[pid]++;
    });
    const labels = survey.profileResults.map(p => p.title || p.id);
    const dataCounts = survey.profileResults.map(p => profCounts[p.id] || 0);
    const colors = survey.profileResults.map(p => p.color || '#2563EB');

    const profChart = new Chart(profileCanvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data: dataCounts,
          backgroundColor: colors,
          borderWidth: 2,
          borderColor: isDarkMode ? '#1E293B' : '#FFFFFF'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: textColor, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${ctx.raw} respuestas (${responses.length ? Math.round(ctx.raw / responses.length * 100) : 0}%)`
            }
          }
        }
      }
    });
    activeCharts.push(profChart);
  }

  (survey.questions || []).forEach(q => {
    const canvas = document.getElementById(`chart-canvas-${q.id}`);
    if (!canvas) return;

    const answers = responses.map(r => r.answers?.[q.id]).filter(a => a !== undefined && a !== null && a !== '');
    if (!answers.length) return;

    let labels = [];
    let dataCounts = [];

    if (['single', 'dropdown', 'yes_no', 'likert', 'probabilidad'].includes(q.type)) {
      labels = q.type === 'likert' ? (q.likertOpts || ['Muy de acuerdo','De acuerdo','Neutral','En desacuerdo','Muy en desacuerdo'])
        : q.type === 'probabilidad' ? (q.probOpts || ['Sí','Probablemente sí','Probablemente no','No'])
        : q.options || (q.type === 'yes_no' ? ['Sí', 'No'] : []);
      const countMap = {};
      labels.forEach(l => countMap[l] = 0);
      answers.forEach(a => { const s = String(a); countMap[s] = (countMap[s]||0)+1; });
      dataCounts = labels.map(l => countMap[l] || 0);

      const chart = new Chart(canvas, {
        type: 'doughnut',
        data: {
          labels: labels,
          datasets: [{
            data: dataCounts,
            backgroundColor: palette.slice(0, labels.length),
            borderWidth: 2,
            borderColor: isDarkMode ? '#1E293B' : '#FFFFFF'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => ` ${ctx.label}: ${ctx.raw} respuestas (${answers.length ? Math.round(ctx.raw/answers.length*100) : 0}%)`
              }
            }
          }
        }
      });
      activeCharts.push(chart);
    } else if (q.type === 'image_choice') {
      labels = (q.imageOpts || []).map((o, i) => o.label || `Imagen ${i+1}`);
      const countMap = {};
      labels.forEach(l => countMap[l] = 0);
      answers.forEach(a => { const s = String(a); countMap[s] = (countMap[s]||0)+1; });
      dataCounts = labels.map(l => countMap[l] || 0);

      const chart = new Chart(canvas, {
        type: 'doughnut',
        data: {
          labels: labels,
          datasets: [{
            data: dataCounts,
            backgroundColor: palette.slice(0, labels.length),
            borderWidth: 2,
            borderColor: isDarkMode ? '#1E293B' : '#FFFFFF'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } }
        }
      });
      activeCharts.push(chart);
    } else if (q.type === 'multi') {
      labels = q.options || [];
      const countMap = {};
      labels.forEach(l => countMap[l] = 0);
      answers.forEach(arr => {
        if (Array.isArray(arr)) arr.forEach(val => { countMap[val] = (countMap[val]||0)+1; });
      });
      dataCounts = labels.map(l => countMap[l] || 0);

      const chart = new Chart(canvas, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [{
            label: 'Respuestas',
            data: dataCounts,
            backgroundColor: '#4F46E5',
            borderRadius: 6
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: textColor, precision: 0 } },
            y: { ticks: { color: textColor } }
          }
        }
      });
      activeCharts.push(chart);
    } else if (['rating', 'nps', 'slider', 'number'].includes(q.type)) {
      let possibleVals = [];
      if (q.type === 'rating') {
        const stars = q.stars || 5;
        for (let s = 1; s <= stars; s++) possibleVals.push(String(s));
      } else if (q.type === 'nps') {
        for (let i = 0; i <= 10; i++) possibleVals.push(String(i));
      } else {
        possibleVals = Array.from(new Set(answers.map(String))).sort((a,b)=>Number(a)-Number(b));
      }

      labels = possibleVals;
      const countMap = {};
      labels.forEach(l => countMap[l] = 0);
      answers.forEach(a => { const s = String(a); countMap[s] = (countMap[s]||0)+1; });
      dataCounts = labels.map(l => countMap[l] || 0);

      const chart = new Chart(canvas, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [{
            label: 'Respuestas',
            data: dataCounts,
            backgroundColor: '#10B981',
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: textColor } },
            y: { ticks: { color: textColor, precision: 0 } }
          }
        }
      });
      activeCharts.push(chart);
    } else if (q.type === 'quiz') {
      labels = (q.quizOpts || []).map((o, idx) => o.label || `Opción ${idx+1}`);
      const countMap = {};
      labels.forEach(l => countMap[l] = 0);
      answers.forEach(item => {
        if (!item) return;
        if (typeof item === 'object') {
          if (item.selectedIdx !== undefined) {
            const opt = q.quizOpts?.[item.selectedIdx];
            const label = opt?.label || labels[item.selectedIdx];
            if (label) countMap[label] = (countMap[label] || 0) + 1;
          } else if (Array.isArray(item.selectedIdxs)) {
            item.selectedIdxs.forEach(idx => {
              const opt = q.quizOpts?.[idx];
              const label = opt?.label || labels[idx];
              if (label) countMap[label] = (countMap[label] || 0) + 1;
            });
          }
        }
      });
      dataCounts = labels.map(l => countMap[l] || 0);

      const isMulti = !!q.quizMulti;
      if (isMulti) {
        const chart = new Chart(canvas, {
          type: 'bar',
          data: {
            labels: labels,
            datasets: [{
              label: 'Respuestas',
              data: dataCounts,
              backgroundColor: '#6366F1',
              borderRadius: 6
            }]
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { ticks: { color: textColor, precision: 0 } },
              y: { ticks: { color: textColor } }
            }
          }
        });
        activeCharts.push(chart);
      } else {
        const chart = new Chart(canvas, {
          type: 'doughnut',
          data: {
            labels: labels,
            datasets: [{
              data: dataCounts,
              backgroundColor: palette.slice(0, labels.length),
              borderWidth: 2,
              borderColor: isDarkMode ? '#1E293B' : '#FFFFFF'
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (ctx) => ` ${ctx.label}: ${ctx.raw} respuestas (${answers.length ? Math.round(ctx.raw/answers.length*100) : 0}%)`
                }
              }
            }
          }
        });
        activeCharts.push(chart);
      }
    }
  });
}

// ============================================================
// RENDER INDIVIDUAL RESPONSES
// ============================================================
function renderIndividualResponsesHTML(survey, responses, canDelete) {
  if (!responses || !responses.length) {
    return `
      <div style="text-align:center;padding:3rem;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg)">
        <i class="ti ti-inbox" style="font-size:3rem;color:var(--text3);margin-bottom:1rem"></i>
        <h3 style="margin-bottom:0.5rem">Sin respuestas registradas</h3>
      </div>
    `;
  }

  const tableHTML = `
    <!-- FULL SUMMARY MATRIX TABLE FOR PRINT & EXCEL VIEW -->
    <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;margin-bottom:1.5rem;overflow-x:auto;box-shadow:0 2px 8px rgba(0,0,0,0.03)">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1rem;flex-wrap:wrap">
        <h3 style="font-size:1.1rem;font-weight:700;margin:0;color:var(--text);display:flex;align-items:center;gap:8px">
          <i class="ti ti-table" style="color:var(--primary)"></i> Tabla Matriz de Respuestas Completa
        </h3>
        <div style="display:flex;gap:8px">
          <button class="btn-sm" onclick="openExportModal()" style="background:var(--primary);color:white;border:none;display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:var(--radius-md);cursor:pointer;font-weight:600">
            <i class="ti ti-download"></i> ${t('analysis.exportData') || 'Exportar Datos'}
          </button>
        </div>
      </div>
      
      <table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left">
        <thead>
          <tr style="background:var(--surface2);border-bottom:2px solid var(--border)">
            <th style="padding:10px 12px;font-weight:700;color:var(--text);width:40px">#</th>
            <th style="padding:10px 12px;font-weight:700;color:var(--text)">Fecha</th>
            <th style="padding:10px 12px;font-weight:700;color:var(--text)">Duración</th>
            <th style="padding:10px 12px;font-weight:700;color:var(--text)">Usuario</th>
            <th style="padding:10px 12px;font-weight:700;color:var(--text);white-space:nowrap">Plataforma / Canal</th>
            ${survey.isQuiz ? `<th style="padding:10px 12px;font-weight:700;color:var(--text)">Puntaje</th>` : ''}
            ${survey.isProfileTest ? `<th style="padding:10px 12px;font-weight:700;color:var(--text)">Perfil Obtenido</th>` : ''}
            ${(survey.questions||[]).map((q, idx) => `<th style="padding:10px 12px;font-weight:700;color:var(--text);min-width:140px">P${idx+1}. ${escapeHtml(q.text||'Pregunta')}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${responses.map((r, i) => `
            <tr style="border-bottom:1px solid var(--border)">
              <td style="padding:10px 12px;font-weight:700;color:var(--primary)">${i+1}</td>
              <td style="padding:10px 12px;color:var(--text2);white-space:nowrap">${new Date(r.timestamp).toLocaleDateString('es')} ${new Date(r.timestamp).toLocaleTimeString('es', {hour:'2-digit',minute:'2-digit'})}</td>
              <td style="padding:10px 12px;color:var(--text3);white-space:nowrap">${r.durationSeconds ? r.durationSeconds + 's' : 'N/A'}</td>
              <td style="padding:10px 12px;font-weight:600;color:var(--text)">${escapeHtml(r.userName || 'Anónimo')}</td>
              <td style="padding:10px 12px;white-space:nowrap">${renderOriginBadges(r)}</td>
              ${survey.isQuiz ? `<td style="padding:10px 12px;font-weight:700;color:var(--primary)">${r.quizScore !== undefined ? r.quizScore : 0} pts</td>` : ''}
              ${survey.isProfileTest ? `
                <td style="padding:10px 12px;white-space:nowrap">
                  ${r.resultProfile ? `<span style="background:${r.resultProfile.color || '#2563EB'}18;color:${r.resultProfile.color || '#2563EB'};font-size:11px;font-weight:700;padding:2px 8px;border-radius:12px;border:1px solid ${r.resultProfile.color || '#2563EB'}40"><i class="ti ti-id-badge"></i> ${escapeHtml(r.resultProfile.title || r.resultProfile.id)}</span>` : '<span style="color:var(--text3)">N/A</span>'}
                </td>
              ` : ''}
              ${(survey.questions||[]).map(q => `<td style="padding:10px 12px;color:var(--text2)">${formatAnswerValue(q, r.answers?.[q.id])}</td>`).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  const cardsHTML = `
    <div style="display:flex;flex-direction:column;gap:1rem">
      ${responses.map((r, idx) => {
        const dateStr = r.timestamp ? new Date(r.timestamp).toLocaleString('es') : 'Fecha desconocida';
        const userLabel = r.userEmail ? escapeHtml(r.userEmail) : 'Anónimo / Sin login';
        const quizBadge = survey.isQuiz && typeof r.quizScore === 'number'
          ? `<span style="background:#EEF2FF;color:#4338CA;border:1px solid #C7D2FE;font-size:12px;font-weight:700;padding:2px 8px;border-radius:12px"><i class="ti ti-trophy"></i> ${r.quizScore} pts</span>`
          : '';
        const profileBadge = survey.isProfileTest && r.resultProfile
          ? `<span style="background:${r.resultProfile.color || '#2563EB'}18;color:${r.resultProfile.color || '#2563EB'};border:1px solid ${r.resultProfile.color || '#2563EB'}40;font-size:12px;font-weight:700;padding:2px 8px;border-radius:12px"><i class="ti ti-id-badge"></i> ${escapeHtml(r.resultProfile.title || r.resultProfile.id)}</span>`
          : '';

        return `
          <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;box-shadow:0 2px 6px rgba(0,0,0,0.03)">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1rem;padding-bottom:0.75rem;border-bottom:1px solid var(--border);flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <span style="font-weight:700;font-size:14px;color:var(--primary)">#${responses.length - idx}</span>
                <span style="font-size:13px;font-weight:600;color:var(--text)">${userLabel}</span>
                ${renderOriginBadges(r)}
                ${quizBadge}
                ${profileBadge}
              </div>
              <div style="display:flex;align-items:center;gap:12px">
                <span style="font-size:12px;color:var(--text3)"><i class="ti ti-clock"></i> ${dateStr}</span>
                ${canDelete ? `
                  <button class="btn-sm danger" onclick="doDeleteSingleResponse('${survey.id}', '${r.id}')" title="Eliminar respuesta">
                    <i class="ti ti-trash"></i>
                  </button>
                ` : ''}
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:10px">
              ${(survey.questions || []).map((q, qIdx) => {
                const ans = r.answers?.[q.id];
                const ansText = formatAnswerValue(q, ans);
                return `
                  <div style="font-size:13px">
                    <span style="font-weight:600;color:var(--text2)">P${qIdx+1}. ${escapeHtml(q.text)}:</span>
                    <span style="color:var(--text);margin-left:6px">${ansText}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  return tableHTML + cardsHTML;
}

function shuffleArray(arr) {
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function renderFeedbackTabHTML(survey, feedbackList, canManage) {
  if (!feedbackList || !feedbackList.length) {
    return `
      <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:3rem 1.5rem;text-align:center">
        <i class="ti ti-message-off" style="font-size:3rem;color:var(--text3);margin-bottom:1rem"></i>
        <h3>Todavía no hay comentarios anónimos</h3>
        <p class="text-muted" style="margin-bottom:0">Cuando los encuestados dejen sugerencias u opiniones anónimas al finalizar, aparecerán detalladas en esta sección.</p>
      </div>
    `;
  }

  const shuffledList = shuffleArray(feedbackList);

  return `
    <div style="display:flex;flex-direction:column;gap:1rem">
      <div style="padding:10px 14px;background:var(--success-bg, #ECFDF5);border:1px solid var(--success-border, #BBF7D0);border-radius:8px;font-size:13px;color:var(--success-text, #166534);display:flex;align-items:center;gap:8px">
        <i class="ti ti-shield-check" style="font-size:1.1rem;color:var(--success-text, #166534)"></i>
        <span>Los comentarios son <strong>100% anónimos</strong> y se muestran <strong>desordenados al azar</strong> para proteger la identidad de los participantes.</span>
      </div>
      ${shuffledList.map((f, i) => {
        const textEscaped = escapeHtml(f.text || '');
        return `
          <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.25rem;box-shadow:0 2px 6px rgba(0,0,0,0.02)">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:10px;flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:8px">
                <div style="width:32px;height:32px;border-radius:50%;background:var(--surface2);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;color:var(--text2);font-size:14px">
                  <i class="ti ti-user-secret"></i>
                </div>
                <div>
                  <strong style="font-size:13px;color:var(--text)">Comentario Anónimo</strong>
                  <div style="font-size:11px;color:var(--text3)"><i class="ti ti-dice-5"></i> Orden aleatorio anónimo</div>
                </div>
              </div>
              ${canManage ? `
                <button class="nav-btn danger" onclick="doDeleteFeedbackItem('${survey.id}', '${f.id}')" title="Eliminar comentario">
                  <i class="ti ti-trash"></i> <span class="nav-txt">Eliminar</span>
                </button>
              ` : ''}
            </div>
            <div style="font-size:14px;color:var(--text);line-height:1.6;white-space:pre-wrap;background:var(--bg);padding:12px;border-radius:8px;border:1px solid var(--border)">
              "${textEscaped}"
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

// Global actions for inline event handlers
window.switchAnalysisTab = switchAnalysisTab;
window.printSurveyReport = function() {
  const tabContents = document.querySelectorAll('.analysis-tab-content');
  const previousDisplays = Array.from(tabContents).map(el => el.style.display);

  // Show all tabs so the full report is printed (stats + individual responses + feedback)
  tabContents.forEach(el => { el.style.display = 'block'; });

  // Trigger print
  window.print();

  // Restore active tab view after print
  tabContents.forEach((el, idx) => {
    el.style.display = previousDisplays[idx];
  });
};

window.openExportModal = function() {
  const s = currentAnalysisSurvey;
  const resps = currentAnalysisResponses;
  const fb = currentAnalysisFeedback;

  if (!s) return;
  if (!resps || !resps.length) {
    alert(t('analysis.noResponses') || 'No hay respuestas registradas para exportar.');
    return;
  }

  const existing = document.getElementById('export-modal-overlay');
  if (existing) existing.remove();

  const titleEsc = escapeHtml(s.title || 'Encuesta');

  const modalHtml = `
    <div id="export-modal-overlay" style="position:fixed;inset:0;background:rgba(0,0,0,0.55);backdrop-filter:blur(3px);z-index:5000;display:flex;align-items:center;justify-content:center;padding:1rem" onclick="if(event.target===this) closeExportModal()">
      <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);max-width:560px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,0.25);overflow:hidden;animation:fadeIn 0.2s ease">
        
        <!-- Header -->
        <div style="padding:1.25rem 1.5rem;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;background:var(--surface2)">
          <div style="display:flex;align-items:center;gap:12px">
            <div style="width:40px;height:40px;border-radius:10px;background:rgba(16,185,129,0.15);color:#10B981;display:flex;align-items:center;justify-content:center;font-size:1.4rem">
              <i class="ti ti-download"></i>
            </div>
            <div>
              <h3 style="margin:0;font-size:1.15rem;font-weight:700;color:var(--text)">${t('analysis.exportOptions') || 'Exportar Datos'}</h3>
              <p style="margin:2px 0 0;font-size:12px;color:var(--text3)">${titleEsc} • ${resps.length} respuestas</p>
            </div>
          </div>
          <button onclick="closeExportModal()" style="background:transparent;border:none;color:var(--text3);font-size:1.4rem;cursor:pointer;padding:4px;border-radius:6px;display:flex;align-items:center;justify-content:center" title="Cerrar">
            <i class="ti ti-x"></i>
          </button>
        </div>

        <!-- Body / Options -->
        <div style="padding:1.25rem 1.5rem;display:flex;flex-direction:column;gap:12px;max-height:75vh;overflow-y:auto">
          
          <!-- Option 1: Excel Multi-Sheet (Primary) -->
          <div style="border:2px solid var(--primary);background:var(--surface);border-radius:12px;padding:1rem;display:flex;align-items:center;justify-content:space-between;gap:1rem">
            <div style="display:flex;align-items:flex-start;gap:12px">
              <div style="width:42px;height:42px;border-radius:10px;background:linear-gradient(135deg, #ECFDF5, #D1FAE5);color:#059669;display:flex;align-items:center;justify-content:center;font-size:1.5rem;flex-shrink:0">
                <i class="ti ti-file-spreadsheet"></i>
              </div>
              <div>
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:2px">
                  <strong style="color:var(--text);font-size:14px">${t('analysis.exportExcel') || 'Excel Completo (.xlsx)'}</strong>
                  <span style="background:#10B981;color:white;font-size:10px;font-weight:700;padding:2px 6px;border-radius:8px">RECOMENDADO</span>
                </div>
                <p style="margin:0;font-size:12px;color:var(--text3);line-height:1.4">
                  ${t('analysis.exportExcelDesc') || 'Libro con hojas separadas: Análisis estadístico, Respuestas completas y Comentarios.'}
                </p>
              </div>
            </div>
            <button class="nav-btn primary" style="flex-shrink:0;padding:8px 14px;font-size:13px" onclick="doExportExcel()">
              <i class="ti ti-download"></i> Descargar
            </button>
          </div>

          <!-- Option 2: CSV Respuestas -->
          <div style="border:1px solid var(--border);background:var(--surface2);border-radius:12px;padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:1rem">
            <div style="display:flex;align-items:flex-start;gap:12px">
              <div style="width:38px;height:38px;border-radius:10px;background:#EFF6FF;color:#2563EB;display:flex;align-items:center;justify-content:center;font-size:1.3rem;flex-shrink:0">
                <i class="ti ti-table"></i>
              </div>
              <div>
                <strong style="color:var(--text);font-size:13px">${t('analysis.exportCSVResponses') || 'CSV de Respuestas Individuales (.csv)'}</strong>
                <p style="margin:0;font-size:11px;color:var(--text3);line-height:1.4">
                  ${t('analysis.exportCSVResponsesDesc') || 'Matriz completa encuestado por encuestado para importar en Excel o SPSS.'}
                </p>
              </div>
            </div>
            <button class="nav-btn" style="flex-shrink:0;padding:6px 12px;font-size:12px" onclick="doExportCSVResponses()">
              <i class="ti ti-download"></i> CSV
            </button>
          </div>

          <!-- Option 3: CSV Análisis y Estadísticas -->
          <div style="border:1px solid var(--border);background:var(--surface2);border-radius:12px;padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:1rem">
            <div style="display:flex;align-items:flex-start;gap:12px">
              <div style="width:38px;height:38px;border-radius:10px;background:#F3E8FF;color:#7C3AED;display:flex;align-items:center;justify-content:center;font-size:1.3rem;flex-shrink:0">
                <i class="ti ti-chart-bar"></i>
              </div>
              <div>
                <strong style="color:var(--text);font-size:13px">${t('analysis.exportCSVAnalytics') || 'CSV de Análisis y Estadísticas (.csv)'}</strong>
                <p style="margin:0;font-size:11px;color:var(--text3);line-height:1.4">
                  ${t('analysis.exportCSVAnalyticsDesc') || 'Totales, conteos por opción, porcentajes y promedios de cada pregunta.'}
                </p>
              </div>
            </div>
            <button class="nav-btn" style="flex-shrink:0;padding:6px 12px;font-size:12px" onclick="doExportCSVAnalytics()">
              <i class="ti ti-download"></i> CSV
            </button>
          </div>

          <!-- Option 4: CSV Unificado (Todo en uno) -->
          <div style="border:1px solid var(--border);background:var(--surface2);border-radius:12px;padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:1rem">
            <div style="display:flex;align-items:flex-start;gap:12px">
              <div style="width:38px;height:38px;border-radius:10px;background:#FEF3C7;color:#D97706;display:flex;align-items:center;justify-content:center;font-size:1.3rem;flex-shrink:0">
                <i class="ti ti-file-text"></i>
              </div>
              <div>
                <strong style="color:var(--text);font-size:13px">${t('analysis.exportCSVUnified') || 'CSV Completo Unificado (.csv)'}</strong>
                <p style="margin:0;font-size:11px;color:var(--text3);line-height:1.4">
                  ${t('analysis.exportCSVUnifiedDesc') || 'Un único archivo que reúne el resumen, análisis por pregunta y respuestas.'}
                </p>
              </div>
            </div>
            <button class="nav-btn" style="flex-shrink:0;padding:6px 12px;font-size:12px" onclick="doExportCSVUnified()">
              <i class="ti ti-download"></i> CSV
            </button>
          </div>

          <!-- Option 5: PDF / Imprimir -->
          <div style="border:1px solid var(--border);background:var(--surface2);border-radius:12px;padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:1rem">
            <div style="display:flex;align-items:flex-start;gap:12px">
              <div style="width:38px;height:38px;border-radius:10px;background:#FCE7F3;color:#DB2777;display:flex;align-items:center;justify-content:center;font-size:1.3rem;flex-shrink:0">
                <i class="ti ti-printer"></i>
              </div>
              <div>
                <strong style="color:var(--text);font-size:13px">${t('analysis.exportPDFReport') || 'Reporte para Imprimir o Guardar en PDF'}</strong>
                <p style="margin:0;font-size:11px;color:var(--text3);line-height:1.4">
                  ${t('analysis.exportPDFReportDesc') || 'Documento formal con portada, métricas, desglose de preguntas y tabla matriz.'}
                </p>
              </div>
            </div>
            <button class="nav-btn" style="flex-shrink:0;padding:6px 12px;font-size:12px;background:#2563EB;color:white;border:none" onclick="closeExportModal(); printSurveyReport();">
              <i class="ti ti-printer"></i> PDF
            </button>
          </div>

        </div>

        <!-- Footer -->
        <div style="padding:0.75rem 1.5rem;background:var(--surface2);border-top:1px solid var(--border);display:flex;justify-content:flex-end">
          <button class="nav-btn" onclick="closeExportModal()">Cerrar</button>
        </div>

      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHtml);
  if (window.pushModalHistory) window.pushModalHistory('export-modal');
};

window.closeExportModal = function() {
  const modal = document.getElementById('export-modal-overlay');
  if (modal) modal.remove();
  if (history.state && history.state.modalOpen) {
    history.back();
  }
};

window.doExportExcel = async function() {
  const s = currentAnalysisSurvey;
  const resps = currentAnalysisResponses;
  const fb = currentAnalysisFeedback;
  if (!s || !resps) return;
  closeExportModal();
  await exportSurveyToExcel(s, resps, fb);
};

window.doExportCSVResponses = function() {
  const s = currentAnalysisSurvey;
  const resps = currentAnalysisResponses;
  if (!s || !resps) return;
  closeExportModal();
  exportResponsesToCSV(s, resps);
};

window.doExportCSVAnalytics = function() {
  const s = currentAnalysisSurvey;
  const resps = currentAnalysisResponses;
  if (!s || !resps) return;
  closeExportModal();
  exportSurveyAnalyticsCSV(s, resps);
};

window.doExportCSVUnified = function() {
  const s = currentAnalysisSurvey;
  const resps = currentAnalysisResponses;
  const fb = currentAnalysisFeedback;
  if (!s || !resps) return;
  closeExportModal();
  exportUnifiedSurveyCSV(s, resps, fb);
};

window.copySurveyLink = function(surveyId, ownerUid) {
  const host = window.location.origin + window.location.pathname;
  const link = ownerUid ? `${host}#survey/${ownerUid}/${surveyId}` : `${host}#survey/${surveyId}`;
  navigator.clipboard.writeText(link).then(() => {
    alert('¡Enlace copiado al portapapeles!\n\n' + link);
  }).catch(() => {
    prompt('Copiá este enlace:', link);
  });
};

window.doDeleteSingleResponse = async function(surveyId, responseId) {
  if (!confirm('¿Estás seguro de eliminar esta respuesta? Esta acción no se puede deshacer.')) return;
  try {
    const s = currentAnalysisSurvey;
    await removeResponse(surveyId, responseId, s?._ownerId);
    alert('Respuesta eliminada correctamente.');
    renderAnalysisScreen(surveyId, s?._ownerId);
  } catch (e) {
    alert('Error al eliminar la respuesta: ' + e.message);
  }
};

window.doDeleteFeedbackItem = async function(surveyId, feedbackId) {
  if (!confirm('¿Eliminar este comentario anónimo?')) return;
  try {
    const s = currentAnalysisSurvey;
    await deleteSurveyFeedback(surveyId, feedbackId, s?._ownerId);
    alert('Comentario eliminado.');
    renderAnalysisScreen(surveyId, s?._ownerId);
  } catch (e) {
    alert('Error al eliminar comentario: ' + e.message);
  }
};

window.exportSurveyCSV = exportSurveyCSV;

export function formatAnswerValue(q, ans) {
  if (ans === undefined || ans === null || ans === '') {
    return `<em style="color:var(--text3)">${t('survey.noResponse')}</em>`;
  }

  // Quiz single choice: { selectedIdx: 0, points: 1 }
  if (typeof ans === 'object' && ans !== null && ans.selectedIdx !== undefined) {
    const idx = ans.selectedIdx;
    const opts = q?.quizOpts || q?.options || [];
    const optObj = opts[idx];
    let text = (typeof optObj === 'object' && optObj !== null) ? (optObj.label || optObj.text || `Opción ${idx + 1}`) : (optObj || `Opción ${idx + 1}`);
    const pts = ans.points || 0;
    const isOk = pts > 0;
    const ptsBadge = isOk
      ? `<span class="badge" style="background:var(--correct-badge-bg, rgba(16,185,129,0.15));color:var(--success-text, #059669);border:1px solid var(--success-border, rgba(16,185,129,0.3));font-weight:600;margin-left:6px"><i class="ti ti-check"></i> ${t('survey.correct')} (+${pts} pto${pts !== 1 ? 's' : ''})</span>`
      : `<span class="badge" style="background:rgba(239,68,68,0.12);color:var(--danger, #DC2626);border:1px solid rgba(239,68,68,0.25);font-weight:600;margin-left:6px"><i class="ti ti-x"></i> ${t('survey.incorrect')} (0 ptos)</span>`;
    return `<strong>${escapeHtml(text)}</strong> ${ptsBadge}`;
  }

  // Quiz multi choice: { selectedIdxs: [0, 2], points: 2 }
  if (typeof ans === 'object' && ans !== null && Array.isArray(ans.selectedIdxs)) {
    const opts = q?.quizOpts || q?.options || [];
    const selectedTexts = ans.selectedIdxs.map(idx => {
      const optObj = opts[idx];
      return (typeof optObj === 'object' && optObj !== null) ? (optObj.label || optObj.text || `Opción ${idx + 1}`) : (optObj || `Opción ${idx + 1}`);
    });
    const pts = ans.points || 0;
    const isOk = pts > 0;
    const ptsBadge = isOk
      ? `<span class="badge" style="background:var(--correct-badge-bg, rgba(16,185,129,0.15));color:var(--success-text, #059669);border:1px solid var(--success-border, rgba(16,185,129,0.3));font-weight:600;margin-left:6px"><i class="ti ti-check"></i> +${pts} pto${pts !== 1 ? 's' : ''}</span>`
      : `<span class="badge" style="background:rgba(239,68,68,0.12);color:var(--danger, #DC2626);border:1px solid rgba(239,68,68,0.25);font-weight:600;margin-left:6px"><i class="ti ti-x"></i> 0 ptos</span>`;
    const str = selectedTexts.length ? selectedTexts.join(', ') : 'Ninguna seleccionada';
    return `<strong>${escapeHtml(str)}</strong> ${ptsBadge}`;
  }

  // Matrix: { row: "...", col: "..." }
  if (typeof ans === 'object' && ans !== null && (ans.row !== undefined || ans.col !== undefined)) {
    return `<strong>${escapeHtml(ans.row || '')}</strong> → <span>${escapeHtml(ans.col || '')}</span>`;
  }

  // Array of options
  if (Array.isArray(ans)) {
    return escapeHtml(ans.map(item => typeof item === 'object' ? JSON.stringify(item) : String(item)).join(', '));
  }

  // Generic object fallback
  if (typeof ans === 'object' && ans !== null) {
    if (ans.text) return escapeHtml(ans.text);
    if (ans.label) return escapeHtml(ans.label);
    if (ans.value) return escapeHtml(String(ans.value));
    return escapeHtml(JSON.stringify(ans));
  }

  // Primitive strings, numbers, booleans
  return escapeHtml(String(ans));
}
window.formatAnswerValue = formatAnswerValue;
window._renderAnalysisScreen = (surveyId, ownerUid = null) => renderAnalysisScreen(surveyId, ownerUid);
