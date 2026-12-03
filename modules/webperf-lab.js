// Maciota Technical SEO v2.13.0 - WebPerf Lab (Lazy-Loaded Advanced Diagnostics Module)
// Diagnostics inspired by and aligned with nucliweb/webperf-snippets (Joan León & WebPerf team)
// License: MIT — https://github.com/nucliweb/webperf-snippets

function escapeHtml(str) {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getSelectorLabel(el) {
  if (!el || !el.tagName) return 'elemento';
  let sel = el.tagName.toLowerCase();
  if (typeof el.id === 'string' && el.id) sel += `#${el.id}`;
  else if (typeof el.className === 'string' && el.className.trim()) {
    const firstCls = el.className.trim().split(/\s+/)[0];
    if (firstCls) sel += `.${firstCls}`;
  }
  return sel;
}

function readBufferedLoafOnDemand(timeoutMs = 80) {
  return new Promise((resolve) => {
    try {
      if (
        typeof PerformanceObserver === 'undefined' ||
        !PerformanceObserver.supportedEntryTypes ||
        !PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')
      ) {
        resolve({ supported: false, entries: [] });
        return;
      }
      const collected = [];
      let done = false;
      const finish = (obs) => {
        if (done) return;
        done = true;
        try { obs && obs.disconnect(); } catch (_) {}
        resolve({ supported: true, entries: collected });
      };
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const scripts = Array.isArray(entry.scripts) ? entry.scripts.map(s => ({
            sourceURL: s.sourceURL || '',
            fileName: s.sourceURL ? s.sourceURL.split('/').pop().split('?')[0] : (s.invoker || 'inline'),
            invoker: s.invoker || '-',
            invokerType: s.invokerType || 'script',
            fn: s.sourceFunctionName || '',
            duration: Math.round(s.duration || 0)
          })) : [];
          collected.push({
            startTime: Math.round(entry.startTime || 0),
            duration: Math.round(entry.duration || 0),
            blockingDuration: Math.round(entry.blockingDuration || 0),
            scripts
          });
        }
        finish(obs);
      });
      obs.observe({ type: 'long-animation-frame', buffered: true });
      setTimeout(() => finish(obs), timeoutMs);
    } catch (_) {
      resolve({ supported: false, entries: [] });
    }
  });
}

function analyzeLcpBreakdown(state) {
  const nav = performance.getEntriesByType('navigation')?.[0];
  const actStart = nav?.activationStart || 0;
  const ttfb = nav ? Math.max(0, Math.round(nav.responseStart - actStart)) : (state.vitals?.ttfb || 0);
  const lcpMs = state.vitals?.lcp ?? null;
  const entry = state.vitals?.lcpEntry || null;

  if (lcpMs === null) {
    return { available: false };
  }

  if (!entry || !entry.url) {
    return {
      available: true,
      isTextLcp: true,
      element: entry?.selector || state.vitals?.lcpElement || 'Bloco de Texto',
      url: '',
      fetchPriority: entry?.fetchPriority || 'auto',
      totalMs: lcpMs,
      ttfbMs: Math.min(ttfb, lcpMs),
      loadDelayMs: 0,
      loadDurationMs: 0,
      renderDelayMs: Math.max(0, lcpMs - ttfb),
      taoRestricted: false
    };
  }

  const resEntries = performance.getEntriesByName(entry.url);
  const res = resEntries && resEntries.length ? resEntries[resEntries.length - 1] : null;
  const isCrossOrigin = !entry.url.startsWith(window.location.origin) && !entry.url.startsWith('data:');

  if (!res || (isCrossOrigin && res.requestStart === 0 && res.responseStart === 0)) {
    return {
      available: true,
      isTextLcp: false,
      element: entry.selector || state.vitals?.lcpElement || '<img>',
      url: entry.url,
      fetchPriority: entry.fetchPriority || 'auto',
      totalMs: lcpMs,
      ttfbMs: Math.min(ttfb, lcpMs),
      loadDelayMs: null,
      loadDurationMs: null,
      renderDelayMs: null,
      postTtfbMs: Math.max(0, lcpMs - ttfb),
      taoRestricted: Boolean(isCrossOrigin)
    };
  }

  const resStart = Math.max(ttfb, (res.startTime || 0) - actStart);
  const resEnd = Math.max(resStart, (res.responseEnd || 0) - actStart);
  const loadDelayMs = Math.max(0, Math.round(resStart - ttfb));
  const loadDurationMs = Math.max(0, Math.round(resEnd - resStart));
  const renderDelayMs = Math.max(0, Math.round(lcpMs - resEnd));

  return {
    available: true,
    isTextLcp: false,
    element: entry.selector || state.vitals?.lcpElement || '<img>',
    url: entry.url,
    fetchPriority: entry.fetchPriority || 'auto',
    totalMs: lcpMs,
    ttfbMs: Math.min(ttfb, lcpMs),
    loadDelayMs,
    loadDurationMs,
    renderDelayMs,
    taoRestricted: false
  };
}

function analyzeResourceHints() {
  const resources = performance.getEntriesByType('resource') || [];
  const loadedUrls = new Set(resources.map(r => r.name));
  const scriptAsyncDeferUrls = new Set(
    Array.from(document.querySelectorAll('script[src]'))
      .filter(s => s.hasAttribute('async') || s.hasAttribute('defer'))
      .map(s => s.src)
      .filter(Boolean)
  );

  const preloads = Array.from(document.querySelectorAll('link[rel="preload"]'));
  const preconnects = Array.from(document.querySelectorAll('link[rel="preconnect"]'));
  const speculationScripts = Array.from(document.querySelectorAll('script[type="speculationrules"]'));

  const orphanPreloads = [];
  const preloadAsyncDeferAntiPatterns = [];
  const fontPreloadsMissingCrossorigin = [];

  preloads.forEach(link => {
    const href = link.href || link.getAttribute('href') || '';
    const asAttr = (link.getAttribute('as') || '').toLowerCase();
    if (!href) return;

    if (!loadedUrls.has(href)) {
      orphanPreloads.push({ href, as: asAttr || 'desconhecido' });
    }
    if (asAttr === 'script' && scriptAsyncDeferUrls.has(href)) {
      preloadAsyncDeferAntiPatterns.push({ href });
    }
    if (asAttr === 'font' && !link.hasAttribute('crossorigin')) {
      fontPreloadsMissingCrossorigin.push({ href });
    }
  });

  let speculationCount = 0;
  speculationScripts.forEach(sc => {
    try {
      const parsed = JSON.parse(sc.textContent || '{}');
      if (parsed && (Array.isArray(parsed.prerender) || Array.isArray(parsed.prefetch))) {
        speculationCount++;
      }
    } catch (_) {}
  });

  const issuesCount =
    orphanPreloads.length +
    preloadAsyncDeferAntiPatterns.length +
    fontPreloadsMissingCrossorigin.length +
    (preconnects.length > 4 ? 1 : 0);

  return {
    preloadTotal: preloads.length,
    preconnectTotal: preconnects.length,
    excessivePreconnects: preconnects.length > 4,
    orphanPreloads,
    preloadAsyncDeferAntiPatterns,
    fontPreloadsMissingCrossorigin,
    speculationCount,
    issuesCount
  };
}

function analyzeFontsUsage() {
  const loaded = [];
  const unloaded = [];
  try {
    if (document.fonts) {
      document.fonts.forEach(ff => {
        const item = {
          family: (ff.family || '').replace(/['"]/g, ''),
          weight: ff.weight || '400',
          style: ff.style || 'normal'
        };
        if (ff.status === 'loaded') loaded.push(item);
        else if (ff.status === 'unloaded') unloaded.push(item);
      });
    }
  } catch (_) {}
  return { loaded, unloaded };
}

function analyzeAdvancedMedia(hostElement) {
  const vpHeight = window.innerHeight || document.documentElement.clientHeight || 800;
  const nonLazyOffscreen = [];
  const lazyHighPriorityConflicts = [];
  const svgEmbeddedBitmaps = [];

  try {
    const imgs = document.querySelectorAll('img');
    imgs.forEach(img => {
      if (hostElement && hostElement.contains(img)) return;
      const loading = (img.getAttribute('loading') || '').toLowerCase();
      const fp = (img.getAttribute('fetchpriority') || '').toLowerCase();
      const rect = img.getBoundingClientRect();
      if (rect.width < 30 && rect.height < 30) return;

      const src = (img.currentSrc || img.src || img.getAttribute('src') || '').slice(0, 110);
      const selector = getSelectorLabel(img);

      if (loading === 'lazy' && fp === 'high') {
        lazyHighPriorityConflicts.push({ selector, src });
      }
      if (rect.top > vpHeight * 1.15 && loading !== 'lazy') {
        nonLazyOffscreen.push({ selector, src, top: Math.round(rect.top) });
      }
    });

    const svgs = document.querySelectorAll('svg');
    svgs.forEach(svg => {
      if (hostElement && hostElement.contains(svg)) return;
      const embedded = svg.querySelector('image[href^="data:image/"], image[xlink\\:href^="data:image/"]');
      if (embedded) {
        svgEmbeddedBitmaps.push({ selector: getSelectorLabel(svg) });
      }
    });
  } catch (_) {}

  return { nonLazyOffscreen, lazyHighPriorityConflicts, svgEmbeddedBitmaps };
}

function analyzePartiesBreakdown() {
  const resources = performance.getEntriesByType('resource') || [];
  const pageOrigin = window.location.origin;
  const baseHost = window.location.hostname.replace(/^www\./i, '');
  const domainsMap = new Map();
  let firstPartyCount = 0;
  let thirdPartyCount = 0;
  let totalTransferBytes = 0;
  let taoHiddenCount = 0;

  resources.forEach(r => {
    const url = r.name || '';
    if (!url.startsWith('http')) return;
    let hostname = '';
    let origin = '';
    try {
      const u = new URL(url);
      hostname = u.hostname;
      origin = u.origin;
    } catch (_) {
      return;
    }

    const cleanTargetHost = hostname.replace(/^www\./i, '');
    const isFirstParty = origin === pageOrigin || cleanTargetHost === baseHost || cleanTargetHost.endsWith('.' + baseHost);
    if (isFirstParty) firstPartyCount++;
    else thirdPartyCount++;

    const bytes = r.transferSize || r.encodedBodySize || 0;
    const isTaoHidden = bytes === 0 && !isFirstParty;
    if (isTaoHidden) taoHiddenCount++;
    totalTransferBytes += bytes;

    const current = domainsMap.get(hostname) || {
      hostname,
      isFirstParty,
      count: 0,
      bytes: 0,
      taoHidden: 0,
      maxDuration: 0
    };
    current.count++;
    current.bytes += bytes;
    if (isTaoHidden) current.taoHidden++;
    current.maxDuration = Math.max(current.maxDuration, Math.round(r.duration || 0));
    domainsMap.set(hostname, current);
  });

  const topThirdParties = Array.from(domainsMap.values())
    .filter(d => !d.isFirstParty)
    .sort((a, b) => b.count - a.count || b.bytes - a.bytes)
    .slice(0, 8);

  return {
    firstPartyCount,
    thirdPartyCount,
    totalTransferBytes,
    taoHiddenCount,
    topThirdParties
  };
}

export async function analyzeWebPerfLab(state, hostElement) {
  const [loafData] = await Promise.all([readBufferedLoafOnDemand(80)]);
  const lcpBreakdown = analyzeLcpBreakdown(state);
  const clsAttribution = {
    score: state.vitals?.cls || 0,
    shifts: (state.vitals?.clsShifts || []).slice().sort((a, b) => b.value - a.value).slice(0, 6)
  };
  const resourceHints = analyzeResourceHints();
  const fontsAudit = analyzeFontsUsage();
  const mediaAudit = analyzeAdvancedMedia(hostElement);
  const partiesBreakdown = analyzePartiesBreakdown();

  const slowLoafs = (loafData.entries || [])
    .filter(e => e.duration >= 50)
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 6);

  return {
    lcpBreakdown,
    clsAttribution,
    resourceHints,
    fontsAudit,
    mediaAudit,
    partiesBreakdown,
    loaf: {
      supported: loafData.supported,
      totalBuffered: (loafData.entries || []).length,
      slowLoafs
    }
  };
}

export function renderWebPerfLabHtml(lab, lang = 'pt-BR') {
  const isEn = lang === 'en';
  if (!lab) {
    return `<div style="padding:12px; color:var(--text-muted); font-size:14px;">${isEn ? 'Collecting advanced WebPerf Lab diagnostics...' : 'Coletando diagnósticos avançados do WebPerf Lab...'}</div>`;
  }

  const { lcpBreakdown: lcp, clsAttribution: cls, resourceHints: hints, fontsAudit: fonts, mediaAudit: media, partiesBreakdown: parties, loaf } = lab;

  const lcpSectionHtml = !lcp.available
    ? `<div style="color:var(--text-muted); font-size:14px;">${isEn ? 'LCP not yet finalized on this navigation.' : 'LCP ainda não consolidado nesta navegação.'}</div>`
    : `
      <div style="font-size:14px; display:flex; flex-direction:column; gap:6px;">
        <div>
          <strong>${isEn ? 'LCP Element:' : 'Elemento LCP:'}</strong> <code>${escapeHtml(lcp.element)}</code>
          ${lcp.fetchPriority && lcp.fetchPriority !== 'auto' ? ` · <code>fetchpriority="${escapeHtml(lcp.fetchPriority)}"</code>` : ''}
          · <strong>Total: ${(lcp.totalMs / 1000).toFixed(2)}s</strong>
        </div>
        ${lcp.url ? `<div style="font-size:13px; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${isEn ? 'Resource:' : 'Recurso:'} <code>${escapeHtml(lcp.url)}</code></div>` : ''}
        ${lcp.taoRestricted ? `
          <div style="background:rgba(245,158,11,0.1); border-left:3px solid var(--warn); padding:6px 10px; border-radius:0 6px 6px 0; font-size:13px; color:var(--warn);">
            ⚠️ <strong>${isEn ? 'Restricted by Timing-Allow-Origin (TAO):' : 'Restrito por Timing-Allow-Origin (TAO):'}</strong> ${isEn ? 'The LCP image CDN does not send <code>Timing-Allow-Origin</code>, so exact <em>Load Delay</em> and <em>Load Duration</em> are hidden by the browser.' : 'O servidor CDN da imagem LCP não envia <code>Timing-Allow-Origin</code>, por isso <em>Load Delay</em> e <em>Load Duration</em> exatos não são expostos pelo navegador.'}<br>
            TTFB: <strong>${lcp.ttfbMs}ms</strong> · ${isEn ? 'Post-TTFB (Network + Render):' : 'Pós-TTFB (Rede + Render):'} <strong>${lcp.postTtfbMs}ms</strong>
          </div>
        ` : `
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(120px, 1fr)); gap:6px; margin-top:4px;">
            <div style="background:var(--chip); padding:6px 8px; border-radius:6px; text-align:center;">
              <div style="font-size:12px; color:var(--text-muted);">1. TTFB</div>
              <div style="font-weight:700;">${lcp.ttfbMs}ms</div>
            </div>
            <div style="background:var(--chip); padding:6px 8px; border-radius:6px; text-align:center;">
              <div style="font-size:12px; color:var(--text-muted);">2. Load Delay</div>
              <div style="font-weight:700;">${lcp.loadDelayMs}ms</div>
            </div>
            <div style="background:var(--chip); padding:6px 8px; border-radius:6px; text-align:center;">
              <div style="font-size:12px; color:var(--text-muted);">3. Load Time</div>
              <div style="font-weight:700;">${lcp.loadDurationMs}ms</div>
            </div>
            <div style="background:var(--chip); padding:6px 8px; border-radius:6px; text-align:center;">
              <div style="font-size:12px; color:var(--text-muted);">4. Render Delay</div>
              <div style="font-weight:700;">${lcp.renderDelayMs}ms</div>
            </div>
          </div>
        `}
      </div>
    `;

  const clsSectionHtml = cls.shifts.length === 0
    ? `<div style="color:var(--good); font-size:14px;">✓ ${isEn ? 'No significant layout shifts recorded in Session Windows.' : 'Nenhum layout shift relevante registrado nas Session Windows.'}</div>`
    : `
      <div style="display:flex; flex-direction:column; gap:4px; font-size:13px;">
        ${cls.shifts.map(sh => `
          <div style="background:var(--chip); padding:6px 8px; border-radius:6px; display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <span>
              <strong>Shift +${sh.value}</strong> (${sh.startTime}ms) —
              ${sh.sources.length > 0 ? sh.sources.map(s => `<code>${escapeHtml(s.selector)}</code> (${s.prevY}→${s.currY}px)`).join(', ') : (isEn ? 'No exposed node' : 'Sem nó exposto')}
            </span>
          </div>
        `).join('')}
      </div>
    `;

  const detailItems = [
    ...hints.orphanPreloads.slice(0, 5).map(p => `${isEn ? 'Orphan preload' : 'Preload órfão'} (${p.as}): ${p.href.split('/').pop().split('?')[0] || p.href}`),
    ...hints.preloadAsyncDeferAntiPatterns.slice(0, 5).map(p => `Preload + async/defer: ${p.href.split('/').pop().split('?')[0] || p.href}`),
    ...hints.fontPreloadsMissingCrossorigin.slice(0, 5).map(p => `${isEn ? 'Font preload missing crossorigin' : 'Preload fonte sem crossorigin'}: ${p.href.split('/').pop().split('?')[0] || p.href}`),
    ...fonts.unloaded.slice(0, 4).map(f => `${isEn ? 'Unloaded font' : 'Fonte unloaded'}: ${f.family} (${f.weight})`),
    ...media.nonLazyOffscreen.slice(0, 5).map(m => `${isEn ? 'Offscreen without lazy' : 'Offscreen sem lazy'} (@${m.top}px): ${m.selector}`)
  ];

  const hintsIssuesHtml = `
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:10px; font-size:14px;">
      <div>
        <strong>Resource Hints &amp; Speculation:</strong>
        <ul style="margin:4px 0 0 16px; line-height:1.45; font-size:13px;">
          <li>Preloads: <strong>${hints.preloadTotal}</strong> ${hints.orphanPreloads.length > 0 ? `<span style="color:var(--warn);">(${hints.orphanPreloads.length} ${isEn ? 'orphan/unused' : 'órfão/não consumido'})</span>` : `<span style="color:var(--good);">(${isEn ? 'all consumed' : 'todos consumidos'})</span>`}</li>
          <li>Preconnects: <strong>${hints.preconnectTotal}</strong> ${hints.excessivePreconnects ? `<span style="color:var(--warn);">(${isEn ? 'excessive' : 'excesso'} &gt; 4)</span>` : '<span style="color:var(--good);">(OK)</span>'}</li>
          <li>${isEn ? 'Preload on async/defer scripts:' : 'Preload em scripts async/defer:'} ${hints.preloadAsyncDeferAntiPatterns.length > 0 ? `<span style="color:var(--danger);">${hints.preloadAsyncDeferAntiPatterns.length} anti-pattern(s)</span>` : '<span style="color:var(--good);">0</span>'}</li>
          <li>${isEn ? 'Font preload missing crossorigin:' : 'Preload fonte sem crossorigin:'} ${hints.fontPreloadsMissingCrossorigin.length > 0 ? `<span style="color:var(--danger);">${hints.fontPreloadsMissingCrossorigin.length} (${isEn ? '2x download risk' : 'risco de 2x download'})</span>` : '<span style="color:var(--good);">0</span>'}</li>
          <li>Speculation Rules: <strong>${hints.speculationCount}</strong> ${isEn ? 'valid block(s)' : 'bloco(s) válido(s)'}</li>
        </ul>
      </div>
      <div>
        <strong>${isEn ? 'Fonts &amp; Advanced Media:' : 'Fontes &amp; Mídia Avançada:'}</strong>
        <ul style="margin:4px 0 0 16px; line-height:1.45; font-size:13px;">
          <li><code>document.fonts</code>: <strong>${fonts.loaded.length}</strong> ${isEn ? 'loaded' : 'carregada(s)'} · <strong>${fonts.unloaded.length}</strong> ${isEn ? 'declared unused' : 'declarada(s) não usada(s)'}</li>
          <li>${isEn ? 'Conflict' : 'Conflito'} <code>lazy</code> + <code>fetchpriority="high"</code>: ${media.lazyHighPriorityConflicts.length > 0 ? `<span style="color:var(--danger);">${media.lazyHighPriorityConflicts.length}</span>` : '<span style="color:var(--good);">0</span>'}</li>
          <li>${isEn ? 'Offscreen images without' : 'Imagens fora da dobra sem'} <code>loading="lazy"</code>: <strong>${media.nonLazyOffscreen.length}</strong></li>
          <li>${isEn ? 'SVG with embedded bitmap:' : 'SVG com bitmap embutido:'} ${media.svgEmbeddedBitmaps.length > 0 ? `<span style="color:var(--warn);">${media.svgEmbeddedBitmaps.length}</span>` : '<span style="color:var(--good);">0</span>'}</li>
        </ul>
      </div>
    </div>
    ${detailItems.length > 0 ? `
      <details style="margin-top:8px; font-size:13px;">
        <summary style="cursor:pointer; color:var(--accent); font-weight:600;">${isEn ? 'View detected examples' : 'Ver exemplos detectados'} (${detailItems.length})</summary>
        <ul style="margin:6px 0 0 16px; line-height:1.45; color:var(--text-2);">
          ${detailItems.map(item => `<li><code>${escapeHtml(item)}</code></li>`).join('')}
        </ul>
      </details>
    ` : ''}
  `;

  const partiesSectionHtml = `
    <div style="font-size:14px; display:flex; flex-direction:column; gap:8px;">
      <div style="display:flex; gap:14px; flex-wrap:wrap;">
        <span>1st-Party: <strong>${parties.firstPartyCount} req(s)</strong></span>
        <span>3rd-Party: <strong>${parties.thirdPartyCount} req(s)</strong></span>
        <span>${isEn ? 'Measured transfer:' : 'Transferência medida:'} <strong>${formatBytes(parties.totalTransferBytes)}</strong>${parties.taoHiddenCount > 0 ? ` <span style="color:var(--warn); font-size:13px;">(${parties.taoHiddenCount} ${isEn ? '3rd-party asset(s) without TAO/CORS = 0 B' : 'recurso(s) 3rd-party sem TAO/CORS = 0 B'})</span>` : ''}</span>
      </div>
      ${parties.topThirdParties.length > 0 ? `
        <div style="max-height:140px; overflow-y:auto;">
          <table class="audit-table" style="font-size:13px;">
            <thead>
              <tr>
                <th>${isEn ? 'Third-Party Domain' : 'Domínio Terceiro'}</th>
                <th>Requests</th>
                <th>${isEn ? 'Measured Bytes' : 'Bytes Medidos'}</th>
                <th>${isEn ? 'Max Duration' : 'Maior Duração'}</th>
              </tr>
            </thead>
            <tbody>
              ${parties.topThirdParties.map(d => `
                <tr>
                  <td><code>${escapeHtml(d.hostname)}</code></td>
                  <td>${d.count}</td>
                  <td>${d.bytes > 0 ? formatBytes(d.bytes) : `<span style="color:var(--warn);">${isEn ? 'Restricted (TAO)' : 'Restrito (TAO)'}</span>`}</td>
                  <td>${d.maxDuration}ms</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `<div style="color:var(--good); font-size:13px;">✓ ${isEn ? 'No third-party domain detected in Resource Timing.' : 'Nenhum domínio terceiro detectado no Resource Timing.'}</div>`}
      <div style="border-top:1px solid rgba(255,255,255,0.06); padding-top:8px;">
        <strong>${isEn ? 'Long Animation Frames (Load Buffer):' : 'Long Animation Frames (Buffer do Carregamento):'}</strong>
        ${!loaf.supported
          ? `<span style="color:var(--text-muted); font-size:13px;">${isEn ? 'LoAF API not supported in this browser.' : 'API LoAF não suportada neste navegador.'}</span>`
          : (loaf.slowLoafs.length === 0
              ? `<span style="color:var(--good); font-size:13px;">✓ ${isEn ? `No LoAF ≥ 50ms in buffer (${loaf.totalBuffered} frame(s) inspected).` : `Nenhum LoAF &ge; 50ms no buffer (${loaf.totalBuffered} frame(s) inspecionado(s)).`}</span>`
              : `<div style="margin-top:4px; display:flex; flex-direction:column; gap:4px; font-size:13px;">
                  ${loaf.slowLoafs.map(lf => {
                    const topScript = lf.scripts[0];
                    return `
                      <div style="background:var(--chip); padding:5px 8px; border-radius:6px;">
                        <strong>${lf.duration}ms</strong> (blocking: ${lf.blockingDuration}ms @ ${lf.startTime}ms)
                        ${topScript ? ` — Script: <code>${escapeHtml(topScript.fileName)}</code> (${topScript.duration}ms)` : ''}
                      </div>
                    `;
                  }).join('')}
                 </div>`)}
      </div>
    </div>
  `;

  return `
    <div style="margin-top:16px; border-top:2px dashed var(--border); padding-top:14px;">
      <div style="background:var(--chip); border:1px solid var(--border); border-radius:8px; padding:10px 14px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div>
          <strong style="font-size:15px;">🔬 ${isEn ? 'WebPerf Lab (Advanced Mode)' : 'WebPerf Lab (Modo Avançado)'}</strong>
          <div style="font-size:13px; color:var(--text-muted); margin-top:2px;">
            ${isEn
              ? 'Deep metrics inspired by the open-source <strong>WebPerf Snippets</strong> project (Joan León &amp; WebPerf team — MIT License).'
              : 'Métricas aprofundadas inspiradas no projeto open-source <strong>WebPerf Snippets</strong> (Joan León &amp; time WebPerf — Licença MIT).'}
          </div>
        </div>
        <a href="https://github.com/nucliweb/webperf-snippets" target="_blank" rel="noopener" class="action-btn action-btn-secondary" style="text-decoration:none; font-size:13px; padding:5px 10px;">
          GitHub: nucliweb/webperf-snippets ↗
        </a>
      </div>

      <div class="audit-card" style="margin-bottom:12px;">
        <div class="audit-card-title">
          <span>1. ${isEn ? 'LCP Subparts &amp; CLS Culprits' : 'LCP Subparts &amp; Causadores de CLS'}</span>
          <span class="audit-counter counter-good">Ref: WebPerf Snippets (MIT)</span>
        </div>
        <div class="audit-card-value" style="display:flex; flex-direction:column; gap:10px;">
          ${lcpSectionHtml}
          <div style="border-top:1px solid rgba(255,255,255,0.06); padding-top:8px;">
            <strong style="display:block; margin-bottom:4px; font-size:14px;">${isEn ? 'CLS Culprit Elements (Session Windows):' : 'Elementos Causadores de CLS (Session Windows):'}</strong>
            ${clsSectionHtml}
          </div>
        </div>
      </div>

      <div class="audit-card" style="margin-bottom:12px;">
        <div class="audit-card-title">
          <span>2. ${isEn ? 'Resource Hints, Fonts (document.fonts) &amp; Media' : 'Resource Hints, Fontes (document.fonts) &amp; Mídia'}</span>
          <span class="audit-counter ${hints.issuesCount > 0 ? 'counter-warn' : 'counter-good'}">${hints.issuesCount} ${isEn ? 'hint warning(s)' : 'alerta(s) de hints'}</span>
        </div>
        <div class="audit-card-value">${hintsIssuesHtml}</div>
      </div>

      <div class="audit-card">
        <div class="audit-card-title">
          <span>3. ${isEn ? '1st vs 3rd-Party Attribution &amp; Load LoAF' : 'Atribuição 1st vs 3rd-Party &amp; LoAF no Carregamento'}</span>
          <span class="audit-counter ${parties.thirdPartyCount > 15 ? 'counter-warn' : 'counter-good'}">${parties.thirdPartyCount} ${isEn ? '3rd-party req(s)' : 'req(s) terceiros'}</span>
        </div>
        <div class="audit-card-value">${partiesSectionHtml}</div>
      </div>
    </div>
  `;
}
