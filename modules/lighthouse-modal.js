// Maciota Technical SEO v2.6 - 1-Click Lighthouse Runner & Scorecard Modal (Mobile & Desktop)
// Lazy-loaded ONLY when user clicks Lighthouse Mobile / Desktop in the APPS bar.

import {
  buildStandardFilename,
  buildCsvString,
  getCleanDomain,
  getLocalTimestampParts,
  isPersistentActiveForDomain
} from './persistent-manager.js';

function computeLocalLighthouseReport(state, strategy) {
  // Ultra-light local audit fallback (for localhost, intranet, or PSI API quota limits)
  const v = state.vitals || {};

  // Performance heuristic (0-100) from real browser CWV
  let perfScore = 95;
  if (v.lcp && v.lcp > 4000) perfScore -= 35;
  else if (v.lcp && v.lcp > 2500) perfScore -= 18;
  if (v.fcp && v.fcp > 3000) perfScore -= 20;
  else if (v.fcp && v.fcp > 1800) perfScore -= 10;
  if (v.cls && v.cls > 0.25) perfScore -= 20;
  else if (v.cls && v.cls > 0.1) perfScore -= 10;
  if (v.ttfb && v.ttfb > 1800) perfScore -= 15;
  else if (v.ttfb && v.ttfb > 800) perfScore -= 7;
  if ((state.totalHeavyCount || 0) > 5) perfScore -= 10;
  perfScore = Math.max(15, Math.min(100, perfScore));

  // SEO score from real DOM signals
  let seoScore = 100;
  const opps = [];
  if (!state.title || state.titleLength < 10) {
    seoScore -= 15;
    opps.push({ title: 'Title ausente ou muito curto', score: 0, displayValue: `${state.titleLength || 0}ch`, savingsMs: 0, savingsBytes: 0 });
  }
  if (!state.description) {
    seoScore -= 15;
    opps.push({ title: 'Meta Description ausente', score: 0, displayValue: 'Ausente', savingsMs: 0, savingsBytes: 0 });
  }
  if (!state.canonical) {
    seoScore -= 10;
    opps.push({ title: 'Tag Canonical ausente', score: 50, displayValue: 'Ausente', savingsMs: 0, savingsBytes: 0 });
  }
  if (!state.viewport) {
    seoScore -= 15;
    opps.push({ title: 'Meta Viewport ausente (Mobile)', score: 0, displayValue: 'Ausente', savingsMs: 0, savingsBytes: 0 });
  }
  if (!state.lang?.hasLang) {
    seoScore -= 5;
    opps.push({ title: 'Atributo <html lang> ausente', score: 50, displayValue: 'Ausente', savingsMs: 0, savingsBytes: 0 });
  }
  if (state.robotsTxt?.isBlocked) {
    seoScore -= 25;
    opps.push({ title: 'Página bloqueada no robots.txt', score: 0, displayValue: 'Bloqueada', savingsMs: 0, savingsBytes: 0 });
  }
  if ((state.h1List?.length || 0) !== 1) {
    seoScore -= 10;
    opps.push({ title: `Quantidade de H1 fora do ideal (${state.h1List?.length || 0})`, score: 50, displayValue: `${state.h1List?.length || 0} H1`, savingsMs: 0, savingsBytes: 0 });
  }

  // Accessibility quick checks
  let a11yScore = 100;
  const imgs = Array.from(document.querySelectorAll('img'));
  const missingAlt = imgs.filter((i) => !i.hasAttribute('alt') || i.getAttribute('alt').trim() === '').length;
  if (missingAlt > 0) {
    a11yScore -= Math.min(30, missingAlt * 3);
    opps.push({ title: 'Imagens sem atributo alt descritivo', score: 40, displayValue: `${missingAlt} imagem(ns)`, savingsMs: 0, savingsBytes: 0 });
  }
  if (!state.lang?.hasLang) a11yScore -= 10;

  // Best Practices quick checks
  let bpScore = 100;
  if (window.location.protocol !== 'https:') {
    bpScore -= 25;
    opps.push({ title: 'Página servida sem HTTPS', score: 0, displayValue: 'HTTP', savingsMs: 0, savingsBytes: 0 });
  }
  if (!state.doctype?.declared) {
    bpScore -= 10;
    opps.push({ title: 'Doctype HTML5 ausente', score: 0, displayValue: 'Quirks Mode', savingsMs: 0, savingsBytes: 0 });
  }
  if ((state.totalHeavyCount || 0) > 0) {
    bpScore -= Math.min(20, state.totalHeavyCount * 2);
    opps.push({ title: 'Assets pesados acima dos limites recomendados', score: 50, displayValue: `${state.totalHeavyCount} asset(s)`, savingsMs: 0, savingsBytes: 0 });
  }

  return {
    success: true,
    source: 'local',
    strategy,
    url: window.location.href,
    lighthouseVersion: 'Local Fast-Audit (DOM + CWV)',
    fetchedAt: new Date().toISOString(),
    scores: {
      performance: Math.max(0, Math.min(100, perfScore)),
      accessibility: Math.max(0, Math.min(100, a11yScore)),
      bestPractices: Math.max(0, Math.min(100, bpScore)),
      seo: Math.max(0, Math.min(100, seoScore))
    },
    metrics: {
      fcp: v.fcp ? `${(v.fcp / 1000).toFixed(2)} s` : '-',
      fcpMs: v.fcp ? Math.round(v.fcp) : null,
      lcp: v.lcp ? `${(v.lcp / 1000).toFixed(2)} s` : '-',
      lcpMs: v.lcp ? Math.round(v.lcp) : null,
      tbt: v.inp ? `${v.inp} ms (INP)` : '-',
      tbtMs: v.inp ? Math.round(v.inp) : null,
      cls: String(v.cls ?? 0),
      si: '-',
      ttfb: v.ttfb !== null && v.ttfb !== undefined ? `${v.ttfb} ms` : '-',
      ttfbMs: v.ttfb !== null && v.ttfb !== undefined ? Math.round(v.ttfb) : null,
      fieldInp: v.worstInp ? `${v.worstInp} ms (Sessão)` : (v.inp ? `${v.inp} ms (Sessão)` : null),
      inpMs: v.worstInp || v.inp || null
    },
    opportunities: opps
  };
}

function scoreColor(val) {
  if (val === null || val === undefined) return '#94a3b8';
  if (val >= 90) return '#10b981';
  if (val >= 50) return '#f59e0b';
  return '#ef4444';
}

function getVitalColor(val, goodThreshold, poorThreshold) {
  if (val === null || val === undefined || isNaN(val)) return '#94a3b8';
  if (val <= goodThreshold) return '#10b981';
  if (val <= poorThreshold) return '#f59e0b';
  return '#ef4444';
}

function renderGauge(label, score) {
  const col = scoreColor(score);
  const display = score !== null && score !== undefined ? score : '--';
  const pct = typeof score === 'number' ? score : 0;
  const radius = 28;
  const circ = 2 * Math.PI * radius;
  const dash = (pct / 100) * circ;

  return `
    <div style="display:flex; flex-direction:column; align-items:center; gap:6px; background:#1e293b; border:1px solid #334155; border-radius:10px; padding:12px 10px;">
      <svg width="70" height="70" viewBox="0 0 70 70">
        <circle cx="35" cy="35" r="${radius}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="6"></circle>
        <circle cx="35" cy="35" r="${radius}" fill="none" stroke="${col}" stroke-width="6"
          stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}" stroke-linecap="round"
          transform="rotate(-90 35 35)"></circle>
        <text x="35" y="40" text-anchor="middle" fill="${col}" font-size="18" font-weight="800" font-family="system-ui, sans-serif">${display}</text>
      </svg>
      <div style="font-size:14px; font-weight:700; color:#e2e8f0; text-align:center;">${label}</div>
    </div>
  `;
}

function buildLighthouseCsv(report) {
  const { isoLocal } = getLocalTimestampParts();
  const domain = getCleanDomain(report.url);
  const headers = ['Data_Hora', 'Dominio', 'URL', 'Aba', 'Estrategia', 'Origem', 'Item', 'Valor', 'Detalhes'];
  const rows = [
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'Score: Performance', String(report.scores.performance ?? ''), report.lighthouseVersion || ''],
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'Score: Accessibility', String(report.scores.accessibility ?? ''), ''],
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'Score: Best Practices', String(report.scores.bestPractices ?? ''), ''],
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'Score: SEO', String(report.scores.seo ?? ''), ''],
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'FCP', report.metrics.fcp || '-', 'First Contentful Paint'],
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'LCP', report.metrics.lcp || '-', 'Largest Contentful Paint'],
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'TBT', report.metrics.tbt || '-', 'Total Blocking Time'],
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'CLS', report.metrics.cls || '-', 'Cumulative Layout Shift'],
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'Speed Index', report.metrics.si || '-', ''],
    [isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'TTFB', report.metrics.ttfb || '-', 'Server Response Time']
  ];

  if (report.metrics.fieldInp) {
    rows.push([isoLocal, domain, report.url, 'Lighthouse', report.strategy.toUpperCase(), report.source, 'Field INP (CrUX)', report.metrics.fieldInp, '']);
  }

  (report.opportunities || []).forEach((opp) => {
    rows.push([
      isoLocal,
      domain,
      report.url,
      'Lighthouse',
      report.strategy.toUpperCase(),
      report.source,
      `Auditoria: ${opp.title}`,
      opp.displayValue || `Score ${opp.score}`,
      opp.savingsMs ? `Economia estimada: ${opp.savingsMs}ms` : (opp.savingsBytes ? `Economia: ${opp.savingsBytes}KB` : '')
    ]);
  });

  return { headers, rows };
}

export async function launchLighthouseAudit(shadowRoot, state, currentSettings, options = {}) {
  const strategy = options.strategy === 'desktop' ? 'desktop' : 'mobile';
  const forceLocal = Boolean(options.forceLocal);
  const showToast = options.showToast || (() => {});
  const targetUrl = window.location.href;

  const existing = shadowRoot.getElementById('seo-lighthouse-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'seo-lighthouse-overlay';
  overlay.style.cssText = `
    position: fixed; inset: 0; z-index: 2147483647;
    background: rgba(2, 6, 23, 0.76); backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center;
    padding: 16px; pointer-events: auto;
  `;

  overlay.innerHTML = `
    <div id="lh-modal-card" style="
      width: 100%; max-width: 720px; max-height: 88vh; overflow-y: auto;
      background: #0f172a; color: #f8fafc; border: 1px solid rgba(56, 189, 248, 0.45);
      border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,0.7);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    ">
      <div style="
        display:flex; justify-content:space-between; align-items:center;
        padding: 14px 18px; border-bottom: 1px solid #1e293b;
        background: linear-gradient(90deg, rgba(56,189,248,0.14), rgba(250,204,21,0.06));
      ">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size:20px;">🔦</span>
          <div>
            <div style="font-size:15px; font-weight:800; color:#38bdf8;">
              Lighthouse 1-Clique — ${strategy === 'desktop' ? '💻 Desktop' : '📱 Mobile'}
            </div>
            <div style="font-size:14px; color:#94a3b8; word-break:break-all;">${escapeHtml(targetUrl)}</div>
          </div>
        </div>
        <button id="btn-close-lh-modal" style="
          background:rgba(255,255,255,0.08); border:1px solid #334155; color:#e2e8f0;
          width:28px; height:28px; border-radius:8px; cursor:pointer; font-weight:700;
        ">✕</button>
      </div>
      <div id="lh-modal-body" style="padding:24px 18px; text-align:center;">
        <div style="font-size:28px; margin-bottom:10px;">⚡</div>
        <div style="font-size:14px; font-weight:700; color:#f8fafc;">
          Executando auditoria Lighthouse (${strategy === 'desktop' ? 'Desktop' : 'Mobile'})...
        </div>
        <div style="font-size:14px; color:#94a3b8; margin-top:6px;">
          ${forceLocal ? 'Modo local rápido (DOM + Core Web Vitals em tempo real)...' : 'Coletando Performance, Acessibilidade, Boas Práticas e SEO (10–25s)...'}
        </div>
      </div>
    </div>
  `;

  shadowRoot.appendChild(overlay);

  const closeModal = () => overlay.remove();
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });
  overlay.querySelector('#btn-close-lh-modal')?.addEventListener('click', closeModal);

  // Trigger audit in Service Worker
  let result = await chrome.runtime.sendMessage({
    action: 'RUN_LIGHTHOUSE',
    url: targetUrl,
    strategy,
    apiKey: currentSettings.psiApiKey || '',
    forceLocal
  }).catch((err) => ({ success: false, fallbackLocal: true, error: err.message }));

  let report = null;
  const isQuota = result?.isQuotaExceeded || (typeof result?.error === 'string' && (result.error.includes('Quota exceeded') || result.error.includes('quota') || result.error.includes('583797351490')));

  if (result && result.success && result.source === 'psi_lighthouse') {
    report = result;
  } else {
    report = computeLocalLighthouseReport(state, strategy);
  }

  // Render final report
  const body = overlay.querySelector('#lh-modal-body');
  if (!body) return;

  const psiWebUrl = `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(targetUrl)}&hl=pt-br&form_factor=${strategy}`;
  const cruxVisUrl = `https://cruxvis.withgoogle.com/#/?url=${encodeURIComponent(targetUrl)}`;
  const opps = report.opportunities || [];

  body.style.textAlign = 'left';
  body.style.padding = '16px 18px';
  body.innerHTML = `
    ${isQuota ? `
      <div style="background:rgba(245,158,11,0.08); border:1px solid rgba(245,158,11,0.4); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; gap:10px; align-items:flex-start; flex:1; min-width:260px;">
            <span style="font-size:20px; line-height:1;">⚠️</span>
            <div>
              <div style="font-weight:700; color:#fbbf24; font-size:14px;">
                Cota Pública do Google PSI Esgotada (Requisições Anônimas)
              </div>
              <div style="color:#cbd5e1; font-size:14px; margin-top:3px; line-height:1.4;">
                O Google limita as consultas anônimas compartilhadas. Para manter a extensão ágil e sem travamentos, os dados de Performance e SEO abaixo foram gerados <strong>em 0ms a partir do DOM e tempos reais da aba aberta</strong>.
              </div>
            </div>
          </div>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <a href="${psiWebUrl}" target="_blank" rel="noopener noreferrer" style="
              background:#38bdf8; color:#0f172a; text-decoration:none; padding:7px 12px;
              border-radius:6px; font-size:14px; font-weight:800; display:inline-flex; align-items:center; gap:6px;
            ">⚡ Ver CrUX Oficial no web.dev ↗</a>
            <button type="button" id="btn-toggle-key-input" style="
              background:rgba(255,255,255,0.08); border:1px solid #475569; color:#f1f5f9;
              padding:7px 12px; border-radius:6px; font-size:14px; font-weight:700; cursor:pointer;
            ">🔑 ${currentSettings.psiApiKey ? 'Alterar Chave API' : 'Inserir Chave Grátis'}</button>
          </div>
        </div>

        <div id="psi-key-inline-wrap" style="display:none; margin-top:12px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.1);">
          <div style="font-size:14px; color:#94a3b8; margin-bottom:6px;">
            Insira sua chave gratuita da Google Cloud para ter <strong>25.000 requisições/dia exclusivas</strong> (sem compartilhar cota com outros usuários):
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <input type="text" id="input-psi-key-inline" value="${escapeHtml(currentSettings.psiApiKey || '')}" placeholder="Cole sua chave da Google Cloud API (ex: AIzaSy...)" style="
              flex:1; min-width:240px; background:#0f172a; border:1px solid #475569; color:#f8fafc;
              padding:7px 12px; border-radius:6px; font-size:14px; outline:none;
            ">
            <button type="button" id="btn-save-psi-key-inline" style="
              background:#10b981; color:#022c22; border:none; padding:7px 14px;
              border-radius:6px; font-size:14px; font-weight:800; cursor:pointer;
            ">💾 Salvar e Reexecutar</button>
            <a href="https://developers.google.com/speed/docs/insights/v5/get-started" target="_blank" rel="noopener noreferrer" style="
              color:#38bdf8; font-size:14px; text-decoration:none; align-self:center; font-weight:600;
            ">Obter chave grátis ↗</a>
          </div>
        </div>
      </div>
    ` : (result?.error && !isQuota ? `
      <div style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.35); color:#fca5a5; border-radius:8px; padding:8px 12px; font-size:14px; margin-bottom:14px;">
        ⚠️ ${escapeHtml(result.error)}. Exibindo auditoria local instantânea.
      </div>
    ` : '')}

    <!-- 4 Official Gauges -->
    <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:10px; margin-bottom:14px;">
      ${renderGauge('Performance', report.scores.performance)}
      ${renderGauge('Acessibilidade', report.scores.accessibility)}
      ${renderGauge('Boas Práticas', report.scores.bestPractices)}
      ${renderGauge('SEO', report.scores.seo)}
    </div>

    <!-- Card de Core Web Vitals & CrUX -->
    <div style="background:#1e293b; border:1px solid #334155; border-radius:10px; padding:12px 14px; margin-bottom:14px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div>
          <span style="font-weight:800; color:#38bdf8; font-size:14px; text-transform:uppercase;">
            ⚡ Experiência Real do Usuário (Core Web Vitals)
          </span>
          <span style="font-size:14px; color:#94a3b8; margin-left:6px;">
            ${report.source === 'psi_lighthouse' ? '(Google CrUX de 28 Dias)' : '(Métricas Reais de Campo da Sua Sessão)'}
          </span>
        </div>
        <div style="display:flex; gap:10px; align-items:center;">
          <a href="${psiWebUrl}" target="_blank" rel="noopener noreferrer" style="color:#38bdf8; font-size:14px; text-decoration:none; font-weight:700;">
            PageSpeed Insights ↗
          </a>
          <span style="color:#64748b;">•</span>
          <a href="${cruxVisUrl}" target="_blank" rel="noopener noreferrer" style="color:#fbbf24; font-size:14px; text-decoration:none; font-weight:700;">
            CrUX Vis (Google) ↗
          </a>
        </div>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(115px, 1fr)); gap:8px;">
        <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
          <div style="font-size:13px; color:#94a3b8; text-transform:uppercase;">LCP (Maior Bloco)</div>
          <div style="font-size:15px; font-weight:800; color:${getVitalColor(report.metrics.lcpMs, 2500, 4000)}; margin-top:2px;">
            ${escapeHtml(report.metrics.lcp)}
          </div>
        </div>
        <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
          <div style="font-size:13px; color:#94a3b8; text-transform:uppercase;">INP (Interação)</div>
          <div style="font-size:15px; font-weight:800; color:${getVitalColor(report.metrics.inpMs, 200, 500)}; margin-top:2px;">
            ${escapeHtml(report.metrics.fieldInp || report.metrics.tbt || '-')}
          </div>
        </div>
        <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
          <div style="font-size:13px; color:#94a3b8; text-transform:uppercase;">CLS (Estabilidade)</div>
          <div style="font-size:15px; font-weight:800; color:${parseFloat(report.metrics.cls || 0) < 0.1 ? '#10b981' : (parseFloat(report.metrics.cls || 0) < 0.25 ? '#f59e0b' : '#ef4444')}; margin-top:2px;">
            ${escapeHtml(report.metrics.cls)}
          </div>
        </div>
        <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
          <div style="font-size:13px; color:#94a3b8; text-transform:uppercase;">FCP (1ª Pintura)</div>
          <div style="font-size:15px; font-weight:800; color:${getVitalColor(report.metrics.fcpMs, 1800, 3000)}; margin-top:2px;">
            ${escapeHtml(report.metrics.fcp)}
          </div>
        </div>
        <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
          <div style="font-size:13px; color:#94a3b8; text-transform:uppercase;">TTFB (Servidor)</div>
          <div style="font-size:15px; font-weight:800; color:${getVitalColor(report.metrics.ttfbMs, 800, 1800)}; margin-top:2px;">
            ${escapeHtml(report.metrics.ttfb)}
          </div>
        </div>
      </div>
    </div>

    <!-- Lab & Diagnostic Metrics -->
    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(115px, 1fr)); gap:8px; margin-bottom:14px;">
      <div style="background:#1e293b; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
        <div style="font-size:14px; color:#94a3b8; text-transform:uppercase;">FCP Lab</div>
        <div style="font-size:14px; font-weight:800; color:#f8fafc;">${escapeHtml(report.metrics.fcp)}</div>
      </div>
      <div style="background:#1e293b; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
        <div style="font-size:14px; color:#94a3b8; text-transform:uppercase;">LCP Lab</div>
        <div style="font-size:14px; font-weight:800; color:#f8fafc;">${escapeHtml(report.metrics.lcp)}</div>
      </div>
      <div style="background:#1e293b; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
        <div style="font-size:14px; color:#94a3b8; text-transform:uppercase;">TBT / Bloqueio</div>
        <div style="font-size:14px; font-weight:800; color:#f8fafc;">${escapeHtml(report.metrics.tbt)}</div>
      </div>
      <div style="background:#1e293b; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
        <div style="font-size:14px; color:#94a3b8; text-transform:uppercase;">CLS Lab</div>
        <div style="font-size:14px; font-weight:800; color:#f8fafc;">${escapeHtml(report.metrics.cls)}</div>
      </div>
      <div style="background:#1e293b; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
        <div style="font-size:14px; color:#94a3b8; text-transform:uppercase;">Speed Index</div>
        <div style="font-size:14px; font-weight:800; color:#f8fafc;">${escapeHtml(report.metrics.si)}</div>
      </div>
      <div style="background:#1e293b; border:1px solid #334155; border-radius:8px; padding:8px 10px;">
        <div style="font-size:14px; color:#94a3b8; text-transform:uppercase;">TTFB Lab</div>
        <div style="font-size:14px; font-weight:800; color:#f8fafc;">${escapeHtml(report.metrics.ttfb)}</div>
      </div>
    </div>

    ${report.metrics.fieldInp ? `
      <div style="background:rgba(56,189,248,0.1); border:1px solid rgba(56,189,248,0.3); border-radius:8px; padding:8px 12px; font-size:14px; color:#7dd3fc; margin-bottom:14px;">
        ⚡ <strong>INP de Campo (CrUX / Sessão):</strong> ${escapeHtml(report.metrics.fieldInp)}
      </div>
    ` : ''}

    <!-- Top Opportunities -->
    <div style="font-size:14px; font-weight:700; text-transform:uppercase; color:#94a3b8; margin-bottom:6px;">
      Principais Oportunidades e Diagnósticos (${opps.length})
    </div>
    <div style="max-height:220px; overflow-y:auto; background:#1e293b; border:1px solid #334155; border-radius:8px; margin-bottom:14px;">
      ${opps.length === 0
        ? '<div style="padding:14px; text-align:center; color:#10b981; font-size:14px;">✓ Nenhuma oportunidade crítica encontrada!</div>'
        : `<table style="width:100%; border-collapse:collapse; font-size:14px;">
            <tbody>
              ${opps.map((o) => `
                <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                  <td style="padding:7px 10px; color:#f8fafc; font-weight:600;">${escapeHtml(o.title)}</td>
                  <td style="padding:7px 10px; color:#fbbf24; font-family:monospace; white-space:nowrap;">${escapeHtml(o.displayValue || '')}</td>
                  <td style="padding:7px 10px; color:${scoreColor(o.score)}; font-weight:700; text-align:right; white-space:nowrap;">
                    ${o.savingsMs ? `-${o.savingsMs}ms` : (o.savingsBytes ? `-${o.savingsBytes}KB` : `${o.score}/100`)}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>`
      }
    </div>

    <!-- Action Bar -->
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button id="btn-lh-export-csv" style="
          background:#10b981; color:#022c22; border:none; padding:7px 12px;
          border-radius:7px; font-size:14px; font-weight:800; cursor:pointer;
        ">📊 Baixar CSV (dominio+data+hora)</button>
        <button id="btn-lh-copy" style="
          background:rgba(250,204,21,0.18); color:#facc15; border:1px solid rgba(250,204,21,0.35);
          padding:7px 12px; border-radius:7px; font-size:14px; font-weight:700; cursor:pointer;
        ">📋 Copiar p/ Excel</button>
        <button id="btn-lh-switch-strategy" style="
          background:rgba(56,189,248,0.15); color:#38bdf8; border:1px solid rgba(56,189,248,0.35);
          padding:7px 12px; border-radius:7px; font-size:14px; font-weight:700; cursor:pointer;
        ">${strategy === 'desktop' ? '📱 Rodar Mobile' : '💻 Rodar Desktop'}</button>
      </div>
      <a href="${psiWebUrl}" target="_blank" rel="noopener noreferrer" style="
        color:#94a3b8; font-size:14px; text-decoration:underline;
      ">Abrir Relatório Completo Web ↗</a>
    </div>
  `;

  // Auto-save Lighthouse report if Persistent Mode is active!
  if (isPersistentActiveForDomain(currentSettings)) {
    const delim = currentSettings.csvDelimiter === ';' ? ';' : ',';
    const { headers, rows } = buildLighthouseCsv(report);
    const csv = buildCsvString(headers, rows, delim);
    const filename = buildStandardFilename(`lighthouse_${strategy}`, 'csv', targetUrl);
    chrome.runtime.sendMessage({
      action: 'SAVE_PERSISTENT_FILE',
      folder: currentSettings.persistentFolder || 'MaciotaSEO',
      domain: getCleanDomain(targetUrl),
      filename,
      content: csv
    }).then((res) => {
      if (res?.success) showToast(`Lighthouse salvo automaticamente: ${filename}`);
    }).catch(() => {});
  }

  // Toggle inline API key input
  body.querySelector('#btn-toggle-key-input')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const wrap = body.querySelector('#psi-key-inline-wrap');
    if (wrap) {
      const isVisible = wrap.style.display !== 'none';
      wrap.style.display = isVisible ? 'none' : 'block';
      if (!isVisible) {
        body.querySelector('#input-psi-key-inline')?.focus();
      }
    }
  });

  // Save inline API key and rerun
  body.querySelector('#btn-save-psi-key-inline')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    const input = body.querySelector('#input-psi-key-inline');
    const newKey = input ? input.value.trim() : '';
    currentSettings.psiApiKey = newKey;
    if (options.onSavePsiApiKey) {
      options.onSavePsiApiKey(newKey);
    }
    try {
      const storageArea = chrome.storage.sync || chrome.storage.local;
      storageArea.set({ seo_subtitles_settings: currentSettings });
    } catch (_) {}
    if (showToast) showToast(newKey ? '✓ Chave API salva! Reexecutando com cota própria...' : 'Chave API removida.');

    launchLighthouseAudit(shadowRoot, state, currentSettings, {
      ...options,
      strategy,
      forceLocal: false
    });
  });

  // Export CSV button
  body.querySelector('#btn-lh-export-csv')?.addEventListener('click', () => {
    const delim = currentSettings.csvDelimiter === ';' ? ';' : ',';
    const { headers, rows } = buildLighthouseCsv(report);
    const csv = buildCsvString(headers, rows, delim);
    const filename = buildStandardFilename(`lighthouse_${strategy}`, 'csv', targetUrl);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`CSV Lighthouse baixado: ${filename}`);
  });

  // Copy button
  body.querySelector('#btn-lh-copy')?.addEventListener('click', async () => {
    const { headers, rows } = buildLighthouseCsv(report);
    const tsv = [headers.join('\t'), ...rows.map(r => r.join('\t'))].join('\r\n');
    try {
      await navigator.clipboard.writeText(tsv);
      showToast('Lighthouse copiado para o Excel / Google Sheets!');
    } catch (_) {}
  });

  // Switch Strategy button
  body.querySelector('#btn-lh-switch-strategy')?.addEventListener('click', () => {
    launchLighthouseAudit(shadowRoot, state, currentSettings, {
      ...options,
      strategy: strategy === 'desktop' ? 'mobile' : 'desktop'
    });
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
