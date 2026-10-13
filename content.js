// SEO Subtitles v2.4 - Content Script
// Real-time, ultra-lightweight SEO Subtitle HUD & Full Audit Engine
// Modularized for minimal permanent memory footprint.

(function () {
  'use strict';

  // Guard: Only run in the top-level window (never in ad iframes or embedded sub-frames)
  if (window.top !== window.self) return;
  if (!['http:', 'https:'].includes(window.location.protocol)) return;

  // Prevent multiple injections
  if (window.__SEO_SUBTITLES_INITIALIZED__) return;
  window.__SEO_SUBTITLES_INITIALIZED__ = true;

  // Default User Preferences v2.4
  const DEFAULT_SETTINGS = {
    visible: true,
    showAppsBar: false,        // Only loaded/rendered when enabled by user
    isBarUnfolded: false,      // Controlado pela seta de desdobrar (▾ / ▴)
    position: 'bottom-center', // 'bottom-center', 'bottom-bar', 'top-bar', 'floating-pill'
    fontSize: 'medium',        // 'small', 'medium', 'large'
    theme: 'cinema',           // 'cinema', 'matrix-dark', 'oled', 'frosted'
    excludedUrls: ['google.com', 'facebook.com', 'instagram.com', 'linkedin.com', 'twitter.com', 'x.com'],
    chips: {
      status: true,
      ttfb: true,
      vitals: true,
      title: true,
      desc: true,
      canonical: true,
      robots: true,
      robotsTxt: true,
      headings: true,          // v2.0
      sitemap: true,           // v2.0
      schema: true,
      htmlSize: true,
      heavyAssets: true,
      variants: true
    }
  };

  let currentSettings = { ...DEFAULT_SETTINGS };

  // SEO State v2.4
  const state = {
    url: window.location.href,
    status: 200,
    hasRedirect: false,
    redirectCount: 0,
    redirectDuration: 0,
    title: '',
    titleLength: 0,
    titleStatus: 'good',
    description: '',
    descriptionLength: 0,
    descriptionStatus: 'good',
    canonical: '',
    canonicalStatus: 'good',
    canonicalText: '',
    viewport: '',
    viewportStatus: 'good',
    robots: '',
    robotsStatus: 'good',
    charset: '',
    h1List: [],
    h1Status: 'good',
    schemas: [],
    rawSchemas: [],
    htmlBytes: 0,
    htmlFormatted: '0 KB',
    heavyAssets: {
      images: [], // > 100 KB
      js: [],     // > 850 KB
      css: [],    // > 250 KB
      fonts: []   // > 100 KB
    },
    totalHeavyCount: 0,
    vitals: {
      ttfb: null,
      fcp: null,
      lcp: null,
      cls: 0,
      inp: null,
      worstInp: null,
      interactions: []
    },
    variants: [],
    variantsLoading: true,
    // Robots.txt v2.2
    robotsTxt: {
      loading: true,
      isBlocked: false,
      exists: true,
      status: null,
      matchedRule: null,
      pattern: null,
      reason: 'Verificando robots.txt...',
      robotsUrl: ''
    },
    // v2.0 Features
    googleAlerts: {
      incidentState: null,
      feedState: null
    },
    headingsAnalysis: null,
    linksAnalysis: null,
    sitemapResult: null,
    sitemapLoading: true,
    iframesCount: 0,
    iframesList: [],
    isModalOpen: false,
    isMinimized: false
  };

  // Shadow DOM Root
  let hostElement = null;
  let shadowRoot = null;
  let hudContainer = null;
  let modalOverlay = null;

  // Safe Extension Context Guard & Memory Leak Terminator
  function isContextValid() {
    try {
      const valid = typeof chrome !== 'undefined' && Boolean(chrome.runtime && chrome.runtime.id);
      if (!valid && typeof cleanupObserversAndTimers === 'function') {
        cleanupObserversAndTimers();
      }
      return valid;
    } catch (e) {
      if (typeof cleanupObserversAndTimers === 'function') {
        cleanupObserversAndTimers();
      }
      return false;
    }
  }

  // Deep DOM & Shadow DOM piercing tree walker
  function deepQuerySelectorAll(selector, root = document) {
    const results = [];
    function walk(node) {
      if (!node) return;
      if (node.id === 'seo-subtitles-root' || (node.classList && node.classList.contains('seo-hud-host'))) return;

      if (node.matches && node.matches(selector)) {
        results.push(node);
      }

      if (node.shadowRoot) {
        walk(node.shadowRoot);
      }

      let child = node.firstElementChild;
      while (child) {
        walk(child);
        child = child.nextElementSibling;
      }
    }

    if (root.nodeType === 9) { // Document
      walk(root.documentElement);
    } else {
      walk(root);
    }
    return results;
  }

  // Module loaders
  const getModuleUrl = (filename) => {
    if (!isContextValid()) return '';
    try {
      return chrome.runtime.getURL(`modules/${filename}`);
    } catch (e) {
      return '';
    }
  };

  function isCurrentUrlExcluded() {
    const host = window.location.hostname.toLowerCase();
    const list = currentSettings.excludedUrls || [];
    return list.some((pattern) => {
      const p = pattern.trim().toLowerCase();
      if (!p) return false;
      return host === p || host.endsWith('.' + p) || host.includes(p);
    });
  }

  function analyzeNavigationRedirects() {
    const navEntries = performance.getEntriesByType('navigation');
    const navEntry = navEntries && navEntries[0];
    if (navEntry) {
      state.redirectCount = navEntry.redirectCount || 0;
      state.redirectDuration = (navEntry.redirectEnd > navEntry.redirectStart)
        ? Math.round(navEntry.redirectEnd - navEntry.redirectStart)
        : 0;
      state.hasRedirect = state.redirectCount > 0;
    }
  }

  // ---------------------------------------------------------------------------
  // 1. DATA EXTRACTION ENGINES (CORE ULTRA-LEVE)
  // ---------------------------------------------------------------------------

  function analyzeMetatags() {
    analyzeNavigationRedirects();
    // Title
    state.title = document.title ? document.title.trim() : '';
    state.titleLength = state.title.length;
    if (state.titleLength === 0) {
      state.titleStatus = 'danger';
    } else if (state.titleLength < 30 || state.titleLength > 65) {
      state.titleStatus = 'warn';
    } else {
      state.titleStatus = 'good';
    }

    // Description
    const descMeta = document.querySelector('meta[name="description" i]') || 
                     document.querySelector('meta[property="og:description" i]');
    state.description = descMeta ? (descMeta.getAttribute('content') || '').trim() : '';
    state.descriptionLength = state.description.length;
    if (state.descriptionLength === 0) {
      state.descriptionStatus = 'warn';
    } else if (state.descriptionLength < 100 || state.descriptionLength > 165) {
      state.descriptionStatus = 'warn';
    } else {
      state.descriptionStatus = 'good';
    }

    // Canonical
    const canonicalLink = document.querySelector('link[rel="canonical" i]');
    state.canonical = canonicalLink ? (canonicalLink.getAttribute('href') || '').trim() : '';
    if (!state.canonical) {
      state.canonicalStatus = 'warn';
      state.canonicalText = 'Ausente';
    } else {
      try {
        const canonicalUrl = new URL(state.canonical, window.location.href).href;
        if (canonicalUrl === window.location.href) {
          state.canonicalStatus = 'good';
          state.canonicalText = 'Auto-referencial (OK)';
        } else {
          state.canonicalStatus = 'warn';
          state.canonicalText = 'Aponta para outra URL';
        }
      } catch (e) {
        state.canonicalStatus = 'danger';
        state.canonicalText = 'URL Canônica Inválida';
      }
    }

    // Viewport
    const vpMeta = document.querySelector('meta[name="viewport" i]');
    state.viewport = vpMeta ? (vpMeta.getAttribute('content') || '').trim() : '';
    state.viewportStatus = state.viewport.includes('width=device-width') ? 'good' : 'warn';

    // Meta Robots
    const robotsMeta = document.querySelector('meta[name="robots" i]') || 
                       document.querySelector('meta[name="googlebot" i]');
    state.robots = robotsMeta ? (robotsMeta.getAttribute('content') || '').trim() : 'index, follow (default)';
    const isNoIndex = state.robots.toLowerCase().includes('noindex');
    state.robotsStatus = isNoIndex ? 'danger' : 'good';

    // Charset
    state.charset = document.characterSet || 
                    document.querySelector('meta[charset]')?.getAttribute('charset') || 'UTF-8';

    // Fast H1 count (pierces Shadow DOM and Web Components)
    const h1Elements = deepQuerySelectorAll('h1');
    state.h1List = h1Elements.map(el => (el.textContent || '').trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (state.h1List.length === 0) {
      state.h1Status = 'danger';
    } else if (state.h1List.length > 1) {
      state.h1Status = 'warn';
    } else {
      state.h1Status = 'good';
    }
  }

  function analyzeStructuredData() {
    const schemasFound = new Set();
    const rawList = [];

    // JSON-LD (pierces Shadow DOM roots)
    const jsonLdScripts = deepQuerySelectorAll('script[type="application/ld+json"]');
    jsonLdScripts.forEach((script) => {
      try {
        const text = script.textContent.trim();
        if (!text) return;
        const data = JSON.parse(text);
        rawList.push(data);

        function extractType(item) {
          if (!item || typeof item !== 'object') return;
          if (item['@type']) {
            if (Array.isArray(item['@type'])) {
              item['@type'].forEach(t => schemasFound.add(String(t)));
            } else {
              schemasFound.add(String(item['@type']));
            }
          }
          if (Array.isArray(item['@graph'])) {
            item['@graph'].forEach(extractType);
          }
          for (const key of Object.keys(item)) {
            if (item[key] && typeof item[key] === 'object' && !['@context'].includes(key)) {
              if (Array.isArray(item[key])) {
                item[key].forEach(extractType);
              } else {
                extractType(item[key]);
              }
            }
          }
        }

        if (Array.isArray(data)) {
          data.forEach(extractType);
        } else {
          extractType(data);
        }
      } catch (e) {
        schemasFound.add('JSON-LD (Erro de Sintaxe)');
      }
    });

    // Microdata (pierces Shadow DOM)
    const microdataElements = deepQuerySelectorAll('[itemtype]');
    microdataElements.forEach((el) => {
      const typeUrl = el.getAttribute('itemtype') || '';
      const typeName = typeUrl.split('/').pop().replace('#', '');
      if (typeName) schemasFound.add(typeName);
    });

    state.schemas = Array.from(schemasFound);
    state.rawSchemas = rawList;
  }

  function formatBytes(bytes) {
    if (!bytes || isNaN(bytes) || bytes <= 0) return '0 KB';
    if (bytes < 1024) return bytes + ' B';
    const kb = bytes / 1024;
    if (kb < 1024) return kb.toFixed(1) + ' KB';
    const mb = kb / 1024;
    return mb.toFixed(2) + ' MB';
  }

  function analyzeResources() {
    // HTML Size
    const navEntries = performance.getEntriesByType('navigation');
    const navEntry = navEntries && navEntries[0];
    if (navEntry && navEntry.encodedBodySize > 0) {
      state.htmlBytes = navEntry.encodedBodySize;
    } else if (navEntry && navEntry.decodedBodySize > 0) {
      state.htmlBytes = navEntry.decodedBodySize;
    } else {
      state.htmlBytes = document.documentElement.outerHTML.length;
    }
    state.htmlFormatted = formatBytes(state.htmlBytes);

    // Iframes Audit (SEO Impact: Googlebot treats iframes separately)
    const iframeElements = deepQuerySelectorAll('iframe');
    state.iframesCount = iframeElements.length;
    state.iframesList = iframeElements.map(f => ({
      src: f.getAttribute('src') || f.src || '',
      title: f.getAttribute('title') || f.getAttribute('aria-label') || '',
      loading: f.getAttribute('loading') || 'eager'
    }));

    // Heavy Resources Audit
    // Limits: Images > 100 KB, JS > 850 KB, CSS > 250 KB, Fonts > 100 KB
    const LIMITS = {
      image: 100 * 1024,
      js: 850 * 1024,
      css: 250 * 1024,
      font: 100 * 1024
    };

    const resources = performance.getEntriesByType('resource');
    const images = [];
    const js = [];
    const css = [];
    const fonts = [];

    resources.forEach((res) => {
      const size = res.transferSize || res.decodedBodySize || res.encodedBodySize || 0;
      if (size <= 0) return;

      const url = res.name;
      const lowerUrl = url.toLowerCase();
      const initiator = res.initiatorType || '';

      let fileName = 'resource';
      try {
        const u = new URL(url);
        fileName = u.pathname.split('/').filter(Boolean).pop() || u.hostname;
      } catch (e) {
        fileName = url.slice(-30);
      }

      if (initiator === 'img' || initiator === 'image' || /\.(png|jpe?g|webp|avif|gif|svg)(\?.*)?$/i.test(lowerUrl)) {
        if (size > LIMITS.image) images.push({ url, fileName, size, formatted: formatBytes(size) });
      } else if (initiator === 'script' || /\.m?js(\?.*)?$/i.test(lowerUrl)) {
        if (size > LIMITS.js) js.push({ url, fileName, size, formatted: formatBytes(size) });
      } else if (initiator === 'css' || initiator === 'link' || /\.css(\?.*)?$/i.test(lowerUrl)) {
        if (size > LIMITS.css) css.push({ url, fileName, size, formatted: formatBytes(size) });
      } else if (initiator === 'font' || /\.(woff2?|ttf|otf|eot)(\?.*)?$/i.test(lowerUrl)) {
        if (size > LIMITS.font) fonts.push({ url, fileName, size, formatted: formatBytes(size) });
      }
    });

    state.heavyAssets.images = images.sort((a, b) => b.size - a.size);
    state.heavyAssets.js = js.sort((a, b) => b.size - a.size);
    state.heavyAssets.css = css.sort((a, b) => b.size - a.size);
    state.heavyAssets.fonts = fonts.sort((a, b) => b.size - a.size);
    state.totalHeavyCount = images.length + js.length + css.length + fonts.length;
  }

  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // 2. CORE WEB VITALS & INP INTERACTION ENGINE (LEAK-FREE, ASYNC)
  // ---------------------------------------------------------------------------

  let activePerfObservers = [];
  let lastUserTargetInfo = null;

  function recordUserTarget(e) {
    try {
      const el = e.target;
      if (!el || !(el instanceof Element)) return;
      // Desconsidera cliques na propria legenda da extensao
      if (hostElement && (hostElement === el || hostElement.contains(el))) return;

      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : '';
      const classes = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
        : '';
      const rawText = (el.innerText || el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
      const text = rawText.replace(/\s+/g, ' ').slice(0, 60);

      lastUserTargetInfo = {
        element: el,
        tag: tag,
        id: id,
        classes: classes,
        text: text,
        selector: getCssSelectorPath(el),
        time: performance.now()
      };
    } catch (err) {}
  }

  try {
    window.addEventListener('pointerdown', recordUserTarget, { capture: true, passive: true });
    window.addEventListener('keydown', recordUserTarget, { capture: true, passive: true });
  } catch (e) {}

  function getCssSelectorPath(el) {
    if (!el || !(el instanceof Element)) return 'desconhecido';
    if (el.id) return `#${el.id}`;
    const parts = [];
    let curr = el;
    while (curr && curr.nodeType === Node.ELEMENT_NODE && curr !== document.body && curr !== document.documentElement && parts.length < 4) {
      let part = curr.tagName.toLowerCase();
      if (curr.id) {
        part += `#${curr.id}`;
        parts.unshift(part);
        break;
      }
      if (curr.className && typeof curr.className === 'string') {
        const firstCls = curr.className.trim().split(/\s+/)[0];
        if (firstCls) part += `.${firstCls}`;
      }
      parts.unshift(part);
      curr = curr.parentElement;
    }
    return parts.length ? parts.join(' > ') : el.tagName.toLowerCase();
  }

  function setupPerformanceObservers() {
    // Teardown any existing observers to prevent accumulation & memory leaks
    if (activePerfObservers && activePerfObservers.length > 0) {
      activePerfObservers.forEach((obs) => {
        try { obs.disconnect(); } catch (e) {}
      });
      activePerfObservers = [];
    }

    const navEntries = performance.getEntriesByType('navigation');
    if (navEntries && navEntries[0]) {
      const entry = navEntries[0];
      const ttfb = entry.responseStart - entry.requestStart > 0 
        ? entry.responseStart - entry.requestStart 
        : entry.responseStart;
      state.vitals.ttfb = Math.round(ttfb);
    }

    const paintEntries = performance.getEntriesByType('paint');
    const fcpEntry = paintEntries.find(p => p.name === 'first-contentful-paint');
    if (fcpEntry) {
      state.vitals.fcp = Math.round(fcpEntry.startTime);
    } else {
      try {
        const fcpObs = new PerformanceObserver((entryList, observer) => {
          for (const entry of entryList.getEntries()) {
            if (entry.name === 'first-contentful-paint') {
              state.vitals.fcp = Math.round(entry.startTime);
              observer.disconnect();
              updateHudView();
              break;
            }
          }
        });
        fcpObs.observe({ type: 'paint', buffered: true });
        activePerfObservers.push(fcpObs);
      } catch (e) {}
    }

    try {
      const lcpObs = new PerformanceObserver((entryList) => {
        const entries = entryList.getEntries();
        const lastEntry = entries[entries.length - 1];
        if (lastEntry) {
          state.vitals.lcp = Math.round(lastEntry.startTime);
          updateHudView();
        }
      });
      lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
      activePerfObservers.push(lcpObs);
    } catch (e) {}

    try {
      let clsValue = 0;
      const clsObs = new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          if (!entry.hadRecentInput) {
            clsValue += entry.value;
            state.vitals.cls = parseFloat(clsValue.toFixed(3));
          }
        }
        updateHudView();
      });
      clsObs.observe({ type: 'layout-shift', buffered: true });
      activePerfObservers.push(clsObs);
    } catch (e) {}

    // INP (Interaction to Next Paint) - Captura em tempo real a cada interacao
    try {
      const inpObs = new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          // Desconsidera interacoes disparadas dentro da propria legenda
          let targetEl = entry.target;
          if (hostElement && targetEl && (hostElement === targetEl || hostElement.contains(targetEl))) {
            continue;
          }

          const duration = Math.round(entry.duration);
          // Calculo das 3 fases do INP:
          // 1. Input Delay (Atraso de Entrada)
          const inputDelay = entry.processingStart && entry.startTime 
            ? Math.max(0, Math.round(entry.processingStart - entry.startTime)) 
            : 0;
          // 2. Processing Time (Tempo de Execucao dos Handlers JS)
          const processingTime = entry.processingEnd && entry.processingStart 
            ? Math.max(0, Math.round(entry.processingEnd - entry.processingStart)) 
            : 0;
          // 3. Presentation Delay (Atraso ate a renderizacao do proximo frame)
          const presentationDelay = entry.processingEnd 
            ? Math.max(0, Math.round(entry.startTime + entry.duration - entry.processingEnd)) 
            : Math.max(0, duration - inputDelay - processingTime);

          // Fallback para elemento capturado na fase de captura
          if (!targetEl && lastUserTargetInfo && (performance.now() - lastUserTargetInfo.time < 2500)) {
            targetEl = lastUserTargetInfo.element;
          }

          const tag = targetEl ? targetEl.tagName.toLowerCase() : (lastUserTargetInfo ? lastUserTargetInfo.tag : 'interacao');
          const id = targetEl && targetEl.id ? `#${targetEl.id}` : (lastUserTargetInfo ? lastUserTargetInfo.id : '');
          const classes = targetEl && typeof targetEl.className === 'string' && targetEl.className.trim()
            ? '.' + targetEl.className.trim().split(/\s+/).slice(0, 3).join('.')
            : (lastUserTargetInfo ? lastUserTargetInfo.classes : '');
          const rawTxt = targetEl ? (targetEl.innerText || targetEl.textContent || targetEl.getAttribute('aria-label') || targetEl.getAttribute('title') || '') : (lastUserTargetInfo ? lastUserTargetInfo.text : '');
          const textSnippet = rawTxt.replace(/\s+/g, ' ').trim().slice(0, 50);
          const selector = targetEl ? getCssSelectorPath(targetEl) : (lastUserTargetInfo ? lastUserTargetInfo.selector : `${tag}${id}${classes}`);
          const elementDescriptor = `<${tag}${id}${classes}>${textSnippet ? ` "${textSnippet}"` : ''}`;

          const statusDesc = duration <= 200 ? 'Bom (<= 200ms)' : (duration <= 500 ? 'Precisa Melhorar (200-500ms)' : 'Ruim (> 500ms)');
          const inpColor = duration <= 200 ? '#10b981' : (duration <= 500 ? '#f59e0b' : '#ef4444');

          // LOG COMPLETO NO CONSOLE DA PAGINA (DevTools)
          try {
            console.groupCollapsed(
              `%c⚡ [Maciota SEO] Interação INP: ${entry.name} (${duration}ms) - ${statusDesc}`,
              `color: ${inpColor}; font-weight: bold; font-size: 11px; padding: 2px 4px; background: rgba(0,0,0,0.06); border-radius: 3px;`
            );
            console.log('%c🎯 Elemento Clicado / Alvo:', 'font-weight: bold; color: #0284c7;', targetEl || elementDescriptor);
            console.log('%c📍 Seletor CSS:', 'color: #64748b;', selector);
            if (textSnippet) console.log('%c📝 Texto / Conteúdo:', 'color: #64748b;', textSnippet);
            console.log('%c🏷️ Tipo de Evento:', 'font-weight: bold;', entry.name);
            console.log('%c⏱️ Detalhamento dos Processos (Performance Timing):', 'font-weight: bold; color: #8b5cf6;');
            console.table([
              { 'Fase / Processo': '1. Atraso de Entrada (Input Delay)', 'Duração': `${inputDelay}ms`, 'Descrição': 'Fila até os event listeners iniciarem' },
              { 'Fase / Processo': '2. Processamento JS (Listener Duration)', 'Duração': `${processingTime}ms`, 'Descrição': 'Execução dos manipuladores JavaScript' },
              { 'Fase / Processo': '3. Atraso de Apresentação (Render Delay)', 'Duração': `${presentationDelay}ms`, 'Descrição': 'Renderização do próximo frame na tela' },
              { 'Fase / Processo': '⚡ Latência Total (INP)', 'Duração': `${duration}ms`, 'Descrição': `Classificação: ${statusDesc}` }
            ]);
            console.log('%c🔍 Objeto PerformanceEventTiming Bruto:', 'color: #94a3b8;', entry);
            console.groupEnd();
          } catch (logErr) {}

          // Atualiza o estado: INP na barra principal atualiza a cada interacao
          state.vitals.inp = duration;
          if (!state.vitals.worstInp || duration > state.vitals.worstInp) {
            state.vitals.worstInp = duration;
          }

          // Registra no historico de interacoes (ate 100 itens)
          state.vitals.interactions.push({
            id: state.vitals.interactions.length + 1,
            time: new Date().toLocaleTimeString('pt-BR', { hour12: false }),
            eventType: entry.name,
            targetSelector: selector,
            targetTag: tag,
            targetText: textSnippet,
            elementDescriptor: elementDescriptor,
            duration: duration,
            inputDelay: inputDelay,
            processingTime: processingTime,
            presentationDelay: presentationDelay,
            status: duration <= 200 ? 'Bom' : (duration <= 500 ? 'Atenção' : 'Ruim'),
            statusClass: duration <= 200 ? 'chip-good' : (duration <= 500 ? 'chip-warn' : 'chip-danger')
          });

          if (state.vitals.interactions.length > 100) {
            state.vitals.interactions.shift();
          }

          // Atualiza a barra do HUD em tempo real
          updateHudView();

          // Se o modal estiver aberto na aba de Core Web Vitals, atualiza os dados na tela
          if (state.isModalOpen && activeModalTabId === 'tab-vitals') {
            renderModalContent();
          }
        }
      });
      inpObs.observe({ type: 'event', buffered: true, durationThreshold: 16 });
      activePerfObservers.push(inpObs);
    } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // 3. BACKGROUND QUERIES (VARIANTS, GOOGLE ALERTS, SITEMAP)
  // ---------------------------------------------------------------------------

  function requestUrlVariants() {
    if (!isContextValid()) {
      state.variantsLoading = false;
      return;
    }
    try {
      chrome.runtime.sendMessage(
        { action: 'CHECK_URL_VARIANTS', url: window.location.href },
        (response) => {
          if (!isContextValid() || chrome.runtime.lastError || !response) {
            state.variantsLoading = false;
            updateHudView();
            return;
          }
          if (response && response.variants) {
            state.variants = response.variants;
            state.variantsLoading = false;
            updateHudView();
            if (state.isModalOpen) renderModalContent();
          }
        }
      );
    } catch (e) {
      state.variantsLoading = false;
    }
  }

  function fetchGoogleAlertsState() {
    if (!isContextValid()) return;
    try {
      chrome.runtime.sendMessage({ action: 'GET_GOOGLE_ALERTS_STATE' }, (response) => {
        if (!isContextValid() || chrome.runtime.lastError) return;
        if (response) {
          state.googleAlerts.incidentState = response.incidentState;
          state.googleAlerts.feedState = response.feedState;
          renderGoogleAlertsInBar();
        }
      });
    } catch (e) {}
  }

  function checkSitemap() {
    if (!isContextValid()) {
      state.sitemapLoading = false;
      return;
    }
    try {
      chrome.runtime.sendMessage({ action: 'CHECK_PAGE_SITEMAP', url: window.location.href }, (response) => {
        if (!isContextValid() || chrome.runtime.lastError) {
          state.sitemapLoading = false;
          return;
        }
        state.sitemapLoading = false;
        if (response) {
          state.sitemapResult = response;
        } else {
          state.sitemapResult = { listed: false, checkedSitemaps: [] };
        }
        updateHudView();
        if (state.isModalOpen) {
          const pane = shadowRoot.getElementById('tab-sitemap');
          if (pane) loadSitemapTabContent(pane);
        }
      });
    } catch (e) {
      state.sitemapLoading = false;
    }
  }

  function checkRobotsTxt() {
    if (!isContextValid()) {
      state.robotsTxt.loading = false;
      return;
    }
    try {
      chrome.runtime.sendMessage({ action: 'CHECK_ROBOTS_TXT', url: window.location.href }, (response) => {
        if (!isContextValid() || chrome.runtime.lastError) {
          state.robotsTxt.loading = false;
          return;
        }
        if (response) {
          state.robotsTxt = {
            loading: false,
            isBlocked: Boolean(response.isBlocked),
            exists: response.exists !== false,
            status: response.status,
            matchedRule: response.matchedRule || null,
            pattern: response.pattern || null,
            reason: response.reason || '',
            robotsUrl: response.robotsUrl || `${window.location.origin}/robots.txt`
          };
        } else {
          state.robotsTxt = {
            loading: false,
            isBlocked: false,
            exists: true,
            status: 200,
            matchedRule: null,
            pattern: null,
            reason: 'Robots.txt não reportou bloqueio.',
            robotsUrl: `${window.location.origin}/robots.txt`
          };
        }
        updateHudView();
        if (state.isModalOpen) {
          renderModalContent();
        }
      });
    } catch (e) {
      state.robotsTxt = {
        loading: false,
        isBlocked: false,
        exists: false,
        status: 0,
        matchedRule: null,
        pattern: null,
        reason: 'Falha ao verificar robots.txt.',
        robotsUrl: ''
      };
    }
  }

  // ---------------------------------------------------------------------------
  // 3.5 SPA & HYDRATION ARCHITECTURE (NEXT.JS, NUXT, REACT, ANGULAR, STREAMING SSR)
  // ---------------------------------------------------------------------------

  let lastTrackedUrl = window.location.href;
  let hydrationDebounceTimer = null;
  let domMutationObserver = null;
  let spaPollerInterval = null;

  function cleanupObserversAndTimers() {
    if (domMutationObserver) {
      try { domMutationObserver.disconnect(); } catch (e) {}
      domMutationObserver = null;
    }
    if (activePerfObservers && activePerfObservers.length > 0) {
      activePerfObservers.forEach((obs) => {
        try { obs.disconnect(); } catch (e) {}
      });
      activePerfObservers = [];
    }
    if (spaPollerInterval) {
      clearInterval(spaPollerInterval);
      spaPollerInterval = null;
    }
    if (hydrationDebounceTimer) {
      clearTimeout(hydrationDebounceTimer);
      hydrationDebounceTimer = null;
    }
  }

  // Teardown observers when user navigates away or closes the tab to eliminate memory leaks
  window.addEventListener('pagehide', cleanupObserversAndTimers, { once: true });
  window.addEventListener('beforeunload', cleanupObserversAndTimers, { once: true });

  function handleSpaRouteTransition(newUrl) {
    if (!newUrl) newUrl = window.location.href;
    if (newUrl === lastTrackedUrl) return;

    lastTrackedUrl = newUrl;

    // Reset route-dependent state & caches
    state.variants = [];
    state.variantsLoading = true;
    state.robotsTxt = {
      loading: true,
      isBlocked: false,
      exists: true,
      status: null,
      matchedRule: null,
      pattern: null,
      reason: 'Verificando robots.txt...',
      robotsUrl: ''
    };
    state.sitemapResult = null;
    state.sitemapLoading = true;
    state.headingsAnalysis = null;
    state.linksAnalysis = null;

    // Re-run DOM extraction on the newly mounted SPA route
    analyzeMetatags();
    analyzeStructuredData();
    analyzeResources();
    updateHudView();

    // Re-render Apps Bar with new URL if active
    if (currentSettings.showAppsBar) {
      const appsBarSlot = shadowRoot && shadowRoot.getElementById('hud-apps-bar-slot');
      if (appsBarSlot) {
        const appsUrl = getModuleUrl('apps-bar.js');
        if (appsUrl) {
          import(appsUrl).then(m => m.renderAppsBar(appsBarSlot, window.location.href, showToast)).catch(() => {});
        }
      }
    }

    // Trigger async background checks for the new URL
    requestUrlVariants();
    checkSitemap();
    checkRobotsTxt();

    // Refresh Modal if user has it open
    if (state.isModalOpen && shadowRoot) {
      const urlSubtitle = shadowRoot.getElementById('modal-url-subtitle');
      if (urlSubtitle) urlSubtitle.textContent = window.location.href;
      renderModalContent();
      const activePane = shadowRoot.getElementById(activeModalTabId);
      if (activePane) {
        handleTabSwitch(activeModalTabId, activePane);
      }
    }
  }

  function setupSpaRouteListener() {
    // 1. Popstate and Hashchange
    window.addEventListener('popstate', () => handleSpaRouteTransition(window.location.href));
    window.addEventListener('hashchange', () => handleSpaRouteTransition(window.location.href));

    // 2. Navigation API (Modern Chromium 102+)
    if (typeof window.navigation !== 'undefined' && window.navigation.addEventListener) {
      window.navigation.addEventListener('navigatesuccess', () => {
        handleSpaRouteTransition(window.location.href);
      });
    }

    // 3. Lightweight route poller (checks every 400ms - ultra-lean, <0.001ms CPU)
    if (spaPollerInterval) {
      clearInterval(spaPollerInterval);
      spaPollerInterval = null;
    }
    spaPollerInterval = setInterval(() => {
      if (!isContextValid()) {
        cleanupObserversAndTimers();
        return;
      }
      if (window.location.href !== lastTrackedUrl) {
        handleSpaRouteTransition(window.location.href);
      }
    }, 400);
  }

  function setupDomMutationObserver() {
    if (domMutationObserver) {
      try { domMutationObserver.disconnect(); } catch (e) {}
      domMutationObserver = null;
    }

    const observer = new MutationObserver((mutations) => {
      let isRelevant = false;

      for (let i = 0; i < mutations.length; i++) {
        const mut = mutations[i];
        const target = mut.target;

        // Skip any mutations triggered inside the extension's own host element
        if (target && (target.id === 'seo-subtitles-root' || (target.closest && target.closest('#seo-subtitles-root')))) {
          continue;
        }

        const tag = target ? (target.tagName || '').toLowerCase() : '';
        if (['head', 'title', 'meta', 'link', 'script', 'h1', 'h2', 'iframe'].includes(tag)) {
          isRelevant = true;
          break;
        }

        if (mut.addedNodes && mut.addedNodes.length > 0) {
          for (let j = 0; j < mut.addedNodes.length; j++) {
            const node = mut.addedNodes[j];
            if (node.nodeType === 1) {
              const nTag = node.tagName.toLowerCase();
              if (['title', 'meta', 'link', 'script', 'h1', 'h2', 'iframe'].includes(nTag)) {
                isRelevant = true;
                break;
              }
            }
          }
          if (isRelevant) break;
        }
      }

      if (!isRelevant) return;

      // Fast check if URL changed concurrently
      if (window.location.href !== lastTrackedUrl) {
        handleSpaRouteTransition(window.location.href);
        return;
      }

      // Debounce hydration checks (250ms) to allow streaming hydration to settle
      clearTimeout(hydrationDebounceTimer);
      hydrationDebounceTimer = setTimeout(() => {
        const prevTitle = state.title;
        const prevDesc = state.description;
        const prevCanon = state.canonical;
        const prevH1Count = state.h1List.length;
        const prevSchemasCount = state.schemas.length;
        const prevIframes = state.iframesCount;

        analyzeMetatags();
        analyzeStructuredData();
        analyzeResources();

        const hasChanged = (
          state.title !== prevTitle ||
          state.description !== prevDesc ||
          state.canonical !== prevCanon ||
          state.h1List.length !== prevH1Count ||
          state.schemas.length !== prevSchemasCount ||
          state.iframesCount !== prevIframes
        );

        if (hasChanged) {
          updateHudView();
          if (state.isModalOpen && shadowRoot && (activeModalTabId === 'tab-meta' || activeModalTabId === 'tab-schemas')) {
            renderModalContent();
          }
        }
      }, 250);
    });

    if (document.head) {
      observer.observe(document.head, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['content', 'href', 'name', 'property', 'rel']
      });
    }

    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }

    domMutationObserver = observer;
  }

  // ---------------------------------------------------------------------------
  // 4. SHADOW DOM INJECTION & UI
  // ---------------------------------------------------------------------------

  function initShadowDom() {
    if (document.getElementById('seo-subtitles-root')) return;

    hostElement = document.createElement('div');
    hostElement.id = 'seo-subtitles-root';
    document.documentElement.appendChild(hostElement);

    shadowRoot = hostElement.attachShadow({ mode: 'open' });

    // Inject CSS
    const styleTag = document.createElement('style');
    styleTag.textContent = getCssStyles();
    shadowRoot.appendChild(styleTag);

    // Build HUD wrapper (holds apps-bar and subtitle-bar)
    hudContainer = document.createElement('div');
    hudContainer.className = `seo-subtitle-wrapper pos-${currentSettings.position} theme-${currentSettings.theme} font-${currentSettings.fontSize}`;
    hudContainer.style.flexDirection = 'column';
    shadowRoot.appendChild(hudContainer);

    // Build Modal Overlay
    modalOverlay = document.createElement('div');
    modalOverlay.className = `seo-modal-overlay theme-${currentSettings.theme}`;
    modalOverlay.innerHTML = getModalSkeletonHtml();
    shadowRoot.appendChild(modalOverlay);

    // Build Toast
    const toast = document.createElement('div');
    toast.id = 'seo-toast';
    toast.className = 'seo-toast';
    toast.innerHTML = '<span>✓</span> Copiado para a área de transferência!';
    shadowRoot.appendChild(toast);

    setupModalEvents();
  }

  function showToast(msg) {
    const toast = shadowRoot.getElementById('seo-toast');
    if (!toast) return;
    toast.innerHTML = `<span>✓</span> ${msg}`;
    toast.classList.add('show');
    setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  function isCoffeeTime() {
    const hours = new Date().getHours();
    return hours >= 15 && hours < 17;
  }

  function updateHudView() {
    if (!hudContainer) return;

    // Checagem de exclusão de domínios (ex: google.com, facebook.com)
    if (isCurrentUrlExcluded()) {
      hudContainer.style.display = 'none';
      return;
    }

    hudContainer.className = `seo-subtitle-wrapper pos-${currentSettings.position} theme-${currentSettings.theme} font-${currentSettings.fontSize}`;
    if (!currentSettings.visible) {
      hudContainer.style.display = 'none';
      return;
    }

    if (state.isMinimized) {
      hudContainer.innerHTML = `
        <div class="seo-minimized-pill" id="btn-maximize-hud" title="Expandir Maciota Technical SEO [Alt+S]">
          <span class="hud-radar-dot"></span>
          <span>Maciota Technical SEO</span>
          <span style="font-size:10px; opacity:0.7;">(Alt+S)</span>
        </div>
      `;
      const btnMax = shadowRoot.getElementById('btn-maximize-hud');
      if (btnMax) {
        btnMax.addEventListener('click', () => {
          state.isMinimized = false;
          updateHudView();
        });
      }
      return;
    }

    hudContainer.style.display = 'flex';

    // 1. Slot Dedicado para Barra de Aplicativos (Nunca duplica)
    let appsBarSlot = shadowRoot.getElementById('hud-apps-bar-slot');
    if (!appsBarSlot) {
      appsBarSlot = document.createElement('div');
      appsBarSlot.id = 'hud-apps-bar-slot';
      hudContainer.prepend(appsBarSlot);
    }

    if (currentSettings.showAppsBar) {
      if (!appsBarSlot.querySelector('#seo-apps-secondary-bar')) {
        const appsUrl = getModuleUrl('apps-bar.js');
        if (appsUrl) {
          import(appsUrl)
            .then((module) => {
              module.renderAppsBar(appsBarSlot, window.location.href, showToast);
            })
            .catch((err) => console.warn('Could not load apps-bar module:', err));
        }
      }
    } else {
      appsBarSlot.innerHTML = '';
    }

    // 2. Barra Principal de Legenda
    let subtitleBar = shadowRoot.getElementById('seo-hud-bar');
    const isUnfolded = Boolean(currentSettings.isBarUnfolded);

    if (!subtitleBar) {
      // Primeira montagem do DOM
      subtitleBar = document.createElement('div');
      subtitleBar.id = 'seo-hud-bar';
      subtitleBar.className = `seo-subtitle-bar ${isUnfolded ? 'is-unfolded' : ''}`;

      const mainRow = document.createElement('div');
      mainRow.className = 'hud-main-row';

      // 2.1 Brand (Maciota SEO)
      const brandWrap = document.createElement('div');
      brandWrap.className = 'hud-brand';
      brandWrap.id = 'hud-brand-wrap';
      brandWrap.title = 'Maciota Technical SEO';
      brandWrap.innerHTML = `
        <span class="hud-radar-dot"></span>
        <span class="hud-brand-text">Maciota SEO</span>
      `;
      mainRow.appendChild(brandWrap);

      // 2.2 Slot de Notificações Google (Bomba Updates & Ouro Search Central)
      const alertsSlot = document.createElement('div');
      alertsSlot.className = 'hud-alerts-slot';
      alertsSlot.id = 'hud-alerts-slot';
      mainRow.appendChild(alertsSlot);

      // 2.3 Caixa de seleção para ativar segunda barra de aplicativos rápidos
      const appsToggle = document.createElement('label');
      appsToggle.className = `hud-apps-checkbox-label ${currentSettings.showAppsBar ? 'is-active' : ''}`;
      appsToggle.id = 'hud-apps-toggle-wrap';
      appsToggle.title = 'Ativar/desativar segunda barra de aplicativos (GSC, GA4, Semrush, Botify, Screaming Frog CLI)';
      appsToggle.innerHTML = `
        <input type="checkbox" id="hud-checkbox-apps" ${currentSettings.showAppsBar ? 'checked' : ''}>
        <span class="apps-label-text">⚡ Apps</span>
      `;
      mainRow.appendChild(appsToggle);

      const appsCheckbox = appsToggle.querySelector('#hud-checkbox-apps');
      if (appsCheckbox) {
        appsCheckbox.addEventListener('change', (e) => {
          e.stopPropagation();
          currentSettings.showAppsBar = Boolean(appsCheckbox.checked);
          appsToggle.classList.toggle('is-active', currentSettings.showAppsBar);
          saveSettings({ showAppsBar: currentSettings.showAppsBar });
        });
      }

      // 2.4 Chips Primários
      const primaryChips = document.createElement('div');
      primaryChips.className = 'hud-chips-primary';
      primaryChips.id = 'hud-chips-primary';
      primaryChips.innerHTML = renderPrimaryChipsHtml();
      mainRow.appendChild(primaryChips);

      // 2.5 Ações Rápidas (Café Afiliado, Copiar, Detalhes, Seta para Desdobrar, Minimizar)
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'hud-actions';
      actionsWrap.id = 'hud-actions';
      actionsWrap.innerHTML = `
        <a href="https://www.buymeacoffee.com/joseseoayres" target="_blank" rel="noopener noreferrer" class="hud-btn hud-btn-coffee ${isCoffeeTime() ? 'is-coffee-time' : 'is-coffee-mono'}" id="hud-coffee-btn" title="Que tal um cafezinho? Link afiliado" data-tooltip="Que tal um cafezinho? Link afiliado">
          ☕
        </a>
        <button class="hud-btn hud-btn-copy" id="hud-quick-copy" title="Copiar resumo SEO para Excel / Google Docs (1 clique)">
          📋
        </button>
        <button class="hud-btn" id="hud-open-details" title="Ver auditoria detalhada">
          🔍 Detalhes
        </button>
        <button class="hud-btn hud-btn-unfold ${isUnfolded ? 'active' : ''}" id="hud-toggle-unfold" title="${isUnfolded ? 'Recolher opções adicionais' : 'Desdobrar opções adicionais'}">
          <span class="hud-unfold-arrow">${isUnfolded ? '▴' : '▾'}</span>
        </button>
        <button class="hud-btn" id="hud-minimize-btn" title="Minimizar legenda (Alt+S)">
          ✕
        </button>
      `;
      mainRow.appendChild(actionsWrap);
      subtitleBar.appendChild(mainRow);

      // 2.6 Fileira Secundária de Chips (Controlada pela seta)
      const secondaryRow = document.createElement('div');
      secondaryRow.className = `hud-secondary-row ${isUnfolded ? 'is-open' : ''}`;
      secondaryRow.id = 'hud-secondary-row';
      secondaryRow.style.display = isUnfolded ? 'flex' : 'none';
      if (isUnfolded) {
        secondaryRow.innerHTML = renderSecondaryChipsHtml();
      }
      subtitleBar.appendChild(secondaryRow);

      hudContainer.appendChild(subtitleBar);

      // Listeners na barra
      subtitleBar.addEventListener('click', (e) => {
        if (e.target.closest('#hud-coffee-btn')) {
          e.stopPropagation();
          return; // Permite abrir o link afiliado sem abrir o modal
        }
        if (e.target.closest('#hud-quick-copy')) {
          e.stopPropagation();
          copyToClipboard();
          return;
        }
        if (e.target.closest('#hud-toggle-unfold')) {
          e.stopPropagation();
          currentSettings.isBarUnfolded = !currentSettings.isBarUnfolded;
          saveSettings({ isBarUnfolded: currentSettings.isBarUnfolded });
          return;
        }
        if (e.target.closest('#hud-apps-toggle-wrap')) {
          return; // Clique gerenciado pelo checkbox de apps
        }
        if (e.target.closest('#hud-minimize-btn')) {
          e.stopPropagation();
          state.isMinimized = true;
          updateHudView();
          return;
        }
        if (e.target.closest('.hud-alert-btn')) {
          return; // Click handled by alert button
        }

        // Navegação direta: Se o usuário clicou em um chip específico, abre a aba correspondente
        const chip = e.target.closest('.hud-chip');
        if (chip && chip.dataset.tab) {
          e.stopPropagation();
          openAuditModal(chip.dataset.tab);
          return;
        }

        // Se clicou em "Detalhes" ou na barra geral
        openAuditModal('tab-meta');
      });

      renderGoogleAlertsInBar();
    } else {
      // ATUALIZAÇÃO IN-PLACE SEM DESTRUIR O DOM:
      // Impede tremores, reflows violentos e duplicações ao alterar valores de métricas!
      subtitleBar.className = `seo-subtitle-bar ${isUnfolded ? 'is-unfolded' : ''}`;

      // Atualiza o estado da caixa de apps
      const appsCheckbox = shadowRoot.getElementById('hud-checkbox-apps');
      const appsToggle = shadowRoot.getElementById('hud-apps-toggle-wrap');
      if (appsCheckbox && appsToggle) {
        appsCheckbox.checked = Boolean(currentSettings.showAppsBar);
        appsToggle.classList.toggle('is-active', currentSettings.showAppsBar);
      }

      // Atualiza o botão de cafezinho
      const coffeeBtn = shadowRoot.getElementById('hud-coffee-btn');
      if (coffeeBtn) {
        const isCoffee = isCoffeeTime();
        coffeeBtn.className = `hud-btn hud-btn-coffee ${isCoffee ? 'is-coffee-time' : 'is-coffee-mono'}`;
      }

      // Atualiza a seta de desdobrar
      const unfoldBtn = shadowRoot.getElementById('hud-toggle-unfold');
      if (unfoldBtn) {
        unfoldBtn.className = `hud-btn hud-btn-unfold ${isUnfolded ? 'active' : ''}`;
        unfoldBtn.title = isUnfolded ? 'Recolher opções adicionais' : 'Desdobrar opções adicionais';
        unfoldBtn.innerHTML = `<span class="hud-unfold-arrow">${isUnfolded ? '▴' : '▾'}</span>`;
      }

      // Atualiza os chips primários no local
      const primaryChips = shadowRoot.getElementById('hud-chips-primary');
      if (primaryChips) {
        primaryChips.innerHTML = renderPrimaryChipsHtml();
      }

      // Atualiza a fileira secundária
      let secondaryRow = shadowRoot.getElementById('hud-secondary-row');
      if (secondaryRow) {
        if (isUnfolded) {
          secondaryRow.style.display = 'flex';
          secondaryRow.className = 'hud-secondary-row is-open';
          secondaryRow.innerHTML = renderSecondaryChipsHtml();
        } else {
          secondaryRow.style.display = 'none';
          secondaryRow.className = 'hud-secondary-row';
          secondaryRow.innerHTML = '';
        }
      }

      renderGoogleAlertsInBar();
    }
  }

  function renderPrimaryChipsHtml() {
    const chips = [];
    const cfg = currentSettings.chips || {};

    // 1. Status (com indicador de redirect se houver)
    if (cfg.status) {
      if (state.hasRedirect) {
        chips.push(`
          <div class="hud-chip" data-tab="tab-meta" title="Redirecionamento detectado (${state.redirectCount} salto(s) na navegação - ${state.redirectDuration}ms)">
            <span class="chip-label">HTTP</span>
            <span class="chip-val chip-val-status chip-warn">30x ➔ 200 (${state.redirectCount}x)</span>
          </div>
        `);
      } else {
        chips.push(`
          <div class="hud-chip" data-tab="tab-meta" title="Status HTTP 200 OK (Acesso direto sem redirecionamento)">
            <span class="chip-label">HTTP</span>
            <span class="chip-val chip-val-status chip-good">200 OK</span>
          </div>
        `);
      }
    }

    // 2. Core Web Vitals (TTFB, FCP, LCP, CLS, INP - Todos agrupados lado a lado)
    if (cfg.vitals || cfg.ttfb) {
      const ttfbText = state.vitals.ttfb !== null ? `${state.vitals.ttfb}ms` : '...';
      const ttfbClass = state.vitals.ttfb === null ? '' : (state.vitals.ttfb < 800 ? 'chip-good' : (state.vitals.ttfb < 1800 ? 'chip-warn' : 'chip-danger'));

      const fcpText = state.vitals.fcp !== null ? `${(state.vitals.fcp / 1000).toFixed(1)}s` : '...';
      const fcpClass = state.vitals.fcp === null ? '' : (state.vitals.fcp < 1800 ? 'chip-good' : (state.vitals.fcp < 3000 ? 'chip-warn' : 'chip-danger'));

      const lcpText = state.vitals.lcp !== null ? `${(state.vitals.lcp / 1000).toFixed(1)}s` : '...';
      const lcpClass = state.vitals.lcp === null ? '' : (state.vitals.lcp < 2500 ? 'chip-good' : (state.vitals.lcp < 4000 ? 'chip-warn' : 'chip-danger'));

      const clsVal = state.vitals.cls !== undefined ? state.vitals.cls : 0;
      const clsClass = clsVal < 0.1 ? 'chip-good' : (clsVal < 0.25 ? 'chip-warn' : 'chip-danger');

      const inpText = state.vitals.inp !== null ? `${state.vitals.inp}ms` : '--';
      const inpClass = state.vitals.inp === null ? '' : (state.vitals.inp <= 200 ? 'chip-good' : (state.vitals.inp <= 500 ? 'chip-warn' : 'chip-danger'));
      const inpTitle = state.vitals.inp !== null 
        ? `INP: Último ${state.vitals.inp}ms | Pior: ${state.vitals.worstInp || state.vitals.inp}ms (${state.vitals.interactions.length} interações registradas)`
        : 'INP: Aguardando primeira interação na página (clique ou teclado)...';

      chips.push(`
        <div class="hud-chip hud-chip-vitals" data-tab="tab-vitals" title="Core Web Vitals & Performance: TTFB, FCP, LCP, CLS, INP (Clique para ver logs de interações)">
          <span class="chip-label">TTFB</span>
          <span class="chip-val chip-val-ttfb ${ttfbClass}">${ttfbText}</span>
          <span class="chip-label" style="margin-left:4px;">FCP</span>
          <span class="chip-val chip-val-fcp ${fcpClass}">${fcpText}</span>
          <span class="chip-label" style="margin-left:4px;">LCP</span>
          <span class="chip-val chip-val-lcp ${lcpClass}">${lcpText}</span>
          <span class="chip-label" style="margin-left:4px;">CLS</span>
          <span class="chip-val chip-val-cls ${clsClass}">${clsVal}</span>
          <span class="chip-label" style="margin-left:4px;" title="${escapeHtml(inpTitle)}">INP</span>
          <span class="chip-val chip-val-inp ${inpClass}" title="${escapeHtml(inpTitle)}">${inpText}</span>
        </div>
      `);
    }

    // 4. Title
    if (cfg.title) {
      const tClass = state.titleStatus === 'good' ? 'chip-good' : (state.titleStatus === 'warn' ? 'chip-warn' : 'chip-danger');
      chips.push(`
        <div class="hud-chip" data-tab="tab-meta" title="Title: ${escapeHtml(state.title)}">
          <span class="chip-label">Title</span>
          <span class="chip-val chip-val-len ${tClass}">${state.titleLength}ch</span>
        </div>
      `);
    }

    // 5. Canonical
    if (cfg.canonical) {
      const cClass = state.canonicalStatus === 'good' ? 'chip-good' : (state.canonicalStatus === 'warn' ? 'chip-warn' : 'chip-danger');
      const cLabel = state.canonicalStatus === 'good' ? '✓ OK' : (state.canonical ? 'Diverge' : 'Falta');
      chips.push(`
        <div class="hud-chip" data-tab="tab-meta" title="Canonical: ${escapeHtml(state.canonical || 'Não declarada')}">
          <span class="chip-label">Canônica</span>
          <span class="chip-val chip-val-canon ${cClass}">${cLabel}</span>
        </div>
      `);
    }

    // 6. Sitemap (v2.0)
    if (cfg.sitemap) {
      let sText = '...';
      let sClass = 'chip-warn';
      if (!state.sitemapLoading && state.sitemapResult) {
        sText = state.sitemapResult.listed ? '✓ Listada' : '✕ Ausente';
        sClass = state.sitemapResult.listed ? 'chip-good' : 'chip-danger';
      }
      chips.push(`
        <div class="hud-chip" data-tab="tab-sitemap" title="Presença no Sitemap XML">
          <span class="chip-label">Sitemap</span>
          <span class="chip-val chip-val-sitemap ${sClass}">${sText}</span>
        </div>
      `);
    }

    return chips.join('');
  }

  function renderSecondaryChipsHtml() {
    const chips = [];
    const cfg = currentSettings.chips || {};

    // 7. Description
    if (cfg.desc) {
      const dClass = state.descriptionStatus === 'good' ? 'chip-good' : 'chip-warn';
      chips.push(`
        <div class="hud-chip" data-tab="tab-meta" title="Description: ${escapeHtml(state.description)}">
          <span class="chip-label">Desc</span>
          <span class="chip-val chip-val-len ${dClass}">${state.descriptionLength}ch</span>
        </div>
      `);
    }

    // 8. Robots (Meta Robots)
    if (cfg.robots) {
      const rClass = state.robotsStatus === 'good' ? 'chip-good' : 'chip-danger';
      const rShort = state.robots.toLowerCase().includes('noindex') ? 'noindex' : 'index';
      chips.push(`
        <div class="hud-chip" data-tab="tab-meta" title="Meta Robots: ${escapeHtml(state.robots)}">
          <span class="chip-label">Robots</span>
          <span class="chip-val chip-val-robots ${rClass}">${rShort}</span>
        </div>
      `);
    }

    // 8.1 Robots.txt (Googlebot / RFC 9309)
    if (cfg.robotsTxt) {
      let rText = '...';
      let rClass = 'chip-warn';
      let rTitle = 'Robots.txt: Verificando diretivas...';
      if (state.robotsTxt && !state.robotsTxt.loading) {
        if (state.robotsTxt.isBlocked) {
          rText = '✕ Bloq';
          rClass = 'chip-danger';
          rTitle = `Robots.txt: BLOQUEADO (${state.robotsTxt.matchedRule || state.robotsTxt.reason})`;
        } else {
          rText = '✓ OK';
          rClass = 'chip-good';
          rTitle = `Robots.txt: Liberado para rastreamento (${state.robotsTxt.reason || 'OK'})`;
        }
      }
      chips.push(`
        <div class="hud-chip" data-tab="tab-meta" title="${escapeHtml(rTitle)}">
          <span class="chip-label">Robots.txt</span>
          <span class="chip-val chip-val-robots-txt ${rClass}">${rText}</span>
        </div>
      `);
    }

    // 9. Headings (v2.0)
    if (cfg.headings) {
      const hClass = state.h1Status === 'good' ? 'chip-good' : (state.h1Status === 'warn' ? 'chip-warn' : 'chip-danger');
      const hText = state.h1List.length === 1 ? '1 H1 (OK)' : (state.h1List.length === 0 ? '0 H1' : `${state.h1List.length}x H1`);
      chips.push(`
        <div class="hud-chip" data-tab="tab-headings" title="Headings H1">
          <span class="chip-label">Headings</span>
          <span class="chip-val chip-val-headings ${hClass}">${hText}</span>
        </div>
      `);
    }

    // 10. Schema
    if (cfg.schema) {
      const sCount = state.schemas.length;
      const sClass = sCount > 0 ? 'chip-good' : 'chip-warn';
      const sLabel = sCount > 0 ? `${sCount} tipo${sCount > 1 ? 's' : ''}` : '0';
      chips.push(`
        <div class="hud-chip" data-tab="tab-schemas" title="Schemas: ${state.schemas.join(', ') || 'Nenhum encontrado'}">
          <span class="chip-label">Schema</span>
          <span class="chip-val chip-val-schema ${sClass}">${sLabel}</span>
        </div>
      `);
    }

    // 11. HTML Size
    if (cfg.htmlSize) {
      const htmlClass = state.htmlBytes < 100 * 1024 ? 'chip-good' : (state.htmlBytes < 250 * 1024 ? 'chip-warn' : 'chip-danger');
      chips.push(`
        <div class="hud-chip" data-tab="tab-assets" title="Tamanho do HTML da página">
          <span class="chip-label">HTML</span>
          <span class="chip-val chip-val-html ${htmlClass}">${state.htmlFormatted}</span>
        </div>
      `);
    }

    // 12. Heavy Assets
    if (cfg.heavyAssets) {
      const heavyClass = state.totalHeavyCount === 0 ? 'chip-good' : 'chip-warn';
      chips.push(`
        <div class="hud-chip" data-tab="tab-assets" title="Assets pesados (>100k img/font, >250k css, >850k js)">
          <span class="chip-label">Assets >L</span>
          <span class="chip-val chip-val-heavy ${heavyClass}">${state.totalHeavyCount}</span>
        </div>
      `);
    }

    // 13. URL Variants
    if (cfg.variants) {
      const vText = state.variantsLoading ? '...' : `${state.variants.length} checked`;
      chips.push(`
        <div class="hud-chip" data-tab="tab-variants" title="Variantes de URL (www, https, barra, case)">
          <span class="chip-label">Variantes</span>
          <span class="chip-val chip-val-variants chip-good">${vText}</span>
        </div>
      `);
    }

    return chips.join('');
  }

  function renderChipsHtml() {
    return renderPrimaryChipsHtml() + renderSecondaryChipsHtml();
  }

  function renderGoogleAlertsInBar() {
    const alertsSlot = shadowRoot && shadowRoot.getElementById('hud-alerts-slot');
    if (!alertsSlot) return;

    alertsSlot.innerHTML = '';

    const hasIncident = state.googleAlerts.incidentState?.hasUpdate;
    const hasFeed = state.googleAlerts.feedState?.hasArticle;

    // Only loads module if there's an actual alert to display
    if (hasIncident || hasFeed) {
      const alertsUrl = getModuleUrl('google-alerts.js');
      if (alertsUrl) {
        import(alertsUrl)
          .then((module) => {
            const alertsEl = module.createGoogleAlerts(state.googleAlerts, () => {
              fetchGoogleAlertsState();
            });
            if (alertsEl) {
              alertsSlot.appendChild(alertsEl);
            }
          })
          .catch((err) => console.warn('Could not load google-alerts module:', err));
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5. AUDIT MODAL DRAWER v2.0
  // ---------------------------------------------------------------------------

  function getModalSkeletonHtml() {
    return `
      <div class="seo-modal" id="seo-audit-modal">
        <div class="modal-header">
          <div class="modal-title-wrap">
            <span class="hud-radar-dot"></span>
            <div>
              <div class="modal-title">
                <span>Maciota Technical SEO</span>
                <a href="https://www.linkedin.com/in/joseseoayres/" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none; font-size:11px; margin-left:8px; font-weight:600;" title="Ver perfil no LinkedIn">By José SEO Ayres ↗</a>
              </div>
              <div class="modal-subtitle" id="modal-url-subtitle">${escapeHtml(window.location.href)}</div>
            </div>
          </div>
          <button class="modal-close-btn" id="modal-close-btn" title="Fechar (Esc)">✕</button>
        </div>

        <div class="modal-action-bar">
          <div class="action-buttons-group">
            <button class="action-btn action-btn-primary" id="btn-export-excel" title="Copia no formato de tabela para colar direto no Excel ou Sheets">
              📋 Copiar p/ Excel / Docs
            </button>
            <button class="action-btn" id="btn-export-csv" title="Download do relatório em CSV (compatível com Excel)">
              📊 Baixar CSV
            </button>
            <button class="action-btn" id="btn-export-md" title="Download do relatório em Markdown">
              📝 Baixar Markdown
            </button>
            <button class="action-btn" id="btn-export-pdf" title="Imprimir ou Salvar como PDF">
              🖨️ Imprimir / PDF
            </button>
          </div>
          <div>
            <span style="font-size:11px; color:var(--text-muted);">Atalho: <strong>Alt + S</strong></span>
          </div>
        </div>

        <div class="modal-tabs">
          <button class="modal-tab active" data-tab="tab-meta">Metatags</button>
          <button class="modal-tab" data-tab="tab-headings">Headings & Hierarquia</button>
          <button class="modal-tab" data-tab="tab-links">Links Semânticos & Dobras</button>
          <button class="modal-tab" data-tab="tab-sitemap">Sitemap XML</button>
          <button class="modal-tab" data-tab="tab-variants">Variantes de URL</button>
          <button class="modal-tab" data-tab="tab-assets">Assets Pesados (${state.totalHeavyCount})</button>
          <button class="modal-tab" data-tab="tab-vitals">Core Web Vitals</button>
          <button class="modal-tab" data-tab="tab-schemas">Schemas (${state.schemas.length})</button>
          <button class="modal-tab" data-tab="tab-settings">Configurações v2</button>
        </div>

        <div class="modal-body" id="modal-content-body">
          <!-- Dynamically populated -->
        </div>
      </div>
    `;
  }

  let activeModalTabId = 'tab-meta';

  function switchModalTab(tabId) {
    if (!shadowRoot) return;
    activeModalTabId = tabId || 'tab-meta';
    const tabs = shadowRoot.querySelectorAll('.modal-tab');
    const panes = shadowRoot.querySelectorAll('.tab-pane');

    tabs.forEach((t) => {
      if (t.getAttribute('data-tab') === activeModalTabId) {
        t.classList.add('active');
      } else {
        t.classList.remove('active');
      }
    });

    panes.forEach((p) => {
      if (p.id === activeModalTabId) {
        p.classList.add('active');
        handleTabSwitch(activeModalTabId, p);
      } else {
        p.classList.remove('active');
      }
    });
  }

  function setupModalEvents() {
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) closeAuditModal();
    });

    const closeBtn = shadowRoot.getElementById('modal-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', closeAuditModal);

    const tabs = shadowRoot.querySelectorAll('.modal-tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const targetTab = tab.getAttribute('data-tab');
        switchModalTab(targetTab);
      });
    });

    const btnExcel = shadowRoot.getElementById('btn-export-excel');
    if (btnExcel) btnExcel.addEventListener('click', copyToClipboard);

    const btnCsv = shadowRoot.getElementById('btn-export-csv');
    if (btnCsv) btnCsv.addEventListener('click', exportCsv);

    const btnMd = shadowRoot.getElementById('btn-export-md');
    if (btnMd) btnMd.addEventListener('click', exportMarkdown);

    const btnPdf = shadowRoot.getElementById('btn-export-pdf');
    if (btnPdf) btnPdf.addEventListener('click', exportPdf);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.isModalOpen) {
        closeAuditModal();
      }
    });
  }

  function openAuditModal(targetTabId = 'tab-meta') {
    state.isModalOpen = true;
    activeModalTabId = targetTabId;
    renderModalContent();
    switchModalTab(activeModalTabId);
    modalOverlay.classList.add('open');
  }

  function closeAuditModal() {
    state.isModalOpen = false;
    modalOverlay.classList.remove('open');
  }

  function handleTabSwitch(tabId, paneElement) {
    if (tabId === 'tab-headings') {
      loadHeadingsTabContent(paneElement);
    } else if (tabId === 'tab-links') {
      loadLinksTabContent(paneElement);
    } else if (tabId === 'tab-sitemap') {
      loadSitemapTabContent(paneElement);
    }
  }

  function loadHeadingsTabContent(pane) {
    const url = getModuleUrl('headings-analyzer.js');
    if (!url) return;
    pane.innerHTML = '<div style="color:var(--text-muted); padding:10px;">Analisando hierarquia de cabeçalhos...</div>';
    import(url)
      .then((module) => {
        state.headingsAnalysis = module.analyzeHeadings();
        pane.innerHTML = module.renderHeadingsHtml(state.headingsAnalysis);
      })
      .catch((err) => {
        pane.innerHTML = `<div style="color:var(--danger)">Erro ao carregar análise de headings: ${err.message}</div>`;
      });
  }

  function loadLinksTabContent(pane) {
    const url = getModuleUrl('links-extractor.js');
    if (!url) return;
    pane.innerHTML = '<div style="color:var(--text-muted); padding:10px;">Extraindo links e calculando dobras em pixels...</div>';
    import(url)
      .then((module) => {
        state.linksAnalysis = module.extractLinks();
        pane.innerHTML = module.renderLinksHtml(state.linksAnalysis);
        setupLinksFilterListeners(pane, module);
      })
      .catch((err) => {
        pane.innerHTML = `<div style="color:var(--danger)">Erro ao extrair links: ${err.message}</div>`;
      });
  }

  function setupLinksFilterListeners(pane, linksModule) {
    const searchInput = pane.querySelector('#links-search-input');
    const zoneFilter = pane.querySelector('#links-zone-filter');
    const tbody = pane.querySelector('#table-extracted-links tbody');

    function applyFilter() {
      if (!state.linksAnalysis || !tbody) return;
      const term = (searchInput?.value || '').toLowerCase().trim();
      const zone = zoneFilter?.value || 'ALL';

      const filtered = state.linksAnalysis.links.filter(l => {
        const matchZone = zone === 'ALL' || l.zone === zone;
        const matchTerm = !term || l.text.toLowerCase().includes(term) || l.url.toLowerCase().includes(term);
        return matchZone && matchTerm;
      });

      tbody.innerHTML = linksModule.renderLinkRows(filtered);
    }

    if (searchInput) searchInput.addEventListener('input', applyFilter);
    if (zoneFilter) zoneFilter.addEventListener('change', applyFilter);
  }

  function loadSitemapTabContent(pane) {
    const url = getModuleUrl('sitemap-checker.js');
    if (!url) return;
    import(url)
      .then((module) => {
        pane.innerHTML = module.renderSitemapHtml(state.sitemapResult);
      })
      .catch((err) => {
        pane.innerHTML = `<div style="color:var(--danger)">Erro ao verificar sitemaps: ${err.message}</div>`;
      });
  }

  function renderModalContent() {
    const body = shadowRoot.getElementById('modal-content-body');
    if (!body) return;

    body.innerHTML = `
      <!-- TAB 1: METATAGS -->
      <div class="tab-pane active" id="tab-meta">
        <div class="audit-grid">
          <div class="audit-card">
            <div class="audit-card-title">
              <span>Status HTTP & Redirecionamento</span>
              <span class="audit-counter ${state.hasRedirect ? 'counter-warn' : 'counter-good'}">
                ${state.hasRedirect ? `${state.redirectCount} Redirect(s)` : 'Acesso Direto (200 OK)'}
              </span>
            </div>
            <div class="audit-card-value">
              ${state.hasRedirect ? `
                <div style="color:var(--warn); font-weight:700; margin-bottom:4px;">
                  ⚠️ Redirecionamento detectado na navegação!
                </div>
                <div style="font-size:12px; line-height:1.4;">
                  A página realizou <strong>${state.redirectCount}</strong> salto(s) de redirecionamento (301/302) até a URL final (latência acumulada: <strong>${state.redirectDuration}ms</strong>).
                </div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:4px;">
                  Dica SEO: Atualize links internos e sitemaps para a URL canônica final para não consumir crawl budget e reduzir o TTFB.
                </div>
              ` : `
                <div style="color:var(--good); font-weight:600;">
                  ✓ 200 OK — Acesso direto à URL sem nenhum salto de redirecionamento.
                </div>
              `}
            </div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>Title da Página</span>
              <span class="audit-counter ${state.titleStatus === 'good' ? 'counter-good' : (state.titleStatus === 'warn' ? 'counter-warn' : 'counter-danger')}">
                ${state.titleLength} caracteres (Ideal: 50-60)
              </span>
            </div>
            <div class="audit-card-value">${escapeHtml(state.title || 'NÃO CONFIGURADO')}</div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>Meta Description</span>
              <span class="audit-counter ${state.descriptionStatus === 'good' ? 'counter-good' : 'counter-warn'}">
                ${state.descriptionLength} caracteres (Ideal: 120-160)
              </span>
            </div>
            <div class="audit-card-value">${escapeHtml(state.description || 'NÃO CONFIGURADA')}</div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>URL Canônica</span>
              <span class="audit-counter ${state.canonicalStatus === 'good' ? 'counter-good' : 'counter-warn'}">
                ${state.canonicalText}
              </span>
            </div>
            <div class="audit-card-value url-truncate" style="max-width:100%;" title="${escapeHtml(state.canonical || '')}">
              ${escapeHtml(state.canonical || 'Ausente')}
            </div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>Meta Robots & Diretivas</span>
              <span class="audit-counter ${state.robotsStatus === 'good' ? 'counter-good' : 'counter-danger'}">
                ${state.robotsStatus === 'good' ? 'Indexável' : 'NoIndex Detectado'}
              </span>
            </div>
            <div class="audit-card-value">${escapeHtml(state.robots)}</div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>Robots.txt (Rastreamento do Googlebot)</span>
              <span class="audit-counter ${state.robotsTxt?.isBlocked ? 'counter-danger' : (state.robotsTxt?.loading ? 'counter-warn' : 'counter-good')}">
                ${state.robotsTxt?.loading ? 'Verificando...' : (state.robotsTxt?.isBlocked ? 'BLOQUEADO' : 'LIBERADO')}
              </span>
            </div>
            <div class="audit-card-value">
              ${state.robotsTxt?.loading ? `
                <div style="color:var(--text-muted); font-size:12px;">Consultando diretivas do arquivo robots.txt no servidor...</div>
              ` : state.robotsTxt?.isBlocked ? `
                <div style="color:var(--danger); font-weight:700; margin-bottom:4px;">
                  🚫 Rastreamento Bloqueado para o Googlebot!
                </div>
                <div style="font-size:12px; line-height:1.4;">
                  Regra correspondente: <code>${escapeHtml(state.robotsTxt.matchedRule || 'Disallow')}</code><br>
                  ${escapeHtml(state.robotsTxt.reason || '')}
                </div>
                ${state.robotsTxt?.robotsUrl ? `
                  <div style="font-size:11px; margin-top:6px;">
                    <a href="${escapeHtml(state.robotsTxt.robotsUrl)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:underline;">
                      Abrir robots.txt original ↗
                    </a>
                  </div>
                ` : ''}
              ` : `
                <div style="color:var(--good); font-weight:600; margin-bottom:4px;">
                  ✓ Permitido para rastreamento pelo Googlebot
                </div>
                <div style="font-size:12px; color:var(--text-muted); line-height:1.4;">
                  ${escapeHtml(state.robotsTxt?.reason || 'Nenhuma regra Disallow bloqueia esta URL.')}
                </div>
                ${state.robotsTxt?.robotsUrl ? `
                  <div style="font-size:11px; margin-top:6px;">
                    <a href="${escapeHtml(state.robotsTxt.robotsUrl)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:underline;">
                      Abrir robots.txt original ↗
                    </a>
                  </div>
                ` : ''}
              `}
            </div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>Viewport (Mobile)</span>
              <span class="audit-counter ${state.viewportStatus === 'good' ? 'counter-good' : 'counter-warn'}">
                ${state.viewportStatus === 'good' ? 'Responsivo' : 'Atenção'}
              </span>
            </div>
            <div class="audit-card-value">${escapeHtml(state.viewport || 'Não configurado')}</div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>Tamanho do HTML</span>
              <span class="audit-counter counter-good">${state.htmlFormatted}</span>
            </div>
            <div class="audit-card-value">
              Transferência / DOM: <strong>${state.htmlBytes.toLocaleString()} bytes</strong>
            </div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>Iframes no Documento</span>
              <span class="audit-counter ${state.iframesCount === 0 ? 'counter-good' : 'counter-warn'}">
                ${state.iframesCount} iframe(s)
              </span>
            </div>
            <div class="audit-card-value">
              ${state.iframesCount === 0 ? `
                <div style="color:var(--good); font-weight:600;">✓ Nenhum iframe detectado. Todo o conteúdo reside no DOM nativo da página.</div>
              ` : `
                <div style="color:var(--warn); font-weight:700; margin-bottom:4px;">
                  ⚠️ ${state.iframesCount} iframe(s) embutido(s) no documento.
                </div>
                <div style="font-size:11px; color:var(--text-muted); line-height:1.4;">
                  <strong>Impacto SEO:</strong> O Googlebot rastreia iframes como páginas separadas e geralmente <em>não associa</em> os textos e links contidos neles à relevância da URL pai. Elementos críticos para SEO nunca devem residir em iframes.
                </div>
                <div style="margin-top:6px; max-height:80px; overflow-y:auto; font-size:10px;">
                  ${state.iframesList.map((f, idx) => `
                    <div style="padding:2px 0; border-bottom:1px solid rgba(255,255,255,0.05); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                      #${idx+1}: <code>${escapeHtml(f.src || '(sem src)')}</code> ${f.title ? `— <em>${escapeHtml(f.title)}</em>` : ''}
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 2: HEADINGS & HIERARQUIA (v2.0) -->
      <div class="tab-pane" id="tab-headings"></div>

      <!-- TAB 3: LINKS SEMÂNTICOS & DOBRAS (v2.0) -->
      <div class="tab-pane" id="tab-links"></div>

      <!-- TAB 4: SITEMAP XML (v2.0) -->
      <div class="tab-pane" id="tab-sitemap"></div>

      <!-- TAB 5: URL VARIANTS -->
      <div class="tab-pane" id="tab-variants">
        <p style="font-size:12px; color:var(--text-muted); margin-bottom:12px;">
          Checagem em tempo real das 4 variantes canônicas fundamentais da URL:
        </p>
        <table class="audit-table">
          <thead>
            <tr>
              <th>Variante Testada</th>
              <th>URL do Teste</th>
              <th>Status HTTP</th>
              <th>Redirecionamento / Destino</th>
              <th>Diagnóstico SEO</th>
            </tr>
          </thead>
          <tbody>
            ${renderVariantsTableRows()}
          </tbody>
        </table>
      </div>

      <!-- TAB 6: HEAVY ASSETS -->
      <div class="tab-pane" id="tab-assets">
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:14px; line-height:1.5;">
          Limites de peso:
          <span style="color:var(--accent);">Imagens &gt; 100 KB</span> | 
          <span style="color:var(--accent);">JS &gt; 850 KB</span> | 
          <span style="color:var(--accent);">CSS &gt; 250 KB</span> | 
          <span style="color:var(--accent);">Fontes &gt; 100 KB</span>
        </div>
        ${renderHeavyAssetsTables()}
      </div>

      <!-- TAB 7: CORE WEB VITALS -->
      <div class="tab-pane" id="tab-vitals">
        <div class="vitals-grid">
          <div class="vital-card">
            <div class="vital-name">TTFB</div>
            <div class="vital-metric ${getVitalClass(state.vitals.ttfb, 800, 1800)}">
              ${state.vitals.ttfb !== null ? state.vitals.ttfb + 'ms' : 'Calculando...'}
            </div>
            <div class="vital-desc">Time to First Byte (&lt; 800ms)</div>
          </div>

          <div class="vital-card">
            <div class="vital-name">FCP</div>
            <div class="vital-metric ${getVitalClass(state.vitals.fcp, 1800, 3000)}">
              ${state.vitals.fcp !== null ? (state.vitals.fcp / 1000).toFixed(2) + 's' : 'Calculando...'}
            </div>
            <div class="vital-desc">First Contentful Paint (&lt; 1.8s)</div>
          </div>

          <div class="vital-card">
            <div class="vital-name">LCP</div>
            <div class="vital-metric ${getVitalClass(state.vitals.lcp, 2500, 4000)}">
              ${state.vitals.lcp !== null ? (state.vitals.lcp / 1000).toFixed(2) + 's' : 'Calculando...'}
            </div>
            <div class="vital-desc">Largest Contentful Paint (&lt; 2.5s)</div>
          </div>

          <div class="vital-card">
            <div class="vital-name">CLS</div>
            <div class="vital-metric ${getVitalClass(state.vitals.cls, 0.1, 0.25)}">
              ${state.vitals.cls}
            </div>
            <div class="vital-desc">Cumulative Layout Shift (&lt; 0.1)</div>
          </div>

          <div class="vital-card">
            <div class="vital-name">INP</div>
            <div class="vital-metric ${getVitalClass(state.vitals.inp, 200, 500)}">
              ${state.vitals.inp !== null ? state.vitals.inp + 'ms' : 'Aguardando interação'}
            </div>
            <div class="vital-desc">
              ${state.vitals.worstInp ? `Pior da sessão: ${state.vitals.worstInp}ms` : 'Interaction to Next Paint (&lt; 200ms)'}
            </div>
          </div>
        </div>

        <!-- Histórico e Auditoria de Interações (INP Live Log) -->
        <div class="audit-card" style="margin-top:16px;">
          <div class="audit-card-title" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <span>
              <strong>⚡ Histórico de Interações do Cliente (INP Live Log)</strong>
              <span class="audit-counter ${state.vitals.interactions.length > 0 ? 'counter-good' : 'counter-warn'}" style="margin-left:6px;">
                ${state.vitals.interactions.length} registrada(s)
              </span>
            </span>
            <div style="display:flex; gap:6px;">
              <button class="hud-btn hud-btn-copy" id="btn-copy-inp-excel" title="Copiar todas as interações para colar no Excel ou Google Sheets (TSV)">
                📊 Copiar p/ Excel
              </button>
              <button class="hud-btn hud-btn-copy" id="btn-copy-inp-md" title="Copiar todas as interações formatadas em tabela Markdown">
                📝 Copiar Markdown
              </button>
            </div>
          </div>
          <div class="audit-card-value" style="margin-top:10px;">
            ${renderInteractionsTableHtml()}
          </div>
        </div>
      </div>

      <!-- TAB 8: STRUCTURED DATA -->
      <div class="tab-pane" id="tab-schemas">
        <div class="audit-card">
          <div class="audit-card-title">
            <span>Tipos de Dados Estruturados Encontrados (${state.schemas.length})</span>
            <span class="audit-counter ${state.schemas.length > 0 ? 'counter-good' : 'counter-warn'}">
              ${state.schemas.length > 0 ? 'Detectado' : 'Nenhum Schema'}
            </span>
          </div>
          <div class="audit-card-value">
            ${state.schemas.length > 0
              ? `<div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:6px;">
                  ${state.schemas.map(s => `<span class="badge-status badge-200" style="font-size:12px; padding:4px 10px;">${escapeHtml(s)}</span>`).join('')}
                 </div>`
              : 'Nenhum dado estruturado JSON-LD ou Microdata detectado.'
            }
          </div>
        </div>

        ${state.rawSchemas.length > 0 ? `
          <div class="audit-card" style="margin-top:14px;">
            <div class="audit-card-title">JSON-LD Declarado (${state.rawSchemas.length} blocos)</div>
            <div class="audit-card-value">
              <pre style="max-height:260px; overflow:auto; background:rgba(0,0,0,0.3); padding:10px; border-radius:6px; font-size:11px; color:#38bdf8;">${escapeHtml(JSON.stringify(state.rawSchemas, null, 2))}</pre>
            </div>
          </div>
        ` : ''}
      </div>

      <!-- TAB 9: SETTINGS v2.0 -->
      <div class="tab-pane" id="tab-settings">
        <div class="settings-section-title">Barra de Aplicativos Preferidos (v2.0)</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px;">
          <label class="settings-label" style="background:transparent; border:none; padding:0;">
            <input type="checkbox" id="modal-chk-apps-bar" ${currentSettings.showAppsBar ? 'checked' : ''}>
            <div>
              <strong>Ativar Segunda Barra de Aplicativos Rápidos</strong>
              <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
                Inclui GSC, GA4, Ahrefs, Semrush, Botify e Screaming Frog CLI. (Zero impacto de memória se desativado).
              </div>
            </div>
          </label>
        </div>

        <div class="settings-section-title">Posicionamento da Legenda na Tela</div>
        <div class="settings-grid">
          <label class="settings-label">
            <input type="radio" name="hud-pos" value="bottom-center" ${currentSettings.position === 'bottom-center' ? 'checked' : ''}>
            <span>Rodapé Centralizado (Cinema)</span>
          </label>
          <label class="settings-label">
            <input type="radio" name="hud-pos" value="bottom-bar" ${currentSettings.position === 'bottom-bar' ? 'checked' : ''}>
            <span>Barra de Rodapé Completa</span>
          </label>
          <label class="settings-label">
            <input type="radio" name="hud-pos" value="top-bar" ${currentSettings.position === 'top-bar' ? 'checked' : ''}>
            <span>Barra Superior (Topo)</span>
          </label>
          <label class="settings-label">
            <input type="radio" name="hud-pos" value="floating-pill" ${currentSettings.position === 'floating-pill' ? 'checked' : ''}>
            <span>Pílula Flutuante Canto</span>
          </label>
        </div>

        <div class="settings-section-title">Tema Visual & Tamanho do Texto</div>
        <div style="display:flex; gap:16px; flex-wrap:wrap; margin-bottom:16px;">
          <div>
            <label style="font-size:12px; color:var(--text-muted); display:block; margin-bottom:4px;">Tema:</label>
            <select class="settings-select" id="select-theme">
              <option value="cinema" ${currentSettings.theme === 'cinema' ? 'selected' : ''}>Cinema Subtitle (Dark + Gold)</option>
              <option value="matrix-dark" ${currentSettings.theme === 'matrix-dark' ? 'selected' : ''}>Cyber Blue / Dark</option>
              <option value="oled" ${currentSettings.theme === 'oled' ? 'selected' : ''}>OLED Pure Black</option>
              <option value="frosted" ${currentSettings.theme === 'frosted' ? 'selected' : ''}>Minimal Frosted Light</option>
            </select>
          </div>
          <div>
            <label style="font-size:12px; color:var(--text-muted); display:block; margin-bottom:4px;">Tamanho da Fonte:</label>
            <select class="settings-select" id="select-font-size">
              <option value="small" ${currentSettings.fontSize === 'small' ? 'selected' : ''}>Pequeno (11px)</option>
              <option value="medium" ${currentSettings.fontSize === 'medium' ? 'selected' : ''}>Médio (13px)</option>
              <option value="large" ${currentSettings.fontSize === 'large' ? 'selected' : ''}>Grande (15px)</option>
            </select>
          </div>
        </div>

        <div class="settings-section-title">Padrões de Exclusão de URLs</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px;">
          <div style="font-size:11px; color:var(--text-muted); margin-bottom:6px;">
            A legenda não será exibida nos domínios abaixo (separados por vírgula):
          </div>
          <textarea id="modal-txt-excluded" class="settings-select" style="width:100%; height:50px; resize:vertical; font-family:inherit; box-sizing:border-box;">${(currentSettings.excludedUrls || []).join(', ')}</textarea>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px;">
            <button id="modal-btn-save-excluded" class="action-btn" style="font-size:11px;">Salvar Exclusões</button>
            <a href="https://www.linkedin.com/in/joseseoayres/" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none; font-size:11px; font-weight:600;">
              By José SEO Ayres ↗
            </a>
          </div>
        </div>

        <div class="settings-section-title">Chips a Exibir na Barra de Legenda</div>
        <div class="settings-grid" id="chips-checkboxes-container">
          ${renderChipCheckboxes()}
        </div>
      </div>
    `;

    setupSettingsListeners();
    setupVitalsTabListeners();
    switchModalTab(activeModalTabId);
  }

  function getVitalClass(val, goodThreshold, warnThreshold) {
    if (val === null || val === undefined) return '';
    if (val <= goodThreshold) return 'counter-good';
    if (val <= warnThreshold) return 'counter-warn';
    return 'counter-danger';
  }

  function renderVariantsTableRows() {
    if (state.variantsLoading) {
      return `<tr><td colspan="5" style="text-align:center; padding:16px; color:var(--text-muted);">Consultando variantes de URL em segundo plano...</td></tr>`;
    }
    if (!state.variants || state.variants.length === 0) {
      return `<tr><td colspan="5" style="text-align:center; padding:16px; color:var(--warn);">Não foi possível realizar a sondagem de variantes de URL.</td></tr>`;
    }

    return state.variants.map((v) => {
      let badgeClass = 'badge-200';
      if (v.status >= 300 && v.status < 400) badgeClass = 'badge-300';
      else if (v.status >= 400 || v.status === 0) badgeClass = 'badge-400';

      let diag = '';
      if (v.isRedirect) {
        diag = '<span style="color:var(--good)">✓ Redireciona corretamente</span>';
      } else if (v.status === 200) {
        diag = '<span style="color:var(--warn)">⚠️ Responde 200 (Alerta se não houver canônica)</span>';
      } else if (v.status === 404) {
        diag = '<span style="color:var(--text-muted)">404 Não encontrado</span>';
      } else if (v.status === 0) {
        diag = `<span style="color:var(--danger)">⚠️ Inacessível (${escapeHtml(v.statusText || 'Erro de rede/CORS')})</span>`;
      } else {
        diag = `<span style="color:var(--text-muted)">${escapeHtml(v.statusText)}</span>`;
      }

      return `
        <tr>
          <td><strong>${escapeHtml(v.type)}</strong></td>
          <td><span class="url-truncate" title="${escapeHtml(v.url)}">${escapeHtml(v.url)}</span></td>
          <td><span class="badge-status ${badgeClass}">${v.status || 'Erro'}</span></td>
          <td><span class="url-truncate" title="${escapeHtml(v.redirectLocation || '-')}">${escapeHtml(v.redirectLocation || '-')}</span></td>
          <td>${diag}</td>
        </tr>
      `;
    }).join('');
  }

  function renderHeavyAssetsTables() {
    const { images, js, css, fonts } = state.heavyAssets;
    if (state.totalHeavyCount === 0) {
      return `
        <div class="audit-card">
          <div class="audit-card-title">Tudo Otimizado!</div>
          <div class="audit-card-value" style="color:var(--good); font-size:13px;">
            ✓ Nenhum recurso ultrapassou os limites de peso definidos (Imagens &gt;100k, JS &gt;850k, CSS &gt;250k, Fontes &gt;100k).
          </div>
        </div>
      `;
    }

    let html = '';
    function makeSection(title, list, badgeColor) {
      if (list.length === 0) return '';
      return `
        <div style="margin-bottom:18px;">
          <div style="font-size:13px; font-weight:700; color:var(--text-main); margin-bottom:6px; display:flex; align-items:center; gap:8px;">
            <span>${title}</span>
            <span class="audit-counter ${badgeColor}">${list.length} item(ns)</span>
          </div>
          <table class="audit-table">
            <thead>
              <tr>
                <th>Arquivo</th>
                <th>Tamanho</th>
                <th>URL Completa</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(item => `
                <tr>
                  <td><strong>${escapeHtml(item.fileName)}</strong></td>
                  <td><span class="audit-counter counter-danger">${item.formatted}</span></td>
                  <td><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener" class="url-truncate" style="color:var(--accent); text-decoration:none;" title="${escapeHtml(item.url)}">${escapeHtml(item.url)}</a></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    html += makeSection('Imagens Pesadas (&gt; 100 KB)', images, 'counter-warn');
    html += makeSection('JavaScript Pesado (&gt; 850 KB)', js, 'counter-danger');
    html += makeSection('Folhas de Estilo CSS Pesadas (&gt; 250 KB)', css, 'counter-warn');
    html += makeSection('Fontes Web Pesadas (&gt; 100 KB)', fonts, 'counter-warn');
    return html;
  }

  function renderInteractionsTableHtml() {
    if (!state.vitals.interactions || state.vitals.interactions.length === 0) {
      return `
        <div style="padding:16px; text-align:center; color:var(--text-muted); font-size:12px; line-height:1.5;">
          Nenhuma interação do usuário capturada ainda nesta página.<br>
          <span style="font-size:11px; opacity:0.8;">
            Clique ou use o teclado em qualquer botão, link ou campo para visualizar em tempo real o elemento disparado, atraso de entrada (Input Delay), execução de scripts e atraso de apresentação (Presentation Delay).
          </span>
        </div>
      `;
    }

    const rows = state.vitals.interactions.slice().reverse().map(item => {
      const statusClass = item.status === 'Bom' ? 'chip-good' : (item.status === 'Atenção' ? 'chip-warn' : 'chip-danger');
      return `
        <tr>
          <td>#${item.id}</td>
          <td style="color:var(--text-muted);">${item.time}</td>
          <td>
            <div style="font-weight:600; color:var(--text-main); max-width:180px; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(item.elementDescriptor)}">
              ${escapeHtml(item.elementDescriptor)}
            </div>
            ${item.targetText ? `<div style="font-size:10px; color:var(--text-muted); max-width:180px; overflow:hidden; text-overflow:ellipsis;">"${escapeHtml(item.targetText)}"</div>` : ''}
          </td>
          <td>
            <code class="inp-code-pill" title="${escapeHtml(item.targetSelector)}">
              ${escapeHtml(item.targetSelector.length > 25 ? item.targetSelector.slice(0, 25) + '…' : item.targetSelector)}
            </code>
          </td>
          <td><span style="font-weight:600;">${escapeHtml(item.eventType)}</span></td>
          <td><strong class="${statusClass}">${item.duration}ms</strong></td>
          <td style="color:var(--text-muted);">${item.inputDelay}ms</td>
          <td style="color:var(--text-muted);">${item.processingTime}ms</td>
          <td style="color:var(--text-muted);">${item.presentationDelay}ms</td>
          <td><span class="badge-status ${item.status === 'Bom' ? 'badge-200' : (item.status === 'Atenção' ? 'badge-300' : 'badge-400')}">${item.status}</span></td>
        </tr>
      `;
    }).join('');

    return `
      <div class="inp-table-wrap">
        <table class="inp-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Horário</th>
              <th>Elemento Clicado</th>
              <th>Seletor CSS</th>
              <th>Evento</th>
              <th>INP Total</th>
              <th>Atraso Entrada</th>
              <th>Processamento</th>
              <th>Atraso Render</th>
              <th>Classificação</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }

  function setupVitalsTabListeners() {
    const btnExcel = shadowRoot.getElementById('btn-copy-inp-excel');
    if (btnExcel) {
      btnExcel.addEventListener('click', (e) => {
        e.stopPropagation();
        copyInteractionsToExcel();
      });
    }

    const btnMd = shadowRoot.getElementById('btn-copy-inp-md');
    if (btnMd) {
      btnMd.addEventListener('click', (e) => {
        e.stopPropagation();
        copyInteractionsToMarkdown();
      });
    }
  }

  function copyInteractionsToExcel() {
    if (!state.vitals.interactions || state.vitals.interactions.length === 0) {
      showToast('Nenhuma interação registrada para copiar.');
      return;
    }
    const headers = ['#', 'Horário', 'Elemento', 'Seletor CSS', 'Texto', 'Evento', 'INP Total (ms)', 'Atraso Entrada (ms)', 'Processamento (ms)', 'Atraso Render (ms)', 'Classificação'];
    const rows = state.vitals.interactions.map(item => [
      item.id,
      item.time,
      item.elementDescriptor.replace(/[\t\r\n]+/g, ' '),
      item.targetSelector,
      item.targetText.replace(/[\t\r\n]+/g, ' '),
      item.eventType,
      item.duration,
      item.inputDelay,
      item.processingTime,
      item.presentationDelay,
      item.status
    ]);
    const tsv = [headers.join('\t'), ...rows.map(r => r.join('\t'))].join('\n');
    copyToClipboardGeneric(tsv, `✓ ${state.vitals.interactions.length} interações copiadas para Excel!`);
  }

  function copyInteractionsToMarkdown() {
    if (!state.vitals.interactions || state.vitals.interactions.length === 0) {
      showToast('Nenhuma interação registrada para copiar.');
      return;
    }
    const header = '| # | Horário | Elemento | Seletor CSS | Texto | Evento | INP Total | Atraso Entrada | Processamento | Atraso Render | Status |';
    const divider = '|---|---|---|---|---|---|---|---|---|---|---|';
    const rows = state.vitals.interactions.map(item => {
      const elSafe = item.elementDescriptor.replace(/\|/g, '\\|');
      const selSafe = item.targetSelector.replace(/\|/g, '\\|');
      const txtSafe = item.targetText.replace(/\|/g, '\\|');
      return `| ${item.id} | ${item.time} | \`${elSafe}\` | \`${selSafe}\` | ${txtSafe} | ${item.eventType} | ${item.duration}ms | ${item.inputDelay}ms | ${item.processingTime}ms | ${item.presentationDelay}ms | ${item.status} |`;
    });
    const md = [header, divider, ...rows].join('\n');
    copyToClipboardGeneric(md, `✓ ${state.vitals.interactions.length} interações copiadas em Markdown!`);
  }

  function copyToClipboardGeneric(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        showToast(successMsg);
      }).catch(() => {
        fallbackCopyText(text, successMsg);
      });
    } else {
      fallbackCopyText(text, successMsg);
    }
  }

  function fallbackCopyText(text, msg) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(msg);
    } catch (e) {
      showToast('Falha ao copiar para o clipboard.');
    }
  }

  function renderChipCheckboxes() {
    const chipsMap = [
      { key: 'status', label: 'Status HTTP (Redirect / 200)' },
      { key: 'ttfb', label: 'TTFB (Tempo até o 1º Byte)' },
      { key: 'vitals', label: 'Core Web Vitals (LCP, CLS)' },
      { key: 'title', label: 'Title (Tamanho & Contagem)' },
      { key: 'desc', label: 'Meta Description' },
      { key: 'canonical', label: 'URL Canônica' },
      { key: 'robots', label: 'Meta Robots (index/noindex)' },
      { key: 'robotsTxt', label: 'Robots.txt (Bloqueio do Googlebot)' },
      { key: 'headings', label: 'Headings (v2.0)' },
      { key: 'sitemap', label: 'Presença em Sitemap XML (v2.0)' },
      { key: 'schema', label: 'Tipos de Schemas' },
      { key: 'htmlSize', label: 'Tamanho do HTML' },
      { key: 'heavyAssets', label: 'Assets Pesados (&gt;Limites)' },
      { key: 'variants', label: 'Variantes de URL' }
    ];

    return chipsMap.map(({ key, label }) => `
      <label class="settings-label">
        <input type="checkbox" data-chip-key="${key}" ${currentSettings.chips[key] ? 'checked' : ''}>
        <span>${label}</span>
      </label>
    `).join('');
  }

  function setupSettingsListeners() {
    const chkApps = shadowRoot.getElementById('modal-chk-apps-bar');
    if (chkApps) {
      chkApps.addEventListener('change', () => {
        saveSettings({ showAppsBar: chkApps.checked });
      });
    }

    const posRadios = shadowRoot.querySelectorAll('input[name="hud-pos"]');
    posRadios.forEach((r) => {
      r.addEventListener('change', () => {
        if (r.checked) saveSettings({ position: r.value });
      });
    });

    const themeSelect = shadowRoot.getElementById('select-theme');
    if (themeSelect) {
      themeSelect.addEventListener('change', () => {
        saveSettings({ theme: themeSelect.value });
      });
    }

    const fontSelect = shadowRoot.getElementById('select-font-size');
    if (fontSelect) {
      fontSelect.addEventListener('change', () => {
        saveSettings({ fontSize: fontSelect.value });
      });
    }

    const chipBoxes = shadowRoot.querySelectorAll('input[data-chip-key]');
    chipBoxes.forEach((cb) => {
      cb.addEventListener('change', () => {
        const key = cb.getAttribute('data-chip-key');
        const newChips = { ...currentSettings.chips, [key]: cb.checked };
        saveSettings({ chips: newChips });
      });
    });

    const btnSaveModalExcluded = shadowRoot.getElementById('modal-btn-save-excluded');
    const txtModalExcluded = shadowRoot.getElementById('modal-txt-excluded');
    if (btnSaveModalExcluded && txtModalExcluded) {
      btnSaveModalExcluded.addEventListener('click', () => {
        const raw = txtModalExcluded.value || '';
        const list = raw.split(/[,\n]/).map(s => s.trim().toLowerCase()).filter(Boolean);
        saveSettings({ excludedUrls: list });
        showToast('Padrões de exclusão salvos!');
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 6. EXPORT ENGINES (EXCEL/SHEETS, CSV, MARKDOWN, PDF)
  // ---------------------------------------------------------------------------

  function getExportRows() {
    const rows = [
      { categoria: 'Geral', metrica: 'URL da Página', valor: window.location.href, status: 'Auditada' },
      { 
        categoria: 'Geral', 
        metrica: 'Status HTTP', 
        valor: state.hasRedirect ? `200 OK (${state.redirectCount} redirect(s) na navegação - ${state.redirectDuration}ms)` : '200 OK (Direto)', 
        status: state.hasRedirect ? 'COM REDIRECT' : 'DIRETO' 
      },
      { categoria: 'Metatags', metrica: 'Title', valor: `${state.title} (${state.titleLength} caracteres)`, status: state.titleStatus.toUpperCase() },
      { categoria: 'Metatags', metrica: 'Meta Description', valor: `${state.description || 'Ausente'} (${state.descriptionLength} caracteres)`, status: state.descriptionStatus.toUpperCase() },
      { categoria: 'Metatags', metrica: 'Canonical', valor: state.canonical || 'Ausente', status: state.canonicalText },
      { categoria: 'Metatags', metrica: 'Meta Robots', valor: state.robots, status: state.robotsStatus.toUpperCase() },
      { 
        categoria: 'Rastreabilidade', 
        metrica: 'Robots.txt (Googlebot)', 
        valor: state.robotsTxt?.isBlocked ? `Bloqueada (${state.robotsTxt.matchedRule || 'Disallow'})` : 'Liberada para rastreamento', 
        status: state.robotsTxt?.isBlocked ? 'BLOQUEADA' : (state.robotsTxt?.exists === false ? 'SEM ROBOTS.TXT' : 'PERMITIDO') 
      },
      { categoria: 'Metatags', metrica: 'Viewport', valor: state.viewport || 'Ausente', status: state.viewportStatus.toUpperCase() },
      { categoria: 'Estrutura', metrica: 'Headings H1', valor: state.h1List.join(' | ') || 'Ausente', status: `${state.h1List.length} tag(s)` },
      { categoria: 'Estrutura', metrica: 'Presença em Sitemap', valor: state.sitemapResult?.listed ? `Sim (${state.sitemapResult.sitemapUrl})` : 'Não listada', status: state.sitemapResult?.listed ? 'OK' : 'ALERTA' },
      { categoria: 'Estrutura', metrica: 'Schemas Encontrados', valor: state.schemas.join(', ') || 'Nenhum', status: `${state.schemas.length} tipos` },
      { categoria: 'Estrutura', metrica: 'Iframes Embutidos', valor: `${state.iframesCount} iframe(s)`, status: state.iframesCount === 0 ? 'DOM LIMPO (0 IFRAMES)' : `ATENÇÃO (${state.iframesCount} DETECTADOS)` },
      { categoria: 'Performance', metrica: 'Tamanho HTML', valor: state.htmlFormatted, status: `${state.htmlBytes} bytes` },
      { categoria: 'Performance', metrica: 'TTFB', valor: state.vitals.ttfb !== null ? `${state.vitals.ttfb} ms` : '-', status: state.vitals.ttfb < 800 ? 'BOM' : 'ATENÇÃO' },
      { categoria: 'Performance', metrica: 'FCP', valor: state.vitals.fcp !== null ? `${state.vitals.fcp} ms` : '-', status: state.vitals.fcp < 1800 ? 'BOM' : 'ATENÇÃO' },
      { categoria: 'Performance', metrica: 'LCP', valor: state.vitals.lcp !== null ? `${state.vitals.lcp} ms` : '-', status: state.vitals.lcp < 2500 ? 'BOM' : 'ATENÇÃO' },
      { categoria: 'Performance', metrica: 'CLS', valor: String(state.vitals.cls), status: state.vitals.cls < 0.1 ? 'BOM' : 'ATENÇÃO' },
      { categoria: 'Performance', metrica: 'INP (Último)', valor: state.vitals.inp !== null ? `${state.vitals.inp} ms` : '-', status: state.vitals.inp !== null ? (state.vitals.inp <= 200 ? 'BOM' : (state.vitals.inp <= 500 ? 'ATENÇÃO' : 'RUIM')) : '-' },
      { categoria: 'Performance', metrica: 'INP (Pior da Sessão)', valor: state.vitals.worstInp !== null ? `${state.vitals.worstInp} ms` : '-', status: state.vitals.worstInp !== null ? (state.vitals.worstInp <= 200 ? 'BOM' : (state.vitals.worstInp <= 500 ? 'ATENÇÃO' : 'RUIM')) : '-' },
      { categoria: 'Performance', metrica: 'Interações INP Registradas', valor: `${state.vitals.interactions.length} evento(s)`, status: 'OK' },
      { categoria: 'Assets Pesados', metrica: 'Imagens > 100 KB', valor: `${state.heavyAssets.images.length} arquivo(s)`, status: state.heavyAssets.images.map(i => `${i.fileName} (${i.formatted})`).join(', ') || 'Nenhum' },
      { categoria: 'Assets Pesados', metrica: 'JavaScript > 850 KB', valor: `${state.heavyAssets.js.length} arquivo(s)`, status: state.heavyAssets.js.map(i => `${i.fileName} (${i.formatted})`).join(', ') || 'Nenhum' },
      { categoria: 'Assets Pesados', metrica: 'CSS > 250 KB', valor: `${state.heavyAssets.css.length} arquivo(s)`, status: state.heavyAssets.css.map(i => `${i.fileName} (${i.formatted})`).join(', ') || 'Nenhum' },
      { categoria: 'Assets Pesados', metrica: 'Fontes > 100 KB', valor: `${state.heavyAssets.fonts.length} arquivo(s)`, status: state.heavyAssets.fonts.map(i => `${i.fileName} (${i.formatted})`).join(', ') || 'Nenhum' }
    ];

    if (state.variants && state.variants.length > 0) {
      state.variants.forEach(v => {
        rows.push({
          categoria: 'Variantes URL',
          metrica: v.type,
          valor: `${v.status} (${v.url})`,
          status: v.redirectLocation ? `Redireciona para: ${v.redirectLocation}` : (v.status === 200 ? 'Alerta: Responde 200' : v.statusText)
        });
      });
    }

    if (state.vitals.interactions && state.vitals.interactions.length > 0) {
      state.vitals.interactions.forEach(item => {
        rows.push({
          categoria: 'Interações (INP)',
          metrica: `#${item.id} ${item.eventType} (${item.time})`,
          valor: `${item.duration}ms [Entrada:${item.inputDelay}ms | Proc:${item.processingTime}ms | Render:${item.presentationDelay}ms]`,
          status: `${item.status} - ${item.elementDescriptor} [${item.targetSelector}]`
        });
      });
    }

    return rows;
  }

  async function copyToClipboard() {
    const rows = getExportRows();

    const header = ['Categoria', 'Métrica', 'Valor', 'Status / Detalhes'].join('\t');
    const tsvLines = [header];
    rows.forEach(r => {
      tsvLines.push([r.categoria, r.metrica, r.valor, r.status].join('\t'));
    });
    const tsvContent = tsvLines.join('\n');

    const htmlTable = `
      <table border="1">
        <thead>
          <tr>
            <th>Categoria</th><th>Métrica</th><th>Valor</th><th>Status / Detalhes</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `<tr><td>${escapeHtml(r.categoria)}</td><td>${escapeHtml(r.metrica)}</td><td>${escapeHtml(r.valor)}</td><td>${escapeHtml(r.status)}</td></tr>`).join('')}
        </tbody>
      </table>
    `;

    try {
      if (navigator.clipboard && window.ClipboardItem) {
        const textBlob = new Blob([tsvContent], { type: 'text/plain' });
        const htmlBlob = new Blob([htmlTable], { type: 'text/html' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': textBlob,
            'text/html': htmlBlob
          })
        ]);
      } else {
        await navigator.clipboard.writeText(tsvContent);
      }
      showToast('Copiado! Pronto para colar no Excel ou Google Sheets (Ctrl+V)');
    } catch (err) {
      const ta = document.createElement('textarea');
      ta.value = tsvContent;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('Copiado! Pronto para colar no Excel / Google Sheets');
    }
  }

  function exportCsv() {
    const rows = getExportRows();
    const headers = ['Categoria', 'Métrica', 'Valor', 'Status / Detalhes'];
    
    function escapeCsv(str) {
      if (str === null || str === undefined) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    }

    const csvLines = [headers.map(escapeCsv).join(';')];
    rows.forEach(r => {
      csvLines.push([escapeCsv(r.categoria), escapeCsv(r.metrica), escapeCsv(r.valor), escapeCsv(r.status)].join(';'));
    });

    const csvContent = '\uFEFF' + csvLines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const domain = window.location.hostname.replace(/[^a-z0-9]/gi, '_');
    link.href = url;
    link.download = `SEO_Audit_${domain}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Download do CSV iniciado com sucesso!');
  }

  function exportMarkdown() {
    const rows = getExportRows();
    let md = `# Relatório de Auditoria SEO Subtitles v2.0\n\n`;
    md += `**URL Auditada:** ${window.location.href}  \n`;
    md += `**Data da Auditoria:** ${new Date().toLocaleString()}  \n\n`;
    md += `| Categoria | Métrica | Valor | Status / Detalhes |\n`;
    md += `| :--- | :--- | :--- | :--- |\n`;

    rows.forEach(r => {
      const cat = r.categoria.replace(/\|/g, '\\|');
      const met = r.metrica.replace(/\|/g, '\\|');
      const val = r.valor.replace(/\|/g, '\\|');
      const st = r.status.replace(/\|/g, '\\|');
      md += `| ${cat} | ${met} | ${val} | ${st} |\n`;
    });

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const domain = window.location.hostname.replace(/[^a-z0-9]/gi, '_');
    link.href = url;
    link.download = `SEO_Audit_${domain}_${new Date().toISOString().slice(0, 10)}.md`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Download do relatório em Markdown iniciado!');
  }

  function exportPdf() {
    const printWindow = window.open('', '_blank', 'width=900,height=750');
    if (!printWindow) {
      alert('Por favor, autorize a abertura de popups para gerar o PDF de impressão.');
      return;
    }

    const rows = getExportRows();
    const rowsHtml = rows.map(r => `
      <tr>
        <td style="padding:8px; border:1px solid #cbd5e1; font-weight:600; color:#334155;">${escapeHtml(r.categoria)}</td>
        <td style="padding:8px; border:1px solid #cbd5e1; color:#0f172a;">${escapeHtml(r.metrica)}</td>
        <td style="padding:8px; border:1px solid #cbd5e1; word-break:break-all;">${escapeHtml(r.valor)}</td>
        <td style="padding:8px; border:1px solid #cbd5e1; font-weight:600;">${escapeHtml(r.status)}</td>
      </tr>
    `).join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Relatório de Auditoria SEO v2.0 - ${escapeHtml(window.location.hostname)}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; padding: 30px; color: #0f172a; line-height: 1.5; }
          h1 { margin-bottom: 4px; font-size: 22px; color: #0f172a; }
          .meta { font-size: 13px; color: #64748b; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
          th { background: #f1f5f9; padding: 10px; text-align: left; border: 1px solid #cbd5e1; font-weight: 700; }
          @media print { body { padding: 0; } button { display: none; } }
        </style>
      </head>
      <body>
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <h1>Relatório de Auditoria SEO Subtitles v2.0</h1>
          <button onclick="window.print()" style="padding:8px 16px; background:#0284c7; color:#fff; border:none; border-radius:6px; font-weight:600; cursor:pointer;">Imprimir / Salvar PDF</button>
        </div>
        <div class="meta">
          <strong>URL:</strong> ${escapeHtml(window.location.href)}<br>
          <strong>Data da Auditoria:</strong> ${new Date().toLocaleString()}
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:15%;">Categoria</th>
              <th style="width:20%;">Métrica</th>
              <th style="width:40%;">Valor / Dados</th>
              <th style="width:25%;">Status / Diagnóstico</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
        <script>
          window.onload = function() { setTimeout(function() { window.print(); }, 400); };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  }

  // ---------------------------------------------------------------------------
  // 7. SETTINGS STORAGE & LISTENERS
  // ---------------------------------------------------------------------------

  function loadSettings() {
    if (!isContextValid()) return;
    try {
      const storageArea = chrome.storage.sync || chrome.storage.local;
      storageArea.get(['seo_subtitles_settings'], (result) => {
        if (!isContextValid()) return;
        if (result && result.seo_subtitles_settings) {
          currentSettings = {
            ...DEFAULT_SETTINGS,
            ...result.seo_subtitles_settings,
            chips: {
              ...DEFAULT_SETTINGS.chips,
              ...(result.seo_subtitles_settings.chips || {})
            }
          };
        }
        updateHudView();
      });
    } catch (e) {
      updateHudView();
    }
  }

  function saveSettings(partial) {
    currentSettings = { ...currentSettings, ...partial };
    if (!isContextValid()) {
      updateHudView();
      if (state.isModalOpen) renderModalContent();
      return;
    }
    try {
      const storageArea = chrome.storage.sync || chrome.storage.local;
      storageArea.set({ seo_subtitles_settings: currentSettings });
    } catch (e) {}
    updateHudView();
    if (state.isModalOpen) renderModalContent();
  }

  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (!isContextValid()) return;
      if (changes.seo_subtitles_settings) {
        currentSettings = {
          ...DEFAULT_SETTINGS,
          ...changes.seo_subtitles_settings.newValue,
          chips: {
            ...DEFAULT_SETTINGS.chips,
            ...(changes.seo_subtitles_settings.newValue?.chips || {})
          }
        };
        updateHudView();
        if (state.isModalOpen) renderModalContent();
      }
      if (changes.google_incident_state || changes.google_feed_state) {
        fetchGoogleAlertsState();
      }
    });
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'SPA_URL_CHANGED') {
      handleSpaRouteTransition(request.newUrl || window.location.href);
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'SETTINGS_UPDATED') {
      currentSettings = {
        ...DEFAULT_SETTINGS,
        ...request.settings,
        chips: {
          ...DEFAULT_SETTINGS.chips,
          ...(request.settings?.chips || {})
        }
      };
      updateHudView();
      if (state.isModalOpen) renderModalContent();
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'TOGGLE_SUBTITLES') {
      currentSettings.visible = !currentSettings.visible;
      saveSettings({ visible: currentSettings.visible });
      sendResponse({ visible: currentSettings.visible });
      return;
    }
    if (request.action === 'COPY_ALL_DATA') {
      copyToClipboard();
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'EXPORT_CSV') {
      exportCsv();
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'EXPORT_MD') {
      exportMarkdown();
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'EXPORT_PDF') {
      exportPdf();
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'GET_AUDIT_SUMMARY') {
      sendResponse({ state, settings: currentSettings });
      return;
    }
  });

  // ---------------------------------------------------------------------------
  // 8. UTILITIES & CSS
  // ---------------------------------------------------------------------------

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCssStyles() {
    // Fetches full stylesheet or uses embedded rules
    return `
      :host {
        all: initial;
        position: static;
        z-index: 2147483647;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
      }
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

      .theme-cinema {
        --bg-hud: rgba(10, 10, 14, 0.92);
        --border-hud: rgba(250, 204, 21, 0.4);
        --text-main: #f8fafc;
        --text-muted: #94a3b8;
        --accent: #facc15;
        --accent-rgb: 250, 204, 21;
        --chip-bg: rgba(255, 255, 255, 0.08);
        --good: #10b981;
        --warn: #f59e0b;
        --danger: #ef4444;
        --modal-bg: #0f172a;
        --modal-card: #1e293b;
        --modal-border: #334155;
      }
      .theme-matrix-dark {
        --bg-hud: rgba(8, 14, 26, 0.94);
        --border-hud: rgba(56, 189, 248, 0.35);
        --text-main: #f0fdf4;
        --text-muted: #64748b;
        --accent: #38bdf8;
        --accent-rgb: 56, 189, 248;
        --chip-bg: rgba(56, 189, 248, 0.1);
        --good: #22c55e;
        --warn: #eab308;
        --danger: #f43f5e;
        --modal-bg: #0a0f1d;
        --modal-card: #111a2e;
        --modal-border: #1e293b;
      }
      .theme-oled {
        --bg-hud: #000000;
        --border-hud: #262626;
        --text-main: #ffffff;
        --text-muted: #737373;
        --accent: #fbbf24;
        --accent-rgb: 251, 191, 36;
        --chip-bg: #171717;
        --good: #4ade80;
        --warn: #fde047;
        --danger: #f87171;
        --modal-bg: #0a0a0a;
        --modal-card: #141414;
        --modal-border: #262626;
      }
      .theme-frosted {
        --bg-hud: rgba(255, 255, 255, 0.88);
        --border-hud: rgba(0, 0, 0, 0.15);
        --text-main: #0f172a;
        --text-muted: #475569;
        --accent: #2563eb;
        --accent-rgb: 37, 99, 235;
        --chip-bg: rgba(0, 0, 0, 0.06);
        --good: #059669;
        --warn: #d97706;
        --danger: #dc2626;
        --modal-bg: #f8fafc;
        --modal-card: #ffffff;
        --modal-border: #e2e8f0;
      }

      .font-small { --font-base: 11px; --font-badge: 10px; }
      .font-medium { --font-base: 13px; --font-badge: 11px; }
      .font-large { --font-base: 15px; --font-badge: 12px; }

      .seo-subtitle-wrapper {
        position: fixed;
        z-index: 2147483647;
        pointer-events: none;
        transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        display: flex;
        justify-content: center;
        align-items: center;
      }
      .pos-bottom-center { bottom: 16px; left: 0; right: 0; margin: 0 auto; }
      .pos-bottom-bar { bottom: 0; left: 0; right: 0; width: 100%; }
      .pos-bottom-bar .seo-subtitle-bar { border-radius: 0; max-width: 100%; width: 100%; border-left:none; border-right:none; border-bottom:none; }
      .pos-top-bar { top: 0; left: 0; right: 0; width: 100%; }
      .pos-top-bar .seo-subtitle-bar { border-radius: 0; max-width: 100%; width: 100%; border-left:none; border-right:none; border-top:none; }
      .pos-floating-pill { bottom: 24px; right: 24px; justify-content: flex-end; }

      .seo-subtitle-bar {
        pointer-events: auto;
        background: var(--bg-hud);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        border: 1px solid var(--border-hud);
        box-shadow: 0 10px 30px -5px rgba(0, 0, 0, 0.5), 0 0 15px rgba(var(--accent-rgb), 0.15);
        border-radius: 30px;
        padding: 6px 14px;
        display: inline-flex;
        flex-direction: column;
        gap: 0;
        font-size: var(--font-base);
        color: var(--text-main);
        max-width: 95vw;
        user-select: none;
        cursor: pointer;
        box-sizing: border-box;
        min-height: 38px;
        transition: box-shadow 0.25s ease, border-color 0.25s ease, border-radius 0.25s ease;
      }
      .seo-subtitle-bar.is-unfolded {
        border-radius: 18px;
        padding: 6px 14px 8px;
        box-shadow: 0 14px 35px -5px rgba(0, 0, 0, 0.6), 0 0 20px rgba(var(--accent-rgb), 0.25);
        border-color: rgba(var(--accent-rgb), 0.5);
      }

      .hud-main-row {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        height: 26px;
        box-sizing: border-box;
      }

      .hud-brand {
        display: flex;
        align-items: center;
        gap: 5px;
        color: var(--accent);
        padding-right: 6px;
        border-right: 1px solid rgba(255, 255, 255, 0.15);
        flex-shrink: 0;
      }

      .hud-brand-text {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.4px;
        opacity: 0.9;
        text-transform: uppercase;
        white-space: nowrap;
      }

      .hud-radar-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--good);
        display: inline-block;
        box-shadow: 0 0 8px var(--good);
        animation: hudPulse 2s infinite ease-in-out;
      }
      @keyframes hudPulse {
        0% { transform: scale(0.9); opacity: 0.8; }
        50% { transform: scale(1.2); opacity: 1; box-shadow: 0 0 12px var(--good); }
        100% { transform: scale(0.9); opacity: 0.8; }
      }

      .hud-chips-primary {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        box-sizing: border-box;
        height: 26px;
      }

      /* Secondary Row (Unfolded options) */
      .hud-secondary-row {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 6px;
        width: 100%;
        padding-top: 5px;
        margin-top: 4px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        box-sizing: border-box;
        animation: hudUnfoldIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes hudUnfoldIn {
        from { opacity: 0; transform: translateY(-4px); }
        to { opacity: 1; transform: translateY(0); }
      }

      .hud-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: var(--chip-bg);
        height: 22px;
        line-height: 22px;
        padding: 0 8px;
        border-radius: 11px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        font-size: var(--font-badge);
        font-weight: 500;
        color: var(--text-main);
        box-sizing: border-box;
        white-space: nowrap;
        flex-shrink: 0;
        cursor: pointer;
      }
      .hud-chip:hover { border-color: rgba(var(--accent-rgb), 0.4); background: rgba(255, 255, 255, 0.12); }
      .chip-label { color: var(--text-muted); font-size: 0.88em; text-transform: uppercase; letter-spacing: 0.4px; line-height: 1; }
      .chip-val { font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1; display: inline-block; white-space: nowrap; }

      /* Espaço reservado estável para impedir alteração de largura e altura */
      .chip-val-ttfb { min-width: 44px; text-align: right; }
      .chip-val-fcp { min-width: 32px; text-align: right; }
      .chip-val-lcp { min-width: 32px; text-align: right; }
      .chip-val-cls { min-width: 28px; text-align: right; }
      .chip-val-inp { min-width: 42px; text-align: right; }
      .chip-val-status { min-width: 52px; text-align: center; }
      .chip-val-len { min-width: 28px; text-align: right; }
      .chip-val-html { min-width: 46px; text-align: right; }
      .chip-val-heavy { min-width: 14px; text-align: center; }
      .chip-val-variants { min-width: 56px; text-align: center; }
      .chip-val-canon { min-width: 38px; text-align: center; }
      .chip-val-sitemap { min-width: 52px; text-align: center; }
      .chip-val-robots { min-width: 44px; text-align: center; }
      .chip-val-robots-txt { min-width: 44px; text-align: center; }
      .chip-val-headings { min-width: 54px; text-align: center; }
      .chip-val-schema { min-width: 42px; text-align: center; }

      .chip-good { color: var(--good); }
      .chip-warn { color: var(--warn); }
      .chip-danger { color: var(--danger); }

      .hud-actions {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: 4px;
        padding-left: 6px;
        border-left: 1px solid rgba(255, 255, 255, 0.15);
      }
      .hud-btn {
        background: transparent;
        border: none;
        cursor: pointer;
        color: var(--text-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 4px 6px;
        border-radius: 8px;
        font-size: 11px;
        font-weight: 600;
        gap: 3px;
        transition: all 0.15s ease;
      }
      .hud-btn:hover { color: var(--text-main); background: rgba(255, 255, 255, 0.1); }
      
      /* Botão Cafezinho Afiliado (Monocromático exceto 15h-17h colorido) */
      .hud-btn-coffee {
        position: relative;
        text-decoration: none;
        font-size: 13px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 3px 5px;
        border-radius: 6px;
        border: 1px solid transparent;
        cursor: pointer;
        transition: transform 0.2s ease, filter 0.3s ease, background 0.3s ease, border-color 0.3s ease;
      }
      .hud-btn-coffee.is-coffee-mono {
        filter: grayscale(100%) opacity(0.65);
      }
      .hud-btn-coffee.is-coffee-mono:hover {
        filter: grayscale(60%) opacity(0.95);
        background: rgba(255, 255, 255, 0.08);
        transform: scale(1.12);
      }
      .hud-btn-coffee.is-coffee-time {
        filter: none;
        background: rgba(245, 158, 11, 0.18);
        border-color: rgba(245, 158, 11, 0.45);
        animation: coffeeGlow 2.5s infinite alternate ease-in-out;
      }
      .hud-btn-coffee.is-coffee-time:hover {
        transform: scale(1.18) rotate(6deg);
        background: rgba(245, 158, 11, 0.3);
        box-shadow: 0 0 10px rgba(245, 158, 11, 0.5);
      }
      @keyframes coffeeGlow {
        0% { box-shadow: 0 0 4px rgba(245, 158, 11, 0.25); border-color: rgba(245, 158, 11, 0.35); }
        100% { box-shadow: 0 0 12px rgba(245, 158, 11, 0.65); border-color: rgba(245, 158, 11, 0.8); }
      }
      .hud-btn-coffee:hover::after {
        content: "Que tal um cafezinho? Link afiliado";
        position: absolute;
        bottom: calc(100% + 7px);
        right: 0;
        white-space: nowrap;
        background: #0f172a;
        color: #f8fafc;
        font-size: 11px;
        font-weight: 600;
        padding: 5px 9px;
        border-radius: 6px;
        border: 1px solid rgba(245, 158, 11, 0.4);
        box-shadow: 0 4px 14px rgba(0,0,0,0.45);
        pointer-events: none;
        z-index: 2147483647;
      }

      .hud-btn-copy {
        background: rgba(var(--accent-rgb), 0.15);
        color: var(--accent);
        border: 1px solid rgba(var(--accent-rgb), 0.3);
        padding: 3px 6px;
        font-size: 12px;
        line-height: 1;
      }
      .hud-btn-copy:hover { background: rgba(var(--accent-rgb), 0.25); color: #ffffff; transform: scale(1.08); }

      /* Botão da Seta (Unfold) */
      .hud-btn-unfold {
        color: var(--accent);
        font-size: 13px;
        padding: 2px 6px;
        border-radius: 6px;
        line-height: 1;
        border: 1px solid transparent;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .hud-btn-unfold:hover {
        background: rgba(var(--accent-rgb), 0.2);
        border-color: rgba(var(--accent-rgb), 0.35);
        color: #fff;
        transform: scale(1.1);
      }
      .hud-btn-unfold.active {
        background: rgba(var(--accent-rgb), 0.22);
        border-color: rgba(var(--accent-rgb), 0.4);
        color: #fff;
      }
      .hud-unfold-arrow {
        display: inline-block;
        font-weight: 800;
        transition: transform 0.2s ease;
      }

      .seo-minimized-pill {
        position: fixed;
        bottom: 20px;
        right: 20px;
        z-index: 2147483647;
        background: var(--bg-hud);
        backdrop-filter: blur(12px);
        border: 1px solid var(--border-hud);
        border-radius: 20px;
        padding: 6px 12px;
        color: var(--accent);
        cursor: pointer;
        box-shadow: 0 4px 15px rgba(0,0,0,0.4);
        font-size: 11px;
        font-weight: 700;
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .seo-toast {
        position: fixed;
        bottom: 60px;
        left: 50%;
        transform: translateX(-50%) translateY(20px);
        background: #0f172a;
        border: 1px solid #10b981;
        color: #f8fafc;
        padding: 8px 18px;
        border-radius: 30px;
        font-size: 13px;
        font-weight: 600;
        box-shadow: 0 10px 25px rgba(0,0,0,0.6);
        z-index: 2147483647;
        opacity: 0;
        pointer-events: none;
        transition: all 0.25s ease;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .seo-toast.show { transform: translateX(-50%) translateY(0); opacity: 1; }

      .seo-modal-overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.7);
        backdrop-filter: blur(8px);
        z-index: 2147483647;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s ease;
      }
      .seo-modal-overlay.open { opacity: 1; pointer-events: auto; }

      .seo-modal {
        background: var(--modal-bg);
        border: 1px solid var(--modal-border);
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7);
        border-radius: 16px;
        width: 100%;
        max-width: 980px;
        max-height: 88vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        color: var(--text-main);
        animation: modalPop 0.25s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes modalPop {
        0% { transform: scale(0.96) translateY(10px); opacity: 0; }
        100% { transform: scale(1) translateY(0); opacity: 1; }
      }

      .modal-header {
        padding: 16px 20px;
        background: rgba(255, 255, 255, 0.02);
        border-bottom: 1px solid var(--modal-border);
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .modal-title-wrap { display: flex; align-items: center; gap: 10px; }
      .modal-title { font-size: 17px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; gap: 8px; }
      .modal-subtitle { font-size: 12px; color: var(--text-muted); max-width: 500px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .modal-close-btn {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.1);
        color: var(--text-muted);
        font-size: 16px;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .modal-close-btn:hover { background: rgba(255, 255, 255, 0.15); color: #fff; }

      .modal-action-bar {
        padding: 10px 20px;
        background: rgba(0, 0, 0, 0.2);
        border-bottom: 1px solid var(--modal-border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
      }
      .action-buttons-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .action-btn {
        background: var(--modal-card);
        border: 1px solid var(--modal-border);
        color: var(--text-main);
        padding: 6px 12px;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
      }
      .action-btn:hover { border-color: var(--accent); background: rgba(255, 255, 255, 0.08); }
      .action-btn-primary { background: var(--accent); color: #0f172a; border-color: var(--accent); }
      .action-btn-primary:hover { filter: brightness(1.1); color: #000; }

      .modal-tabs {
        display: flex;
        border-bottom: 1px solid var(--modal-border);
        background: rgba(0, 0, 0, 0.1);
        overflow-x: auto;
        scrollbar-width: none;
      }
      .modal-tab {
        padding: 10px 16px;
        border: none;
        background: transparent;
        color: var(--text-muted);
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        border-bottom: 2px solid transparent;
        white-space: nowrap;
      }
      .modal-tab:hover { color: var(--text-main); }
      .modal-tab.active { color: var(--accent); border-bottom-color: var(--accent); background: rgba(255, 255, 255, 0.02); }

      .modal-body { padding: 20px; overflow-y: auto; flex: 1; }
      .tab-pane { display: none; }
      .tab-pane.active { display: block; }

      .audit-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px; margin-bottom: 16px; }
      .audit-card { background: var(--modal-card); border: 1px solid var(--modal-border); border-radius: 10px; padding: 14px; }
      .audit-card-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-muted); margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; }
      .audit-card-value { font-size: 14px; color: var(--text-main); word-break: break-word; line-height: 1.4; }
      .audit-counter { font-size: 11px; padding: 2px 6px; border-radius: 10px; font-weight: 700; }
      .counter-good { background: rgba(16, 185, 129, 0.2); color: var(--good); }
      .counter-warn { background: rgba(245, 158, 11, 0.2); color: var(--warn); }
      .counter-danger { background: rgba(239, 68, 68, 0.2); color: var(--danger); }

      .audit-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; }
      .audit-table th { text-align: left; padding: 8px 10px; background: rgba(0, 0, 0, 0.25); color: var(--text-muted); font-weight: 600; border-bottom: 1px solid var(--modal-border); }
      .audit-table td { padding: 8px 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.05); color: var(--text-main); vertical-align: middle; }
      .audit-table tr:hover td { background: rgba(255, 255, 255, 0.02); }
      .url-truncate { max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: inline-block; vertical-align: middle; }

      .badge-status { display: inline-block; padding: 2px 7px; border-radius: 6px; font-size: 11px; font-weight: 700; }
      .badge-200 { background: rgba(16, 185, 129, 0.2); color: var(--good); border: 1px solid rgba(16, 185, 129, 0.4); }
      .badge-300 { background: rgba(245, 158, 11, 0.2); color: var(--warn); border: 1px solid rgba(245, 158, 11, 0.4); }
      .badge-400, .badge-500 { background: rgba(239, 68, 68, 0.2); color: var(--danger); border: 1px solid rgba(239, 68, 68, 0.4); }

      .vitals-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
      .vital-card { background: var(--modal-card); border: 1px solid var(--modal-border); border-radius: 10px; padding: 12px; text-align: center; }
      .vital-metric { font-size: 20px; font-weight: 800; margin: 6px 0; }
      .vital-name { font-size: 12px; font-weight: 700; color: var(--text-muted); }
      .vital-desc { font-size: 10px; color: var(--text-muted); }

      .settings-section-title { font-size: 13px; font-weight: 700; margin: 14px 0 8px; color: var(--accent); }
      .settings-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; margin-bottom: 14px; }
      .settings-label { display: flex; align-items: center; gap: 8px; font-size: 12px; cursor: pointer; background: var(--modal-card); padding: 8px 12px; border-radius: 8px; border: 1px solid var(--modal-border); }
      .settings-label:hover { border-color: var(--accent); }
      .settings-label input[type="checkbox"], .settings-label input[type="radio"] { accent-color: var(--accent); width: 15px; height: 15px; cursor: pointer; }
      .settings-select { background: var(--modal-card); color: var(--text-main); border: 1px solid var(--modal-border); padding: 6px 10px; border-radius: 8px; font-size: 12px; outline: none; cursor: pointer; }

      /* Google Alerts & Apps Bar inline CSS */
      .hud-alerts-slot { display: inline-flex; align-items: center; gap: 4px; }
      .hud-alerts-slot:empty { display: none; }
      .hud-apps-checkbox-label { display: inline-flex; align-items: center; gap: 4px; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 2px 7px; font-size: 10px; font-weight: 700; letter-spacing: 0.3px; color: var(--text-muted); cursor: pointer; transition: all 0.15s ease; user-select: none; }
      .hud-apps-checkbox-label:hover { background: rgba(255, 255, 255, 0.12); color: var(--text-main); border-color: rgba(var(--accent-rgb), 0.4); }
      .hud-apps-checkbox-label.is-active, .hud-apps-checkbox-label:has(input:checked) { background: rgba(var(--accent-rgb), 0.15); border-color: rgba(var(--accent-rgb), 0.45); color: var(--accent); }
      .hud-apps-checkbox-label input[type="checkbox"] { accent-color: var(--accent); cursor: pointer; width: 12px; height: 12px; margin: 0; }
      .apps-label-text { line-height: 1; white-space: nowrap; }

      .google-alerts-group { margin-right: 4px; }
      .hud-alert-btn { background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 12px; padding: 2px 6px; display: inline-flex; align-items: center; justify-content: center; gap: 0; cursor: pointer; color: #fff; transition: all 0.2s ease; }
      .hud-alert-btn:hover { transform: scale(1.1); }
      .alert-bomb { border-color: rgba(239, 68, 68, 0.5); background: rgba(239, 68, 68, 0.15); }
      .alert-gold { border-color: rgba(250, 204, 21, 0.5); background: rgba(250, 204, 21, 0.15); }
      .alert-badge-text { font-size: 10px; letter-spacing: 0.3px; }
      .pulse-danger { display: inline-block; animation: bombPulse 1.5s infinite ease-in-out; }
      @keyframes bombPulse { 0% { transform: scale(1); filter: drop-shadow(0 0 2px #ef4444); } 50% { transform: scale(1.15); filter: drop-shadow(0 0 8px #ef4444); } 100% { transform: scale(1); filter: drop-shadow(0 0 2px #ef4444); } }
      .sparkle-shine { display: inline-block; animation: goldShine 2s infinite ease-in-out; }
      @keyframes goldShine { 0% { filter: brightness(1) drop-shadow(0 0 1px #facc15); } 50% { filter: brightness(1.3) drop-shadow(0 0 8px #facc15); } 100% { filter: brightness(1) drop-shadow(0 0 1px #facc15); } }

      .seo-apps-bar { margin-bottom: 6px; background: var(--bg-hud); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid var(--border-hud); border-radius: 20px; padding: 4px 10px; display: inline-flex; align-items: center; gap: 6px; font-size: 11px; box-shadow: 0 4px 15px rgba(0, 0, 0, 0.4); pointer-events: auto; }
      .apps-bar-label { font-size: 9px; font-weight: 800; letter-spacing: 0.5px; color: var(--accent); padding-right: 4px; border-right: 1px solid rgba(255, 255, 255, 0.15); }
      .app-btn { background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 3px 7px; color: var(--text-main); text-decoration: none; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; transition: all 0.15s ease; }
      .app-btn:hover { background: rgba(255, 255, 255, 0.12); border-color: var(--accent); }
      .app-btn-active { background: rgba(16, 185, 129, 0.15); border-color: rgba(16, 185, 129, 0.4); color: #34d399; }
      .app-btn-frog { background: rgba(34, 197, 94, 0.1); border-color: rgba(34, 197, 94, 0.3); }
      .app-btn-group { display: inline-flex; align-items: center; }
      .app-btn-group .app-btn:first-child { border-top-right-radius: 0; border-bottom-right-radius: 0; border-right: none; }
      .app-btn-gear { padding: 3px 6px; font-size: 10px; border-top-left-radius: 0; border-bottom-left-radius: 0; opacity: 0.8; cursor: pointer; }
      .app-btn-gear:hover { opacity: 1; }
      .app-dropdown-wrap { position: relative; display: inline-block; }
      .app-dropdown-menu { position: absolute; bottom: 110%; left: 0; background: #0f172a; border: 1px solid #334155; border-radius: 8px; box-shadow: 0 10px 25px rgba(0,0,0,0.7); min-width: 220px; padding: 6px; display: none; z-index: 2147483647; }
      .app-dropdown-menu.show { display: block; }
      .dropdown-header { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; padding: 4px 8px; }
      .dropdown-item { display: block; width: 100%; text-align: left; background: transparent; border: none; padding: 6px 8px; color: #f1f5f9; font-size: 11px; border-radius: 4px; cursor: pointer; text-decoration: none; }
      .dropdown-item:hover { background: #1e293b; color: #facc15; }
      .dropdown-divider { height: 1px; background: #1e293b; margin: 4px 0; }

      .headings-tree-list { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
      .heading-tree-item { display: flex; align-items: center; gap: 8px; background: var(--modal-card); border: 1px solid var(--modal-border); padding: 6px 12px; border-radius: 8px; font-size: 12px; }
      .heading-has-issue { border-color: rgba(239, 68, 68, 0.4); background: rgba(239, 68, 68, 0.05); }
      .heading-tag-pill { font-weight: 800; font-size: 11px; padding: 2px 6px; border: 1px solid; border-radius: 4px; }
      .heading-text-content { flex: 1; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .heading-empty { color: var(--danger); font-style: italic; }
      .heading-char-count { font-size: 10px; color: var(--text-muted); }
      .heading-issue-badge { font-size: 10px; font-weight: 700; color: #f87171; background: rgba(239, 68, 68, 0.15); padding: 2px 6px; border-radius: 4px; }

      /* Tabela de Interações INP e Exportação */
      .inp-table-wrap {
        max-height: 280px;
        overflow-y: auto;
        overflow-x: auto;
        border: 1px solid var(--modal-border);
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.2);
      }
      .inp-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
        text-align: left;
      }
      .inp-table th {
        background: var(--modal-card);
        color: var(--text-muted);
        padding: 6px 8px;
        font-weight: 700;
        border-bottom: 1px solid var(--modal-border);
        position: sticky;
        top: 0;
        z-index: 2;
        white-space: nowrap;
      }
      .inp-table td {
        padding: 6px 8px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .inp-table tr:hover td {
        background: rgba(255, 255, 255, 0.04);
      }
      .inp-code-pill {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 10px;
        background: rgba(255, 255, 255, 0.08);
        padding: 2px 5px;
        border-radius: 4px;
        color: #38bdf8;
      }
    `;
  }

  // ---------------------------------------------------------------------------
  // 9. INITIALIZATION v2.0
  // ---------------------------------------------------------------------------

  function init() {
    analyzeMetatags();
    analyzeStructuredData();
    analyzeResources();

    initShadowDom();
    loadSettings();

    // Modern Web Resilience (SPAs, Hydration, Web Components)
    setupSpaRouteListener();
    setupDomMutationObserver();

    // Async Non-blocking tasks
    setupPerformanceObservers();
    requestUrlVariants();
    fetchGoogleAlertsState();
    checkSitemap();
    checkRobotsTxt();

    setTimeout(() => {
      analyzeResources();
      updateHudView();
    }, 2500);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    init();
  } else {
    window.addEventListener('DOMContentLoaded', init, { once: true });
  }

})();
