// ============================================================
// profile.js — Perfil de usuario: encuestas propias, respuestas,
//              importar/exportar, análisis propio, superadmin
// ============================================================

import { currentUser, loginWithGoogle, logoutUser, onUserChange, saveUserProfile as saveUserProfileToDb, fetchUserProfile, isAdmin, deleteMyAccountData, reauthenticateWithGoogle, saveGlobalThemeToDb, deleteGlobalThemeFromDb, waitForAuth } from './firebase-config.js';
import { getSurveys, saveSurvey, saveSurveyItem, deleteSurvey, getResponses, getResponsesByUser, uid, exportResponsesToCSV, getSurveysByOwner, getAllSurveysAdmin, getSurveyById } from './data.js';
import { showScreen } from './data.js';
import { parseSurveyText, serializeSurvey } from './parser.js';
import { t } from './i18n.js?v=3';

// ============================================================
// FIRESTORE PROFILE HELPERS
// ============================================================

async function saveUserProfile(profileData) {
  const u = currentUser();
  if (!u) return;
  try {
    await saveUserProfileToDb(profileData);
  } catch (e) {
    console.warn('[profile] Firestore no disponible, usando localStorage como fallback (sin email).');
    const { email: _omit, ...safeData } = profileData;
    localStorage.setItem('oppros_profile_' + u.uid, JSON.stringify(safeData));
  }
}

async function loadUserProfile(uid_param) {
  try {
    const profile = await fetchUserProfile(uid_param);
    if (profile) return profile;
  } catch (e) {
    const stored = localStorage.getItem('oppros_profile_' + uid_param) || localStorage.getItem('opros_profile_' + uid_param);
    if (stored) {
      const parsed = JSON.parse(stored);
      // Intentar sincronizar en background si es el propio usuario
      const me = currentUser ? currentUser() : null;
      if (me && me.uid === uid_param) {
        saveUserProfileToDb(parsed).then(() => {
          localStorage.removeItem('oppros_profile_' + uid_param);
          localStorage.removeItem('opros_profile_' + uid_param);
        }).catch(() => {});
      }
      return parsed;
    }
  }
  return null;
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
// ADMIN THEME PRESETS & 4-CORNER DEGRADE PRESETS
// ============================================================
export const ADMIN_THEME_PRESETS = {
  amber: {
    name: 'Amber Sand',
    desc: 'Cálido, arena y terracota',
    light: { primary: '#C86A08', bg: '#F7F5F0', accent: '#0C6E67' },
    dark:  { primary: '#E07A0B', bg: '#12100E', accent: '#18A398' }
  },
  emerald: {
    name: 'Emerald Teal',
    desc: 'Menta, esmeralda y selva',
    light: { primary: '#0D9488', bg: '#F4F9F8', accent: '#047857' },
    dark:  { primary: '#2DD4BF', bg: '#091716', accent: '#10B981' }
  },
  violet: {
    name: 'Royal Violet',
    desc: 'Púrpura real e índigo',
    light: { primary: '#7C3AED', bg: '#F8F6FF', accent: '#4F46E5' },
    dark:  { primary: '#A78BFA', bg: '#110E1C', accent: '#6366F1' }
  },
  rose: {
    name: 'Crimson Rose',
    desc: 'Carmesí elegante y rosa',
    light: { primary: '#E11D48', bg: '#FAF5F6', accent: '#9F1239' },
    dark:  { primary: '#FB7185', bg: '#1C0D12', accent: '#F43F5E' }
  },
  ocean: {
    name: 'Oceanic Azure',
    desc: 'Azul marino y turquesa',
    light: { primary: '#0284C7', bg: '#F0F9FF', accent: '#0369A1' },
    dark:  { primary: '#38BDF8', bg: '#091926', accent: '#0EA5E9' }
  },
  obsidian: {
    name: 'Nordic Slate',
    desc: 'Grafito minimalista y pizarra',
    light: { primary: '#475569', bg: '#F8FAFC', accent: '#334155' },
    dark:  { primary: '#94A3B8', bg: '#0F172A', accent: '#64748B' }
  },
  sunset: {
    name: 'Sunset Orange',
    desc: 'Naranja atardecer y coral',
    light: { primary: '#EA580C', bg: '#FFF7ED', accent: '#C2410C' },
    dark:  { primary: '#FB923C', bg: '#1A0D06', accent: '#F97316' }
  },
  cyberpunk: {
    name: 'Cyberpunk Neon',
    desc: 'Neón magenta y cian',
    light: { primary: '#D946EF', bg: '#FDF4FF', accent: '#06B6D4' },
    dark:  { primary: '#F0ABFC', bg: '#190B1E', accent: '#22D3EE' }
  },
  forest: {
    name: 'Forest Sage',
    desc: 'Verde oliva y salvia',
    light: { primary: '#4D7C0F', bg: '#F7FEE7', accent: '#3F6212' },
    dark:  { primary: '#A3E635', bg: '#0E1605', accent: '#84CC16' }
  },
  indigo: {
    name: 'Indigo Night',
    desc: 'Índigo medianoche y azul',
    light: { primary: '#4338CA', bg: '#EEF2FF', accent: '#3730A3' },
    dark:  { primary: '#818CF8', bg: '#0C0F24', accent: '#6366F1' }
  },
  lavender: {
    name: 'Pastel Lavender',
    desc: 'Lavanda suave y durazno',
    light: { primary: '#9333EA', bg: '#FAF5FF', accent: '#C084FC' },
    dark:  { primary: '#C084FC', bg: '#180D26', accent: '#E9D5FF' }
  },
  gold: {
    name: 'Golden Luxury',
    desc: 'Dorado imperial y moka',
    light: { primary: '#B45309', bg: '#FEFCE8', accent: '#854D0E' },
    dark:  { primary: '#FACC15', bg: '#171407', accent: '#EAB308' }
  },
  coral: {
    name: 'Coral Reef',
    desc: 'Coral vívido y espuma marina',
    light: { primary: '#F43F5E', bg: '#FFF1F2', accent: '#0D9488' },
    dark:  { primary: '#FDA4AF', bg: '#1E0B10', accent: '#2DD4BF' }
  },
  coffee: {
    name: 'Coffee Mocha',
    desc: 'Café moka y grano toscano',
    light: { primary: '#78350F', bg: '#FFFBEB', accent: '#92400E' },
    dark:  { primary: '#F59E0B', bg: '#1A120B', accent: '#D97706' }
  },
  monochrome: {
    name: 'Monochrome Luxe',
    desc: 'Blanco y negro alto contraste',
    light: { primary: '#18181B', bg: '#FAFAFA', accent: '#27272A' },
    dark:  { primary: '#F4F4F5', bg: '#09090B', accent: '#E4E4E7' }
  }
};
window.ADMIN_THEME_PRESETS = ADMIN_THEME_PRESETS;

export const ADMIN_CORNER_PRESETS = {
  atardecer: {
    name: 'Atardecer Cálido',
    desc: 'Ámbar, durazno, lavanda y rosa crepuscular',
    light: { tl: '#FDE68A', tr: '#FED7AA', bl: '#DDD6FE', br: '#FBCFE8' },
    dark:  { tl: '#451A03', tr: '#431407', bl: '#2E1065', br: '#500724' }
  },
  aurora: {
    name: 'Aurora Boreal',
    desc: 'Mareas de esmeralda, cian glacial e índigo',
    light: { tl: '#CCFBF1', tr: '#CFFAFE', bl: '#E0E7FF', br: '#F3E8FF' },
    dark:  { tl: '#042F2E', tr: '#083344', bl: '#1E1B4B', br: '#3B0764' }
  },
  nordic: {
    name: 'Océano Nórdico',
    desc: 'Brisa marina, azul hielo y lavanda escandinavo',
    light: { tl: '#E0F2FE', tr: '#BAE6FD', bl: '#C7D2FE', br: '#DDD6FE' },
    dark:  { tl: '#082F49', tr: '#0C4A6E', bl: '#1E293B', br: '#312E81' }
  },
  lavender: {
    name: 'Lavanda & Ciruela',
    desc: 'Violeta floral sutil con destellos de rubí y amatista',
    light: { tl: '#FCE7F3', tr: '#F5D0FE', bl: '#E9D5FF', br: '#EDE9FE' },
    dark:  { tl: '#500724', tr: '#4A044E', bl: '#3B0764', br: '#2E1065' }
  },
  cyber: {
    name: 'Cyber Neon',
    desc: 'Neón fucsia, cian eléctrico y destello amarillo lima',
    light: { tl: '#FBCFE8', tr: '#A5F3FC', bl: '#C7D2FE', br: '#FEF08A' },
    dark:  { tl: '#831843', tr: '#164E63', bl: '#312E81', br: '#713F12' }
  },
  moka: {
    name: 'Moka & Arcilla',
    desc: 'Tierra orgánica, lino suave y café tostado',
    light: { tl: '#F5EBE0', tr: '#E3D5CA', bl: '#D5BDAF', br: '#EDE0D4' },
    dark:  { tl: '#271C19', tr: '#3E2723', bl: '#1F1614', br: '#2B1D19' }
  },
  obsidian: {
    name: 'Obsidiana Minimal',
    desc: 'Gris antracita con micro-reflejos de cuarzo y titanio',
    light: { tl: '#F8FAFC', tr: '#F1F5F9', bl: '#E2E8F0', br: '#F8FAFC' },
    dark:  { tl: '#0F172A', tr: '#020617', bl: '#1E293B', br: '#0F172A' }
  }
};
window.ADMIN_CORNER_PRESETS = ADMIN_CORNER_PRESETS;

export function buildThemeCustomizerInnerHtml(savedCfg = {}) {
  const currentSavedStyle = savedCfg.uiStyle || 'classic';
  const curPrimary = savedCfg.primary || '#C86A08';
  const curBg = savedCfg.bg || '#F7F5F0';
  const curAccent = savedCfg.accent || '#0C6E67';
  const curDarkPrimary = savedCfg.darkPrimary || '#E07A0B';
  const curDarkBg = savedCfg.darkBg || '#12100E';
  const curDarkAccent = savedCfg.darkAccent || '#18A398';
  const curHeroPattern = savedCfg.heroPattern || 'none';

  const curCornerEnabled = savedCfg.cornerGradientEnabled !== false && (savedCfg.cornerGradientEnabled === true || !!savedCfg.cornerTL);
  const curCornerTL = savedCfg.cornerTL || '#FDE68A';
  const curCornerTR = savedCfg.cornerTR || '#FED7AA';
  const curCornerBL = savedCfg.cornerBL || '#DDD6FE';
  const curCornerBR = savedCfg.cornerBR || '#CFFAFE';

  const curDarkCornerTL = savedCfg.darkCornerTL || '#381E05';
  const curDarkCornerTR = savedCfg.darkCornerTR || '#271406';
  const curDarkCornerBL = savedCfg.darkCornerBL || '#1E1035';
  const curDarkCornerBR = savedCfg.darkCornerBR || '#06282E';

  const presetButtonsHtml = Object.entries(ADMIN_THEME_PRESETS).map(([key, p]) => `
    <button type="button" class="theme-preset-btn" onclick="applyAdminPreset('${key}')" style="padding:12px;border-radius:12px;border:1.5px solid var(--border);background:var(--surface);cursor:pointer;text-align:left;display:flex;align-items:center;gap:10px;transition:transform .15s ease">
      <div style="position:relative;width:28px;height:28px;border-radius:50%;overflow:hidden;flex-shrink:0;box-shadow:0 2px 5px rgba(0,0,0,0.15)">
        <div style="position:absolute;inset:0 50% 0 0;background:${p.light.primary}"></div>
        <div style="position:absolute;inset:0 0 0 50%;background:${p.dark.primary}"></div>
      </div>
      <div>
        <div style="font-weight:700;font-size:13px;color:var(--text)">${escapeHtml(p.name)}</div>
        <div style="font-size:10px;color:var(--text3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(p.desc)}</div>
      </div>
    </button>
  `).join('');

  const cornerPresetsHtml = Object.entries(ADMIN_CORNER_PRESETS).map(([k, p]) => `
    <button type="button" class="theme-preset-btn" onclick="applyCornerPreset('${k}')" style="padding:8px 10px;border-radius:10px;border:1px solid var(--border);background:var(--surface);cursor:pointer;text-align:left;display:flex;align-items:center;gap:8px;transition:all .15s ease">
      <div style="width:24px;height:24px;border-radius:6px;overflow:hidden;flex-shrink:0;position:relative;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;box-shadow:0 1px 3px rgba(0,0,0,0.1)">
        <div style="background:${p.light.tl}"></div>
        <div style="background:${p.light.tr}"></div>
        <div style="background:${p.light.bl}"></div>
        <div style="background:${p.light.br}"></div>
      </div>
      <div style="overflow:hidden">
        <div style="font-weight:700;font-size:11px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(p.name)}</div>
      </div>
    </button>
  `).join('');

  return `
    <div class="analysis-card" style="border:1.5px solid var(--primary);padding:1.5rem">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem;flex-wrap:gap:10px;flex-wrap:wrap">
        <div>
          <h3 style="font-size:1.2rem;display:flex;align-items:center;gap:8px;margin:0">
            <i class="ti ti-palette" style="color:var(--primary)"></i> Creador de Paletas & Presets Globales
          </h3>
          <p class="text-muted" style="font-size:12px;margin-top:4px">
            Exclusivo para Administradores. Elegí entre 15 paletas de colores con adaptación automática a Tema Claro y Oscuro, o creá tus propias combinaciones y configurá el degradé de fondo de 4 esquinas.
          </p>
        </div>
        <span style="background:var(--primary-light);color:var(--primary);padding:4px 12px;border-radius:20px;font-size:11px;font-weight:700">
          <i class="ti ti-lock"></i> Exclusivo Admin
        </span>
      </div>

      <!-- SELECTOR DE SISTEMA DE DISEÑO / ESTILOS -->
      <div style="margin-bottom:2rem;background:var(--surface);border:1.5px solid var(--border);border-radius:16px;padding:1.25rem">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem;flex-wrap:wrap;gap:8px">
          <div>
            <label class="form-label" style="font-weight:800;font-size:14px;margin:0;display:flex;align-items:center;gap:6px;color:var(--text)">
              <i class="ti ti-layout-grid" style="color:var(--primary)"></i> Arquitectura Visual & Sistema de Diseño
            </label>
            <p class="text-muted" style="font-size:12px;margin:3px 0 0">
              Cambiá la apariencia del Home, botones y tarjetas para toda la plataforma con estéticas de nivel profesional.
            </p>
          </div>
          <span id="adm-active-style-badge" style="background:var(--surface2);color:var(--text);padding:5px 12px;border-radius:20px;font-size:11px;font-weight:700;border:1px solid var(--border)">
            Estilo activo: ${currentSavedStyle === 'linear' ? 'Linear Craft' : currentSavedStyle === 'stripe' ? 'Stripe Studio' : currentSavedStyle === 'obsidian' ? 'Obsidian Studio' : currentSavedStyle === 'nova' ? 'Nova Studio' : 'OPPROS Classic'}
          </span>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(230px, 1fr));gap:14px" id="adm-style-cards-container">
          <!-- Linear Craft -->
          <div class="adm-style-card" id="style-card-linear" onclick="selectAdminUiStyle('linear')" style="border:2px solid ${currentSavedStyle === 'linear' ? 'var(--primary)' : 'var(--border)'};border-radius:12px;padding:14px;cursor:pointer;background:${currentSavedStyle === 'linear' ? 'var(--surface)' : 'var(--surface2)'};box-shadow:${currentSavedStyle === 'linear' ? '0 0 0 1px var(--primary), 0 4px 12px rgba(0,0,0,0.08)' : 'none'};transition:all .2s ease">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-weight:700;font-size:13px;display:flex;align-items:center;gap:6px">
                <i class="ti ti-terminal-2" style="color:var(--primary)"></i> Linear / Raycast Craft
              </span>
              <span class="style-card-check" style="display:${currentSavedStyle === 'linear' ? 'inline-flex' : 'none'};color:var(--success)"><i class="ti ti-circle-check-filled"></i></span>
            </div>
            <p style="font-size:11px;color:var(--text3);margin-bottom:12px;line-height:1.4">
              Minimalismo técnico, micro-bordes reflectantes, cuadrícula sutil en el fondo y botones táctiles biselados.
            </p>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">Bisel Táctil</span>
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">Grid Reticular</span>
            </div>
          </div>

          <!-- Stripe Studio -->
          <div class="adm-style-card" id="style-card-stripe" onclick="selectAdminUiStyle('stripe')" style="border:2px solid ${currentSavedStyle === 'stripe' ? 'var(--primary)' : 'var(--border)'};border-radius:12px;padding:14px;cursor:pointer;background:${currentSavedStyle === 'stripe' ? 'var(--surface)' : 'var(--surface2)'};box-shadow:${currentSavedStyle === 'stripe' ? '0 0 0 1px var(--primary), 0 4px 12px rgba(0,0,0,0.08)' : 'none'};transition:all .2s ease">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-weight:700;font-size:13px;display:flex;align-items:center;gap:6px">
                <i class="ti ti-brand-stripe" style="color:var(--accent)"></i> Stripe Studio
              </span>
              <span class="style-card-check" style="display:${currentSavedStyle === 'stripe' ? 'inline-flex' : 'none'};color:var(--success)"><i class="ti ti-circle-check-filled"></i></span>
            </div>
            <p style="font-size:11px;color:var(--text3);margin-bottom:12px;line-height:1.4">
              Corporativo FinTech de alta gama, gradientes mesh orgánicos, tipografía fluida y relieve físico real en botones.
            </p>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">Relieve Físico</span>
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">Mesh Gradient</span>
            </div>
          </div>

          <!-- Oppros Classic -->
          <div class="adm-style-card" id="style-card-classic" onclick="selectAdminUiStyle('classic')" style="border:2px solid ${currentSavedStyle === 'classic' ? 'var(--primary)' : 'var(--border)'};border-radius:12px;padding:14px;cursor:pointer;background:${currentSavedStyle === 'classic' ? 'var(--surface)' : 'var(--surface2)'};box-shadow:${currentSavedStyle === 'classic' ? '0 0 0 1px var(--primary), 0 4px 12px rgba(0,0,0,0.08)' : 'none'};transition:all .2s ease">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-weight:700;font-size:13px;display:flex;align-items:center;gap:6px">
                <i class="ti ti-sparkles" style="color:#AF3809"></i> OPPROS Classic
              </span>
              <span class="style-card-check" style="display:${currentSavedStyle === 'classic' ? 'inline-flex' : 'none'};color:var(--success)"><i class="ti ti-circle-check-filled"></i></span>
            </div>
            <p style="font-size:11px;color:var(--text3);margin-bottom:12px;line-height:1.4">
              El diseño original de OPPROS con degradado diagonal a 135°, patrones geométricos y tarjetas clásicas.
            </p>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">Estilo Original</span>
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">Patrones SVG</span>
            </div>
          </div>

          <!-- Obsidian Studio ULTRA PRO -->
          <div class="adm-style-card" id="style-card-obsidian" onclick="selectAdminUiStyle('obsidian')" style="border:2px solid ${currentSavedStyle === 'obsidian' ? 'var(--primary)' : 'var(--border)'};border-radius:12px;padding:14px;cursor:pointer;background:${currentSavedStyle === 'obsidian' ? 'var(--surface)' : 'var(--surface2)'};box-shadow:${currentSavedStyle === 'obsidian' ? '0 0 0 1px var(--primary), 0 4px 12px rgba(0,0,0,0.08)' : 'none'};transition:all .2s ease;position:relative;overflow:hidden">
            <div style="position:absolute;top:0;right:0;background:linear-gradient(135deg,var(--primary),var(--accent));color:white;font-size:9px;font-weight:800;padding:2px 7px;border-radius:0 10px 0 6px;letter-spacing:0.08em;text-transform:uppercase">ULTRA PRO</div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-weight:700;font-size:13px;display:flex;align-items:center;gap:6px">
                <i class="ti ti-galaxy" style="color:var(--accent)"></i> Obsidian Studio
              </span>
              <span class="style-card-check" style="display:${currentSavedStyle === 'obsidian' ? 'inline-flex' : 'none'};color:var(--success)"><i class="ti ti-circle-check-filled"></i></span>
            </div>
            <p style="font-size:11px;color:var(--text3);margin-bottom:12px;line-height:1.4">
              Aurora cinemática, tipografía con degradado, tarjetas Neo-Bento con reflejo láser y FAQ de alta gama.
            </p>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">Aurora Glow</span>
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">Neo-Bento</span>
            </div>
          </div>

          <!-- Nova Studio -->
          <div class="adm-style-card" id="style-card-nova" onclick="selectAdminUiStyle('nova')" style="border:2px solid ${currentSavedStyle === 'nova' ? 'var(--primary)' : 'var(--border)'};border-radius:12px;padding:14px;cursor:pointer;background:${currentSavedStyle === 'nova' ? 'var(--surface)' : 'var(--surface2)'};box-shadow:${currentSavedStyle === 'nova' ? '0 0 0 1px var(--primary), 0 4px 12px rgba(0,0,0,0.08)' : 'none'};transition:all .2s ease;position:relative;overflow:hidden">
            <div style="position:absolute;top:0;right:0;background:var(--text);color:var(--bg);font-size:9px;font-weight:800;padding:2px 7px;border-radius:0 10px 0 0;letter-spacing:0.08em;text-transform:uppercase">NUEVO</div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-weight:700;font-size:13px;display:flex;align-items:center;gap:6px">
                <i class="ti ti-layout-columns" style="color:var(--primary)"></i> Nova Studio
              </span>
              <span class="style-card-check" style="display:${currentSavedStyle === 'nova' ? 'inline-flex' : 'none'};color:var(--success)"><i class="ti ti-circle-check-filled"></i></span>
            </div>
            <p style="font-size:11px;color:var(--text3);margin-bottom:12px;line-height:1.4">
              Layout editorial de dos columnas, tipografía de gran escala, feed masonry y botones angulares.
            </p>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">2 Columnas</span>
              <span style="font-size:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,0.05);border:1px solid var(--border)">Editorial</span>
            </div>
          </div>
        </div>
        <input type="hidden" id="adm-selected-ui-style" value="${currentSavedStyle}">
      </div>

      <!-- COLECCION DE PALETAS -->
      <div style="margin-bottom:2rem">
        <label class="form-label" style="font-weight:700;margin-bottom:10px;display:block">
          <i class="ti ti-swatch"></i> Colección de 15 Paletas Predefinidas (Modo Claro & Oscuro)
        </label>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(180px, 1fr));gap:12px">
          ${presetButtonsHtml}
        </div>
      </div>

      <!-- CREADOR DE PALETAS PERSONALIZADAS -->
      <div style="background:var(--surface2);padding:1.5rem;border-radius:16px;border:1px solid var(--border);margin-bottom:1.5rem">
        <h4 style="font-size:1rem;font-weight:700;margin:0 0 1rem;color:var(--text);display:flex;align-items:center;gap:6px">
          <i class="ti ti-color-filter" style="color:var(--accent)"></i> Creador de Paletas Personalizadas
        </h4>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:1.25rem;margin-bottom:1.5rem">
          <div style="background:var(--surface);padding:1.25rem;border-radius:12px;border:1px solid var(--border)">
            <div style="font-weight:700;font-size:13px;color:var(--primary);margin-bottom:12px;display:flex;align-items:center;gap:6px">
              <i class="ti ti-sun"></i> Paleta Tema Claro (Light)
            </div>
            <div class="form-group" style="margin-bottom:12px">
              <label class="form-label" style="font-size:11px">Color Principal (--primary)</label>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="color" id="adm-color-primary" value="${curPrimary}" oninput="syncColorFromPicker('adm-color-primary','adm-hex-primary'); updateLivePalettePreview()" style="width:38px;height:34px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                <input class="form-input" type="text" id="adm-hex-primary" value="${curPrimary}" oninput="syncPickerFromHex('adm-color-primary','adm-hex-primary'); updateLivePalettePreview()" placeholder="#C86A08" style="font-family:monospace;font-size:12px">
              </div>
            </div>

            <div class="form-group" style="margin-bottom:12px">
              <label class="form-label" style="font-size:11px">Fondo General (--bg)</label>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="color" id="adm-color-bg" value="${curBg}" oninput="syncColorFromPicker('adm-color-bg','adm-hex-bg'); updateLivePalettePreview()" style="width:38px;height:34px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                <input class="form-input" type="text" id="adm-hex-bg" value="${curBg}" oninput="syncPickerFromHex('adm-color-bg','adm-hex-bg'); updateLivePalettePreview()" placeholder="#F7F5F0" style="font-family:monospace;font-size:12px">
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size:11px">Acento Secundario (--accent)</label>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="color" id="adm-color-accent" value="${curAccent}" oninput="syncColorFromPicker('adm-color-accent','adm-hex-accent'); updateLivePalettePreview()" style="width:38px;height:34px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                <input class="form-input" type="text" id="adm-hex-accent" value="${curAccent}" oninput="syncPickerFromHex('adm-color-accent','adm-hex-accent'); updateLivePalettePreview()" placeholder="#0C6E67" style="font-family:monospace;font-size:12px">
              </div>
            </div>
          </div>

          <div style="background:var(--surface);padding:1.25rem;border-radius:12px;border:1px solid var(--border)">
            <div style="font-weight:700;font-size:13px;color:var(--accent);margin-bottom:12px;display:flex;align-items:center;gap:6px">
              <i class="ti ti-moon"></i> Paleta Tema Oscuro (Dark)
            </div>
            <div class="form-group" style="margin-bottom:12px">
              <label class="form-label" style="font-size:11px">Color Principal Oscuro (--dark-primary)</label>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="color" id="adm-color-dark-primary" value="${curDarkPrimary}" oninput="syncColorFromPicker('adm-color-dark-primary','adm-hex-dark-primary'); updateLivePalettePreview()" style="width:38px;height:34px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                <input class="form-input" type="text" id="adm-hex-dark-primary" value="${curDarkPrimary}" oninput="syncPickerFromHex('adm-color-dark-primary','adm-hex-dark-primary'); updateLivePalettePreview()" placeholder="#E07A0B" style="font-family:monospace;font-size:12px">
              </div>
            </div>

            <div class="form-group" style="margin-bottom:12px">
              <label class="form-label" style="font-size:11px">Fondo General Oscuro (--dark-bg)</label>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="color" id="adm-color-dark-bg" value="${curDarkBg}" oninput="syncColorFromPicker('adm-color-dark-bg','adm-hex-dark-bg'); updateLivePalettePreview()" style="width:38px;height:34px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                <input class="form-input" type="text" id="adm-hex-dark-bg" value="${curDarkBg}" oninput="syncPickerFromHex('adm-color-dark-bg','adm-hex-dark-bg'); updateLivePalettePreview()" placeholder="#12100E" style="font-family:monospace;font-size:12px">
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size:11px">Acento Secundario Oscuro (--dark-accent)</label>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="color" id="adm-color-dark-accent" value="${curDarkAccent}" oninput="syncColorFromPicker('adm-color-dark-accent','adm-hex-dark-accent'); updateLivePalettePreview()" style="width:38px;height:34px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                <input class="form-input" type="text" id="adm-hex-dark-accent" value="${curDarkAccent}" oninput="syncPickerFromHex('adm-color-dark-accent','adm-hex-dark-accent'); updateLivePalettePreview()" placeholder="#18A398" style="font-family:monospace;font-size:12px">
              </div>
            </div>
          </div>
        </div>

        <div style="margin-bottom:1rem">
          <label class="form-label" style="font-size:11px;font-weight:700;margin-bottom:6px;display:block">Vista Previa de la Paleta Creada</label>
          <div id="adm-live-preview-box" style="padding:1rem;border-radius:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border:1px solid var(--border)">
            <div style="display:flex;align-items:center;gap:8px">
              <button id="adm-preview-btn-primary" type="button" style="padding:8px 14px;border-radius:8px;border:none;font-weight:700;font-size:12px;color:white">Botón Principal</button>
              <button id="adm-preview-btn-accent" type="button" style="padding:8px 14px;border-radius:8px;border:none;font-weight:700;font-size:12px;color:white">Botón Acento</button>
            </div>
            <span id="adm-preview-badge" style="padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700">Insignia de Estado</span>
          </div>
        </div>

        <div style="margin-bottom:0.5rem">
          <label class="form-label" style="font-size:11px;font-weight:700;margin-bottom:6px;display:block">
            <i class="ti ti-grid-pattern"></i> Patrón de Fondo del Hero
          </label>
          <select id="adm-hero-pattern" class="form-select" style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--border);font-size:13px">
            <option value="none" ${curHeroPattern === 'none' ? 'selected' : ''}>Sin patrón (degradado limpio)</option>
            <option value="dots" ${curHeroPattern === 'dots' ? 'selected' : ''}>Lunares</option>
            <option value="stripes" ${curHeroPattern === 'stripes' ? 'selected' : ''}>Rayas diagonales</option>
            <option value="squares" ${curHeroPattern === 'squares' ? 'selected' : ''}>Cuadrados</option>
            <option value="hearts" ${curHeroPattern === 'hearts' ? 'selected' : ''}>Corazones</option>
            <option value="leaves" ${curHeroPattern === 'leaves' ? 'selected' : ''}>Hojas</option>
            <option value="waves" ${curHeroPattern === 'waves' ? 'selected' : ''}>Ondas</option>
            <option value="triangles" ${curHeroPattern === 'triangles' ? 'selected' : ''}>Triángulos</option>
            <option value="hexagons" ${curHeroPattern === 'hexagons' ? 'selected' : ''}>Hexágonos</option>
          </select>
        </div>
      </div>

      <!-- DEGRADE DE 4 PUNTAS DEL FONDO (MESH BACKGROUND) -->
      <div style="background:var(--surface2);padding:1.5rem;border-radius:16px;border:1px solid var(--border);margin-bottom:1.5rem">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem;flex-wrap:wrap;gap:10px">
          <div>
            <h4 style="font-size:1rem;font-weight:700;margin:0;color:var(--text);display:flex;align-items:center;gap:6px">
              <i class="ti ti-gradienter" style="color:var(--primary)"></i> Degradé de 4 Puntas del Fondo (Mesh Background)
            </h4>
            <p class="text-muted" style="font-size:12px;margin:3px 0 0">
              Elegí libremente los colores de cada una de las 4 esquinas de la pantalla para crear un degradado orgánico envolvente en todo OPPROS.
            </p>
          </div>
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:700;font-size:13px;background:var(--surface);padding:6px 14px;border-radius:20px;border:1px solid var(--border)">
            <input type="checkbox" id="adm-corner-gradient-toggle" ${curCornerEnabled ? 'checked' : ''} onchange="toggleCornerGradient(this.checked)" style="cursor:pointer;width:16px;height:16px;accent-color:var(--primary)">
            <span>Activar degradé de 4 esquinas</span>
          </label>
        </div>

        <!-- PRESETS RÁPIDOS DE 4 PUNTAS -->
        <div style="margin-bottom:1.25rem">
          <label class="form-label" style="font-size:11px;font-weight:700;margin-bottom:8px;display:block">
            <i class="ti ti-sparkles"></i> Presets Rápidos de Degradé de 4 Puntas
          </label>
          <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(170px, 1fr));gap:8px">
            ${cornerPresetsHtml}
          </div>
        </div>

        <!-- SELECTORES DE 4 PUNTAS (MODO CLARO Y OSCURO) -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:1.25rem;margin-bottom:1.25rem">
          
          <!-- ESQUINAS TEMA CLARO -->
          <div style="background:var(--surface);padding:1.25rem;border-radius:12px;border:1px solid var(--border)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
              <div style="font-weight:700;font-size:13px;color:var(--primary);display:flex;align-items:center;gap:6px">
                <i class="ti ti-sun"></i> Esquinas en Modo Claro (Light)
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <!-- TOP-LEFT -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:11px;font-weight:600;display:flex;align-items:center;gap:4px">
                  <i class="ti ti-arrow-up-left" style="font-size:12px"></i> Sup. Izquierda (TL)
                </label>
                <div style="display:flex;gap:6px;align-items:center">
                  <input type="color" id="adm-corner-tl" value="${curCornerTL}" oninput="syncCornerPicker('adm-corner-tl','adm-hex-corner-tl')" style="width:36px;height:32px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                  <input class="form-input" type="text" id="adm-hex-corner-tl" value="${curCornerTL}" oninput="syncCornerHex('adm-corner-tl','adm-hex-corner-tl')" placeholder="#FDE68A" style="font-family:monospace;font-size:11px;padding:4px 6px">
                </div>
              </div>

              <!-- TOP-RIGHT -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:11px;font-weight:600;display:flex;align-items:center;gap:4px">
                  <i class="ti ti-arrow-up-right" style="font-size:12px"></i> Sup. Derecha (TR)
                </label>
                <div style="display:flex;gap:6px;align-items:center">
                  <input type="color" id="adm-corner-tr" value="${curCornerTR}" oninput="syncCornerPicker('adm-corner-tr','adm-hex-corner-tr')" style="width:36px;height:32px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                  <input class="form-input" type="text" id="adm-hex-corner-tr" value="${curCornerTR}" oninput="syncCornerHex('adm-corner-tr','adm-hex-corner-tr')" placeholder="#FED7AA" style="font-family:monospace;font-size:11px;padding:4px 6px">
                </div>
              </div>

              <!-- BOTTOM-LEFT -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:11px;font-weight:600;display:flex;align-items:center;gap:4px">
                  <i class="ti ti-arrow-down-left" style="font-size:12px"></i> Inf. Izquierda (BL)
                </label>
                <div style="display:flex;gap:6px;align-items:center">
                  <input type="color" id="adm-corner-bl" value="${curCornerBL}" oninput="syncCornerPicker('adm-corner-bl','adm-hex-corner-bl')" style="width:36px;height:32px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                  <input class="form-input" type="text" id="adm-hex-corner-bl" value="${curCornerBL}" oninput="syncCornerHex('adm-corner-bl','adm-hex-corner-bl')" placeholder="#DDD6FE" style="font-family:monospace;font-size:11px;padding:4px 6px">
                </div>
              </div>

              <!-- BOTTOM-RIGHT -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:11px;font-weight:600;display:flex;align-items:center;gap:4px">
                  <i class="ti ti-arrow-down-right" style="font-size:12px"></i> Inf. Derecha (BR)
                </label>
                <div style="display:flex;gap:6px;align-items:center">
                  <input type="color" id="adm-corner-br" value="${curCornerBR}" oninput="syncCornerPicker('adm-corner-br','adm-hex-corner-br')" style="width:36px;height:32px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                  <input class="form-input" type="text" id="adm-hex-corner-br" value="${curCornerBR}" oninput="syncCornerHex('adm-corner-br','adm-hex-corner-br')" placeholder="#CFFAFE" style="font-family:monospace;font-size:11px;padding:4px 6px">
                </div>
              </div>
            </div>
          </div>

          <!-- ESQUINAS TEMA OSCURO -->
          <div style="background:var(--surface);padding:1.25rem;border-radius:12px;border:1px solid var(--border)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
              <div style="font-weight:700;font-size:13px;color:var(--accent);display:flex;align-items:center;gap:6px">
                <i class="ti ti-moon"></i> Esquinas en Modo Oscuro (Dark)
              </div>
              <button type="button" class="btn-sm" onclick="autoGenerateDarkCorners()" style="font-size:11px;padding:3px 8px;display:flex;align-items:center;gap:4px" title="Genera versiones oscuras automáticas basadas en el tema claro">
                <i class="ti ti-wand"></i> Auto-generar
              </button>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <!-- DARK TOP-LEFT -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:11px;font-weight:600;display:flex;align-items:center;gap:4px">
                  <i class="ti ti-arrow-up-left" style="font-size:12px"></i> Sup. Izquierda (TL)
                </label>
                <div style="display:flex;gap:6px;align-items:center">
                  <input type="color" id="adm-dark-corner-tl" value="${curDarkCornerTL}" oninput="syncCornerPicker('adm-dark-corner-tl','adm-hex-dark-corner-tl')" style="width:36px;height:32px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                  <input class="form-input" type="text" id="adm-hex-dark-corner-tl" value="${curDarkCornerTL}" oninput="syncCornerHex('adm-dark-corner-tl','adm-hex-dark-corner-tl')" placeholder="#381E05" style="font-family:monospace;font-size:11px;padding:4px 6px">
                </div>
              </div>

              <!-- DARK TOP-RIGHT -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:11px;font-weight:600;display:flex;align-items:center;gap:4px">
                  <i class="ti ti-arrow-up-right" style="font-size:12px"></i> Sup. Derecha (TR)
                </label>
                <div style="display:flex;gap:6px;align-items:center">
                  <input type="color" id="adm-dark-corner-tr" value="${curDarkCornerTR}" oninput="syncCornerPicker('adm-dark-corner-tr','adm-hex-dark-corner-tr')" style="width:36px;height:32px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                  <input class="form-input" type="text" id="adm-hex-dark-corner-tr" value="${curDarkCornerTR}" oninput="syncCornerHex('adm-dark-corner-tr','adm-hex-dark-corner-tr')" placeholder="#271406" style="font-family:monospace;font-size:11px;padding:4px 6px">
                </div>
              </div>

              <!-- DARK BOTTOM-LEFT -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:11px;font-weight:600;display:flex;align-items:center;gap:4px">
                  <i class="ti ti-arrow-down-left" style="font-size:12px"></i> Inf. Izquierda (BL)
                </label>
                <div style="display:flex;gap:6px;align-items:center">
                  <input type="color" id="adm-dark-corner-bl" value="${curDarkCornerBL}" oninput="syncCornerPicker('adm-dark-corner-bl','adm-hex-dark-corner-bl')" style="width:36px;height:32px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                  <input class="form-input" type="text" id="adm-hex-dark-corner-bl" value="${curDarkCornerBL}" oninput="syncCornerHex('adm-dark-corner-bl','adm-hex-dark-corner-bl')" placeholder="#1E1035" style="font-family:monospace;font-size:11px;padding:4px 6px">
                </div>
              </div>

              <!-- DARK BOTTOM-RIGHT -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:11px;font-weight:600;display:flex;align-items:center;gap:4px">
                  <i class="ti ti-arrow-down-right" style="font-size:12px"></i> Inf. Derecha (BR)
                </label>
                <div style="display:flex;gap:6px;align-items:center">
                  <input type="color" id="adm-dark-corner-br" value="${curDarkCornerBR}" oninput="syncCornerPicker('adm-dark-corner-br','adm-hex-dark-corner-br')" style="width:36px;height:32px;padding:2px;border-radius:6px;border:1px solid var(--border);cursor:pointer">
                  <input class="form-input" type="text" id="adm-hex-dark-corner-br" value="${curDarkCornerBR}" oninput="syncCornerHex('adm-dark-corner-br','adm-hex-dark-corner-br')" placeholder="#06282E" style="font-family:monospace;font-size:11px;padding:4px 6px">
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- SIMULADOR EN VIVO DEL DEGRADÉ DE 4 PUNTAS -->
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;flex-wrap:wrap;gap:8px">
            <label class="form-label" style="font-size:11px;font-weight:700;margin:0">
              <i class="ti ti-eye"></i> Simulador en Tiempo Real del Degradé
            </label>
            <div style="display:flex;align-items:center;gap:8px">
              <div style="display:inline-flex;background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:2px">
                <button type="button" id="corner-prev-mode-light" onclick="setCornerPreviewTheme('light')" style="border:none;background:var(--primary);color:white;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:600;cursor:pointer">Modo Claro</button>
                <button type="button" id="corner-prev-mode-dark" onclick="setCornerPreviewTheme('dark')" style="border:none;background:transparent;color:var(--text);border-radius:6px;padding:3px 8px;font-size:11px;font-weight:600;cursor:pointer">Modo Oscuro</button>
              </div>
              <label style="display:flex;align-items:center;gap:5px;font-size:11px;cursor:pointer;color:var(--text2)">
                <input type="checkbox" id="adm-corner-live-sync" checked onchange="updateLiveCornerPreview()">
                <span>Reflejar en pantalla en vivo</span>
              </label>
            </div>
          </div>

          <div id="adm-corner-preview-canvas" style="position:relative;height:180px;border-radius:14px;border:1px solid var(--border);overflow:hidden;box-shadow:inset 0 0 20px rgba(0,0,0,0.06);transition:all .3s ease">
            <!-- 4 Corner badges -->
            <div id="badge-tl" style="position:absolute;top:8px;left:8px;background:rgba(0,0,0,0.6);color:white;padding:3px 8px;border-radius:8px;font-size:10px;font-weight:700;font-family:monospace;backdrop-filter:blur(4px);display:flex;align-items:center;gap:4px">
              <span id="dot-tl" style="width:8px;height:8px;border-radius:50%;display:inline-block"></span> TL: <span id="label-tl"></span>
            </div>
            <div id="badge-tr" style="position:absolute;top:8px;right:8px;background:rgba(0,0,0,0.6);color:white;padding:3px 8px;border-radius:8px;font-size:10px;font-weight:700;font-family:monospace;backdrop-filter:blur(4px);display:flex;align-items:center;gap:4px">
              <span id="dot-tr" style="width:8px;height:8px;border-radius:50%;display:inline-block"></span> TR: <span id="label-tr"></span>
            </div>
            <div id="badge-bl" style="position:absolute;bottom:8px;left:8px;background:rgba(0,0,0,0.6);color:white;padding:3px 8px;border-radius:8px;font-size:10px;font-weight:700;font-family:monospace;backdrop-filter:blur(4px);display:flex;align-items:center;gap:4px">
              <span id="dot-bl" style="width:8px;height:8px;border-radius:50%;display:inline-block"></span> BL: <span id="label-bl"></span>
            </div>
            <div id="badge-br" style="position:absolute;bottom:8px;right:8px;background:rgba(0,0,0,0.6);color:white;padding:3px 8px;border-radius:8px;font-size:10px;font-weight:700;font-family:monospace;backdrop-filter:blur(4px);display:flex;align-items:center;gap:4px">
              <span id="dot-br" style="width:8px;height:8px;border-radius:50%;display:inline-block"></span> BR: <span id="label-br"></span>
            </div>

            <!-- Mini simulated UI in center -->
            <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:12px 18px;box-shadow:0 8px 24px rgba(0,0,0,0.08);text-align:center;max-width:260px;width:90%">
              <div style="font-weight:800;font-size:12px;color:var(--text);margin-bottom:2px">OPPROS Preview</div>
              <div style="font-size:10px;color:var(--text3);margin-bottom:8px">Visualización con degradé activo</div>
              <div style="display:flex;gap:6px;justify-content:center">
                <span style="background:var(--primary);color:white;font-size:10px;font-weight:700;padding:3px 8px;border-radius:6px">Votar</span>
                <span style="background:var(--surface2);border:1px solid var(--border);color:var(--text);font-size:10px;font-weight:600;padding:3px 8px;border-radius:6px">Ver Stats</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <button class="btn-primary-sm" type="button" onclick="saveAdminCustomTheme()" style="padding:10px 20px;font-size:13px">
          <i class="ti ti-check"></i> Aplicar y Guardar Tema Global
        </button>
        <button class="btn-sm" type="button" onclick="resetAdminThemeToDefault()" style="padding:10px 16px;font-size:13px">
          <i class="ti ti-refresh"></i> Restablecer por defecto
        </button>
        <span id="adm-theme-status" style="font-size:12px;font-weight:600;color:var(--success)"></span>
      </div>
    </div>
  `;
}

// ============================================================
// RENDER PROFILE SCREEN
// ============================================================
let _renderingProfile = false;
let _pendingProfileUid = null;
let _currentlyRenderingProfileUid = null;
let _lastRenderedProfileUid = null; // uid del último perfil completamente renderizado

export async function renderProfileScreen(targetUid) {
  const me = currentUser();
  const effectiveUid = targetUid || (me ? me.uid : null);

  // Si ya estamos renderizando o ya se renderizó exactamente este perfil, no duplicar
  if (_renderingProfile) {
    if (effectiveUid && (_currentlyRenderingProfileUid === effectiveUid || _lastRenderedProfileUid === effectiveUid)) {
      return;
    }
    _pendingProfileUid = effectiveUid;
    return;
  }

  _renderingProfile = true;
  _currentlyRenderingProfileUid = effectiveUid;
  _pendingProfileUid = null;

  try {
    await _doRenderProfile(targetUid);
  } finally {
    _renderingProfile = false;
    _currentlyRenderingProfileUid = null;
    // Si llegó un pedido mientras renderizábamos, procesar SOLO si es un perfil distinto
    if (_pendingProfileUid !== null && _pendingProfileUid !== _lastRenderedProfileUid) {
      const next = _pendingProfileUid;
      _pendingProfileUid = null;
      renderProfileScreen(next);
    } else {
      _pendingProfileUid = null;
    }
  }
}

export function getLastRenderedProfileUid() {
  return _lastRenderedProfileUid || _currentlyRenderingProfileUid;
}

async function _doRenderProfile(targetUid) {
  await waitForAuth();
  const me = currentUser();

  // F6: Solo bloquear si intenta ver su propio perfil sin estar logueado
  if (!me && (!targetUid || targetUid === 'me')) {
    openUserLogin();
    if (window.showScreen) window.showScreen('home-screen');
    if (window.safeRenderHomeScreen) window.safeRenderHomeScreen();
    return;
  }

  const profileUid = targetUid || (me ? me.uid : null);
  if (!profileUid) {
    openUserLogin();
    if (window.showScreen) window.showScreen('home-screen');
    if (window.safeRenderHomeScreen) window.safeRenderHomeScreen();
    return;
  }

  _currentlyRenderingProfileUid = profileUid;
  _lastRenderedProfileUid = profileUid;

  const container = document.getElementById('profile-screen');
  const isDifferentProfile = _lastRenderedProfileUid !== profileUid;
  if (container && (isDifferentProfile || !container.innerHTML || container.innerHTML.trim() === '')) {
    container.innerHTML = `
      <nav>
        <div class="nav-logo" onclick="goToHome()" style="cursor:pointer;display:flex;align-items:center;gap:8px">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0">
            <rect x="2.5" y="2.5" width="19" height="19" rx="6.5" fill="var(--primary)" fill-opacity="0.18" stroke="var(--primary)" stroke-width="2"/>
            <path d="M7.5 12L10.5 15L16.5 8.5" stroke="var(--primary)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span style="font-weight:700;font-size:16px;letter-spacing:-0.02em;color:var(--text)">OPPROS</span>
        </div>
        <button class="nav-btn" onclick="appBack('#home')" title="Volver"><i class="ti ti-arrow-left"></i><span class="nav-txt"> Volver</span></button>
        <div class="nav-spacer"></div>
        <button class="nav-btn primary" onclick="requireLoginThenCreate()"><i class="ti ti-plus"></i> <span class="nav-txt">${t('nav.createSurvey')}</span></button>
      </nav>
      <div class="profile-layout" style="padding: 2rem 1rem; max-width: 960px; margin: 0 auto;">
        <div style="background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:2rem;display:flex;gap:1.5rem;align-items:center;margin-bottom:1.5rem">
          <div style="width:72px;height:72px;border-radius:50%;flex-shrink:0" class="skeleton-shimmer"></div>
          <div style="flex:1;display:flex;flex-direction:column;gap:10px">
            <div style="width:200px;height:22px" class="skeleton-shimmer"></div>
            <div style="width:130px;height:14px" class="skeleton-shimmer"></div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(260px, 1fr));gap:1.25rem">
          <div class="skeleton-feed-card"><div class="skeleton-feed-card-header"><div class="skeleton-icon skeleton-shimmer"></div><div class="skeleton-badge skeleton-shimmer"></div></div><div class="skeleton-feed-card-body"><div class="skeleton-title skeleton-shimmer"></div><div class="skeleton-desc skeleton-shimmer"></div><div class="skeleton-meta skeleton-shimmer"></div></div></div>
          <div class="skeleton-feed-card"><div class="skeleton-feed-card-header"><div class="skeleton-icon skeleton-shimmer"></div><div class="skeleton-badge skeleton-shimmer"></div></div><div class="skeleton-feed-card-body"><div class="skeleton-title skeleton-shimmer"></div><div class="skeleton-desc skeleton-shimmer"></div><div class="skeleton-meta skeleton-shimmer"></div></div></div>
        </div>
      </div>
    `;
  }
  if (window.showScreen) window.showScreen('profile-screen');

  const isOwn = me ? (me.uid === profileUid) : false;
  const isSA = isAdmin();

  const profile = await loadUserProfile(profileUid) || {};
  const rawDisplayName = profile.displayName || (isOwn && me ? me.displayName : 'Usuario');
  const photoURL    = profile.photoURL    || (isOwn && me ? me.photoURL    : '');
  const rawBio         = profile.bio || '';
  const rawHandle      = profile.handle || rawDisplayName;

  const displayName = escapeHtml(rawDisplayName);
  const handle      = escapeHtml(rawHandle);
  const bio         = escapeHtml(rawBio);

  const allSurveys = isOwn
    ? await getSurveys()                        // encuestas propias (todas: borradores, cerradas, etc.)
    : await getSurveysByOwner(profileUid);      // encuestas del perfil ajeno

  // F7: Fallback para encuestas sin ownerId (encuestas antiguas del seed)
  const mySurveys     = isOwn
    ? allSurveys.filter(s => s.ownerId === profileUid || !s.ownerId)
    : allSurveys;
  const publicSurveys = mySurveys.filter(s => s.visibility === 'public' && s.status === 'active');
  const showSurveys   = isOwn ? mySurveys : publicSurveys;
  const notifications = profile.adminNotifications || [];
  const unreadCount = notifications.filter(n => n && !n.read).length;

  if (!container) return;  // Pre-render HTML components to avoid deeply nested template strings and syntax ambiguities
  const emptySurveysBtn = isOwn ? `<button class="btn-primary-sm" onclick="requireLoginThenCreate()" style="margin-top:1rem"><i class="ti ti-plus"></i> ${t('profile.createFirst')}</button>` : '';
  const surveysContentHtml = showSurveys.length === 0 ? `
    <div class="empty-state" style="grid-column: 1 / -1">
      <i class="ti ti-clipboard-list"></i>
      <h3>${isOwn ? t('profile.noSurveysYet') : t('profile.noPublicSurveys')}</h3>
      ${emptySurveysBtn}
    </div>
  ` : showSurveys.map(s => renderProfileSurveyCard(s, isOwn)).join('');

  let notificationsTabHtml = '';
  if (isOwn) {
    let notifItemsHtml = '';
    if (notifications.length === 0) {
      notifItemsHtml = `
        <div class="empty-state">
          <i class="ti ti-bell-off" style="font-size:3rem;color:var(--text3);margin-bottom:1rem"></i>
          <h3>No tenés notificaciones pendientes</h3>
          <p class="text-muted">Acá recibirás avisos sobre tus encuestas y avisos del administrador.</p>
        </div>
      `;
    } else {
      notifItemsHtml = `
        <div style="display:flex;flex-direction:column;gap:1rem">
          ${notifications.map((n, idx) => `
            <div style="background:var(--surface);border:1px solid var(--border);border-left:4px solid var(--danger);border-radius:var(--radius-lg);padding:1.25rem;box-shadow:0 2px 8px rgba(0,0,0,0.03);position:relative">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;margin-bottom:8px">
                <div style="display:flex;align-items:center;gap:8px">
                  <span style="width:32px;height:32px;border-radius:50%;background:#FEF2F2;color:#DC2626;display:flex;align-items:center;justify-content:center;font-size:1.1rem">
                    <i class="ti ti-alert-triangle"></i>
                  </span>
                  <div>
                    <strong style="font-size:14px;color:var(--text)">Encuesta eliminada por el Administrador</strong>
                    <div style="font-size:11px;color:var(--text3)">${n.timestamp ? new Date(n.timestamp).toLocaleString('es') : 'Reciente'}</div>
                  </div>
                </div>
                <button class="btn-sm danger" onclick="clearNotificationItem(${idx})" title="Eliminar notificación" style="padding:4px 8px;font-size:12px">
                  <i class="ti ti-trash"></i>
                </button>
              </div>

              <p style="font-size:13px;color:var(--text2);margin:0 0 10px;line-height:1.5">
                Tu encuesta <strong>"${escapeHtml(n.surveyTitle)}"</strong> fue eliminada de la plataforma por un administrador.
              </p>

              <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:var(--radius);padding:10px 14px">
                <div style="font-size:11px;font-weight:700;color:#991B1B;text-transform:uppercase;margin-bottom:3px;display:flex;align-items:center;gap:4px">
                  <i class="ti ti-message-dots"></i> Motivo del Administrador:
                </div>
                <div style="font-size:13px;color:#7F1D1D;font-weight:500;line-height:1.4">
                  "${escapeHtml(n.reason || n.message || 'Incumplimiento de las normas de la comunidad.')}"
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    const clearAllBtn = notifications.length > 0 ? `
      <button class="btn-sm" onclick="clearAllNotifications()" style="font-size:12px">
        <i class="ti ti-trash"></i> ${t('profile.clearAll')}
      </button>
    ` : '';

    notificationsTabHtml = `
      <div id="ptab-content-notifications" class="ptab-content">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem;flex-wrap:wrap;gap:10px">
          <h3 style="margin:0;display:flex;align-items:center;gap:8px">
            <i class="ti ti-bell" style="color:var(--primary)"></i> ${t('profile.notificationsBox')}
          </h3>
          ${clearAllBtn}
        </div>
        ${notifItemsHtml}
      </div>
    `;
  }

  let responsesTabHtml = '';
  if (isOwn) {
    responsesTabHtml = `
      <div id="ptab-content-responses" class="ptab-content">
        <h3 style="margin-bottom:1rem">Encuestas que respondí</h3>
        <div id="my-responses-list">
          <div class="empty-state"><i class="ti ti-loader ti-spin"></i><h3>Cargando...</h3></div>
        </div>
      </div>
    `;
  }

  let settingsTabHtml = '';
  if (isOwn) {
    settingsTabHtml = `
      <div id="ptab-content-settings" class="ptab-content">
        <div class="settings-card">
          <h3>Foto de perfil</h3>
          <p class="text-muted" style="margin-bottom:12px">Pegá la URL de una imagen para tu foto de perfil (Imgur, Unsplash, etc.)</p>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <input class="form-input" id="profile-photo-url" placeholder="https://..." value="${photoURL}" style="flex:1;min-width:200px" maxlength="500">
            <button class="btn-primary-sm" onclick="applyProfilePhoto()"><i class="ti ti-check"></i> Aplicar</button>
          </div>
        </div>
        <div class="settings-card" style="margin-top:1rem">
          <h3>Importar encuesta</h3>
          <p class="text-muted" style="margin-bottom:12px">Importá una encuesta en formato ESDL generada por IA o exportada anteriormente.</p>
          <button class="btn-primary-sm" onclick="openImportModalProfile()"><i class="ti ti-upload"></i> Abrir importador</button>
        </div>
        <div class="settings-card" style="margin-top:1rem;background:linear-gradient(135deg,#FFF7ED,#FFEDD5);border-color:#FDBA74">
          <h3 style="color:#C2410C;display:flex;align-items:center;gap:8px">☕ Apoyar a OPPROS</h3>
          <p class="text-muted" style="margin-bottom:12px;color:#9A3412">Si OPPROS te es de utilidad y querés ayudar a mantener el proyecto libre y gratuito, podés invitarme un cafecito.</p>
          <a href="https://cafecito.app/dachmathcompany" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:8px;padding:8px 16px;background:linear-gradient(135deg, #FF813F 0%, #FF5A00 100%);color:white;border-radius:20px;font-weight:600;font-size:13px;text-decoration:none;box-shadow:0 4px 12px rgba(255,90,0,0.25)">
            <i class="ti ti-cup"></i> Invítame un Cafecito ☕
          </a>
        </div>
        <div class="settings-card" style="margin-top:1rem">
          <h3>Cuenta</h3>
          <p class="text-muted" style="margin-bottom:12px">Email: <strong>${me?.email || ''}</strong></p>
          <button class="nav-btn" onclick="doUserLogout()" style="color:var(--danger);border-color:var(--danger)">
            <i class="ti ti-logout"></i> Cerrar sesión
          </button>
        </div>
        <div class="settings-card" style="margin-top:1rem;border-color:var(--danger)">
          <h3 style="color:var(--danger)">Zona de peligro</h3>
          <p class="text-muted" style="margin-bottom:12px">
            Esto elimina permanentemente tu perfil, todas tus encuestas, todas las respuestas que recibiste
            y todas las respuestas que vos enviaste en encuestas de otras personas. No se puede deshacer.
          </p>
          <button class="nav-btn" onclick="confirmDeleteAccount()" style="color:var(--danger);border-color:var(--danger)">
            <i class="ti ti-trash"></i> Eliminar mi cuenta y todos mis datos
          </button>
        </div>
      </div>
    `;
  }

  let adminHeroTabHtml = '';
  if (isOwn && isSA) {
    adminHeroTabHtml = `
      <div id="ptab-content-adminhero" class="ptab-content">
        <div id="profile-admin-hero-container"></div>
      </div>
    `;
  }

  let adminThemeTabHtml = '';
  if (isOwn && isSA) {
    let savedCfg = {};
    try {
      savedCfg = JSON.parse(localStorage.getItem('oppros_admin_theme') || '{}');
    } catch(e) {}
    adminThemeTabHtml = `
      <div id="ptab-content-admintheme" class="ptab-content">
        ${buildThemeCustomizerInnerHtml(savedCfg)}
      </div>
    `;
  }

  let superadminTabHtml = '';
  if (isOwn && isSA) {
    superadminTabHtml = `
      <div id="ptab-content-superadmin" class="ptab-content">
        <div style="background:linear-gradient(135deg,#F5F3FF,#EDE9FE);border:1.5px solid #C4B5FD;border-radius:16px;padding:1.5rem;margin-bottom:1.5rem">
          <h3 style="color:#5B21B6;margin-bottom:4px"><i class="ti ti-shield-lock"></i> Panel Super Admin</h3>
          <p style="color:#6D28D9;font-size:13px">Podés ver la estructura de las encuestas y eliminarlas. Las respuestas, estadísticas y exportaciones son privadas de cada creador.</p>
        </div>
        <div id="superadmin-stats" style="margin-bottom:1.5rem"></div>
        <h3 style="margin-bottom:1rem">Todas las encuestas de la plataforma</h3>
        <div id="superadmin-surveys-list"></div>
      </div>
    `;
  }

  const ownProfileHeader = isOwn ? `
    <div id="profile-view-mode">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <h2 class="profile-name" style="margin:0">${displayName}</h2>
        <button class="btn-sm" onclick="enterProfileEditMode()" title="Editar información de perfil"><i class="ti ti-edit"></i> Editar perfil</button>
      </div>
      <p class="profile-handle">@${handle}</p>
      <p class="profile-bio">${bio || 'Sin descripción. Hacé clic en "Editar perfil" para agregar una.'}</p>
    </div>
    <div id="profile-edit-mode" style="display:none">
      <input id="profile-name-input" class="form-input profile-name-edit" value="${displayName}" placeholder="Tu nombre" maxlength="60">
      <input id="profile-handle-input" class="form-input profile-handle-edit" value="${handle}" placeholder="usuario" maxlength="30">
      <textarea id="profile-bio-input" class="profile-bio-edit" placeholder="Contá algo sobre vos..." maxlength="300">${bio}</textarea>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button class="btn-primary-sm" onclick="saveProfile()"><i class="ti ti-device-floppy"></i> Guardar</button>
        <button class="btn-sm" onclick="exitProfileEditMode()">Cancelar</button>
        <span id="profile-save-status" class="text-muted" style="font-size:12px"></span>
      </div>
    </div>
  ` : `
    <h2 class="profile-name">${displayName}</h2>
    <p class="profile-handle">@${handle}</p>
    <p class="profile-bio">${bio || 'Sin descripción.'}</p>
  `;

  const ownTabsHeader = isOwn ? `
    <button class="profile-tab" id="ptab-notifications" onclick="switchProfileTab('notifications')">
      <i class="ti ti-bell"></i> ${t('profile.notifications')}
      ${unreadCount > 0 ? `<span class="badge danger" style="margin-left:6px;background:var(--danger);color:white;padding:2px 7px;border-radius:10px;font-size:11px">${unreadCount}</span>` : ''}
    </button>
    <button class="profile-tab" id="ptab-responses" onclick="switchProfileTab('responses')">
      <i class="ti ti-message-check"></i> ${t('profile.myResponses')}
    </button>
    <button class="profile-tab" id="ptab-settings" onclick="switchProfileTab('settings')">
      <i class="ti ti-settings"></i> ${t('profile.settings')}
    </button>
    ${isSA ? `
    <button class="profile-tab profile-tab-accent" id="ptab-adminhero" onclick="switchProfileTab('adminhero')">
      <i class="ti ti-home-star" style="color:var(--primary)"></i> Encuesta del Hero
    </button>
    <button class="profile-tab profile-tab-accent" id="ptab-admintheme" onclick="switchProfileTab('admintheme')">
      <i class="ti ti-palette" style="color:var(--accent)"></i> ${t('profile.themeCustomizer')}
    </button>
    <button class="profile-tab profile-tab-sa" id="ptab-superadmin" onclick="switchProfileTab('superadmin')">
      <i class="ti ti-shield-lock" style="color:var(--primary)"></i> ${t('profile.superadmin')}
    </button>
    ` : ''}
  ` : '';

  const surveysFilterHeader = isOwn ? `
    <div class="profile-section-header">
      <h3>${t('profile.mySurveys')}</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button class="btn-primary-sm" onclick="openImportModalProfile()"><i class="ti ti-upload"></i> ${t('profile.import')}</button>
        <button class="btn-primary-sm" onclick="requireLoginThenCreate()"><i class="ti ti-plus"></i> ${t('nav.createSurvey')}</button>
        <a href="https://cafecito.app/dachmathcompany" target="_blank" rel="noopener noreferrer" class="btn-primary-sm" style="text-decoration:none;background:linear-gradient(135deg, #FF813F 0%, #FF5A00 100%);color:white;display:inline-flex;align-items:center;gap:6px;border:none;box-shadow:0 2px 8px rgba(255,90,0,0.25)" title="Comprar un cafecito">
          <i class="ti ti-cup"></i> <span>Comprar cafecito</span>
        </a>
      </div>
    </div>
    <div class="profile-filter-bar">
      <button class="filter-chip active" onclick="filterProfileSurveys('all', this)">${t('profile.filterAll')}</button>
      <button class="filter-chip" onclick="filterProfileSurveys('active', this)">${t('profile.filterActive')}</button>
      <button class="filter-chip" onclick="filterProfileSurveys('draft', this)">${t('profile.filterDraft')}</button>
      <button class="filter-chip" onclick="filterProfileSurveys('closed', this)">${t('profile.filterClosed')}</button>
    </div>
  ` : `<h3 style="margin-bottom:1rem">${t('profile.publicSurveys')}</h3>`;

  container.innerHTML = `
    <nav>
      <div class="nav-logo" onclick="goToHome()" style="cursor:pointer;display:flex;align-items:center;gap:8px">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0">
          <rect x="2.5" y="2.5" width="19" height="19" rx="6.5" fill="var(--primary)" fill-opacity="0.18" stroke="var(--primary)" stroke-width="2"/>
          <path d="M7.5 12L10.5 15L16.5 8.5" stroke="var(--primary)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span style="font-weight:700;font-size:16px;letter-spacing:-0.02em;color:var(--text)">OPPROS</span>
      </div>
      <button class="nav-btn" onclick="appBack('#home')" title="Volver"><i class="ti ti-arrow-left"></i><span class="nav-txt"> Volver</span></button>
      <div class="nav-spacer"></div>
      ${!me ? `<button class="nav-btn" onclick="openUserLogin()" title="Iniciar sesión"><i class="ti ti-login"></i><span class="nav-txt"> Iniciar sesión</span></button>` : ''}
      <button class="nav-btn primary" onclick="requireLoginThenCreate()" title="Nueva encuesta"><i class="ti ti-plus"></i><span class="nav-txt"> Nueva encuesta</span></button>
      ${me ? `
      <img src="${me.photoURL||''}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"
        style="width:34px;height:34px;border-radius:50%;object-fit:cover;border:2px solid var(--border);cursor:pointer;flex-shrink:0"
        onclick="renderProfileScreen('${me.uid}')" title="${me.displayName||me.email}">
      <div style="display:none;width:34px;height:34px;border-radius:50%;background:var(--primary);color:white;align-items:center;justify-content:center;font-weight:700;cursor:pointer;font-size:14px;flex-shrink:0"
        onclick="renderProfileScreen('${me.uid}')">${(me.displayName||'U')[0].toUpperCase()}</div>
      ` : ''}
    </nav>

    <div class="profile-layout">
      <!-- HERO PERFIL -->
      <div class="profile-card">
        <div class="profile-avatar-wrap">
          ${photoURL ? `<img src="${photoURL}" class="profile-avatar" onerror="this.src='https://via.placeholder.com/100?text=User'">` : `<div class="profile-avatar-placeholder">${(displayName||'U')[0].toUpperCase()}</div>`}
        </div>
        <div class="profile-info" id="profile-info-container">
          ${ownProfileHeader}
        </div>
      </div>

      <!-- TABS -->
      <div class="profile-tabs">
        <button class="profile-tab active" id="ptab-surveys" onclick="switchProfileTab('surveys')">
          <i class="ti ti-clipboard-list"></i> ${isOwn ? t('profile.mySurveys') : t('profile.publicSurveys')}
        </button>
        ${ownTabsHeader}
      </div>

      <!-- TAB: Mis Encuestas -->
      <div id="ptab-content-surveys" class="ptab-content active">
        ${surveysFilterHeader}
        <div id="profile-surveys-grid" class="surveys-grid">
          ${surveysContentHtml}
        </div>
      </div>

      <!-- TAB: Notificaciones -->
      ${notificationsTabHtml}

      <!-- TAB: Mis Respuestas -->
      ${responsesTabHtml}

      <!-- TAB: Configuración -->
      ${settingsTabHtml}

      <!-- TAB: Encuesta del Hero (Exclusivo Admin) -->
      ${adminHeroTabHtml}

      <!-- TAB: Personalización de Tema App (Exclusivo Admin) -->
      ${adminThemeTabHtml}

      <!-- TAB: Super Admin -->
      ${superadminTabHtml}

    </div>

    <!-- IMPORT MODAL (dentro del perfil) -->
    <div id="import-modal-profile" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:3000;align-items:center;justify-content:center;padding:1rem">
      <div style="background:var(--surface);border-radius:var(--radius-lg);box-shadow:0 20px 60px rgba(0,0,0,.25);width:100%;max-width:580px;overflow:hidden">
        <div style="padding:1.5rem">
          <p class="text-muted" style="margin-bottom:1rem;font-size:13px">Pegá el texto ESDL o seleccioná un archivo <code>.survey</code>. <button onclick="downloadGuide()" style="border:none;background:none;color:var(--primary);cursor:pointer;font-size:13px;padding:0;text-decoration:underline">Descargar guía para IA</button></p>
          <input type="file" accept=".survey,.txt" id="import-file-profile" style="margin-bottom:10px;font-size:13px" onchange="handleImportFileProfile(this)">
          <textarea id="import-textarea-profile" rows="8" style="width:100%;border:1.5px solid var(--border);border-radius:8px;padding:10px;font-size:13px;font-family:monospace;resize:vertical;background:var(--bg);color:var(--text)" placeholder="Pegá el contenido ESDL aquí..." oninput="previewImportProfile()" onpaste="setTimeout(previewImportProfile, 50)" onchange="previewImportProfile()"></textarea>
          <div id="import-feedback-profile" class="import-feedback" style="margin:8px 0;min-height:20px"></div>

          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">
            <button onclick="closeImportModalProfile()" class="nav-btn">Cancelar</button>
            <button id="import-confirm-btn-profile" class="btn-primary-sm" disabled onclick="confirmImportProfile()"><i class="ti ti-check"></i> Importar</button>
          </div>
        </div>
      </div>
    </div>

    <!-- DELETE ACCOUNT MODAL (PANTALLA DE BORRADO TOTAL) -->
    <div id="delete-account-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:3500;align-items:center;justify-content:center;padding:1rem;backdrop-filter:blur(4px)" onclick="if(event.target===this)closeDeleteAccountModal()">
      <div style="background:var(--surface);border-radius:var(--radius-lg);box-shadow:0 25px 70px rgba(0,0,0,.35);width:100%;max-width:560px;overflow:hidden;border:1.5px solid var(--danger)">
        
        <!-- HEADER -->
        <div style="padding:1.25rem 1.5rem;background:linear-gradient(135deg, #FEF2F2, #FEE2E2);border-bottom:1px solid #FCA5A5;display:flex;align-items:center;justify-content:space-between">
          <span style="font-weight:800;color:#DC2626;display:flex;align-items:center;gap:8px;font-size:1.05rem">
            <i class="ti ti-alert-triangle" style="font-size:1.3rem"></i> Eliminación Definitiva de Cuenta y Datos
          </span>
          <button onclick="closeDeleteAccountModal()" style="background:none;border:none;cursor:pointer;font-size:1.2rem;color:#DC2626"><i class="ti ti-x"></i></button>
        </div>

        <!-- BODY -->
        <div style="padding:1.5rem;max-height:80vh;overflow-y:auto">
          
          <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:var(--radius);padding:1rem;margin-bottom:1.25rem">
            <p style="margin:0;font-size:13px;color:#991B1B;font-weight:600;line-height:1.5">
              ⚠️ Esta acción es <strong>IRREVERSIBLE y PERMANENTE</strong> (Ley N° 25.326 ARCO). Una vez confirmada, no podrás recuperar ninguna información.
            </p>
          </div>

          <h4 style="margin:0 0 10px;font-size:14px;color:var(--text)">Detalle de todo lo que se eliminará de nuestros servidores:</h4>

          <!-- CHECKLIST DE BORRADO -->
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:1.5rem">
            
            <div style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--surface2);border-radius:var(--radius);border:1px solid var(--border)">
              <i class="ti ti-trash" style="color:var(--danger);font-size:1.2rem;margin-top:2px"></i>
              <div>
                <strong style="font-size:13px;color:var(--text)">1. Todas tus encuestas creadas</strong>
                <p style="margin:2px 0 0;font-size:12px;color:var(--text2)">Títulos, descripciones, preguntas, configuraciones e imágenes subidas.</p>
              </div>
            </div>

            <div style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--surface2);border-radius:var(--radius);border:1px solid var(--border)">
              <i class="ti ti-chart-bar" style="color:var(--danger);font-size:1.2rem;margin-top:2px"></i>
              <div>
                <strong style="font-size:13px;color:var(--text)">2. Todas las respuestas de tus encuestas</strong>
                <p style="margin:2px 0 0;font-size:12px;color:var(--text2)">Los datos individuales, estadísticas y gráficos recibidos en tus encuestas.</p>
              </div>
            </div>

            <div style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--surface2);border-radius:var(--radius);border:1px solid var(--border)">
              <i class="ti ti-message-x" style="color:var(--danger);font-size:1.2rem;margin-top:2px"></i>
              <div>
                <strong style="font-size:13px;color:var(--text)">3. Tus respuestas enviadas en encuestas de otros</strong>
                <p style="margin:2px 0 0;font-size:12px;color:var(--text2)">Se borrará tu registro de respuestas enviadas en encuestas ajenas.</p>
              </div>
            </div>

            <div style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--surface2);border-radius:var(--radius);border:1px solid var(--border)">
              <i class="ti ti-user-x" style="color:var(--danger);font-size:1.2rem;margin-top:2px"></i>
              <div>
                <strong style="font-size:13px;color:var(--text)">4. Perfil de usuario y datos privados</strong>
                <p style="margin:2px 0 0;font-size:12px;color:var(--text2)">Nombre, usuario (@handle), biografía, foto y dirección de email registrada.</p>
              </div>
            </div>

            <div style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:var(--surface2);border-radius:var(--radius);border:1px solid var(--border)">
              <i class="ti ti-key-off" style="color:var(--danger);font-size:1.2rem;margin-top:2px"></i>
              <div>
                <strong style="font-size:13px;color:var(--text)">5. Credenciales de sesión y almacenamiento local</strong>
                <p style="margin:2px 0 0;font-size:12px;color:var(--text2)">Cuenta de Firebase Auth y cache de memoria en el navegador (localStorage).</p>
              </div>
            </div>

          </div>

          <!-- CONFIRM INPUT -->
          <div style="background:var(--surface2);padding:1rem;border-radius:var(--radius);border:1px solid var(--border)">
            <p style="margin:0 0 8px;font-size:13px;font-weight:600;color:var(--text)">
              Para confirmar la eliminación definitiva, escribí <span style="color:var(--danger)">ELIMINAR</span> en mayúsculas:
            </p>
            <input id="delete-account-confirm-input" class="form-input" placeholder="ELIMINAR" style="width:100%;font-size:14px;font-weight:700;letter-spacing:1px">
          </div>

          <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:1.25rem">
            <button onclick="closeDeleteAccountModal()" class="nav-btn" style="padding:10px 18px">Cancelar</button>
            <button id="delete-account-confirm-btn" class="nav-btn" style="background:var(--danger);color:white;border-color:var(--danger);padding:10px 20px;font-weight:600" onclick="executeDeleteAccount()">
              <i class="ti ti-trash"></i> Confirmar y Eliminar Todo
            </button>
          </div>

        </div>
      </div>
    </div>
  `;

  if (isOwn) {
    loadMyResponses(profileUid);
    if (isSA) {
      // El superadmin necesita VER todas las encuestas de la plataforma
      getAllSurveysAdmin().then(allForAdmin => loadSuperAdminPanel(allForAdmin));
    }
  }

  _lastRenderedProfileUid = profileUid;
}

// ============================================================
// SURVEY CARD EN PERFIL
// ============================================================
function renderProfileSurveyCard(s, isOwn) {
  const statusLabels = { active: 'Activa', draft: 'Borrador', closed: 'Cerrada' };
  const visLabels = {
    public: '<i class="ti ti-world"></i> Pública',
    private_link: '<i class="ti ti-link"></i> Con link',
    private_access: '<i class="ti ti-lock"></i> Restringida'
  };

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
  const catIcon = meta.icon;

  const safeTitle = escapeHtml(s.title);
  const safeDesc = escapeHtml(s.description || 'Sin descripción');

  return `
    <div class="survey-card" data-status="${s.status}" data-vis="${s.visibility||'public'}" style="--card-color:${color};--card-glow:${color}33;">
      <div class="survey-card-top-bar">
        <div class="feed-card-icon-badge" style="width:38px;height:38px;font-size:1.2rem;border-radius:12px">
          <i class="ti ${catIcon}"></i>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <span class="feed-category-pill" style="font-size:11px;padding:3px 8px">${t('categories.' + catKey)}</span>
          <span class="badge ${s.status}">${statusLabels[s.status]||s.status}</span>
        </div>
      </div>
      <div class="survey-card-header" style="margin-top:0.4rem">
        <h3 style="font-size:1.05rem;font-weight:700;color:var(--text)">${safeTitle}</h3>
      </div>
      <p class="text-muted" style="font-size:13px;line-height:1.5;margin-bottom:0.75rem">${safeDesc}</p>
      <div class="survey-meta">
        <span><i class="ti ti-help-circle"></i> ${s.questions?.length||0} preguntas</span>
        <span><i class="ti ti-message-dots" style="color:var(--primary)"></i> ${s.responseCount||0} respuestas</span>
        ${s.visibility ? `<span style="font-size:11px;color:var(--text2)">${visLabels[s.visibility]||''}</span>` : ''}
      </div>
      <div class="survey-actions">
        <button class="btn-sm primary" onclick="takeSurvey('${s.id}','${s._ownerId || s.ownerId || ''}')"><i class="ti ti-eye"></i> Ver</button>
        ${isOwn ? `
          ${s.status === 'draft' ? `<button class="btn-sm" style="border-color:#10B981;color:#10B981" onclick="publishSurvey('${s.id}')"><i class="ti ti-world"></i> Publicar</button>` : ''}
          <button class="btn-sm" onclick="editSurvey('${s.id}')"><i class="ti ti-edit"></i> Editar</button>
          <button class="btn-sm" onclick="showProfileAnalysis('${s.id}', '${s._ownerId || s.ownerId || ''}')"><i class="ti ti-chart-bar"></i> ${t('analysis.stats')}</button>
          <button class="btn-sm" onclick="openShareModal('${s.id}','${s._ownerId || s.ownerId || ''}', '${safeTitle.replace(/'/g, "\\'")}')" title="Compartir y Código QR"><i class="ti ti-share"></i> Compartir</button>
          <button class="btn-sm" onclick="exportSurveyProfile('${s.id}')" title="Exportar CSV"><i class="ti ti-download"></i></button>
          <button class="btn-sm danger" onclick="deleteProfileSurvey('${s.id}')" title="Eliminar"><i class="ti ti-trash"></i></button>
        ` : `
          <button class="btn-sm primary" onclick="takeSurvey('${s.id}','${s._ownerId || s.ownerId || ''}')"><i class="ti ti-send"></i> Responder</button>
          <button class="btn-sm" onclick="openShareModal('${s.id}','${s._ownerId || s.ownerId || ''}', '${safeTitle.replace(/'/g, "\\'")}')" title="Compartir y QR"><i class="ti ti-share"></i></button>
        `}
      </div>
    </div>
  `;
}

// ============================================================
// SUPER ADMIN PANEL
// ============================================================
async function loadSuperAdminPanel(allSurveys) {
  const statsEl = document.getElementById('superadmin-stats');
  const listEl  = document.getElementById('superadmin-surveys-list');
  if (!statsEl || !listEl) return;

  // El superadmin NO accede a respuestas — solo datos estructurales de encuestas
  const active = allSurveys.filter(s => s.status === 'active').length;
  const closed = allSurveys.filter(s => s.status === 'closed').length;
  const uniqueOwners = new Set(allSurveys.map(s => s.ownerId).filter(Boolean)).size;

  statsEl.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:1rem">
      <div class="stat-card"><div class="stat-label">Total encuestas</div><div class="stat-value">${allSurveys.length}</div><div class="stat-sub">${active} activas · ${closed} cerradas</div></div>
      <div class="stat-card"><div class="stat-label">Usuarios creadores</div><div class="stat-value">${uniqueOwners}</div><div class="stat-sub">Con encuestas</div></div>
    </div>
    <div style="margin-top:10px;padding:8px 12px;background:#FEF3C7;border:1px solid #FCD34D;border-radius:8px;font-size:12px;color:#92400E;display:flex;align-items:center;gap:6px">
      <i class="ti ti-lock"></i>
      Las respuestas, estadísticas y exportaciones CSV son privadas de cada creador. El superadmin solo puede ver la estructura y eliminar encuestas.
    </div>`;

  if (!allSurveys.length) {
    listEl.innerHTML = '<p class="text-muted">Sin encuestas en la plataforma.</p>';
    return;
  }

  const Q_TYPE_LABELS = {
    text:'Texto corto', textarea:'Texto largo', single:'Única opción', multi:'Múltiple',
    slider:'Deslizable', rating:'Calificación', nps:'NPS', number:'Número',
    date:'Fecha', time:'Hora', email:'Email', image_choice:'Imagen',
    matrix:'Matriz', ranking:'Ranking', dropdown:'Desplegable', yes_no:'Sí/No', quiz:'Test/Quiz'
  };

  listEl.innerHTML = allSurveys.map(s => {
    const stLabel = {active:'Activa',draft:'Borrador',closed:'Cerrada'}[s.status]||s.status;
    const owner = s.ownerName || s.ownerId || 'Usuario desconocido';

    const questionsHTML = s.questions?.length
      ? `<div style="margin-top:10px;border-top:1px solid var(--border);padding-top:10px">
          <div style="font-size:12px;font-weight:600;color:var(--text2);margin-bottom:6px">
            <i class="ti ti-list"></i> ${s.questions.length} pregunta(s) — <span style="font-weight:400;color:var(--text3)">solo estructura, sin respuestas</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px">
            ${s.questions.map((q, i) => {
              let opts = '';
              if (['single','multi','dropdown'].includes(q.type) && q.options?.length) {
                opts = `<div style="margin-top:3px;display:flex;flex-wrap:wrap;gap:3px">${q.options.map(o=>`<span style="font-size:11px;background:var(--surface2);border:1px solid var(--border);border-radius:4px;padding:1px 5px">${o}</span>`).join('')}</div>`;
              } else if (q.type==='rating') {
                opts = `<span style="font-size:11px;color:var(--text3)">★ ${q.stars||5} estrellas</span>`;
              } else if (q.type==='slider') {
                opts = `<span style="font-size:11px;color:var(--text3)">${q.sliderMin??0} → ${q.sliderMax??100}</span>`;
              }
              return `<div style="padding:6px 10px;background:var(--surface2);border-radius:6px;border-left:3px solid var(--primary)">
                <div style="display:flex;align-items:center;gap:6px">
                  <span style="font-size:11px;font-weight:700;color:var(--text3)">P${i+1}</span>
                  <span style="font-size:13px;flex:1">${q.text||'(sin texto)'}</span>
                  <span style="font-size:11px;background:var(--surface);border:1px solid var(--border);border-radius:4px;padding:1px 6px;white-space:nowrap">${Q_TYPE_LABELS[q.type]||q.type}</span>
                  ${q.required?'<span style="font-size:11px;color:#DC2626">*</span>':''}
                </div>${opts}
              </div>`;
            }).join('')}
          </div>
        </div>`
      : '<p class="text-muted" style="font-size:12px;margin-top:6px">Sin preguntas.</p>';

    return `<div class="analysis-card" style="margin-bottom:1rem">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap">
        <div style="flex:1;min-width:200px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">
            <strong>${s.title}</strong>
            <span class="badge ${s.status}">${stLabel}</span>
            ${s.isQuiz?'<span class="badge" style="background:#EDE9FE;color:#6D28D9"><i class="ti ti-trophy"></i> Quiz</span>':''}
          </div>
          <p class="text-muted" style="font-size:12px;margin-bottom:2px">${s.description||'Sin descripción'}</p>
          <div style="font-size:12px;color:var(--text3);display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span><i class="ti ti-user"></i> ${owner}</span>
            ${s.createdAt?`<span>· Creada ${new Date(s.createdAt).toLocaleDateString('es')}</span>`:''}
            <span style="background:#FEF3C7;color:#92400E;border-radius:4px;padding:1px 7px;font-size:11px"><i class="ti ti-lock"></i> Respuestas privadas del creador</span>
          </div>
        </div>
        <button class="btn-sm danger" onclick="deleteSurveyFromAdmin('${s.id}','${s._ownerId||s.ownerId||''}')" title="Eliminar encuesta de la plataforma">
          <i class="ti ti-trash"></i> Eliminar
        </button>
      </div>
      ${questionsHTML}
    </div>`;
  }).join('');
}
// ============================================================
// ANÁLISIS DE ENCUESTA PROPIA (inline en el perfil)
// ============================================================
window.showProfileAnalysis = async function(surveyId, ownerUid = null) {
  const allSurveys = await getSurveys();
  const survey = allSurveys.find(s => s.id === surveyId && (!ownerUid || s._ownerId === ownerUid || s.ownerId === ownerUid))
    || await getSurveyById(surveyId, ownerUid);
  if (!survey) return;
  const responses = await getResponses(surveyId, survey._ownerId);

  // Mostrar en un modal rápido
  let existing = document.getElementById('profile-analysis-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'profile-analysis-modal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:4000;overflow-y:auto;padding:2rem 1rem';
  modal.innerHTML = `
    <div style="max-width:800px;margin:0 auto;background:var(--surface);border-radius:var(--radius-lg);box-shadow:0 20px 60px rgba(0,0,0,.3);overflow:hidden">
      <div style="padding:1.25rem 1.5rem;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;background:var(--surface);z-index:1">
        <strong style="font-size:1.1rem">${survey.title} — Análisis</strong>
        <div style="display:flex;gap:8px">
          <button class="btn-sm" onclick="exportSurveyProfileById('${surveyId}','${survey._ownerId || survey.ownerId || ''}')"><i class="ti ti-download"></i> CSV</button>
          <button onclick="document.getElementById('profile-analysis-modal').remove()" style="background:none;border:none;cursor:pointer;font-size:1.3rem;color:var(--text2)"><i class="ti ti-x"></i></button>
        </div>
      </div>
      <div style="padding:1.5rem" id="profile-analysis-content">
        ${!responses.length ? '<p class="text-muted">Sin respuestas aún.</p>' : renderAnalysisHTML(survey, responses)}
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
};

function renderAnalysisHTML(survey, responses) {
  if (!responses.length) return '<p class="text-muted">Sin respuestas.</p>';
  return survey.questions.map((q, qi) => {
    const qAnswers = responses
      .filter(r => r.answers && r.answers[q.id] !== undefined && r.answers[q.id] !== null && r.answers[q.id] !== '')
      .map(r => r.answers[q.id]);
    const total = qAnswers.length;

    let inner = '';
    if (['single','multi','dropdown','yes_no','image_choice'].includes(q.type)) {
      const counts = {};
      qAnswers.forEach(a => {
        if (Array.isArray(a)) a.forEach(v => counts[v] = (counts[v]||0)+1);
        else counts[a] = (counts[a]||0)+1;
      });
      const sorted = Object.entries(counts).sort((a,b) => b[1]-a[1]);
      const maxV = sorted[0]?.[1]||1;
      inner = sorted.map(([label, count]) => `
        <div class="bar-row">
          <div class="bar-label" title="${label}">${label}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.round(count/maxV*100)}%"></div></div>
          <div class="bar-count">${count} <span style="color:var(--text3)">(${Math.round(count/total*100)}%)</span></div>
        </div>`).join('');
    } else if (['slider','number','rating','nps'].includes(q.type)) {
      const nums = qAnswers.map(Number).filter(n => !isNaN(n));
      if (nums.length) {
        const avg = (nums.reduce((a,b)=>a+b,0)/nums.length).toFixed(2);
        const min = Math.min(...nums);
        const max = Math.max(...nums);
        inner = `<div style="display:flex;gap:1rem;flex-wrap:wrap;font-size:14px">
          <span><strong>Promedio:</strong> ${avg}</span>
          <span><strong>Mín:</strong> ${min}</span>
          <span><strong>Máx:</strong> ${max}</span>
          <span><strong>Respuestas:</strong> ${nums.length}</span>
        </div>`;
      }
    } else {
      inner = qAnswers.slice(0,20).map(a => {
        const valStr = window.formatAnswerValue ? window.formatAnswerValue(q, a) : (typeof a === 'object' ? JSON.stringify(a) : a);
        return `<div class="response-item" style="font-size:13px;padding:6px 10px;margin-bottom:4px;background:var(--surface2);border-radius:6px">${valStr}</div>`;
      }).join('');
    }

    return `<div style="margin-bottom:1.5rem;padding-bottom:1.5rem;border-bottom:1px solid var(--border)">
      <h4 style="margin-bottom:8px;font-size:15px">${qi+1}. ${q.text||'(sin texto)'} <span style="font-weight:400;color:var(--text3);font-size:12px">(${total} respuestas)</span></h4>
      ${inner}
    </div>`;
  }).join('');
}

// ============================================================
// EXPORT CSV DE ENCUESTA PROPIA
// ============================================================
window.exportSurveyProfileById = async function(surveyId, ownerUid = null) {
  const allSurveys = await getSurveys();
  const survey = allSurveys.find(s => s.id === surveyId && (!ownerUid || s._ownerId === ownerUid || s.ownerId === ownerUid))
    || await getSurveyById(surveyId, ownerUid);
  if (!survey) return;
  const responses = await getResponses(surveyId, survey._ownerId);
  exportResponsesToCSV(survey, responses);
};

window.exportSurveyProfile = async function(surveyId) {
  // Exportar como archivo .survey (ESDL)
  const allSurveys = await getSurveys();
  const survey = allSurveys.find(s => s.id === surveyId);
  if (!survey) return;
  const text = serializeSurvey(survey);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  const slug = survey.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,40)||'encuesta';
  a.href = url; a.download = `${slug}.survey`; a.click();
  URL.revokeObjectURL(url);
};

window.showProfileAnalysis = function(surveyId, ownerUid = null) {
  const ownerPart = ownerUid ? `${ownerUid}/` : '';
  location.hash = `#analysis/${ownerPart}${surveyId}`;
};

// ============================================================
// MY RESPONSES
// ============================================================
async function loadMyResponses(userUid) {
  const container = document.getElementById('my-responses-list');
  if (!container) return;
  try {
    const myResps = await getResponsesByUser(userUid);
    myResps.sort((a, b) => b.response.timestamp - a.response.timestamp);

    if (!myResps.length) {
      container.innerHTML = `<div class="empty-state"><i class="ti ti-message-check"></i><h3>Todavía no respondiste ninguna encuesta</h3><p>Explorá las encuestas públicas y participá.</p></div>`;
      return;
    }

    container.innerHTML = myResps.map(({ survey, response }) => {
      const date = new Date(response.timestamp).toLocaleDateString('es',{day:'2-digit',month:'short',year:'numeric'});
      return `
        <div class="response-history-card">
          <div class="rhc-title">${survey.title}</div>
          <div class="rhc-meta">
            <i class="ti ti-calendar"></i> ${date}
            ${survey.questions?.length ? `· ${survey.questions.length} preguntas` : ''}
            ${response.editedAt ? `· <span style="color:var(--warning)">Editada</span>` : ''}
          </div>
          <div class="rhc-answers">
            ${(survey.questions||[]).slice(0,3).map(q => {
              const a = response.answers?.[q.id];
              if (a===undefined||a===null||a==='') return '';
              const val = Array.isArray(a) ? a.join(', ') : String(a);
              return `<div class="rhc-answer-row"><span class="rhc-q">${q.text||'Pregunta'}</span><span class="rhc-a">${val.substring(0,80)}${val.length>80?'…':''}</span></div>`;
            }).join('')}
          </div>
          <div style="display:flex;gap:8px;margin-top:10px">
            <button class="btn-sm" onclick="takeSurvey('${survey.id}','${survey._ownerId || survey.ownerId || ''}')"><i class="ti ti-eye"></i> Ver encuesta</button>
            ${survey.allowEdit ? `<button class="btn-sm" onclick="editResponseMode('${survey.id}','${response.id}','${survey._ownerId || survey.ownerId || ''}')"><i class="ti ti-edit"></i> Editar mi respuesta</button>` : ''}
          </div>
        </div>`;
    }).join('');
  } catch(e) {
    container.innerHTML = '<p class="text-muted">No se pudieron cargar las respuestas.</p>';
  }
}

// ============================================================
// IMPORT MODAL EN PERFIL
// ============================================================
window.openImportModalProfile = function() {
  const modal = document.getElementById('import-modal-profile');
  if (modal) modal.style.display = 'flex';
};
window.closeImportModalProfile = function() {
  const modal = document.getElementById('import-modal-profile');
  if (modal) { modal.style.display = 'none'; }
  const ta = document.getElementById('import-textarea-profile');
  const fb = document.getElementById('import-feedback-profile');
  const btn = document.getElementById('import-confirm-btn-profile');
  const fi = document.getElementById('import-file-profile');
  if (ta) ta.value = '';
  if (fb) { fb.innerHTML = ''; fb.className = 'import-feedback'; }
  if (btn) btn.disabled = true;
  if (fi) fi.value = '';
  window._pendingImportSurveyProfile = null;
};
window.handleImportFileProfile = function(input) {
  const file = input.files[0];
  if (!file) return;
  if (file.size > 10_000_000) {
    const fb = document.getElementById('import-feedback-profile');
    if (fb) { fb.textContent = 'El archivo es demasiado grande (máximo 10 MB).'; fb.style.color = 'var(--danger)'; }
    return;
  }
  const reader = new FileReader();
  reader.onload = e => {
    const ta = document.getElementById('import-textarea-profile');
    if (ta) ta.value = e.target.result;
    previewImportProfile();
  };
  reader.readAsText(file, 'utf-8');
};
window.previewImportProfile = function() {
  const ta = document.getElementById('import-textarea-profile');
  const fb = document.getElementById('import-feedback-profile');
  const btn = document.getElementById('import-confirm-btn-profile');
  const text = ta ? ta.value.trim() : '';
  if (!text) {
    if (fb) { fb.innerHTML = ''; fb.className = 'import-feedback'; }
    if (btn) btn.disabled = true;
    window._pendingImportSurveyProfile = null;
    return;
  }
  const { survey, errors } = parseSurveyText(text);
  if (!survey || !survey.questions.length) {
    if (fb) {
      fb.innerHTML = `<i class="ti ti-alert-circle"></i> No se pudo leer la encuesta. Verificá el formato ESDL.<br>${errors.map(e=>`• ${e}`).join('<br>')}`;
      fb.className = 'import-feedback error';
    }
    if (btn) btn.disabled = true;
    window._pendingImportSurveyProfile = null;
    return;
  }
  let msg = `<i class="ti ti-check"></i> <strong>${survey.title}</strong> — ${survey.questions.length} pregunta(s) detectada(s).`;
  if (errors.length) {
    msg += `<br><small style="color:var(--warning)">Advertencias: ${errors.map(e=>`• ${e}`).join('; ')}</small>`;
  }
  msg += `<br><small style="color:var(--text3)"><i class="ti ti-lock"></i> Se importará como borrador privado. Podés publicarla desde tu perfil cuando esté lista.</small>`;
  if (fb) { fb.innerHTML = msg; fb.className = 'import-feedback ok'; }
  if (btn) btn.disabled = false;
  window._pendingImportSurveyProfile = survey;
};
window.confirmImportProfile = async function() {
  const survey = window._pendingImportSurveyProfile;
  if (!survey) return;
  const me = currentUser();
  if (!me) {
    alert('Iniciá sesión para importar una encuesta a tu cuenta.');
    if (window.openUserLogin) window.openUserLogin();
    return;
  }
  survey.ownerId = me.uid;
  survey._ownerId = me.uid;
  survey.ownerName = me.displayName || me.email;

  const btn = document.getElementById('import-confirm-btn-profile');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="ti ti-loader" style="animation:spin 1s linear infinite"></i> Importando...';
  }

  try {
    const existing = await getSurveys();
    const dup = (existing || []).find(s => s && s.title && s.title.trim().toLowerCase() === survey.title.trim().toLowerCase());
    if (dup) {
      const ok = confirm(`Ya existe una encuesta llamada "${survey.title}". ¿Importar de todas formas?`);
      if (!ok) {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ti ti-check"></i> Importar'; }
        return;
      }
    }
    await saveSurveyItem(survey);
    closeImportModalProfile();
    renderProfileScreen(me.uid);
  } catch(err) {
    console.error('[confirmImportProfile]', err);
    alert('Error al guardar la encuesta: ' + (err.message || err));
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ti ti-check"></i> Importar'; }
  }
};

// ============================================================
// TAB SWITCHING
// ============================================================
window.switchProfileTab = function(tab) {
  document.querySelectorAll('.profile-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.ptab-content').forEach(c => c.classList.remove('active'));
  const tabBtn = document.getElementById('ptab-' + tab);
  const tabContent = document.getElementById('ptab-content-' + tab);
  if (tabBtn) {
    tabBtn.classList.add('active');
    try {
      tabBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    } catch (_) {}
  }
  if (tabContent) tabContent.classList.add('active');
  if (tab === 'adminhero') {
    setTimeout(() => {
      const container = document.getElementById('profile-admin-hero-container');
      if (container && window.renderAdminHero) window.renderAdminHero(container);
    }, 40);
  }
  if (tab === 'admintheme') {
    setTimeout(() => {
      if (window.updateLivePalettePreview) window.updateLivePalettePreview();
      if (window.updateLiveCornerPreview) window.updateLiveCornerPreview();
    }, 40);
  }
};

// ============================================================
// FILTER SURVEYS
// ============================================================
window.filterProfileSurveys = function(filter, btn) {
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.querySelectorAll('#profile-surveys-grid .survey-card').forEach(card => {
    card.style.display = (filter === 'all' || card.dataset.status === filter) ? '' : 'none';
  });
};

// ============================================================
// SAVE PROFILE
// ============================================================
window.saveProfile = async function() {
  const u = currentUser();
  if (!u) return;
  const name     = document.getElementById('profile-name-input')?.value?.trim() || '';
  const handle   = document.getElementById('profile-handle-input')?.value?.trim() || '';
  const bio      = document.getElementById('profile-bio-input')?.value?.trim() || '';
  const photoURL = document.getElementById('profile-photo-url')?.value?.trim() || u.photoURL || '';
  try {
    await saveUserProfile({ displayName: name, handle, bio, photoURL, uid: u.uid, email: u.email });
    const status = document.getElementById('profile-save-status');
    if (status) { status.textContent = 'Guardado ✓'; setTimeout(() => status.textContent = '', 2500); }
    window.exitProfileEditMode && window.exitProfileEditMode();
    const viewMode = document.getElementById('profile-view-mode');
    if (viewMode) {
      const nameEl = viewMode.querySelector('.profile-name');
      const handleEl = viewMode.querySelector('.profile-handle');
      const bioEl = viewMode.querySelector('.profile-bio');
      if (nameEl) nameEl.textContent = name;
      if (handleEl) handleEl.textContent = '@' + handle;
      if (bioEl) bioEl.textContent = bio || 'Sin descripción. Hacé clic en "Editar perfil" para agregar una.';
    }
  } catch(e) {
    console.error('[saveProfile] Error:', e);
    alert('Error al guardar el perfil: ' + (e.message || e));
  }
};

window.applyProfilePhoto = async function() {
  const url = document.getElementById('profile-photo-url')?.value?.trim();
  const img = document.getElementById('profile-avatar-img');
  const placeholder = document.getElementById('profile-avatar-placeholder');
  if (img && url) { img.src = url; img.style.display = ''; }
  if (placeholder) placeholder.style.display = 'none';
  await window.saveProfile();
};

// ============================================================
// DELETE / SHARE SURVEY
// ============================================================
window.deleteProfileSurvey = async function(id) {
  if (!confirm('¿Eliminar esta encuesta? Esta acción no se puede deshacer.')) return;
  try {
    await deleteSurvey(id);
    const u = currentUser();
    if (u) renderProfileScreen(u.uid);
  } catch(e) {
    console.error('[deleteProfileSurvey] Error:', e);
    alert('Error al eliminar la encuesta: ' + (e.message || e));
  }
};

window.copyProfileSurveyLink = function(id, ownerUid = null) {
  const ownerPart = ownerUid ? `${ownerUid}/` : '';
  const url = `${location.origin}${location.pathname}#survey/${ownerPart}${id}`;
  navigator.clipboard.writeText(url).then(() => alert('¡Link copiado!\n' + url));
};

// ============================================================
// F5 — PROFILE EDIT MODE TOGGLE
// ============================================================
window.enterProfileEditMode = function() {
  const view = document.getElementById('profile-view-mode');
  const edit = document.getElementById('profile-edit-mode');
  if (view) view.style.display = 'none';
  if (edit) edit.style.display = 'block';
};

window.exitProfileEditMode = function() {
  const view = document.getElementById('profile-view-mode');
  const edit = document.getElementById('profile-edit-mode');
  if (view) view.style.display = 'block';
  if (edit) edit.style.display = 'none';
};

// ============================================================
// F8 — PUBLICAR ENCUESTA DESDE PERFIL
// ============================================================
window.publishSurvey = async function(id) {
  const surveys = await getSurveys();
  const s = surveys.find(x => x.id === id);
  if (!s) return;
  s.status = 'active';
  s.visibility = s.visibility || 'public';
  await saveSurvey(s);
  const u = currentUser ? currentUser() : null;
  if (u) renderProfileScreen(u.uid);
};

// ============================================================
// USER LOGIN MODAL
// ============================================================
export function openUserLogin() {
  const modal = document.getElementById('user-login-modal');
  if (modal) modal.style.display = 'flex';
  if (window.pushModalHistory) window.pushModalHistory('user-login-modal');
}
export function closeUserLogin() {
  const modal = document.getElementById('user-login-modal');
  if (modal) modal.style.display = 'none';
  if (history.state && history.state.modalOpen) {
    history.back();
  }
}
export async function doUserLogin() {
  try {
    document.getElementById('user-login-error').style.display = 'none';
    const user = await loginWithGoogle();
    closeUserLogin();
    const existing = await loadUserProfile(user.uid);
    const isNewUser = !existing;
    if (!existing) {
      await saveUserProfile({
        uid: user.uid,
        displayName: user.displayName || 'Usuario',
        handle: (user.displayName||'usuario').toLowerCase().replace(/\s+/g,''),
        bio: '',
        photoURL: user.photoURL || '',
        email: user.email
      });
    }
    renderNavUser(user);
    // Show welcome tutorial popup on first login (new user) or if not dismissed yet
    if (isNewUser || !localStorage.getItem('oppros_welcome_tutorial_dismissed')) {
      setTimeout(() => {
        if (window.showWelcomeTutorialIfNeeded) window.showWelcomeTutorialIfNeeded();
      }, 600);
    } else {
      renderProfileScreen(user.uid);
    }
  } catch(e) {
    const err = document.getElementById('user-login-error');
    if (err) { err.textContent = 'Error al iniciar sesión. Intentá de nuevo.'; err.style.display = 'block'; }
  }
}
export async function doUserLogout() {
  await logoutUser();
  _lastRenderedProfileUid = null;
  const pScreen = document.getElementById('profile-screen');
  if (pScreen) pScreen.innerHTML = '';
  renderNavUser(null);
  showScreen('home-screen');
  if (window.renderHomeScreen) window.renderHomeScreen();
}

// ============================================================
// ELIMINAR CUENTA (derecho de cancelación — Ley 25.326)
// ============================================================
window.confirmDeleteAccount = function() {
  const modal = document.getElementById('delete-account-modal');
  if (modal) modal.style.display = 'flex';
};

window.closeDeleteAccountModal = function() {
  const modal = document.getElementById('delete-account-modal');
  if (modal) modal.style.display = 'none';
  const input = document.getElementById('delete-account-confirm-input');
  if (input) input.value = '';
};

window.executeDeleteAccount = async function() {
  const input = document.getElementById('delete-account-confirm-input');
  if (!input || input.value.trim().toUpperCase() !== 'ELIMINAR') {
    alert('Escribí ELIMINAR (en mayúsculas) para confirmar.');
    return;
  }
  const btn = document.getElementById('delete-account-confirm-btn');
  const originalLabel = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ti ti-loader ti-spin"></i> Eliminando...'; }

  const finish = () => {
    try { localStorage.clear(); } catch(e) {}
    window.closeDeleteAccountModal();
    alert('Tu cuenta y todos tus datos fueron eliminados permanentemente.');
    location.href = location.origin + location.pathname;
  };

  try {
    await deleteMyAccountData();
    finish();
  } catch (e) {
    if (e.code === 'auth/requires-recent-login') {
      try {
        await reauthenticateWithGoogle();
        await deleteMyAccountData();
        finish();
        return;
      } catch (e2) {
        alert('No se pudo reautenticar para confirmar el borrado. Intentá de nuevo iniciando sesión otra vez.');
      }
    } else {
      alert('Error al eliminar la cuenta: ' + e.message);
    }
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = originalLabel; }
  }
};

export function renderNavUser(user) {
  const navRight = document.getElementById('nav-user-area');
  if (!navRight) return;
  if (user) {
    const isSA = typeof isAdmin === 'function' ? isAdmin() : false;
    navRight.innerHTML = `
      ${isSA ? `
      <button class="nav-btn" onclick="openAdminPanel('hero')" style="border:1.5px solid var(--primary);color:var(--primary);font-weight:700;display:inline-flex;align-items:center;gap:6px" title="Abrir Panel de Administración">
        <i class="ti ti-shield-lock"></i><span class="nav-txt" data-i18n="nav.adminPanel"> ${t('nav.adminPanel')}</span>
      </button>
      ` : ''}
      <button class="nav-btn primary" onclick="requireLoginThenCreate()" title="Nueva encuesta"><i class="ti ti-plus"></i><span class="nav-txt" data-i18n="nav.createSurvey"> ${t('nav.createSurvey')}</span></button>
      <img src="${user.photoURL||''}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"
        style="width:34px;height:34px;border-radius:50%;object-fit:cover;border:2px solid var(--border);cursor:pointer;flex-shrink:0"
        onclick="renderProfileScreen('${user.uid}')" title="${user.displayName||user.email}">
      <div style="display:none;width:34px;height:34px;border-radius:50%;background:var(--primary);color:white;align-items:center;justify-content:center;font-weight:700;cursor:pointer;font-size:14px;flex-shrink:0"
        onclick="renderProfileScreen('${user.uid}')">${(user.displayName||'U')[0].toUpperCase()}</div>
    `;
  } else {
    navRight.innerHTML = `
      <button class="nav-btn" onclick="openUserLogin()" title="Iniciar sesión"><i class="ti ti-login"></i><span class="nav-txt" data-i18n="nav.login"> ${t('nav.login')}</span></button>
      <button class="nav-btn primary" onclick="openUserLogin()" title="Crear encuesta"><i class="ti ti-plus"></i><span class="nav-txt" data-i18n="nav.createSurvey"> ${t('nav.createSurvey')}</span></button>
    `;
  }
}
window.renderNavUser = renderNavUser;

// requireLoginThenCreate: si no está logueado pide login, si sí lo está abre el builder
window.requireLoginThenCreate = function() {
  const u = currentUser();
  if (!u) { openUserLogin(); return; }
  if (window.newSurvey) window.newSurvey();
};

// Auth listener — manejado centralmente en app-init.js; aquí solo se expone renderNavUser

window.clearNotificationItem = async function(index) {
  const me = currentUser();
  if (!me) return;

  try {
    const profile = await loadUserProfile(me.uid) || {};
    const notifs = profile.adminNotifications || [];
    if (index >= 0 && index < notifs.length) {
      notifs.splice(index, 1);
      profile.adminNotifications = notifs;
      await saveUserProfile(profile);
      renderProfileScreen(me.uid);
    }
  } catch (e) {
    alert('Error al eliminar la notificación: ' + e.message);
  }
};

window.clearAllNotifications = async function() {
  const me = currentUser();
  if (!me) return;

  if (!confirm('¿Seguro que querés borrar todas tus notificaciones?')) return;

  try {
    const profile = await loadUserProfile(me.uid) || {};
    profile.adminNotifications = [];
    await saveUserProfile(profile);
    renderProfileScreen(me.uid);
  } catch (e) {
    alert('Error al borrar notificaciones: ' + e.message);
  }
};

// Global expose
window.openUserLogin       = openUserLogin;
window.closeUserLogin      = closeUserLogin;
window.doUserLogin         = doUserLogin;
window.doUserLogout        = doUserLogout;
window.renderProfileScreen = renderProfileScreen;

// ============================================================
// ADMIN THEME & 4-CORNER DEGRADE INTERACTIVE HANDLERS
// ============================================================
let _currentCornerPreviewTheme = 'light';

window.syncColorFromPicker = function(colorId, hexId) {
  const picker = document.getElementById(colorId);
  const hex = document.getElementById(hexId);
  if (picker && hex) {
    hex.value = picker.value.toUpperCase();
    if (window.updateLivePalettePreview) window.updateLivePalettePreview();
  }
};

window.syncPickerFromHex = function(colorId, hexId) {
  const picker = document.getElementById(colorId);
  const hex = document.getElementById(hexId);
  if (picker && hex) {
    let val = hex.value.trim();
    if (!val.startsWith('#')) val = '#' + val;
    if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(val)) {
      picker.value = val;
      if (window.updateLivePalettePreview) window.updateLivePalettePreview();
    }
  }
};

window.syncCornerPicker = function(colorId, hexId) {
  const picker = document.getElementById(colorId);
  const hex = document.getElementById(hexId);
  if (picker && hex) {
    hex.value = picker.value.toUpperCase();
    if (window.updateLiveCornerPreview) window.updateLiveCornerPreview();
  }
};

window.syncCornerHex = function(colorId, hexId) {
  const picker = document.getElementById(colorId);
  const hex = document.getElementById(hexId);
  if (picker && hex) {
    let val = hex.value.trim();
    if (!val.startsWith('#')) val = '#' + val;
    if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(val)) {
      picker.value = val;
      if (window.updateLiveCornerPreview) window.updateLiveCornerPreview();
    }
  }
};

window.setCornerPreviewTheme = function(theme) {
  _currentCornerPreviewTheme = theme;
  const btnL = document.getElementById('corner-prev-mode-light');
  const btnD = document.getElementById('corner-prev-mode-dark');
  if (btnL && btnD) {
    if (theme === 'dark') {
      btnD.style.background = 'var(--accent)';
      btnD.style.color = 'white';
      btnL.style.background = 'transparent';
      btnL.style.color = 'var(--text)';
    } else {
      btnL.style.background = 'var(--primary)';
      btnL.style.color = 'white';
      btnD.style.background = 'transparent';
      btnD.style.color = 'var(--text)';
    }
  }
  if (window.updateLiveCornerPreview) window.updateLiveCornerPreview(theme);
};

window.toggleCornerGradient = function(enabled) {
  const root = document.documentElement;
  if (!enabled) {
    root.removeAttribute('data-corner-gradient');
  } else {
    if (window.updateLiveCornerPreview) window.updateLiveCornerPreview();
  }
};

window.autoGenerateDarkCorners = function() {
  const tl = document.getElementById('adm-hex-corner-tl')?.value || document.getElementById('adm-corner-tl')?.value || '#FDE68A';
  const tr = document.getElementById('adm-hex-corner-tr')?.value || document.getElementById('adm-corner-tr')?.value || '#FED7AA';
  const bl = document.getElementById('adm-hex-corner-bl')?.value || document.getElementById('adm-corner-bl')?.value || '#DDD6FE';
  const br = document.getElementById('adm-hex-corner-br')?.value || document.getElementById('adm-corner-br')?.value || '#CFFAFE';

  function darken(hex) {
    let c = hex.replace('#', '').trim();
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const num = parseInt(c, 16);
    if (isNaN(num)) return '#1A1A1A';
    // Factor 0.22 para lograr tonos profundos y ricos
    const r = Math.round(((num >> 16) & 255) * 0.22);
    const g = Math.round(((num >> 8) & 255) * 0.22);
    const b = Math.round((num & 255) * 0.22);
    return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
  }

  const dTL = darken(tl);
  const dTR = darken(tr);
  const dBL = darken(bl);
  const dBR = darken(br);

  const setVal = (colorId, hexId, val) => {
    const p = document.getElementById(colorId);
    const h = document.getElementById(hexId);
    if (p) p.value = val;
    if (h) h.value = val.toUpperCase();
  };

  setVal('adm-dark-corner-tl', 'adm-hex-dark-corner-tl', dTL);
  setVal('adm-dark-corner-tr', 'adm-hex-dark-corner-tr', dTR);
  setVal('adm-dark-corner-bl', 'adm-hex-dark-corner-bl', dBL);
  setVal('adm-dark-corner-br', 'adm-hex-dark-corner-br', dBR);

  window.setCornerPreviewTheme('dark');
  const status = document.getElementById('adm-theme-status');
  if (status) {
    status.textContent = '✓ Esquinas oscuras generadas automáticamente';
    setTimeout(() => { status.textContent = ''; }, 3000);
  }
};

window.updateLivePalettePreview = function() {
  const p1 = document.getElementById('adm-color-primary')?.value || document.getElementById('adm-hex-primary')?.value || '#C86A08';
  const a1 = document.getElementById('adm-color-accent')?.value || document.getElementById('adm-hex-accent')?.value || '#0C6E67';
  const b1 = document.getElementById('adm-color-bg')?.value || document.getElementById('adm-hex-bg')?.value || '#F7F5F0';

  const previewBox = document.getElementById('adm-live-preview-box');
  const btnPrimary = document.getElementById('adm-preview-btn-primary');
  const btnAccent = document.getElementById('adm-preview-btn-accent');
  const badge = document.getElementById('adm-preview-badge');

  if (previewBox) previewBox.style.background = b1;
  if (btnPrimary) btnPrimary.style.background = p1;
  if (btnAccent) btnAccent.style.background = a1;
  if (badge) {
    badge.style.background = p1 + '22';
    badge.style.color = p1;
    badge.style.border = `1px solid ${p1}44`;
  }
};

window.updateLiveCornerPreview = function(forcedTheme) {
  const theme = forcedTheme || _currentCornerPreviewTheme || 'light';
  const isDark = theme === 'dark';

  let tl, tr, bl, br, bg;
  if (isDark) {
    tl = document.getElementById('adm-dark-corner-tl')?.value || document.getElementById('adm-hex-dark-corner-tl')?.value || '#381E05';
    tr = document.getElementById('adm-dark-corner-tr')?.value || document.getElementById('adm-hex-dark-corner-tr')?.value || '#271406';
    bl = document.getElementById('adm-dark-corner-bl')?.value || document.getElementById('adm-hex-dark-corner-bl')?.value || '#1E1035';
    br = document.getElementById('adm-dark-corner-br')?.value || document.getElementById('adm-hex-dark-corner-br')?.value || '#06282E';
    bg = document.getElementById('adm-color-dark-bg')?.value || document.getElementById('adm-hex-dark-bg')?.value || '#12100E';
  } else {
    tl = document.getElementById('adm-corner-tl')?.value || document.getElementById('adm-hex-corner-tl')?.value || '#FDE68A';
    tr = document.getElementById('adm-corner-tr')?.value || document.getElementById('adm-hex-corner-tr')?.value || '#FED7AA';
    bl = document.getElementById('adm-corner-bl')?.value || document.getElementById('adm-hex-corner-bl')?.value || '#DDD6FE';
    br = document.getElementById('adm-corner-br')?.value || document.getElementById('adm-hex-corner-br')?.value || '#CFFAFE';
    bg = document.getElementById('adm-color-bg')?.value || document.getElementById('adm-hex-bg')?.value || '#F7F5F0';
  }

  const canvas = document.getElementById('adm-corner-preview-canvas');
  if (canvas) {
    canvas.style.backgroundColor = bg;
    canvas.style.backgroundImage = `
      radial-gradient(ellipse 70% 70% at 0% 0%, ${tl} 0%, transparent 70%),
      radial-gradient(ellipse 70% 70% at 100% 0%, ${tr} 0%, transparent 70%),
      radial-gradient(ellipse 70% 70% at 0% 100%, ${bl} 0%, transparent 70%),
      radial-gradient(ellipse 70% 70% at 100% 100%, ${br} 0%, transparent 70%)
    `;

    const setBadge = (idDot, idLabel, color) => {
      const dot = document.getElementById(idDot);
      const lbl = document.getElementById(idLabel);
      if (dot) dot.style.background = color;
      if (lbl) lbl.textContent = color.toUpperCase();
    };
    setBadge('dot-tl', 'label-tl', tl);
    setBadge('dot-tr', 'label-tr', tr);
    setBadge('dot-bl', 'label-bl', bl);
    setBadge('dot-br', 'label-br', br);
  }

  // Previsualización en vivo en toda la pantalla
  const liveSync = document.getElementById('adm-corner-live-sync')?.checked;
  const isCornerGradEnabled = document.getElementById('adm-corner-gradient-toggle')?.checked;
  if (liveSync && isCornerGradEnabled) {
    const root = document.documentElement;
    const currentSiteTheme = root.getAttribute('data-theme') || 'light';
    const activeTL = currentSiteTheme === 'dark' ? (document.getElementById('adm-dark-corner-tl')?.value || tl) : (document.getElementById('adm-corner-tl')?.value || tl);
    const activeTR = currentSiteTheme === 'dark' ? (document.getElementById('adm-dark-corner-tr')?.value || tr) : (document.getElementById('adm-corner-tr')?.value || tr);
    const activeBL = currentSiteTheme === 'dark' ? (document.getElementById('adm-dark-corner-bl')?.value || bl) : (document.getElementById('adm-corner-bl')?.value || bl);
    const activeBR = currentSiteTheme === 'dark' ? (document.getElementById('adm-dark-corner-br')?.value || br) : (document.getElementById('adm-corner-br')?.value || br);

    root.setAttribute('data-corner-gradient', 'true');
    root.style.setProperty('--corner-tl', activeTL);
    root.style.setProperty('--corner-tr', activeTR);
    root.style.setProperty('--corner-bl', activeBL);
    root.style.setProperty('--corner-br', activeBR);
  }
};

window.applyAdminPreset = function(presetKey) {
  const p = window.ADMIN_THEME_PRESETS[presetKey] || window.ADMIN_THEME_PRESETS.amber;
  
  // Set light inputs
  const p1 = document.getElementById('adm-color-primary');
  const p2 = document.getElementById('adm-hex-primary');
  const b1 = document.getElementById('adm-color-bg');
  const b2 = document.getElementById('adm-hex-bg');
  const a1 = document.getElementById('adm-color-accent');
  const a2 = document.getElementById('adm-hex-accent');

  if (p1) p1.value = p.light.primary;
  if (p2) p2.value = p.light.primary;
  if (b1) b1.value = p.light.bg;
  if (b2) b2.value = p.light.bg;
  if (a1) a1.value = p.light.accent;
  if (a2) a2.value = p.light.accent;

  // Set dark inputs
  const dp1 = document.getElementById('adm-color-dark-primary');
  const dp2 = document.getElementById('adm-hex-dark-primary');
  const db1 = document.getElementById('adm-color-dark-bg');
  const db2 = document.getElementById('adm-hex-dark-bg');
  const da1 = document.getElementById('adm-color-dark-accent');
  const da2 = document.getElementById('adm-hex-dark-accent');

  if (dp1) dp1.value = p.dark.primary;
  if (dp2) dp2.value = p.dark.primary;
  if (db1) db1.value = p.dark.bg;
  if (db2) db2.value = p.dark.bg;
  if (da1) da1.value = p.dark.accent;
  if (da2) da2.value = p.dark.accent;

  window.updateLivePalettePreview();
  window.saveAdminCustomTheme();
};

window.applyCornerPreset = function(presetKey) {
  const p = window.ADMIN_CORNER_PRESETS[presetKey] || window.ADMIN_CORNER_PRESETS.atardecer;

  const setVal = (colorId, hexId, val) => {
    const elColor = document.getElementById(colorId);
    const elHex = document.getElementById(hexId);
    if (elColor) elColor.value = val;
    if (elHex) elHex.value = val.toUpperCase();
  };

  setVal('adm-corner-tl', 'adm-hex-corner-tl', p.light.tl);
  setVal('adm-corner-tr', 'adm-hex-corner-tr', p.light.tr);
  setVal('adm-corner-bl', 'adm-hex-corner-bl', p.light.bl);
  setVal('adm-corner-br', 'adm-hex-corner-br', p.light.br);

  setVal('adm-dark-corner-tl', 'adm-hex-dark-corner-tl', p.dark.tl);
  setVal('adm-dark-corner-tr', 'adm-hex-dark-corner-tr', p.dark.tr);
  setVal('adm-dark-corner-bl', 'adm-hex-dark-corner-bl', p.dark.bl);
  setVal('adm-dark-corner-br', 'adm-hex-dark-corner-br', p.dark.br);

  const toggle = document.getElementById('adm-corner-gradient-toggle');
  if (toggle) toggle.checked = true;

  window.updateLiveCornerPreview();
  window.saveAdminCustomTheme();
};

window.selectAdminUiStyle = function(style) {
  const input = document.getElementById('adm-selected-ui-style');
  if (input) input.value = style;

  ['linear', 'stripe', 'classic', 'obsidian', 'nova'].forEach(s => {
    const card = document.getElementById(`style-card-${s}`);
    if (!card) return;
    const check = card.querySelector('.style-card-check');
    if (s === style) {
      card.style.borderColor = 'var(--primary)';
      card.style.background = 'var(--surface)';
      card.style.boxShadow = '0 0 0 1px var(--primary), 0 4px 12px rgba(0,0,0,0.08)';
      if (check) check.style.display = 'inline-flex';
    } else {
      card.style.borderColor = 'var(--border)';
      card.style.background = 'var(--surface2)';
      card.style.boxShadow = 'none';
      if (check) check.style.display = 'none';
    }
  });

  const badge = document.getElementById('adm-active-style-badge');
  if (badge) {
    const names = { linear: 'Linear Craft', stripe: 'Stripe Studio', classic: 'OPPROS Classic', obsidian: 'Obsidian Studio', nova: 'Nova Studio' };
    badge.textContent = 'Estilo activo: ' + (names[style] || style);
  }

  // Previsualización instantánea en vivo
  document.documentElement.setAttribute('data-ui-style', style);
};

window.saveAdminCustomTheme = async function() {
  const primary     = document.getElementById('adm-hex-primary')?.value || document.getElementById('adm-color-primary')?.value || '#C86A08';
  const bg          = document.getElementById('adm-hex-bg')?.value || document.getElementById('adm-color-bg')?.value || '#F7F5F0';
  const accent      = document.getElementById('adm-hex-accent')?.value || document.getElementById('adm-color-accent')?.value || '#0C6E67';

  const darkPrimary = document.getElementById('adm-hex-dark-primary')?.value || document.getElementById('adm-color-dark-primary')?.value || '#E07A0B';
  const darkBg      = document.getElementById('adm-hex-dark-bg')?.value || document.getElementById('adm-color-dark-bg')?.value || '#12100E';
  const darkAccent  = document.getElementById('adm-hex-dark-accent')?.value || document.getElementById('adm-color-dark-accent')?.value || '#18A398';

  const heroPattern = document.getElementById('adm-hero-pattern')?.value || 'none';
  const uiStyle     = document.getElementById('adm-selected-ui-style')?.value || 'classic';

  const cornerGradientEnabled = document.getElementById('adm-corner-gradient-toggle')?.checked ?? false;
  const cornerTL = document.getElementById('adm-hex-corner-tl')?.value || document.getElementById('adm-corner-tl')?.value || '#FDE68A';
  const cornerTR = document.getElementById('adm-hex-corner-tr')?.value || document.getElementById('adm-corner-tr')?.value || '#FED7AA';
  const cornerBL = document.getElementById('adm-hex-corner-bl')?.value || document.getElementById('adm-corner-bl')?.value || '#DDD6FE';
  const cornerBR = document.getElementById('adm-hex-corner-br')?.value || document.getElementById('adm-corner-br')?.value || '#CFFAFE';

  const darkCornerTL = document.getElementById('adm-hex-dark-corner-tl')?.value || document.getElementById('adm-dark-corner-tl')?.value || '#381E05';
  const darkCornerTR = document.getElementById('adm-hex-dark-corner-tr')?.value || document.getElementById('adm-dark-corner-tr')?.value || '#271406';
  const darkCornerBL = document.getElementById('adm-hex-dark-corner-bl')?.value || document.getElementById('adm-dark-corner-bl')?.value || '#1E1035';
  const darkCornerBR = document.getElementById('adm-hex-dark-corner-br')?.value || document.getElementById('adm-dark-corner-br')?.value || '#06282E';

  const themeConfig = { 
    primary, bg, accent, 
    darkPrimary, darkBg, darkAccent, 
    heroPattern, uiStyle,
    cornerGradientEnabled,
    cornerTL, cornerTR, cornerBL, cornerBR,
    darkCornerTL, darkCornerTR, darkCornerBL, darkCornerBR
  };

  localStorage.setItem('oppros_admin_theme', JSON.stringify(themeConfig));
  applyGlobalThemeConfig(themeConfig);

  const status = document.getElementById('adm-theme-status');
  try {
    await saveGlobalThemeToDb(themeConfig);
    if (status) {
      status.textContent = '✓ Tema y degradé de 4 esquinas guardados y sincronizados globalmente';
      setTimeout(() => { status.textContent = ''; }, 3500);
    }
  } catch (e) {
    console.error('[theme] Error guardando tema en Firestore:', e);
    if (status) {
      status.textContent = '⚠ Guardado local OK, pero falló sincronización global';
      setTimeout(() => { status.textContent = ''; }, 4000);
    }
  }
};

window.resetAdminThemeToDefault = async function() {
  localStorage.removeItem('oppros_admin_theme');
  await deleteGlobalThemeFromDb();
  location.reload();
};

export function applyGlobalThemeConfig(cfg) {
  if (!cfg) return;
  const root = document.documentElement;

  root.style.removeProperty('--bg');
  root.style.removeProperty('--primary');
  root.style.removeProperty('--accent');

  if (cfg.primary) root.style.setProperty('--theme-primary', cfg.primary);
  if (cfg.bg)      root.style.setProperty('--theme-bg', cfg.bg);
  if (cfg.accent)  root.style.setProperty('--theme-accent', cfg.accent);

  if (cfg.darkPrimary) root.style.setProperty('--theme-dark-primary', cfg.darkPrimary);
  if (cfg.darkBg)      root.style.setProperty('--theme-dark-bg', cfg.darkBg);
  if (cfg.darkAccent)  root.style.setProperty('--theme-dark-accent', cfg.darkAccent);

  const isDark = (root.getAttribute('data-theme') || localStorage.getItem('oppros_theme')) === 'dark';
  const cTL = isDark ? (cfg.darkCornerTL || cfg.cornerTL) : cfg.cornerTL;
  const cTR = isDark ? (cfg.darkCornerTR || cfg.cornerTR) : cfg.cornerTR;
  const cBL = isDark ? (cfg.darkCornerBL || cfg.cornerBL) : cfg.cornerBL;
  const cBR = isDark ? (cfg.darkCornerBR || cfg.cornerBR) : cfg.cornerBR;

  if (cfg.cornerGradientEnabled && (cTL || cTR || cBL || cBR)) {
    root.setAttribute('data-corner-gradient', 'true');
    if (cTL) root.style.setProperty('--corner-tl', cTL);
    if (cTR) root.style.setProperty('--corner-tr', cTR);
    if (cBL) root.style.setProperty('--corner-bl', cBL);
    if (cBR) root.style.setProperty('--corner-br', cBR);
  } else {
    root.removeAttribute('data-corner-gradient');
    root.style.removeProperty('--corner-tl');
    root.style.removeProperty('--corner-tr');
    root.style.removeProperty('--corner-bl');
    root.style.removeProperty('--corner-br');
  }

  if (cfg.heroPattern) root.setAttribute('data-hero-pattern', cfg.heroPattern);
  if (cfg.uiStyle) root.setAttribute('data-ui-style', cfg.uiStyle);
  else root.setAttribute('data-ui-style', 'classic');
}
window.applyGlobalThemeConfig = applyGlobalThemeConfig;

export function renderThemeCustomizerInContainer(container) {
  if (!container) return;
  let savedCfg = {};
  try {
    savedCfg = JSON.parse(localStorage.getItem('oppros_admin_theme') || '{}');
  } catch(e) {}
  container.innerHTML = buildThemeCustomizerInnerHtml(savedCfg);
  setTimeout(() => {
    if (window.updateLivePalettePreview) window.updateLivePalettePreview();
    if (window.updateLiveCornerPreview) window.updateLiveCornerPreview();
  }, 50);
}
window.renderThemeCustomizerInContainer = renderThemeCustomizerInContainer;

// Apply on load if saved
try {
  const saved = localStorage.getItem('oppros_admin_theme');
  if (saved) applyGlobalThemeConfig(JSON.parse(saved));
} catch(e) {}
