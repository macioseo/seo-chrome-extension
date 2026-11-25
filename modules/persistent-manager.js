// Maciota Technical SEO v2.6 - Persistent Mode & Concatenation Engine
// Lazy-loaded ONLY when user opens the ☕ Persistence Hub or when Persistent Mode is enabled.

export function getCleanDomain(rawUrl = window.location.href) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
  } catch (_) {
    return (window.location.hostname || 'local').replace(/^www\./i, '').toLowerCase();
  }
}

export function getLocalTimestampParts(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const timeFileStr = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  const timeDisplayStr = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  return {
    dateStr,
    timeFileStr,
    isoLocal: `${dateStr} ${timeDisplayStr}`
  };
}

// Required universal pattern: dominio+data+hora (+ optional suffix)
export function buildStandardFilename(suffix = '', ext = 'csv', rawUrl = window.location.href) {
  const domain = getCleanDomain(rawUrl).replace(/[^a-z0-9.-]/gi, '_');
  const { dateStr, timeFileStr } = getLocalTimestampParts();
  const cleanSuffix = suffix
    ? '_' + String(suffix).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')
    : '';
  return `${domain}_${dateStr}_${timeFileStr}${cleanSuffix}.${ext}`;
}

export function escapeCsvCell(val) {
  if (val === null || val === undefined) return '""';
  const s = String(val).replace(/[\t\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim().replace(/"/g, '""');
  return `"${s}"`;
}

export function buildCsvString(headers, rows, delim = ',') {
  const lines = [headers.map(escapeCsvCell).join(delim)];
  rows.forEach((r) => {
    lines.push(r.map(escapeCsvCell).join(delim));
  });
  return '\uFEFF' + lines.join('\r\n');
}

// Wide 1-row-per-URL fixed schema (34 columns) engineered for effortless multi-page concatenation
export const MASTER_SUMMARY_HEADERS = [
  'Data_Hora',
  'Dominio',
  'URL',
  'HTTP_Status',
  'Redirects',
  'SSL_Status',
  'SSL_Versao_TLS',
  'SSL_Dias_Restantes',
  'Security_Headers_Score',
  'ClickJacking_Protegido',
  'MIME_Sniffing_Protegido',
  'CSP_Status',
  'HSTS_Status',
  'Compressao_HTTP',
  'Compressao_Ratio',
  'Last_Modified',
  'Cache_Control',
  'DOM_Elementos_Qtd',
  'DOM_Profundidade_Max',
  'CSS_Regras_Qtd',
  'CSS_Imports_Qtd',
  'CSS_Important_Qtd',
  'Webfonts_Qtd',
  'Webfonts_WOFF2_Qtd',
  'Webfonts_KB',
  'Bloqueio_Render_Qtd',
  'Lazyload_Above_Fold_Erros',
  'DocType',
  'HTML_Lang',
  'Hreflang_Qtd',
  'Charset',
  'OpenGraph_Qtd',
  'TwitterCard_Qtd',
  'Title',
  'Title_Chars',
  'Meta_Description',
  'Desc_Chars',
  'Canonical',
  'Canonical_Status',
  'Meta_Robots',
  'Robots_Txt',
  'Sitemap_Listada',
  'H1_Qtd',
  'H1_Principal',
  'TTFB_ms',
  'FCP_ms',
  'LCP_ms',
  'CLS',
  'INP_Ultimo_ms',
  'INP_Pior_ms',
  'INP_Cliques_Qtd',
  'Cenario_Throttling',
  'HTML_KB',
  'Assets_Pesados_Qtd',
  'Schemas_Qtd',
  'Schemas_Tipos',
  'Breadcrumb_Status',
  'Breadcrumb_Schema_Qtd',
  'Breadcrumb_Frontend',
  'Editorial_Is_Content',
  'Editorial_Author',
  'Editorial_Author_Schema',
  'Editorial_Author_Match',
  'Editorial_Author_Link',
  'Editorial_Author_Rel_Author',
  'Editorial_Date',
  'Tech_CMS',
  'Tech_Framework',
  'Tech_Server_CDN',
  'Tech_TagManager',
  'Tech_Analytics',
  'Tech_Advertising',
  'Tech_UI_CSS',
  'Tech_All_List',
  'Tech_Count',
  'Tags_Detectadas_Qtd',
  'LGPD_Status',
  'LGPD_Violacoes_Qtd',
  'CMP_Detectada'
];

export function buildMasterSummaryRow(state, extra = {}) {
  const { isoLocal } = getLocalTimestampParts();
  const domain = getCleanDomain(state.url || window.location.href);
  const tagsSummary = state.tagsAnalysis?.summary || null;

  return [
    isoLocal,
    domain,
    state.url || window.location.href,
    String(state.status ?? 200),
    String(state.redirectCount || 0),
    state.ssl?.valid ? 'OK' : (state.ssl?.statusText || 'Alerta'),
    state.ssl?.tlsVersion || (state.ssl?.isHttps ? 'TLS 1.3' : '-'),
    state.ssl?.daysRemaining !== null && state.ssl?.daysRemaining !== undefined ? String(state.ssl.daysRemaining) : '',
    state.ssl?.securityHeaders ? `${state.ssl.securityHeaders.score}/${state.ssl.securityHeaders.total}` : (state.ssl?.isHttps ? 'N/A' : 'Inseguro'),
    state.ssl?.securityHeaders?.clickjacking?.protected ? 'SIM' : 'NAO',
    state.ssl?.securityHeaders?.contentSniffing?.protected ? 'SIM' : 'NAO',
    state.ssl?.securityHeaders?.csp?.active ? (state.ssl.securityHeaders.csp.directivesMissing?.length === 0 ? 'COMPLETO' : 'PARCIAL') : 'AUSENTE',
    state.ssl?.hsts ? 'ATIVO' : 'AUSENTE',
    state.networkPerf?.compression?.encoding || 'N/A',
    state.networkPerf?.compression?.ratio || '0%',
    state.networkPerf?.lastModified?.date || '',
    state.networkPerf?.caching?.summary || '',
    String(state.domDiagnostics?.totalElements || 0),
    String(state.domDiagnostics?.maxDepth || 0),
    String(state.cssDiagnostics?.rulesCount || 0),
    String(state.cssDiagnostics?.importCount || 0),
    String(state.cssDiagnostics?.importantCount || 0),
    String(state.webfontsDiagnostics?.totalCount || 0),
    String(state.webfontsDiagnostics?.woff2Count || 0),
    String(((state.webfontsDiagnostics?.totalBytes || 0) / 1024).toFixed(1)),
    String((state.renderBlockingDiagnostics?.blockingCssCount || 0) + (state.renderBlockingDiagnostics?.blockingJsCount || 0)),
    String(state.lazyloadAboveFold?.lazyAboveFoldCount || 0),
    state.doctype?.label || 'HTML5',
    state.lang?.code || 'Ausente',
    String(state.lang?.hreflangCount || 0),
    state.contentType?.charset || 'UTF-8',
    String(state.social?.ogCount || 0),
    String(state.social?.twitterCount || 0),
    state.title || '',
    String(state.titleLength || 0),
    state.description || '',
    String(state.descriptionLength || 0),
    state.canonical || '',
    (state.canonicalStatus || '').toUpperCase(),
    state.robots || 'index, follow (implicito)',
    state.robotsTxt?.isBlocked ? 'BLOQUEADA' : (state.robotsTxt?.exists === false ? 'AUSENTE' : 'PERMITIDA'),
    state.sitemapResult?.listed ? 'SIM' : (state.sitemapLoading ? 'PENDENTE' : 'NAO'),
    String(state.h1List?.length || 0),
    state.h1List?.[0] || '',
    state.vitals?.ttfb !== null && state.vitals?.ttfb !== undefined ? String(state.vitals.ttfb) : '',
    state.vitals?.fcp !== null && state.vitals?.fcp !== undefined ? String(Math.round(state.vitals.fcp)) : '',
    state.vitals?.lcp !== null && state.vitals?.lcp !== undefined ? String(Math.round(state.vitals.lcp)) : '',
    String(state.vitals?.cls ?? 0),
    state.vitals?.inp !== null && state.vitals?.inp !== undefined ? String(state.vitals.inp) : '',
    state.vitals?.worstInp !== null && state.vitals?.worstInp !== undefined ? String(state.vitals.worstInp) : '',
    String(state.vitals?.interactions?.length || 0),
    extra.throttleLabel || (state.throttleActive ? `CPU ${state.throttleCpuRate || 4}x + 4G Lento` : 'Padrao'),
    String(((state.htmlBytes || 0) / 1024).toFixed(1)),
    String(state.totalHeavyCount || 0),
    String(state.schemas?.length || 0),
    (state.schemas || []).join(' | '),
    state.breadcrumbs?.label || 'Ausente',
    String(state.breadcrumbs?.schemaItems?.length || (state.breadcrumbs?.hasSchema ? '1' : '0')),
    state.breadcrumbs?.hasFrontend ? 'Sim' : 'Nao',
    state.editorial?.isContentPage ? 'Sim' : 'Nao',
    state.editorial?.authorName && state.editorial?.authorName !== 'Não detectado' ? state.editorial.authorName : '',
    state.editorial?.schemaAuthorName && state.editorial?.schemaAuthorName !== 'Não declarado no Schema' ? state.editorial.schemaAuthorName : '',
    state.editorial?.authorComparison?.label || '',
    state.editorial?.authorHref && state.editorial?.authorHref !== '-' ? state.editorial.authorHref : '',
    state.editorial?.hasRelAuthor ? 'Sim' : 'Nao',
    state.editorial?.dateDisplay && state.editorial?.dateDisplay !== 'Não detectada' ? state.editorial.dateDisplay : '',
    state.techAnalysis?.summary?.cms || '',
    state.techAnalysis?.summary?.framework || '',
    state.techAnalysis?.summary?.cdn || '',
    state.techAnalysis?.summary?.tagManager || '',
    state.techAnalysis?.summary?.analytics || '',
    state.techAnalysis?.summary?.advertising || '',
    state.techAnalysis?.summary?.uiCss || '',
    state.techAnalysis?.summary?.allList || '',
    String(state.techAnalysis?.totalCount || 0),
    String(tagsSummary ? tagsSummary.totalTags : (state.tagsQuick?.count || 0)),
    tagsSummary ? tagsSummary.lgpdBadgeText : (state.tagsQuick?.hasIssue ? 'Alerta LGPD' : 'OK'),
    String(tagsSummary ? tagsSummary.issuesCount : 0),
    tagsSummary ? tagsSummary.cmpDetected : ''
  ];
}

export function buildInpCsvData(state) {
  const { isoLocal } = getLocalTimestampParts();
  const domain = getCleanDomain(state.url || window.location.href);
  const url = state.url || window.location.href;
  const headers = [
    'Data_Hora',
    'Dominio',
    'URL',
    'Aba',
    'Interacao_ID',
    'Horario',
    'Evento',
    'Duracao_INP_ms',
    'Classificacao',
    'Input_Delay_ms',
    'Processing_ms',
    'Presentation_Delay_ms',
    'Cenario_Throttling',
    'Elemento_Alvo',
    'Seletor_CSS',
    'Script_Bloqueante_LoAF',
    'Invokers_Detalhados_LoAF'
  ];

  const rows = (state.vitals?.interactions || []).map((item) => {
    const invokersDetail = (item.loafScripts && item.loafScripts.length > 0)
      ? item.loafScripts.map(s => `${s.invoker} (${s.sourceFileName}:${s.duration}ms)`).join('; ')
      : '-';
    return [
      isoLocal,
      domain,
      url,
      'INP_Interacoes',
      String(item.id),
      item.time || '',
      item.eventType || 'click',
      String(item.duration ?? 0),
      item.status || '',
      String(item.inputDelay ?? 0),
      String(item.processingTime ?? 0),
      String(item.presentationDelay ?? 0),
      item.throttleProfile || 'Padrao',
      item.elementDescriptor || '',
      item.targetSelector || '',
      item.culpritScript || '-',
      invokersDetail
    ];
  });

  return { headers, rows };
}

function isDomainOrHostExcluded(rawHost, excludedList, rawPath = '/') {
  const normHost = String(rawHost || '').toLowerCase().replace(/^www\./i, '');
  if (!normHost || !Array.isArray(excludedList) || excludedList.length === 0) return false;
  const normPath = String(rawPath || '/').toLowerCase();
  return excludedList.some((pattern) => {
    let raw = String(pattern || '').trim().toLowerCase().replace(/^https?:\/\//i, '').replace(/^\*\./, '').replace(/^www\./i, '').trim();
    if (!raw) return false;
    const slashIdx = raw.indexOf('/');
    if (slashIdx !== -1) {
      const pHost = raw.slice(0, slashIdx).trim();
      const pPath = raw.slice(slashIdx).trim() || '/';
      if (!pHost) return false;
      return (normHost === pHost || normHost.endsWith('.' + pHost)) && normPath.startsWith(pPath);
    }
    const p = raw.replace(/\.+$/, '');
    if (!p) return false;
    return normHost === p || normHost.endsWith('.' + p);
  });
}

export function isPersistentActiveForDomain(settings, domain = getCleanDomain()) {
  if (!settings) return false;
  const list = settings.excludedUrls || [];
  if (isDomainOrHostExcluded(domain, list)) return false;

  if (settings.persistentGlobal) return true;
  const map = settings.persistentDomains || {};
  return Boolean(map[domain]);
}

// Normalization and Timing Rules for Persistent Auto-Save (Cooldown & Regularity)
export function normalizeUrlKey(rawUrl) {
  try {
    const u = new URL(rawUrl || window.location.href);
    let key = u.origin + u.pathname;
    if (u.search) {
      key += u.search;
    }
    if (u.hash && u.hash.length > 2 && u.hash.startsWith('#/')) {
      key += u.hash;
    }
    return key.toLowerCase();
  } catch (_) {
    return String(rawUrl || '').toLowerCase();
  }
}

export function parseFreqToMs(freq) {
  switch (freq) {
    case '1h': return 1 * 60 * 60 * 1000;
    case '6h': return 6 * 60 * 60 * 1000;
    case '12h': return 12 * 60 * 60 * 1000;
    case '24h': return 24 * 60 * 60 * 1000;
    case '7d': return 7 * 24 * 60 * 60 * 1000;
    case 'never': return Infinity;
    case 'always':
    default:
      return 0;
  }
}

export function formatTimeAgo(ts) {
  if (!ts) return 'Nunca salva';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return `há ${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours}h ${diffMin % 60}m`;
  const diffDays = Math.floor(diffHours / 24);
  return `há ${diffDays} dia(s)`;
}

export async function checkAutoSaveEligibility(rawUrl, settings = {}) {
  const cleanUrl = normalizeUrlKey(rawUrl);
  const now = Date.now();

  let storageData = {};
  try {
    storageData = await chrome.storage.local.get(['persistent_last_save_time', 'persistent_url_history']);
  } catch (_) {}

  const lastGlobal = storageData.persistent_last_save_time || 0;
  const urlHistory = storageData.persistent_url_history || {};
  const lastThisUrl = urlHistory[cleanUrl] || 0;
  const cooldownMin = Number(settings.persistentCooldownMin !== undefined ? settings.persistentCooldownMin : 2);
  const freq = settings.persistentSamePageFreq || '24h';

  // 0. Domínio excluído explicitamente nas configurações
  const excludedList = settings.excludedUrls || [];
  if (excludedList.length > 0) {
    let host = '';
    let path = '/';
    try {
      const parsed = new URL(rawUrl || window.location.href);
      host = parsed.hostname.toLowerCase();
      path = parsed.pathname.toLowerCase() || '/';
    } catch (_) {}
    if (isDomainOrHostExcluded(host, excludedList, path)) {
      return {
        allowed: false,
        reason: 'url_excluded',
        remainingMs: Infinity,
        lastThisUrl,
        lastGlobal,
        cooldownMin,
        freq
      };
    }
  }

  // 1. Cooldown entre páginas diferentes (Espera mínima)
  if (cooldownMin > 0 && lastGlobal > 0) {
    const elapsedGlobal = now - lastGlobal;
    const cooldownMs = cooldownMin * 60 * 1000;
    if (elapsedGlobal < cooldownMs) {
      const remainingMs = cooldownMs - elapsedGlobal;
      return {
        allowed: false,
        reason: 'cooldown_active',
        remainingMs,
        lastThisUrl,
        lastGlobal,
        cooldownMin,
        freq: settings.persistentSamePageFreq || '24h'
      };
    }
  }

  // 2. Regularidade de salvamento da mesma página
  if (lastThisUrl > 0) {
    if (freq === 'never') {
      return {
        allowed: false,
        reason: 'same_page_never',
        remainingMs: Infinity,
        lastThisUrl,
        lastGlobal,
        cooldownMin,
        freq
      };
    }
    const freqMs = parseFreqToMs(freq);
    if (freqMs > 0) {
      const elapsedThisUrl = now - lastThisUrl;
      if (elapsedThisUrl < freqMs) {
        const remainingMs = freqMs - elapsedThisUrl;
        return {
          allowed: false,
          reason: 'same_page_throttled',
          remainingMs,
          lastThisUrl,
          lastGlobal,
          cooldownMin,
          freq
        };
      }
    }
  }

  return {
    allowed: true,
    reason: 'ok',
    remainingMs: 0,
    lastThisUrl,
    lastGlobal,
    cooldownMin,
    freq
  };
}

export async function recordAutoSaveTime(rawUrl) {
  const cleanUrl = normalizeUrlKey(rawUrl);
  const now = Date.now();

  try {
    const data = await chrome.storage.local.get(['persistent_url_history']);
    const history = data.persistent_url_history || {};
    history[cleanUrl] = now;

    // Prune se ultrapassar 2000 entradas para economizar espaço no storage
    const keys = Object.keys(history);
    if (keys.length > 2000) {
      const sortedKeys = keys.sort((a, b) => (history[a] || 0) - (history[b] || 0));
      for (let i = 0; i < 500; i++) {
        delete history[sortedKeys[i]];
      }
    }

    await chrome.storage.local.set({
      persistent_last_save_time: now,
      persistent_url_history: history
    });
  } catch (err) {
    console.warn('[Maciota SEO] Falha ao registrar timestamp de persistência:', err);
  }
}

export async function saveSnapshotToDisk(state, settings, options = {}) {
  const domain = getCleanDomain(state.url || window.location.href);
  const delim = settings.csvDelimiter === ';' ? ';' : ',';
  const folder = settings.persistentFolder || 'MaciotaSEO';
  const results = [];

  // 1. Wide 1-row-per-URL summary (always saved when summary enabled or default)
  if (options.type === 'summary' || !options.type) {
    const summaryRow = buildMasterSummaryRow(state);
    const csv = buildCsvString(MASTER_SUMMARY_HEADERS, [summaryRow], delim);
    const filename = buildStandardFilename('resumo', 'csv', state.url);
    const res = await chrome.runtime.sendMessage({
      action: 'SAVE_PERSISTENT_FILE',
      folder,
      domain,
      filename,
      content: csv,
      summaryHeaders: MASTER_SUMMARY_HEADERS,
      summaryRow
    });
    results.push({ kind: 'resumo', ...res });
  }

  // 2. INP Interactions CSV (when interactions were recorded and requested)
  if (options.includeInp && state.vitals?.interactions?.length > 0) {
    const { headers, rows } = buildInpCsvData(state);
    const csv = buildCsvString(headers, rows, delim);
    const filename = buildStandardFilename('inp', 'csv', state.url);
    const res = await chrome.runtime.sendMessage({
      action: 'SAVE_PERSISTENT_FILE',
      folder,
      domain,
      filename,
      content: csv
    });
    results.push({ kind: 'inp', ...res });
  }

  // 3. Full Audit Rows CSV (optional long format)
  if (options.includeFullAudit && Array.isArray(options.fullAuditRows) && options.fullAuditRows.length > 0) {
    const { isoLocal } = getLocalTimestampParts();
    const headers = ['Data_Hora', 'Dominio', 'URL', 'Aba', 'Categoria', 'Metrica', 'Valor', 'Status'];
    const rows = options.fullAuditRows.map((r) => [
      isoLocal,
      domain,
      state.url || window.location.href,
      'Auditoria_Completa',
      r.categoria || '',
      r.metrica || '',
      r.valor || '',
      r.status || ''
    ]);
    const csv = buildCsvString(headers, rows, delim);
    const filename = buildStandardFilename('auditoria', 'csv', state.url);
    const res = await chrome.runtime.sendMessage({
      action: 'SAVE_PERSISTENT_FILE',
      folder,
      domain,
      filename,
      content: csv
    });
    results.push({ kind: 'auditoria', ...res });
  }

  return results;
}

// Render the ☕ Persistent Mode Modal inside Shadow DOM
export async function openPersistentModal(shadowRoot, state, currentSettings, callbacks) {
  const existing = shadowRoot.getElementById('seo-persistent-overlay');
  if (existing) existing.remove();

  let liveSettings = {
    ...currentSettings,
    persistentDomains: { ...(currentSettings.persistentDomains || {}) }
  };

  const domain = getCleanDomain(state.url || window.location.href);
  const currentUrl = state.url || window.location.href;
  const history = await chrome.runtime.sendMessage({ action: 'GET_PERSISTENT_HISTORY', domain }).catch(() => ({ count: 0, headers: [], rows: [] }));

  let eligibility = await checkAutoSaveEligibility(currentUrl, liveSettings);
  const isDomainOn = Boolean(liveSettings.persistentDomains[domain]);
  const isGlobalOn = Boolean(liveSettings.persistentGlobal);
  const folder = liveSettings.persistentFolder || 'MaciotaSEO';
  const samePageFreq = liveSettings.persistentSamePageFreq || '24h';
  const cooldownMin = liveSettings.persistentCooldownMin !== undefined ? Number(liveSettings.persistentCooldownMin) : 2;
  const saveFullAudit = Boolean(liveSettings.persistentSaveFullAudit);
  const saveInpAuto = liveSettings.persistentSaveInp !== false;
  const sampleName = buildStandardFilename('resumo', 'csv', state.url);

  const overlay = document.createElement('div');
  overlay.id = 'seo-persistent-overlay';
  overlay.style.cssText = `
    position: fixed; inset: 0; z-index: 2147483647;
    background: rgba(2, 6, 23, 0.72); backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center;
    padding: 16px; pointer-events: auto;
  `;

  overlay.innerHTML = `
    <div style="
      width: 100%; max-width: 600px; max-height: 88vh; overflow-y: auto;
      background: #0f172a; color: #f8fafc; border: 1px solid rgba(250, 204, 21, 0.45);
      border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,0.65);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    ">
      <!-- Header -->
      <div style="
        display:flex; justify-content:space-between; align-items:center;
        padding: 14px 18px; border-bottom: 1px solid #1e293b;
        background: linear-gradient(90deg, rgba(250,204,21,0.12), rgba(56,189,248,0.06));
      ">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size:22px;">☕</span>
          <div>
            <div style="font-size:15px; font-weight:800; color:#facc15;">
              Modo Persistente (Auto-Save em Pasta)
            </div>
            <div style="font-size:14px; color:#94a3b8;">
              Salve automaticamente relatórios padronizados prontos para concatenação
            </div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <a href="https://buymeacoffee.com/joseayres" target="_blank" rel="noopener noreferrer" style="
            background:#facc15; color:#0f172a; text-decoration:none; font-size:14px; font-weight:800;
            padding:5px 10px; border-radius:7px; white-space:nowrap;
          " title="Apoie voluntariamente o projeto">☕ Pague-me um café ↗</a>
          <button id="btn-close-persist-modal" style="
            background:rgba(255,255,255,0.08); border:1px solid #334155; color:#e2e8f0;
            width:28px; height:28px; border-radius:8px; cursor:pointer; font-weight:700;
          ">✕</button>
        </div>
      </div>

      <div style="padding:16px 18px; display:flex; flex-direction:column; gap:14px;">

        <!-- Folder Path -->
        <div style="background:#1e293b; border:1px solid #334155; border-radius:10px; padding:12px;">
          <label style="display:block; font-size:14px; font-weight:700; color:#f8fafc; margin-bottom:6px;">
            📁 Pasta de Destino (dentro de Downloads do Chrome):
          </label>
          <div style="display:flex; gap:8px;">
            <input type="text" id="input-persist-folder" value="${escapeHtml(folder)}" placeholder="MaciotaSEO" style="
              flex:1; background:#0f172a; border:1px solid #475569; color:#f8fafc;
              padding:7px 10px; border-radius:7px; font-size:14px; font-family:monospace;
            ">
            <button id="btn-save-folder" style="
              background:#38bdf8; color:#0f172a; border:none; padding:7px 12px;
              border-radius:7px; font-size:14px; font-weight:800; cursor:pointer;
            ">Salvar Pasta</button>
          </div>
          <div style="font-size:14px; color:#94a3b8; margin-top:6px; word-break:break-all;">
            Padrão automático: <code id="persist-folder-preview" style="color:#38bdf8;">Downloads/${escapeHtml(folder)}/${escapeHtml(domain)}/${escapeHtml(sampleName)}</code>
          </div>
        </div>

        <!-- Scope Toggles -->
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
          <label style="
            background:#1e293b; border:1px solid ${isDomainOn ? '#38bdf8' : '#334155'};
            border-radius:10px; padding:10px 12px; cursor:pointer; display:flex; gap:8px; align-items:flex-start;
          ">
            <input type="checkbox" id="chk-persist-this-domain" ${isDomainOn ? 'checked' : ''} style="margin-top:2px;">
            <div>
              <div style="font-size:14px; font-weight:700; color:#fff;">Este Website</div>
              <div style="font-size:14px; color:#94a3b8; margin-top:2px;">
                Salvar automaticamente ao navegar em <strong>${escapeHtml(domain)}</strong>
              </div>
            </div>
          </label>

          <label style="
            background:#1e293b; border:1px solid ${isGlobalOn ? '#facc15' : '#334155'};
            border-radius:10px; padding:10px 12px; cursor:pointer; display:flex; gap:8px; align-items:flex-start;
          ">
            <input type="checkbox" id="chk-persist-global" ${isGlobalOn ? 'checked' : ''} style="margin-top:2px;">
            <div>
              <div style="font-size:14px; font-weight:700; color:#facc15;">Todos os Websites (Padrão)</div>
              <div style="font-size:14px; color:#94a3b8; margin-top:2px;">
                Ativa o modo persistente globalmente para qualquer site visitado
              </div>
            </div>
          </label>
        </div>

        <!-- Timing & Cooldown Settings -->
        <div style="background:#1e293b; border:1px solid #334155; border-radius:10px; padding:12px; display:flex; flex-direction:column; gap:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div style="font-size:14px; font-weight:700; color:#facc15; display:flex; align-items:center; gap:6px;">
              <span>⏱️</span> Regularidade & Intervalo de Salvamento
            </div>
            <div id="persist-cooldown-badge" style="
              font-size:14px; font-weight:700; padding:2px 8px; border-radius:6px;
              background:${eligibility.allowed ? 'rgba(16,185,129,0.2)' : 'rgba(234,179,8,0.2)'};
              color:${eligibility.allowed ? '#34d399' : '#facc15'};
              border:1px solid ${eligibility.allowed ? 'rgba(16,185,129,0.4)' : 'rgba(234,179,8,0.4)'};
            ">
              ${eligibility.allowed ? '● Pronto p/ salvar' : (eligibility.reason === 'cooldown_active' ? '● Em Cooldown' : '● URL Recente')}
            </div>
          </div>

          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
            <div>
              <label style="display:block; font-size:14px; font-weight:700; color:#e2e8f0; margin-bottom:4px;">
                Mesma Página (mesma URL):
              </label>
              <select id="select-persist-same-page" style="
                width:100%; background:#0f172a; border:1px solid #475569; color:#f8fafc;
                padding:6px 8px; border-radius:7px; font-size:14px; cursor:pointer;
              ">
                <option value="always" ${samePageFreq === 'always' ? 'selected' : ''}>Todas as vezes</option>
                <option value="1h" ${samePageFreq === '1h' ? 'selected' : ''}>A cada 1 hora</option>
                <option value="6h" ${samePageFreq === '6h' ? 'selected' : ''}>A cada 6 horas</option>
                <option value="12h" ${samePageFreq === '12h' ? 'selected' : ''}>A cada 12 horas</option>
                <option value="24h" ${samePageFreq === '24h' ? 'selected' : ''}>A cada 24 horas (1 dia)</option>
                <option value="7d" ${samePageFreq === '7d' ? 'selected' : ''}>A cada 7 dias</option>
                <option value="never" ${samePageFreq === 'never' ? 'selected' : ''}>Apenas 1 vez (nunca)</option>
              </select>
              <div style="font-size:14px; color:#94a3b8; margin-top:4px; line-height:1.3;">
                Evita downloads repetidos ao recarregar ou alternar abas da mesma URL.
              </div>
            </div>

            <div>
              <label style="display:block; font-size:14px; font-weight:700; color:#e2e8f0; margin-bottom:4px;">
                Entre Páginas Diferentes (Espera):
              </label>
              <select id="select-persist-cooldown" style="
                width:100%; background:#0f172a; border:1px solid #475569; color:#f8fafc;
                padding:6px 8px; border-radius:7px; font-size:14px; cursor:pointer;
              ">
                <option value="0" ${cooldownMin === 0 ? 'selected' : ''}>Sem espera (0 min - contínuo)</option>
                <option value="1" ${cooldownMin === 1 ? 'selected' : ''}>Aguardar 1 minuto</option>
                <option value="2" ${cooldownMin === 2 ? 'selected' : ''}>Aguardar 2 minutos</option>
                <option value="5" ${cooldownMin === 5 ? 'selected' : ''}>Aguardar 5 minutos</option>
                <option value="10" ${cooldownMin === 10 ? 'selected' : ''}>Aguardar 10 minutos</option>
                <option value="15" ${cooldownMin === 15 ? 'selected' : ''}>Aguardar 15 minutos</option>
                <option value="30" ${cooldownMin === 30 ? 'selected' : ''}>Aguardar 30 minutos</option>
              </select>
              <div style="font-size:14px; color:#94a3b8; margin-top:4px; line-height:1.3;">
                Evita janelas sucessivas de download ao navegar rápido por vários links.
              </div>
            </div>
          </div>

          <div id="persist-status-box" style="
            background:#0f172a; border:1px solid #334155; border-radius:7px;
            padding:7px 10px; font-size:14px; color:#94a3b8; display:flex; justify-content:space-between; align-items:center;
          ">
            <span>Último salvamento desta URL: <strong id="persist-last-url-text" style="color:#e2e8f0;">${formatTimeAgo(eligibility.lastThisUrl)}</strong></span>
            <span id="persist-eligibility-reason" style="color:${eligibility.allowed ? '#34d399' : '#facc15'};">
              ${eligibility.allowed ? 'Liberada para auto-save' : (eligibility.reason === 'cooldown_active' ? `Espera ativa (${Math.ceil(eligibility.remainingMs / 1000)}s)` : (eligibility.reason === 'same_page_throttled' ? `Já salva recentemente (${Math.ceil(eligibility.remainingMs / 60000)}m rest.)` : 'Salva (apenas 1 vez)'))}
            </span>
          </div>
        </div>

        <!-- Auto-save extra datasets -->
        <div style="background:#1e293b; border:1px solid #334155; border-radius:10px; padding:10px 12px; display:flex; flex-direction:column; gap:6px;">
          <div style="font-size:14px; font-weight:700; color:#cbd5e1; text-transform:uppercase; letter-spacing:0.4px;">
            Arquivos Gerados Automaticamente (Prontos para Concatenação):
          </div>
          <label style="display:flex; align-items:center; gap:8px; font-size:14px; color:#94a3b8;">
            <input type="checkbox" checked disabled>
            <span><strong>Resumo Tabular por URL</strong> (1 linha/URL com 40 colunas fixas — ideal p/ Power Query / Excel)</span>
          </label>
          <label style="display:flex; align-items:center; gap:8px; font-size:14px; color:#e2e8f0; cursor:pointer;">
            <input type="checkbox" id="chk-persist-inp" ${saveInpAuto ? 'checked' : ''}>
            <span><strong>Log de Interações INP</strong> (salva CSV dedicado quando houver cliques registrados)</span>
          </label>
          <label style="display:flex; align-items:center; gap:8px; font-size:14px; color:#e2e8f0; cursor:pointer;">
            <input type="checkbox" id="chk-persist-full" ${saveFullAudit ? 'checked' : ''}>
            <span><strong>Auditoria Detalhada Longa</strong> (todas as métricas linha-a-linha com Data_Hora + Dominio + URL)</span>
          </label>
        </div>

        <!-- Consolidated Session Actions -->
        <div style="
          background:rgba(56,189,248,0.08); border:1px solid rgba(56,189,248,0.3);
          border-radius:10px; padding:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;
        ">
          <div>
            <div style="font-size:14px; font-weight:700; color:#38bdf8;">
              📦 Consolidado de ${escapeHtml(domain)}
            </div>
            <div style="font-size:14px; color:#cbd5e1; margin-top:2px;">
              <strong id="persist-history-count">${history.count || 0}</strong> URL(s) acumuladas prontas para análise ampliada
            </div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button id="btn-persist-save-now" style="
              background:#10b981; color:#022c22; border:none; padding:6px 10px;
              border-radius:7px; font-size:14px; font-weight:800; cursor:pointer;
            ">💾 Salvar Página Agora</button>
            <button id="btn-persist-download-master" ${(history.count || 0) === 0 ? 'disabled' : ''} style="
              background:#38bdf8; color:#0f172a; border:none; padding:6px 10px;
              border-radius:7px; font-size:14px; font-weight:800; cursor:pointer;
              opacity: ${(history.count || 0) === 0 ? '0.5' : '1'};
            ">📊 Baixar Consolidado (${history.count || 0})</button>
            <button id="btn-persist-clear-history" ${(history.count || 0) === 0 ? 'disabled' : ''} style="
              background:rgba(239,68,68,0.15); color:#f87171; border:1px solid rgba(239,68,68,0.35);
              padding:6px 8px; border-radius:7px; font-size:14px; font-weight:700; cursor:pointer;
            " title="Limpar histórico acumulado deste domínio">🗑️</button>
          </div>
        </div>
      </div>
    </div>
  `;

  shadowRoot.appendChild(overlay);

  const closeModal = () => overlay.remove();
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });
  overlay.querySelector('#btn-close-persist-modal')?.addEventListener('click', closeModal);

  // Status Updater Helper
  const updateStatusDisplay = async () => {
    eligibility = await checkAutoSaveEligibility(currentUrl, liveSettings);
    const badge = overlay.querySelector('#persist-cooldown-badge');
    const reasonEl = overlay.querySelector('#persist-eligibility-reason');
    const lastUrlText = overlay.querySelector('#persist-last-url-text');
    if (lastUrlText) lastUrlText.textContent = formatTimeAgo(eligibility.lastThisUrl);
    if (badge) {
      badge.style.background = eligibility.allowed ? 'rgba(16,185,129,0.2)' : 'rgba(234,179,8,0.2)';
      badge.style.color = eligibility.allowed ? '#34d399' : '#facc15';
      badge.style.border = `1px solid ${eligibility.allowed ? 'rgba(16,185,129,0.4)' : 'rgba(234,179,8,0.4)'}`;
      badge.textContent = eligibility.allowed ? '● Pronto p/ salvar' : (eligibility.reason === 'cooldown_active' ? '● Em Cooldown' : '● URL Recente');
    }
    if (reasonEl) {
      reasonEl.style.color = eligibility.allowed ? '#34d399' : '#facc15';
      reasonEl.textContent = eligibility.allowed
        ? 'Liberada para auto-save'
        : (eligibility.reason === 'cooldown_active'
            ? `Espera ativa (${Math.ceil(eligibility.remainingMs / 1000)}s)`
            : (eligibility.reason === 'same_page_throttled'
                ? `Já salva recentemente (${Math.ceil(eligibility.remainingMs / 60000)}m rest.)`
                : 'Salva (apenas 1 vez)'));
    }
  };

  // Same Page Regularity
  overlay.querySelector('#select-persist-same-page')?.addEventListener('change', async (e) => {
    const val = e.target.value;
    liveSettings = { ...liveSettings, persistentSamePageFreq: val };
    callbacks.updateSettings({ persistentSamePageFreq: val });
    callbacks.showToast(`Regularidade da mesma página: ${e.target.selectedOptions[0]?.text}`);
    updateStatusDisplay();
  });

  // Cooldown Between Different Pages
  overlay.querySelector('#select-persist-cooldown')?.addEventListener('change', async (e) => {
    const val = Number(e.target.value);
    liveSettings = { ...liveSettings, persistentCooldownMin: val };
    callbacks.updateSettings({ persistentCooldownMin: val });
    callbacks.showToast(`Espera entre páginas: ${e.target.selectedOptions[0]?.text}`);
    updateStatusDisplay();
  });

  // Save Folder
  overlay.querySelector('#btn-save-folder')?.addEventListener('click', () => {
    const val = (overlay.querySelector('#input-persist-folder')?.value || 'MaciotaSEO').trim() || 'MaciotaSEO';
    liveSettings = { ...liveSettings, persistentFolder: val };
    callbacks.updateSettings({ persistentFolder: val });
    const previewEl = overlay.querySelector('#persist-folder-preview');
    if (previewEl) {
      previewEl.textContent = `Downloads/${val}/${domain}/${sampleName}`;
    }
    callbacks.showToast(`Pasta de destino salva: Downloads/${val}`);
  });

  // This Domain Toggle
  overlay.querySelector('#chk-persist-this-domain')?.addEventListener('change', (e) => {
    const map = { ...(liveSettings.persistentDomains || {}) };
    if (e.target.checked) map[domain] = true;
    else delete map[domain];
    liveSettings = { ...liveSettings, persistentDomains: map };
    callbacks.updateSettings({ persistentDomains: map });
    callbacks.showToast(e.target.checked ? `Modo Persistente ativado para ${domain}!` : `Modo Persistente desativado para ${domain}.`);
    if (e.target.checked && callbacks.triggerAutoSaveNow) {
      callbacks.triggerAutoSaveNow();
    }
  });

  // Global Toggle
  overlay.querySelector('#chk-persist-global')?.addEventListener('change', (e) => {
    const val = Boolean(e.target.checked);
    liveSettings = { ...liveSettings, persistentGlobal: val };
    callbacks.updateSettings({ persistentGlobal: val });
    callbacks.showToast(val ? 'Modo Persistente Global ativado para TODOS os sites!' : 'Modo Persistente Global desativado.');
    if (val && callbacks.triggerAutoSaveNow) {
      callbacks.triggerAutoSaveNow();
    }
  });

  // Dataset Toggles
  overlay.querySelector('#chk-persist-inp')?.addEventListener('change', (e) => {
    const val = Boolean(e.target.checked);
    liveSettings = { ...liveSettings, persistentSaveInp: val };
    callbacks.updateSettings({ persistentSaveInp: val });
  });
  overlay.querySelector('#chk-persist-full')?.addEventListener('change', (e) => {
    const val = Boolean(e.target.checked);
    liveSettings = { ...liveSettings, persistentSaveFullAudit: val };
    callbacks.updateSettings({ persistentSaveFullAudit: val });
  });

  // Save Page Now
  overlay.querySelector('#btn-persist-save-now')?.addEventListener('click', async () => {
    const btn = overlay.querySelector('#btn-persist-save-now');
    btn.textContent = '⏳ Salvando...';
    if (callbacks.ensureTagsAnalysis) {
      await callbacks.ensureTagsAnalysis();
    }
    const fullRows = callbacks.getExportRows ? callbacks.getExportRows() : [];
    const results = await saveSnapshotToDisk(state, liveSettings, {
      includeInp: liveSettings.persistentSaveInp !== false,
      includeFullAudit: Boolean(liveSettings.persistentSaveFullAudit),
      fullAuditRows: fullRows
    });
    const ok = results.some(r => r && r.success);
    if (ok) {
      await recordAutoSaveTime(state.url || window.location.href);
      if (callbacks.markInpSaved) callbacks.markInpSaved();
      callbacks.showToast(`Salvo com sucesso em Downloads/${liveSettings.persistentFolder || 'MaciotaSEO'}/${domain}/`);
      openPersistentModal(shadowRoot, state, liveSettings, callbacks);
    } else {
      btn.textContent = '💾 Salvar Página Agora';
      callbacks.showToast(`Erro ao salvar: ${results[0]?.error || 'Verifique permissões de download'}`);
    }
  });

  // Download Consolidated Master CSV
  overlay.querySelector('#btn-persist-download-master')?.addEventListener('click', async () => {
    const fresh = await chrome.runtime.sendMessage({ action: 'GET_PERSISTENT_HISTORY', domain });
    if (!fresh || !fresh.rows || fresh.rows.length === 0) return;
    const delim = liveSettings.csvDelimiter === ';' ? ';' : ',';
    const csv = buildCsvString(fresh.headers || MASTER_SUMMARY_HEADERS, fresh.rows, delim);
    const filename = buildStandardFilename('consolidado', 'csv', state.url);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    callbacks.showToast(`Consolidado de ${fresh.rows.length} URL(s) baixado: ${filename}`);
  });

  // Clear History
  overlay.querySelector('#btn-persist-clear-history')?.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ action: 'CLEAR_PERSISTENT_HISTORY', domain });
    callbacks.showToast(`Histórico acumulado de ${domain} limpo.`);
    openPersistentModal(shadowRoot, state, liveSettings, callbacks);
  });
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
