
// Maciota Technical SEO v2.16.0 - Content Script
// Real-time, ultra-lightweight SEO Subtitle HUD & Full Audit Engine

(function () {
  'use strict';

  if (window.top !== window.self) return;
  if (!['http:', 'https:', 'file:'].includes(window.location.protocol)) return;
  if (document.contentType && !document.contentType.includes('html')) return;
  if (document.documentElement && document.documentElement.nodeName.toLowerCase() !== 'html') return;

  if (window.__SEO_SUBTITLES_INITIALIZED__) return;
  window.__SEO_SUBTITLES_INITIALIZED__ = true;

  try { performance.setResourceTimingBufferSize(1000); } catch (_) {}

  let cachedWebPerfLabModule = null;
  let webperfLabLoadingPromise = null;

  const DEFAULT_SETTINGS = {
    visible: true,
    language: 'en',
    measureLiveInp: false,     // Desativado por padrão: mantém a extensão ultra-leve carregando apenas o INP da página
    webperfLabEnabled: false,  // Modo Avançado (WebPerf Lab): carregado sob demanda (lazy) apenas quando ativado
    showAppsBar: false,        // Only loaded/rendered when enabled by user
    isBarUnfolded: false,      // Controlado pela seta de desdobrar (▾ / ▴)
    csvDelimiter: ',',         // v2.4.9: Delimitador CSV (',' para Excel/Sheets EN/US ou ';' para Excel PT/BR)
    persistentGlobal: false,   // v2.6.0: Ativa modo persistente para todos os websites por padrão
    persistentDomains: {},     // v2.6.0: Domínios individuais com modo persistente ativado
    persistentFolder: 'MaciotaSEO', // v2.6.0: Subpasta em Downloads para auto-save contínuo
    persistentSamePageFreq: '24h',   // v2.6.4: Regularidade da mesma página ('always', '1h', '6h', '12h', '24h', '7d', 'never')
    persistentCooldownMin: 2,        // v2.6.4: Intervalo mínimo entre downloads de páginas diferentes em minutos
    persistentSaveInp: true,   // v2.6.0: Salvar log INP quando houver interações
    persistentSaveFullAudit: false, // v2.6.0: Salvar auditoria longa linha-a-linha
    psiApiKey: '',             // v2.6.0: Chave opcional da API PageSpeed Insights / Lighthouse
    position: 'bottom-center', // 'bottom-center', 'bottom-bar', 'top-bar', 'floating-pill'
    fontSize: 'medium',        // 'small', 'medium', 'large'
    theme: 'system',           // 'cinema', 'matrix-dark', 'oled', 'frosted'
    excludedUrls: ['google.com', 'facebook.com', 'instagram.com', 'linkedin.com', 'twitter.com', 'x.com', 'youtube.com'],
    chips: {
      status: true,
      ssl: true,               // v2.4.2: Validação de Certificado SSL / HTTPS
      doctype: true,           // v2.4.5: Tipo de Documento (HTML5 / W3C Quirks Mode)
      lang: true,              // v2.4.5: HTML Lang & Hreflang
      contentType: true,       // v2.4.5: Content-Type / Charset (MIME Type)
      social: true,            // v2.4.5: OpenGraph & Twitter / X Cards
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
      breadcrumbs: true,       // v2.6.2: Presença de Breadcrumbs (Schema.org em todas e Frontend em Conteúdo)
      editorial: true,         // v2.6.2: E-E-A-T em Conteúdo (/blog, /noticias): Autor, Bio, rel=author, Datas
      tags: true,              // v2.5.0: Tags de Rastreamento & Consentimento LGPD
      htmlSize: true,
      heavyAssets: true,
      variants: true
    },
    pomodoroEnabled: false,
    pomodoroAlerts: {
      pulse: true,
      overtime: true,
      sound: true,
      balloonActions: true,
      tabBadge: true
    },
    pomodoroVolume: 70,
    crosstagEnabled: false,
    crosstagPrefix: '++',
    crosstagSuffix: '',
    crosstagUser: '',
    crosstagTabRules: []
  };

  let currentSettings = { ...DEFAULT_SETTINGS };

  let activeThemeSetting = 'system'; // 'system' | 'light' | 'dark'

  function getSystemColorScheme() {
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }

  function getResolvedTheme(setting) {
    if (setting === 'light' || setting === 'dark') return setting;
    return getSystemColorScheme();
  }

  function applyActiveTheme(themeSetting) {
    activeThemeSetting = themeSetting || 'system';
    const resolved = getResolvedTheme(activeThemeSetting);
    if (shadowRoot && shadowRoot.host) {
      shadowRoot.host.setAttribute('data-theme', resolved);
    }
    if (hudContainer) {
      hudContainer.setAttribute('data-theme', resolved);
    }
    if (modalOverlay) {
      modalOverlay.setAttribute('data-theme', resolved);
    }
    const themeSelect = shadowRoot ? shadowRoot.getElementById('maciota-theme-select') : null;
    if (themeSelect && themeSelect.value !== activeThemeSetting) {
      themeSelect.value = activeThemeSetting;
    }
    const modalThemeSelect = shadowRoot ? shadowRoot.getElementById('select-theme') : null;
    if (modalThemeSelect && modalThemeSelect.value !== activeThemeSetting) {
      modalThemeSelect.value = activeThemeSetting;
    }
  }


  const I18N = {
    en: {
      details: 'Details',
      errors: 'errors',
      error: 'error',
      warnings: 'warnings',
      warning: 'warning',
      missing: 'Missing',
      allowed: 'Allowed',
      blocked: 'Blocked',
      differs: 'Differs',
      not_detected: 'Not detected',
      direct_access: 'Direct (200 OK)',
      insecure: 'Insecure',
      valid: 'Valid',
      invalid: 'Invalid',
      listed: 'Listed',
      not_listed: 'Not listed',
      critical: 'Critical',
      incomplete: 'Incomplete',
      nav_findings: 'Findings',
      nav_group_content: 'Content',
      nav_meta: 'Document, HTTP & Metas',
      nav_headings: 'Headings & Hierarchy',
      nav_links: 'Semantic Links',
      nav_editorial: 'Editorial & E-E-A-T',
      nav_group_structure: 'Structure',
      nav_breadcrumbs: 'Breadcrumbs',
      nav_schemas: 'Schema',
      nav_sitemap: 'Sitemap XML',
      nav_variants: 'URL Variants',
      nav_group_perf: 'Performance',
      nav_vitals: 'Core Web Vitals',
      nav_assets: 'Assets, CSS & Media',
      nav_group_other: 'Other',
      nav_tags: 'Tags & Privacy/LGPD',
      nav_tech: 'Technologies (Stack)',
      nav_agentic: 'Agentic Readiness',
      nav_diff: 'History & Diff',
      nav_pomodoro: 'Pomodoro & Tasks',
      nav_crosstags: 'Crosstags (Tickets)',
      nav_scripts: 'Scripts & Commands',
      nav_settings: 'Settings',
      shortcut_hint: 'Shortcut: <strong>Alt + S</strong>',
      copy_excel: 'Copy to Excel',
      export: 'Export',
      download_csv: 'Download CSV',
      download_md: 'Download MD',
      print_pdf: 'Print / PDF',
      csv_separator: 'CSV Separator',
      theme_label: 'Theme',
      theme_system: 'System',
      theme_dark: 'Dark',
      theme_light: 'Light',
      close: 'Close',
      findings_title: 'Page Findings',
      zero_findings_title: '0 errors and 0 warnings on this page',
      zero_findings_desc: 'All audited items comply with technical SEO best practices.',
      badge_err: '✕ Error',
      badge_warn: '! Warning',
      how_to_fix: 'How to fix:',
      scroll_left: 'Scroll metrics left',
      scroll_right: 'Scroll metrics right',
      view_card: 'View Card ➔',
      why_matters: 'Why this matters',
      buy_coffee: '☕ Buy me a coffee ↗',
      coffee_title: '☕ Support the creator — Buy me a coffee',
      lang_label: 'Extension Language',
      lang_desc: 'Automatically follows your browser language or force preferred language.',
      lang_auto: 'Auto (Browser: {detected})',
      lang_en: 'English (Primary)',
      lang_pt: 'Português (Brasil)'
    },
    'pt-BR': {
      details: 'Detalhes',
      errors: 'erros',
      error: 'erro',
      warnings: 'alertas',
      warning: 'alerta',
      missing: 'Ausente',
      allowed: 'Liberado',
      blocked: 'Bloqueado',
      differs: 'Diverge',
      not_detected: 'Não detectada',
      direct_access: 'Acesso Direto (200 OK)',
      insecure: 'Inseguro',
      valid: 'Válido',
      invalid: 'Inválido',
      listed: 'Listada',
      not_listed: 'Não listada',
      critical: 'Crítico',
      incomplete: 'Incompleto',
      nav_findings: 'Achados',
      nav_group_content: 'Conteúdo',
      nav_meta: 'Documento, HTTP & Metas',
      nav_headings: 'Headings & Hierarquia',
      nav_links: 'Links Semânticos',
      nav_editorial: 'Editorial & E-E-A-T',
      nav_group_structure: 'Estrutura',
      nav_breadcrumbs: 'Breadcrumbs',
      nav_schemas: 'Schema',
      nav_sitemap: 'Sitemap XML',
      nav_variants: 'Variantes de URL',
      nav_group_perf: 'Performance',
      nav_vitals: 'Core Web Vitals',
      nav_assets: 'Assets, CSS & Mídia',
      nav_group_other: 'Outras',
      nav_tags: 'Tags & LGPD',
      nav_tech: 'Tecnologias (Stack)',
      nav_agentic: 'Adequação Agentic',
      nav_diff: 'Histórico & Diff',
      nav_pomodoro: 'Pomodoro & Tarefas',
      nav_crosstags: 'Crosstags (Tickets)',
      nav_scripts: 'Scripts & Comandos',
      nav_settings: 'Configurações',
      shortcut_hint: 'Atalho: <strong>Alt + S</strong>',
      copy_excel: 'Copiar para Excel',
      export: 'Exportar',
      download_csv: 'Baixar CSV',
      download_md: 'Baixar MD',
      print_pdf: 'Imprimir / PDF',
      csv_separator: 'Separador CSV',
      theme_label: 'Tema',
      theme_system: 'Sistema',
      theme_dark: 'Escuro',
      theme_light: 'Claro',
      close: 'Fechar',
      findings_title: 'Achados na Página',
      zero_findings_title: '0 erros e 0 alertas nesta página',
      zero_findings_desc: 'Todos os pontos auditados estão em conformidade com as boas práticas.',
      badge_err: '✕ Erro',
      badge_warn: '! Alerta',
      how_to_fix: 'Como corrigir:',
      scroll_left: 'Rolar métricas para a esquerda',
      scroll_right: 'Rolar métricas para a direita',
      view_card: 'Ver Card ➔',
      why_matters: 'Por que isso importa',
      buy_coffee: '☕ Pague-me um café ↗',
      coffee_title: '☕ Apoie o criador — Pague-me um café',
      lang_label: 'Idioma da Extensão',
      lang_desc: 'Segue automaticamente o navegador ou define o idioma preferido.',
      lang_auto: 'Auto (Navegador: {detected})',
      lang_en: 'English (Principal)',
      lang_pt: 'Português (Brasil)'
    }
  };

  function getActiveLanguage() {
    const pref = currentSettings.language || 'auto';
    if (pref === 'pt' || pref === 'pt-BR') return 'pt-BR';
    if (pref === 'en') return 'en';
    const nav = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
    return nav.startsWith('pt') ? 'pt-BR' : 'en';
  }

  function t(key, fallback = '') {
    const lang = getActiveLanguage();
    const dict = I18N[lang] || I18N['en'];
    return (dict && dict[key]) || fallback || key;
  }

  function trDynamic(text) {
    if (!text || getActiveLanguage() !== 'en') return text;
    const s = String(text);
    const exactMap = {
      'SSL Válido': 'Valid SSL',
      'SSL válido': 'Valid SSL',
      'Ausente': 'Missing',
      'Não detectado': 'Not detected',
      'Não detectada': 'Not detected',
      'Não configurado': 'Not set',
      'Não informado pelo servidor': 'Not provided by server',
      'Auto-referencial (OK)': 'Self-referencing (OK)',
      'Diverge da URL atual': 'Differs from current URL',
      'Página institucional / Não editorial': 'Institutional / Non-editorial page',
      'Página Editorial': 'Editorial Page',
      'Página Geral': 'General Page',
      'Não declarado no Schema': 'Not declared in Schema',
      'Não avaliado': 'Not evaluated',
      'Ausente (Frontend e Schema)': 'Missing (Frontend & Schema)',
      'Nenhum autor identificado nem no frontend visual nem nos dados estruturados Schema.org.': 'No author identified in the visual frontend or in Schema.org structured data.',
      'Nenhuma regra Disallow correspondente. Rastreamento liberado.': 'No matching Disallow rule. Crawling allowed.',
      'Tipografia web moderna utilizando WOFF2 comprimido.': 'Modern web typography using compressed WOFF2.',
      'Nenhum recurso bloqueante detectado no carregamento inicial.': 'No blocking resources detected during initial load.',
      'no-store (Cache desativado)': 'no-store (Caching disabled)',
      'Navegadores e CDNs estão proibidos de armazenar em cache. Adequado para dados autenticados/sensíveis.': 'Browsers and CDNs are forbidden from caching. Suitable for authenticated/sensitive data.',
      'Sem cabeçalho Cache-Control explícito': 'No explicit Cache-Control header',
      'Configure Cache-Control para permitir cacheamento inteligente em navegadores e CDN.': 'Configure Cache-Control to enable smart caching in browsers and CDNs.',
      'Cache de curta duração adequado para páginas dinâmicas.': 'Short-lived cache suitable for dynamic pages.',
      'conforme tempo de retenção para conteúdo estático.': 'Appropriate retention time for static content.',
      'max-age=0 (Revalidação contínua)': 'max-age=0 (Continuous revalidation)',
      'Força revalidação com o servidor a cada requisição.': 'Forces revalidation with the origin server on every request.',
      'no-cache (Revalidação obrigatória via ETag)': 'no-cache (Mandatory ETag revalidation)',
      'Navegador armazena o arquivo mas valida modificações com o servidor antes de usar.': 'Browser stores the file but validates changes with the server before use.',
      'BreadcrumbList não detectado (recomendado para todas as páginas do site).': 'BreadcrumbList not detected (recommended for all site pages).',
      'Atenção: Breadcrumbs visíveis no frontend, mas AUSENTES no dado estruturado Schema.org (BreadcrumbList).': 'Warning: Breadcrumbs visible on the frontend, but MISSING in Schema.org structured data (BreadcrumbList).',
      'Crítico: Página de conteúdo editorial sem Schema.org BreadcrumbList e sem Breadcrumbs visíveis no frontend!': 'Critical: Editorial content page missing both Schema.org BreadcrumbList and visible frontend breadcrumbs!',
      'Conexão HTTPS criptografada com algoritmos modernos compatíveis com os navegadores atuais.': 'Encrypted HTTPS connection using modern algorithms compatible with current browsers.',
      'Padrão ouro de segurança (RFC 8446). Handshake acelerado de 1-RTT, criptografia moderna por curva elíptica e remoção completa de cifras fracas legadas. Excelente para SEO e Core Web Vitals.': 'Security gold standard (RFC 8446). Fast 1-RTT handshake, modern elliptic-curve cryptography, and legacy weak ciphers removed. Great for SEO and Core Web Vitals.',
      'Dica de LCP: Se a imagem principal do topo for o elemento LCP, configure fetchpriority="high" ou declare <link rel="preload" as="image"> no <head>.': 'LCP Tip: If the main hero image is the LCP element, set fetchpriority="high" or declare <link rel="preload" as="image"> in <head>.',
      'Scripts síncronos no <head> paralisam a montagem do DOM e atrasam FCP e LCP. Adicione os atributos `defer` ou `async` nesses scripts.': 'Synchronous scripts in <head> block DOM construction and delay FCP and LCP. Add `defer` or `async` to these scripts.',
      'Árvore DOM enxuta e bem estruturada.': 'Lean and well-structured DOM tree.',
      'Tamanho e profundidade do DOM perfeitamente equilibrados.': 'DOM size and depth are well balanced.',
      'Árvore DOM excessiva (> 1.400 nós). Isso eleva o consumo de memória, atrasa o cálculo de layout e prejudica o INP.': 'Excessive DOM tree (> 1,400 nodes). This increases memory usage, slows layout calculation, and hurts INP.',
      'Aninhamento de DOM profundo (≥ 32 níveis). Considere achatar a estrutura HTML para acelerar o cálculo de estilos.': 'Deep DOM nesting (≥ 32 levels). Consider flattening the HTML structure to speed up style calculation.',
      'Uso saudável de regras CSS.': 'Healthy CSS rule count.',
      'Estrutura de regras CSS, especificidade e imports dentro dos padrões de alta performance.': 'CSS rules, specificity, and imports follow high-performance standards.',
      'Evite regras @import em CSS: elas criam cascatas de download em série que atrasam o FCP e LCP. Prefira <link rel="stylesheet"> ou combine os estilos.': 'Avoid CSS @import rules: they create serial download waterfalls that delay FCP and LCP. Prefer <link rel="stylesheet"> or bundle styles.',
      'Uso elevado de !important detectado. Isso gera dívida técnica de especificidade e impede sobreposição limpa de temas/responsividade.': 'High !important usage detected. This creates specificity technical debt and hinders clean theme/responsive overrides.',
      'Todas as imagens possuem atributos width/height.': 'All images have width/height attributes.',
      'Todas as imagens possuem atributos de dimensão e resolução equilibrada.': 'All images have dimension attributes and balanced resolution.'
    };
    if (exactMap[s]) return exactMap[s];
    if (s.startsWith('Dado estruturado BreadcrumbList presente no Schema.org com ')) {
      return s
        .replace('Dado estruturado BreadcrumbList presente no Schema.org com ', 'BreadcrumbList structured data present in Schema.org with ')
        .replace(' níveis. Também visível no frontend.', ' levels. Also visible on the frontend.')
        .replace(' nível. Também visível no frontend.', ' level. Also visible on the frontend.');
    }
    if (s.startsWith('CSS declarado após script síncrono: ')) {
      return s.replace('CSS declarado após script síncrono: ', 'CSS declared after synchronous script: ');
    }
    if (s.includes('imagem(ns) sem width/height (risco de CLS) e ')) {
      return s
        .replace('imagem(ns) sem width/height (risco de CLS) e ', 'image(s) missing width/height (CLS risk) and ')
        .replace('imagem(ns) com resolução excessiva (desperdício de dados).', 'image(s) with excessive resolution (wasted data).');
    }
    if (s.includes('imagem(ns) com resolução intrínseca mais de 2.5x maior que a renderizada na tela. Sirva imagens responsivas via srcset ou cdn de imagens.')) {
      return s.replace('imagem(ns) com resolução intrínseca mais de 2.5x maior que a renderizada na tela. Sirva imagens responsivas via srcset ou cdn de imagens.', 'image(s) with intrinsic resolution over 2.5x larger than rendered size. Serve responsive images via srcset or an image CDN.');
    }
    if (s.includes('imagem(ns) sem atributos HTML width/height explícitos. O navegador não reserva espaço antecipado, causando Layout Shifts (CLS). Adicione width e height ou aspect-ratio.')) {
      return s.replace('imagem(ns) sem atributos HTML width/height explícitos. O navegador não reserva espaço antecipado, causando Layout Shifts (CLS). Adicione width e height ou aspect-ratio.', 'image(s) missing explicit HTML width/height attributes. The browser cannot reserve space ahead of time, causing Layout Shifts (CLS). Add width/height or aspect-ratio.');
    }
    if (s.includes('Ausente (Frontend')) {
      return s.replace('Ausente (Frontend', 'Missing (Frontend');
    }
    if (s.startsWith('Cache Longo (')) {
      return s.replace('Cache Longo (', 'Long Cache (');
    }
    if (s.startsWith('Cache Temporário (')) {
      return s.replace('Cache Temporário (', 'Temporary Cache (');
    }
    if (s.startsWith('LIBERADA: A URL foi permitida pela regra ')) {
      return s.replace('LIBERADA: A URL foi permitida pela regra ', 'ALLOWED: URL permitted by rule ');
    }
    if (s.startsWith('BLOQUEADA: A URL corresponde à regra ')) {
      return s
        .replace('BLOQUEADA: A URL corresponde à regra ', 'BLOCKED: URL matched rule ')
        .replace(' no robots.txt.', ' in robots.txt.');
    }
    if (s.startsWith('Arquivo robots.txt não encontrado (HTTP ')) {
      return s.replace('Arquivo robots.txt não encontrado (HTTP ', 'robots.txt file not found (HTTP ');
    }
    if (s.startsWith('Erro ao acessar robots.txt (HTTP ')) {
      return s.replace('Erro ao acessar robots.txt (HTTP ', 'Error accessing robots.txt (HTTP ');
    }
    if (s.startsWith('Não foi possível verificar robots.txt (')) {
      return s.replace('Não foi possível verificar robots.txt (', 'Could not verify robots.txt (');
    }
    if (s.startsWith('Redirecionamento detectado em robots.txt (destino: ')) {
      return s.replace('Redirecionamento detectado em robots.txt (destino: ', 'Redirect detected on robots.txt (target: ');
    }
    if (s.includes('Cache-Control')) {
      return s.replace('Cache-Control configurado', 'Cache-Control configured');
    }
    return s;
  }

  function saveMaciotaTheme(newTheme) {
    activeThemeSetting = newTheme;
    currentSettings.theme = newTheme;
    applyActiveTheme(newTheme);
    try {
      const storageArea = chrome.storage.sync || chrome.storage.local;
      storageArea.set({ 'maciota.theme': newTheme });
    } catch (_) {}
  }

  if (window.matchMedia) {
    try {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (activeThemeSetting === 'system') {
          applyActiveTheme('system');
        }
      });
    } catch (_) {}
  }

const state = {
    url: window.location.href,
    throttleActive: false,
    throttleCpuRate: 1,
    throttleNetworkPreset: 'none',
    lastLoafScript: '',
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
    xRobotsTag: null,
    wordCountComp: null,
    linksStatusMap: {},
    charset: '',
    doctype: {
      declared: true,
      name: 'html',
      type: 'HTML5',
      status: 'good',
      label: 'HTML5',
      summary: '<!DOCTYPE html>'
    },
    lang: {
      code: '',
      hasLang: false,
      status: 'good',
      label: '',
      hreflangs: [],
      hreflangCount: 0,
      summary: ''
    },
    contentType: {
      charset: 'UTF-8',
      mimeType: 'text/html',
      httpEquivContent: '',
      isUtf8: true,
      status: 'good',
      label: 'UTF-8',
      summary: 'text/html; charset=UTF-8'
    },
    social: {
      hasOg: false,
      ogCount: 0,
      ogTags: {},
      hasTwitter: false,
      twitterCount: 0,
      twitterTags: {},
      status: 'good',
      label: '',
      summary: ''
    },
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
      lcpElement: '',
      lcpUrl: '',
      lcpEntry: null,
      cls: 0,
      clsShifts: [],
      inp: null,
      lastInp: null,
      p98Inp: null,
      worstInp: null,
      interactions: []
    },
    webperfLabData: null,
    variants: [],
    variantsLoading: true,
    robotsTxt: {
      loading: true,
      isBlocked: false,
      exists: true,
      hasError: false,
      redirected: false,
      status: null,
      matchedRule: null,
      pattern: null,
      reason: 'Verificando robots.txt...',
      robotsUrl: ''
    },
    googleAlerts: {
      incidentState: null,
      feedState: null
    },
    headingsAnalysis: null,
    linksAnalysis: null,
    tagsAnalysis: null,
    tagsQuick: null,
    sitemapResult: null,
    sitemapLoading: true,
    iframesCount: 0,
    iframesList: [],
    editorial: {
      isContentPage: false,
      hasAuthor: false,
      authorName: '',
      hasAuthorLink: false,
      authorHref: '',
      hasRelAuthor: false,
      hasDate: false,
      dateDisplay: '',
      datePublished: '',
      dateModified: '',
      dateType: 'nenhuma',
      authorElementDesc: '',
      dateElementDesc: '',
      status: 'neutral',
      label: 'N/A',
      summary: 'Página institucional / Não editorial'
    },
    breadcrumbs: {
      hasSchema: false,
      schemaItems: [],
      schemaCount: 0,
      schemaHierarchy: '',
      hasFrontend: false,
      frontendItems: [],
      frontendCount: 0,
      frontendHierarchy: '',
      frontendElementDesc: '',
      status: 'neutral',
      label: 'Ausente',
      summary: '',
      isContentPage: false
    },
    ssl: {
      loading: true,
      valid: true,
      isHttps: window.location.protocol === 'https:',
      status: 'loading',
      statusText: 'Validando SSL...',
      tlsVersion: null,
      tlsGrade: 'unknown',
      tlsStatusText: 'Verificando TLS...',
      tlsRecommendation: '',
      tlsProtocol: '',
      tlsCipher: null,
      issuer: null,
      expiresAt: null,
      daysRemaining: null,
      validFrom: null,
      hsts: false,
      hstsHeader: null,
      mixedContentCount: 0,
      mixedContentItems: [],
      reason: 'Validando certificado...',
      securityHeaders: null
    },
    networkPerf: {
      compression: null,
      caching: null,
      lastModified: null
    },
    domDiagnostics: {
      totalElements: 0,
      maxDepth: 0,
      deepestSelector: '',
      maxChildren: 0,
      maxChildrenTag: '',
      status: 'good',
      recommendation: ''
    },
    cssDiagnostics: {
      rulesCount: 0,
      sheetsCount: 0,
      inlineStylesCount: 0,
      importCount: 0,
      importRules: [],
      importantCount: 0,
      importantSelectors: [],
      status: 'good',
      recommendation: ''
    },
    webfontsDiagnostics: {
      totalCount: 0,
      totalBytes: 0,
      totalFormatted: '0 KB',
      woff2Count: 0,
      woffCount: 0,
      ttfCount: 0,
      otfCount: 0,
      otherCount: 0,
      items: [],
      status: 'good',
      recommendation: ''
    },
    renderBlockingDiagnostics: {
      blockingCssCount: 0,
      blockingCss: [],
      blockingJsCount: 0,
      blockingJs: [],
      cascadeIssuesCount: 0,
      cascadeIssues: [],
      totalBlockingFormatted: '0 KB',
      coverageItems: [],
      status: 'good',
      recommendation: ''
    },
    lazyloadAboveFold: {
      aboveFoldImagesCount: 0,
      lazyAboveFoldCount: 0,
      aboveFoldImages: [],
      lazyAboveFoldImages: [],
      lcpPreloadDetected: false,
      preloadHref: '',
      status: 'good',
      recommendation: ''
    },
    imageDimensions: {
      totalImages: 0,
      missingDimensionsCount: 0,
      oversizedCount: 0,
      issues: [],
      status: 'good',
      recommendation: ''
    },
    isCssDisabled: false,
    isJsDisabled: false,
    isHeadingsHighlighted: false,
    isLinksHighlighted: false,
    llmsTxt: null,
    hreflangValidation: null,
    diffAnalysis: null,
    isModalOpen: false,
    isMinimized: false
  };

  let hostElement = null;
  let shadowRoot = null;
  let hudContainer = null;
  let modalOverlay = null;
  let activeModalTabId = 'tab-meta';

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

  const getModuleUrl = (filename) => {
    if (!isContextValid()) return '';
    try {
      return chrome.runtime.getURL(`modules/${filename}`);
    } catch (e) {
      return '';
    }
  };

  function isCurrentUrlExcluded() {
    const rawHost = window.location.hostname ? window.location.hostname.toLowerCase() : '';
    if (!rawHost) return false;
    const normHost = rawHost.replace(/^www\./i, '');
    const currentPath = (window.location.pathname || '/').toLowerCase();
    const list = currentSettings.excludedUrls || [];
    return list.some((pattern) => {
      let raw = String(pattern || '').trim().toLowerCase();
      if (!raw) return false;
      raw = raw.replace(/^https?:\/\//i, '').replace(/^\*\./, '').replace(/^www\./i, '').trim();
      if (!raw) return false;
      const slashIdx = raw.indexOf('/');
      if (slashIdx !== -1) {
        const pHost = raw.slice(0, slashIdx).trim();
        const pPath = raw.slice(slashIdx).trim() || '/';
        if (!pHost) return false;
        const hostMatches = normHost === pHost || normHost.endsWith('.' + pHost);
        return hostMatches && currentPath.startsWith(pPath);
      }
      const p = raw.replace(/\.+$/, '');
      if (!p) return false;
      return normHost === p || normHost.endsWith('.' + p);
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

  function quickScanTags() {
    let count = 0;
    let hasIssue = false;
    try {
      const entries = performance.getEntriesByType('resource');
      const tagsSeen = new Set();
      let hasMarketing = false;

      entries.forEach((e) => {
        const url = e.name || '';
        if (
          url.includes('google-analytics.com/g/collect') ||
          url.includes('analytics.google.com/g/collect') ||
          url.includes('analytics.google.com/g/s/collect') ||
          url.includes('/g/collect') ||
          url.includes('/g/s/collect')
        ) {
          tagsSeen.add('ga4');
          if (url.includes('gcs=G111') || !url.includes('gcs=')) {
            hasIssue = true;
          }
        } else if (url.includes('google-analytics.com/j/collect') || (url.includes('google-analytics.com/collect') && url.includes('tid=UA-'))) {
          tagsSeen.add('ua_legacy');
        } else if (url.includes('googletagmanager.com/gtm.js') || url.includes('/gtm.js?')) {
          tagsSeen.add('gtm');
        } else if (url.includes('facebook.com/tr') || url.includes('fbevents.js')) {
          tagsSeen.add('meta');
          hasMarketing = true;
          hasIssue = true;
        } else if (url.includes('analytics.tiktok.com')) {
          tagsSeen.add('tiktok');
          hasMarketing = true;
          hasIssue = true;
        } else if (url.includes('clarity.ms')) {
          tagsSeen.add('clarity');
        } else if (url.includes('hotjar.com')) {
          tagsSeen.add('hotjar');
        } else if (
          url.includes('googleadservices.com/pagead') ||
          url.includes('/pagead/1p-user-list') ||
          url.includes('/rmkt/collect') ||
          url.includes('google.com/ccm/collect') ||
          url.includes('doubleclick.net/ccm/s/collect') ||
          url.includes('viewthroughconversion')
        ) {
          tagsSeen.add('gads');
          hasMarketing = true;
          hasIssue = true;
        } else if (url.includes('px.ads.linkedin.com') || url.includes('snap.licdn.com')) {
          tagsSeen.add('linkedin');
          hasMarketing = true;
          hasIssue = true;
        } else if (url.includes('merchant-center-analytics.goog/mc/collect')) {
          tagsSeen.add('gmc');
        } else if (url.includes('/api/collect') || url.includes('/api/event/collect')) {
          tagsSeen.add('shopify_collect');
        } else if (url.includes('collector.vcr.dell.com')) {
          tagsSeen.add('dell_vcr');
        }
      });

      const rawCookies = document.cookie || '';
      if (
        rawCookies.includes('_fbp=') ||
        rawCookies.includes('_gcl_au=') ||
        rawCookies.includes('_ttp=') ||
        rawCookies.includes('_tt_enable_cookie=')
      ) {
        hasIssue = true;
      }

      if (hasMarketing) {
        const hasCmpEl = document.querySelector('adopt-controller, #adopt-banner, .adopt-banner, [id*="adopt"], [class*="adopt"], script[src*="goadopt.io"], script[src*="vcr.dell.com"], #onetrust-banner-sdk, #CybotCookiebotDialog');
        if (hasCmpEl) {
          hasIssue = true;
        } else {
          const hasAcceptBtn = Array.from(document.querySelectorAll('button, a[role="button"]')).some(b => {
            const t = (b.textContent || '').trim().toLowerCase();
            return (t.includes('aceitar') || t.includes('accept') || t.includes('concordar')) && b.offsetHeight > 10;
          });
          if (hasAcceptBtn) hasIssue = true;
        }
      }

      count = tagsSeen.size;
      state.tagsQuick = { count, hasIssue };
      return state.tagsQuick;
    } catch (_) {
      return { count: 0, hasIssue: false };
    }
  }

  function analyzeMetatags() {
    analyzeNavigationRedirects();
    state.title = document.title ? document.title.trim() : '';
    state.titleLength = state.title.length;
    if (state.titleLength === 0) {
      state.titleStatus = 'danger';
    } else if (state.titleLength < 30 || state.titleLength > 65) {
      state.titleStatus = 'warn';
    } else {
      state.titleStatus = 'good';
    }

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

    const canonicalLink = document.querySelector('link[rel="canonical" i]');
    state.canonical = canonicalLink ? (canonicalLink.getAttribute('href') || '').trim() : '';
    if (!state.canonical) {
      state.canonicalStatus = 'warn';
      state.canonicalText = 'Ausente';
    } else {
      try {
        const canonicalUrl = new URL(state.canonical, window.location.href).href.split('#')[0];
        const currentUrl = window.location.href.split('#')[0];
        if (canonicalUrl === currentUrl) {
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

    const vpMeta = document.querySelector('meta[name="viewport" i]');
    state.viewport = vpMeta ? (vpMeta.getAttribute('content') || '').trim() : '';
    state.viewportStatus = state.viewport.includes('width=device-width') ? 'good' : 'warn';

    const robotsMeta = document.querySelector('meta[name="robots" i]') ||
      document.querySelector('meta[name="googlebot" i]');
    state.robots = robotsMeta ? (robotsMeta.getAttribute('content') || '').trim() : 'index, follow (default)';
    const isNoIndex = state.robots.toLowerCase().includes('noindex');
    state.robotsStatus = isNoIndex ? 'danger' : 'good';

    state.charset = document.characterSet ||
      document.querySelector('meta[charset]')?.getAttribute('charset') || 'UTF-8';

    const h1Elements = deepQuerySelectorAll('h1');
    state.h1List = h1Elements.map(el => (el.textContent || '').trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (state.h1List.length === 0) {
      state.h1Status = 'danger';
    } else if (state.h1List.length > 1) {
      state.h1Status = 'warn';
    } else {
      state.h1Status = 'good';
    }

    analyzeDoctype();
    analyzeLangAndHreflang();
    analyzeContentType();
    analyzeSocialCards();
  }

  function analyzeDoctype() {
    const dt = document.doctype;
    if (!dt) {
      state.doctype = {
        declared: false,
        name: '',
        publicId: '',
        systemId: '',
        type: 'Quirks Mode / Ausente',
        status: 'danger',
        label: 'Ausente',
        summary: 'Documento em Quirks Mode (sem declaração <!DOCTYPE html>)'
      };
      return;
    }
    const name = (dt.name || '').toLowerCase();
    const publicId = dt.publicId || '';
    const systemId = dt.systemId || '';
    const isHtml5 = name === 'html' && !publicId && !systemId;

    let type = 'HTML5';
    let status = 'good';
    let label = 'HTML5';

    if (isHtml5) {
      type = 'HTML5 (Standard)';
      status = 'good';
      label = 'HTML5';
    } else if (publicId.includes('XHTML 1.0') || publicId.includes('XHTML 1.1')) {
      type = 'XHTML';
      status = 'warn';
      label = 'XHTML';
    } else if (publicId.includes('HTML 4.01') || publicId.includes('HTML 4.0')) {
      type = 'HTML 4.01 (Legado)';
      status = 'warn';
      label = 'HTML 4.01';
    } else {
      type = dt.name ? dt.name.toUpperCase() : 'Custom / Legado';
      status = 'warn';
      label = dt.name ? dt.name.toUpperCase() : 'Legado';
    }

    state.doctype = {
      declared: true,
      name: dt.name || '',
      publicId,
      systemId,
      type,
      status,
      label,
      summary: `<!DOCTYPE ${dt.name || 'html'}${publicId ? ` PUBLIC "${publicId}"` : ''}${systemId ? ` "${systemId}"` : ''}>`
    };
  }

  const _bcp47LangNames = (() => { try { return new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' }); } catch (_) { return null; } })();
  const _bcp47RegionNames = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }); } catch (_) { return null; } })();
  const _bcp47ScriptNames = (() => { try { return new Intl.DisplayNames(['en'], { type: 'script', fallback: 'none' }); } catch (_) { return null; } })();

  function validateBcp47Tag(rawCode, allowXDefault = false) {
    const code = (rawCode || '').trim();
    if (!code) return { valid: false, status: 'danger', canonical: '', issue: 'Código vazio' };

    if (code.toLowerCase() === 'x-default') {
      if (!allowXDefault) {
        return { valid: false, status: 'danger', canonical: '', issue: '"x-default" é válido apenas em hreflang, não em <html lang>' };
      }
      return code === 'x-default'
        ? { valid: true, status: 'good', canonical: 'x-default', issue: '' }
        : { valid: true, status: 'warn', canonical: 'x-default', issue: 'Use "x-default" em minúsculas (BCP 47)' };
    }

    if (code.includes('_') || /\s/.test(code)) {
      return {
        valid: false,
        status: 'danger',
        canonical: code.replace(/[_\s]+/g, '-'),
        issue: `Formato inválido "${code}": use hífen "-" (ex: pt-BR)`
      };
    }

    const parts = code.split('-');
    const langPart = parts[0];
    if (!/^[a-zA-Z]{2,3}$/.test(langPart)) {
      return { valid: false, status: 'danger', canonical: code, issue: `Subtag de idioma inválida: "${langPart}"` };
    }

    const langLower = langPart.toLowerCase();
    if (_bcp47LangNames) {
      const langName = _bcp47LangNames.of(langLower);
      if (!langName || langName === 'Unknown language' || langName === 'und') {
        return { valid: false, status: 'danger', canonical: code, issue: `Idioma "${langPart}" não encontrado na ISO 639` };
      }
    }

    let idx = 1;
    let canonicalParts = [langLower];
    let hasCaseIssue = langPart !== langLower;

    // Optional Script subtag (ISO 15924: 4 letters, Title Case)
    if (parts[idx] && /^[a-zA-Z]{4}$/.test(parts[idx])) {
      const scriptRaw = parts[idx];
      const scriptCanon = scriptRaw[0].toUpperCase() + scriptRaw.slice(1).toLowerCase();
      if (_bcp47ScriptNames && !_bcp47ScriptNames.of(scriptCanon)) {
        return { valid: false, status: 'danger', canonical: code, issue: `Script "${scriptRaw}" não encontrado na ISO 15924` };
      }
      if (scriptRaw !== scriptCanon) hasCaseIssue = true;
      canonicalParts.push(scriptCanon);
      idx++;
    }

    // Optional Region/Country subtag (ISO 3166-1 alpha-2 or UN M.49 3 digits)
    if (parts[idx]) {
      const regRaw = parts[idx];
      if (/^[a-zA-Z]{2}$/.test(regRaw)) {
        const regUpper = regRaw.toUpperCase();
        if (regUpper === 'UK') {
          return {
            valid: false,
            status: 'danger',
            canonical: `${canonicalParts.join('-')}-GB`,
            issue: '"UK" não é código ISO 3166-1 válido; use "GB" (Reino Unido)'
          };
        }
        if (regUpper === 'ZZ') {
          return { valid: false, status: 'danger', canonical: code, issue: '"ZZ" representa região desconhecida (inválido)' };
        }
        if (_bcp47RegionNames) {
          const regName = _bcp47RegionNames.of(regUpper);
          if (!regName || regName === 'Unknown Region') {
            return { valid: false, status: 'danger', canonical: code, issue: `País "${regRaw}" não encontrado na ISO 3166-1` };
          }
        }
        if (regRaw !== regUpper) hasCaseIssue = true;
        canonicalParts.push(regUpper);
        idx++;
      } else if (/^[0-9]{3}$/.test(regRaw)) {
        if (_bcp47RegionNames) {
          const regName = _bcp47RegionNames.of(regRaw);
          if (!regName || regName === 'Unknown Region') {
            return { valid: false, status: 'danger', canonical: code, issue: `Região UN M.49 "${regRaw}" inválida` };
          }
        }
        canonicalParts.push(regRaw);
        idx++;
      } else {
        return { valid: false, status: 'danger', canonical: code, issue: `Subtag de região inválida: "${regRaw}"` };
      }
    }

    if (idx < parts.length) {
      canonicalParts = canonicalParts.concat(parts.slice(idx));
    }

    const canonical = canonicalParts.join('-');
    if (hasCaseIssue) {
      return {
        valid: true,
        status: 'warn',
        canonical,
        issue: `Aceito (case-insensitive), mas o padrão canônico BCP 47 / ISO 3166-1 é "${canonical}"`
      };
    }

    return { valid: true, status: 'good', canonical, issue: '' };
  }

  function analyzeLangAndHreflang() {
    const htmlEl = document.documentElement;
    const rawLang = htmlEl ? (htmlEl.getAttribute('lang') || htmlEl.lang || '').trim() : '';
    const hasLang = Boolean(rawLang);
    const langValidation = hasLang ? validateBcp47Tag(rawLang, false) : { valid: false, status: 'danger', canonical: '', issue: 'Atributo lang ausente' };

    const hreflangElements = deepQuerySelectorAll('link[rel~="alternate"][hreflang], link[hreflang][href]');
    const hreflangs = [];
    const seenHrefs = new Set();
    hreflangElements.forEach(el => {
      const rel = (el.getAttribute('rel') || '').toLowerCase();
      if (rel && !rel.split(/\s+/).includes('alternate')) return;
      const code = (el.getAttribute('hreflang') || '').trim();
      const href = (el.getAttribute('href') || el.href || '').trim();
      if (code) {
        const key = `${code.toLowerCase()}::${href}`;
        if (!seenHrefs.has(key)) {
          seenHrefs.add(key);
          hreflangs.push({ code, href, validation: validateBcp47Tag(code, true) });
        }
      }
    });

    const hreflangCount = hreflangs.length;
    const invalidHreflangs = hreflangs.filter(h => h.validation.status === 'danger');
    const nonCanonicalHreflangs = hreflangs.filter(h => h.validation.status === 'warn');

    let status = 'good';
    let label = '';

    if (!hasLang) {
      status = 'danger';
      label = '✕ Falta';
    } else if (langValidation.status === 'danger' || invalidHreflangs.length > 0) {
      status = 'danger';
      label = `${rawLang} (Código inválido)`;
    } else if (langValidation.status === 'warn' || nonCanonicalHreflangs.length > 0) {
      status = 'warn';
      label = langValidation.status === 'warn'
        ? `${rawLang} → ${langValidation.canonical}`
        : `${rawLang} (${nonCanonicalHreflangs.length}x href não canônico)`;
    } else if (hreflangCount > 0) {
      status = 'good';
      label = `${rawLang} (${hreflangCount}x href)`;
    } else {
      status = 'good';
      label = `${rawLang} (Sem href)`;
    }

    const hostname = window.location.hostname || '';
    const hasCcTld = /\.(?:br|ar|mx|co|cl|pe|pt|es|uk|de|fr|it|ca|au|jp|cn|in|nl|ru|pl|se|no|fi|dk|za)$/i.test(hostname);
    const hasXDefault = hreflangs.some(h => (h.code || '').toLowerCase() === 'x-default');
    const genericMissingXDefault = (!hasCcTld && hreflangCount > 0 && !hasXDefault);

    state.lang = {
      code: rawLang,
      hasLang,
      langValidation,
      invalidHreflangs,
      nonCanonicalHreflangs,
      status,
      label,
      hreflangs,
      hreflangCount,
      hasCcTld,
      hasXDefault,
      genericMissingXDefault,
      summary: !hasLang
        ? 'Atributo lang ausente na tag <html> (Crítico para SEO e acessibilidade)'
        : (langValidation.issue
            ? `HTML lang="${rawLang}": ${langValidation.issue}`
            : `HTML lang="${rawLang}" | ${hreflangCount > 0 ? `${hreflangCount} tags hreflang declaradas` : 'Sem tags hreflang'}`)
    };
  }

  function analyzeContentType() {
    const charset = document.characterSet ||
      document.querySelector('meta[charset]')?.getAttribute('charset') ||
      'UTF-8';
    const httpEquivMeta = document.querySelector('meta[http-equiv="Content-Type" i]');
    const httpEquivContent = httpEquivMeta ? (httpEquivMeta.getAttribute('content') || '').trim() : '';
    const mimeType = document.contentType || 'text/html';

    const isUtf8 = (charset || '').toUpperCase().includes('UTF-8');
    let status = 'good';
    let label = charset ? charset.toUpperCase() : 'UTF-8';

    if (isUtf8) {
      status = 'good';
      label = 'UTF-8';
    } else if (charset) {
      status = 'warn';
      label = charset.toUpperCase();
    } else {
      status = 'danger';
      label = 'Ausente';
    }

    state.contentType = {
      charset: charset || 'Ausente',
      mimeType,
      httpEquivContent,
      isUtf8,
      status,
      label,
      summary: `MIME: ${mimeType} | Charset: ${charset || 'Ausente'}${httpEquivContent ? ` (meta: ${httpEquivContent})` : ''}`
    };
  }

  function analyzeSocialCards() {
    const ogElements = deepQuerySelectorAll('meta[property^="og:" i], meta[name^="og:" i]');
    const ogTags = {};
    ogElements.forEach(el => {
      const prop = (el.getAttribute('property') || el.getAttribute('name') || '').toLowerCase();
      const content = (el.getAttribute('content') || '').trim();
      if (prop && content && !ogTags[prop]) {
        ogTags[prop] = content;
      }
    });
    const ogCount = Object.keys(ogTags).length;
    const hasOg = ogCount > 0 && Boolean(ogTags['og:title'] || ogTags['og:image'] || ogTags['og:description']);

    const twitterElements = deepQuerySelectorAll('meta[name^="twitter:" i], meta[property^="twitter:" i]');
    const twitterTags = {};
    twitterElements.forEach(el => {
      const prop = (el.getAttribute('name') || el.getAttribute('property') || '').toLowerCase();
      const content = (el.getAttribute('content') || '').trim();
      if (prop && content && !twitterTags[prop]) {
        twitterTags[prop] = content;
      }
    });
    const twitterCount = Object.keys(twitterTags).length;
    const hasTwitter = twitterCount > 0 && Boolean(twitterTags['twitter:card'] || twitterTags['twitter:title']);

    let status = 'good';
    let label = '';

    if (hasOg && hasTwitter) {
      status = 'good';
      label = 'OG ✓ | X ✓';
    } else if (hasOg && !hasTwitter) {
      status = 'warn';
      label = 'OG ✓ | X ✕';
    } else if (!hasOg && hasTwitter) {
      status = 'warn';
      label = 'OG ✕ | X ✓';
    } else {
      status = 'danger';
      label = '✕ Ausentes';
    }

    state.social = {
      hasOg,
      ogCount,
      ogTags,
      hasTwitter,
      twitterCount,
      twitterTags,
      status,
      label,
      summary: `OpenGraph: ${ogCount} tags (og:title=${ogTags['og:title'] ? '✓' : '✕'}, og:image=${ogTags['og:image'] ? '✓' : '✕'}) | Twitter Card: ${twitterCount} tags (${twitterTags['twitter:card'] || 'sem card'})`
    };
  }

  function analyzeStructuredData() {
    const schemasFound = new Set();
    const rawList = [];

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

    const microdataElements = deepQuerySelectorAll('[itemtype]');
    microdataElements.forEach((el) => {
      const typeUrl = el.getAttribute('itemtype') || '';
      const typeName = typeUrl.split('/').pop().replace('#', '');
      if (typeName) schemasFound.add(typeName);
    });

    state.schemas = Array.from(schemasFound);
    state.rawSchemas = rawList;
  }

  function extractSchemaAuthors() {
    const authors = [];

    function addAuthor(name, url, type = 'Person') {
      if (!name || typeof name !== 'string') return;
      const clean = name.trim().replace(/[\t\r\n]+/g, ' ').replace(/\s{2,}/g, ' ');
      if (clean.length >= 2 && clean.length < 100 && !authors.some(a => a.name.toLowerCase() === clean.toLowerCase())) {
        authors.push({ name: clean, url: url || '', type: type || 'Person' });
      }
    }

    if (Array.isArray(state.rawSchemas)) {
      const idMap = new Map();
      const mapEntities = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        if (obj['@id']) idMap.set(obj['@id'], obj);
        if (Array.isArray(obj['@graph'])) obj['@graph'].forEach(mapEntities);
        for (const k of Object.keys(obj)) {
          if (obj[k] && typeof obj[k] === 'object' && k !== '@context') {
            if (Array.isArray(obj[k])) obj[k].forEach(mapEntities);
            else mapEntities(obj[k]);
          }
        }
      };
      state.rawSchemas.forEach(mapEntities);

      const scanForAuthors = (item) => {
        if (!item || typeof item !== 'object') return;

        if (item.author) {
          const processAuthorRef = (auth) => {
            if (!auth) return;
            if (typeof auth === 'string') {
              if (idMap.has(auth)) {
                const resolved = idMap.get(auth);
                if (resolved.name) addAuthor(resolved.name, resolved.url, resolved['@type']);
              } else if (!auth.startsWith('http://') && !auth.startsWith('https://')) {
                addAuthor(auth, '');
              }
            } else if (typeof auth === 'object') {
              if (auth['@id'] && idMap.has(auth['@id'])) {
                const resolved = idMap.get(auth['@id']);
                if (resolved.name) addAuthor(resolved.name, resolved.url || auth.url, resolved['@type']);
              }
              if (auth.name) {
                const n = typeof auth.name === 'string' ? auth.name : (auth.name.name || '');
                addAuthor(n, auth.url, auth['@type']);
              }
            }
          };

          if (Array.isArray(item.author)) {
            item.author.forEach(processAuthorRef);
          } else {
            processAuthorRef(item.author);
          }
        }

        if (Array.isArray(item['@graph'])) {
          item['@graph'].forEach(scanForAuthors);
        }
        for (const k of Object.keys(item)) {
          if (item[k] && typeof item[k] === 'object' && k !== '@context' && k !== 'author') {
            if (Array.isArray(item[k])) item[k].forEach(scanForAuthors);
            else scanForAuthors(item[k]);
          }
        }
      };

      state.rawSchemas.forEach(scanForAuthors);
    }

    const microdataAuthors = deepQuerySelectorAll('[itemprop="author"]');
    microdataAuthors.forEach(el => {
      const nameEl = el.querySelector('[itemprop="name"]') || el;
      const name = (nameEl.getAttribute('content') || nameEl.innerText || nameEl.textContent || '').trim();
      const urlEl = el.querySelector('a[href]') || (el.tagName.toLowerCase() === 'a' ? el : null);
      const url = urlEl ? (urlEl.getAttribute('href') || urlEl.href) : '';
      addAuthor(name, url, 'Microdata');
    });

    return authors;
  }

  function normalizeAuthorName(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/^(por\s*:?|by\s*:?|escrito\s+por\s*:?|autor\s*:?|autores\s*:?)\s*/i, '')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function compareAuthorNames(domName, schemaAuthors) {
    const normDom = normalizeAuthorName(domName);
    const hasDom = Boolean(normDom && normDom.length >= 2);
    const hasSchema = Boolean(schemaAuthors && schemaAuthors.length > 0);
    const schemaNames = hasSchema ? schemaAuthors.map(a => a.name) : [];

    if (!hasDom && !hasSchema) {
      return {
        match: 'none',
        status: 'neutral',
        label: 'Ausente (Frontend & Schema)',
        details: 'Nenhum autor identificado nem no frontend visual nem nos dados estruturados Schema.org.',
        matchedAuthor: '',
        schemaAuthorNames: []
      };
    }

    if (hasDom && !hasSchema) {
      return {
        match: 'schema_missing',
        status: 'warn',
        label: '⚠️ Ausente no Schema',
        details: `Autor visível no frontend ("${domName}"), mas NÃO declarado nos dados estruturados Schema.org.`,
        matchedAuthor: '',
        schemaAuthorNames: []
      };
    }

    if (!hasDom && hasSchema) {
      return {
        match: 'frontend_missing',
        status: 'warn',
        label: '⚠️ Ausente no Frontend',
        details: `Autor declarado no Schema.org ("${schemaNames.join(', ')}"), mas NÃO exibido visualmente no frontend.`,
        matchedAuthor: '',
        schemaAuthorNames: schemaNames
      };
    }

    let matchedAuthor = null;
    let matchType = 'none';

    for (const sAuth of schemaAuthors) {
      const normSchema = normalizeAuthorName(sAuth.name);
      if (!normSchema) continue;

      if (normDom === normSchema) {
        matchedAuthor = sAuth.name;
        matchType = 'exact';
        break;
      }
      if ((normDom.includes(normSchema) || normSchema.includes(normDom)) && Math.min(normDom.length, normSchema.length) >= 4) {
        matchedAuthor = sAuth.name;
        matchType = 'partial';
        break;
      }
      const domWords = normDom.split(' ').filter(w => w.length >= 2);
      const schemaWords = normSchema.split(' ').filter(w => w.length >= 2);
      const commonWords = domWords.filter(w => schemaWords.includes(w));
      if (commonWords.length >= 2 || (commonWords.length === 1 && domWords.length === 1 && schemaWords.length === 1)) {
        matchedAuthor = sAuth.name;
        matchType = 'words';
        break;
      }
    }

    if (matchedAuthor) {
      return {
        match: 'match',
        status: 'good',
        label: '✓ Coincide c/ Schema',
        details: `O autor do frontend ("${domName}") coincide com o autor declarado no Schema.org ("${matchedAuthor}").`,
        matchedAuthor,
        schemaAuthorNames: schemaNames
      };
    }

    return {
      match: 'divergent',
      status: 'danger',
      label: '⚠️ Divergência Frontend ≠ Schema',
      details: `Divergência detectada: Frontend exibe "${domName}", porém o Schema.org declara "${schemaNames.join(', ')}". Essa inconsistência prejudica a confiabilidade E-E-A-T perante o Google.`,
      matchedAuthor: '',
      schemaAuthorNames: schemaNames
    };
  }

  let editorialAnalysisScheduled = false;
  let editorialAnalysisIdleId = null;

  function scheduleEditorialAnalysis(immediate = false) {
    if (immediate) {
      runEditorialAnalysis();
      return;
    }
    if (editorialAnalysisScheduled) return;
    editorialAnalysisScheduled = true;

    const run = () => {
      editorialAnalysisScheduled = false;
      try {
        runEditorialAnalysis();
      } catch (err) {
        console.warn('[Maciota SEO] Erro em runEditorialAnalysis:', err);
      }
    };

    if (typeof window.requestIdleCallback === 'function') {
      editorialAnalysisIdleId = window.requestIdleCallback(run, { timeout: 1500 });
    } else {
      editorialAnalysisIdleId = setTimeout(run, 60);
    }
  }

  function updateEditorialChipInHud() {
    if (!shadowRoot) return;
    const chip = shadowRoot.querySelector('.hud-chip[data-tab="tab-editorial"]');
    if (!chip) return;
    const ed = state.editorial;
    if (!ed) return;
    const edClass = ed.status === 'good' ? 'chip-good' : (ed.status === 'warn' ? 'chip-warn' : (ed.status === 'danger' ? 'chip-danger' : 'chip-muted'));
    const edLabel = ed.isContentPage ? ed.label : 'N/A';
    const edTitle = ed.isContentPage ? `Editorial & E-E-A-T: ${ed.summary}` : 'Editorial & E-E-A-T: Página não editorial';
    chip.title = edTitle;
    const valEl = chip.querySelector('.chip-val');
    if (valEl) {
      valEl.className = `chip-val chip-val-editorial ${edClass}`;
      valEl.textContent = edLabel;
    }
  }

  function updateEditorialModalPane() {
    if (!shadowRoot) return;
    const pane = shadowRoot.getElementById('tab-editorial');
    if (pane && pane.classList.contains('active')) {
      pane.innerHTML = renderEditorialTabHtml();
    }
  }

  function extractCleanWordCount(rootEl) {
    if (!rootEl) return 0;
    try {
      const skipTags = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG']);
      const doc = rootEl.ownerDocument || document;
      const walker = doc.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          let p = node.parentElement;
          while (p && p !== rootEl) {
            if (skipTags.has(p.tagName) || p.id === 'maciota-seo-assistant-root') {
              return NodeFilter.FILTER_REJECT;
            }
            p = p.parentElement;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const chunks = [];
      let n;
      while ((n = walker.nextNode())) {
        const txt = (n.nodeValue || '').trim();
        if (txt) chunks.push(txt);
      }
      const joined = chunks.join(' ');
      const matches = joined.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu);
      return matches ? matches.length : 0;
    } catch (_) {
      return 0;
    }
  }

  function getDomWordCount() {
    return extractCleanWordCount(document.body);
  }

  async function calculateWordCountComparison() {
    try {
      const renderedWords = getDomWordCount();
      const res = await fetch(window.location.href, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'Accept': 'text/html,application/xhtml+xml' }
      });
      if (!res.ok) return null;
      const rawHtml = await res.text();
      const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
      const staticWords = extractCleanWordCount(doc.body);

      const diff = Math.max(0, renderedWords - staticWords);
      const jsPercent = renderedWords > 0 ? Math.min(100, Math.round((diff / renderedWords) * 100)) : 0;

      state.wordCountComp = {
        staticWords,
        renderedWords,
        diff,
        jsPercent,
        isHeavyJs: jsPercent > 40,
        timestamp: new Date().toLocaleTimeString()
      };
      return state.wordCountComp;
    } catch (err) {
      console.warn('[Maciota SEO] calculateWordCountComparison error:', err);
      return null;
    }
  }

  function simulateRobotsTxtRules(rawText, testPath) {
    if (!rawText || !rawText.trim()) {
      return { allowed: true, reason: 'Arquivo robots.txt vazio ou inexistente. Rastreamento liberado para todos os robôs.' };
    }
    const lines = rawText.split('\n').map(l => l.trim());
    let inRelevantGroup = false;
    let relevantDisallows = [];
    let relevantAllows = [];

    for (const line of lines) {
      if (!line || line.startsWith('#')) continue;
      const matchUa = line.match(/^User-agent:\s*(.+)$/i);
      if (matchUa) {
        const ua = matchUa[1].trim().toLowerCase();
        if (ua === '*' || ua === 'googlebot') {
          inRelevantGroup = true;
        } else {
          inRelevantGroup = false;
        }
        continue;
      }
      if (inRelevantGroup) {
        const matchAllow = line.match(/^Allow:\s*(.+)$/i);
        if (matchAllow) {
          relevantAllows.push(matchAllow[1].trim());
          continue;
        }
        const matchDisallow = line.match(/^Disallow:\s*(.+)$/i);
        if (matchDisallow) {
          relevantDisallows.push(matchDisallow[1].trim());
          continue;
        }
      }
    }

    function matchesPattern(pattern, path) {
      if (!pattern) return false;
      let regexStr = '^' + pattern
        .replace(/[-/\\^$+?.()|[\]{}]/g, '\\$&')
        .replace(/\\\*/g, '.*')
        .replace(/\\\$$/g, '$');
      try {
        return new RegExp(regexStr).test(path);
      } catch (_) {
        return path.startsWith(pattern);
      }
    }

    for (const a of relevantAllows) {
      if (matchesPattern(a, testPath)) {
        return { allowed: true, rule: `Allow: ${a}`, reason: `Permitido explicitamente pela regra: Allow: ${a}` };
      }
    }

    for (const d of relevantDisallows) {
      if (matchesPattern(d, testPath)) {
        return { allowed: false, rule: `Disallow: ${d}`, reason: `Bloqueado para o Googlebot pela regra: Disallow: ${d}` };
      }
    }

    return { allowed: true, rule: null, reason: 'Nenhuma regra Disallow correspondente. Rastreamento liberado para o Googlebot.' };
  }

  function runEditorialAnalysis() {
    const path = window.location.pathname.toLowerCase();

    const contentPathRegex = /\/(blog|noticias?|news|artigos?|articles?|posts?|materias?|guias?|reportagens?|conteudo|opiniao)(\/|$)/i;
    const isContentByPath = contentPathRegex.test(path);

    const articleSchemaTypes = ['Article', 'NewsArticle', 'BlogPosting', 'TechArticle', 'ScholarlyArticle', 'Report'];
    const hasArticleSchema = state.schemas ? state.schemas.some(s => articleSchemaTypes.includes(s)) : false;

    const isContentPage = isContentByPath || hasArticleSchema;

    let authorName = '';
    let authorHref = '';
    let hasRelAuthor = false;
    let hasAuthorLink = false;
    let authorElementDesc = '';

    const authorCandidates = deepQuerySelectorAll(
      'a[rel*="author"], [itemprop="author"], a[href*="/author/"], a[href*="/autor/"], a[href*="/autores/"], a[href*="/team/"], a[href*="/equipe/"], a[href*="/perfil/"], ' +
      '[class*="author-name"], [class*="author_name"], [class*="autor-nome"], [class*="post-author"], [class*="entry-author"], [class*="article-author"], .author, .autor, .byline'
    );

    let bestAuthorEl = null;

    for (const el of authorCandidates) {
      if (hostElement && hostElement.contains(el)) continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;

      const text = (el.innerText || el.textContent || '').trim();
      if (text.length >= 2 && text.length < 80 && !/^(home|início|compartilhe|leia mais|comentários|categorias?|tags?)$/i.test(text)) {
        bestAuthorEl = el;
        break;
      }
    }

    if (!bestAuthorEl) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
      let node;
      while ((node = walker.nextNode())) {
        if (hostElement && hostElement.contains(node.parentElement)) continue;
        const val = node.nodeValue.trim();
        if (/^(por|by|escrito por|autor:|autores:)\s+[\w\s\u00C0-\u00FF]{2,40}/i.test(val)) {
          bestAuthorEl = node.parentElement;
          break;
        }
      }
    }

    if (bestAuthorEl) {
      let rawText = (bestAuthorEl.innerText || bestAuthorEl.textContent || '').trim();
      rawText = rawText.replace(/^(por\s*:?|by\s*:?|escrito\s+por\s*:?|autor\s*:?|autores\s*:?)\s*/i, '').trim();
      const firstLine = rawText.split('\n')[0].trim();
      authorName = firstLine.slice(0, 60);

      let linkEl = bestAuthorEl.tagName.toLowerCase() === 'a' ? bestAuthorEl : bestAuthorEl.querySelector('a');
      if (!linkEl && bestAuthorEl.parentElement && bestAuthorEl.parentElement.tagName.toLowerCase() === 'a') {
        linkEl = bestAuthorEl.parentElement;
      }

      if (linkEl) {
        hasAuthorLink = true;
        authorHref = linkEl.getAttribute('href') || linkEl.href || '';
        const rel = (linkEl.getAttribute('rel') || '').toLowerCase();
        hasRelAuthor = rel.split(/\s+/).includes('author');
      }
      authorElementDesc = `<${bestAuthorEl.tagName.toLowerCase()}${bestAuthorEl.id ? '#' + bestAuthorEl.id : ''}${bestAuthorEl.className && typeof bestAuthorEl.className === 'string' ? '.' + bestAuthorEl.className.trim().split(/\s+/)[0] : ''}>`;
    }

    const schemaAuthors = extractSchemaAuthors();
    const authorComparison = compareAuthorNames(authorName, schemaAuthors);
    const schemaAuthorName = authorComparison.schemaAuthorNames.join(', ') || '';

    let datePublished = '';
    let dateModified = '';
    let dateDisplay = '';
    let dateType = 'nenhuma';
    let dateElementDesc = '';

    const timeElements = deepQuerySelectorAll('time, [itemprop="datePublished"], [itemprop="dateModified"], [class*="date"], [class*="publish"], [class*="atualizad"], [class*="modificad"], [class*="entry-date"]');

    for (const el of timeElements) {
      if (hostElement && hostElement.contains(el)) continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;

      const dtAttr = el.getAttribute('datetime') || el.getAttribute('content') || '';
      const text = (el.innerText || el.textContent || '').trim();
      const itemprop = (el.getAttribute('itemprop') || '').toLowerCase();

      const hasDatePattern = dtAttr.length > 5 ||
        /\b\d{1,2}[\/\.-]\d{1,2}[\/\.-]\d{2,4}\b/.test(text) ||
        /\b\d{4}-\d{2}-\d{2}\b/.test(text) ||
        /\b\d{1,2}\s+de\s+[a-zç]+\s+de\s+\d{4}\b/i.test(text);

      if (hasDatePattern) {
        const isMod = itemprop.includes('modified') || /atualizad|modificad|updated/i.test(el.className || '') || /atualizad|modificad|updated/i.test(text);
        const isPub = itemprop.includes('published') || /publish|publicad/i.test(el.className || '') || /publicad|published/i.test(text);

        const val = text || dtAttr;
        if (isMod && !dateModified) {
          dateModified = val;
        } else if (isPub && !datePublished) {
          datePublished = val;
        } else if (!dateDisplay) {
          dateDisplay = val;
        }

        if (!dateElementDesc) {
          dateElementDesc = `<${el.tagName.toLowerCase()}${dtAttr ? ` datetime="${dtAttr}"` : ''}>`;
        }
      }
    }

    if (datePublished && dateModified) {
      dateType = 'ambas';
      dateDisplay = `Pub: ${datePublished} | Mod: ${dateModified}`;
    } else if (dateModified) {
      dateType = 'alteracao';
      dateDisplay = `Modificado: ${dateModified}`;
    } else if (datePublished) {
      dateType = 'publicacao';
      dateDisplay = `Publicado: ${datePublished}`;
    } else if (dateDisplay) {
      dateType = 'generica';
    }

    const hasAuthor = Boolean(authorName && authorName.length >= 2);
    const hasDate = Boolean(dateDisplay || datePublished || dateModified);

    let status = 'neutral';
    let label = 'N/A';
    let summary = 'Página institucional / Não editorial';

    if (isContentPage) {
      if (authorComparison.match === 'divergent') {
        status = 'danger';
        label = '⚠️ Autor Divergente';
        summary = `Divergência crítica: Autor no frontend ("${authorName}") diverge do declarado no Schema.org ("${schemaAuthorName}").`;
      } else if (hasAuthor && hasAuthorLink && hasRelAuthor && hasDate) {
        if (authorComparison.match === 'match') {
          status = 'good';
          label = '✓ E-E-A-T OK';
          summary = `Autor ("${authorName}") validado no DOM e Schema.org, com link de bio, rel="author" e data visível (${dateDisplay}).`;
        } else {
          status = 'warn';
          label = '⚠️ Schema s/ Autor';
          summary = `Autor ("${authorName}") com link de bio e data no frontend, mas autor ausente no Schema.org.`;
        }
      } else if (hasAuthor && hasDate && (!hasAuthorLink || !hasRelAuthor)) {
        status = 'warn';
        label = !hasAuthorLink ? '⚠️ Sem Link Bio' : '⚠️ Sem rel="author"';
        summary = `Autor ("${authorName}") e Data encontrados, mas ${!hasAuthorLink ? 'o autor não possui link para página de bio' : 'o link do autor não possui rel="author"'}.`;
      } else if (hasAuthor && !hasDate) {
        status = 'warn';
        label = '⚠️ Sem Data';
        summary = `Autor ("${authorName}") identificado, mas nenhuma data de publicação/alteração encontrada no frontend.`;
      } else if (!hasAuthor && hasDate) {
        status = 'warn';
        label = '⚠️ Sem Autor';
        summary = `Data (${dateDisplay}) identificada, mas nenhum autor encontrado no frontend.`;
      } else {
        status = 'danger';
        label = '✕ Sem Autor & Data';
        summary = 'Página de conteúdo editorial sem indicação visível de autor e data no frontend (risco E-E-A-T).';
      }
    }

    state.editorial = {
      isContentPage,
      hasAuthor,
      authorName: authorName || 'Não detectado',
      hasAuthorLink,
      authorHref: authorHref || '-',
      hasRelAuthor,
      schemaAuthors,
      schemaAuthorName: schemaAuthorName || 'Não declarado no Schema',
      authorComparison,
      hasDate,
      dateDisplay: dateDisplay || 'Não detectada',
      datePublished: datePublished || '-',
      dateModified: dateModified || '-',
      dateType,
      authorElementDesc,
      dateElementDesc,
      status,
      label,
      summary
    };

    updateEditorialChipInHud();
    updateEditorialModalPane();
  }

  function analyzeEditorial() {
    scheduleEditorialAnalysis(false);
  }

  function analyzeBreadcrumbs() {
    const isContentPage = Boolean(state.editorial?.isContentPage);

    let hasSchema = false;
    let rawBreadcrumbs = [];

    if (Array.isArray(state.rawSchemas)) {
      const findBreadcrumbs = (item) => {
        if (!item || typeof item !== 'object') return;
        const type = item['@type'];
        if (type === 'BreadcrumbList' || (Array.isArray(type) && type.includes('BreadcrumbList'))) {
          hasSchema = true;
          if (Array.isArray(item.itemListElement)) {
            rawBreadcrumbs.push(item.itemListElement);
          }
        }
        if (Array.isArray(item['@graph'])) {
          item['@graph'].forEach(findBreadcrumbs);
        }
      };
      state.rawSchemas.forEach(findBreadcrumbs);
    }

    const microdataBreadcrumb = deepQuerySelectorAll('[itemtype*="BreadcrumbList"], [itemtype*="breadcrumb"]');
    if (microdataBreadcrumb.length > 0) {
      hasSchema = true;
    }

    let schemaItems = [];
    if (rawBreadcrumbs.length > 0) {
      const list = rawBreadcrumbs[0];
      schemaItems = list.map((item, idx) => {
        const name = item.name || (item.item && item.item.name) || `Nível ${idx + 1}`;
        const url = item.item && typeof item.item === 'string' ? item.item : (item.item && item.item['@id'] ? item.item['@id'] : (item.id || ''));
        const pos = item.position || (idx + 1);
        return { position: pos, name: String(name).trim(), url };
      }).sort((a, b) => a.position - b.position);
    }

    let hasFrontend = false;
    let frontendItems = [];
    let frontendElementDesc = '';

    const frontendSelectors = [
      'nav[aria-label*="breadcrumb" i]',
      'nav[aria-label*="migalhas" i]',
      'nav[aria-label*="trilha" i]',
      'nav[aria-label*="caminho" i]',
      'nav[aria-label*="você está aqui" i]',
      'nav[aria-label*="voce esta aqui" i]',
      '[class*="breadcrumb" i]',
      '[id*="breadcrumb" i]',
      '[class~="bread" i]',
      '[class^="bread-" i]',
      '[class^="bread_" i]',
      '[class$="-bread" i]',
      '[class$="_bread" i]',
      '[id~="bread" i]',
      '[id^="bread-" i]',
      '[id^="bread_" i]',
      '[class*="crumb" i]',
      '[id*="crumb" i]',
      '[class*="trilha" i]',
      '[id*="trilha" i]',
      'ol[class*="breadcrumb" i]',
      'ul[class*="breadcrumb" i]',
      'nav:has(ol [aria-current="page"])',
      '[itemtype*="BreadcrumbList"]'
    ];

    const candidateContainers = deepQuerySelectorAll(frontendSelectors.join(', '));
    let bestContainer = null;

    for (const container of candidateContainers) {
      if (hostElement && hostElement.contains(container)) continue;
      const style = window.getComputedStyle(container);
      if (style.display === 'none' || style.visibility === 'hidden') continue;

      const links = container.querySelectorAll('a');
      if (links.length >= 1) {
        bestContainer = container;
        break;
      }
    }

    if (bestContainer) {
      hasFrontend = true;
      frontendElementDesc = `<${bestContainer.tagName.toLowerCase()}${bestContainer.id ? '#' + bestContainer.id : ''}${bestContainer.className && typeof bestContainer.className === 'string' ? '.' + bestContainer.className.trim().split(/\s+/)[0] : ''}>`;

      const items = [];
      const linksOrItems = bestContainer.querySelectorAll('a, li, span[aria-current], span.breadcrumb-item');
      linksOrItems.forEach(el => {
        const text = (el.innerText || el.textContent || '').trim();
        const href = el.getAttribute('href') || '';
        if (text && text.length > 0 && text.length < 50 && !/^[>/»|·•]$/.test(text)) {
          if (!items.some(i => i.name === text)) {
            items.push({ name: text, href });
          }
        }
      });
      frontendItems = items;
    }

    let status = 'neutral';
    let label = 'Ausente';
    let summary = '';

    if (isContentPage) {
      if (hasSchema && hasFrontend) {
        status = 'good';
        label = '✓ OK (Schema+Visual)';
        summary = `Página de conteúdo com Breadcrumbs completos: Schema.org (${schemaItems.length || 'Microdata'} itens) e Frontend visual (${frontendItems.length} itens).`;
      } else if (hasSchema && !hasFrontend) {
        status = 'warn';
        label = '⚠️ Falta no Frontend';
        summary = 'Atenção: BreadcrumbList presente no Schema.org, mas AUSENTE visualmente no frontend (obrigatório para páginas de conteúdo editorial).';
      } else if (!hasSchema && hasFrontend) {
        status = 'warn';
        label = '⚠️ Falta no Schema';
        summary = 'Atenção: Breadcrumbs visíveis no frontend, mas AUSENTES no dado estruturado Schema.org (BreadcrumbList).';
      } else {
        status = 'danger';
        label = '✕ Sem Breadcrumb';
        summary = 'Crítico: Página de conteúdo editorial sem Schema.org BreadcrumbList e sem Breadcrumbs visíveis no frontend!';
      }
    } else {
      if (hasSchema) {
        status = 'good';
        label = '✓ Schema OK';
        summary = `Dado estruturado BreadcrumbList presente no Schema.org com ${schemaItems.length || 'Microdata'} níveis.${hasFrontend ? ' Também visível no frontend.' : ''}`;
      } else {
        status = 'warn';
        label = '⚠️ Sem Schema';
        summary = 'BreadcrumbList não detectado (recomendado para todas as páginas do site).';
      }
    }

    state.breadcrumbs = {
      hasSchema,
      schemaItems,
      schemaCount: schemaItems.length,
      schemaHierarchy: schemaItems.map(i => i.name).join(' > ') || (hasSchema ? 'Detectado no Microdata' : 'Nenhum'),
      hasFrontend,
      frontendItems,
      frontendCount: frontendItems.length,
      frontendHierarchy: frontendItems.map(i => i.name).join(' > ') || 'Nenhum',
      frontendElementDesc,
      status,
      label,
      summary,
      isContentPage
    };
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

    const iframeElements = deepQuerySelectorAll('iframe');
    state.iframesCount = iframeElements.length;
    state.iframesList = iframeElements.map(f => ({
      src: f.getAttribute('src') || f.src || '',
      title: f.getAttribute('title') || f.getAttribute('aria-label') || '',
      loading: f.getAttribute('loading') || 'eager'
    }));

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

    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => runAdvancedDiagnostics(), { timeout: 1500 });
    } else {
      setTimeout(() => runAdvancedDiagnostics(), 300);
    }
  }

  function analyzeNetworkPerf(netHeaders = null) {
    const navEntry = performance.getEntriesByType('navigation')[0];
    const encoded = navEntry?.encodedBodySize || 0;
    const decoded = navEntry?.decodedBodySize || 0;

    let encoding = (netHeaders?.contentEncoding || '').toLowerCase();
    let isCompressed = false;
    let ratio = '0%';

    if (encoding) {
      isCompressed = ['br', 'gzip', 'zstd', 'deflate'].some(e => encoding.includes(e));
    } else if (encoded > 0 && decoded > encoded) {
      isCompressed = true;
      encoding = 'br / gzip (detectado)';
    } else if (encoded > 0 && decoded === encoded) {
      encoding = 'identity (sem compressão)';
      isCompressed = false;
    } else {
      encoding = 'Ativo (via servidor)';
      isCompressed = true;
    }

    if (decoded > 0 && encoded > 0 && decoded > encoded) {
      ratio = (((decoded - encoded) / decoded) * 100).toFixed(1) + '%';
    }

    const cacheControl = netHeaders?.cacheControl || '';
    const etag = netHeaders?.etag || '';
    const expires = netHeaders?.expires || '';
    const age = netHeaders?.age || '';
    const lastModified = netHeaders?.lastModified || '';

    let cachingStatus = 'warn';
    let cachingSummary = 'Sem cabeçalho Cache-Control explícito';
    let cachingRecommendation = 'Configure Cache-Control para permitir cacheamento inteligente em navegadores e CDN.';

    if (cacheControl) {
      const lowerCc = cacheControl.toLowerCase();
      if (lowerCc.includes('no-store')) {
        cachingStatus = 'danger';
        cachingSummary = 'no-store (Cache desativado)';
        cachingRecommendation = 'Navegadores e CDNs estão proibidos de armazenar em cache. Adequado para dados autenticados/sensíveis.';
      } else if (lowerCc.includes('max-age')) {
        const match = lowerCc.match(/max-age=(\d+)/);
        const maxAgeSec = match ? parseInt(match[1], 10) : 0;
        if (maxAgeSec >= 86400) {
          cachingStatus = 'good';
          cachingSummary = `Cache Longo (${maxAgeSec}s, ~${Math.round(maxAgeSec / 86400)}d)`;
          cachingRecommendation = 'conforme tempo de retenção para conteúdo estático.';
        } else if (maxAgeSec > 0) {
          cachingStatus = 'good';
          cachingSummary = `Cache Temporário (${maxAgeSec}s, ~${Math.round(maxAgeSec / 60)}min)`;
          cachingRecommendation = 'Cache de curta duração adequado para páginas dinâmicas.';
        } else {
          cachingStatus = 'warn';
          cachingSummary = 'max-age=0 (Revalidação contínua)';
          cachingRecommendation = 'Força revalidação com o servidor a cada requisição.';
        }
        if (lowerCc.includes('stale-while-revalidate')) {
          cachingSummary += ' + stale-while-revalidate';
        }
      } else if (lowerCc.includes('no-cache')) {
        cachingStatus = 'warn';
        cachingSummary = 'no-cache (Revalidação obrigatória via ETag)';
        cachingRecommendation = 'Navegador armazena o arquivo mas valida modificações com o servidor antes de usar.';
      }
    }

    return {
      compression: {
        encoding: encoding || (isCompressed ? 'br / gzip' : 'identity'),
        isCompressed,
        ratio,
        encodedBytes: encoded,
        decodedBytes: decoded,
        encodedFormatted: encoded > 0 ? formatBytes(encoded) : '-',
        decodedFormatted: decoded > 0 ? formatBytes(decoded) : '-',
        status: isCompressed ? 'good' : (encoding.includes('identity') ? 'danger' : 'warn'),
        recommendation: isCompressed 
          ? `Compressão ${encoding.toUpperCase()} ativa (economia de ~${ratio} em tráfego de rede).` 
          : 'Habilite compressão Brotli (br) ou Gzip no servidor para reduzir arquivos em até 70-80%.'
      },
      caching: {
        cacheControl: cacheControl || 'Ausente',
        etag: etag || 'Ausente',
        expires: expires || 'Ausente',
        age: age || null,
        status: cachingStatus,
        summary: cachingSummary,
        recommendation: cachingRecommendation
      },
      lastModified: {
        header: lastModified || null,
        date: lastModified ? new Date(lastModified).toLocaleString('pt-BR') : 'Não informado pelo servidor',
        hasHeader: Boolean(lastModified)
      }
    };
  }

  function analyzeDomStructure() {
    const allElements = document.getElementsByTagName('*');
    const totalElements = allElements.length;

    let maxDepth = 0;
    let deepestElement = null;
    let maxChildren = 0;
    let maxChildrenTag = '';

    for (let i = 0; i < totalElements; i++) {
      const el = allElements[i];
      const childCount = el.children.length;
      if (childCount > maxChildren) {
        maxChildren = childCount;
        maxChildrenTag = el.tagName.toLowerCase() + (el.id ? '#' + el.id : (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''));
      }

      let depth = 0;
      let cur = el;
      while (cur && cur !== document.documentElement) {
        depth++;
        cur = cur.parentElement;
      }
      if (depth > maxDepth) {
        maxDepth = depth;
        deepestElement = el;
      }
    }

    const path = [];
    let cur = deepestElement;
    while (cur && cur !== document.documentElement && path.length < 5) {
      path.unshift(cur.tagName.toLowerCase() + (cur.id ? '#' + cur.id : (cur.className && typeof cur.className === 'string' ? '.' + cur.className.trim().split(/\s+/)[0] : '')));
      cur = cur.parentElement;
    }
    const deepestSelector = path.length > 0 ? '... > ' + path.join(' > ') : 'html > body';

    const isGood = totalElements < 800 && maxDepth < 32;
    const isWarn = (totalElements >= 800 && totalElements <= 1400) || (maxDepth >= 32 && maxDepth <= 45);
    const status = isGood ? 'good' : (isWarn ? 'warn' : 'danger');

    return {
      totalElements,
      maxDepth,
      deepestSelector,
      maxChildren,
      maxChildrenTag,
      status,
      recommendation: totalElements > 1400 
        ? 'Árvore DOM excessiva (> 1.400 nós). Isso eleva o consumo de memória, atrasa o cálculo de layout e prejudica o INP.' 
        : (maxDepth >= 32 ? 'Aninhamento de DOM profundo (≥ 32 níveis). Considere achatar a estrutura HTML para acelerar o cálculo de estilos.' : 'Tamanho e profundidade do DOM perfeitamente equilibrados.')
    };
  }

  function analyzeCssDiagnostics() {
    let rulesCount = 0;
    let sheetsCount = 0;
    let inlineStylesCount = document.querySelectorAll('style').length;
    let importCount = 0;
    const importRules = [];
    let importantCount = 0;
    const importantSelectors = [];

    const sheets = document.styleSheets;
    sheetsCount = sheets.length;

    for (let i = 0; i < sheets.length; i++) {
      const sheet = sheets[i];
      try {
        const rules = sheet.cssRules || sheet.rules;
        if (!rules) continue;
        rulesCount += rules.length;

        for (let j = 0; j < rules.length; j++) {
          const rule = rules[j];
          if (rule instanceof CSSImportRule || rule.type === 3) {
            importCount++;
            if (importRules.length < 8) importRules.push(rule.href || 'URL externa');
          } else if (rule.cssText && rule.cssText.includes('!important')) {
            importantCount++;
            if (importantSelectors.length < 5 && rule.selectorText) {
              importantSelectors.push(rule.selectorText);
            }
          }
        }
      } catch (_) {
      }
    }

    const inlineTags = document.querySelectorAll('style');
    inlineTags.forEach(st => {
      const text = st.textContent || '';
      const matches = text.match(/@import\s+[^;]+;/gi);
      if (matches) {
        matches.forEach(m => {
          if (!importRules.includes(m)) {
            importCount++;
            if (importRules.length < 8) importRules.push(m.slice(0, 80));
          }
        });
      }
      const impMatches = text.match(/!important/gi);
      if (impMatches) {
        importantCount += impMatches.length;
      }
    });

    const status = importCount === 0 && importantCount <= 20 ? 'good' : (importantCount > 50 || importCount > 2 ? 'danger' : 'warn');

    return {
      rulesCount,
      sheetsCount,
      inlineStylesCount,
      importCount,
      importRules,
      importantCount,
      importantSelectors,
      status,
      recommendation: importCount > 0 
        ? 'Evite regras @import em CSS: elas criam cascatas de download em série que atrasam o FCP e LCP. Prefira <link rel="stylesheet"> ou combine os estilos.' 
        : (importantCount > 25 ? 'Uso elevado de !important detectado. Isso gera dívida técnica de especificidade e impede sobreposição limpa de temas/responsividade.' : 'Estrutura de regras CSS, especificidade e imports dentro dos padrões de alta performance.')
    };
  }

  function analyzeWebfontsDiagnostics() {
    const resources = performance.getEntriesByType('resource');
    const fontsList = [];
    let totalBytes = 0;
    let woff2Count = 0;
    let woffCount = 0;
    let ttfCount = 0;
    let otfCount = 0;
    let otherCount = 0;

    resources.forEach(res => {
      const url = res.name || '';
      const lower = url.toLowerCase();
      const isFont = res.initiatorType === 'font' || /\.(woff2?|ttf|otf|eot)(\?.*)?$/i.test(lower);

      if (isFont) {
        const size = res.transferSize || res.decodedBodySize || res.encodedBodySize || 0;
        totalBytes += size;

        let format = 'outro';
        if (lower.includes('.woff2') || lower.includes('format=woff2') || lower.includes('format("woff2")')) {
          format = 'woff2';
          woff2Count++;
        } else if (lower.includes('.woff') || lower.includes('format=woff')) {
          format = 'woff';
          woffCount++;
        } else if (lower.includes('.ttf')) {
          format = 'ttf';
          ttfCount++;
        } else if (lower.includes('.otf')) {
          format = 'otf';
          otfCount++;
        } else {
          otherCount++;
        }

        let fileName = 'font';
        try {
          const u = new URL(url);
          fileName = u.pathname.split('/').pop()?.split('?')[0] || u.hostname;
        } catch (_) {
          fileName = url.slice(-30);
        }

        fontsList.push({
          name: fileName,
          url,
          format: format.toUpperCase(),
          size,
          formatted: formatBytes(size)
        });
      }
    });

    let declaredFacesCount = 0;
    let loadedFacesCount = 0;
    let unloadedFacesCount = 0;
    try {
      if (document.fonts) {
        declaredFacesCount = document.fonts.size || 0;
        document.fonts.forEach(ff => {
          if (ff.status === 'loaded') loadedFacesCount++;
          else if (ff.status === 'unloaded') unloadedFacesCount++;
        });
      }
    } catch (_) {}

    const totalCount = fontsList.length;
    const hasLegacyFormats = ttfCount > 0 || otfCount > 0;
    const status = hasLegacyFormats || totalBytes > 300 * 1024 ? 'warn' : 'good';

    return {
      totalCount,
      declaredFacesCount,
      loadedFacesCount,
      unloadedFacesCount,
      totalBytes,
      totalFormatted: formatBytes(totalBytes),
      woff2Count,
      woffCount,
      ttfCount,
      otfCount,
      otherCount,
      items: fontsList.sort((a, b) => b.size - a.size),
      status,
      recommendation: hasLegacyFormats 
        ? 'Formatos legados TTF/OTF detectados na rede. Converta para WOFF2 para economizar até 30% a 50% de banda.' 
        : (totalBytes > 250 * 1024 ? 'Carga total de webfonts pesada (> 250 KB). Aplique unicode-range subsetting e font-display: swap.' : 'Tipografia web moderna utilizando WOFF2 comprimido.')
    };
  }

  function analyzeRenderBlockingDiagnostics() {
    const blockingCss = [];
    const blockingJs = [];
    const cascadeIssues = [];
    const seenBlockingUrls = new Set();

    try {
      const perfResources = performance.getEntriesByType('resource') || [];
      perfResources.forEach(res => {
        if (res.renderBlockingStatus !== 'blocking') return;
        const href = res.name || '';
        if (!href || seenBlockingUrls.has(href)) return;
        seenBlockingUrls.add(href);
        const size = res.transferSize || res.encodedBodySize || 0;
        const isTaoRestricted = size === 0 && !href.startsWith(window.location.origin) && !href.startsWith('data:');
        const fileName = href.split('/').pop()?.split('?')[0] || 'recurso';
        if (res.initiatorType === 'link' || /\.css(\?|$)/i.test(href)) {
          blockingCss.push({
            href,
            fileName,
            size,
            isTaoRestricted,
            verifiedByBrowser: true,
            formatted: size > 0 ? formatBytes(size) : (isTaoRestricted ? 'Restrito por TAO' : 'renderBlockingStatus'),
            media: 'blocking'
          });
        } else if (res.initiatorType === 'script' || /\.js(\?|$)/i.test(href)) {
          blockingJs.push({
            src: href,
            fileName,
            size,
            isTaoRestricted,
            verifiedByBrowser: true,
            formatted: size > 0 ? formatBytes(size) : (isTaoRestricted ? 'Restrito por TAO' : 'renderBlockingStatus'),
            inHead: true
          });
        }
      });
    } catch (_) {}

    const headLinks = document.head ? Array.from(document.head.querySelectorAll('link[rel="stylesheet"]')) : [];
    headLinks.forEach(link => {
      const media = (link.getAttribute('media') || 'all').trim().toLowerCase();
      const isPrintOnly = media === 'print';
      const isAsync = link.getAttribute('rel') === 'preload' || link.hasAttribute('onload');

      if (!isPrintOnly && !isAsync) {
        const href = link.href || link.getAttribute('href') || '';
        if (!href || seenBlockingUrls.has(href)) return;
        try {
          const match = performance.getEntriesByName(href)[0];
          if (match && match.renderBlockingStatus && match.renderBlockingStatus !== 'blocking') return;
        } catch (_) {}
        seenBlockingUrls.add(href);
        let size = 0;
        try {
          const match = performance.getEntriesByName(href)[0];
          if (match) size = match.transferSize || match.encodedBodySize || 0;
        } catch (_) {}
        const isTaoRestricted = size === 0 && !href.startsWith(window.location.origin) && !href.startsWith('data:');
        blockingCss.push({
          href,
          fileName: href.split('/').pop()?.split('?')[0] || 'stylesheet.css',
          size,
          isTaoRestricted,
          verifiedByBrowser: false,
          formatted: size > 0 ? formatBytes(size) : (isTaoRestricted ? 'Restrito por TAO' : 'No <head>'),
          media
        });
      }
    });

    const headScripts = document.head ? Array.from(document.head.querySelectorAll('script[src]')) : [];
    headScripts.forEach(script => {
      const isAsync = script.hasAttribute('async');
      const isDefer = script.hasAttribute('defer');
      const isModule = script.getAttribute('type') === 'module';

      if (!isAsync && !isDefer && !isModule) {
        const src = script.src || script.getAttribute('src') || '';
        if (!src || seenBlockingUrls.has(src)) return;
        try {
          const match = performance.getEntriesByName(src)[0];
          if (match && match.renderBlockingStatus && match.renderBlockingStatus !== 'blocking') return;
        } catch (_) {}
        seenBlockingUrls.add(src);
        let size = 0;
        try {
          const match = performance.getEntriesByName(src)[0];
          if (match) size = match.transferSize || match.encodedBodySize || 0;
        } catch (_) {}
        const isTaoRestricted = size === 0 && !src.startsWith(window.location.origin) && !src.startsWith('data:');
        blockingJs.push({
          src,
          fileName: src.split('/').pop()?.split('?')[0] || 'script.js',
          size,
          isTaoRestricted,
          verifiedByBrowser: false,
          formatted: size > 0 ? formatBytes(size) : (isTaoRestricted ? 'Restrito por TAO' : 'Síncrono'),
          inHead: true
        });
      }
    });

    if (document.head) {
      const children = Array.from(document.head.children);
      let foundBlockingScript = false;
      children.forEach(child => {
        if (child.tagName === 'SCRIPT' && child.src && !child.async && !child.defer && child.type !== 'module') {
          foundBlockingScript = true;
        } else if (foundBlockingScript && child.tagName === 'LINK' && child.rel === 'stylesheet') {
          cascadeIssues.push(`CSS declarado após script síncrono: ${child.getAttribute('href')?.split('/').pop()?.split('?')[0] || 'stylesheet'}`);
        }
      });
    }

    let totalBlockingBytes = 0;
    const blockingItemsList = [];
    [...blockingCss, ...blockingJs].forEach(item => {
      if (item.size > 0) totalBlockingBytes += item.size;
      blockingItemsList.push({
        name: item.fileName,
        type: item.href ? 'CSS' : 'JS',
        sizeFormatted: item.formatted,
        verifiedByBrowser: Boolean(item.verifiedByBrowser)
      });
    });

    const status = blockingJs.length > 0 || cascadeIssues.length > 0 ? 'danger' : (blockingCss.length > 3 ? 'warn' : 'good');

    return {
      blockingCssCount: blockingCss.length,
      blockingCss,
      blockingJsCount: blockingJs.length,
      blockingJs,
      cascadeIssuesCount: cascadeIssues.length,
      cascadeIssues,
      totalBlockingFormatted: totalBlockingBytes > 0 ? formatBytes(totalBlockingBytes) : (blockingItemsList.some(i => i.sizeFormatted === 'Restrito por TAO') ? 'Restrito por TAO' : '0 KB'),
      coverageItems: blockingItemsList,
      status,
      recommendation: blockingJs.length > 0 
        ? 'Scripts síncronos no <head> paralisam a montagem do DOM e atrasam FCP e LCP. Adicione os atributos `defer` ou `async` nesses scripts.' 
        : (cascadeIssues.length > 0 ? 'Problema crítico de cascata: folhas de estilo declaradas após scripts síncronos forçam o navegador a pausar a renderização.' : 'Carregamento crítico de scripts e CSS sem bloqueios severos.')
    };
  }

  function analyzeLazyloadAboveFold() {
    const vpHeight = window.innerHeight || document.documentElement.clientHeight || 800;
    const vpWidth = window.innerWidth || document.documentElement.clientWidth || 1200;

    const allImgs = deepQuerySelectorAll('img');
    const aboveFoldImages = [];
    const lazyAboveFoldImages = [];
    const lazyHighPriorityConflicts = [];

    allImgs.forEach(img => {
      try {
        if (hostElement && hostElement.contains(img)) return;
        const loadingAttr = (img.getAttribute('loading') || '').toLowerCase();
        const fetchPriority = (img.getAttribute('fetchpriority') || '').toLowerCase();
        const src = img.currentSrc || img.src || img.getAttribute('src') || '';
        const isLazy = loadingAttr === 'lazy';

        let selector = img.tagName.toLowerCase();
        if (img.id && typeof img.id === 'string') selector += '#' + img.id;
        else if (img.className && typeof img.className === 'string') {
          const fc = img.className.trim().split(/\s+/)[0];
          if (fc) selector += '.' + fc;
        }

        if (isLazy && fetchPriority === 'high') {
          lazyHighPriorityConflicts.push({ src: src.slice(0, 120), selector });
        }

        const rect = img.getBoundingClientRect();
        const isAboveFold = rect.top < vpHeight && rect.bottom > 0 && rect.left < vpWidth && rect.right > 0 && rect.width > 25 && rect.height > 25;

        if (isAboveFold) {
          const imgData = {
            src: src.slice(0, 120),
            selector,
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            loading: loadingAttr || 'eager (padrão)',
            fetchpriority: fetchPriority || 'auto',
            isLazy
          };

          aboveFoldImages.push(imgData);
          if (isLazy) {
            lazyAboveFoldImages.push(imgData);
          }
        }
      } catch (_) {}
    });

    const preloadLink = document.querySelector('link[rel="preload"][as="image"]');
    const lcpPreloadDetected = Boolean(preloadLink);

    const status = (lazyAboveFoldImages.length > 0 || lazyHighPriorityConflicts.length > 0) ? 'danger' : 'good';

    return {
      aboveFoldImagesCount: aboveFoldImages.length,
      lazyAboveFoldCount: lazyAboveFoldImages.length,
      lazyHighPriorityConflictCount: lazyHighPriorityConflicts.length,
      lazyHighPriorityConflicts,
      aboveFoldImages,
      lazyAboveFoldImages,
      lcpPreloadDetected,
      preloadHref: preloadLink ? (preloadLink.getAttribute('href') || '') : '',
      status,
      recommendation: lazyAboveFoldImages.length > 0 
        ? '🚨 ERRO GRAVE DE LCP: Detectado loading="lazy" em imagens no topo da tela (Above the Fold)! O navegador atrasa o download até o cálculo completo de layout, aumentando o LCP em centenas de milissegundos. Remova o atributo loading="lazy" e adicione fetchpriority="high".' 
        : (lazyHighPriorityConflicts.length > 0
            ? '🚨 CONFLITO DE PRIORIDADE: Imagem(ns) usando loading="lazy" junto com fetchpriority="high". Remova loading="lazy" se o elemento for crítico.'
            : (aboveFoldImages.length > 0 && !lcpPreloadDetected ? 'Dica de LCP: Se a imagem principal do topo for o elemento LCP, configure fetchpriority="high" ou declare <link rel="preload" as="image"> no <head>.' : 'Imagens no topo da tela sem lazy-loading incorreto.'))
    };
  }

  function analyzeImageDimensions() {
    const allImgs = deepQuerySelectorAll('img');
    const issues = [];
    let missingDimensionsCount = 0;
    let oversizedCount = 0;

    allImgs.forEach(img => {
      try {
        const rect = img.getBoundingClientRect();
        const hasWidthAttr = img.hasAttribute('width');
        const hasHeightAttr = img.hasAttribute('height');
        const isMissingAttrs = !hasWidthAttr || !hasHeightAttr;
        const renderedWidth = Math.round(rect.width || img.clientWidth || 0);
        const renderedHeight = Math.round(rect.height || img.clientHeight || 0);
        const naturalWidth = img.naturalWidth || 0;
        const naturalHeight = img.naturalHeight || 0;

        // Imagens invisíveis ou com dimensões irrelevantes ignoradas
        if (hostElement && hostElement.contains(img)) return;
        if (renderedWidth <= 5 && renderedHeight <= 5 && naturalWidth <= 5) return;

        // Oversized: pondera devicePixelRatio (ex.: tela Retina 2x) antes de acusar desperdício
        const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
        const isOversized = naturalWidth > 0 && renderedWidth > 50 && naturalWidth > (renderedWidth * dpr * 2.0);

        if (isMissingAttrs || isOversized) {
          if (isMissingAttrs) missingDimensionsCount++;
          if (isOversized) oversizedCount++;

          const src = img.currentSrc || img.src || img.getAttribute('src') || '';
          let selector = img.tagName.toLowerCase();
          if (img.id) selector += '#' + img.id;
          else if (img.className && typeof img.className === 'string') {
            const firstClass = img.className.trim().split(/\s+/)[0];
            if (firstClass) selector += '.' + firstClass;
          }

          issues.push({
            src: src.slice(0, 100),
            selector,
            rendered: `${renderedWidth}x${renderedHeight}px`,
            natural: naturalWidth > 0 ? `${naturalWidth}x${naturalHeight}px` : 'N/A',
            isMissingAttrs,
            isOversized
          });
        }
      } catch (_) {}
    });

    const status = (missingDimensionsCount > 0 || oversizedCount > 0) ? 'warn' : 'good';
    let recommendation = 'Todas as imagens possuem atributos de dimensão e resolução equilibrada.';
    if (missingDimensionsCount > 0 && oversizedCount > 0) {
      recommendation = `${missingDimensionsCount} imagem(ns) sem width/height (risco de CLS) e ${oversizedCount} imagem(ns) com resolução excessiva (desperdício de dados).`;
    } else if (missingDimensionsCount > 0) {
      recommendation = `${missingDimensionsCount} imagem(ns) sem atributos HTML width/height explícitos. O navegador não reserva espaço antecipado, causando Layout Shifts (CLS). Adicione width e height ou aspect-ratio.`;
    } else if (oversizedCount > 0) {
      recommendation = `${oversizedCount} imagem(ns) com resolução intrínseca mais de 2.5x maior que a renderizada na tela. Sirva imagens responsivas via srcset ou cdn de imagens.`;
    }

    return {
      totalImages: allImgs.length,
      missingDimensionsCount,
      oversizedCount,
      issues,
      status,
      recommendation
    };
  }

  function runAdvancedDiagnostics() {
    try {
      state.domDiagnostics = analyzeDomStructure();
    } catch (e) {
      console.warn('[Maciota SEO] analyzeDomStructure error:', e);
    }
    try {
      state.cssDiagnostics = analyzeCssDiagnostics();
    } catch (e) {
      console.warn('[Maciota SEO] analyzeCssDiagnostics error:', e);
    }
    try {
      state.webfontsDiagnostics = analyzeWebfontsDiagnostics();
    } catch (e) {
      console.warn('[Maciota SEO] analyzeWebfontsDiagnostics error:', e);
    }
    try {
      state.renderBlockingDiagnostics = analyzeRenderBlockingDiagnostics();
    } catch (e) {
      console.warn('[Maciota SEO] analyzeRenderBlockingDiagnostics error:', e);
    }
    try {
      state.lazyloadAboveFold = analyzeLazyloadAboveFold();
    } catch (e) {
      console.warn('[Maciota SEO] analyzeLazyloadAboveFold error:', e);
    }
    try {
      state.imageDimensions = analyzeImageDimensions();
    } catch (e) {
      console.warn('[Maciota SEO] analyzeImageDimensions error:', e);
    }
    if (!state.networkPerf || !state.networkPerf.compression) {
      state.networkPerf = analyzeNetworkPerf(null);
    }
  }

  let activePerfObservers = [];
  let lastPageClickInfo = null;
  let isInteractingWithHud = false;
  let lastHudInteractionTime = 0;
  let recentLoafEntries = []; // Buffer de frames longos (LoAF) para correlacionar invokers com INP
  let pendingInteractionGroups = new Map(); // Agrupamento por interactionId para máxima precisão oficial W3C/Google

  function isEventInsideHud(e) {
    if (!e) return false;
    try {
      if (isInteractingWithHud) return true;
      if (performance.now() - lastHudInteractionTime < 800) return true;
      if (e.composedPath) {
        const path = e.composedPath();
        if (path.some(node => node === hostElement || node === hudContainer || node === modalOverlay)) {
          return true;
        }
      }
      const t = e.target;
      if (hostElement && (hostElement === t || hostElement.contains(t))) return true;
      if (hudContainer && (hudContainer === t || hudContainer.contains(t))) return true;
      if (modalOverlay && (modalOverlay === t || modalOverlay.contains(t))) return true;
    } catch (err) { }
    return false;
  }

  function handleWindowClick(e) {
    if (isEventInsideHud(e)) {
      isInteractingWithHud = true;
      lastHudInteractionTime = performance.now();
      setTimeout(() => { isInteractingWithHud = false; }, 800);
      return;
    }
    isInteractingWithHud = false;

    if (currentSettings.measureLiveInp && e.target instanceof Element) {
      try {
        const el = e.target;
        if (hostElement && (hostElement === el || hostElement.contains(el))) return;

        const tag = el.tagName.toLowerCase();
        const id = el.id ? `#${el.id}` : '';
        const classes = typeof el.className === 'string' && el.className.trim()
          ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
          : '';
        const rawText = (el.innerText || el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
        const text = rawText.replace(/\s+/g, ' ').slice(0, 40);

        lastPageClickInfo = {
          element: el,
          tag,
          id,
          classes,
          text,
          selector: getCssSelectorPath(el),
          time: performance.now()
        };
      } catch (err) { }
    }
  }

  try {
    window.addEventListener('click', handleWindowClick, { capture: true, passive: true });
    window.addEventListener('pointerdown', handleWindowClick, { capture: true, passive: true });
  } catch (e) { }

  function getCssSelectorPath(el) {
    if (!el || !(el instanceof Element)) return 'desconhecido';
    if (el.id) return `#${el.id}`;
    const parts = [];
    let curr = el;
    while (curr && curr.nodeType === Node.ELEMENT_NODE && curr !== document.body && curr !== document.documentElement && parts.length < 3) {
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

  function updateInpChipOnly(val) {
    if (!shadowRoot) return;
    const inpValEl = shadowRoot.querySelector('.chip-val-inp');
    if (inpValEl) {
      const displayVal = state.vitals.inp !== null && state.vitals.inp !== undefined ? state.vitals.inp : val;
      inpValEl.textContent = `${displayVal}ms`;
      inpValEl.className = `chip-val chip-val-inp ${displayVal <= 200 ? 'chip-good' : (displayVal <= 500 ? 'chip-warn' : 'chip-danger')}`;
      const worst = state.vitals.worstInp || displayVal;
      const last = state.vitals.lastInp || val;
      const count = state.vitals.interactions.length;
      inpValEl.title = currentSettings.measureLiveInp
        ? `INP (p98): ${displayVal}ms | Último: ${last}ms | Pior: ${worst}ms (${count} interações)`
        : `INP: ${displayVal}ms (Carregamento da página)`;
    }
  }

  function updateModalVitalsLive() {
    if (!shadowRoot || !state.isModalOpen) return;
    const inpMetricEl = shadowRoot.querySelector('#modal-metric-inp');
    if (inpMetricEl && state.vitals.inp !== null) {
      inpMetricEl.textContent = `${state.vitals.inp}ms`;
      inpMetricEl.className = `vital-metric ${getVitalClass(state.vitals.inp, 200, 500)}`;
    }
    const inpWorstEl = shadowRoot.querySelector('#modal-desc-inp-worst');
    if (inpWorstEl) {
      if (state.vitals.lastInp && state.vitals.worstInp) {
        inpWorstEl.textContent = `INP p98 · Último: ${state.vitals.lastInp}ms | Pior: ${state.vitals.worstInp}ms`;
      } else if (state.vitals.worstInp) {
        inpWorstEl.textContent = `Pior da sessão: ${state.vitals.worstInp}ms`;
      }
    }
    const tbody = shadowRoot.getElementById('inp-interactions-table-rows');
    if (tbody) {
      tbody.innerHTML = renderInteractionsTableRowsHtml();
    } else {
      const tableSlot = shadowRoot.getElementById('inp-interactions-table-slot');
      if (tableSlot) {
        tableSlot.innerHTML = renderInteractionsTableHtml();
      }
    }
    const counterEl = shadowRoot.getElementById('inp-interactions-count');
    if (counterEl) {
      counterEl.textContent = `${state.vitals.interactions.length} registrada(s)`;
      counterEl.className = `audit-counter ${state.vitals.interactions.length > 0 ? 'counter-good' : 'counter-warn'}`;
    }
  }

  function setupPerformanceObservers() {
    if (activePerfObservers && activePerfObservers.length > 0) {
      activePerfObservers.forEach((obs) => {
        try { obs.disconnect(); } catch (e) { }
      });
      activePerfObservers = [];
    }
    if (pendingInteractionGroups && pendingInteractionGroups.size > 0) {
      pendingInteractionGroups.forEach(g => {
        if (g.timer) clearTimeout(g.timer);
      });
      pendingInteractionGroups.clear();
    }

    const navEntries = performance.getEntriesByType('navigation');
    const navActivationStart = (navEntries && navEntries[0] && navEntries[0].activationStart) ? navEntries[0].activationStart : 0;
    if (navEntries && navEntries[0]) {
      const entry = navEntries[0];
      // Definição oficial W3C/CrUX/WebPerf Snippets: inclui rede + servidor a partir de activationStart
      const ttfb = Math.max(0, entry.responseStart - navActivationStart);
      state.vitals.ttfb = Math.round(ttfb);
    }

    const paintEntries = performance.getEntriesByType('paint');
    const fcpEntry = paintEntries.find(p => p.name === 'first-contentful-paint');
    if (fcpEntry) {
      state.vitals.fcp = Math.max(0, Math.round(fcpEntry.startTime - navActivationStart));
    } else {
      try {
        const fcpObs = new PerformanceObserver((entryList, observer) => {
          for (const entry of entryList.getEntries()) {
            if (entry.name === 'first-contentful-paint') {
              state.vitals.fcp = Math.max(0, Math.round(entry.startTime - navActivationStart));
              observer.disconnect();
              updateHudView();
              break;
            }
          }
        });
        fcpObs.observe({ type: 'paint', buffered: true });
        activePerfObservers.push(fcpObs);
      } catch (e) { }
    }

    try {
      const lcpObs = new PerformanceObserver((entryList) => {
        const entries = entryList.getEntries();
        const lastEntry = entries[entries.length - 1];
        if (lastEntry) {
          const el = lastEntry.element;
          if (el && hostElement && (el === hostElement || hostElement.contains(el))) return;
          const adjustedStart = Math.max(0, lastEntry.startTime - navActivationStart);
          state.vitals.lcp = Math.round(adjustedStart);
          if (el && el.tagName) {
            const idPart = typeof el.id === 'string' && el.id ? `#${el.id}` : '';
            const clsPart = typeof el.className === 'string' && el.className.trim()
              ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
              : '';
            state.vitals.lcpElement = `<${el.tagName.toLowerCase()}${idPart}${clsPart}>`;
          } else {
            state.vitals.lcpElement = '';
          }
          state.vitals.lcpUrl = lastEntry.url || '';
          state.vitals.lcpEntry = {
            startTime: Math.max(0, lastEntry.startTime - navActivationStart),
            renderTime: lastEntry.renderTime ? Math.max(0, lastEntry.renderTime - navActivationStart) : 0,
            loadTime: lastEntry.loadTime ? Math.max(0, lastEntry.loadTime - navActivationStart) : 0,
            size: lastEntry.size || 0,
            url: lastEntry.url || '',
            selector: state.vitals.lcpElement,
            fetchPriority: el && el.getAttribute ? (el.getAttribute('fetchpriority') || 'auto') : 'auto'
          };
          updateHudView();
        }
      });
      lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
      activePerfObservers.push(lcpObs);
    } catch (e) { }

    try {
      // CLS oficial via Session Windows (gap <= 1000ms, janela máx <= 5000ms)
      let clsSessionMax = 0;
      let sessionValue = 0;
      let sessionEntries = [];
      state.vitals.clsShifts = [];

      const clsObs = new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          if (entry.hadRecentInput) continue;

          const rawSources = Array.isArray(entry.sources) ? entry.sources : [];
          if (rawSources.length > 0 && hostElement) {
            const allOwnHud = rawSources.every(s => s.node && (s.node === hostElement || hostElement.contains(s.node)));
            if (allOwnHud) continue;
          }

          const firstEntry = sessionEntries[0];
          const lastEntry = sessionEntries[sessionEntries.length - 1];
          if (
            sessionValue > 0 &&
            firstEntry &&
            lastEntry &&
            (entry.startTime - lastEntry.startTime) <= 1000 &&
            (entry.startTime - firstEntry.startTime) <= 5000
          ) {
            sessionValue += entry.value;
            sessionEntries.push(entry);
          } else {
            sessionValue = entry.value;
            sessionEntries = [entry];
          }

          if (sessionValue > clsSessionMax) {
            clsSessionMax = sessionValue;
            state.vitals.cls = parseFloat(clsSessionMax.toFixed(3));
          }

          if (entry.value >= 0.001) {
            const parsedSources = rawSources
              .filter(s => s.node && (!hostElement || !hostElement.contains(s.node)))
              .slice(0, 3)
              .map(s => ({
                selector: getCssSelectorPath(s.node),
                prevY: s.previousRect ? Math.round(s.previousRect.y) : 0,
                currY: s.currentRect ? Math.round(s.currentRect.y) : 0
              }));
            state.vitals.clsShifts.push({
              value: parseFloat(entry.value.toFixed(4)),
              startTime: Math.round(entry.startTime),
              sources: parsedSources
            });
            if (state.vitals.clsShifts.length > 25) {
              state.vitals.clsShifts.sort((a, b) => b.value - a.value);
              state.vitals.clsShifts.length = 25;
            }
          }
        }
        updateHudView();
      });
      clsObs.observe({ type: 'layout-shift', buffered: true });
      activePerfObservers.push(clsObs);
    } catch (e) { }

    try {
      const VALID_INP_EVENT_TYPES = new Set([
        'pointerdown', 'pointerup', 'click',
        'keydown', 'keyup'
      ]);

      function commitInteractionGroup(groupKey) {
        const group = pendingInteractionGroups.get(groupKey);
        if (!group || !group.entries || group.entries.length === 0) return;
        pendingInteractionGroups.delete(groupKey);

        const longestEntry = group.entries.reduce((max, cur) => ((cur.duration || 0) > (max.duration || 0) ? cur : max), group.entries[0]);
        const duration = Math.round(longestEntry.duration);

        const inputDelay = longestEntry.processingStart && longestEntry.startTime
          ? Math.max(0, Math.round(longestEntry.processingStart - longestEntry.startTime))
          : 0;
        const processingTime = longestEntry.processingEnd && longestEntry.processingStart
          ? Math.max(0, Math.round(longestEntry.processingEnd - longestEntry.processingStart))
          : 0;
        const presentationDelay = longestEntry.processingEnd
          ? Math.max(0, Math.round(longestEntry.startTime + longestEntry.duration - longestEntry.processingEnd))
          : Math.max(0, duration - inputDelay - processingTime);

        const interactionStart = longestEntry.startTime;
        const interactionEnd = longestEntry.startTime + longestEntry.duration;
        const matchingScripts = [];
        const seenScriptKeys = new Set();

        recentLoafEntries.forEach(loaf => {
          const loafEnd = loaf.startTime + loaf.duration;
          if (loafEnd >= (interactionStart - 20) && loaf.startTime <= (interactionEnd + 80)) {
            if (Array.isArray(loaf.scripts)) {
              loaf.scripts.forEach(sc => {
                const dedupeKey = `${sc.invoker}_${sc.sourceURL}_${sc.duration}`;
                if (!seenScriptKeys.has(dedupeKey)) {
                  seenScriptKeys.add(dedupeKey);
                  matchingScripts.push(sc);
                }
              });
            }
          }
        });

        matchingScripts.sort((a, b) => (b.duration || 0) - (a.duration || 0));

        const topSummary = matchingScripts.length > 0
          ? matchingScripts.slice(0, 3).map(s => `${s.sourceFileName}${s.invoker && s.invoker !== '-' ? ` [${s.invoker}]` : ''} (${s.duration}ms)`).join(', ')
          : (state.lastLoafScript || '-');

        const targetEl = longestEntry.target || (lastPageClickInfo ? lastPageClickInfo.element : null);
        const tag = targetEl ? targetEl.tagName.toLowerCase() : (lastPageClickInfo ? lastPageClickInfo.tag : longestEntry.name || 'interação');
        const id = targetEl && targetEl.id ? `#${targetEl.id}` : (lastPageClickInfo ? lastPageClickInfo.id : '');
        const classes = targetEl && typeof targetEl.className === 'string' && targetEl.className.trim()
          ? '.' + targetEl.className.trim().split(/\s+/).slice(0, 2).join('.')
          : (lastPageClickInfo ? lastPageClickInfo.classes : '');
        const textSnippet = lastPageClickInfo ? lastPageClickInfo.text : '';
        const selector = targetEl ? getCssSelectorPath(targetEl) : (lastPageClickInfo ? lastPageClickInfo.selector : `${tag}${id}${classes}`);
        const elementDescriptor = `<${tag}${id}${classes}>${textSnippet ? ` "${textSnippet}"` : ''}`;

        const statusDesc = duration <= 200 ? 'Bom (<= 200ms)' : (duration <= 500 ? 'Precisa Melhorar (200-500ms)' : 'Ruim (> 500ms)');
        const inpColor = duration <= 200 ? '#10b981' : (duration <= 500 ? '#f59e0b' : '#ef4444');

        try {
          console.groupCollapsed(
            `%c⚡ [Maciota SEO] Interação INP (${longestEntry.name}): ${duration}ms - ${statusDesc}`,
            `color: ${inpColor}; font-weight: bold; font-size:14px; padding: 2px 4px; background: rgba(0,0,0,0.06); border-radius: 3px;`
          );
          console.log('%c🎯 Elemento:', 'font-weight: bold; color: #0284c7;', elementDescriptor);
          console.log('%c📍 Seletor CSS:', 'color: #64748b;', selector);
          if (textSnippet) console.log('%c📝 Texto:', 'color: #64748b;', textSnippet);
          console.log('%c⏱️ Quebra de Performance (Alinhada ao DevTools):', 'font-weight: bold; color: #8b5cf6;');
          console.table([
            { 'Fase': '1. Atraso de Entrada (Input Delay)', 'Duração': `${inputDelay}ms` },
            { 'Fase': '2. Processamento JS dos Handlers', 'Duração': `${processingTime}ms` },
            { 'Fase': '3. Atraso de Apresentação (Render Delay)', 'Duração': `${presentationDelay}ms` },
            { 'Fase': '⚡ Latência Total (INP da Interação)', 'Duração': `${duration}ms` }
          ]);

          if (matchingScripts.length > 0) {
            console.log('%c🔍 Invokers & Scripts Bloqueadores (LoAF):', 'font-weight: bold; color: #f59e0b;');
            console.table(matchingScripts.map((s, idx) => ({
              '#': idx + 1,
              'Duração (ms)': `${s.duration}ms`,
              'Invoker Type': s.invokerType,
              'Invoker': s.invoker,
              'Função': s.sourceFunctionName || '(anônima)',
              'Script': s.sourceFileName,
              'URL': s.sourceURL
            })));
          }
          console.groupEnd();
        } catch (logErr) { }

        state.vitals.lastInp = duration;
        if (!state.vitals.worstInp || duration > state.vitals.worstInp) {
          state.vitals.worstInp = duration;
        }

        const throttleProfile = state.throttleActive
          ? `CPU ${state.throttleCpuRate || 4}x + ${state.throttleNetworkPreset === 'fast3g' ? '3G Rápido' : '4G Lento'}`
          : 'Padrão';

        state.vitals.interactions.push({
          id: state.vitals.interactions.length + 1,
          time: new Date().toLocaleTimeString('pt-BR', { hour12: false }),
          eventType: longestEntry.name || 'click',
          targetSelector: selector || 'click',
          targetTag: tag || 'click',
          targetText: textSnippet || '',
          elementDescriptor: elementDescriptor || '<click>',
          duration: duration,
          inputDelay: inputDelay,
          processingTime: processingTime,
          presentationDelay: presentationDelay,
          throttleProfile,
          culpritScript: topSummary,
          loafScripts: matchingScripts,
          status: duration <= 200 ? 'Bom' : (duration <= 500 ? 'Atenção' : 'Ruim'),
          statusClass: duration <= 200 ? 'chip-good' : (duration <= 500 ? 'chip-warn' : 'chip-danger')
        });

        if (state.vitals.interactions.length > 100) {
          state.vitals.interactions.shift();
        }

        const sortedDurations = state.vitals.interactions.map(i => i.duration).sort((a, b) => b - a);
        const p98Idx = Math.floor(sortedDurations.length / 50);
        state.vitals.p98Inp = sortedDurations[p98Idx] || duration;
        state.vitals.inp = state.vitals.p98Inp;

        updateInpChipOnly(state.vitals.inp);

        if (state.isModalOpen && activeModalTabId === 'tab-vitals') {
          updateModalVitalsLive();
        }
      }

      const inpObs = new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          if (!VALID_INP_EVENT_TYPES.has(entry.name)) {
            continue;
          }

          if (isInteractingWithHud || (performance.now() - lastHudInteractionTime < 800)) {
            continue;
          }
          if (entry.target && hostElement && (hostElement === entry.target || hostElement.contains(entry.target))) {
            continue;
          }

          if (!currentSettings.measureLiveInp) {
            continue;
          }

          if (!lastPageClickInfo || (performance.now() - lastPageClickInfo.time > 2000)) {
            if (!entry.target || (hostElement && hostElement.contains(entry.target))) {
              continue;
            }
          }

          if (!entry.interactionId || entry.interactionId === 0) {
            continue;
          }
          const groupKey = `int_${entry.interactionId}`;

          let group = pendingInteractionGroups.get(groupKey);
          if (!group) {
            group = {
              entries: [entry],
              timer: setTimeout(() => commitInteractionGroup(groupKey), 100)
            };
            pendingInteractionGroups.set(groupKey, group);
          } else {
            group.entries.push(entry);
            clearTimeout(group.timer);
            group.timer = setTimeout(() => commitInteractionGroup(groupKey), 100);
          }
        }
      });
      inpObs.observe({ type: 'event', buffered: true, durationThreshold: 16 });
      activePerfObservers.push(inpObs);
    } catch (e) { }

    try {
      if (PerformanceObserver.supportedEntryTypes && PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
        const loafObs = new PerformanceObserver((list) => {
          if (!currentSettings.measureLiveInp && !state.throttleActive) return;
          for (const entry of list.getEntries()) {
            const scripts = Array.isArray(entry.scripts) ? entry.scripts.map(s => {
              const src = s.sourceURL ? s.sourceURL.split('/').pop().split('?')[0] : (s.invoker || 'inline');
              return {
                invoker: s.invoker || '-',
                invokerType: s.invokerType || 'script',
                sourceURL: s.sourceURL || '',
                sourceFileName: src,
                sourceFunctionName: s.sourceFunctionName || '',
                duration: Math.round(s.duration || 0),
                executionStart: s.executionStart || 0
              };
            }) : [];

            recentLoafEntries.push({
              startTime: entry.startTime,
              duration: entry.duration,
              scripts
            });

            if (recentLoafEntries.length > 25) {
              recentLoafEntries.shift();
            }

            if (scripts.length > 0) {
              const worstScript = scripts.reduce((a, b) => ((b.duration || 0) > (a.duration || 0) ? b : a), scripts[0]);
              const fn = worstScript.sourceFunctionName ? `:${worstScript.sourceFunctionName}()` : '';
              state.lastLoafScript = `${worstScript.sourceFileName}${fn} (${worstScript.duration}ms)`;
            }
          }
        });
        loafObs.observe({ type: 'long-animation-frame', buffered: false });
        activePerfObservers.push(loafObs);
      }
    } catch (e) { }
  }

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
    } catch (e) { }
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

  function checkLlmsTxt() {
    if (!isContextValid()) return;
    try {
      chrome.runtime.sendMessage({ action: 'CHECK_LLMS_TXT', url: window.location.href }, (response) => {
        if (!isContextValid() || chrome.runtime.lastError) return;
        state.llmsTxt = response || { exists: false, status: 0 };
        if (state.isModalOpen) {
          const pane = shadowRoot.getElementById('tab-sitemap');
          if (pane) loadSitemapTabContent(pane);
        }
      });
    } catch (e) {}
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
          const status = response.status;
          const redirected = Boolean(response.redirected);
          const hasError = Boolean(response.hasError) || redirected || response.exists === false || (status !== undefined && status !== null && status !== 200);
          state.robotsTxt = {
            loading: false,
            isBlocked: Boolean(response.isBlocked),
            exists: response.exists !== false && !redirected && status === 200,
            hasError,
            redirected,
            finalUrl: response.finalUrl || null,
            status,
            matchedRule: response.matchedRule || null,
            pattern: response.pattern || null,
            reason: response.reason || '',
            rawText: response.rawText || '',
            robotsUrl: response.robotsUrl || `${window.location.origin}/robots.txt`
          };
        } else {
          state.robotsTxt = {
            loading: false,
            isBlocked: false,
            exists: true,
            hasError: false,
            redirected: false,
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
        hasError: true,
        status: 0,
        matchedRule: null,
        pattern: null,
        reason: 'Falha ao verificar robots.txt.',
        robotsUrl: ''
      };
    }
  }

  function analyzeMixedContent() {
    const mixedItems = [];
    if (window.location.protocol !== 'https:') {
      return { count: 0, items: [] };
    }

    try {
      document.querySelectorAll('img[src^="http://"]').forEach(el => {
        mixedItems.push({ type: 'Imagem', tag: 'img', url: el.src });
      });
      document.querySelectorAll('script[src^="http://"]').forEach(el => {
        mixedItems.push({ type: 'Script JS', tag: 'script', url: el.src });
      });
      document.querySelectorAll('link[rel="stylesheet"][href^="http://"]').forEach(el => {
        mixedItems.push({ type: 'Folha de Estilo (CSS)', tag: 'link', url: el.href });
      });
      document.querySelectorAll('iframe[src^="http://"]').forEach(el => {
        mixedItems.push({ type: 'Iframe', tag: 'iframe', url: el.src });
      });
      document.querySelectorAll('audio[src^="http://"], video[src^="http://"], source[src^="http://"]').forEach(el => {
        mixedItems.push({ type: 'Mídia', tag: 'media', url: el.src });
      });
    } catch (e) { }

    return {
      count: mixedItems.length,
      items: mixedItems
    };
  }

  function checkSslCertificate() {
    const isHttps = window.location.protocol === 'https:';
    state.ssl.isHttps = isHttps;

    const navEntry = performance.getEntriesByType('navigation')[0];
    const nextHop = navEntry?.nextHopProtocol || '';
    state.ssl.tlsProtocol = nextHop;

    const mixed = analyzeMixedContent();
    state.ssl.mixedContentCount = mixed.count;
    state.ssl.mixedContentItems = mixed.items;

    const metaCsp = document.querySelector('meta[http-equiv="Content-Security-Policy" i]')?.getAttribute('content') || '';

    if (!isHttps) {
      state.ssl.loading = false;
      state.ssl.valid = false;
      state.ssl.status = 'insecure';
      state.ssl.statusText = 'Inseguro (HTTP)';
      state.ssl.tlsVersion = 'Nenhum (HTTP)';
      state.ssl.tlsGrade = 'insecure';
      state.ssl.tlsStatusText = 'Inseguro (Sem TLS)';
      state.ssl.tlsRecommendation = 'O site está sendo servido via HTTP puro sem criptografia TLS. Migre para HTTPS.';
      state.ssl.issuer = 'Nenhum';
      state.ssl.reason = 'Página servida via HTTP inseguro sem criptografia SSL/TLS.';
      state.ssl.securityHeaders = {
        clickjacking: { protected: false, status: 'danger', statusText: 'Vulnerável (Ausente)', value: '', mechanism: '', recommendation: 'Adicione "Content-Security-Policy: frame-ancestors \'none\';" ou "X-Frame-Options: DENY".' },
        contentSniffing: { protected: false, status: 'warn', statusText: 'Ausente', value: '', recommendation: 'Adicione "X-Content-Type-Options: nosniff".' },
        csp: { active: Boolean(metaCsp), status: 'warn', statusText: metaCsp ? 'Meta CSP Detectado' : 'Ausente', raw: metaCsp, directivesPresent: [], directivesMissing: ['script-src', 'object-src', 'base-uri', 'frame-src', 'frame-ancestors'] },
        hsts: { active: false, value: '', status: 'warn' },
        score: 0,
        total: 4
      };
      state.networkPerf = analyzeNetworkPerf(null);
      updateHudView();
      if (state.isModalOpen) renderModalContent();
      return;
    }

    if (!isContextValid()) {
      state.ssl.loading = false;
      state.ssl.statusText = 'HTTPS Ativo';
      state.ssl.tlsVersion = nextHop === 'h3' ? 'TLS 1.3' : 'TLS 1.3 / 1.2';
      state.ssl.tlsGrade = nextHop === 'h3' ? 'excellent' : 'good';
      updateHudView();
      return;
    }

    try {
      chrome.runtime.sendMessage(
        { action: 'CHECK_SSL_CERTIFICATE', url: window.location.href, nextHopProtocol: nextHop, metaCsp },
        (response) => {
          if (!isContextValid() || chrome.runtime.lastError || !response) {
            state.ssl.loading = false;
            state.ssl.statusText = 'HTTPS Ativo';
            state.ssl.tlsVersion = nextHop === 'h3' ? 'TLS 1.3' : 'TLS 1.3 / 1.2';
            state.ssl.tlsGrade = nextHop === 'h3' ? 'excellent' : 'good';
            updateHudView();
            return;
          }

          state.ssl.loading = false;
          state.ssl.valid = Boolean(response.valid);
          state.ssl.status = response.status || 'valid';
          state.ssl.statusText = response.statusText || 'SSL Válido';
          state.ssl.issuer = response.issuer || 'Autoridade Certificadora';
          state.ssl.expiresAt = response.expiresAt || null;
          state.ssl.daysRemaining = response.daysRemaining !== undefined ? response.daysRemaining : null;
          state.ssl.validFrom = response.validFrom || null;
          state.ssl.hsts = Boolean(response.hsts);
          state.ssl.hstsHeader = response.hstsHeader || null;
          state.ssl.tlsVersion = response.tlsVersion || (nextHop === 'h3' ? 'TLS 1.3' : 'TLS 1.3');
          state.ssl.tlsGrade = response.tlsGrade || (nextHop === 'h3' ? 'excellent' : 'good');
          state.ssl.tlsStatusText = response.tlsStatusText || 'TLS 1.3 (Moderno & Seguro)';
          state.ssl.tlsRecommendation = response.tlsRecommendation || '';
          state.ssl.tlsCipher = response.tlsCipher || null;
          state.ssl.reason = response.reason || 'Certificado SSL validado.';
          state.ssl.securityHeaders = response.securityHeaders || null;
          state.ssl.xRobotsTag = response.xRobotsTag || null;
          state.xRobotsTag = response.xRobotsTag || null;
          if (response.networkHeaders) {
            state.networkPerf = analyzeNetworkPerf(response.networkHeaders);
          } else if (!state.networkPerf) {
            state.networkPerf = analyzeNetworkPerf(null);
          }

          updateHudView();
          if (state.isModalOpen) renderModalContent();
        }
      );
    } catch (e) {
      state.ssl.loading = false;
      updateHudView();
    }
  }

  let lastTrackedUrl = window.location.href;
  let hydrationDebounceTimer = null;
  let domMutationObserver = null;
  let spaPollerInterval = null;

  function cleanupObserversAndTimers() {
    if (domMutationObserver) {
      try { domMutationObserver.disconnect(); } catch (e) { }
      domMutationObserver = null;
    }
    if (activePerfObservers && activePerfObservers.length > 0) {
      activePerfObservers.forEach((obs) => {
        try { obs.disconnect(); } catch (e) { }
      });
      activePerfObservers = [];
    }
    if (pendingInteractionGroups && pendingInteractionGroups.size > 0) {
      pendingInteractionGroups.forEach(g => {
        if (g.timer) clearTimeout(g.timer);
      });
      pendingInteractionGroups.clear();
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

  window.addEventListener('pagehide', cleanupObserversAndTimers, { once: true });
  window.addEventListener('beforeunload', cleanupObserversAndTimers, { once: true });

  function handleSpaRouteTransition(newUrl) {
    if (!newUrl) newUrl = window.location.href;
    if (newUrl === lastTrackedUrl) return;

    lastTrackedUrl = newUrl;

    state.variants = [];
    state.variantsLoading = true;
    state.robotsTxt = {
      loading: true,
      isBlocked: false,
      exists: true,
      hasError: false,
      redirected: false,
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
    state.tagsAnalysis = null;
    state.tagsQuick = null;
    state.techAnalysis = null;
    state.ssl = {
      loading: true,
      valid: true,
      isHttps: window.location.protocol === 'https:',
      status: 'loading',
      statusText: 'Validando SSL...',
      tlsVersion: null,
      tlsGrade: 'unknown',
      tlsStatusText: 'Verificando TLS...',
      tlsRecommendation: '',
      tlsProtocol: '',
      tlsCipher: null,
      issuer: null,
      expiresAt: null,
      daysRemaining: null,
      validFrom: null,
      hsts: false,
      hstsHeader: null,
      mixedContentCount: 0,
      mixedContentItems: [],
      reason: 'Validando certificado...'
    };

    analyzeMetatags();
    analyzeStructuredData();
    analyzeEditorial();
    analyzeBreadcrumbs();
    analyzeResources();
    updateHudView();

    if (currentSettings.showAppsBar) {
      const appsBarSlot = shadowRoot && shadowRoot.getElementById('hud-apps-bar-slot');
      if (appsBarSlot) {
        appsBarSlot.innerHTML = '';
        loadAppsBarIntoSlot(appsBarSlot);
      }
    }

    requestUrlVariants();
    checkSitemap();
    checkLlmsTxt();
    checkRobotsTxt();
    checkSslCertificate();
    scheduleTechDetection();
    scheduleDiffCheck();
    schedulePersistentAutoSave(3500);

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
    window.addEventListener('popstate', () => handleSpaRouteTransition(window.location.href));
    window.addEventListener('hashchange', () => handleSpaRouteTransition(window.location.href));

    if (typeof window.navigation !== 'undefined' && window.navigation.addEventListener) {
      window.navigation.addEventListener('navigatesuccess', () => {
        handleSpaRouteTransition(window.location.href);
      });
    }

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
      try { domMutationObserver.disconnect(); } catch (e) { }
      domMutationObserver = null;
    }

    const observer = new MutationObserver((mutations) => {
      let isRelevant = false;

      for (let i = 0; i < mutations.length; i++) {
        const mut = mutations[i];
        const target = mut.target;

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

      if (window.location.href !== lastTrackedUrl) {
        handleSpaRouteTransition(window.location.href);
        return;
      }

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
        analyzeEditorial();
        analyzeBreadcrumbs();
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

  function initShadowDom() {
    if (document.getElementById('seo-subtitles-root')) return;

    hostElement = document.createElement('div');
    hostElement.id = 'seo-subtitles-root';
    if (hostElement.style && typeof hostElement.style.setProperty === 'function') {
      hostElement.style.setProperty('all', 'initial', 'important');
      hostElement.style.setProperty('position', 'static', 'important');
      hostElement.style.setProperty('display', 'block', 'important');
      hostElement.style.setProperty('z-index', '2147483647', 'important');
    }
    const targetParent = document.documentElement || document.body || document.head;
    if (targetParent && typeof targetParent.appendChild === 'function') targetParent.appendChild(hostElement);

    hostElement.addEventListener('pointerdown', () => {
      isInteractingWithHud = true;
      lastHudInteractionTime = performance.now();
    }, { capture: true, passive: true });

    hostElement.addEventListener('mousedown', () => {
      isInteractingWithHud = true;
      lastHudInteractionTime = performance.now();
    }, { capture: true, passive: true });

    hostElement.addEventListener('click', () => {
      isInteractingWithHud = true;
      lastHudInteractionTime = performance.now();
      setTimeout(() => { isInteractingWithHud = false; }, 800);
    }, { capture: true, passive: true });

    shadowRoot = hostElement.attachShadow({ mode: 'open' });

    const styleTag = document.createElement('style');
    styleTag.textContent = getCssStyles();
    shadowRoot.appendChild(styleTag);

    hudContainer = document.createElement('div');
    hudContainer.className = `seo-subtitle-wrapper pos-${currentSettings.position}`;
    applyActiveTheme(activeThemeSetting);
    hudContainer.style.flexDirection = 'column';
    shadowRoot.appendChild(hudContainer);

    modalOverlay = document.createElement('div');
    modalOverlay.className = `seo-modal-overlay`;
    applyActiveTheme(activeThemeSetting);
    modalOverlay.innerHTML = getModalSkeletonHtml();
    shadowRoot.appendChild(modalOverlay);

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

  let autoSaveTimer = null;
  let lastAutoSavedUrl = '';
  let lastSavedInpCount = 0;

  function getCurrentCleanDomain() {
    try {
      return new URL(window.location.href).hostname.replace(/^www\./i, '').toLowerCase();
    } catch (_) {
      return (window.location.hostname || 'local').replace(/^www\./i, '').toLowerCase();
    }
  }

  function getLocalTimestampInfo() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const timeFile = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const timeDisp = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    return { dateStr, timeFile, isoLocal: `${dateStr} ${timeDisp}` };
  }

  function buildStandardExportFilename(suffix = '', ext = 'csv') {
    const domain = getCurrentCleanDomain().replace(/[^a-z0-9.-]/gi, '_');
    const { dateStr, timeFile } = getLocalTimestampInfo();
    const cleanSuffix = suffix
      ? '_' + String(suffix).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')
      : '';
    return `${domain}_${dateStr}_${timeFile}${cleanSuffix}.${ext}`;
  }

  function isPersistentEnabledForCurrentSite() {
    if (isCurrentUrlExcluded()) return false;
    if (currentSettings.persistentGlobal) return true;
    const domain = getCurrentCleanDomain();
    return Boolean((currentSettings.persistentDomains || {})[domain]);
  }

  async function ensureFreshTagsAnalysis() {
    if (!state.tagsAnalysis) {
      const tagsUrl = getModuleUrl('tags-consent-auditor.js');
      if (tagsUrl) {
        try {
          const tagsMod = await import(tagsUrl);
          state.tagsAnalysis = tagsMod.analyzeTagsAndConsent();
        } catch (_) {}
      }
    }
    return state.tagsAnalysis;
  }

  async function openPersistentHubModal() {
    const modUrl = getModuleUrl('persistent-manager.js');
    if (!modUrl || !shadowRoot) return;
    try {
      const mod = await import(modUrl);
      await mod.openPersistentModal(shadowRoot, state, currentSettings, {
        updateSettings: (partial) => saveSettings(partial),
        showToast,
        getExportRows,
        ensureTagsAnalysis: ensureFreshTagsAnalysis,
        markInpSaved: () => { lastSavedInpCount = state.vitals?.interactions?.length || 0; },
        triggerAutoSaveNow: () => { lastAutoSavedUrl = ''; schedulePersistentAutoSave(400); }
      });
    } catch (err) {
      showToast(`Erro ao abrir Modo Persistente: ${err.message}`);
    }
  }

  function schedulePersistentAutoSave(delayMs = 3500) {
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
    if (isCurrentUrlExcluded() || !isPersistentEnabledForCurrentSite()) return;
    const currentHref = window.location.href;
    if (lastAutoSavedUrl === currentHref) return;

    autoSaveTimer = setTimeout(async () => {
      if (!isContextValid() || isCurrentUrlExcluded() || !isPersistentEnabledForCurrentSite()) return;
      if (lastAutoSavedUrl === window.location.href) return;

      const modUrl = getModuleUrl('persistent-manager.js');
      if (!modUrl) return;
      try {
        const mod = await import(modUrl);
        const eligibility = await mod.checkAutoSaveEligibility(window.location.href, currentSettings);
        if (!eligibility.allowed) {
          if (eligibility.reason === 'cooldown_active') {
            const waitSec = Math.ceil(eligibility.remainingMs / 1000);
            console.log(`[Maciota SEO] Auto-save ignorado: cooldown entre páginas ativo (${waitSec}s restantes).`);
          } else if (eligibility.reason === 'same_page_throttled') {
            const waitMin = Math.ceil(eligibility.remainingMs / 60000);
            console.log(`[Maciota SEO] Auto-save ignorado: página já salva recentemente (${waitMin}min restantes para regularidade configurada).`);
          } else if (eligibility.reason === 'same_page_never') {
            console.log(`[Maciota SEO] Auto-save ignorado: página configurada para salvar apenas 1 vez.`);
          }
          return;
        }

        lastAutoSavedUrl = window.location.href;
        await ensureFreshTagsAnalysis();
        const fullRows = currentSettings.persistentSaveFullAudit ? getExportRows() : [];
        const hasNewInp = currentSettings.persistentSaveInp !== false && (state.vitals?.interactions?.length || 0) > lastSavedInpCount;
        const resList = await mod.saveSnapshotToDisk(state, currentSettings, {
          includeInp: hasNewInp,
          includeFullAudit: Boolean(currentSettings.persistentSaveFullAudit),
          fullAuditRows: fullRows
        });
        if (hasNewInp) lastSavedInpCount = state.vitals?.interactions?.length || 0;
        if (resList.some((r) => r && r.success)) {
          await mod.recordAutoSaveTime(window.location.href);
          showToast(`💾 Auto-salvo em Downloads/${currentSettings.persistentFolder || 'MaciotaSEO'}/${getCurrentCleanDomain()}/`);
        }
      } catch (err) {
        console.warn('[Maciota SEO] Auto-save falhou:', err);
      }
    }, delayMs);
  }

  async function toggleThrottleInpMode(cpuRate = 4, networkPreset = 'slow4g', forceEnable = undefined) {
    if (!isContextValid()) {
      showToast('Contexto da extensão atualizado. Recarregue a página (F5) para reconectar.');
      return;
    }
    try {
      console.log('[Maciota SEO] Solicitando TOGGLE_THROTTLE_INP...', { cpuRate, networkPreset, forceEnable });
      const res = await chrome.runtime.sendMessage({
        action: 'TOGGLE_THROTTLE_INP',
        enable: forceEnable,
        cpuRate,
        networkPreset
      });
      console.log('[Maciota SEO] Resposta de TOGGLE_THROTTLE_INP recebida:', res);

      if (res && res.success) {
        state.throttleActive = Boolean(res.active);
        state.throttleCpuRate = res.cpuRate || 1;
        state.throttleNetworkPreset = res.networkPreset || 'none';
        if (state.throttleActive) {
          if (!currentSettings.measureLiveInp) {
            currentSettings.measureLiveInp = true;
            saveSettings({ measureLiveInp: true });
          }
          showToast(`🐢 INP Simulado ATIVO (${res.label || 'CPU 4x + 4G Lento'}) — Clique na página para medir!`);
        } else {
          showToast('Throttling desativado (CPU e Rede normais).');
        }
        const appsBarSlot = shadowRoot && shadowRoot.getElementById('hud-apps-bar-slot');
        if (appsBarSlot && currentSettings.showAppsBar) {
          appsBarSlot.innerHTML = '';
        }
        updateHudView();
      } else {
        const errorDetail = res?.error || (chrome.runtime?.lastError ? chrome.runtime.lastError.message : 'Sem resposta do Service Worker. Recarregue a extensão em chrome://extensions e atualize esta página (F5).');
        console.error('[Maciota SEO] Falha ao ativar Throttling:', errorDetail, res);
        showToast(`Não foi possível ativar Throttling: ${errorDetail}`);
      }
    } catch (err) {
      console.error('[Maciota SEO] Exceção ao acionar DevTools Throttling:', err);
      showToast(`Erro no DevTools Throttling: ${err.message || 'Verifique o console do Service Worker'}`);
    }
  }

  async function runLighthouseOneClick(strategy = 'mobile', forceLocal = false) {
    const modUrl = getModuleUrl('lighthouse-modal.js');
    if (!modUrl || !shadowRoot) return;
    try {
      const mod = await import(modUrl);
      await mod.launchLighthouseAudit(shadowRoot, state, currentSettings, {
        strategy,
        forceLocal,
        showToast,
        onSavePsiApiKey: (key) => saveSettings({ psiApiKey: key })
      });
    } catch (err) {
      showToast(`Erro ao executar Lighthouse: ${err.message}`);
    }
  }

  function buildInpCsvStringSync() {
    const { isoLocal } = getLocalTimestampInfo();
    const domain = getCurrentCleanDomain();
    const url = window.location.href;
    const delim = currentSettings.csvDelimiter === ';' ? ';' : ',';
    const esc = (v) => `"${String(v ?? '').replace(/[\t\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim().replace(/"/g, '""')}"`;

    const headers = [
      'Data_Hora', 'Dominio', 'URL', 'Aba',
      'Interacao_ID', 'Horario', 'Evento', 'Duracao_INP_ms', 'Classificacao',
      'Input_Delay_ms', 'Processing_ms', 'Presentation_Delay_ms',
      'Cenario_Throttling', 'Elemento_Alvo', 'Seletor_CSS', 'Script_Bloqueante_LoAF',
      'Invokers_Detalhados_LoAF'
    ];
    const rows = (state.vitals?.interactions || []).map((item) => {
      const invokersDetail = (item.loafScripts && item.loafScripts.length > 0)
        ? item.loafScripts.map(s => `${s.invoker} (${s.sourceFileName}:${s.duration}ms)`).join('; ')
        : '-';
      return [
        isoLocal, domain, url, 'INP_Interacoes',
        String(item.id), item.time || '', item.eventType || 'click', String(item.duration ?? 0), item.status || '',
        String(item.inputDelay ?? 0), String(item.processingTime ?? 0), String(item.presentationDelay ?? 0),
        item.throttleProfile || 'Padrão', item.elementDescriptor || '', item.targetSelector || '', item.culpritScript || '-',
        invokersDetail
      ];
    });

    return '\uFEFF' + [headers.map(esc).join(delim), ...rows.map((r) => r.map(esc).join(delim))].join('\r\n');
  }

  function exportInpCsv() {
    if (!state.vitals.interactions || state.vitals.interactions.length === 0) {
      showToast('Nenhum clique INP registrado ainda. Ative 🐢 INP 4G+CPU ou clique na página!');
      return;
    }
    const csvContent = buildInpCsvStringSync();
    const filename = buildStandardExportFilename('inp', 'csv');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(blobUrl);
    showToast(`Planilha INP baixada: ${filename}`);
  }

  let highlighterModule = null;
  async function getHighlighterModule() {
    if (highlighterModule) return highlighterModule;
    const url = getModuleUrl('onpage-highlighter.js');
    if (!url) return null;
    highlighterModule = await import(url);
    return highlighterModule;
  }

  async function toggleHeadingsHighlight(forceState) {
    const mod = await getHighlighterModule();
    if (!mod) return false;
    const active = mod.toggleHeadingsHighlight(forceState);
    state.isHeadingsHighlighted = active;
    return active;
  }

  async function toggleLinksHighlight(forceState) {
    const mod = await getHighlighterModule();
    if (!mod) return false;
    const active = mod.toggleLinksHighlight(forceState);
    state.isLinksHighlighted = active;
    return active;
  }

  async function clearAllHighlights() {
    const mod = await getHighlighterModule();
    if (!mod) return;
    mod.clearAllHighlights();
    state.isHeadingsHighlighted = false;
    state.isLinksHighlighted = false;
  }

  function toggleDisableCss(forceState) {
    const target = typeof forceState === 'boolean' ? forceState : !state.isCssDisabled;
    state.isCssDisabled = target;

    const sheets = document.querySelectorAll('link[rel="stylesheet"], style');
    sheets.forEach(el => {
      if (el.id === 'maciota-highlighter-styles' || el.hasAttribute('data-maciota-ignore')) return;
      el.disabled = target;
    });

    if (target) {
      showToast('🎨 CSS DESATIVADO na página! Avaliando árvore HTML e hierarquia sem estilos.');
    } else {
      showToast('✓ CSS da página reativado.');
    }
    return target;
  }

  function syncDevToolsTabState() {
    if (!isContextValid() || !chrome.runtime || !chrome.runtime.sendMessage) return;
    try {
      chrome.runtime.sendMessage({ action: 'GET_DEVTOOLS_STATE' }, (res) => {
        if (chrome.runtime.lastError || !res?.success) return;
        const nextJsDisabled = Boolean(res.jsDisabled);
        if (state.isJsDisabled !== nextJsDisabled) {
          state.isJsDisabled = nextJsDisabled;
          updateHudView();
          if (state.isModalOpen) renderModalContent();
        }
      });
    } catch (_) {}
  }

  function renderAppsBarFallback(appsBarSlot) {
    if (!appsBarSlot || appsBarSlot.querySelector('#seo-apps-secondary-bar')) return;
    const bar = document.createElement('div');
    bar.id = 'seo-apps-secondary-bar';
    bar.className = 'seo-apps-bar';
    const currentUrl = encodeURIComponent(window.location.href);
    const domain = encodeURIComponent(getCurrentCleanDomain());
    bar.innerHTML = `
      <div class="apps-bar-label">Apps:</div>
      <span style="font-size:var(--fs-bar); color:var(--err); font-weight:var(--fw-strong); padding:0 6px;">
        🚫 JS desativado (módulos externos pausados)
      </span>
      <button type="button" class="app-btn hud-btn-js-off" id="btn-apps-fallback-reenable-js" title="Reativar JavaScript nesta aba e recarregar">
        ✓ Reativar JavaScript (1 clique)
      </button>
      <a class="app-btn" href="https://pagespeed.web.dev/analysis?url=${currentUrl}" target="_blank" rel="noopener" title="Abrir PageSpeed Insights">⚡ PSI</a>
      <a class="app-btn" href="https://www.semrush.com/analytics/overview/?q=${domain}" target="_blank" rel="noopener" title="Abrir Semrush">🟠 Semrush</a>
    `;
    appsBarSlot.prepend(bar);
    const btn = bar.querySelector('#btn-apps-fallback-reenable-js');
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDisableJs(false, true);
      });
    }
  }

  function loadAppsBarIntoSlot(appsBarSlot) {
    if (!appsBarSlot || !isContextValid()) return;
    if (state.isJsDisabled) {
      renderAppsBarFallback(appsBarSlot);
      return;
    }
    const appsUrl = getModuleUrl('apps-bar.js');
    if (!appsUrl) {
      renderAppsBarFallback(appsBarSlot);
      return;
    }
    import(appsUrl)
      .then((module) => {
        module.renderAppsBar(appsBarSlot, window.location.href, showToast, getAppsToolCallbacks());
      })
      .catch(() => {
        renderAppsBarFallback(appsBarSlot);
      });
  }

  function renderJsRestoreBtnHtml() {
    if (!state.isJsDisabled) return '';
    return `<button type="button" class="hud-btn hud-btn-js-off" id="hud-js-restore-btn" title="JavaScript desativado nesta aba. Clique para reativar e recarregar.">🚫 JS OFF · Reativar</button>`;
  }

  async function toggleDisableJs(forceState, autoReload = false) {
    if (!chrome.runtime || !chrome.runtime.sendMessage) {
      showToast('Extensão desconectada.');
      return;
    }
    const targetDisable = typeof forceState === 'boolean' ? forceState : !state.isJsDisabled;
    if (targetDisable) {
      showToast('🚫 Desativando JS nesta aba! Use o botão "JS OFF · Reativar" na barra ou o ícone da extensão (NOJS).');
    }
    chrome.runtime.sendMessage({
      action: 'TOGGLE_DISABLE_JS',
      enable: targetDisable,
      reload: Boolean(autoReload)
    }, (res) => {
      if (chrome.runtime.lastError || !res?.success) {
        showToast(res?.error || 'Erro ao alternar JavaScript via Chrome DevTools.');
        return;
      }
      state.isJsDisabled = Boolean(res.jsDisabled);
      updateHudView();
      if (state.isModalOpen) renderModalContent();
      if (state.isJsDisabled) {
        showToast('🚫 JavaScript DESATIVADO! Recarregue (F5) p/ HTML puro ou clique em "JS OFF · Reativar".');
      } else {
        showToast('✓ JavaScript REATIVADO!' + (autoReload ? ' Recarregando...' : ' Recarregue a página (F5).'));
      }
    });
  }

  async function setUserAgentPreset(uaString, presetName) {
    if (!chrome.runtime || !chrome.runtime.sendMessage) {
      showToast('Extensão desconectada.');
      return;
    }
    showToast(`Alterando User-Agent para ${presetName}... A página será recarregada.`);
    chrome.runtime.sendMessage({
      action: 'SET_USER_AGENT',
      userAgent: uaString,
      presetName
    }, (res) => {
      if (chrome.runtime.lastError || !res?.success) {
        showToast(res?.error || 'Erro ao alterar User-Agent via Chrome DevTools.');
        return;
      }
    });
  }

  function getAppsToolCallbacks() {
    return {
      isThrottleActive: () => Boolean(state.throttleActive),
      onToggleThrottle: (cpuRate, netPreset, forceEnable) => toggleThrottleInpMode(cpuRate, netPreset, forceEnable),
      onOpenInpLog: () => openAuditModal('tab-vitals'),
      onExportInpCsv: () => exportInpCsv(),
      onRunLighthouse: (strategy, forceLocal) => runLighthouseOneClick(strategy, forceLocal),
      onConfigurePsiKey: () => {
        const current = currentSettings.psiApiKey || '';
        const val = prompt('Chave da API Google PageSpeed Insights (opcional — aumenta cota do Lighthouse Cloud):', current);
        if (val !== null) {
          saveSettings({ psiApiKey: val.trim() });
          showToast(val.trim() ? 'Chave API PSI salva!' : 'Chave API PSI removida (usando modo público).');
        }
      },
      onToggleHeadingsHighlight: () => toggleHeadingsHighlight(),
      onToggleLinksHighlight: () => toggleLinksHighlight(),
      onClearAllHighlights: () => clearAllHighlights(),
      isJsDisabled: () => Boolean(state.isJsDisabled),
      onToggleDisableJs: (forceState) => toggleDisableJs(forceState),
      onToggleDisableCss: (forceState) => toggleDisableCss(forceState),
      onSetUserAgent: (uaString, presetName) => setUserAgentPreset(uaString, presetName),
      onOpenScriptsTab: () => openAuditModal('tab-scripts')
    };
  }

  // ============================================================================
  // POMODORO & CROSSTAGS HUD RUNTIME (0 KB IDLE OVERHEAD WHEN DISABLED)
  // ============================================================================
  let cachedPomodoroModule = null;
  let pomodoroModulePromise = null;
  let pomodoroTasksCache = [];
  let pomodoroStateCache = {
    status: 'idle',
    mode: 'focus',
    remainingMs: 25 * 60 * 1000,
    totalMs: 25 * 60 * 1000,
    overtimeSince: null,
    idleTotalMs: 0,
    endTime: null,
    startedAt: null,
    activeTaskId: null,
    completedCycles: 0
  };
  let savedOriginalDocTitle = null;
  let sharedPomodoroAudioCtx = null;
  let lastChimedEndTime = null;
  let pomodoroCompletionRequestedForEndTime = null;

  function setupPomodoroAudioGestureUnlock() {
    if (window.__maciotaPomoAudioUnlockBound) return;
    window.__maciotaPomoAudioUnlockBound = true;
    const onFirstGesture = () => {
      if (currentSettings.pomodoroEnabled && getPomodoroAlertCfg().sound) {
        unlockPomodoroAudio(true);
      }
    };
    document.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true, once: true });
    document.addEventListener('keydown', onFirstGesture, { capture: true, passive: true, once: true });
  }

  function unlockPomodoroAudio(fromGesture = false) {
    if (!getPomodoroAlertCfg().sound) return null;
    const hasActivation = Boolean(fromGesture || (navigator.userActivation && navigator.userActivation.hasBeenActive));
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!sharedPomodoroAudioCtx || sharedPomodoroAudioCtx.state === 'closed') {
        if (!hasActivation) return null;
        sharedPomodoroAudioCtx = new AudioCtx();
      }
      if (sharedPomodoroAudioCtx.state === 'suspended' && hasActivation) {
        sharedPomodoroAudioCtx.resume().catch(() => {});
      }
      return sharedPomodoroAudioCtx;
    } catch (_) {
      return null;
    }
  }

  function getPomodoroAlertCfg() {
    const a = currentSettings.pomodoroAlerts || {};
    return {
      pulse: a.pulse !== false,
      overtime: a.overtime !== false,
      sound: a.sound !== false,
      balloonActions: a.balloonActions !== false,
      tabBadge: a.tabBadge !== false
    };
  }

  function restorePomodoroTabTitle() {
    if (savedOriginalDocTitle !== null) {
      document.title = savedOriginalDocTitle;
      savedOriginalDocTitle = null;
    }
  }

  function triggerPomodoroTabTitleCue() {
    if (!getPomodoroAlertCfg().tabBadge) return;
    if (savedOriginalDocTitle === null) {
      savedOriginalDocTitle = document.title || '';
    }
    if (!document.title.startsWith('[⏱️ 00:00]')) {
      document.title = `[⏱️ 00:00] ${savedOriginalDocTitle}`;
    }
  }

  async function playPomodoroChime() {
    if (!getPomodoroAlertCfg().sound) return;
    const volPct = Math.max(0, Math.min(100, Number(currentSettings.pomodoroVolume ?? 70)));
    if (volPct <= 0) return;
    const peakGain = (volPct / 100) * 0.65;
    try {
      const ctx = unlockPomodoroAudio(false);
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        if (!(navigator.userActivation && navigator.userActivation.hasBeenActive)) return;
        await ctx.resume();
      }
      const now = ctx.currentTime + 0.02;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const startAt = now + idx * 0.14;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startAt);
        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0005, startAt + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.62);
      });
    } catch (_) { }
  }
  let pomodoroUiTickId = null;
  let crosstagMinuteTickId = null;
  let isPomodoroPopoverOpen = false;
  let pomodoroBalloonTimerId = null;
  let crosstagOpenTabUrlsCache = null;

  function resolveMatchedCrosstagRule() {
    const rules = Array.isArray(currentSettings.crosstagTabRules) ? currentSettings.crosstagTabRules : [];
    if (rules.length === 0) return null;
    const currentUrl = (window.location.href || '').toLowerCase();
    for (const rule of rules) {
      const patterns = Array.isArray(rule.patterns) ? rule.patterns.map(p => String(p || '').trim().toLowerCase()).filter(Boolean) : [];
      if (!patterns.length) continue;
      if (rule.matchMode === 'ALL') {
        if (Array.isArray(crosstagOpenTabUrlsCache) && crosstagOpenTabUrlsCache.length > 0) {
          const allOpen = patterns.every(p => crosstagOpenTabUrlsCache.some(u => u.includes(p)));
          if (allOpen) return rule;
        }
      } else {
        if (patterns.some(p => currentUrl.includes(p))) return rule;
      }
    }
    return null;
  }

  function refreshCrosstagOpenTabRules() {
    if (!currentSettings.crosstagEnabled || !isContextValid()) return;
    const rules = Array.isArray(currentSettings.crosstagTabRules) ? currentSettings.crosstagTabRules : [];
    if (!rules.some(r => r.matchMode === 'ALL')) {
      crosstagOpenTabUrlsCache = null;
      return;
    }
    try {
      chrome.runtime.sendMessage({ action: 'CROSSTAG_CHECK_OPEN_TABS' }, (resp) => {
        if (chrome.runtime.lastError || !resp || !Array.isArray(resp.openUrls)) return;
        crosstagOpenTabUrlsCache = resp.openUrls;
        const codeEl = shadowRoot && shadowRoot.getElementById('hud-crosstag-code');
        if (codeEl) codeEl.textContent = formatCrosstagCode();
      });
    } catch (_) { }
  }

  function formatCrosstagCode() {
    const d = new Date();
    const yy = String(d.getFullYear()).slice(-2);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const prefix = (currentSettings.crosstagPrefix !== undefined && currentSettings.crosstagPrefix !== null)
      ? String(currentSettings.crosstagPrefix)
      : '++';
    const matchedRule = resolveMatchedCrosstagRule();
    const tabText = matchedRule ? String(matchedRule.text || '').trim().replace(/\s+/g, '') : '';
    const userText = String(currentSettings.crosstagUser || '').trim().replace(/\s+/g, '');
    let tail = '';
    if (tabText && userText) tail = `${tabText}-${userText}`;
    else if (tabText) tail = tabText;
    else if (userText) tail = userText;
    return `${prefix}${yy}${mm}${dd}${hh}${min}${tail}`;
  }

  function formatCountdownMmSs(sec) {
    const safe = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function isPomodoroRunning() {
    return pomodoroStateCache.status === 'running';
  }

  function getPomodoroRemainingSec() {
    if (pomodoroStateCache.status === 'running' && pomodoroStateCache.endTime) {
      return Math.max(0, Math.ceil((pomodoroStateCache.endTime - Date.now()) / 1000));
    }
    return Math.max(0, Math.floor((Number(pomodoroStateCache.remainingMs) || 0) / 1000));
  }

  function getPomodoroTotalSec() {
    return Math.max(1, Math.floor((Number(pomodoroStateCache.totalMs) || (25 * 60 * 1000)) / 1000));
  }

  async function ensurePomodoroModuleLoaded() {
    if (cachedPomodoroModule) return cachedPomodoroModule;
    if (pomodoroModulePromise) return pomodoroModulePromise;
    const url = getModuleUrl('pomodoro-timer.js');
    if (!url) return null;
    pomodoroModulePromise = import(url)
      .then((mod) => {
        cachedPomodoroModule = mod;
        return mod;
      })
      .catch((err) => {
        console.warn('[Maciota SEO] Erro ao carregar módulo Pomodoro:', err);
        return null;
      })
      .finally(() => {
        pomodoroModulePromise = null;
      });
    return pomodoroModulePromise;
  }

  function syncPomodoroStateFromStorage(callback) {
    if (!isContextValid()) return;
    try {
      chrome.storage.local.get(['maciota.pomodoroTasks', 'maciota.pomodoroState'], (res) => {
        if (chrome.runtime.lastError) return;
        if (Array.isArray(res['maciota.pomodoroTasks'])) pomodoroTasksCache = res['maciota.pomodoroTasks'];
        if (res['maciota.pomodoroState'] && typeof res['maciota.pomodoroState'] === 'object') {
          pomodoroStateCache = { ...pomodoroStateCache, ...res['maciota.pomodoroState'] };
        }
        if (typeof callback === 'function') callback();
      });
    } catch (_) { }
  }

  function isPomodoroOvertimeActive() {
    return Boolean(
      currentSettings.pomodoroEnabled &&
      !isPomodoroRunning() &&
      pomodoroStateCache.overtimeSince &&
      getPomodoroAlertCfg().overtime
    );
  }

  function startPomodoroUiTick() {
    if (pomodoroUiTickId) {
      clearInterval(pomodoroUiTickId);
      pomodoroUiTickId = null;
    }
    if (!currentSettings.pomodoroEnabled || (!isPomodoroRunning() && !isPomodoroOvertimeActive())) return;
    pomodoroUiTickId = setInterval(() => {
      if (!currentSettings.pomodoroEnabled || (!isPomodoroRunning() && !isPomodoroOvertimeActive())) {
        clearInterval(pomodoroUiTickId);
        pomodoroUiTickId = null;
        return;
      }
      updatePomodoroHudTicker();
    }, 1000);
  }

  function startCrosstagMinuteTick() {
    if (crosstagMinuteTickId) {
      clearInterval(crosstagMinuteTickId);
      crosstagMinuteTickId = null;
    }
    if (!currentSettings.crosstagEnabled) return;
    refreshCrosstagOpenTabRules();
    crosstagMinuteTickId = setInterval(() => {
      if (!currentSettings.crosstagEnabled) {
        clearInterval(crosstagMinuteTickId);
        crosstagMinuteTickId = null;
        return;
      }
      refreshCrosstagOpenTabRules();
      const el = shadowRoot && shadowRoot.getElementById('hud-crosstag-code');
      if (el) el.textContent = formatCrosstagCode();
    }, 15000);
  }

  function getPomodoroClockTooltip() {
    const isEn = getActiveLanguage() === 'en';
    const activeTask = pomodoroTasksCache.find(tk => tk.id === pomodoroStateCache.activeTaskId);
    if (isPomodoroOvertimeActive()) {
      return isEn
        ? 'Overtime (+MM:SS): time elapsed since the last block ended (anti-time-blindness). Click ▶ to start the next cycle, ⏹ to reset, or click here for today’s tasks.'
        : 'Contagem progressiva (+MM:SS): tempo decorrido após o fim do último bloco (combate à cegueira temporal). Clique em ▶ para iniciar o próximo ciclo, ⏹ para zerar, ou aqui para ver as tarefas de hoje.';
    }
    return activeTask
      ? `${activeTask.title} (${isEn ? "Click for today's tasks" : 'Clique para tarefas de hoje'})`
      : (isEn ? "Click for today's tasks" : 'Clique para ver tarefas de hoje');
  }

  function updatePomodoroHudTicker() {
    if (!shadowRoot) return;
    if (isPomodoroRunning() && pomodoroStateCache.endTime && Date.now() >= pomodoroStateCache.endTime) {
      if (pomodoroCompletionRequestedForEndTime !== pomodoroStateCache.endTime) {
        pomodoroCompletionRequestedForEndTime = pomodoroStateCache.endTime;
        lastChimedEndTime = pomodoroStateCache.endTime;
        playPomodoroChime();
        sendPomodoroControl('completeDue', { expectedEndTime: pomodoroStateCache.endTime });
      }
    }
    const rem = getPomodoroRemainingSec();
    const timeEl = shadowRoot.getElementById('hud-pomo-time');
    const clockBtn = shadowRoot.getElementById('hud-pomo-clock-btn');
    const overtimeActive = isPomodoroOvertimeActive();
    if (timeEl) {
      if (overtimeActive) {
        const overSec = Math.max(0, Math.floor((Date.now() - pomodoroStateCache.overtimeSince) / 1000));
        timeEl.textContent = `+${formatCountdownMmSs(overSec)}`;
        timeEl.style.color = 'var(--warn)';
      } else {
        timeEl.textContent = formatCountdownMmSs(rem);
        timeEl.style.color = '';
      }
    }
    if (clockBtn) {
      const tip = getPomodoroClockTooltip();
      if (clockBtn.title !== tip) {
        clockBtn.title = tip;
        clockBtn.setAttribute('aria-label', tip);
      }
    }
    const fillEl = shadowRoot.getElementById('hud-pomo-progress-fill');
    if (fillEl) {
      const total = getPomodoroTotalSec();
      const pct = Math.max(0, Math.min(100, Math.round(((total - rem) / total) * 100)));
      fillEl.style.width = `${pct}%`;
    }
  }

  function showPomodoroBalloon(title, subtitle, kind = 'context-switch', extra = {}) {
    if (!shadowRoot) return;
    let balloon = shadowRoot.getElementById('hud-pomodoro-balloon');
    if (!balloon) {
      const container = shadowRoot.getElementById('seo-hud-container') || shadowRoot;
      balloon = document.createElement('div');
      balloon.id = 'hud-pomodoro-balloon';
      balloon.className = 'hud-pomodoro-balloon';
      container.appendChild(balloon);
    }
    const accent = kind === 'drift-reminder' ? 'var(--warn)' : (kind === 'block-done' ? 'var(--good)' : 'var(--accent)');
    balloon.style.borderColor = accent;

    const showActions = kind === 'block-done' && getPomodoroAlertCfg().balloonActions;
    balloon.classList.toggle('has-actions', showActions);

    const isEn = getActiveLanguage() === 'en';
    const startLabel = extra.mode === 'focus'
      ? (isEn ? '▶ Start Focus' : '▶ Iniciar Foco')
      : (isEn ? '☕ Start Break' : '☕ Iniciar Pausa');

    balloon.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <div>
          <div style="font-weight:700; font-size:13px; color:var(--text);">${escapeHtml(title)}</div>
          ${subtitle ? `<div style="font-size:12px; color:var(--text-2); margin-top:2px;">${escapeHtml(subtitle)}</div>` : ''}
        </div>
        ${showActions ? `<button type="button" id="pomo-balloon-close" style="background:none; border:none; color:var(--text-2); cursor:pointer; font-size:13px; padding:0 2px;" aria-label="Close">✕</button>` : ''}
      </div>
      ${showActions ? `
        <div style="display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;">
          <button type="button" id="pomo-balloon-start" class="action-btn action-btn-primary" style="min-height:28px; padding:3px 10px; font-size:12px;">${startLabel}</button>
          <button type="button" id="pomo-balloon-ext5" class="action-btn action-btn-secondary" style="min-height:28px; padding:3px 10px; font-size:12px;">+5 min</button>
        </div>
      ` : ''}
    `;

    if (showActions) {
      const btnStart = balloon.querySelector('#pomo-balloon-start');
      const btnExt = balloon.querySelector('#pomo-balloon-ext5');
      const btnClose = balloon.querySelector('#pomo-balloon-close');
      if (btnStart) {
        btnStart.addEventListener('click', () => {
          balloon.classList.remove('is-visible');
          sendPomodoroControl('start');
        });
      }
      if (btnExt) {
        btnExt.addEventListener('click', () => {
          balloon.classList.remove('is-visible');
          sendPomodoroControl('extend5');
        });
      }
      if (btnClose) {
        btnClose.addEventListener('click', () => balloon.classList.remove('is-visible'));
      }
    }

    balloon.classList.add('is-visible');
    if (pomodoroBalloonTimerId) clearTimeout(pomodoroBalloonTimerId);
    pomodoroBalloonTimerId = setTimeout(() => {
      if (balloon) balloon.classList.remove('is-visible');
    }, showActions ? 12000 : 4500);
  }

  async function copyCrosstagToClipboard() {
    const code = formatCrosstagCode();
    try {
      await navigator.clipboard.writeText(code);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (__) { }
      ta.remove();
    }
    showToast(getActiveLanguage() === 'en' ? `Crosstag copied: ${code}` : `Crosstag copiada: ${code}`);
  }

  function getEmptyPomodoroPopoverHtml() {
    const isEn = getActiveLanguage() === 'en';
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; padding-bottom:6px; border-bottom:1px solid var(--border);">
        <strong style="font-size:13px; color:var(--text);">🕒 ${isEn ? "Today's Tasks" : 'Tarefas de Hoje'} (${today})</strong>
        <span style="font-size:12px; color:var(--text-2);">0 ${isEn ? 'pending' : 'pendente(s)'}</span>
      </div>
      <div style="padding:12px; font-size:13px; color:var(--text-2); text-align:center; line-height:1.45;">
        ${isEn
          ? 'No tasks registered in the dashboard for today. Open <strong>Details → Pomodoro &amp; Tasks</strong> to add or import.'
          : 'Nenhuma tarefa foi cadastrada no dashboard para hoje. Abra <strong>Detalhes → Pomodoro &amp; Tarefas</strong> para cadastrar ou importar.'}
      </div>
      <div style="margin-top:6px; padding-top:6px; border-top:1px solid var(--border); display:flex; justify-content:flex-end;">
        <button type="button" id="pomo-pop-open-tab" style="background:none; border:none; color:var(--accent); font-weight:600; cursor:pointer; font-size:12px;">
          ${isEn ? 'Open Pomodoro Dashboard ↗' : 'Abrir Dashboard Pomodoro ↗'}
        </button>
      </div>
    `;
  }

  function renderPomodoroPopoverContent(pop) {
    if (!pop || !isPomodoroPopoverOpen) return;
    if (cachedPomodoroModule) {
      pop.innerHTML = cachedPomodoroModule.renderTodayPopoverHtml(pomodoroTasksCache, pomodoroStateCache, getActiveLanguage());
    } else {
      pop.innerHTML = getEmptyPomodoroPopoverHtml();
    }
  }

  async function togglePomodoroTodayPopover() {
    isPomodoroPopoverOpen = !isPomodoroPopoverOpen;
    if (!shadowRoot) return;
    const pop = shadowRoot.getElementById('hud-pomo-popover');
    if (!pop) return;
    if (!isPomodoroPopoverOpen) {
      pop.hidden = true;
      return;
    }
    pop.hidden = false;
    renderPomodoroPopoverContent(pop);
    const mod = await ensurePomodoroModuleLoaded();
    if (!mod) {
      renderPomodoroPopoverContent(shadowRoot && shadowRoot.getElementById('hud-pomo-popover'));
      return;
    }
    syncPomodoroStateFromStorage(() => {
      renderPomodoroPopoverContent(shadowRoot && shadowRoot.getElementById('hud-pomo-popover'));
    });
  }

  function sendPomodoroControl(command, extra = {}) {
    const isEn = getActiveLanguage() === 'en';
    if (!isContextValid()) {
      showToast(isEn ? 'Extension updated. Reload this page (F5) to reconnect.' : 'Extensão atualizada. Recarregue a página (F5) para reconectar.');
      return;
    }
    try {
      chrome.runtime.sendMessage({ action: 'POMODORO_CONTROL', command, ...extra }, (res) => {
        if (chrome.runtime.lastError || !res) {
          if (chrome.runtime.lastError?.message?.includes('context invalidated')) {
            showToast(isEn ? 'Extension updated. Reload this page (F5) to reconnect.' : 'Extensão atualizada. Recarregue a página (F5) para reconectar.');
          }
          return;
        }
        if (Array.isArray(res.tasks)) pomodoroTasksCache = res.tasks;
        if (res.state) pomodoroStateCache = { ...pomodoroStateCache, ...res.state };
        if (!pomodoroStateCache.overtimeSince) restorePomodoroTabTitle();
        updateHudView();
        updatePomodoroHudTicker();
        startPomodoroUiTick();
        if (state.isModalOpen && activeModalTabId === 'tab-pomodoro') {
          loadPomodoroTabContent(shadowRoot && shadowRoot.getElementById('tab-pomodoro'));
        }
      });
    } catch (_) {
      showToast(isEn ? 'Extension updated. Reload this page (F5) to reconnect.' : 'Extensão atualizada. Recarregue a página (F5) para reconectar.');
    }
  }

  function renderPomodoroHudHtml() {
    if (!currentSettings.pomodoroEnabled) return '';
    const lang = getActiveLanguage();
    const isEn = lang === 'en';
    const rem = getPomodoroRemainingSec();
    const total = getPomodoroTotalSec();
    const pct = Math.max(0, Math.min(100, Math.round(((total - rem) / total) * 100)));
    const isRunning = isPomodoroRunning();
    const overtimeActive = isPomodoroOvertimeActive();
    const displayTime = overtimeActive
      ? `+${formatCountdownMmSs(Math.max(0, Math.floor((Date.now() - pomodoroStateCache.overtimeSince) / 1000)))}`
      : formatCountdownMmSs(rem);
    const clockTitle = getPomodoroClockTooltip();

    return `
      <div class="hud-pomo-wrap" id="hud-pomo-wrap">
        <button type="button" class="hud-btn hud-pomo-clock-btn" id="hud-pomo-clock-btn" title="${escapeHtml(clockTitle)}" aria-label="${escapeHtml(clockTitle)}">
          <svg width="14" height="14" viewBox="0 0 15 15" fill="none" aria-hidden="true"><path d="M7.5 1.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm0 1a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm-.5 2v3.25l2.25 1.35.5-.86-1.75-1.04V4.5H7Z" fill="currentColor"/></svg>
          <span id="hud-pomo-time" style="font-family:var(--font-mono); font-variant-numeric:tabular-nums; font-weight:700; font-size:13px; display:inline-block; width:54px; text-align:center; white-space:nowrap; flex-shrink:0;${overtimeActive ? ' color:var(--warn);' : ''}">${displayTime}</span>
          <span class="hud-pomo-progress" aria-hidden="true"><span class="hud-pomo-progress-fill" id="hud-pomo-progress-fill" style="width:${pct}%"></span></span>
        </button>
        <button type="button" class="hud-btn hud-pomo-ctrl-btn" id="hud-pomo-play-btn" title="${isRunning ? (isEn ? 'Pause' : 'Pausar') : (isEn ? 'Start' : 'Iniciar')}" aria-label="${isRunning ? 'Pause' : 'Play'}">
          ${isRunning
            ? '<svg width="12" height="12" viewBox="0 0 15 15" fill="none" aria-hidden="true"><path d="M4.5 2.5h2v10h-2v-10Zm4 0h2v10h-2v-10Z" fill="currentColor"/></svg>'
            : '<svg width="12" height="12" viewBox="0 0 15 15" fill="none" aria-hidden="true"><path d="M4 2.5v10l8-5-8-5Z" fill="currentColor"/></svg>'}
        </button>
        <button type="button" class="hud-btn hud-pomo-ctrl-btn" id="hud-pomo-stop-btn" title="${isEn ? 'Stop / Reset' : 'Parar / Reiniciar'}" aria-label="Stop">
          <svg width="12" height="12" viewBox="0 0 15 15" fill="none" aria-hidden="true"><path d="M3.5 3.5h8v8h-8v-8Z" fill="currentColor"/></svg>
        </button>
        <button type="button" class="hud-btn hud-pomo-ctrl-btn" id="hud-pomo-next-btn" title="${isEn ? 'Next block / break' : 'Avançar bloco / pausa'}" aria-label="Next">
          <svg width="12" height="12" viewBox="0 0 15 15" fill="none" aria-hidden="true"><path d="M3 3v9l6.5-4.5L3 3Zm7.5 0v9H12V3h-1.5Z" fill="currentColor"/></svg>
        </button>
        <div class="hud-pomo-popover" id="hud-pomo-popover" ${isPomodoroPopoverOpen ? '' : 'hidden'}></div>
      </div>
    `;
  }

  function renderCrosstagHudHtml() {
    if (!currentSettings.crosstagEnabled) return '';
    const lang = getActiveLanguage();
    const tooltip = lang === 'en'
      ? 'Use this Crosstag in physical and digital Documents and Messages to easily locate Threads'
      : 'Utilize esta Crosstag em Documentos e Mensagens físicos e digitais para localizar facilmente Threads';
    return `
      <button type="button" class="hud-btn hud-crosstag-pill" id="hud-crosstag-pill" title="${escapeHtml(tooltip)}" aria-label="${escapeHtml(tooltip)}">
        <span id="hud-crosstag-code" style="font-family:var(--font-mono); font-weight:700; font-size:13px;">${escapeHtml(formatCrosstagCode())}</span>
      </button>
    `;
  }

  function updateHudView() {
    if (!hudContainer) return;

    if (isCurrentUrlExcluded()) {
      hudContainer.style.display = 'none';
      return;
    }

    hudContainer.className = `seo-subtitle-wrapper pos-${currentSettings.position}`;
    applyActiveTheme(activeThemeSetting);
    if (!currentSettings.visible) {
      hudContainer.style.display = 'none';
      return;
    }

    hudContainer.style.display = 'flex';

    if (state.isMinimized) {
      hudContainer.innerHTML = `
        <button type="button" class="seo-minimized-pill" id="btn-maximize-hud" title="Abrir Maciota Technical SEO [Alt+S]" aria-label="Abrir Maciota Technical SEO (Alt+S)">
          <span class="hud-radar-dot" aria-hidden="true"></span>
          <span>Maciota SEO</span>
          <span style="font-size:var(--fs-small); color:var(--text-2);">(Alt+S)</span>
        </button>
      `;
      const btnMax = shadowRoot.getElementById('btn-maximize-hud');
      if (btnMax) {
        btnMax.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          setBarCollapsed(false);
          openAuditModal();
        });
      }
      return;
    }

    const oldMinPill = shadowRoot.getElementById('btn-maximize-hud');
    if (oldMinPill) oldMinPill.remove();

    let appsBarSlot = shadowRoot.getElementById('hud-apps-bar-slot');
    if (!appsBarSlot) {
      appsBarSlot = document.createElement('div');
      appsBarSlot.id = 'hud-apps-bar-slot';
      hudContainer.prepend(appsBarSlot);
    }

    if (currentSettings.showAppsBar) {
      if (!appsBarSlot.querySelector('#seo-apps-secondary-bar')) {
        loadAppsBarIntoSlot(appsBarSlot);
      }
    } else {
      appsBarSlot.innerHTML = '';
    }

    let subtitleBar = shadowRoot.getElementById('seo-hud-bar');
    const isUnfolded = Boolean(currentSettings.isBarUnfolded);
    const isSitePersistOn = isPersistentEnabledForCurrentSite();

    if (!subtitleBar) {
      subtitleBar = document.createElement('div');
      subtitleBar.id = 'seo-hud-bar';
      subtitleBar.className = `seo-subtitle-bar ${isUnfolded ? 'is-unfolded' : ''}`;

      const mainRow = document.createElement('div');
      mainRow.className = 'hud-main-row';

      const brandWrap = document.createElement('div');
      brandWrap.className = 'hud-brand';
      brandWrap.id = 'hud-brand-wrap';
      brandWrap.title = 'Maciota Technical SEO';
      brandWrap.innerHTML = `
        <span class="hud-radar-dot" aria-hidden="true"></span>
        <span class="hud-brand-text">Maciota SEO</span>
      `;
      mainRow.appendChild(brandWrap);

      const alertsSlot = document.createElement('div');
      alertsSlot.className = 'hud-alerts-slot';
      alertsSlot.id = 'hud-alerts-slot';
      mainRow.appendChild(alertsSlot);

      const appsToggle = document.createElement('label');
      appsToggle.className = `hud-apps-checkbox-label ${currentSettings.showAppsBar ? 'is-active' : ''}`;
      appsToggle.id = 'hud-apps-toggle-wrap';
      appsToggle.title = 'Ativar/desativar segunda barra de aplicativos (GSC, GA4, INP 4G+CPU, Lighthouse, Semrush, SFrog CLI)';
      appsToggle.innerHTML = `
        <input type="checkbox" id="hud-checkbox-apps" aria-label="Ativar ou desativar segunda barra de aplicativos" ${currentSettings.showAppsBar ? 'checked' : ''}>
        <span class="apps-label-text"><span aria-hidden="true">⚡</span> Apps</span>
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

      const persistToggle = document.createElement('label');
      persistToggle.className = `hud-apps-checkbox-label hud-persist-checkbox-label ${isSitePersistOn ? 'is-active' : ''}`;
      persistToggle.id = 'hud-persist-toggle-wrap';
      persistToggle.title = currentSettings.persistentGlobal
        ? 'Modo Persistente Global ATIVO (todos os websites). Clique na xícara ☕ para configurar.'
        : `Modo Persistente: salvar automaticamente dados de ${getCurrentCleanDomain()} na pasta definida`;
      persistToggle.innerHTML = `
        <input type="checkbox" id="hud-checkbox-persist" aria-label="Salvar dados deste domínio automaticamente" ${isSitePersistOn ? 'checked' : ''}>
        <span class="apps-label-text" aria-hidden="true">💾</span>
      `;
      mainRow.appendChild(persistToggle);

      const persistCheckbox = persistToggle.querySelector('#hud-checkbox-persist');
      if (persistCheckbox) {
        persistCheckbox.addEventListener('change', (e) => {
          e.stopPropagation();
          const domain = getCurrentCleanDomain();
          const map = { ...(currentSettings.persistentDomains || {}) };
          if (currentSettings.persistentGlobal && !persistCheckbox.checked) {
            delete map[domain];
            saveSettings({ persistentGlobal: false, persistentDomains: map });
            showToast('Modo Persistente Global desativado.');
            return;
          }
          if (persistCheckbox.checked) {
            map[domain] = true;
            saveSettings({ persistentDomains: map });
            showToast(`💾 Modo Persistente ATIVO para ${domain}!`);
            lastAutoSavedUrl = '';
            schedulePersistentAutoSave(500);
          } else {
            delete map[domain];
            saveSettings({ persistentDomains: map });
            showToast(`Modo Persistente desativado para ${domain}.`);
          }
        });
      }

      const productivityWrap = document.createElement('div');
      productivityWrap.className = 'hud-productivity-strip';
      productivityWrap.id = 'hud-productivity-strip';
      if (currentSettings.pomodoroEnabled || currentSettings.crosstagEnabled) {
        productivityWrap.innerHTML = `${renderPomodoroHudHtml()}${renderCrosstagHudHtml()}`;
        productivityWrap.hidden = false;
      } else {
        productivityWrap.hidden = true;
      }
      mainRow.appendChild(productivityWrap);

      const chipsViewport = document.createElement('div');
      chipsViewport.className = 'hud-chips-viewport';
      chipsViewport.id = 'hud-chips-viewport';

      const prevScrollBtn = document.createElement('button');
      prevScrollBtn.type = 'button';
      prevScrollBtn.className = 'hud-btn hud-scroll-btn';
      prevScrollBtn.id = 'hud-scroll-prev';
      prevScrollBtn.title = t('scroll_left');
      prevScrollBtn.setAttribute('aria-label', t('scroll_left'));
      prevScrollBtn.hidden = true;
      prevScrollBtn.innerHTML = rxIcon('chevronLeft');

      const primaryChips = document.createElement('div');
      primaryChips.className = 'hud-chips-primary';
      primaryChips.id = 'hud-chips-primary';
      primaryChips.innerHTML = renderPrimaryChipsHtml();
      primaryChips.addEventListener('wheel', (e) => {
        if (e.deltaY) {
          primaryChips.scrollLeft += e.deltaY;
          e.preventDefault();
          updatePrimaryChipsScrollAffordance();
        }
      }, { passive: false });
      primaryChips.addEventListener('scroll', updatePrimaryChipsScrollAffordance, { passive: true });

      const nextScrollBtn = document.createElement('button');
      nextScrollBtn.type = 'button';
      nextScrollBtn.className = 'hud-btn hud-scroll-btn';
      nextScrollBtn.id = 'hud-scroll-next';
      nextScrollBtn.title = t('scroll_right');
      nextScrollBtn.setAttribute('aria-label', t('scroll_right'));
      nextScrollBtn.hidden = true;
      nextScrollBtn.innerHTML = rxIcon('chevronRight');

      chipsViewport.appendChild(prevScrollBtn);
      chipsViewport.appendChild(primaryChips);
      chipsViewport.appendChild(nextScrollBtn);
      mainRow.appendChild(chipsViewport);

      if (!window.__maciotaHudScrollResizeBound) {
        window.__maciotaHudScrollResizeBound = true;
        window.addEventListener('resize', updatePrimaryChipsScrollAffordance, { passive: true });
      }

      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'hud-actions';
      actionsWrap.id = 'hud-actions';
      actionsWrap.innerHTML = `
        ${renderJsRestoreBtnHtml()}
        <button type="button" class="hud-btn hud-btn-coffee ${isCoffeeTime() || isSitePersistOn ? 'is-coffee-time' : 'is-coffee-mono'}" id="hud-coffee-btn" title="${t('coffee_title')}" aria-label="Apoiar criador ou configurar Modo Persistente" data-tooltip="☕ Buy me a coffee">
          <span aria-hidden="true">☕</span>
        </button>
        <button type="button" class="hud-btn hud-btn-copy" id="hud-quick-copy" title="Copiar resumo SEO para Excel / Google Docs (1 clique)" aria-label="Copiar resumo SEO">
          ${rxIcon('clipboard')}
        </button>
        ${renderFindingsCounterHtml()}
        <button type="button" class="hud-btn hud-btn-details" id="hud-open-details" title="${getActiveLanguage() === 'en' ? 'View detailed audit' : 'Ver auditoria detalhada'}">
          ${rxIcon('magnifyingGlass')} ${t('details')}
        </button>
        <button type="button" class="hud-btn hud-btn-unfold ${isUnfolded ? 'active' : ''}" id="hud-toggle-unfold" title="${isUnfolded ? 'Recolher opções adicionais' : 'Desdobrar opções adicionais'}" aria-label="${isUnfolded ? 'Recolher barra' : 'Expandir barra'}" aria-expanded="${isUnfolded ? 'true' : 'false'}">
          <span class="hud-unfold-arrow">${rxIcon(isUnfolded ? 'chevronUp' : 'chevronDown')}</span>
        </button>
        <button type="button" class="hud-btn" id="hud-minimize-btn" title="Minimizar legenda (Alt+S)" aria-label="Minimizar legenda">
          ${rxIcon('cross2')}
        </button>
      `;
      mainRow.appendChild(actionsWrap);
      subtitleBar.appendChild(mainRow);

      const secondaryRow = document.createElement('div');
      secondaryRow.className = `hud-secondary-row ${isUnfolded ? 'is-open' : ''}`;
      secondaryRow.id = 'hud-secondary-row';
      secondaryRow.style.display = isUnfolded ? 'flex' : 'none';
      if (isUnfolded) {
        secondaryRow.innerHTML = renderSecondaryChipsHtml();
      }
      subtitleBar.appendChild(secondaryRow);

      hudContainer.appendChild(subtitleBar);

      subtitleBar.addEventListener('click', (e) => {
        isInteractingWithHud = true;
        lastHudInteractionTime = performance.now();
        setTimeout(() => { isInteractingWithHud = false; }, 800);

        if (e.target.closest('#hud-crosstag-pill')) {
          e.stopPropagation();
          copyCrosstagToClipboard();
          return;
        }
        if (e.target.closest('#hud-pomo-clock-btn')) {
          e.stopPropagation();
          togglePomodoroTodayPopover();
          return;
        }
        if (e.target.closest('#hud-pomo-play-btn')) {
          e.stopPropagation();
          unlockPomodoroAudio();
          sendPomodoroControl(isPomodoroRunning() ? 'pause' : 'start');
          return;
        }
        if (e.target.closest('#hud-pomo-stop-btn')) {
          e.stopPropagation();
          sendPomodoroControl('stop');
          return;
        }
        if (e.target.closest('#hud-pomo-next-btn')) {
          e.stopPropagation();
          unlockPomodoroAudio();
          sendPomodoroControl('next');
          return;
        }
        const popSelectBtn = e.target.closest('.pomo-pop-select');
        if (popSelectBtn) {
          e.stopPropagation();
          sendPomodoroControl('selectTask', { taskId: popSelectBtn.dataset.taskId });
          isPomodoroPopoverOpen = false;
          return;
        }
        const popDoneBtn = e.target.closest('.pomo-pop-done');
        if (popDoneBtn) {
          e.stopPropagation();
          sendPomodoroControl('toggleDone', { taskId: popDoneBtn.dataset.taskId });
          return;
        }
        if (e.target.closest('#pomo-pop-open-tab')) {
          e.stopPropagation();
          isPomodoroPopoverOpen = false;
          openAuditModal('tab-pomodoro');
          return;
        }

        if (e.target.closest('#hud-scroll-prev')) {
          e.stopPropagation();
          scrollPrimaryChipsBy(-180);
          return;
        }
        if (e.target.closest('#hud-scroll-next')) {
          e.stopPropagation();
          scrollPrimaryChipsBy(180);
          return;
        }
        if (e.target.closest('#hud-js-restore-btn')) {
          e.stopPropagation();
          toggleDisableJs(false, true);
          return;
        }
        if (e.target.closest('#hud-coffee-btn')) {
          e.stopPropagation();
          openPersistentHubModal();
          return;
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
        if (e.target.closest('#hud-apps-toggle-wrap') || e.target.closest('#hud-persist-toggle-wrap')) {
          return; // Clique gerenciado pelos checkboxes da barra
        }
        if (e.target.closest('#hud-minimize-btn')) {
          e.stopPropagation();
          setBarCollapsed(true);
          return;
        }
        if (e.target.closest('.hud-alert-btn')) {
          return; // Click handled by alert button
        }

        const chip = e.target.closest('.hud-chip');
        if (chip && chip.dataset.tab) {
          e.stopPropagation();
          openAuditModal(chip.dataset.tab, chip.dataset.card || null);
          return;
        }
        if (e.target.closest('#hud-findings-counter')) {
          e.stopPropagation();
          openAuditModal('tab-findings');
          return;
        }

        openAuditModal('tab-meta');
      });

      renderGoogleAlertsInBar();
      requestAnimationFrame(updatePrimaryChipsScrollAffordance);
    } else {
      subtitleBar.className = `seo-subtitle-bar ${isUnfolded ? 'is-unfolded' : ''}`;

      const appsCheckbox = shadowRoot.getElementById('hud-checkbox-apps');
      const appsToggle = shadowRoot.getElementById('hud-apps-toggle-wrap');
      if (appsCheckbox && appsToggle) {
        appsCheckbox.checked = Boolean(currentSettings.showAppsBar);
        appsToggle.classList.toggle('is-active', currentSettings.showAppsBar);
      }

      const persistCheckbox = shadowRoot.getElementById('hud-checkbox-persist');
      const persistToggle = shadowRoot.getElementById('hud-persist-toggle-wrap');
      if (persistCheckbox && persistToggle) {
        persistCheckbox.checked = isSitePersistOn;
        persistToggle.classList.toggle('is-active', isSitePersistOn);
        persistToggle.title = currentSettings.persistentGlobal
          ? 'Modo Persistente Global ATIVO (todos os websites). Clique na xícara ☕ para configurar.'
          : `Modo Persistente: salvar automaticamente dados de ${getCurrentCleanDomain()} na pasta definida`;
      }

      let findingsBtn = shadowRoot.getElementById('hud-findings-counter');
      if (findingsBtn) {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = renderFindingsCounterHtml();
        const newCounter = tempDiv.firstElementChild;
        if (newCounter) {
          findingsBtn.className = newCounter.className;
          findingsBtn.innerHTML = newCounter.innerHTML;
          findingsBtn.title = newCounter.title;
          findingsBtn.setAttribute('aria-label', newCounter.getAttribute('aria-label') || '');
        }
      }
      let jsRestoreBtn = shadowRoot.getElementById('hud-js-restore-btn');
      const actionsWrapEl = shadowRoot.getElementById('hud-actions');
      if (state.isJsDisabled) {
        if (!jsRestoreBtn && actionsWrapEl) {
          actionsWrapEl.insertAdjacentHTML('afterbegin', renderJsRestoreBtnHtml());
        }
      } else if (jsRestoreBtn) {
        jsRestoreBtn.remove();
      }
      const coffeeBtn = shadowRoot.getElementById('hud-coffee-btn');
      if (coffeeBtn) {
        const isCoffee = isCoffeeTime() || isSitePersistOn;
        coffeeBtn.className = `hud-btn hud-btn-coffee ${isCoffee ? 'is-coffee-time' : 'is-coffee-mono'}`;
      }

      const unfoldBtn = shadowRoot.getElementById('hud-toggle-unfold');
      if (unfoldBtn) {
        unfoldBtn.className = `hud-btn hud-btn-unfold ${isUnfolded ? 'active' : ''}`;
        unfoldBtn.title = isUnfolded ? 'Recolher opções adicionais' : 'Desdobrar opções adicionais';
        unfoldBtn.setAttribute('aria-label', isUnfolded ? 'Recolher barra' : 'Expandir barra');
        unfoldBtn.setAttribute('aria-expanded', isUnfolded ? 'true' : 'false');
        unfoldBtn.innerHTML = `<span class="hud-unfold-arrow">${rxIcon(isUnfolded ? 'chevronUp' : 'chevronDown')}</span>`;
      }

      const productivityWrap = shadowRoot.getElementById('hud-productivity-strip');
      if (productivityWrap) {
        if (currentSettings.pomodoroEnabled || currentSettings.crosstagEnabled) {
          productivityWrap.innerHTML = `${renderPomodoroHudHtml()}${renderCrosstagHudHtml()}`;
          productivityWrap.hidden = false;
          if (isPomodoroPopoverOpen) {
            renderPomodoroPopoverContent(shadowRoot.getElementById('hud-pomo-popover'));
          }
        } else {
          productivityWrap.innerHTML = '';
          productivityWrap.hidden = true;
        }
      }

      const primaryChips = shadowRoot.getElementById('hud-chips-primary');
      if (primaryChips) {
        primaryChips.innerHTML = renderPrimaryChipsHtml();
      }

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
      requestAnimationFrame(updatePrimaryChipsScrollAffordance);
    }
  }

  function updatePrimaryChipsScrollAffordance() {
    if (!shadowRoot) return;
    const primaryChips = shadowRoot.getElementById('hud-chips-primary');
    const prevBtn = shadowRoot.getElementById('hud-scroll-prev');
    const nextBtn = shadowRoot.getElementById('hud-scroll-next');
    if (!primaryChips || !prevBtn || !nextBtn) return;

    const maxScroll = Math.max(0, primaryChips.scrollWidth - primaryChips.clientWidth);
    const hasOverflow = maxScroll > 4;
    if (!hasOverflow) {
      prevBtn.hidden = true;
      nextBtn.hidden = true;
      return;
    }
    prevBtn.hidden = primaryChips.scrollLeft <= 2;
    nextBtn.hidden = primaryChips.scrollLeft >= maxScroll - 2;
  }

  function scrollPrimaryChipsBy(deltaX) {
    if (!shadowRoot) return;
    const primaryChips = shadowRoot.getElementById('hud-chips-primary');
    if (!primaryChips) return;
    const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof primaryChips.scrollBy === 'function') {
      primaryChips.scrollBy({ left: deltaX, behavior: reduceMotion ? 'auto' : 'smooth' });
    } else {
      primaryChips.scrollLeft += deltaX;
    }
    requestAnimationFrame(updatePrimaryChipsScrollAffordance);
  }

  /* ---------------------------------------------------------------------------
     SECTION 3 & 4: CHIP STATES, FINDINGS COUNTER & PERSISTENT COLLAPSE
  --------------------------------------------------------------------------- */
  function createChipHtml({ name, value, state: chipState, minWidthClass, tab, card, title }) {
    let stateLabel = '';
    let icon = '';
    switch (chipState) {
      case 'loading':
        stateLabel = 'Verificando';
        icon = '';
        break;
      case 'ok':
        stateLabel = 'OK';
        icon = '';
        break;
      case 'warn':
        stateLabel = 'Alerta';
        icon = '!';
        break;
      case 'err':
        stateLabel = 'Erro';
        icon = '✕';
        break;
      case 'not_detected':
        stateLabel = 'Não detectado';
        icon = '?';
        break;
      case 'not_verified':
        stateLabel = 'Não verificado';
        icon = '○';
        break;
      default:
        stateLabel = 'OK';
        icon = '';
    }
    const ariaLabel = `${name}: ${value}, ${stateLabel}`;
    const iconHtml = icon ? `<span class="chip-state-icon" aria-hidden="true">${icon}</span>` : '';
    const cardAttr = card ? `data-card="${escapeHtml(card)}"` : '';

    return `
      <button type="button" class="hud-chip" data-state="${chipState}" data-tab="${escapeHtml(tab || 'tab-meta')}" ${cardAttr} title="${escapeHtml(title || name)}" aria-label="${escapeHtml(ariaLabel)}">
        <span class="chip-label">${escapeHtml(name)}</span>
        <span class="chip-val ${minWidthClass || ''}">${escapeHtml(value)}${iconHtml}</span>
      </button>
    `;
  }

  function getFindingsCounts() {
    const list = getAllFindingsList();
    const errors = list.filter(f => f.severity === 'err').length;
    const warnings = list.filter(f => f.severity === 'warn').length;
    return { errors, warnings };
  }

  function renderFindingsCounterHtml() {
    const { errors, warnings } = getFindingsCounts();
    const errWord = errors === 1 ? t('error') : t('errors');
    const warnWord = warnings === 1 ? t('warning') : t('warnings');
    if (errors === 0 && warnings === 0) {
      return `<button type="button" class="hud-findings-counter is-zero" id="hud-findings-counter" title="0 ${errWord} · 0 ${warnWord}" aria-label="0 ${errWord} · 0 ${warnWord}">0 ${errWord} · 0 ${warnWord}</button>`;
    }
    return `<button type="button" class="hud-findings-counter has-findings" id="hud-findings-counter" title="${errors} ${errWord} · ${warnings} ${warnWord}" aria-label="${errors} ${errWord} · ${warnings} ${warnWord}">
      <span class="counter-err">${errors} ${errWord}</span> · <span class="counter-warn">${warnings} ${warnWord}</span>
    </button>`;
  }

  function setBarCollapsed(isCollapsed) {
    state.isMinimized = Boolean(isCollapsed);
    try {
      sessionStorage.setItem('maciota.barCollapsed', state.isMinimized ? '1' : '0');
    } catch (_) {}
    updateHudView();
  }

  function renderCompactVitalsChipHtml() {
    const lcpVal = state.vitals.lcp !== null ? `${(state.vitals.lcp / 1000).toFixed(1)}s` : '...';
    const lcpState = state.vitals.lcp === null ? 'loading' : (state.vitals.lcp <= 2500 ? 'ok' : (state.vitals.lcp <= 4000 ? 'warn' : 'err'));
    const ttfbVal = state.vitals.ttfb !== null ? `${state.vitals.ttfb}ms` : '...';
    const ttfbState = state.vitals.ttfb === null ? 'loading' : (state.vitals.ttfb <= 800 ? 'ok' : (state.vitals.ttfb <= 1800 ? 'warn' : 'err'));
    const clsVal = state.vitals.cls !== undefined ? state.vitals.cls : 0;
    const clsState = clsVal <= 0.1 ? 'ok' : (clsVal <= 0.25 ? 'warn' : 'err');
    const inpVal = state.vitals.inp !== null ? `${state.vitals.inp}ms` : '--';
    const inpState = state.vitals.inp === null ? 'not_verified' : (state.vitals.inp <= 200 ? 'ok' : (state.vitals.inp <= 500 ? 'warn' : 'err'));

    let vitalsOverall = 'ok';
    if ([ttfbState, lcpState, clsState, inpState].includes('err')) vitalsOverall = 'err';
    else if ([ttfbState, lcpState, clsState, inpState].includes('warn')) vitalsOverall = 'warn';
    else if ([ttfbState, lcpState].includes('loading')) vitalsOverall = 'loading';

    const icon = vitalsOverall === 'err' ? '✕' : (vitalsOverall === 'warn' ? '!' : '✓');

    return `
      <button type="button" class="hud-chip hud-chip-vitals" data-state="${vitalsOverall}" data-tab="tab-vitals" data-card="card-vitals-web-vitals" title="Core Web Vitals da Página (TTFB: ${ttfbVal}, LCP: ${lcpVal}, CLS: ${clsVal}, INP p98: ${inpVal}) — Clique para abrir auditoria" aria-label="Core Web Vitals da Página">
        <span class="chip-label">Vitals</span>
        <span class="chip-val chip-val-vitals">${icon} LCP ${lcpVal}</span>
      </button>
    `;
  }

  function renderVitalsChipHtml() {
    const ttfbVal = state.vitals.ttfb !== null ? `${state.vitals.ttfb}ms` : '...';
    const ttfbState = state.vitals.ttfb === null ? 'loading' : (state.vitals.ttfb <= 800 ? 'ok' : (state.vitals.ttfb <= 1800 ? 'warn' : 'err'));

    const fcpVal = state.vitals.fcp !== null ? `${(state.vitals.fcp / 1000).toFixed(1)}s` : '...';
    const fcpState = state.vitals.fcp === null ? 'loading' : (state.vitals.fcp <= 1800 ? 'ok' : (state.vitals.fcp <= 3000 ? 'warn' : 'err'));

    const lcpVal = state.vitals.lcp !== null ? `${(state.vitals.lcp / 1000).toFixed(1)}s` : '...';
    const lcpState = state.vitals.lcp === null ? 'loading' : (state.vitals.lcp <= 2500 ? 'ok' : (state.vitals.lcp <= 4000 ? 'warn' : 'err'));

    const clsVal = state.vitals.cls !== undefined ? state.vitals.cls : 0;
    const clsState = clsVal <= 0.1 ? 'ok' : (clsVal <= 0.25 ? 'warn' : 'err');

    const inpVal = state.vitals.inp !== null ? `${state.vitals.inp}ms` : '--';
    const inpState = state.vitals.inp === null ? 'not_verified' : (state.vitals.inp <= 200 ? 'ok' : (state.vitals.inp <= 500 ? 'warn' : 'err'));

    let vitalsOverall = 'ok';
    if ([ttfbState, fcpState, lcpState, clsState, inpState].includes('err')) vitalsOverall = 'err';
    else if ([ttfbState, fcpState, lcpState, clsState, inpState].includes('warn')) vitalsOverall = 'warn';
    else if ([ttfbState, fcpState, lcpState].includes('loading')) vitalsOverall = 'loading';

    const icon = vitalsOverall === 'err' ? '✕' : (vitalsOverall === 'warn' ? '!' : '');
    const iconHtml = icon ? `<span class="chip-state-icon" aria-hidden="true">${icon}</span>` : '';

    return `
      <button type="button" class="hud-chip hud-chip-vitals" data-state="${vitalsOverall}" data-tab="tab-vitals" data-card="card-vitals-web-vitals" title="Core Web Vitals & Performance: TTFB, FCP, LCP, CLS, INP" aria-label="Core Web Vitals: TTFB ${ttfbVal}, FCP ${fcpVal}, LCP ${lcpVal}, CLS ${clsVal}, INP ${inpVal}">
        <span class="chip-label">TTFB</span>
        <span class="chip-val chip-val-ttfb">${ttfbVal}</span>
        <span class="chip-label" style="margin-left:4px;">FCP</span>
        <span class="chip-val chip-val-fcp">${fcpVal}</span>
        <span class="chip-label" style="margin-left:4px;">LCP</span>
        <span class="chip-val chip-val-lcp">${lcpVal}</span>
        <span class="chip-label" style="margin-left:4px;">CLS</span>
        <span class="chip-val chip-val-cls">${clsVal}</span>
        <span class="chip-label" style="margin-left:4px;">INP</span>
        <span class="chip-val chip-val-inp">${inpVal}</span>
        ${iconHtml}
      </button>
    `;
  }

  function renderHudChipByKey(key, cfg) {
    switch (key) {
      case 'status': {
        if (!cfg.status) return '';
        let stState = 'ok';
        let stVal = '200 OK';
        let stTitle = 'Status HTTP 200 OK';
        if (state.hasRedirect) {
          stState = 'warn';
          stVal = `30x ➔ 200 (${state.redirectCount}x)`;
          stTitle = `Redirecionamento detectado (${state.redirectCount} salto(s) - ${state.redirectDuration}ms)`;
        } else if (state.status >= 400) {
          stState = 'err';
          stVal = `HTTP ${state.status}`;
          stTitle = `Status HTTP de Erro: ${state.status}`;
        }
        return createChipHtml({
          name: 'HTTP',
          value: stVal,
          state: stState,
          minWidthClass: 'chip-val-status',
          tab: 'tab-meta',
          card: 'card-meta-status',
          title: stTitle
        });
      }
      case 'ssl': {
        if (cfg.ssl === false) return '';
        let sslState = 'ok';
        let sslVal = 'SSL OK';
        let sslTitle = 'SSL: Válido e Seguro';
        if (state.ssl.loading) {
          sslState = 'loading';
          sslVal = 'Verificando';
          sslTitle = 'SSL: Validando certificado de segurança...';
        } else if (!state.ssl.isHttps) {
          sslState = 'err';
          sslVal = 'Inseguro (HTTP)';
          sslTitle = 'SSL: Conexão insegura via HTTP puro sem certificado de segurança.';
        } else if (!state.ssl.valid) {
          sslState = 'err';
          sslVal = 'SSL Inválido';
          sslTitle = `SSL: Certificado inválido ou expirado! (${state.ssl.reason})`;
        } else if (state.ssl.mixedContentCount > 0) {
          sslState = 'warn';
          sslVal = `SSL Misto (${state.ssl.mixedContentCount})`;
          sslTitle = `SSL: Válido, mas detectado ${state.ssl.mixedContentCount} recurso(s) HTTP misto(s).`;
        } else if (state.ssl.daysRemaining !== null && state.ssl.daysRemaining < 15) {
          sslState = 'warn';
          sslVal = `Expira ${state.ssl.daysRemaining}d`;
          sslTitle = `SSL: Válido, mas expira em ${state.ssl.daysRemaining} dias (${state.ssl.expiresAt})`;
        } else {
          const daysStr = state.ssl.daysRemaining !== null ? ` (${state.ssl.daysRemaining}d)` : '';
          sslVal = `SSL OK${daysStr}`;
          sslTitle = `SSL: Válido e Seguro!${daysStr} | Emissor: ${state.ssl.issuer}`;
        }
        return createChipHtml({
          name: 'SSL',
          value: sslVal,
          state: sslState,
          minWidthClass: 'chip-val-ssl',
          tab: 'tab-meta',
          card: 'card-meta-ssl',
          title: sslTitle
        });
      }
      case 'doctype': {
        if (cfg.doctype === false) return '';
        let dtState = 'ok';
        const dtVal = state.doctype?.label || 'HTML5';
        if (state.doctype?.status === 'danger') dtState = 'err';
        else if (state.doctype?.status === 'warn') dtState = 'warn';
        return createChipHtml({
          name: 'DocType',
          value: dtVal,
          state: dtState,
          minWidthClass: 'chip-val-doctype',
          tab: 'tab-meta',
          card: 'card-meta-doctype',
          title: `DocType: ${state.doctype?.type || 'HTML5'}`
        });
      }
      case 'lang': {
        if (cfg.lang === false) return '';
        let langState = 'ok';
        let langVal = state.lang?.code || state.lang?.label || 'Não detectado';
        if (!state.lang?.code) {
          langState = 'not_detected';
          langVal = 'Não detectado';
        } else if (state.lang?.status === 'warn') {
          langState = 'warn';
        } else if (state.lang?.status === 'danger') {
          langState = 'err';
        }
        return createChipHtml({
          name: 'Lang',
          value: langVal,
          state: langState,
          minWidthClass: 'chip-val-lang',
          tab: 'tab-meta',
          card: 'card-meta-lang',
          title: state.lang?.summary || `HTML lang="${state.lang?.code || 'ausente'}"`
        });
      }
      case 'contentType': {
        if (cfg.contentType === false) return '';
        let ctState = 'ok';
        const ctVal = state.contentType?.label || 'UTF-8';
        if (state.contentType?.status === 'danger') ctState = 'err';
        else if (state.contentType?.status === 'warn') ctState = 'warn';
        return createChipHtml({
          name: 'Content',
          value: ctVal,
          state: ctState,
          minWidthClass: 'chip-val-content-type',
          tab: 'tab-meta',
          card: 'card-meta-charset',
          title: `Content-Type: ${state.contentType?.summary || 'text/html; charset=UTF-8'}`
        });
      }
      case 'social': {
        if (cfg.social === false) return '';
        let socState = 'ok';
        let socVal = state.social?.label || 'Não detectado';
        if (state.social?.status === 'danger' || (!state.social?.hasOg && !state.social?.hasTwitter)) {
          socState = 'not_detected';
          socVal = 'Não detectado';
        } else if (state.social?.status === 'warn') {
          socState = 'warn';
        }
        return createChipHtml({
          name: 'Social',
          value: socVal,
          state: socState,
          minWidthClass: 'chip-val-social',
          tab: 'tab-meta',
          card: 'card-meta-social',
          title: `Social Cards: ${state.social?.summary || 'OpenGraph / Twitter Card'}`
        });
      }
      case 'vitalsCompact': {
        if (!(cfg.vitals || cfg.ttfb)) return '';
        return renderCompactVitalsChipHtml();
      }
      case 'vitalsFull': {
        if (!(cfg.vitals || cfg.ttfb)) return '';
        return renderVitalsChipHtml();
      }
      case 'title': {
        if (!cfg.title) return '';
        let tState = 'ok';
        if (state.titleStatus === 'danger' || state.titleLength === 0) tState = 'err';
        else if (state.titleStatus === 'warn') tState = 'warn';
        return createChipHtml({
          name: 'Title',
          value: `${state.titleLength}ch`,
          state: tState,
          minWidthClass: 'chip-val-title',
          tab: 'tab-meta',
          card: 'card-meta-title',
          title: `Title: ${state.title || 'Ausente'}`
        });
      }
      case 'canonical': {
        if (!cfg.canonical) return '';
        let cState = 'ok';
        let cVal = 'OK';
        if (!state.canonical) {
          cState = 'err';
          cVal = 'Não detectada';
        } else if (state.canonicalStatus === 'danger') {
          cState = 'err';
          cVal = 'Diverge';
        } else if (state.canonicalStatus !== 'good') {
          cState = 'warn';
          cVal = 'Diverge';
        }
        return createChipHtml({
          name: 'Canônica',
          value: cVal,
          state: cState,
          minWidthClass: 'chip-val-canon',
          tab: 'tab-meta',
          card: 'card-meta-canon',
          title: `Canônica: ${state.canonical || 'Não declarada'}`
        });
      }
      case 'sitemap': {
        if (!cfg.sitemap) return '';
        let sState = 'ok';
        let sVal = 'Listada';
        if (state.sitemapLoading) {
          sState = 'loading';
          sVal = 'Verificando';
        } else if (state.sitemapResult) {
          if (state.sitemapResult.listed) {
            sState = 'ok';
            sVal = 'Listada';
          } else {
            sState = 'not_detected';
            sVal = 'Não detectada';
          }
        }
        return createChipHtml({
          name: 'Sitemap',
          value: sVal,
          state: sState,
          minWidthClass: 'chip-val-sitemap',
          tab: 'tab-sitemap',
          card: 'card-sitemap',
          title: 'Presença no Sitemap XML'
        });
      }
      case 'desc': {
        if (!cfg.desc) return '';
        let dState = 'ok';
        if (state.descriptionLength === 0) dState = 'not_detected';
        else if (state.descriptionStatus === 'danger') dState = 'err';
        else if (state.descriptionStatus === 'warn') dState = 'warn';
        return createChipHtml({
          name: 'Desc',
          value: `${state.descriptionLength}ch`,
          state: dState,
          minWidthClass: 'chip-val-desc',
          tab: 'tab-meta',
          card: 'card-meta-desc',
          title: `Description: ${state.description || 'Não detectada'}`
        });
      }
      case 'robots': {
        if (!cfg.robots) return '';
        let rState = 'ok';
        const rShort = state.robots.toLowerCase().includes('noindex') ? 'noindex' : 'index';
        if (rShort === 'noindex') rState = 'warn';
        return createChipHtml({
          name: 'Robots',
          value: rShort,
          state: rState,
          minWidthClass: 'chip-val-robots',
          tab: 'tab-meta',
          card: 'card-meta-robots',
          title: `Meta Robots: ${state.robots}`
        });
      }
      case 'robotsTxt': {
        if (!cfg.robotsTxt) return '';
        let rtState = 'ok';
        let rtVal = 'Liberado';
        let rtTitle = 'Robots.txt: Liberado para rastreamento';
        if (state.robotsTxt && state.robotsTxt.loading) {
          rtState = 'loading';
          rtVal = 'Verificando';
          rtTitle = 'Robots.txt: Verificando diretivas...';
        } else if (state.robotsTxt && state.robotsTxt.isBlocked) {
          rtState = 'err';
          rtVal = 'Bloqueado';
          rtTitle = `Robots.txt: Bloqueado (${state.robotsTxt.matchedRule || state.robotsTxt.reason})`;
        } else if (state.robotsTxt && (state.robotsTxt.hasError || state.robotsTxt.redirected || state.robotsTxt.exists === false || (state.robotsTxt.status !== null && state.robotsTxt.status !== undefined && state.robotsTxt.status !== 200))) {
          rtState = 'err';
          rtVal = state.robotsTxt.redirected ? 'Redirecionado' : (state.robotsTxt.status ? `Erro ${state.robotsTxt.status}` : 'Erro');
          rtTitle = state.robotsTxt.reason || `Robots.txt: Erro HTTP ${state.robotsTxt.status || ''}`.trim();
        }
        return createChipHtml({
          name: 'Robots.txt',
          value: rtVal,
          state: rtState,
          minWidthClass: 'chip-val-robots-txt',
          tab: 'tab-meta',
          card: 'card-meta-robots-txt',
          title: rtTitle
        });
      }
      case 'headings': {
        if (!cfg.headings) return '';
        let hState = 'ok';
        let hVal = '1 H1';
        if (state.h1List.length === 0) {
          hState = 'err';
          hVal = '0 H1';
        } else if (state.h1List.length > 1) {
          hState = 'warn';
          hVal = `${state.h1List.length}x H1`;
        }
        return createChipHtml({
          name: 'Headings',
          value: hVal,
          state: hState,
          minWidthClass: 'chip-val-headings',
          tab: 'tab-headings',
          card: 'card-headings-h1',
          title: `Headings H1: ${hVal}`
        });
      }
      case 'schema': {
        if (!cfg.schema) return '';
        let sState = 'ok';
        const count = state.schemas.length;
        let sVal = `${count} tipo${count > 1 ? 's' : ''}`;
        if (count === 0) {
          sState = 'not_detected';
          sVal = '0 tipos';
        }
        return createChipHtml({
          name: 'Schema',
          value: sVal,
          state: sState,
          minWidthClass: 'chip-val-schema',
          tab: 'tab-schemas',
          card: 'card-schemas',
          title: `Schemas: ${state.schemas.join(', ') || 'Nenhum detectado'}`
        });
      }
      case 'breadcrumbs': {
        if (cfg.breadcrumbs === false) return '';
        let bcState = 'ok';
        let bcVal = state.breadcrumbs?.label || 'Não detectado';
        if (state.breadcrumbs?.status === 'good') {
          bcState = 'ok';
          bcVal = 'Presente';
        } else if (state.breadcrumbs?.status === 'warn') {
          bcState = 'warn';
          bcVal = 'Ausente';
        } else if (state.breadcrumbs?.status === 'danger') {
          bcState = 'err';
          bcVal = 'Não detectado';
        } else {
          bcState = 'not_detected';
          bcVal = 'Não detectado';
        }
        return createChipHtml({
          name: 'Breadcrumb',
          value: bcVal,
          state: bcState,
          minWidthClass: 'chip-val-breadcrumb',
          tab: 'tab-breadcrumbs',
          card: 'card-breadcrumbs',
          title: `Breadcrumbs: ${state.breadcrumbs?.summary || bcVal}`
        });
      }
      case 'editorial': {
        if (cfg.editorial === false) return '';
        let edState = 'ok';
        let edVal = state.editorial?.label || 'N/A';
        if (!state.editorial?.isContentPage) {
          edState = 'not_verified';
          edVal = 'N/A';
        } else if (state.editorial?.status === 'good') {
          edState = 'ok';
          edVal = 'Presente';
        } else if (state.editorial?.status === 'warn') {
          edState = 'warn';
          edVal = 'Incompleto';
        } else if (state.editorial?.status === 'danger') {
          edState = 'err';
          edVal = 'Ausente';
        }
        return createChipHtml({
          name: 'E-E-A-T',
          value: edVal,
          state: edState,
          minWidthClass: 'chip-val-editorial',
          tab: 'tab-editorial',
          card: 'card-editorial',
          title: state.editorial?.isContentPage ? `Editorial & E-E-A-T: ${state.editorial?.summary}` : 'Editorial & E-E-A-T: Página não-editorial'
        });
      }
      case 'tags': {
        if (cfg.tags === false) return '';
        const q = (state.tagsAnalysis && state.tagsAnalysis.summary)
          ? {
              count: state.tagsAnalysis.summary.tagsCount || 0,
              hasIssue: (state.tagsAnalysis.summary.issuesCount || 0) > 0 || Boolean(state.tagsAnalysis.summary.gaHasFalseConsent),
              hasMarketing: (state.tagsAnalysis.cookies || []).some(c => c.category === 'Marketing')
            }
          : quickScanTags();
        let tState = 'ok';
        let tVal = `${q.count} tag${q.count > 1 ? 's' : ''}`;
        if (q.hasIssue) {
          tState = 'err';
          tVal = `${q.count} (LGPD)`;
        } else if (q.count === 0) {
          tState = 'not_detected';
          tVal = '0 tags';
        }
        return createChipHtml({
          name: 'Tags/LGPD',
          value: tVal,
          state: tState,
          minWidthClass: 'chip-val-tags',
          tab: 'tab-tags',
          card: 'card-tags',
          title: `Tags & Consentimento: ${q.count} tag(s) detectada(s). ${q.hasIssue ? 'Atenção: disparos antes do consentimento detectados!' : 'Nenhuma infração detectada.'}`
        });
      }
      case 'htmlSize': {
        if (!cfg.htmlSize) return '';
        let hState = 'ok';
        if (state.htmlBytes >= 250 * 1024) hState = 'err';
        else if (state.htmlBytes >= 100 * 1024) hState = 'warn';
        return createChipHtml({
          name: 'HTML',
          value: state.htmlFormatted || '0 KB',
          state: hState,
          minWidthClass: 'chip-val-html',
          tab: 'tab-assets',
          card: 'card-assets-html',
          title: `Tamanho do HTML: ${state.htmlFormatted}`
        });
      }
      case 'heavyAssets': {
        if (!cfg.heavyAssets) return '';
        const hvState = state.totalHeavyCount === 0 ? 'ok' : 'warn';
        return createChipHtml({
          name: 'Assets >L',
          value: String(state.totalHeavyCount),
          state: hvState,
          minWidthClass: 'chip-val-heavy',
          tab: 'tab-assets',
          card: 'card-assets-heavy',
          title: `Assets pesados (>100k img/font, >250k css, >850k js): ${state.totalHeavyCount}`
        });
      }
      case 'variants': {
        if (!cfg.variants) return '';
        let vState = 'ok';
        const vVal = state.variantsLoading ? 'Verificando' : `${state.variants.length} checked`;
        if (state.variantsLoading) vState = 'loading';
        return createChipHtml({
          name: 'Variantes',
          value: vVal,
          state: vState,
          minWidthClass: 'chip-val-variants',
          tab: 'tab-variants',
          card: 'card-variants',
          title: 'Variantes de URL (www, https, barra, case)'
        });
      }
      default:
        return '';
    }
  }

  function renderPrimaryChipsHtml() {
    const cfg = currentSettings.chips || {};
    const keys = Boolean(currentSettings.isBarUnfolded)
      ? ['status', 'ssl', 'title', 'desc', 'canonical']
      : ['status', 'ssl', 'doctype', 'lang', 'contentType', 'social', 'vitalsCompact', 'title'];
    return keys.map(k => renderHudChipByKey(k, cfg)).join('');
  }

  function renderSecondaryChipsHtml() {
    const cfg = currentSettings.chips || {};
    const keys = [
      'vitalsFull', 'doctype', 'lang', 'contentType', 'social',
      'robots', 'robotsTxt', 'sitemap', 'headings', 'schema',
      'breadcrumbs', 'editorial', 'tags', 'htmlSize', 'heavyAssets', 'variants'
    ];
    return keys.map(k => renderHudChipByKey(k, cfg)).join('');
  }

  function renderChipsHtml() {
    return renderPrimaryChipsHtml() + renderSecondaryChipsHtml();
  }

  let cachedGoogleAlertsModule = null;
  let lastGoogleAlertsRenderKey = '';

  function renderGoogleAlertsInBar() {
    const alertsSlot = shadowRoot && shadowRoot.getElementById('hud-alerts-slot');
    if (!alertsSlot) return;

    const inc = state.googleAlerts.incidentState;
    const feed = state.googleAlerts.feedState;
    const hasIncident = Boolean(inc?.hasUpdate);
    const hasFeed = Boolean(feed?.hasArticle);

    if (!hasIncident && !hasFeed) {
      if (alertsSlot.childElementCount > 0) alertsSlot.innerHTML = '';
      lastGoogleAlertsRenderKey = '';
      return;
    }

    const renderKey = JSON.stringify([
      hasIncident, inc?.latestId || inc?.title || '', Boolean(inc?.unread),
      hasFeed, feed?.latestUrl || feed?.title || '', Boolean(feed?.unread)
    ]);

    if (alertsSlot.childElementCount > 0 && lastGoogleAlertsRenderKey === renderKey) {
      return;
    }

    const applyAlertsEl = (module) => {
      const freshSlot = shadowRoot && shadowRoot.getElementById('hud-alerts-slot');
      if (!freshSlot || !module) return;
      const alertsEl = module.createGoogleAlerts(state.googleAlerts, () => {
        lastGoogleAlertsRenderKey = '';
        fetchGoogleAlertsState();
      });
      if (alertsEl) {
        freshSlot.replaceChildren(alertsEl);
        lastGoogleAlertsRenderKey = renderKey;
      }
    };

    if (cachedGoogleAlertsModule) {
      applyAlertsEl(cachedGoogleAlertsModule);
      return;
    }

    const alertsUrl = getModuleUrl('google-alerts.js');
    if (!alertsUrl) return;
    try {
      import(alertsUrl)
        .then((module) => {
          cachedGoogleAlertsModule = module;
          applyAlertsEl(module);
        })
        .catch(() => {});
    } catch (_) {}
  }

  const cardHelpOpenMap = {};

  function loadCardHelpPreferences() {
    try {
      chrome.storage.local.get(null, (allKeys) => {
        if (allKeys) {
          Object.keys(allKeys).forEach(k => {
            if (k.startsWith('maciota.help.')) {
              const cardId = k.replace('maciota.help.', '');
              cardHelpOpenMap[cardId] = Boolean(allKeys[k]);
            }
          });
        }
      });
    } catch (_) {}
  }

  function toggleCardHelp(cardId, buttonEl) {
    const current = Boolean(cardHelpOpenMap[cardId]);
    const next = !current;
    cardHelpOpenMap[cardId] = next;
    try {
      chrome.storage.local.set({ [`maciota.help.${cardId}`]: next });
    } catch (_) {}

    const helpContent = shadowRoot ? shadowRoot.getElementById(`help-${cardId}`) : null;
    if (helpContent) {
      helpContent.style.display = next ? 'block' : 'none';
    }
    if (buttonEl) {
      buttonEl.setAttribute('aria-expanded', next ? 'true' : 'false');
      const icon = buttonEl.querySelector('.why-matters-icon');
      if (icon) icon.textContent = next ? '▾' : '▸';
    }
  }

  function saveCsvSeparator(delim) {
    currentSettings.csvDelimiter = delim;
    try {
      const storageArea = chrome.storage.sync || chrome.storage.local;
      storageArea.set({ 'maciota.csvSeparator': delim });
    } catch (_) {}
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.delim-pill').forEach(pill => {
        const isActive = pill.dataset.delim === delim;
        pill.classList.toggle('is-active', isActive);
        pill.setAttribute('aria-checked', isActive ? 'true' : 'false');
      });
    }
  }

  function getAllFindingsList() {
    const list = [];
    if (!state) return list;
    const isEn = getActiveLanguage() === 'en';

    if (state.status >= 400) {
      list.push({
        id: 'card-meta-status',
        tabId: 'tab-meta',
        name: 'Status HTTP',
        category: 'Status HTTP',
        severity: 'err',
        value: `${state.status} ${state.statusText || 'Erro'}`,
        verdictText: 'Servidor respondeu com código de erro HTTP.'
      });
    }
    if (state.hasRedirect) {
      list.push({
        id: 'card-meta-status',
        tabId: 'tab-meta',
        name: 'Redirecionamento HTTP',
        category: 'Status HTTP',
        severity: 'warn',
        value: `${state.redirectCount || 1} redirect(s)`,
        verdictText: `Redirecionamento detectado (${state.redirectDuration || 0}ms acumulados).`
      });
    }

    if (state.ssl && !state.ssl.loading) {
      if (!state.ssl.isHttps) {
        list.push({
          id: 'card-meta-ssl',
          tabId: 'tab-meta',
          name: 'Segurança HTTPS',
          category: 'Segurança',
          severity: 'err',
          value: 'Inseguro (HTTP)',
          verdictText: 'Página sem criptografia HTTPS ativa.'
        });
      } else if (!state.ssl.valid) {
        list.push({
          id: 'card-meta-ssl',
          tabId: 'tab-meta',
          name: 'Certificado SSL',
          category: 'Segurança',
          severity: 'err',
          value: 'Certificado Inválido',
          verdictText: 'Certificado SSL expirado ou inválido.'
        });
      } else if (state.ssl.mixedContentCount > 0) {
        list.push({
          id: 'card-meta-ssl',
          tabId: 'tab-meta',
          name: 'Conteúdo Misto SSL',
          category: 'Segurança',
          severity: 'warn',
          value: `${state.ssl.mixedContentCount} item(ns)`,
          verdictText: 'Recursos inseguros carregados via HTTP em página HTTPS.'
        });
      } else if (state.ssl.daysRemaining !== null && state.ssl.daysRemaining !== undefined && state.ssl.daysRemaining < 15) {
        list.push({
          id: 'card-meta-ssl',
          tabId: 'tab-meta',
          name: 'Expiração SSL',
          category: 'Segurança',
          severity: 'warn',
          value: `${state.ssl.daysRemaining} dias restantes`,
          verdictText: 'Certificado SSL expira em menos de 15 dias.'
        });
      }
    }

    if (state.doctype?.status === 'danger') {
      list.push({
        id: 'card-meta-doctype',
        tabId: 'tab-meta',
        name: 'DOCTYPE',
        category: 'Documento',
        severity: 'err',
        value: state.doctype?.label || 'Ausente',
        verdictText: 'DOCTYPE ausente ou inválido (documento em Quirks Mode).'
      });
    } else if (state.doctype?.status === 'warn') {
      list.push({
        id: 'card-meta-doctype',
        tabId: 'tab-meta',
        name: 'DOCTYPE',
        category: 'Documento',
        severity: 'warn',
        value: state.doctype?.label || 'Legado',
        verdictText: 'DOCTYPE legado detectado.'
      });
    }

    if (state.lang?.status === 'danger') {
      const issueText = !state.lang?.hasLang
        ? 'Atributo lang ausente na tag <html>.'
        : (state.lang?.langValidation?.status === 'danger'
            ? `Idioma HTML inválido: ${state.lang.langValidation.issue}`
            : `${state.lang?.invalidHreflangs?.length || 1} tag(s) hreflang com código ISO inválido.`);
      list.push({
        id: 'card-meta-lang',
        tabId: 'tab-meta',
        name: 'Atributo Lang & Hreflang',
        category: 'Documento',
        severity: 'err',
        value: state.lang?.hasLang ? state.lang.code : 'Ausente',
        verdictText: issueText
      });
    } else if (state.lang?.status === 'warn') {
      const warnText = state.lang?.langValidation?.status === 'warn'
        ? state.lang.langValidation.issue
        : `${state.lang?.nonCanonicalHreflangs?.length || 1} tag(s) hreflang fora do padrão canônico ISO/BCP 47 (ex: pt-BR).`;
      list.push({
        id: 'card-meta-lang',
        tabId: 'tab-meta',
        name: 'Atributo Lang & Hreflang',
        category: 'Documento',
        severity: 'warn',
        value: state.lang?.label || 'Não canônico',
        verdictText: warnText
      });
    }

    if (state.contentType?.status === 'danger') {
      list.push({
        id: 'card-meta-charset',
        tabId: 'tab-meta',
        name: 'Charset / Content-Type',
        category: 'Documento',
        severity: 'err',
        value: 'Ausente',
        verdictText: 'Declaração de charset UTF-8 ausente no cabeçalho.'
      });
    } else if (state.contentType?.status === 'warn') {
      list.push({
        id: 'card-meta-charset',
        tabId: 'tab-meta',
        name: 'Charset / Content-Type',
        category: 'Documento',
        severity: 'warn',
        value: state.contentType?.label || 'Não-UTF-8',
        verdictText: 'Charset diferente de UTF-8.'
      });
    }

    if (state.social?.status === 'danger') {
      list.push({
        id: 'card-meta-social',
        tabId: 'tab-meta',
        name: 'Social Cards (OG / Twitter)',
        category: 'Metatags',
        severity: 'err',
        value: 'Ausente',
        verdictText: 'Tags Open Graph e Twitter Cards totalmente ausentes.'
      });
    } else if (state.social?.status === 'warn') {
      list.push({
        id: 'card-meta-social',
        tabId: 'tab-meta',
        name: 'Social Cards (OG / Twitter)',
        category: 'Metatags',
        severity: 'warn',
        value: 'Incompleto',
        verdictText: 'Metatags sociais incompletas (falta imagem ou título).'
      });
    }

    if (state.vitals) {
      if (state.vitals.ttfb !== null && state.vitals.ttfb !== undefined) {
        if (state.vitals.ttfb >= 1800) {
          list.push({
            id: 'card-vitals-ttfb',
            tabId: 'tab-vitals',
            name: 'TTFB (Time to First Byte)',
            category: 'Performance',
            severity: 'err',
            value: `${Math.round(state.vitals.ttfb)}ms`,
            verdictText: 'TTFB crítico (tempo de resposta do servidor acima de 1,8s).'
          });
        } else if (state.vitals.ttfb >= 800) {
          list.push({
            id: 'card-vitals-ttfb',
            tabId: 'tab-vitals',
            name: 'TTFB (Time to First Byte)',
            category: 'Performance',
            severity: 'warn',
            value: `${Math.round(state.vitals.ttfb)}ms`,
            verdictText: 'TTFB precisa de melhoria (acima de 800ms).'
          });
        }
      }
      if (state.vitals.fcp !== null && state.vitals.fcp !== undefined) {
        if (state.vitals.fcp >= 3000) {
          list.push({
            id: 'card-vitals-fcp',
            tabId: 'tab-vitals',
            name: 'FCP (First Contentful Paint)',
            category: 'Performance',
            severity: 'err',
            value: `${(state.vitals.fcp / 1000).toFixed(2)}s`,
            verdictText: 'FCP crítico (renderização inicial acima de 3,0s).'
          });
        } else if (state.vitals.fcp >= 1800) {
          list.push({
            id: 'card-vitals-fcp',
            tabId: 'tab-vitals',
            name: 'FCP (First Contentful Paint)',
            category: 'Performance',
            severity: 'warn',
            value: `${(state.vitals.fcp / 1000).toFixed(2)}s`,
            verdictText: 'FCP precisa de melhoria (entre 1,8s e 3,0s).'
          });
        }
      }
      if (state.vitals.lcp !== null && state.vitals.lcp !== undefined) {
        if (state.vitals.lcp >= 4000) {
          list.push({
            id: 'card-vitals-lcp',
            tabId: 'tab-vitals',
            name: 'LCP (Largest Contentful Paint)',
            category: 'Performance',
            severity: 'err',
            value: `${(state.vitals.lcp / 1000).toFixed(2)}s`,
            verdictText: 'LCP crítico acima de 4,0s.'
          });
        } else if (state.vitals.lcp >= 2500) {
          list.push({
            id: 'card-vitals-lcp',
            tabId: 'tab-vitals',
            name: 'LCP (Largest Contentful Paint)',
            category: 'Performance',
            severity: 'warn',
            value: `${(state.vitals.lcp / 1000).toFixed(2)}s`,
            verdictText: 'LCP precisa de melhoria (entre 2,5s e 4,0s).'
          });
        }
      }
      if (state.vitals.cls !== undefined && state.vitals.cls !== null) {
        if (state.vitals.cls >= 0.25) {
          list.push({
            id: 'card-vitals-cls',
            tabId: 'tab-vitals',
            name: 'CLS (Cumulative Layout Shift)',
            category: 'Performance',
            severity: 'err',
            value: state.vitals.cls.toFixed(3),
            verdictText: 'Instabilidade de layout severa (CLS > 0.25).'
          });
        } else if (state.vitals.cls >= 0.1) {
          list.push({
            id: 'card-vitals-cls',
            tabId: 'tab-vitals',
            name: 'CLS (Cumulative Layout Shift)',
            category: 'Performance',
            severity: 'warn',
            value: state.vitals.cls.toFixed(3),
            verdictText: 'Mudanças de layout detectadas (CLS > 0.1).'
          });
        }
      }
      if (state.vitals.inp !== null && state.vitals.inp !== undefined) {
        if (state.vitals.inp > 500) {
          list.push({
            id: 'card-vitals-inp',
            tabId: 'tab-vitals',
            name: 'INP (Interaction to Next Paint)',
            category: 'Performance',
            severity: 'err',
            value: `${Math.round(state.vitals.inp)}ms`,
            verdictText: 'Interatividade lenta (INP acima de 500ms).'
          });
        } else if (state.vitals.inp > 200) {
          list.push({
            id: 'card-vitals-inp',
            tabId: 'tab-vitals',
            name: 'INP (Interaction to Next Paint)',
            category: 'Performance',
            severity: 'warn',
            value: `${Math.round(state.vitals.inp)}ms`,
            verdictText: 'INP precisa de melhoria (entre 200ms e 500ms).'
          });
        }
      }
    }

    if (state.titleStatus === 'danger') {
      list.push({
        id: 'card-meta-title',
        tabId: 'tab-meta',
        name: 'Meta Title',
        category: 'Metatags',
        severity: 'err',
        value: `${state.titleLength || state.titleLen || 0} chars`,
        verdictText: (state.titleLength || state.titleLen || 0) === 0 ? 'Tag <title> ausente ou vazia no documento.' : 'Tag <title> com comprimento inadequado.'
      });
    } else if (state.titleStatus === 'warn') {
      list.push({
        id: 'card-meta-title',
        tabId: 'tab-meta',
        name: 'Meta Title',
        category: 'Metatags',
        severity: 'warn',
        value: `${state.titleLength || state.titleLen || 0} chars`,
        verdictText: (state.titleLength || state.titleLen || 0) < 30 ? 'Título muito curto (abaixo de 30 caracteres).' : 'Título longo (acima de 65 caracteres, pode truncar na SERP).'
      });
    }

    if (state.canonicalStatus === 'danger') {
      list.push({
        id: 'card-meta-canon',
        tabId: 'tab-meta',
        name: 'URL Canônica',
        category: 'Indexação',
        severity: 'err',
        value: 'Ausente',
        verdictText: 'Link canonical ausente no documento.'
      });
    } else if (state.canonicalStatus === 'warn') {
      list.push({
        id: 'card-meta-canon',
        tabId: 'tab-meta',
        name: 'URL Canônica',
        category: 'Indexação',
        severity: 'warn',
        value: 'Diverge',
        verdictText: 'URL canônica declarada diverge da URL atual da página.'
      });
    }

    if (!state.sitemapLoading && state.sitemapResult) {
      if (!state.sitemapResult.listed) {
        list.push({
          id: 'card-sitemap',
          tabId: 'tab-sitemap',
          name: 'Sitemap XML',
          category: 'Sitemap XML',
          severity: 'err',
          value: 'Não listada',
          verdictText: 'URL atual não foi encontrada nos sitemaps detectados.'
        });
      }
    }

    if (state.descriptionStatus === 'danger') {
      list.push({
        id: 'card-meta-desc',
        tabId: 'tab-meta',
        name: 'Meta Description',
        category: 'Metatags',
        severity: 'err',
        value: `${state.descriptionLength || state.descLen || 0} chars`,
        verdictText: 'Meta description ausente ou vazia.'
      });
    } else if (state.descriptionStatus === 'warn') {
      list.push({
        id: 'card-meta-desc',
        tabId: 'tab-meta',
        name: 'Meta Description',
        category: 'Metatags',
        severity: 'warn',
        value: `${state.descriptionLength || state.descLen || 0} chars`,
        verdictText: (state.descriptionLength || state.descLen || 0) < 70 ? 'Descrição muito curta (abaixo de 70 caracteres).' : 'Descrição muito longa (acima de 160 caracteres).'
      });
    }

    if (state.robotsStatus === 'danger') {
      list.push({
        id: 'card-meta-robots',
        tabId: 'tab-meta',
        name: 'Meta Robots',
        category: 'Indexação',
        severity: 'err',
        value: 'noindex',
        verdictText: 'Diretiva noindex ativa bloqueando indexação.'
      });
    } else if (state.robotsStatus === 'warn') {
      list.push({
        id: 'card-meta-robots',
        tabId: 'tab-meta',
        name: 'Meta Robots',
        category: 'Indexação',
        severity: 'warn',
        value: 'Restrito',
        verdictText: 'Diretiva nofollow ou restritiva detectada.'
      });
    }

    if (state.robotsTxt && !state.robotsTxt.loading && state.robotsTxt.isBlocked) {
      list.push({
        id: 'card-meta-robots-txt',
        tabId: 'tab-meta',
        name: 'Robots.txt',
        category: 'Indexação & Rastreamento',
        severity: 'err',
        value: 'Bloqueado',
        verdictText: 'URL bloqueada para robôs de busca no arquivo robots.txt.'
      });
    } else if (state.robotsTxt && !state.robotsTxt.loading && (state.robotsTxt.hasError || state.robotsTxt.redirected || state.robotsTxt.exists === false || (state.robotsTxt.status !== null && state.robotsTxt.status !== undefined && state.robotsTxt.status !== 200))) {
      const rtCode = state.robotsTxt.redirected ? 'Redirecionado (3xx)' : `HTTP ${state.robotsTxt.status || 'Erro'}`;
      list.push({
        id: 'card-meta-robots-txt',
        tabId: 'tab-meta',
        name: 'Robots.txt',
        category: 'Indexação & Rastreamento',
        severity: 'err',
        value: rtCode,
        verdictText: state.robotsTxt.reason || `Arquivo robots.txt retornou ${rtCode} (esperado HTTP 200).`
      });
    }

    // Divergência de indexação: Meta Robots vs X-Robots-Tag
    const isMetaNoIndex = (state.robots || '').toLowerCase().includes('noindex');
    const xRobots = state.xRobotsTag || state.ssl?.xRobotsTag || '';
    const isHeaderNoIndex = xRobots.toLowerCase().includes('noindex');
    if (!isMetaNoIndex && isHeaderNoIndex) {
      list.push({
        id: 'card-robots-comparison',
        tabId: 'tab-meta',
        name: 'Conflito de Indexação',
        category: 'Indexação',
        severity: 'err',
        value: 'X-Robots NoIndex',
        verdictText: 'Divergência crítica: Meta Robots diz "index", mas cabeçalho HTTP X-Robots-Tag bloqueia indexação.'
      });
    }

    // Domínio sem ccTLD sem fallback x-default
    if (state.lang?.genericMissingXDefault) {
      list.push({
        id: 'card-meta-lang',
        tabId: 'tab-meta',
        name: 'Hreflang x-default',
        category: 'Internacional',
        severity: 'warn',
        value: 'Falta x-default',
        verdictText: 'Domínio sem ccTLD com hreflang declarado, mas sem fallback universal x-default.'
      });
    }

    if (state.h1Status === 'danger') {
      list.push({
        id: 'card-headings-h1',
        tabId: 'tab-headings',
        name: 'Hierarquia H1',
        category: 'Hierarquia',
        severity: 'err',
        value: `${state.h1Count || 0} H1`,
        verdictText: 'Página sem nenhum cabeçalho H1 principal.'
      });
    } else if (state.h1Status === 'warn') {
      list.push({
        id: 'card-headings-h1',
        tabId: 'tab-headings',
        name: 'Hierarquia H1',
        category: 'Hierarquia',
        severity: 'warn',
        value: `${state.h1Count || 0} tags H1`,
        verdictText: 'Múltiplas tags H1 detectadas no documento.'
      });
    }

    if (state.breadcrumbs?.status === 'danger') {
      list.push({
        id: 'card-breadcrumbs',
        tabId: 'tab-breadcrumbs',
        name: 'Breadcrumbs',
        category: 'Breadcrumbs',
        severity: 'err',
        value: 'Ausente',
        verdictText: 'Nenhum breadcrumb visual ou Schema.org detectado na página.'
      });
    } else if (state.breadcrumbs?.status === 'warn') {
      list.push({
        id: 'card-breadcrumbs',
        tabId: 'tab-breadcrumbs',
        name: 'Breadcrumbs',
        category: 'Breadcrumbs',
        severity: 'warn',
        value: 'Ausente / Incompleto',
        verdictText: 'Breadcrumb visual detectado mas sem marcação BreadcrumbList no Schema.org.'
      });
    }

    if (state.editorial?.isContentPage) {
      if (state.editorial?.status === 'danger') {
        list.push({
          id: 'card-editorial',
          tabId: 'tab-editorial',
          name: 'Editorial & E-E-A-T',
          category: 'E-E-A-T',
          severity: 'err',
          value: 'Crítico',
          verdictText: 'Página de conteúdo sem autoria e sem data de publicação detectadas.'
        });
      } else if (state.editorial?.status === 'warn') {
        list.push({
          id: 'card-editorial',
          tabId: 'tab-editorial',
          name: 'Editorial & E-E-A-T',
          category: 'E-E-A-T',
          severity: 'warn',
          value: 'Incompleto',
          verdictText: 'Faltam sinais de autor, biografia ou datas de atualização editorial.'
        });
      }
    }

    if (state.tagsQuick?.hasIssue) {
      list.push({
        id: 'card-tags',
        tabId: 'tab-tags',
        name: isEn ? 'Tags & Privacy' : 'Tags & LGPD',
        category: 'Privacidade',
        severity: 'err',
        value: isEn
          ? `${state.tagsQuick?.count || 1} unauthorized tag(s)`
          : `${state.tagsQuick?.count || 1} tag(s) não autorizada(s)`,
        verdictText: isEn
          ? 'Tracking tags firing before user consent.'
          : 'Disparo de tags de rastreamento antes do consentimento do usuário (LGPD).'
      });
    }

    if (state.htmlBytes >= 250 * 1024) {
      list.push({
        id: 'card-assets-html',
        tabId: 'tab-assets',
        name: isEn ? 'HTML Size' : 'Tamanho do HTML',
        category: 'Assets & Mídia',
        severity: 'err',
        value: `${(state.htmlBytes / 1024).toFixed(1)} KB`,
        verdictText: isEn
          ? 'Excessively heavy HTML document (over 250 KB).'
          : 'Documento HTML excessivamente pesado (acima de 250 KB).'
      });
    } else if (state.htmlBytes >= 100 * 1024) {
      list.push({
        id: 'card-assets-html',
        tabId: 'tab-assets',
        name: isEn ? 'HTML Size' : 'Tamanho do HTML',
        category: 'Assets & Mídia',
        severity: 'warn',
        value: `${(state.htmlBytes / 1024).toFixed(1)} KB`,
        verdictText: 'Documento HTML pesado (acima de 100 KB, considere otimizar o DOM).'
      });
    }

    if (state.totalHeavyCount > 0) {
      list.push({
        id: 'card-assets-heavy',
        tabId: 'tab-assets',
        name: 'Assets Pesados',
        category: 'Assets & Mídia',
        severity: 'warn',
        value: `${state.totalHeavyCount} recurso(s)`,
        verdictText: 'Recursos acima do limite de tamanho detectados.'
      });
    }

    if (state.diffAnalysis?.hasChanges) {
      list.push({
        id: 'tab-diff',
        tabId: 'tab-diff',
        name: 'Mudanças On-Page',
        category: 'Histórico & Diff',
        severity: 'warn',
        value: `${state.diffAnalysis.totalChanges} alteração(ões)`,
        verdictText: `Detectadas alterações nos elementos on-page desde a visita em ${state.diffAnalysis.lastVisit}.`
      });
    }

    return list;
  }
  function getFindingFixHint(f) {
    if (f && f.howToFix) return f.howToFix;
    const isEn = getActiveLanguage() === 'en';
    const mapPt = {
      'card-meta-status': 'Corrija erros 4xx/5xx na origem e elimine cadeias de redirecionamento 30x até o destino final.',
      'card-meta-ssl': 'Ative HTTPS válido (TLS atualizado) e substitua URLs http:// mistas por https://.',
      'card-meta-doctype': 'Adicione <!DOCTYPE html> na primeira linha do documento HTML.',
      'card-meta-lang': 'Declare lang válido em <html> (ex.: pt-BR) e valide códigos ISO/BCP 47 + x-default no hreflang.',
      'card-meta-charset': 'Inclua <meta charset="UTF-8"> no início do <head> e Content-Type HTTP compatível.',
      'card-meta-social': 'Adicione og:title, og:description, og:image e twitter:card completos no <head>.',
      'card-vitals-ttfb': 'Otimize cache de borda (CDN), tempo de resposta do servidor e elimine redirecionamentos iniciais.',
      'card-vitals-fcp': 'Reduza CSS/JS que bloqueiam a renderização inicial e priorize fontes/estilos críticos.',
      'card-vitals-lcp': 'Aplique fetchpriority="high" ou preload no elemento LCP e otimize imagem/servidor.',
      'card-vitals-cls': 'Reserve dimensões explícitas (width/height ou aspect-ratio) para imagens, anúncios e embeds.',
      'card-vitals-inp': 'Divida tarefas JavaScript longas (>50ms) e reduza trabalho na thread principal após interações.',
      'card-meta-title': 'Mantenha <title> único e descritivo entre ~30 e 60 caracteres com palavra-chave principal.',
      'card-meta-canon': 'Adicione <link rel="canonical"> absoluto apontando para a URL indexável preferida.',
      'card-sitemap': 'Inclua esta URL canônica no sitemap.xml (ou corrija status/indexação se não dever ser indexada).',
      'card-meta-desc': 'Escreva uma meta description clara de 70 a 155 caracteres orientada à intenção de busca.',
      'card-meta-robots': 'Remova "noindex"/"nofollow" se esta página precisar ser indexada e rastreada.',
      'card-meta-robots-txt': 'Libere o caminho desejado em /robots.txt para o Googlebot se a página for pública.',
      'card-robots-comparison': 'Alinhe cabeçalho HTTP X-Robots-Tag com a meta robots para eliminar bloqueio conflitante.',
      'card-headings-h1': 'Use exatamente uma tag <h1> visível e descritiva representando o tema principal da página.',
      'card-breadcrumbs': 'Implemente trilha visual consistente combinada com marcação Schema.org BreadcrumbList.',
      'card-editorial': 'Exiba autor visível, link/bio, datas de publicação/atualização e schema Article.',
      'card-tags': 'Bloqueie disparo de scripts de marketing/analytics até o aceite explícito no banner de consentimento.',
      'card-assets-html': 'Reduza tamanho do DOM, remova payloads/inline scripts excessivos e ative compressão Brotli/Gzip.',
      'card-assets-heavy': 'Comprima mídias (WebP/AVIF), faça code-splitting em bundles JS e adie recursos não críticos.',
      'tab-diff': 'Compare na aba Histórico & Diff os elementos alterados para validar mudanças intencionais.'
    };
    const mapEn = {
      'card-meta-status': 'Fix 4xx/5xx responses at the origin and collapse multi-hop 30x redirect chains.',
      'card-meta-ssl': 'Serve valid HTTPS/TLS and upgrade any mixed http:// subresources to https://.',
      'card-meta-doctype': 'Add <!DOCTYPE html> on the very first line of the HTML document.',
      'card-meta-lang': 'Set a valid <html lang> (e.g., en-US) and fix ISO/BCP 47 hreflang codes plus x-default.',
      'card-meta-charset': 'Add <meta charset="UTF-8"> at the top of <head> matching the HTTP Content-Type header.',
      'card-meta-social': 'Provide complete og:title, og:description, og:image, and twitter:card tags in <head>.',
      'card-vitals-ttfb': 'Improve origin caching/CDN edge delivery and remove initial redirect overhead.',
      'card-vitals-fcp': 'Eliminate render-blocking CSS/JS and inline or preload critical above-the-fold styles.',
      'card-vitals-lcp': 'Prioritize the LCP resource with fetchpriority="high" or preload and optimize image delivery.',
      'card-vitals-cls': 'Reserve explicit width/height or aspect-ratio slots for images, embeds, and banners.',
      'card-vitals-inp': 'Break up long JavaScript tasks (>50ms) and defer heavy work after user input.',
      'card-meta-title': 'Keep a unique, descriptive <title> around 30–60 characters.',
      'card-meta-canon': 'Declare an absolute <link rel="canonical"> URL pointing to the preferred indexable URL.',
      'card-sitemap': 'Add this canonical URL to sitemap.xml or confirm it should be excluded.',
      'card-meta-desc': 'Write a concise 70–155 character meta description aligned with user intent.',
      'card-meta-robots': 'Remove restrictive noindex/nofollow directives if this page should rank.',
      'card-meta-robots-txt': 'Allow this path in /robots.txt for Googlebot if it is intended for indexing.',
      'card-robots-comparison': 'Align the HTTP X-Robots-Tag header with HTML meta robots to resolve the conflict.',
      'card-headings-h1': 'Provide one clear, visible <h1> matching the page main topic.',
      'card-breadcrumbs': 'Add a visible breadcrumb trail paired with Schema.org BreadcrumbList.',
      'card-editorial': 'Display visible author info, publish/update dates, and Article structured data.',
      'card-tags': 'Hold non-essential analytics/marketing tags until explicit user consent is granted.',
      'card-assets-html': 'Trim DOM size, externalize large inline payloads, and ensure Brotli/Gzip compression.',
      'card-assets-heavy': 'Compress heavy assets (WebP/AVIF), split large JS bundles, and defer non-critical files.',
      'tab-diff': 'Review changed on-page elements in the History & Diff tab to verify intentional updates.'
    };
    return (isEn ? mapEn : mapPt)[f.id] || '';
  }

  function renderFindingsTabHtml() {
    const findings = getAllFindingsList();
    if (!findings || findings.length === 0) {
      return `
        <div class="audit-card" style="text-align:center; padding:var(--sp-5);">
          <div style="font-size:32px; margin-bottom:var(--sp-2);" aria-hidden="true">✓</div>
          <h3 class="card-title" style="margin-bottom:var(--sp-2);">${t('zero_findings_title')}</h3>
          <p class="card-verdict-text" style="color:var(--text-2);">${t('zero_findings_desc')}</p>
        </div>
      `;
    }

    const errs = findings.filter(f => f.severity === 'err');
    const warns = findings.filter(f => f.severity === 'warn');
    const sorted = [...errs, ...warns];
    const errWord = errs.length === 1 ? t('error') : t('errors');
    const warnWord = warns.length === 1 ? t('warning') : t('warnings');

    return `
      <div style="margin-bottom:var(--sp-3); display:flex; justify-content:space-between; align-items:center;">
        <h2 style="font-size:var(--fs-h1); font-weight:var(--fw-strong); color:var(--text);">${t('findings_title')}</h2>
        <span style="font-size:var(--fs-small); color:var(--text-2);">
          ${errs.length} ${errWord} · ${warns.length} ${warnWord}
        </span>
      </div>
      <div class="findings-list" style="display:flex; flex-direction:column; gap:var(--sp-2);">
        ${sorted.map(f => {
          const fixHint = getFindingFixHint(f);
          return `
          <div class="audit-card" style="border-left: 4px solid ${f.severity === 'err' ? 'var(--err)' : 'var(--warn)'};">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:var(--sp-2);">
              <div style="display:flex; align-items:center; gap:var(--sp-2); flex-wrap:wrap;">
                <span class="finding-badge ${f.severity === 'err' ? 'badge-err' : 'badge-warn'}">
                  ${f.severity === 'err' ? t('badge_err') : t('badge_warn')}
                </span>
                <strong style="font-size:var(--fs-body); color:var(--text);">${escapeHtml(f.name)}</strong>
                <span style="font-size:var(--fs-small); color:var(--text-2);">(${escapeHtml(f.value)})</span>
              </div>
              <button type="button" class="action-btn action-btn-primary finding-jump-btn" data-target-tab="${escapeHtml(f.tabId)}" data-target-card="${escapeHtml(f.id)}" style="font-size:var(--fs-small); min-height:var(--target-secondary); padding:var(--sp-1) var(--sp-2);">
                ${t('view_card')}
              </button>
            </div>
            <div class="card-verdict-text" style="margin-top:var(--sp-1); color:var(--text-2);">
              ${escapeHtml(f.verdictText)}
            </div>
            ${fixHint ? `
              <div class="finding-fix-hint">
                <strong>${t('how_to_fix')}</strong> ${escapeHtml(fixHint)}
              </div>
            ` : ''}
          </div>
        `;
        }).join('')}
      </div>
    `;
  }

  function getSectionCounterHtml(sectionKey) {
    const findings = getAllFindingsList();
    let secFindings = [];
    switch (sectionKey) {
      case 'findings':
        secFindings = findings;
        break;
      case 'meta':
        secFindings = findings.filter(f => ['Status HTTP', 'Segurança', 'Documento', 'Metatags', 'Indexação', 'Rastreamento', 'Indexação & Rastreamento', 'Internacional'].includes(f.category));
        break;
      case 'headings':
        secFindings = findings.filter(f => f.category === 'Hierarquia');
        break;
      case 'links':
        secFindings = findings.filter(f => f.category === 'Links Semânticos');
        break;
      case 'editorial':
        secFindings = findings.filter(f => f.category === 'E-E-A-T');
        break;
      case 'breadcrumbs':
        secFindings = findings.filter(f => f.category === 'Breadcrumbs');
        break;
      case 'schemas':
        secFindings = findings.filter(f => f.category === 'Schema');
        break;
      case 'sitemap':
        secFindings = findings.filter(f => f.category === 'Sitemap XML');
        break;
      case 'variants':
        secFindings = findings.filter(f => f.category === 'Variantes de URL');
        break;
      case 'vitals':
        secFindings = findings.filter(f => f.category === 'Performance');
        break;
      case 'assets':
        secFindings = findings.filter(f => ['Assets', 'Assets & Mídia'].includes(f.category));
        break;
      case 'tags':
        secFindings = findings.filter(f => f.category === 'Privacidade');
        break;
      case 'tech':
        secFindings = findings.filter(f => f.category === 'Tecnologias');
        break;
      case 'diff':
        secFindings = findings.filter(f => f.category === 'Histórico & Diff');
        break;
    }

    const errs = secFindings.filter(f => f.severity === 'err').length;
    const warns = secFindings.filter(f => f.severity === 'warn').length;

    if (errs === 0 && warns === 0) return '';
    const parts = [];
    const errWord = errs === 1 ? t('error') : t('errors');
    const warnWord = warns === 1 ? t('warning') : t('warnings');
    if (errs > 0) parts.push(`<span class="nav-count-err">${errs} ${errWord}</span>`);
    if (warns > 0) parts.push(`<span class="nav-count-warn">${warns} ${warnWord}</span>`);
    return parts.join(' · ');
  }

  function buildCardHtml({ id, title, verdictLabel, verdictClass, verdictText, evidenceHtml, explanationHtml }) {
    const isOpen = Boolean(cardHelpOpenMap[id]);
    let badgeColor = 'var(--text-2)';
    let badgeBorder = 'var(--border)';
    let badgeIcon = '';
    if (verdictClass === 'err' || verdictClass === 'danger') {
      badgeColor = 'var(--err)';
      badgeBorder = 'var(--err)';
      badgeIcon = '✕ ';
    } else if (verdictClass === 'warn') {
      badgeColor = 'var(--warn)';
      badgeBorder = 'var(--warn)';
      badgeIcon = '! ';
    } else if (verdictClass === 'not_detected' || verdictClass === 'not_verified') {
      badgeColor = 'var(--neutral)';
      badgeBorder = 'var(--neutral)';
      badgeIcon = verdictClass === 'not_detected' ? '? ' : '○ ';
    }

    return `
      <div class="audit-card" id="${escapeHtml(id)}">
        <!-- 1. Título (caixa de frase, --fs-h2) -->
        <h3 class="card-title">${escapeHtml(title)}</h3>

        <!-- 2. Veredito -->
        <div class="card-verdict">
          <span class="card-verdict-badge" style="color:${badgeColor}; border-color:${badgeBorder};">${badgeIcon}${escapeHtml(verdictLabel)}</span>
          <span class="card-verdict-text">${escapeHtml(verdictText)}</span>
        </div>

        <!-- 3. Evidência -->
        <div class="card-evidence">
          ${evidenceHtml}
        </div>

        <!-- 4. Explicação (recolhida por padrão) -->
        ${explanationHtml ? `
          <div class="card-explanation-wrap">
            <button type="button" class="why-matters-btn" data-card-id="${escapeHtml(id)}" aria-expanded="${isOpen ? 'true' : 'false'}" aria-controls="help-${escapeHtml(id)}">
              <span class="why-matters-icon">${isOpen ? '▾' : '▸'}</span>
              <span>${t('why_matters')}</span>
            </button>
            <div class="card-explanation-content" id="help-${escapeHtml(id)}" style="display:${isOpen ? 'block' : 'none'};">
              ${explanationHtml}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

function getModalSkeletonHtml() {
    const csvDelim = currentSettings.csvDelimiter || ',';
    const findingsBadge = getSectionCounterHtml('findings');

    return `
      <div class="seo-modal" id="seo-audit-modal">
        <!-- Cabeçalho -->
        <div class="modal-header">
          <div class="modal-title-wrap">
            <span class="hud-radar-dot" aria-hidden="true"></span>
            <div>
              <div class="modal-title">
                <span>Maciota Technical SEO</span>
                <a href="https://www.linkedin.com/in/joseseoayres/" target="_blank" rel="noopener" style="color:var(--text-2); text-decoration:underline; text-underline-offset:2px; font-size:14px; margin-left:8px; font-weight:600;" title="LinkedIn">By José SEO Ayres ↗</a>
                <a href="https://buymeacoffee.com/joseayres" target="_blank" rel="noopener noreferrer" style="color:var(--warn); text-decoration:none; font-size:14px; margin-left:12px; font-weight:700;" title="${t('coffee_title')}"><span aria-hidden="true">☕</span> ${t('buy_coffee').replace(/^☕\s*/, '')}</a>
              </div>
              <div class="modal-subtitle" id="modal-url-subtitle">${escapeHtml(window.location.href)}</div>
            </div>
          </div>
          <div class="modal-header-actions" style="display:flex; align-items:center; gap:8px;">
            <div class="theme-switch-wrap" title="Tema da extensão (salvo em maciota.theme)">
              <label for="maciota-theme-select" style="font-size:14px; color:var(--text-2); margin-right:4px;">${t('theme_label')}:</label>
              <select id="maciota-theme-select" class="theme-select" aria-label="Selecione o tema visual">
                <option value="system" ${activeThemeSetting === 'system' ? 'selected' : ''}>${t('theme_system')}</option>
                <option value="light" ${activeThemeSetting === 'light' ? 'selected' : ''}>${t('theme_light')}</option>
                <option value="dark" ${activeThemeSetting === 'dark' ? 'selected' : ''}>${t('theme_dark')}</option>
              </select>
            </div>
            <div class="theme-switch-wrap" title="Idioma / Language">
              <label for="maciota-modal-lang-select" style="font-size:14px; color:var(--text-2); margin-left:6px; margin-right:4px; display:inline-flex; align-items:center;">${rxIcon('globe')}</label>
              <select id="maciota-modal-lang-select" class="theme-select" aria-label="Idioma / Language">
                <option value="auto" ${currentSettings.language === 'auto' || !currentSettings.language ? 'selected' : ''}>Auto (${getActiveLanguage() === 'pt-BR' ? 'PT' : 'EN'})</option>
                <option value="en" ${currentSettings.language === 'en' ? 'selected' : ''}>EN</option>
                <option value="pt-BR" ${currentSettings.language === 'pt-BR' ? 'selected' : ''}>PT-BR</option>
              </select>
            </div>
            <button type="button" class="modal-close-btn" id="modal-close-btn" title="Fechar (Esc)" aria-label="Fechar painel de detalhes">${rxIcon('cross2')}</button>
          </div>
        </div>

        <!-- Barra de Ações de Exportação -->
        <div class="modal-action-bar">
          <div class="action-buttons-group" style="display:flex; align-items:center; gap:8px;">
            <!-- Copiar para Excel (Ação Primária >= 44x44px) -->
            <button type="button" class="action-btn action-btn-primary" id="btn-export-excel" title="Copiar dados da aba ativa formatados para Excel ou Google Sheets (Ctrl+V)">
              ${rxIcon('clipboard')} ${t('copy_excel')}
            </button>

            <!-- Menu Exportar (Ação Secundária >= 32x32px) -->
            <div class="export-dropdown-wrap" id="export-dropdown-wrap">
              <button type="button" class="action-btn action-btn-secondary" id="btn-export-menu" aria-haspopup="true" aria-expanded="false" title="Opções de download e exportação">
                ${rxIcon('download')} ${t('export')} ${rxIcon('chevronDown')}
              </button>
              <div class="export-dropdown-menu" id="menu-export-dropdown" role="menu">
                <button type="button" class="export-menu-item" id="btn-export-csv" role="menuitem">
                  ${rxIcon('table')} ${t('download_csv')}
                </button>
                <button type="button" class="export-menu-item" id="btn-export-md" role="menuitem">
                  ${rxIcon('fileText')} ${t('download_md')}
                </button>
                <button type="button" class="export-menu-item" id="btn-export-pdf" role="menuitem">
                  ${rxIcon('printer')} ${t('print_pdf')}
                </button>
                <div class="export-menu-divider"></div>
                <div class="export-delim-group">
                  <label style="font-size:14px; color:var(--text-2); margin-bottom:4px; display:block;">${t('csv_separator')}:</label>
                  <div class="delim-pills-group" role="radiogroup" aria-label="Separador CSV">
                    <button type="button" class="delim-pill ${csvDelim !== ';' ? 'is-active' : ''}" data-delim="," role="radio" aria-checked="${csvDelim !== ';'}">${getActiveLanguage() === 'en' ? 'Comma (,)' : 'Vírgula (,)'}</button>
                    <button type="button" class="delim-pill ${csvDelim === ';' ? 'is-active' : ''}" data-delim=";" role="radio" aria-checked="${csvDelim === ';'}">${getActiveLanguage() === 'en' ? 'Semicolon (;)' : 'Ponto e vírgula (;)'}</button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Atalho Wayback Machine (Archive.org) -->
            <a class="action-btn action-btn-secondary" style="text-decoration:none; display:inline-flex; align-items:center; gap:6px;" href="https://web.archive.org/web/*/${encodeURIComponent(window.location.href)}" target="_blank" rel="noopener" title="Consultar histórico desta URL no Wayback Machine (Archive.org)">
              ⏳ Wayback Machine ↗
            </a>
          </div>

          <div class="modal-shortcut-hint">
            <span style="font-size:14px; color:var(--text-2);">${t('shortcut_hint')}</span>
          </div>
        </div>

        <!-- Layout do Corpo: Navegação Vertical + Conteúdo -->
        <div class="modal-body-layout">
          <nav class="modal-nav-sidebar" role="tablist" aria-orientation="vertical" aria-label="Navegação do painel">
            <!-- Achados / Findings -->
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-findings' ? 'active' : ''}" data-tab="tab-findings" role="tab" aria-selected="${activeModalTabId === 'tab-findings'}">
              <span class="nav-item-title">${t('nav_findings')}</span>
              <span class="nav-item-counter" id="nav-count-findings">${findingsBadge}</span>
            </button>

            <!-- Divisor Conteúdo / Content -->
            <div class="modal-nav-divider">${t('nav_group_content')}</div>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-meta' ? 'active' : ''}" data-tab="tab-meta" role="tab" aria-selected="${activeModalTabId === 'tab-meta'}">
              <span class="nav-item-title">${t('nav_meta')}</span>
              <span class="nav-item-counter" id="nav-count-meta">${getSectionCounterHtml('meta')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-headings' ? 'active' : ''}" data-tab="tab-headings" role="tab" aria-selected="${activeModalTabId === 'tab-headings'}">
              <span class="nav-item-title">${t('nav_headings')}</span>
              <span class="nav-item-counter" id="nav-count-headings">${getSectionCounterHtml('headings')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-links' ? 'active' : ''}" data-tab="tab-links" role="tab" aria-selected="${activeModalTabId === 'tab-links'}">
              <span class="nav-item-title">${t('nav_links')}</span>
              <span class="nav-item-counter" id="nav-count-links">${getSectionCounterHtml('links')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-editorial' ? 'active' : ''}" data-tab="tab-editorial" role="tab" aria-selected="${activeModalTabId === 'tab-editorial'}">
              <span class="nav-item-title">${t('nav_editorial')}</span>
              <span class="nav-item-counter" id="nav-count-editorial">${getSectionCounterHtml('editorial')}</span>
            </button>

            <!-- Divisor Estrutura / Structure -->
            <div class="modal-nav-divider">${t('nav_group_structure')}</div>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-breadcrumbs' ? 'active' : ''}" data-tab="tab-breadcrumbs" role="tab" aria-selected="${activeModalTabId === 'tab-breadcrumbs'}">
              <span class="nav-item-title">${t('nav_breadcrumbs')}</span>
              <span class="nav-item-counter" id="nav-count-breadcrumbs">${getSectionCounterHtml('breadcrumbs')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-schemas' ? 'active' : ''}" data-tab="tab-schemas" role="tab" aria-selected="${activeModalTabId === 'tab-schemas'}">
              <span class="nav-item-title">${t('nav_schemas')}</span>
              <span class="nav-item-counter" id="nav-count-schemas">${getSectionCounterHtml('schemas')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-sitemap' ? 'active' : ''}" data-tab="tab-sitemap" role="tab" aria-selected="${activeModalTabId === 'tab-sitemap'}">
              <span class="nav-item-title">${t('nav_sitemap')}</span>
              <span class="nav-item-counter" id="nav-count-sitemap">${getSectionCounterHtml('sitemap')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-variants' ? 'active' : ''}" data-tab="tab-variants" role="tab" aria-selected="${activeModalTabId === 'tab-variants'}">
              <span class="nav-item-title">${t('nav_variants')}</span>
              <span class="nav-item-counter" id="nav-count-variants">${getSectionCounterHtml('variants')}</span>
            </button>

            <!-- Divisor Performance -->
            <div class="modal-nav-divider">${t('nav_group_perf')}</div>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-vitals' ? 'active' : ''}" data-tab="tab-vitals" role="tab" aria-selected="${activeModalTabId === 'tab-vitals'}">
              <span class="nav-item-title">${t('nav_vitals')}</span>
              <span class="nav-item-counter" id="nav-count-vitals">${getSectionCounterHtml('vitals')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-assets' ? 'active' : ''}" data-tab="tab-assets" role="tab" aria-selected="${activeModalTabId === 'tab-assets'}">
              <span class="nav-item-title">${t('nav_assets')}</span>
              <span class="nav-item-counter" id="nav-count-assets">${getSectionCounterHtml('assets')}</span>
            </button>

            <!-- Divisor Outras / Other -->
            <div class="modal-nav-divider">${t('nav_group_other')}</div>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-tags' ? 'active' : ''}" data-tab="tab-tags" role="tab" aria-selected="${activeModalTabId === 'tab-tags'}">
              <span class="nav-item-title">${t('nav_tags')}</span>
              <span class="nav-item-counter" id="nav-count-tags">${getSectionCounterHtml('tags')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-tech' ? 'active' : ''}" data-tab="tab-tech" role="tab" aria-selected="${activeModalTabId === 'tab-tech'}">
              <span class="nav-item-title">${t('nav_tech')}</span>
              <span class="nav-item-counter" id="nav-count-tech">${getSectionCounterHtml('tech')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-agentic' ? 'active' : ''}" data-tab="tab-agentic" role="tab" aria-selected="${activeModalTabId === 'tab-agentic'}">
              <span class="nav-item-title">${t('nav_agentic')}</span>
              <span class="nav-item-counter" id="nav-count-agentic"></span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-diff' ? 'active' : ''}" data-tab="tab-diff" role="tab" aria-selected="${activeModalTabId === 'tab-diff'}">
              <span class="nav-item-title">${t('nav_diff')}</span>
              <span class="nav-item-counter" id="nav-count-diff">${getSectionCounterHtml('diff')}</span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-pomodoro' ? 'active' : ''}" data-tab="tab-pomodoro" role="tab" aria-selected="${activeModalTabId === 'tab-pomodoro'}">
              <span class="nav-item-title">${t('nav_pomodoro')}</span>
              <span class="nav-item-counter" id="nav-count-pomodoro"></span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-crosstags' ? 'active' : ''}" data-tab="tab-crosstags" role="tab" aria-selected="${activeModalTabId === 'tab-crosstags'}">
              <span class="nav-item-title">${t('nav_crosstags')}</span>
              <span class="nav-item-counter" id="nav-count-crosstags"></span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-scripts' ? 'active' : ''}" data-tab="tab-scripts" role="tab" aria-selected="${activeModalTabId === 'tab-scripts'}">
              <span class="nav-item-title">${t('nav_scripts')}</span>
              <span class="nav-item-counter" id="nav-count-scripts"></span>
            </button>
            <button type="button" class="modal-nav-item ${activeModalTabId === 'tab-settings' ? 'active' : ''}" data-tab="tab-settings" role="tab" aria-selected="${activeModalTabId === 'tab-settings'}">
              <span class="nav-item-title">${t('nav_settings')}</span>
              <span class="nav-item-counter" id="nav-count-settings"></span>
            </button>
          </nav>

          <!-- Área de Conteúdo da Aba Ativa -->
          <main class="modal-content-area" id="modal-content-area"></main>
        </div>
      </div>
    `;
  }

  let lastFocusedElementBeforeModal = null;
  const renderedTabsSet = new Set();

  function updateExportButtons(tabId) {
  }

  function switchModalTab(tabId) {
    if (!shadowRoot) return;
    activeModalTabId = tabId || 'tab-meta';

    shadowRoot.querySelectorAll('.modal-nav-item').forEach((b) => {
      const isActive = b.getAttribute('data-tab') === activeModalTabId;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    shadowRoot.querySelectorAll('.modal-tab').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tab') === activeModalTabId);
    });

    shadowRoot.querySelectorAll('.tab-pane').forEach((p) => {
      const isActive = p.id === activeModalTabId;
      p.classList.toggle('active', isActive);
      if (isActive) {
        if (!renderedTabsSet.has(activeModalTabId)) {
          renderedTabsSet.add(activeModalTabId);
          handleTabSwitch(activeModalTabId, p);
        } else if (activeModalTabId === 'tab-findings') {
          handleTabSwitch('tab-findings', p);
        }
      }
    });

    updateExportButtons(activeModalTabId);
  }

  function setupKeyboardAndFocusListeners() {
    const navSidebar = shadowRoot ? shadowRoot.querySelector('.modal-nav-sidebar') : null;
    if (navSidebar) {
      navSidebar.addEventListener('keydown', (e) => {
        const navItems = Array.from(navSidebar.querySelectorAll('.modal-nav-item'));
        const currentIndex = navItems.indexOf(shadowRoot.activeElement);
        if (currentIndex === -1) return;

        if (e.key === 'ArrowDown') {
          e.preventDefault();
          const nextIndex = (currentIndex + 1) % navItems.length;
          navItems[nextIndex].focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          const prevIndex = (currentIndex - 1 + navItems.length) % navItems.length;
          navItems[prevIndex].focus();
        } else if (e.key === 'Home') {
          e.preventDefault();
          navItems[0].focus();
        } else if (e.key === 'End') {
          e.preventDefault();
          navItems[navItems.length - 1].focus();
        }
      });
    }
  }

  function initCardHelpStates() {
    if (!shadowRoot) return;
    shadowRoot.querySelectorAll('.why-matters-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cardId = btn.dataset.cardId;
        if (cardId) toggleCardHelp(cardId, btn);
      });
    });
    const findingsPane = shadowRoot.getElementById('tab-findings');
    if (findingsPane) {
      findingsPane.addEventListener('click', (e) => {
        const jumpBtn = e.target.closest('.finding-jump-btn');
        if (jumpBtn) {
          const targetTab = jumpBtn.getAttribute('data-target-tab');
          const targetCard = jumpBtn.getAttribute('data-target-card');
          if (targetTab) {
            switchModalTab(targetTab);
            setTimeout(() => {
              const targetEl = shadowRoot.getElementById(targetCard) || shadowRoot.querySelector('.' + targetCard);
              if (targetEl) {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                if (typeof targetEl.focus === 'function') targetEl.focus();
              }
            }, 60);
          }
        }
      });
    }
  }

  function setupModalEvents() {
    modalOverlay.addEventListener('click', async (e) => {
      if (e.target === modalOverlay) closeAuditModal();

      const jumpBtn = e.target.closest('.finding-jump-btn');
      if (jumpBtn) {
        e.preventDefault();
        e.stopPropagation();
        const targetTab = jumpBtn.getAttribute('data-target-tab');
        const targetCard = jumpBtn.getAttribute('data-target-card');
        if (targetTab) {
          switchModalTab(targetTab);
          setTimeout(() => {
            const targetEl = shadowRoot.getElementById(targetCard) || shadowRoot.querySelector('.' + targetCard);
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
              if (typeof targetEl.focus === 'function') targetEl.focus();
            }
          }, 80);
        }
        return;
      }

      const whyBtn = e.target.closest('.why-matters-btn');
      if (whyBtn) {
        e.preventDefault();
        e.stopPropagation();
        const cardId = whyBtn.dataset.cardId;
        if (cardId) toggleCardHelp(cardId, whyBtn);
        return;
      }

      // Exportar & Copiar: Delegação no modalOverlay para garantir funcionamento mesmo se DOM for re-renderizado
      const btnExcelDelegated = e.target.closest('#btn-export-excel');
      if (btnExcelDelegated) {
        e.stopPropagation();
        await copyToClipboard();
        return;
      }

      const btnMenuDelegated = e.target.closest('#btn-export-menu');
      if (btnMenuDelegated) {
        e.stopPropagation();
        const wrap = shadowRoot.getElementById('export-dropdown-wrap');
        if (wrap) {
          const isOpen = wrap.classList.toggle('is-open');
          btnMenuDelegated.setAttribute('aria-expanded', String(isOpen));
        }
        return;
      }

      const btnCsvDelegated = e.target.closest('#btn-export-csv');
      if (btnCsvDelegated) {
        e.stopPropagation();
        const wrap = shadowRoot.getElementById('export-dropdown-wrap');
        if (wrap) wrap.classList.remove('is-open');
        const m = shadowRoot.getElementById('btn-export-menu');
        if (m) m.setAttribute('aria-expanded', 'false');
        exportCsv();
        return;
      }

      const btnMdDelegated = e.target.closest('#btn-export-md');
      if (btnMdDelegated) {
        e.stopPropagation();
        const wrap = shadowRoot.getElementById('export-dropdown-wrap');
        if (wrap) wrap.classList.remove('is-open');
        const m = shadowRoot.getElementById('btn-export-menu');
        if (m) m.setAttribute('aria-expanded', 'false');
        exportMarkdown();
        return;
      }

      const btnPdfDelegated = e.target.closest('#btn-export-pdf');
      if (btnPdfDelegated) {
        e.stopPropagation();
        const wrap = shadowRoot.getElementById('export-dropdown-wrap');
        if (wrap) wrap.classList.remove('is-open');
        const m = shadowRoot.getElementById('btn-export-menu');
        if (m) m.setAttribute('aria-expanded', 'false');
        exportPdf();
        return;
      }

      if (!e.target.closest('#export-dropdown-wrap')) {
        const wrap = shadowRoot.getElementById('export-dropdown-wrap');
        if (wrap && wrap.classList.contains('is-open')) {
          wrap.classList.remove('is-open');
          const m = shadowRoot.getElementById('btn-export-menu');
          if (m) m.setAttribute('aria-expanded', 'false');
        }
      }

      const toggleSimBtn = e.target.closest('#btn-toggle-robots-sim');
      if (toggleSimBtn) {
        e.stopPropagation();
        const simBody = shadowRoot.getElementById('robots-sim-body');
        if (simBody) {
          const isHidden = simBody.style.display === 'none';
          simBody.style.display = isHidden ? 'block' : 'none';
          toggleSimBtn.textContent = isHidden ? 'Fechar Simulador ▴' : 'Abrir Simulador ▾';
        }
        return;
      }

      const runSimBtn = e.target.closest('#btn-run-robots-sim');
      if (runSimBtn) {
        e.stopPropagation();
        const pathInput = shadowRoot.getElementById('robots-sim-path');
        const editor = shadowRoot.getElementById('robots-sim-editor');
        const resultEl = shadowRoot.getElementById('robots-sim-result');
        if (pathInput && editor && resultEl) {
          const testPath = (pathInput.value || '/').trim();
          const rawRules = editor.value || '';
          const simRes = simulateRobotsTxtRules(rawRules, testPath);
          resultEl.style.display = 'block';
          if (simRes.allowed) {
            resultEl.style.background = 'rgba(16,185,129,0.1)';
            resultEl.style.border = '1px solid var(--good)';
            resultEl.style.color = 'var(--good)';
            resultEl.innerHTML = `<strong>✓ RASTREAMENTO PERMITIDO</strong> para o Googlebot no path <code>${escapeHtml(testPath)}</code>.<br><span style="font-size:14px; color:var(--text-muted);">${escapeHtml(simRes.reason)}</span>`;
          } else {
            resultEl.style.background = 'rgba(239,68,68,0.1)';
            resultEl.style.border = '1px solid var(--danger)';
            resultEl.style.color = 'var(--danger)';
            resultEl.innerHTML = `<strong>🚫 RASTREAMENTO BLOQUEADO</strong> para o Googlebot no path <code>${escapeHtml(testPath)}</code>!<br><span style="font-size:14px;">${escapeHtml(simRes.reason)}</span>`;
          }
        }
        return;
      }

      const calcWordBtn = e.target.closest('#btn-calc-word-diff');
      if (calcWordBtn) {
        e.stopPropagation();
        calcWordBtn.disabled = true;
        calcWordBtn.textContent = '⏳ Analisando HTML do servidor...';
        await calculateWordCountComparison();
        updateEditorialModalPane();
        showToast('✓ Contagem de palavras e dependência de JS calculadas!');
        return;
      }
    });

    function refreshLanguageUI() {
      const lang = getActiveLanguage();
      if (state.agenticAudit && state.agenticAudit.lang !== lang) {
        state.agenticAudit = null;
      }
      updateHudView();
      if (modalOverlay) {
        const wasOpen = modalOverlay.classList.contains('open');
        modalOverlay.innerHTML = getModalSkeletonHtml();
        if (wasOpen) modalOverlay.classList.add('open');
      }
      renderedTabsSet.clear();
      if (state.isModalOpen) {
        renderModalContent();
        switchModalTab(activeModalTabId);
      }
    }

    function handleLanguageChange(newLang) {
      currentSettings.language = newLang;
      try {
        const storageArea = chrome.storage.sync || chrome.storage.local;
        storageArea.set({ 'maciota.language': newLang, 'seo_subtitles_settings': currentSettings });
      } catch (_) {}
      refreshLanguageUI();
      showToast(newLang === 'en' ? 'Language set to English' : (newLang === 'pt-BR' ? 'Idioma alterado para Português' : (getActiveLanguage() === 'en' ? 'Language: Auto (Browser)' : 'Idioma: Automático (Navegador)')));
    }

    window.__maciotaRefreshLanguageUI = refreshLanguageUI;

    modalOverlay.addEventListener('change', (e) => {
      if (!e.target) return;
      if (e.target.id === 'maciota-theme-select') {
        saveMaciotaTheme(e.target.value);
      } else if (e.target.id === 'maciota-modal-lang-select' || e.target.id === 'maciota-settings-lang-select') {
        handleLanguageChange(e.target.value);
      }
    });

    modalOverlay.addEventListener('click', (e) => {
      const closeBtnEl = e.target.closest('#modal-close-btn');
      if (closeBtnEl) {
        closeAuditModal();
        return;
      }
      const navTab = e.target.closest('.modal-nav-item, .modal-tab');
      if (navTab) {
        const targetTab = navTab.getAttribute('data-tab');
        if (targetTab) switchModalTab(targetTab);
      }
    });

    const btnExportMenu = shadowRoot.getElementById('btn-export-menu');
    const exportDropdownWrap = shadowRoot.getElementById('export-dropdown-wrap');
    if (btnExportMenu && exportDropdownWrap) {
      btnExportMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = exportDropdownWrap.classList.toggle('is-open');
        btnExportMenu.setAttribute('aria-expanded', String(isOpen));
      });
    }

    const btnExcel = shadowRoot.getElementById('btn-export-excel');
    if (btnExcel) {
      btnExcel.addEventListener('click', (e) => {
        e.stopPropagation();
        copyToClipboard();
      });
    }

    const btnCsv = shadowRoot.getElementById('btn-export-csv');
    if (btnCsv) {
      btnCsv.addEventListener('click', (e) => {
        e.stopPropagation();
        if (exportDropdownWrap) exportDropdownWrap.classList.remove('is-open');
        if (btnExportMenu) btnExportMenu.setAttribute('aria-expanded', 'false');
        exportCsv();
      });
    }

    const btnMd = shadowRoot.getElementById('btn-export-md');
    if (btnMd) {
      btnMd.addEventListener('click', (e) => {
        e.stopPropagation();
        if (exportDropdownWrap) exportDropdownWrap.classList.remove('is-open');
        if (btnExportMenu) btnExportMenu.setAttribute('aria-expanded', 'false');
        exportMarkdown();
      });
    }

    const btnPdf = shadowRoot.getElementById('btn-export-pdf');
    if (btnPdf) {
      btnPdf.addEventListener('click', (e) => {
        e.stopPropagation();
        if (exportDropdownWrap) exportDropdownWrap.classList.remove('is-open');
        if (btnExportMenu) btnExportMenu.setAttribute('aria-expanded', 'false');
        exportPdf();
      });
    }

    const delimPills = shadowRoot.querySelectorAll('.delim-pill');
    delimPills.forEach(pill => {
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        const newDelim = pill.getAttribute('data-delim') || ',';
        currentSettings.csvDelimiter = newDelim;
        saveSettings({ csvDelimiter: newDelim });
        delimPills.forEach(p => p.classList.toggle('is-active', p.getAttribute('data-delim') === newDelim));
        updateExportButtons(activeModalTabId);
        showToast(`Delimitador CSV: "${newDelim}" (${newDelim === ',' ? 'Vírgula - EN/US' : 'Ponto e Vírgula - PT/BR'})`);
      });
    });

    let lastToggleShortcutTs = 0;
    function handleToggleShortcut() {
      const now = Date.now();
      if (now - lastToggleShortcutTs < 250) return;
      lastToggleShortcutTs = now;
      if (isCurrentUrlExcluded()) return;

      if (!currentSettings.visible) {
        currentSettings.visible = true;
        saveSettings({ visible: true });
        setBarCollapsed(false);
        return;
      }

      if (state.isModalOpen) {
        closeAuditModal();
      } else {
        if (state.isMinimized) {
          setBarCollapsed(false);
        }
        openAuditModal();
      }
    }
    window.__maciotaHandleToggleShortcut = handleToggleShortcut;

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.isModalOpen) {
        const exportWrap = shadowRoot && shadowRoot.getElementById('export-dropdown-wrap');
        if (exportWrap && exportWrap.classList.contains('is-open')) {
          e.preventDefault();
          e.stopPropagation();
          exportWrap.classList.remove('is-open');
          const menuBtn = shadowRoot.getElementById('btn-export-menu');
          if (menuBtn) {
            menuBtn.setAttribute('aria-expanded', 'false');
            try { menuBtn.focus(); } catch (_) {}
          }
          return;
        }
        e.preventDefault();
        closeAuditModal();
        return;
      }
      if (e.key === 'Tab' && state.isModalOpen && modalOverlay && shadowRoot) {
        const modalBox = modalOverlay.querySelector('.seo-modal');
        if (modalBox) {
          const focusables = Array.from(modalBox.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
            .filter(el => el.offsetParent !== null);
          if (focusables.length > 0) {
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            const active = shadowRoot.activeElement;
            if (!modalBox.contains(active)) {
              e.preventDefault();
              (e.shiftKey ? last : first).focus();
            } else if (e.shiftKey && active === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && active === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'KeyS' || (e.key && e.key.toLowerCase() === 's'))) {
        const active = document.activeElement;
        const tag = active && active.tagName ? active.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (active && active.isContentEditable)) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        handleToggleShortcut();
      }
    }, true);

    setupKeyboardAndFocusListeners();
    initCardHelpStates();
    updateExportButtons(activeModalTabId);
  }

  function openAuditModal(targetTabId = 'tab-meta', targetCardId = null) {
    try {
      lastFocusedElementBeforeModal = shadowRoot ? shadowRoot.activeElement : null;
      if (!lastFocusedElementBeforeModal) lastFocusedElementBeforeModal = document.activeElement;
    } catch (_) {}
    isInteractingWithHud = true;
    lastHudInteractionTime = performance.now();
    try {
      state.isModalOpen = true;
      activeModalTabId = targetTabId || 'tab-meta';
      renderModalContent();
      switchModalTab(activeModalTabId);
      if (modalOverlay) {
        modalOverlay.classList.add('open');
      }
      if (targetCardId) {
        setTimeout(() => {
          const targetEl = shadowRoot.getElementById(targetCardId) || shadowRoot.querySelector('.' + targetCardId);
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            if (typeof targetEl.focus === 'function') targetEl.focus();
          }
        }, 120);
      } else {
        setTimeout(() => {
          const activeNav = shadowRoot && shadowRoot.querySelector('.modal-nav-item.active');
          if (activeNav && typeof activeNav.focus === 'function') {
            try { activeNav.focus(); } catch (_) {}
          }
        }, 40);
      }
    } catch (err) {
      console.warn('[Maciota SEO] Falha ao renderizar modal:', err);
      const body = shadowRoot && (shadowRoot.getElementById('modal-content-area') || shadowRoot.getElementById('modal-content-body'));
      if (body && !body.innerHTML.trim()) {
        try {
          body.innerHTML = `<div class="tab-pane active" id="tab-findings">${renderFindingsTabHtml()}</div>`;
        } catch (_) {}
      }
      if (modalOverlay) {
        modalOverlay.classList.add('open');
      }
    }
  }

  function closeAuditModal() {
    setTimeout(() => {
      if (lastFocusedElementBeforeModal && typeof lastFocusedElementBeforeModal.focus === 'function') {
        try { lastFocusedElementBeforeModal.focus(); } catch (_) {}
      }
    }, 40);
    isInteractingWithHud = true;
    lastHudInteractionTime = performance.now();
    setTimeout(() => { isInteractingWithHud = false; }, 800);
    state.isModalOpen = false;
    if (modalOverlay) {
      modalOverlay.classList.remove('open');
    }
  }

  function handleTabSwitch(tabId, paneElement) {
    if (tabId === 'tab-findings') {
      if (paneElement) paneElement.innerHTML = renderFindingsTabHtml();
    } else if (tabId === 'tab-headings') {
      loadHeadingsTabContent(paneElement);
    } else if (tabId === 'tab-links') {
      loadLinksTabContent(paneElement);
    } else if (tabId === 'tab-breadcrumbs') {
      if (paneElement) paneElement.innerHTML = renderBreadcrumbsTabHtml();
    } else if (tabId === 'tab-editorial') {
      runEditorialAnalysis();
      if (paneElement) paneElement.innerHTML = renderEditorialTabHtml();
    } else if (tabId === 'tab-sitemap') {
      loadSitemapTabContent(paneElement);
    } else if (tabId === 'tab-tags') {
      loadTagsTabContent(paneElement);
    } else if (tabId === 'tab-tech') {
      loadTechTabContent(paneElement);
    } else if (tabId === 'tab-agentic') {
      loadAgenticTabContent(paneElement);
    } else if (tabId === 'tab-diff') {
      loadDiffTabContent(paneElement);
    } else if (tabId === 'tab-pomodoro') {
      loadPomodoroTabContent(paneElement);
    } else if (tabId === 'tab-crosstags') {
      loadCrosstagsTabContent(paneElement);
    } else if (tabId === 'tab-scripts') {
      loadScriptsTabContent(paneElement);
    } else if (tabId === 'tab-vitals') {
      loadWebPerfLabSlot();
    }
  }

  async function loadWebPerfLabSlot() {
    if (!shadowRoot) return;
    const slot = shadowRoot.getElementById('webperf-lab-slot');
    if (!slot) return;
    if (!currentSettings.webperfLabEnabled) {
      slot.innerHTML = '';
      return;
    }

    const lang = getActiveLanguage();
    if (cachedWebPerfLabModule && state.webperfLabData) {
      slot.innerHTML = cachedWebPerfLabModule.renderWebPerfLabHtml(state.webperfLabData, lang);
    } else {
      slot.innerHTML = `<div style="padding:12px; color:var(--text-muted); font-size:14px;">${lang === 'en' ? '🔬 Loading WebPerf Lab (LCP Subparts, CLS Culprits, Hints, 3rd-Party &amp; LoAF)...' : '🔬 Carregando WebPerf Lab (LCP Subparts, CLS Causadores, Hints, Terceiros &amp; LoAF)...'}</div>`;
    }

    const url = getModuleUrl('webperf-lab.js');
    if (!url) return;

    try {
      if (!webperfLabLoadingPromise) {
        webperfLabLoadingPromise = (async () => {
          const mod = cachedWebPerfLabModule || await import(url);
          cachedWebPerfLabModule = mod;
          state.webperfLabData = await mod.analyzeWebPerfLab(state, hostElement);
          return mod;
        })();
      }
      const mod = await webperfLabLoadingPromise;
      const freshSlot = shadowRoot.getElementById('webperf-lab-slot');
      if (freshSlot && currentSettings.webperfLabEnabled) {
        freshSlot.innerHTML = mod.renderWebPerfLabHtml(state.webperfLabData, getActiveLanguage());
      }
    } catch (err) {
      const freshSlot = shadowRoot.getElementById('webperf-lab-slot');
      if (freshSlot) {
        freshSlot.innerHTML = `<div style="color:var(--danger); padding:10px; font-size:14px;">${getActiveLanguage() === 'en' ? 'Error loading WebPerf Lab:' : 'Erro ao carregar WebPerf Lab:'} ${escapeHtml(err.message)}</div>`;
      }
    } finally {
      webperfLabLoadingPromise = null;
    }
  }

  let activePomodoroScope = 'day';
  let cachedPomodoroFeedUrl = '';

  async function loadPomodoroTabContent(pane) {
    if (!pane) return;
    const lang = getActiveLanguage();
    const isEn = lang === 'en';
    const mod = await ensurePomodoroModuleLoaded();
    if (!mod) {
      pane.innerHTML = `<div style="color:var(--danger); padding:12px;">${isEn ? 'Unable to load Pomodoro module.' : 'Não foi possível carregar o módulo Pomodoro.'}</div>`;
      return;
    }

    chrome.storage.local.get(['maciota.pomodoroTasks', 'maciota.pomodoroState', 'maciota.pomodoroFeedUrl'], (res) => {
      if (Array.isArray(res['maciota.pomodoroTasks'])) pomodoroTasksCache = res['maciota.pomodoroTasks'];
      if (res['maciota.pomodoroState']) pomodoroStateCache = { ...pomodoroStateCache, ...res['maciota.pomodoroState'] };
      if (typeof res['maciota.pomodoroFeedUrl'] === 'string') cachedPomodoroFeedUrl = res['maciota.pomodoroFeedUrl'];

      pane.innerHTML = mod.renderPomodoroTabHtml({
        enabled: Boolean(currentSettings.pomodoroEnabled),
        tasks: pomodoroTasksCache,
        pomoState: pomodoroStateCache,
        scope: activePomodoroScope,
        feedUrl: cachedPomodoroFeedUrl,
        alerts: getPomodoroAlertCfg(),
        volume: currentSettings.pomodoroVolume ?? 70,
        lang
      });

      const volSlider = pane.querySelector('#pomo-alert-volume');
      const volLabel = pane.querySelector('#pomo-alert-volume-val');
      if (volSlider) {
        volSlider.addEventListener('input', () => {
          const val = Math.max(0, Math.min(100, parseInt(volSlider.value, 10) || 0));
          currentSettings.pomodoroVolume = val;
          if (volLabel) volLabel.textContent = `${val}%`;
        });
        volSlider.addEventListener('change', () => {
          const val = Math.max(0, Math.min(100, parseInt(volSlider.value, 10) || 0));
          currentSettings.pomodoroVolume = val;
          saveSettings({ pomodoroVolume: val });
        });
      }

      pane.querySelectorAll('.pomo-alert-chk').forEach((alertChk) => {
        alertChk.addEventListener('change', () => {
          const key = alertChk.dataset.alertKey;
          if (!key) return;
          const nextAlerts = { ...getPomodoroAlertCfg(), [key]: Boolean(alertChk.checked) };
          currentSettings.pomodoroAlerts = nextAlerts;
          saveSettings({ pomodoroAlerts: nextAlerts });
          showToast(isEn ? 'Pomodoro alert preference saved.' : 'Preferência de alerta salva.');
        });
      });

      const btnTestSound = pane.querySelector('#pomo-btn-test-sound');
      if (btnTestSound) {
        btnTestSound.addEventListener('click', () => {
          unlockPomodoroAudio();
          playPomodoroChime();
        });
      }

      const chkEnable = pane.querySelector('#pomo-tab-toggle-enabled');
      if (chkEnable) {
        chkEnable.addEventListener('change', () => {
          const enabled = Boolean(chkEnable.checked);
          currentSettings.pomodoroEnabled = enabled;
          saveSettings({ pomodoroEnabled: enabled });
          const modalChk = shadowRoot && shadowRoot.getElementById('modal-chk-pomodoro');
          if (modalChk) modalChk.checked = enabled;
          if (isContextValid()) {
            chrome.runtime.sendMessage({ action: 'POMODORO_SET_ENABLED', enabled }, () => {});
          }
          updateHudView();
          loadPomodoroTabContent(pane);
          showToast(enabled
            ? (isEn ? 'Pomodoro enabled on HUD bar!' : 'Pomodoro ativado na barra!')
            : (isEn ? 'Pomodoro disabled (0 KB idle).' : 'Pomodoro desativado (0 KB em espera).'));
        });
      }

      pane.querySelectorAll('.pomo-scope-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          activePomodoroScope = btn.dataset.scope || 'day';
          loadPomodoroTabContent(pane);
        });
      });

      const btnAdd = pane.querySelector('#pomo-btn-add-task');
      if (btnAdd) {
        btnAdd.addEventListener('click', () => {
          const title = (pane.querySelector('#pomo-new-title')?.value || '').trim();
          if (!title) {
            showToast(isEn ? 'Enter a task title.' : 'Informe o nome da tarefa.');
            return;
          }
          const moment = pane.querySelector('#pomo-new-moment')?.value || 'Raciocínio';
          const durationMin = Math.max(1, Math.min(180, parseInt(pane.querySelector('#pomo-new-mins')?.value, 10) || 25));
          const dueDate = pane.querySelector('#pomo-new-date')?.value || mod.getTodayIsoDate();
          const rawPatterns = (pane.querySelector('#pomo-new-patterns')?.value || '').trim();
          const matchMode = pane.querySelector('#pomo-new-matchmode')?.value || 'ANY';
          const patterns = rawPatterns ? rawPatterns.split(',').map(s => s.trim()).filter(Boolean) : [];
          const newTask = {
            id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title,
            moment,
            durationMin,
            dueDate,
            done: false,
            elapsedSec: 0,
            tabRules: { matchMode, patterns }
          };
          const updated = [...pomodoroTasksCache, newTask];
          pomodoroTasksCache = updated;
          chrome.storage.local.set({ 'maciota.pomodoroTasks': updated }, () => {
            loadPomodoroTabContent(pane);
            showToast(isEn ? 'Task added!' : 'Tarefa adicionada!');
          });
        });
      }

      pane.querySelectorAll('.pomo-task-check').forEach((chk) => {
        chk.addEventListener('change', () => {
          sendPomodoroControl('toggleDone', { taskId: chk.dataset.taskId });
        });
      });

      pane.querySelectorAll('.pomo-task-focus-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendPomodoroControl('selectTask', { taskId: btn.dataset.taskId });
        });
      });

      pane.querySelectorAll('.pomo-task-del-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.taskId;
          const updated = pomodoroTasksCache.filter(t => t.id !== id);
          pomodoroTasksCache = updated;
          chrome.storage.local.set({ 'maciota.pomodoroTasks': updated }, () => {
            loadPomodoroTabContent(pane);
          });
        });
      });

      const btnSyncFeed = pane.querySelector('#pomo-btn-sync-feed');
      if (btnSyncFeed) {
        btnSyncFeed.addEventListener('click', () => {
          const feedUrl = (pane.querySelector('#pomo-feed-url')?.value || '').trim();
          if (!feedUrl) return;
          cachedPomodoroFeedUrl = feedUrl;
          chrome.storage.local.set({ 'maciota.pomodoroFeedUrl': feedUrl });
          btnSyncFeed.disabled = true;
          chrome.runtime.sendMessage({ action: 'FETCH_POMODORO_FEED', url: feedUrl }, (resp) => {
            btnSyncFeed.disabled = false;
            if (chrome.runtime.lastError || !resp || !resp.success) {
              showToast(isEn ? 'Failed to fetch feed.' : 'Erro ao buscar feed.');
              return;
            }
            const payload = resp.format === 'json' ? JSON.stringify(resp.items || []) : (resp.rawText || '');
            const ctype = resp.format === 'json' ? 'application/json' : 'application/xml';
            const parsed = mod.parseTasksFromFeedPayload(payload, ctype);
            if (!parsed.length) {
              showToast(isEn ? 'No tasks found in feed.' : 'Nenhuma tarefa encontrada no feed.');
              return;
            }
            const updated = [...pomodoroTasksCache, ...parsed];
            pomodoroTasksCache = updated;
            chrome.storage.local.set({ 'maciota.pomodoroTasks': updated }, () => {
              loadPomodoroTabContent(pane);
              showToast(isEn ? `Imported ${parsed.length} task(s)!` : `${parsed.length} tarefa(s) importada(s)!`);
            });
          });
        });
      }

      const btnImportMd = pane.querySelector('#pomo-btn-import-md');
      if (btnImportMd) {
        btnImportMd.addEventListener('click', () => {
          const mdText = pane.querySelector('#pomo-md-box')?.value || '';
          const parsed = mod.parseTasksFromMarkdown(mdText);
          if (!parsed.length) {
            showToast(isEn ? 'No Markdown tasks recognized.' : 'Nenhuma tarefa Markdown reconhecida.');
            return;
          }
          const updated = [...pomodoroTasksCache, ...parsed];
          pomodoroTasksCache = updated;
          chrome.storage.local.set({ 'maciota.pomodoroTasks': updated }, () => {
            loadPomodoroTabContent(pane);
            showToast(isEn ? `Imported ${parsed.length} task(s)!` : `${parsed.length} tarefa(s) importada(s)!`);
          });
        });
      }

      const btnExportMd = pane.querySelector('#pomo-btn-export-md');
      if (btnExportMd) {
        btnExportMd.addEventListener('click', () => {
          const md = mod.exportTasksToMarkdown(pomodoroTasksCache);
          const box = pane.querySelector('#pomo-md-box');
          if (box) box.value = md;
          const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `pomodoro-tasks-${mod.getTodayIsoDate()}.md`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast(isEn ? 'Markdown exported!' : 'Markdown gerado e baixado!');
        });
      }
    });
  }

  function loadCrosstagsTabContent(pane) {
    if (!pane) return;
    const lang = getActiveLanguage();
    const isEn = lang === 'en';
    const matchedRule = resolveMatchedCrosstagRule();
    const preview = formatCrosstagCode();
    const prefix = (currentSettings.crosstagPrefix !== undefined && currentSettings.crosstagPrefix !== null) ? currentSettings.crosstagPrefix : '++';
    const crosstagUser = currentSettings.crosstagUser || '';
    const rules = Array.isArray(currentSettings.crosstagTabRules) ? currentSettings.crosstagTabRules : [];
    const currentHost = window.location.hostname || '';

    const rulesHtml = rules.length === 0
      ? `<div style="padding:10px; font-size:13px; color:var(--text-muted);">${isEn ? 'No tab-linked rules configured. Without a match, only numeric data (and optional user) is shown.' : 'Nenhuma regra de aba configurada. Sem correspondência, apenas os dados numéricos (e usuário opcional) são exibidos.'}</div>`
      : rules.map((r) => {
          const isMatched = matchedRule && matchedRule.id === r.id;
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding:8px 10px; border:1px solid ${isMatched ? 'var(--good)' : 'var(--modal-border)'}; background:${isMatched ? 'var(--rx-green-3)' : 'var(--modal-card)'}; border-radius:8px; margin-bottom:6px;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; flex:1; min-width:200px;">
                <code style="font-weight:700; color:var(--accent); font-family:var(--font-mono); font-size:13px;">${escapeHtml(r.text)}</code>
                <span style="font-size:11px; padding:2px 6px; border-radius:999px; background:var(--chip); border:1px solid var(--border);">${r.matchMode === 'ALL' ? (isEn ? 'ALL open' : 'TODAS abertas') : (isEn ? 'ANY tab' : 'QUALQUER aba')}</span>
                <span style="font-size:12px; color:var(--text-2); font-family:var(--font-mono);">${escapeHtml((r.patterns || []).join(', '))}</span>
                ${isMatched ? `<span style="font-size:11px; font-weight:700; color:var(--good);">● ${isEn ? 'ACTIVE ON THIS TAB' : 'ATIVA NESTA ABA'}</span>` : ''}
              </div>
              <button type="button" class="action-btn action-btn-secondary crosstag-rule-del-btn" data-rule-id="${escapeHtml(r.id)}" style="min-height:28px; padding:2px 8px; font-size:12px;" title="${isEn ? 'Delete rule' : 'Remover regra'}">✕</button>
            </div>
          `;
        }).join('');

    pane.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:14px;">
        <div class="audit-card">
          <div class="audit-card-title">
            <span>🔗 ${isEn ? 'Crosstags: Link Between Physical and Digital Worlds for Threads' : 'Crosstags: Link entre o Mundo Físico e Digital para Threads'}</span>
            <label style="display:inline-flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; text-transform:none; font-weight:600; color:var(--text);">
              <input type="checkbox" id="crosstag-tab-toggle-enabled" ${currentSettings.crosstagEnabled ? 'checked' : ''}>
              <span>${currentSettings.crosstagEnabled ? (isEn ? 'Pill Visible on HUD' : 'Pílula Visível na Barra') : (isEn ? 'Disabled (0 KB idle)' : 'Desativada (0 KB em espera)')}</span>
            </label>
          </div>
          <p style="font-size:14px; color:var(--text); line-height:1.55; margin-bottom:10px;">
            ${isEn
              ? '<strong>Crosstags act as a universal link between the physical and digital worlds for threads.</strong> By stamping a compact chronological index (<code>prefix + yymmddhhmm + [tab/client]-[user]</code>) on paper notes, printed contracts, WhatsApp messages, emails, CRM tickets, and browser documents, any team member can search that single code years later and reconstruct the entire conversation thread across all channels.'
              : '<strong>As Crosstags funcionam como um Link entre o mundo físico e o digital para threads.</strong> Ao carimbar um índice cronológico compacto (<code>prefixo + aammddhhmm + [aba/cliente]-[usuário]</code>) em cadernos físicos, contratos impressos, mensagens de WhatsApp, e-mails, tickets de CRM e documentos digitais, qualquer colaborador localiza toda a linha do tempo daquela conversa com uma única busca.'}
          </p>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:10px 12px; background:var(--chip); border:1px solid var(--border); border-radius:8px;">
            <span style="font-size:13px; color:var(--text-2);">${isEn ? 'Live Crosstag:' : 'Crosstag Atual:'}</span>
            <code id="crosstag-tab-preview" style="font-size:16px; font-weight:700; color:var(--accent); font-family:var(--font-mono);">${escapeHtml(preview)}</code>
            <span style="font-size:12px; color:var(--text-2);">${matchedRule ? `(${isEn ? 'Matched tab rule:' : 'Regra da aba:'} <strong>${escapeHtml(matchedRule.text)}</strong>)` : `(${isEn ? 'No matching rule — clean numeric' : 'Sem regra correspondente — limpo'})`}</span>
            <button type="button" id="crosstag-tab-copy-btn" class="action-btn action-btn-primary" style="min-height:32px; padding:4px 12px; font-size:13px; margin-left:auto;">
              ${isEn ? '📋 Copy Plain Text' : '📋 Copiar Sem Formatação'}
            </button>
          </div>
        </div>

        <div class="audit-card">
          <div class="audit-card-title"><span>⚙️ ${isEn ? 'User &amp; Base Structure' : 'Usuário &amp; Estrutura Base'}</span></div>
          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap:10px;">
            <div>
              <label style="display:block; font-size:12px; color:var(--text-2); margin-bottom:4px;">${isEn ? 'Prefix (e.g. ++)' : 'Prefixo (ex: ++)'}</label>
              <input type="text" id="crosstag-input-prefix" value="${escapeHtml(prefix)}" maxlength="4" class="settings-select" style="width:100%; font-family:var(--font-mono);">
            </div>
            <div>
              <label style="display:block; font-size:12px; color:var(--text-2); margin-bottom:4px;">${isEn ? 'User / Collaborator (optional — blank = solo/numeric)' : 'Usuário / Colaborador (opcional — vazio = só números)'}</label>
              <input type="text" id="crosstag-input-user" value="${escapeHtml(crosstagUser)}" placeholder="${isEn ? 'Blank for solo (e.g. ayres)' : 'Vazio se trabalhar sozinho (ex: ayres)'}" maxlength="20" class="settings-select" style="width:100%; font-family:var(--font-mono);">
            </div>
          </div>
        </div>

        <div class="audit-card">
          <div class="audit-card-title" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <span>🧩 ${isEn ? 'Tab / Page Linking Rules → Crosstag Text' : 'Vinculação de Abas/Páginas → Texto da Crosstag'}</span>
            <button type="button" id="crosstag-btn-use-current" class="action-btn action-btn-secondary" style="min-height:28px; padding:2px 10px; font-size:12px;">
              ${isEn ? '↗ Use current domain' : '↗ Usar domínio atual'}
            </button>
          </div>
          <div style="display:grid; grid-template-columns: 1fr 2fr 1fr auto; gap:8px; align-items:center; margin-bottom:10px;">
            <input type="text" id="crosstag-rule-text" placeholder="${isEn ? 'Text (e.g. c15)' : 'Texto (ex: c15)'}" maxlength="20" class="settings-select" style="font-family:var(--font-mono);">
            <input type="text" id="crosstag-rule-patterns" placeholder="${isEn ? 'URL patterns (comma, e.g. docs.google.com)' : 'Padrões de URL (vírgula, ex: abbacursos.com.br)'}" class="settings-select">
            <select id="crosstag-rule-mode" class="settings-select">
              <option value="ANY">${isEn ? 'ANY tab' : 'Qualquer aba (ANY)'}</option>
              <option value="ALL">${isEn ? 'ALL open (Combo)' : 'Todas abertas (ALL)'}</option>
            </select>
            <button type="button" id="crosstag-btn-add-rule" class="action-btn action-btn-primary" style="min-height:34px; padding:6px 12px;">
              ${isEn ? '+ Bind Page' : '+ Vincular'}
            </button>
          </div>
          ${rulesHtml}
        </div>

        <div class="audit-card">
          <div class="audit-card-title" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <span>🧪 ${isEn ? 'Proof of Concept (POC) — Dynamic Crosstag Resolution' : 'Prova de Conceito (POC) — Resolução Dinâmica'}</span>
            <button type="button" id="crosstag-btn-load-poc" class="action-btn action-btn-secondary" style="min-height:28px; padding:2px 10px; font-size:12px;">
              ${isEn ? '⚡ Load POC Examples' : '⚡ Carregar Exemplos POC'}
            </button>
          </div>
          <div style="font-size:13px; color:var(--text-2); line-height:1.55;">
            <ul style="padding-left:18px; display:flex; flex-direction:column; gap:5px;">
              <li><strong>${isEn ? 'Solo / No matching rule:' : 'Sozinho / Sem regra correspondente:'}</strong> ${isEn ? 'Leaves no extra text for easier memorization → <code>++2612031240</code>' : 'Sem texto extra para facilitar a memorização → <code>++2612031240</code>'}</li>
              <li><strong>${isEn ? 'Client Page (ANY):' : 'Página do Cliente (ANY):'}</strong> ${isEn ? 'URL contains <code>docs.google.com</code> → <code>++2612031240c15</code> (or <code>++2612031240c15-ayres</code> with user set)' : 'URL contém <code>docs.google.com</code> → <code>++2612031240c15</code> (ou <code>++2612031240c15-ayres</code> com usuário)'}</li>
              <li><strong>${isEn ? 'Multi-Tab Combo (ALL):' : 'Combinação de Abas (ALL):'}</strong> ${isEn ? 'Both <code>mail.google.com</code> &amp; <code>web.whatsapp.com</code> open → <code>++2612031240suporte</code>' : '<code>mail.google.com</code> e <code>web.whatsapp.com</code> abertas juntas → <code>++2612031240suporte</code>'}</li>
            </ul>
          </div>
        </div>
      </div>
    `;

    const chk = pane.querySelector('#crosstag-tab-toggle-enabled');
    if (chk) {
      chk.addEventListener('change', () => {
        const enabled = Boolean(chk.checked);
        currentSettings.crosstagEnabled = enabled;
        saveSettings({ crosstagEnabled: enabled });
        const modalChk = shadowRoot && shadowRoot.getElementById('modal-chk-crosstags');
        if (modalChk) modalChk.checked = enabled;
        updateHudView();
        startCrosstagMinuteTick();
        loadCrosstagsTabContent(pane);
        showToast(enabled ? (isEn ? 'Crosstag pill enabled!' : 'Pílula Crosstag ativada!') : (isEn ? 'Crosstag pill disabled.' : 'Pílula Crosstag desativada.'));
      });
    }

    const inpPrefix = pane.querySelector('#crosstag-input-prefix');
    const inpUser = pane.querySelector('#crosstag-input-user');
    const refreshPreview = () => {
      const prevEl = pane.querySelector('#crosstag-tab-preview');
      if (prevEl) prevEl.textContent = formatCrosstagCode();
      updateHudView();
    };
    if (inpPrefix) {
      inpPrefix.addEventListener('input', () => {
        currentSettings.crosstagPrefix = inpPrefix.value;
        saveSettings({ crosstagPrefix: inpPrefix.value });
        refreshPreview();
      });
    }
    if (inpUser) {
      inpUser.addEventListener('input', () => {
        currentSettings.crosstagUser = inpUser.value;
        saveSettings({ crosstagUser: inpUser.value });
        refreshPreview();
      });
    }

    const btnUseCurrent = pane.querySelector('#crosstag-btn-use-current');
    if (btnUseCurrent) {
      btnUseCurrent.addEventListener('click', () => {
        const patInput = pane.querySelector('#crosstag-rule-patterns');
        if (patInput && currentHost) patInput.value = currentHost;
      });
    }

    const btnAddRule = pane.querySelector('#crosstag-btn-add-rule');
    if (btnAddRule) {
      btnAddRule.addEventListener('click', () => {
        const textVal = (pane.querySelector('#crosstag-rule-text')?.value || '').trim().replace(/\s+/g, '');
        const rawPat = (pane.querySelector('#crosstag-rule-patterns')?.value || '').trim();
        const matchMode = pane.querySelector('#crosstag-rule-mode')?.value || 'ANY';
        const patterns = rawPat ? rawPat.split(',').map(s => s.trim()).filter(Boolean) : [];
        if (!textVal || !patterns.length) {
          showToast(isEn ? 'Enter Crosstag text and at least one URL pattern.' : 'Informe o texto da Crosstag e ao menos um padrão de URL.');
          return;
        }
        const nextRules = [
          ...(Array.isArray(currentSettings.crosstagTabRules) ? currentSettings.crosstagTabRules : []),
          { id: `ct-${Date.now()}`, text: textVal, matchMode, patterns }
        ];
        currentSettings.crosstagTabRules = nextRules;
        saveSettings({ crosstagTabRules: nextRules });
        refreshCrosstagOpenTabRules();
        updateHudView();
        loadCrosstagsTabContent(pane);
        showToast(isEn ? 'Page rule bound to Crosstag!' : 'Regra de página vinculada à Crosstag!');
      });
    }

    pane.querySelectorAll('.crosstag-rule-del-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.ruleId;
        const nextRules = (currentSettings.crosstagTabRules || []).filter(r => r.id !== id);
        currentSettings.crosstagTabRules = nextRules;
        saveSettings({ crosstagTabRules: nextRules });
        refreshCrosstagOpenTabRules();
        updateHudView();
        loadCrosstagsTabContent(pane);
      });
    });

    const btnLoadPoc = pane.querySelector('#crosstag-btn-load-poc');
    if (btnLoadPoc) {
      btnLoadPoc.addEventListener('click', () => {
        const existing = Array.isArray(currentSettings.crosstagTabRules) ? currentSettings.crosstagTabRules : [];
        const pocRules = [
          { id: 'poc-c15', text: 'c15', matchMode: 'ANY', patterns: ['docs.google.com', currentHost || 'abbacursos.com.br'] },
          { id: 'poc-suporte', text: 'suporte', matchMode: 'ALL', patterns: ['mail.google.com', 'web.whatsapp.com'] }
        ];
        const merged = [...existing];
        for (const pr of pocRules) {
          if (!merged.some(r => r.id === pr.id)) merged.push(pr);
        }
        currentSettings.crosstagTabRules = merged;
        saveSettings({ crosstagTabRules: merged });
        refreshCrosstagOpenTabRules();
        updateHudView();
        loadCrosstagsTabContent(pane);
        showToast(isEn ? 'POC examples loaded!' : 'Exemplos POC carregados!');
      });
    }

    const btnCopy = pane.querySelector('#crosstag-tab-copy-btn');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => copyCrosstagToClipboard());
    }
  }

  let cachedAgenticModule = null;

  async function loadScriptsTabContent(pane) {
    if (!pane || !isContextValid()) return;
    const modUrl = getModuleUrl('scripts-runner.js');
    if (!modUrl) return;
    pane.innerHTML = `<div style="padding:16px; color:var(--text-muted); font-size:14px;">🖥️ ${getActiveLanguage() === 'en' ? 'Loading Scripts &amp; Commands...' : 'Carregando Scripts &amp; Comandos...'}</div>`;
    try {
      const mod = await import(modUrl);
      await mod.renderScriptsDashboardTab(pane, window.location.href, getActiveLanguage(), showToast, () => {
        if (currentSettings.showAppsBar && shadowRoot) {
          const appsBarSlot = shadowRoot.getElementById('hud-apps-bar-slot');
          if (appsBarSlot) {
            appsBarSlot.innerHTML = '';
            loadAppsBarIntoSlot(appsBarSlot);
          }
        }
      });
    } catch (err) {
      pane.innerHTML = `<div style="padding:16px; color:var(--danger);">Erro ao carregar módulo de Scripts: ${escapeHtml(err.message)}</div>`;
    }
  }

  async function loadAgenticTabContent(pane, forceRefresh = false) {
    if (!pane) return;
    const lang = getActiveLanguage();
    const isEn = lang === 'en';
    if (state.isJsDisabled) {
      pane.innerHTML = `
        <div style="background:var(--rx-amber-3); border:1px solid var(--warn); border-radius:10px; padding:16px; color:var(--text);">
          <strong style="font-size:15px;">${isEn ? 'NOJS Mode Active on This Tab' : 'Modo NOJS ativo nesta aba'}</strong>
          <div style="font-size:13px; color:var(--text-2); margin-top:6px;">
            ${isEn
              ? 'The browser blocks dynamic ES module imports while page JavaScript is disabled. Re-enable JS to run the Agentic audit.'
              : 'O navegador bloqueia carregamento dinâmico de módulos ES enquanto o JavaScript da página está desativado. Reative o JS para executar a auditoria Agentic.'}
          </div>
          <button type="button" id="btn-agentic-reenable-js" class="action-btn action-btn-secondary" style="margin-top:12px; min-height:34px; padding:6px 14px; font-weight:600; cursor:pointer;">
            ${isEn ? 'Re-enable JavaScript &amp; Reload' : 'Reativar JavaScript &amp; Recarregar'}
          </button>
        </div>
      `;
      const btnReenable = pane.querySelector('#btn-agentic-reenable-js');
      if (btnReenable) {
        btnReenable.addEventListener('click', () => {
          btnReenable.disabled = true;
          chrome.runtime.sendMessage({ action: 'TOGGLE_DISABLE_JS', enable: false, reload: true });
        });
      }
      return;
    }

    const url = getModuleUrl('agentic-auditor.js');
    if (!url) return;

    if (!forceRefresh && cachedAgenticModule && state.agenticAudit && state.agenticAudit.lang === lang) {
      pane.innerHTML = cachedAgenticModule.renderAgenticTabHtml(state.agenticAudit, lang);
    } else {
      pane.innerHTML = `<div style="color:var(--text-muted); padding:12px; font-size:14px;">${isEn ? '🤖 Probing Agentic surfaces (/.well-known, A2A, WebMCP, llms.txt, Markdown &amp; AI Bots)...' : '🤖 Sondando superfícies Agentic (/.well-known, A2A, WebMCP, llms.txt, Markdown &amp; AI Bots)...'}</div>`;
    }

    try {
      const mod = cachedAgenticModule || await import(url);
      cachedAgenticModule = mod;
      if (forceRefresh || !state.agenticAudit || state.agenticAudit.lang !== lang) {
        state.agenticAudit = await mod.runAgenticAudit(window.location.href, lang);
      }
      pane.innerHTML = mod.renderAgenticTabHtml(state.agenticAudit, lang);

      const badge = shadowRoot && shadowRoot.getElementById('nav-count-agentic');
      if (badge && state.agenticAudit) {
        badge.innerHTML = `<span style="font-size:11px; font-weight:700; color:${state.agenticAudit.score >= 80 ? 'var(--good)' : (state.agenticAudit.score >= 50 ? 'var(--warn)' : 'var(--danger)')};">${state.agenticAudit.score}/100</span>`;
      }

      const btnRerun = pane.querySelector('#btn-rerun-agentic');
      if (btnRerun) {
        btnRerun.addEventListener('click', () => {
          loadAgenticTabContent(pane, true);
        });
      }
    } catch (err) {
      pane.innerHTML = `<div style="color:var(--danger); padding:12px; font-size:14px;">Erro ao carregar auditor Agentic: ${escapeHtml(err.message)}</div>`;
    }
  }

  function loadDiffTabContent(pane) {
    const url = getModuleUrl('history-diff.js');
    if (!url) return;
    const lang = getActiveLanguage();
    const isEn = lang === 'en';
    pane.innerHTML = `<div style="color:var(--text-muted); padding:10px;">${isEn ? 'Loading historical comparator...' : 'Carregando comparador histórico...'}</div>`;
    import(url)
      .then(async (module) => {
        if (!state.diffAnalysis) {
          state.diffAnalysis = await module.recordSnapshotAndGetDiff(state, window.location.href);
        }
        pane.innerHTML = module.renderDiffTabHtml(state.diffAnalysis, lang);

        const btnReset = pane.querySelector('#btn-reset-diff-baseline');
        if (btnReset) {
          btnReset.addEventListener('click', async () => {
            btnReset.disabled = true;
            btnReset.textContent = isEn ? 'Saving new snapshot...' : 'Gravando novo snapshot...';
            state.diffAnalysis = await module.resetReferenceBaseline(state, window.location.href);
            pane.innerHTML = module.renderDiffTabHtml(state.diffAnalysis, lang);
            showToast(isEn ? '✓ New reference baseline saved for this URL!' : '✓ Novo ponto de referência gravado para esta URL!');
            const badge = shadowRoot && shadowRoot.getElementById('nav-count-diff');
            if (badge) badge.innerHTML = '';
          });
        }
      })
      .catch((err) => {
        pane.innerHTML = `<div style="color:var(--danger)">${isEn ? 'Error loading historical comparator:' : 'Erro ao carregar comparador histórico:'} ${err.message}</div>`;
      });
  }

  function scheduleDiffCheck() {
    if (!isContextValid() || isCurrentUrlExcluded()) return;
    setTimeout(() => {
      const url = getModuleUrl('history-diff.js');
      if (!url) return;
      import(url).then(async (module) => {
        state.diffAnalysis = await module.recordSnapshotAndGetDiff(state, window.location.href);
        const badge = shadowRoot && shadowRoot.getElementById('nav-count-diff');
        if (badge && state.diffAnalysis?.hasChanges) {
          badge.innerHTML = `<span class="badge-status badge-400" style="font-size:10px; padding:1px 5px;">${state.diffAnalysis.totalChanges} Diff</span>`;
        }
      }).catch(() => {});
    }, 2000);
  }

  function loadHeadingsTabContent(pane) {
    const url = getModuleUrl('headings-analyzer.js');
    if (!url) return;
    const lang = getActiveLanguage();
    const isEn = lang === 'en';
    pane.innerHTML = `<div style="color:var(--text-muted); padding:10px;">${isEn ? 'Analyzing heading hierarchy...' : 'Analisando hierarquia de cabeçalhos...'}</div>`;
    import(url)
      .then((module) => {
        state.headingsAnalysis = module.analyzeHeadings(lang);
        pane.innerHTML = module.renderHeadingsHtml(state.headingsAnalysis, lang);

        const btnHl = pane.querySelector('#btn-toggle-headings-hl');
        if (btnHl) {
          if (state.isHeadingsHighlighted) {
            btnHl.textContent = isEn ? '✓ Headings Highlighted' : '✓ Headings Destacados';
            btnHl.className = 'action-btn action-btn-primary';
          }
          btnHl.addEventListener('click', async () => {
            const active = await toggleHeadingsHighlight();
            btnHl.textContent = active
              ? (isEn ? '✓ Headings Highlighted' : '✓ Headings Destacados')
              : (isEn ? '🎨 Highlight Headings on Page' : '🎨 Destacar Headings na Página');
            btnHl.className = active ? 'action-btn action-btn-primary' : 'action-btn action-btn-secondary';
            showToast(active
              ? (isEn ? '🏷️ Headings (H1–H6) highlighted on the page!' : '🏷️ Headings (H1–H6) destacados na página!')
              : (isEn ? 'Heading highlights removed.' : 'Destaques de Headings removidos.'));
          });
        }
      })
      .catch((err) => {
        pane.innerHTML = `<div style="color:var(--danger)">${isEn ? 'Error loading heading analysis:' : 'Erro ao carregar análise de headings:'} ${err.message}</div>`;
      });
  }

  function loadLinksTabContent(pane) {
    const url = getModuleUrl('links-extractor.js');
    if (!url) return;
    const lang = getActiveLanguage();
    const isEn = lang === 'en';
    pane.innerHTML = `<div style="color:var(--text-muted); padding:10px;">${isEn ? 'Extracting links and computing pixel fold positions...' : 'Extraindo links e calculando dobras em pixels...'}</div>`;
    import(url)
      .then((module) => {
        state.linksAnalysis = module.extractLinks();
        if (!state.linksStatusMap) state.linksStatusMap = {};
        pane.innerHTML = module.renderLinksHtml(state.linksAnalysis, state.linksStatusMap, false, lang);
        setupLinksFilterListeners(pane, module);
      })
      .catch((err) => {
        pane.innerHTML = `<div style="color:var(--danger)">${isEn ? 'Error extracting links:' : 'Erro ao extrair links:'} ${err.message}</div>`;
      });
  }

  function setupLinksFilterListeners(pane, linksModule) {
    const searchInput = pane.querySelector('#links-search-input');
    const typeFilter = pane.querySelector('#links-type-filter');
    const zoneFilter = pane.querySelector('#links-zone-filter');
    const statusFilter = pane.querySelector('#links-status-filter');
    const tbody = pane.querySelector('#table-extracted-links tbody');

    function applyFilter() {
      if (!state.linksAnalysis || !tbody) return;
      const term = (searchInput?.value || '').toLowerCase().trim();
      const type = typeFilter?.value || 'ALL';
      const zone = zoneFilter?.value || 'ALL';
      const status = statusFilter?.value || 'ALL';

      const filtered = state.linksAnalysis.links.filter(l => {
        const matchZone = zone === 'ALL' || l.zone === zone;
        let matchType = true;
        if (type === 'internal') matchType = l.linkType === 'internal';
        else if (type === 'subdomain') matchType = l.linkType === 'subdomain';
        else if (type === 'external') matchType = l.linkType === 'external';
        else if (type === 'nofollow') matchType = Boolean(l.isNofollow);

        let matchStatus = true;
        const res = state.linksStatusMap?.[l.url];
        if (status === '200') matchStatus = res?.status === 200;
        else if (status === '3xx') matchStatus = res && res.status >= 300 && res.status < 400;
        else if (status === 'broken') matchStatus = res && res.status >= 400;
        else if (status === 'error') matchStatus = res && res.status === 0;
        else if (status === 'pending') matchStatus = !res;

        const matchTerm = !term || l.text.toLowerCase().includes(term) || l.url.toLowerCase().includes(term);
        return matchZone && matchType && matchStatus && matchTerm;
      });

      tbody.innerHTML = linksModule.renderLinkRows(filtered, state.linksStatusMap || {}, getActiveLanguage());
    }

    if (searchInput) searchInput.addEventListener('input', applyFilter);
    if (typeFilter) typeFilter.addEventListener('change', applyFilter);
    if (zoneFilter) zoneFilter.addEventListener('change', applyFilter);
    if (statusFilter) statusFilter.addEventListener('change', applyFilter);

    // Botão para verificação assíncrona em lote dos status codes
    const btnCheckStatus = pane.querySelector('#btn-check-links-status');
    if (btnCheckStatus) {
      btnCheckStatus.addEventListener('click', async () => {
        if (!state.linksAnalysis?.links?.length) return;
        const lang = getActiveLanguage();
        const isEn = lang === 'en';
        btnCheckStatus.disabled = true;
        btnCheckStatus.textContent = isEn ? '⏳ Checking HTTP Status...' : '⏳ Verificando Status HTTP...';

        const urls = state.linksAnalysis.links.map(l => l.url);
        chrome.runtime.sendMessage({ action: 'CHECK_LINKS_STATUS_BATCH', urls }, (response) => {
          if (response && response.results) {
            state.linksStatusMap = response.results;
            showToast(isEn ? '✓ Links HTTP status updated!' : '✓ Status HTTP dos links atualizado com sucesso!');
          } else {
            showToast(isEn ? 'Error checking link statuses.' : 'Erro ao verificar status dos links.');
          }
          pane.innerHTML = linksModule.renderLinksHtml(state.linksAnalysis, state.linksStatusMap || {}, false, lang);
          setupLinksFilterListeners(pane, linksModule);
        });
      });
    }

    const btnLinksHl = pane.querySelector('#btn-toggle-links-hl');
    if (btnLinksHl) {
      const isEn = getActiveLanguage() === 'en';
      if (state.isLinksHighlighted) {
        btnLinksHl.textContent = isEn ? '✓ Links Highlighted' : '✓ Links Destacados';
        btnLinksHl.className = 'action-btn action-btn-primary';
      }
      btnLinksHl.addEventListener('click', async () => {
        const active = await toggleLinksHighlight();
        btnLinksHl.textContent = active
          ? (isEn ? '✓ Links Highlighted' : '✓ Links Destacados')
          : (isEn ? '🎨 Highlight on Page' : '🎨 Destacar na Página');
        btnLinksHl.className = active ? 'action-btn action-btn-primary' : 'action-btn action-btn-secondary';
        showToast(active
          ? (isEn ? '🔗 Links highlighted on page (Internal, Subdomains, External, Nofollow)!' : '🔗 Links destacados na página (Internos, Subdomínios, Externos, Nofollow)!')
          : (isEn ? 'Link highlights removed.' : 'Destaques de Links removidos.'));
      });
    }
  }

  function loadSitemapTabContent(pane) {
    const url = getModuleUrl('sitemap-checker.js');
    if (!url) return;
    const lang = getActiveLanguage();
    import(url)
      .then((module) => {
        pane.innerHTML = module.renderSitemapHtml(state.sitemapResult, state.llmsTxt, lang);
      })
      .catch((err) => {
        pane.innerHTML = `<div style="color:var(--danger)">${lang === 'en' ? 'Error checking sitemaps:' : 'Erro ao verificar sitemaps:'} ${err.message}</div>`;
      });
  }

  function loadTagsTabContent(pane) {
    const url = getModuleUrl('tags-consent-auditor.js');
    if (!url) return;
    const lang = getActiveLanguage();
    pane.innerHTML = `<div style="color:var(--text-muted); padding:10px;">${lang === 'en' ? 'Auditing tags, network events, and privacy consent...' : 'Auditando tags, eventos de rede e consentimento LGPD...'}</div>`;
    import(url)
      .then((module) => {
        state.tagsAnalysis = module.analyzeTagsAndConsent();
        pane.innerHTML = module.renderTagsHtml(state.tagsAnalysis, lang);
        setupTagsTabListeners(pane, module);
      })
      .catch((err) => {
        pane.innerHTML = `<div style="color:var(--danger); padding:10px;">${lang === 'en' ? 'Error auditing tags:' : 'Erro ao auditar tags:'} ${err.message}</div>`;
      });
  }

  function setupTagsTabListeners(pane, module) {
    const refreshBtn = pane.querySelector('#btn-refresh-tags');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const lang = getActiveLanguage();
        refreshBtn.innerHTML = lang === 'en' ? '⏳ Updating...' : '⏳ Atualizando...';
        setTimeout(() => {
          state.tagsAnalysis = module.analyzeTagsAndConsent();
          pane.innerHTML = module.renderTagsHtml(state.tagsAnalysis, lang);
          setupTagsTabListeners(pane, module);
          updateExportButtons('tab-tags');
          showToast(lang === 'en' ? 'Tags & privacy audit updated!' : 'Auditoria de tags e LGPD atualizada!');
        }, 150);
      });
    }
  }

  function loadTechTabContent(pane) {
    const url = getModuleUrl('tech-detector.js');
    if (!url) return;
    const lang = getActiveLanguage();
    pane.innerHTML = `<div style="color:var(--text-muted); padding:10px;">${lang === 'en' ? 'Detecting embedded technologies (Wappalyzer-style)...' : 'Detectando tecnologias embarcadas na página (estilo Wappalyzer)...'}</div>`;
    import(url)
      .then((module) => {
        state.techAnalysis = module.detectTechnologies(state.ssl?.networkHeaders || {});
        pane.innerHTML = module.renderTechHtml(state.techAnalysis, lang);
      })
      .catch((err) => {
        pane.innerHTML = `<div style="color:var(--danger); padding:10px;">${lang === 'en' ? 'Error detecting technologies:' : 'Erro ao detectar tecnologias:'} ${err.message}</div>`;
      });
  }

  let techDetectionScheduled = false;
  function scheduleTechDetection() {
    if (techDetectionScheduled) return;
    techDetectionScheduled = true;
    const run = () => {
      techDetectionScheduled = false;
      const url = getModuleUrl('tech-detector.js');
      if (!url) return;
      import(url).then(module => {
        state.techAnalysis = module.detectTechnologies(state.ssl?.networkHeaders || {});
      }).catch(() => {});
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(run, { timeout: 3000 });
    } else {
      setTimeout(run, 300);
    }
  }

  function renderBreadcrumbsTabHtml() {
    const isEn = getActiveLanguage() === 'en';
    const bc = state.breadcrumbs || {};
    const isContent = Boolean(state.editorial?.isContentPage);
    const schemaItems = bc.schemaItems || [];
    const frontendItems = bc.frontendItems || [];

    const badgeClass = bc.status === 'good' ? 'counter-good' : (bc.status === 'warn' ? 'counter-warn' : 'counter-danger');
    const badgeText = bc.status === 'good'
      ? (isEn ? '✓ Compliant' : '✓ Conforme')
      : (bc.status === 'warn' ? (isEn ? '⚠️ Compliance Warning' : '⚠️ Alerta de Conformidade') : (isEn ? '✕ Non-Compliant' : '✕ Não Conforme'));

    let schemaRows = '';
    if (schemaItems.length > 0) {
      schemaRows = schemaItems.map((item, idx) => `
        <tr>
          <td style="width:50px; text-align:center;"><strong>#${item.position || (idx + 1)}</strong></td>
          <td style="font-weight:600; color:var(--text-main);">${escapeHtml(item.name || '-')}</td>
          <td>
            ${item.url ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener" class="url-truncate" style="color:var(--accent); text-decoration:none;">${escapeHtml(item.url)} ↗</a>` : `<span style="color:var(--text-muted);">${isEn ? '(Last level / no URL)' : '(Último nível / sem URL)'}</span>`}
          </td>
        </tr>
      `).join('');
    } else {
      schemaRows = `
        <tr>
          <td colspan="3" style="text-align:center; padding:14px; color:${bc.hasSchema ? 'var(--good)' : 'var(--warn)'};">
            ${bc.hasSchema
              ? (isEn ? '✓ BreadcrumbList markup detected via Microdata in HTML.' : '✓ Marcação BreadcrumbList identificada via Microdata no HTML.')
              : (isEn ? '⚠️ No BreadcrumbList structured data found via JSON-LD or Microdata.' : '⚠️ Nenhum dado estruturado BreadcrumbList encontrado via JSON-LD ou Microdata.')}
          </td>
        </tr>
      `;
    }

    let frontendTrailHtml = '';
    if (frontendItems.length > 0) {
      frontendTrailHtml = `
        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:6px; padding:10px 14px; background:var(--chip-bg); border:1px solid var(--border); border-radius:6px; margin-top:8px; font-size:14px; color:var(--text-main);">
          ${frontendItems.map((item, idx) => `
            <span style="display:inline-flex; align-items:center; gap:6px;">
              ${item.href ? `<a href="${escapeHtml(item.href)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none; font-weight:600;">${escapeHtml(item.name)}</a>` : `<span style="color:var(--text-main); font-weight:700;">${escapeHtml(item.name)}</span>`}
              ${idx < frontendItems.length - 1 ? '<span style="color:var(--text-muted); opacity:0.6;">›</span>' : ''}
            </span>
          `).join('')}
        </div>
      `;
    } else {
      frontendTrailHtml = `
        <div style="padding:10px; background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.25); border-radius:6px; color:var(--danger); font-size:14px; margin-top:8px;">
          ✕ ${isEn
            ? `No visual/navigation breadcrumb detected on the page frontend (${isContent ? 'REQUIRED for content pages' : 'Optional for general/institutional pages'}).`
            : `Nenhum breadcrumb visual/navegação detectado no frontend da página (${isContent ? 'OBRIGATÓRIO para páginas de conteúdo' : 'Opcional para páginas gerais/institucionais'}).`}
        </div>
      `;
    }

    return `
      <div class="audit-grid">
        <div class="audit-card" style="grid-column: 1 / -1;">
          <div class="audit-card-title">
            <span>${isEn ? 'Breadcrumbs Diagnosis &amp; Compliance Rules' : 'Diagnóstico de Breadcrumbs &amp; Regras de Conformidade'}</span>
            <span class="audit-counter ${badgeClass}">${badgeText}</span>
          </div>
          <div class="audit-card-value">
            <div style="font-size:14px; line-height:1.5; color:var(--text-main);">
              ${escapeHtml(trDynamic(bc.summary) || (isEn ? 'Breadcrumb trail analysis completed.' : 'Análise de migalhas de pão realizada.'))}
            </div>
            <div style="font-size:14px; color:var(--text-muted); margin-top:6px; line-height:1.4;">
              ${isEn
                ? '<strong>SEO Engineering Rule:</strong> <code>BreadcrumbList</code> structured data (Schema.org) is recommended on <em>all pages</em>. On <em>content pages</em> (blog, news, articles), <strong>both</strong> Schema.org and a visible navigable frontend breadcrumb are required.'
                : '<strong>Regra de Engenharia SEO:</strong> Em <em>todas as páginas</em> é recomendada a presença do dado estruturado <code>BreadcrumbList</code> (Schema.org). Em <em>páginas de conteúdo</em> (blog, notícias, artigos), é <strong>obrigatória a presença simultânea</strong> do Schema.org e do Breadcrumb visual navegável no frontend.'}
            </div>
          </div>
        </div>

        <div class="audit-card">
          <div class="audit-card-title">
            <span>1. Schema.org (BreadcrumbList)</span>
            <span class="audit-counter ${bc.hasSchema ? 'counter-good' : 'counter-danger'}">
              ${bc.hasSchema ? `${schemaItems.length || 'Microdata'} item(ns)` : t('missing')}
            </span>
          </div>
          <div class="audit-card-value">
            <div style="font-size:14px; color:var(--text-muted); margin-bottom:8px;">
              ${bc.hasSchema
                ? (isEn ? '✓ BreadcrumbList markup active in source (helps Google SERP sitelinks and URL trail).' : '✓ Marcação BreadcrumbList ativa no código-fonte (facilita sitelinks e trilha de URL no SERP do Google).')
                : (isEn ? '✕ Missing BreadcrumbList markup in JSON-LD / Microdata.' : '✕ Ausência de marcação BreadcrumbList no JSON-LD / Microdata.')}
            </div>
            <table class="audit-table" style="margin-top:6px;">
              <thead>
                <tr>
                  <th style="width:50px;">Pos</th>
                  <th>${isEn ? 'Name (Item)' : 'Nome (Item)'}</th>
                  <th>${isEn ? 'Destination URL' : 'URL de Destino'}</th>
                </tr>
              </thead>
              <tbody>
                ${schemaRows}
              </tbody>
            </table>
          </div>
        </div>

        <div class="audit-card">
          <div class="audit-card-title">
            <span>2. ${isEn ? 'Visual Frontend (DOM)' : 'Frontend Visual (DOM)'}</span>
            <span class="audit-counter ${bc.hasFrontend ? 'counter-good' : (isContent ? 'counter-danger' : 'counter-warn')}">
              ${bc.hasFrontend ? `${frontendItems.length} ${isEn ? 'level(s)' : 'nível(is)'}` : (isContent ? (isEn ? 'Required Missing' : 'Obrigatório Ausente') : t('not_detected'))}
            </span>
          </div>
          <div class="audit-card-value">
            <div style="font-size:14px; color:var(--text-muted);">
              ${bc.hasFrontend
                ? `${isEn ? '✓ Visual navigation element found:' : '✓ Elemento de navegação visual identificado:'} <code>${escapeHtml(bc.frontendElementDesc || 'nav/ol')}</code>`
                : (isContent
                  ? (isEn ? '⚠️ Articles and blog posts require a visible breadcrumb trail for UX and crawlability.' : '⚠️ Páginas de artigos e blogs exigem trilha de migalhas visível para UX e rastreabilidade.')
                  : (isEn ? 'Institutional or homepage without visual breadcrumb.' : 'Páginas institucionais ou homepages sem migalha visual.'))}
            </div>
            ${frontendTrailHtml}
          </div>
        </div>
      </div>
    `;
  }

  function renderEditorialTabHtml() {
    const isEn = getActiveLanguage() === 'en';
    const ed = state.editorial || {};
    const isContent = Boolean(ed.isContentPage);
    const badgeClass = ed.status === 'good' ? 'counter-good' : (ed.status === 'warn' ? 'counter-warn' : (ed.status === 'danger' ? 'counter-danger' : 'counter-neutral'));
    const badgeText = trDynamic(ed.label) || (isContent ? (isEn ? 'Editorial Page' : 'Página Editorial') : (isEn ? 'General Page' : 'Página Geral'));

    const comp = ed.authorComparison || { match: 'none', label: isEn ? 'Not evaluated' : 'Não avaliado', details: '' };
    const compBadgeClass = comp.status === 'good' ? 'counter-good' : (comp.status === 'danger' ? 'counter-danger' : (comp.status === 'warn' ? 'counter-warn' : 'counter-neutral'));

    return `
      <div class="audit-grid">
        <div class="audit-card" style="grid-column: 1 / -1;">
          <div class="audit-card-title">
            <span>${isEn ? 'Editorial Status &amp; E-E-A-T Compliance (Google)' : 'Status Editorial &amp; Conformidade E-E-A-T (Google)'}</span>
            <span class="audit-counter ${badgeClass}">${badgeText}</span>
          </div>
          <div class="audit-card-value">
            <div style="font-size:14px; line-height:1.5; color:var(--text-main);">
              ${escapeHtml(trDynamic(ed.summary) || (isContent
                ? (isEn ? 'Editorial content page evaluated for E-E-A-T compliance.' : 'Página de conteúdo editorial avaliada para conformidade E-E-A-T.')
                : (isEn ? 'This URL does not match an editorial pattern (/blog, /news, /articles) or Article schema.' : 'Esta URL não possui padrão editorial (/blog, /noticias, /artigos) nem schema Article.')))}
            </div>
            <div style="font-size:14px; color:var(--text-muted); margin-top:6px; line-height:1.4;">
              ${isEn
                ? '<strong>Google Search Central Standard:</strong> Articles should clearly display the <strong>Author</strong> on the frontend and in <strong>Schema.org (structured data)</strong> with matching names, link to a bio page with <code>rel="author"</code>, and show transparent publish/update dates.'
                : '<strong>Padrão Google Search Central:</strong> Artigos e matérias devem indicar com clareza o <strong>Autor</strong> no frontend e no <strong>Schema.org (dados estruturados)</strong> com correspondência de identidade, link para página de biografia com <code>rel="author"</code>, e datas de publicação/revisão transparentes.'}
            </div>
          </div>
        </div>

        <!-- CARD 1: AUTOR NO FRONTEND -->
        <div class="audit-card">
          <div class="audit-card-title">
            <span>1. ${isEn ? 'Frontend Author (Visual)' : 'Autor no Frontend (Visual)'}</span>
            <span class="audit-counter ${ed.hasAuthor ? 'counter-good' : (isContent ? 'counter-danger' : 'counter-neutral')}">
              ${ed.hasAuthor ? (isEn ? 'Identified' : 'Identificado') : t('not_detected')}
            </span>
          </div>
          <div class="audit-card-value">
            <div style="font-size:14px; font-weight:700; color:var(--text-main); margin-bottom:4px;">
              ${escapeHtml(trDynamic(ed.authorName) || t('not_detected'))}
            </div>
            <div style="font-size:14px; color:var(--text-muted);">
              ${ed.hasAuthor
                ? `${isEn ? 'Visual DOM element:' : 'Elemento visual no DOM:'} <code>${escapeHtml(ed.authorElementDesc || 'DOM')}</code>`
                : (isContent ? (isEn ? '⚠️ E-E-A-T Warning: No visible author name found in the article body or header.' : '⚠️ Alerta E-E-A-T: Nenhum nome de autor visível no corpo ou cabeçalho do artigo.') : (isEn ? 'Institutional/general page.' : 'Página institucional/geral.'))}
            </div>
          </div>
        </div>

        <!-- CARD 2: AUTOR NO SCHEMA.ORG -->
        <div class="audit-card">
          <div class="audit-card-title">
            <span>2. ${isEn ? 'Author in Schema.org' : 'Autor no Schema.org'}</span>
            <span class="audit-counter ${ed.schemaAuthors && ed.schemaAuthors.length > 0 ? 'counter-good' : (isContent ? 'counter-warn' : 'counter-neutral')}">
              ${ed.schemaAuthors && ed.schemaAuthors.length > 0 ? `${ed.schemaAuthors.length} ${isEn ? 'declared' : 'declarado(s)'}` : t('missing')}
            </span>
          </div>
          <div class="audit-card-value">
            <div style="font-size:14px; font-weight:700; color:var(--text-main); margin-bottom:4px;">
              ${escapeHtml(trDynamic(ed.schemaAuthorName) || (isEn ? 'Not declared in structured data' : 'Não declarado nos dados estruturados'))}
            </div>
            <div style="font-size:14px; color:var(--text-muted); line-height:1.4;">
              ${ed.schemaAuthors && ed.schemaAuthors.length > 0
                ? (isEn ? 'Declared via <code>author</code> property in JSON-LD / Microdata.' : 'Declarado via propriedade <code>author</code> em JSON-LD / Microdata.')
                : (isEn ? 'Recommended to declare the author entity in Article JSON-LD for Google authority signals.' : 'Recomenda-se declarar a entidade do autor no JSON-LD do Artigo para indexação nos sistemas de autoridade do Google.')}
            </div>
          </div>
        </div>

        <!-- CARD 3: VALIDAÇÃO DE COERÊNCIA FRONTEND VS SCHEMA -->
        <div class="audit-card" style="grid-column: 1 / -1;">
          <div class="audit-card-title">
            <span>3. ${isEn ? 'Consistency Check: Frontend vs Schema.org' : 'Validação de Coerência: Frontend vs Schema.org'}</span>
            <span class="audit-counter ${compBadgeClass}">${escapeHtml(trDynamic(comp.label))}</span>
          </div>
          <div class="audit-card-value">
            <div style="font-size:14px; line-height:1.4; color:var(--text-main); margin-bottom:4px;">
              ${escapeHtml(trDynamic(comp.details))}
            </div>
            <div style="font-size:14px; color:var(--text-muted); line-height:1.4;">
              ${isEn
                ? '<strong>E-E-A-T Integrity Guideline:</strong> Search engines compare the author declared in structured data against the visible byline. Mismatched names create conflicting authorship signals.'
                : '<strong>Diretriz de Integridade E-E-A-T:</strong> Motores de busca como o Google comparam o autor declarado no código (dados estruturados) com a assinatura visível aos visitantes. Nomes divergentes geram sinais conflitantes de autoria e reduzem a confiança editorial.'}
            </div>
          </div>
        </div>

        <!-- CARD 4: LINK DE BIO & REL="AUTHOR" -->
        <div class="audit-card">
          <div class="audit-card-title">
            <span>4. ${isEn ? 'Bio Link &amp; rel="author"' : 'Link da Bio &amp; rel="author"'}</span>
            <span class="audit-counter ${ed.hasRelAuthor ? 'counter-good' : (ed.hasAuthorLink ? 'counter-warn' : (isContent ? 'counter-danger' : 'counter-neutral'))}">
              ${ed.hasRelAuthor ? '✓ rel="author" OK' : (ed.hasAuthorLink ? (isEn ? '⚠️ Link without rel="author"' : '⚠️ Link sem rel="author"') : (isEn ? 'No Bio Link' : 'Sem Link de Bio'))}
            </span>
          </div>
          <div class="audit-card-value">
            <div style="font-size:14px; margin-bottom:4px;">
              <strong>${isEn ? 'Detected link:' : 'Link detectado:'}</strong> 
              ${ed.hasAuthorLink ? `<a href="${escapeHtml(ed.authorHref)}" target="_blank" rel="noopener" class="url-truncate" style="color:var(--accent); text-decoration:none;">${escapeHtml(ed.authorHref)} ↗</a>` : `<span style="color:var(--text-muted);">${isEn ? 'No href link associated with author' : 'Nenhum link (href) associado ao autor'}</span>`}
            </div>
            <div style="font-size:14px; color:${ed.hasRelAuthor ? 'var(--good)' : 'var(--warn)'}; line-height:1.4;">
              ${ed.hasRelAuthor
                ? (isEn ? '✓ <code>rel="author"</code> attribute confirmed on &lt;a&gt; tag.' : '✓ Atributo <code>rel="author"</code> confirmado na tag &lt;a&gt; (chancela direta recomendada pelo Google).')
                : (ed.hasAuthorLink ? (isEn ? '⚠️ Link exists, but <strong>missing rel="author" attribute</strong>.' : '⚠️ O link existe, mas <strong>falta o atributo rel="author"</strong>.') : (isEn ? '✕ Link the author to a profile/bio page.' : '✕ Vincule o autor a uma página de perfil/bio.'))}
            </div>
          </div>
        </div>

        <!-- CARD 5: DATAS NO FRONTEND -->
        <div class="audit-card">
          <div class="audit-card-title">
            <span>5. ${isEn ? 'Publish / Update Date' : 'Data de Publicação / Atualização'}</span>
            <span class="audit-counter ${ed.hasDate ? 'counter-good' : (isContent ? 'counter-warn' : 'counter-neutral')}">
              ${ed.hasDate ? (ed.dateType === 'modified' ? (isEn ? 'Updated' : 'Atualizado') : (isEn ? 'Published' : 'Publicado')) : t('not_detected')}
            </span>
          </div>
          <div class="audit-card-value">
            <div style="font-size:14px; font-weight:700; color:var(--text-main); margin-bottom:4px;">
              ${escapeHtml(ed.dateDisplay || (isEn ? 'Date not visible on frontend' : 'Data não visível no frontend'))}
            </div>
            <div style="font-size:14px; color:var(--text-muted); line-height:1.4; margin-top:4px;">
              ${ed.hasDate ? `${isEn ? 'Detected via:' : 'Detectada via:'} <code>${escapeHtml(ed.dateElementDesc || 'DOM')}</code>` : (isEn ? 'Showing publish/revision dates is essential for freshness and trust signals.' : 'Indicar data de publicação/revisão é essencial para frescor e confiabilidade no Google.')}
              ${ed.datePublished && ed.datePublished !== '-' ? `<br><code>datePublished</code>: ${escapeHtml(ed.datePublished)}` : ''}
              ${ed.dateModified && ed.dateModified !== '-' ? `<br><code>dateModified</code>: ${escapeHtml(ed.dateModified)}` : ''}
            </div>
          </div>
        </div>

        <!-- CARD 6: DEPENDÊNCIA DE JAVASCRIPT & CONTAGEM DE PALAVRAS (ESTÁTICO vs DOM) -->
        <div class="audit-card" id="card-content-words" style="grid-column: 1 / -1;">
          <div class="audit-card-title">
            <span>${isEn ? 'JavaScript Dependency for Content Rendering' : 'Dependência de JavaScript na Renderização de Conteúdo'}</span>
            <span class="audit-counter ${state.wordCountComp ? (state.wordCountComp.isHeavyJs ? 'counter-danger' : 'counter-good') : 'counter-neutral'}">
              ${state.wordCountComp ? (state.wordCountComp.isHeavyJs ? `${isEn ? 'High Dependency' : 'Alta Dependência'} (${state.wordCountComp.jsPercent}%)` : `${isEn ? 'Solid Rendering' : 'Renderização Sólida'} (${state.wordCountComp.jsPercent}% JS)`) : (isEn ? 'Not Calculated' : 'Não Calculado')}
            </span>
          </div>
          <div class="audit-card-value">
            ${state.wordCountComp ? `
              <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:10px; margin-bottom:12px;">
                <div style="background:var(--chip-bg); border:1px solid var(--border); border-radius:8px; padding:10px;">
                  <div style="font-size:14px; color:var(--text-muted); font-weight:700;">${isEn ? 'Raw Server HTML (No JS)' : 'HTML Puro do Servidor (Sem JS)'}</div>
                  <div style="font-size:18px; font-weight:800; color:var(--text-main); margin-top:2px;">
                    ${state.wordCountComp.staticWords} <span style="font-size:14px; font-weight:400; color:var(--text-muted);">${isEn ? 'words' : 'palavras'}</span>
                  </div>
                </div>
                <div style="background:var(--chip-bg); border:1px solid var(--border); border-radius:8px; padding:10px;">
                  <div style="font-size:14px; color:var(--text-muted); font-weight:700;">${isEn ? 'Final Rendered DOM (With JS)' : 'DOM Final Renderizado (Com JS)'}</div>
                  <div style="font-size:18px; font-weight:800; color:var(--accent); margin-top:2px;">
                    ${state.wordCountComp.renderedWords} <span style="font-size:14px; font-weight:400; color:var(--text-muted);">${isEn ? 'words' : 'palavras'}</span>
                  </div>
                </div>
                <div style="background:var(--chip-bg); border:1px solid var(--border); border-radius:8px; padding:10px;">
                  <div style="font-size:14px; color:var(--text-muted); font-weight:700;">${isEn ? 'Difference / JS Dependency' : 'Diferença / Dependência JS'}</div>
                  <div style="font-size:18px; font-weight:800; color:${state.wordCountComp.isHeavyJs ? 'var(--danger)' : 'var(--good)'}; margin-top:2px;">
                    +${state.wordCountComp.diff} ${isEn ? 'words' : 'palavras'} (${state.wordCountComp.jsPercent}%)
                  </div>
                </div>
              </div>
              ${state.wordCountComp.isHeavyJs ? `
                <div style="background:rgba(239,68,68,0.1); border:1px solid var(--danger); border-radius:8px; padding:10px 14px; font-size:14px; color:var(--danger); line-height:1.4;">
                  🚨 ${isEn
                    ? '<strong>SEO Warning:</strong> Over 40% of words on this page are injected exclusively via client-side JavaScript (CSR). Crawlers with strict JS budgets may index only a fraction of the text.'
                    : '<strong>Atenção para SEO:</strong> Mais de 40% das palavras desta página são injetadas exclusivamente via JavaScript pelo navegador do cliente (CSR - Client-Side Rendering). Crawlers com orçamento restrito ou sem execução completa de JS podem indexar apenas uma fração do conteúdo textual.'}
                </div>
              ` : `
                <div style="background:rgba(16,185,129,0.1); border:1px solid var(--good); border-radius:8px; padding:10px 14px; font-size:14px; color:var(--good); line-height:1.4;">
                  ✓ ${isEn
                    ? '<strong>Great for SEO:</strong> The vast majority of textual content is statically rendered in the initial server HTML, enabling immediate indexing and maximum crawl efficiency.'
                    : '<strong>Excelente para SEO:</strong> A vasta maioria do conteúdo textual já vem renderizada de forma estática diretamente no HTML inicial enviado pelo servidor, permitindo indexação imediata e máxima eficiência de rastreamento.'}
                </div>
              `}
              <div style="margin-top:10px; display:flex; justify-content:flex-end;">
                <button type="button" class="action-btn action-btn-secondary" id="btn-calc-word-diff" style="font-size:14px; padding:4px 10px; cursor:pointer;">
                  ${isEn ? '🔄 Recalculate Difference' : '🔄 Recalcular Diferença'}
                </button>
              </div>
            ` : `
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                <div style="font-size:14px; color:var(--text-muted); line-height:1.4; flex:1; min-width:260px;">
                  ${isEn
                    ? 'Compares raw server HTML word count against the final browser-rendered DOM to diagnose Client-Side Rendering (CSR) dependency.'
                    : 'Compara a contagem de palavras do HTML bruto enviado pelo servidor contra o DOM final renderizado no navegador para diagnosticar dependência de Client-Side Rendering (CSR).'}
                </div>
                <button type="button" class="action-btn action-btn-primary" id="btn-calc-word-diff" style="font-size:14px; padding:6px 14px; cursor:pointer;">
                  ${isEn ? '⚡ Calculate JS Dependency' : '⚡ Calcular Dependência de JS'}
                </button>
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }

  function renderModalContent() {
    const body = shadowRoot.getElementById('modal-content-area') || shadowRoot.getElementById('modal-content-body');
    if (!body) return;

    if (!state.domDiagnostics || state.domDiagnostics.totalElements === 0) {
      runAdvancedDiagnostics();
    }

    body.innerHTML = `
      <!-- TAB ACHADOS -->
      <div class="tab-pane ${activeModalTabId === 'tab-findings' ? 'active' : ''}" id="tab-findings">
        ${renderFindingsTabHtml()}
      </div>

      <!-- TAB 1: METATAGS -->
      <div class="tab-pane ${activeModalTabId === 'tab-meta' ? 'active' : ''}" id="tab-meta">
        <div class="audit-grid">
          <div class="audit-card" id="card-meta-status">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'HTTP Status &amp; Redirects' : 'Status HTTP &amp; Redirecionamento'}</span>
              <span class="audit-counter ${state.hasRedirect ? 'counter-warn' : 'counter-good'}">
                ${state.hasRedirect ? `${state.redirectCount} Redirect(s)` : t('direct_access')}
              </span>
            </div>
            <div class="audit-card-value">
              ${state.hasRedirect ? `
                <div style="color:var(--warn); font-weight:700; margin-bottom:4px;">
                  ⚠️ ${getActiveLanguage() === 'en' ? 'Redirect detected during navigation!' : 'Redirecionamento detectado na navegação!'}
                </div>
                <div style="font-size:14px; line-height:1.4;">
                  ${getActiveLanguage() === 'en'
                    ? `The page performed <strong>${state.redirectCount}</strong> redirect hop(s) (301/302) to reach the final URL (accumulated latency: <strong>${state.redirectDuration}ms</strong>).`
                    : `A página realizou <strong>${state.redirectCount}</strong> salto(s) de redirecionamento (301/302) até a URL final (latência acumulada: <strong>${state.redirectDuration}ms</strong>).`}
                </div>
                <div style="font-size:14px; color:var(--text-muted); margin-top:4px;">
                  ${getActiveLanguage() === 'en'
                    ? 'SEO Tip: Update internal links and sitemaps to point directly to the final canonical URL to preserve crawl budget and reduce TTFB.'
                    : 'Dica SEO: Atualize links internos e sitemaps para a URL canônica final para não consumir crawl budget e reduzir o TTFB.'}
                </div>
              ` : `
                <div style="color:var(--good); font-weight:600;">
                  ✓ 200 OK — ${getActiveLanguage() === 'en' ? 'Direct URL access with zero redirect hops.' : 'Acesso direto à URL sem nenhum salto de redirecionamento.'}
                </div>
              `}
            </div>
          </div>

          <div class="audit-card" id="card-meta-ssl">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'SSL Certificate &amp; HTTPS Security' : 'Certificado SSL &amp; Segurança HTTPS'}</span>
              <span class="audit-counter ${!state.ssl.isHttps || !state.ssl.valid ? 'counter-danger' : (state.ssl.mixedContentCount > 0 || (state.ssl.daysRemaining !== null && state.ssl.daysRemaining < 15) ? 'counter-warn' : (state.ssl.securityHeaders && state.ssl.securityHeaders.score < 2 ? 'counter-warn' : 'counter-good'))}">
                ${state.ssl.loading ? (getActiveLanguage() === 'en' ? 'Checking...' : 'Verificando...') : (!state.ssl.isHttps ? (getActiveLanguage() === 'en' ? 'INSECURE (HTTP)' : 'INSEGURO (HTTP)') : (!state.ssl.valid ? t('invalid').toUpperCase() : (state.ssl.mixedContentCount > 0 ? (getActiveLanguage() === 'en' ? 'MIXED CONTENT' : 'CONTEÚDO MISTO') : (state.ssl.securityHeaders ? `${state.ssl.securityHeaders.score}/4 HEADERS` : (getActiveLanguage() === 'en' ? 'SECURE & VALID' : 'SEGURO & VÁLIDO')))))}
              </span>
            </div>
            <div class="audit-card-value">
              ${!state.ssl.isHttps ? `
                <div style="color:var(--danger); font-weight:700; margin-bottom:4px;">
                  🚫 ${getActiveLanguage() === 'en' ? 'Insecure Connection: Plain HTTP without encryption!' : 'Conexão Insegura: HTTP puro sem criptografia!'}
                </div>
                <div style="font-size:14px; line-height:1.4;">
                  ${getActiveLanguage() === 'en' ? 'Google treats HTTPS as a core indexing and trust signal (Page Experience). Migrate this domain to HTTPS.' : 'O Google considera HTTPS como fator fundamental de indexação e confiança (Page Experience). Migre o domínio para HTTPS.'}
                </div>
              ` : `
                <div style="display:flex; flex-direction:column; gap:6px; font-size:14px; line-height:1.4;">
                  <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px; padding-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.08);">
                    <div><strong>${getActiveLanguage() === 'en' ? 'Certificate Status:' : 'Status do Certificado:'}</strong> <span style="color:${state.ssl.valid ? 'var(--good)' : 'var(--danger)'}; font-weight:600;">${escapeHtml(trDynamic(state.ssl.statusText))}</span></div>
                    <div>
                      <strong>${getActiveLanguage() === 'en' ? 'TLS Version:' : 'Versão do TLS:'}</strong>
                      <span style="color:${state.ssl.tlsGrade === 'danger' ? 'var(--danger)' : 'var(--good)'}; font-weight:700;">
                        ${escapeHtml(state.ssl.tlsVersion || 'TLS 1.3')}
                      </span>
                      <span style="font-size:14px; padding:1px 5px; border-radius:4px; margin-left:4px; font-weight:700; background:${state.ssl.tlsGrade === 'danger' ? 'var(--rx-red-3)' : 'var(--rx-green-3)'}; color:${state.ssl.tlsGrade === 'danger' ? 'var(--danger)' : 'var(--good)'};">
                        ${state.ssl.tlsGrade === 'excellent' ? 'TLS 1.3' : (state.ssl.tlsGrade === 'good' ? (getActiveLanguage() === 'en' ? 'Secure' : 'Seguro') : (state.ssl.tlsGrade === 'danger' ? (getActiveLanguage() === 'en' ? 'Deprecated' : 'Obsoleto') : (getActiveLanguage() === 'en' ? 'Active' : 'Ativo')))}
                      </span>
                    </div>
                  </div>

                  ${state.ssl.tlsRecommendation ? `
                    <div style="background:rgba(255,255,255,0.03); border-left:3px solid ${state.ssl.tlsGrade === 'danger' ? 'var(--danger)' : (state.ssl.tlsGrade === 'excellent' ? 'var(--good)' : 'var(--accent)')}; padding:6px 8px; border-radius:0 6px 6px 0; font-size:14px; color:var(--text-muted); line-height:1.4;">
                      <strong style="color:var(--text-main);">${getActiveLanguage() === 'en' ? 'TLS Analysis:' : 'Análise de TLS:'}</strong> ${escapeHtml(trDynamic(state.ssl.tlsRecommendation))}
                    </div>
                  ` : ''}

                  <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">
                    <div><strong>${getActiveLanguage() === 'en' ? 'Issuer:' : 'Emissor:'}</strong> ${escapeHtml(state.ssl.issuer || (getActiveLanguage() === 'en' ? 'Checking...' : 'Verificando...'))}</div>
                    ${state.ssl.expiresAt ? `
                      <div><strong>${getActiveLanguage() === 'en' ? 'Expiration:' : 'Expiração:'}</strong> ${escapeHtml(new Date(state.ssl.expiresAt).toLocaleDateString(getActiveLanguage() === 'en' ? 'en-US' : 'pt-BR'))} ${state.ssl.daysRemaining !== null ? `(${state.ssl.daysRemaining} ${getActiveLanguage() === 'en' ? 'days remaining' : 'dias restantes'})` : ''}</div>
                    ` : '<div></div>'}
                  </div>

                  <div><strong>${getActiveLanguage() === 'en' ? 'Mixed Content:' : 'Conteúdo Misto:'}</strong> ${state.ssl.mixedContentCount === 0 ? `<span style="color:var(--good)">✓ ${getActiveLanguage() === 'en' ? '0 insecure HTTP resources' : '0 recursos HTTP inseguros'}</span>` : `<span style="color:var(--warn); font-weight:700;">⚠️ ${state.ssl.mixedContentCount} ${getActiveLanguage() === 'en' ? 'HTTP resource(s) detected' : 'recurso(s) HTTP detectado(s)'}</span>`}</div>

                  ${state.ssl.securityHeaders ? `
                    <div style="margin-top:8px; padding:10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:8px; display:flex; flex-direction:column; gap:8px;">
                      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:6px;">
                        <span style="font-weight:700; color:var(--text-main); font-size:14px; display:flex; align-items:center; gap:6px;">
                          🛡️ ${getActiveLanguage() === 'en' ? 'Security Headers' : 'Cabeçalhos de Segurança (Security Headers)'}
                        </span>
                        <span style="font-size:14px; padding:2px 7px; border-radius:4px; font-weight:700; background:${state.ssl.securityHeaders.score >= 3 ? 'var(--rx-green-3)' : (state.ssl.securityHeaders.score >= 2 ? 'var(--rx-amber-3)' : 'var(--rx-red-3)')}; color:${state.ssl.securityHeaders.score >= 3 ? 'var(--good)' : (state.ssl.securityHeaders.score >= 2 ? 'var(--warn)' : 'var(--danger)')};">
                          ${state.ssl.securityHeaders.score}/${state.ssl.securityHeaders.total} ${getActiveLanguage() === 'en' ? 'Active Protections' : 'Proteções Ativas'}
                        </span>
                      </div>

                      <!-- 1. ClickJacking Protection -->
                      <div style="font-size:14px; line-height:1.4;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                          <strong>ClickJacking Protection:</strong>
                          <span style="color:${state.ssl.securityHeaders.clickjacking.protected ? 'var(--good)' : 'var(--danger)'}; font-weight:600;">
                            ${state.ssl.securityHeaders.clickjacking.protected ? (getActiveLanguage() === 'en' ? '✓ Protected' : '✓ Protegido') : (getActiveLanguage() === 'en' ? '🚫 Vulnerable' : '🚫 Vulnerável')}
                          </span>
                        </div>
                        <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                          ${state.ssl.securityHeaders.clickjacking.protected ? `
                            ${getActiveLanguage() === 'en' ? 'Configured via:' : 'Configurado via:'} <code>${escapeHtml(state.ssl.securityHeaders.clickjacking.mechanism || state.ssl.securityHeaders.clickjacking.value)}</code>
                          ` : `
                            ${getActiveLanguage() === 'en' ? 'Missing. Recommendation:' : 'Ausente. Recomendação:'} <code>Content-Security-Policy: frame-ancestors 'none'</code> ${getActiveLanguage() === 'en' ? 'or' : 'ou'} <code>X-Frame-Options: DENY</code>
                          `}
                        </div>
                      </div>

                      <!-- 2. Content Type Sniffing -->
                      <div style="font-size:14px; line-height:1.4; border-top:1px solid rgba(255,255,255,0.05); padding-top:6px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                          <strong>MIME Type Sniffing:</strong>
                          <span style="color:${state.ssl.securityHeaders.contentSniffing.protected ? 'var(--good)' : 'var(--warn)'}; font-weight:600;">
                            ${state.ssl.securityHeaders.contentSniffing.protected ? (getActiveLanguage() === 'en' ? '✓ Active (nosniff)' : '✓ Ativo (nosniff)') : `⚠️ ${t('missing')}`}
                          </span>
                        </div>
                        <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                          ${state.ssl.securityHeaders.contentSniffing.protected ? `
                            <code>X-Content-Type-Options: nosniff</code> ${getActiveLanguage() === 'en' ? 'is active to prevent malicious MIME sniffing.' : 'ativo para impedir sniffing malicioso de MIME.'}
                          ` : `
                            ${getActiveLanguage() === 'en' ? 'Recommended to add header' : 'Recomendado adicionar o cabeçalho'} <code>X-Content-Type-Options: nosniff</code>.
                          `}
                        </div>
                      </div>

                      <!-- 3. Content-Security-Policy (CSP) Directives -->
                      <div style="font-size:14px; line-height:1.4; border-top:1px solid rgba(255,255,255,0.05); padding-top:6px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                          <strong>Content-Security-Policy (CSP):</strong>
                          <span style="color:${state.ssl.securityHeaders.csp.active ? (state.ssl.securityHeaders.csp.directivesMissing?.length === 0 ? 'var(--good)' : 'var(--warn)') : 'var(--warn)'}; font-weight:600;">
                            ${state.ssl.securityHeaders.csp.active ? (state.ssl.securityHeaders.csp.directivesMissing?.length === 0 ? (getActiveLanguage() === 'en' ? '✓ Complete CSP' : '✓ CSP Completo') : (getActiveLanguage() === 'en' ? '⚠️ Partial CSP' : '⚠️ CSP Parcial')) : `⚠️ ${t('missing')}`}
                          </span>
                        </div>
                        <div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:4px;">
                          ${['script-src', 'object-src', 'base-uri', 'frame-src', 'frame-ancestors'].map(dir => {
                            const isPresent = state.ssl.securityHeaders.csp.directivesPresent?.includes(dir);
                            return `
                              <span style="font-size:14px; padding:1px 6px; border-radius:4px; font-family:monospace; background:${isPresent ? 'var(--rx-green-3)' : 'var(--rx-red-3)'}; color:${isPresent ? 'var(--good)' : 'var(--danger)'}; border:1px solid ${isPresent ? 'var(--good)' : 'var(--danger)'};">
                                ${isPresent ? '✓' : '✗'} ${dir}
                              </span>
                            `;
                          }).join('')}
                        </div>
                        ${state.ssl.securityHeaders.csp.directivesMissing && state.ssl.securityHeaders.csp.directivesMissing.length > 0 ? `
                          <div style="font-size:14px; color:var(--text-muted); margin-top:4px; line-height:1.3;">
                            ${getActiveLanguage() === 'en' ? 'Missing recommended directives:' : 'Diretivas recomendadas faltantes:'} <code>${escapeHtml(state.ssl.securityHeaders.csp.directivesMissing.join(', '))}</code> (${getActiveLanguage() === 'en' ? 'or inherited via' : 'ou herança via'} <code>default-src</code>).
                          </div>
                        ` : ''}
                      </div>

                      <!-- 4. HSTS & Strict-Transport-Security -->
                      <div style="font-size:14px; line-height:1.4; border-top:1px solid rgba(255,255,255,0.05); padding-top:6px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                          <strong>Strict-Transport-Security (HSTS):</strong>
                          <span style="color:${state.ssl.hsts ? 'var(--good)' : 'var(--warn)'}; font-weight:600;">
                            ${state.ssl.hsts ? (getActiveLanguage() === 'en' ? '✓ HSTS Active' : '✓ HSTS Ativo') : `⚠️ ${t('missing')}`}
                          </span>
                        </div>
                        ${state.ssl.hstsHeader ? `
                          <div style="font-size:14px; color:var(--text-muted); margin-top:2px; font-family:monospace; word-break:break-all;">
                            ${escapeHtml(state.ssl.hstsHeader)}
                          </div>
                        ` : `
                          <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                            ${getActiveLanguage() === 'en' ? 'Recommended to configure' : 'Recomendado configurar'} <code>Strict-Transport-Security: max-age=31536000; includeSubDomains</code>.
                          </div>
                        `}
                      </div>
                    </div>
                  ` : `
                    <div><strong>HSTS:</strong> ${state.ssl.hsts ? `<span style="color:var(--good)">✓ ${getActiveLanguage() === 'en' ? 'Active (Strict-Transport-Security detected)' : 'Ativo (Strict-Transport-Security detectado)'}</span>` : `<span style="color:var(--warn)">⚠️ ${getActiveLanguage() === 'en' ? 'Missing (Recommended to configure HSTS header)' : 'Ausente (Recomendado configurar cabeçalho HSTS)'}</span>`}</div>
                  `}
                </div>
              `}
            </div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'HTTP Compression &amp; Caching (Network Performance)' : 'Compressão &amp; Caching HTTP (Performance de Rede)'}</span>
              <span class="audit-counter ${state.networkPerf?.compression?.status === 'good' ? 'counter-good' : (state.networkPerf?.compression?.status === 'warn' ? 'counter-warn' : 'counter-danger')}">
                ${state.networkPerf?.compression?.isCompressed ? `${(state.networkPerf.compression.encoding || (getActiveLanguage() === 'en' ? 'COMPRESSED' : 'COMPRIMIDO')).toUpperCase()} (${state.networkPerf.compression.ratio})` : (getActiveLanguage() === 'en' ? 'UNCOMPRESSED' : 'SEM COMPRESSÃO')}
              </span>
            </div>
            <div class="audit-card-value">
              <div style="display:flex; flex-direction:column; gap:8px; font-size:14px; line-height:1.4;">
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px; padding-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.08);">
                  <div>
                    <strong>${getActiveLanguage() === 'en' ? 'Compression (Content-Encoding):' : 'Compressão (Content-Encoding):'}</strong>
                    <span style="color:${state.networkPerf?.compression?.isCompressed ? 'var(--good)' : 'var(--danger)'}; font-weight:700; margin-left:4px;">
                      ${escapeHtml(state.networkPerf?.compression?.encoding || (getActiveLanguage() === 'en' ? 'None' : 'Nenhum'))}
                    </span>
                    ${state.networkPerf?.compression?.ratio !== '0%' ? `
                      <span style="font-size:14px; padding:1px 6px; border-radius:4px; font-weight:700; background:var(--rx-green-3); color:var(--good); margin-left:4px;">
                        -${state.networkPerf.compression.ratio}
                      </span>
                    ` : ''}
                  </div>
                  <div>
                    <strong>${getActiveLanguage() === 'en' ? 'Transferred / Decoded Size:' : 'Tamanho Transferido / Decodificado:'}</strong>
                    <span>${state.networkPerf?.compression?.encodedFormatted || '-'} / ${state.networkPerf?.compression?.decodedFormatted || '-'}</span>
                  </div>
                </div>

                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">
                  <div>
                    <strong>${getActiveLanguage() === 'en' ? 'Last-Modified Header:' : 'Cabeçalho Last-Modified:'}</strong>
                    <span style="color:${state.networkPerf?.lastModified?.hasHeader ? 'var(--good)' : 'var(--text-muted)'};">
                      ${escapeHtml(trDynamic(state.networkPerf?.lastModified?.date) || (getActiveLanguage() === 'en' ? 'Not declared' : 'Não declarado'))}
                    </span>
                  </div>
                  <div>
                    <strong>${getActiveLanguage() === 'en' ? 'ETag (Conditional Validation):' : 'ETag (Validação Condicional):'}</strong>
                    <code>${escapeHtml(trDynamic(state.networkPerf?.caching?.etag) || t('missing'))}</code>
                  </div>
                </div>

                <div style="padding-top:6px; border-top:1px solid rgba(255,255,255,0.05);">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong>Cache-Control:</strong>
                    <span style="font-size:14px; padding:2px 7px; border-radius:4px; font-weight:700; background:${state.networkPerf?.caching?.status === 'good' ? 'var(--rx-green-3)' : (state.networkPerf?.caching?.status === 'warn' ? 'var(--rx-amber-3)' : 'var(--rx-red-3)')}; color:${state.networkPerf?.caching?.status === 'good' ? 'var(--good)' : (state.networkPerf?.caching?.status === 'warn' ? 'var(--warn)' : 'var(--danger)')};">
                      ${escapeHtml(trDynamic(state.networkPerf?.caching?.summary) || (getActiveLanguage() === 'en' ? 'Default' : 'Padrão'))}
                    </span>
                  </div>
                  <div style="font-size:14px; color:var(--text-muted); margin-top:3px; font-family:monospace; word-break:break-all;">
                    ${escapeHtml(trDynamic(state.networkPerf?.caching?.cacheControl) || t('missing'))}
                  </div>
                  ${state.networkPerf?.caching?.recommendation ? `
                    <div style="font-size:14px; color:var(--text-muted); margin-top:4px;">
                      💡 ${escapeHtml(trDynamic(state.networkPerf.caching.recommendation))}
                    </div>
                  ` : ''}
                </div>
              </div>
            </div>
          </div>

          <!-- Estrutura & Complexidade do DOM (Lighthouse Standard) -->
          <div class="audit-card">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'DOM Structure &amp; Complexity (Tree Size)' : 'Estrutura &amp; Complexidade do DOM (Tamanho da Árvore)'}</span>
              <span class="audit-counter ${state.domDiagnostics?.status === 'good' ? 'counter-good' : (state.domDiagnostics?.status === 'warn' ? 'counter-warn' : 'counter-danger')}">
                ${state.domDiagnostics?.totalElements || 0} ${getActiveLanguage() === 'en' ? 'nodes' : 'nós'} | ${getActiveLanguage() === 'en' ? 'Depth' : 'Prof'}: ${state.domDiagnostics?.maxDepth || 0}
              </span>
            </div>
            <div class="audit-card-value">
              <div style="display:flex; flex-direction:column; gap:6px; font-size:14px; line-height:1.4;">
                <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:8px; padding-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.08);">
                  <div>
                    <strong>${getActiveLanguage() === 'en' ? 'Total Elements:' : 'Total de Elementos:'}</strong>
                    <span style="color:${state.domDiagnostics?.totalElements > 1400 ? 'var(--danger)' : (state.domDiagnostics?.totalElements > 800 ? 'var(--warn)' : 'var(--good)')}; font-weight:700;">
                      ${state.domDiagnostics?.totalElements || 0}
                    </span>
                    <span style="font-size:14px; color:var(--text-muted);"> (${getActiveLanguage() === 'en' ? 'Target' : 'Meta'}: &lt;800)</span>
                  </div>
                  <div>
                    <strong>${getActiveLanguage() === 'en' ? 'Max Depth:' : 'Profundidade Máx:'}</strong>
                    <span style="color:${state.domDiagnostics?.maxDepth >= 32 ? 'var(--danger)' : 'var(--good)'}; font-weight:700;">
                      ${state.domDiagnostics?.maxDepth || 0} ${getActiveLanguage() === 'en' ? 'levels' : 'níveis'}
                    </span>
                    <span style="font-size:14px; color:var(--text-muted);"> (${getActiveLanguage() === 'en' ? 'Target' : 'Meta'}: &lt;32)</span>
                  </div>
                  <div>
                    <strong>${getActiveLanguage() === 'en' ? 'Max Child Nodes:' : 'Nós Filhos Máx:'}</strong>
                    <span style="font-weight:700;">${state.domDiagnostics?.maxChildren || 0}</span>
                    <span style="font-size:14px; color:var(--text-muted);"> (${escapeHtml(state.domDiagnostics?.maxChildrenTag || '')})</span>
                  </div>
                </div>

                ${state.domDiagnostics?.deepestSelector ? `
                  <div style="font-size:14px; color:var(--text-muted);">
                    <strong>${getActiveLanguage() === 'en' ? 'Deepest Chain:' : 'Cadeia Mais Profunda:'}</strong> <code>${escapeHtml(state.domDiagnostics.deepestSelector)}</code>
                  </div>
                ` : ''}

                <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                  💡 ${escapeHtml(trDynamic(state.domDiagnostics?.recommendation) || '')}
                </div>
              </div>
            </div>
          </div>

          <div class="audit-card" id="card-meta-doctype">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'Doctype (HTML Document Type)' : 'Doctype (Tipo de Documento HTML)'}</span>
              <span class="audit-counter ${state.doctype?.status === 'good' ? 'counter-good' : (state.doctype?.status === 'warn' ? 'counter-warn' : 'counter-danger')}">
                ${escapeHtml(state.doctype?.type || 'HTML5')}
              </span>
            </div>
            <div class="audit-card-value">
              ${state.doctype?.declared ? `
                <div style="font-size:14px; line-height:1.4;">
                  ${getActiveLanguage() === 'en' ? 'Declaration:' : 'Declaração:'} <code>${escapeHtml(state.doctype.summary)}</code>
                </div>
                <div style="font-size:14px; color:var(--text-muted); margin-top:4px;">
                  ${state.doctype.status === 'good'
                    ? (getActiveLanguage() === 'en' ? '✓ Modern Standards Mode (HTML5) active. Standard browser rendering without quirks mode.' : '✓ Modo Standard moderno (HTML5) ativado. Renderização padrão do navegador sem quirks mode.')
                    : (getActiveLanguage() === 'en' ? '⚠️ Legacy Doctype detected. Recommended to migrate to simple <!DOCTYPE html>.' : '⚠️ Doctype legado detectado. Recomenda-se migrar para <!DOCTYPE html> simples.')}
                </div>
              ` : `
                <div style="color:var(--danger); font-weight:700; margin-bottom:4px;">
                  🚫 ${getActiveLanguage() === 'en' ? 'Doctype missing — Document in Quirks Mode!' : 'Doctype ausente — Documento em Quirks Mode!'}
                </div>
                <div style="font-size:14px; line-height:1.4;">
                  ${getActiveLanguage() === 'en'
                    ? 'Missing <code>&lt;!DOCTYPE html&gt;</code> on the first line causes browsers to render in Quirks Mode, hurting layout, performance, and technical quality signals.'
                    : 'A ausência da tag <code>&lt;!DOCTYPE html&gt;</code> na primeira linha do HTML faz os navegadores renderizarem a página em modo de compatibilidade retrógrada (Quirks Mode), prejudicando layout, performance e sinais de qualidade técnica do Googlebot.'}
                </div>
              `}
            </div>
          </div>

          <div class="audit-card" id="card-meta-lang">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'HTML Language &amp; Hreflang (Internationalization)' : 'Idioma HTML &amp; Hreflang (Internacionalização)'}</span>
              <span class="audit-counter ${state.lang?.status === 'good' ? 'counter-good' : (state.lang?.status === 'warn' ? 'counter-warn' : 'counter-danger')}">
                ${state.lang?.hasLang ? `lang="${state.lang.code}" (${state.lang.hreflangCount}x hreflang)` : (getActiveLanguage() === 'en' ? 'LANG MISSING' : 'LANG AUSENTE')}
              </span>
            </div>
            <div class="audit-card-value">
              ${!state.lang?.hasLang ? `
                <div style="color:var(--danger); font-weight:700; margin-bottom:4px;">
                  🚫 ${getActiveLanguage() === 'en' ? 'lang attribute missing on &lt;html&gt; tag!' : 'Atributo lang ausente na tag &lt;html&gt;!'}
                </div>
                <div style="font-size:14px; line-height:1.4;">
                  ${getActiveLanguage() === 'en'
                    ? 'The <code>lang</code> attribute helps search engines identify the primary content language and supports screen readers (WCAG). Add e.g. <code>&lt;html lang="en"&gt;</code>.'
                    : 'O atributo <code>lang</code> é indispensável para motores de busca identificarem o idioma principal do conteúdo e para leitores de tela de acessibilidade (WCAG). Adicione por exemplo <code>&lt;html lang="pt-BR"&gt;</code>.'}
                </div>
              ` : `
                <div style="display:flex; flex-direction:column; gap:4px; font-size:14px; line-height:1.4;">
                  <div>
                    <strong>${getActiveLanguage() === 'en' ? 'Primary Language:' : 'Idioma Principal:'}</strong>
                    <span style="color:${state.lang.langValidation?.status === 'danger' ? 'var(--danger)' : (state.lang.langValidation?.status === 'warn' ? 'var(--warn)' : 'var(--good)')}; font-weight:600;">
                      <code>lang="${escapeHtml(state.lang.code)}"</code>
                    </span>
                    ${state.lang.langValidation?.issue ? `<div style="font-size:13px; color:${state.lang.langValidation.status === 'danger' ? 'var(--danger)' : 'var(--warn)'}; margin-top:2px;">⚠️ ${escapeHtml(state.lang.langValidation.issue)}</div>` : ''}
                  </div>
                  <div><strong>${getActiveLanguage() === 'en' ? 'Hreflang Tags:' : 'Tags Hreflang:'}</strong> ${state.lang.hreflangCount > 0 ? `<span style="color:${(state.lang.invalidHreflangs?.length > 0) ? 'var(--danger)' : ((state.lang.nonCanonicalHreflangs?.length > 0) ? 'var(--warn)' : 'var(--good)')}; font-weight:600;">${state.lang.hreflangCount} ${getActiveLanguage() === 'en' ? 'alternate hreflang(s) detected' : 'alternate hreflang(s) detectada(s)'}</span>` : `<span style="color:var(--text-muted)">${getActiveLanguage() === 'en' ? 'No hreflang tags (typical for single-language sites)' : 'Nenhuma tag hreflang (Típico em sites mono-idioma)'}</span>`}</div>
                  ${state.lang.hreflangs.length > 0 ? `
                    <div style="margin-top:6px; max-height:140px; overflow-y:auto; font-size:14px;">
                      ${state.lang.hreflangs.map(h => {
                        const v = h.validation || { status: 'good', issue: '' };
                        const badgeColor = v.status === 'danger' ? 'var(--danger)' : (v.status === 'warn' ? 'var(--warn)' : 'var(--good)');
                        return `
                        <div style="padding:3px 0; border-bottom:1px solid rgba(255,255,255,0.05); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                          <strong style="color:${badgeColor};">[${escapeHtml(h.code)}]</strong> <code>${escapeHtml(h.href)}</code>
                          ${v.issue ? `<div style="font-size:12px; color:${badgeColor}; padding-left:8px;">↳ ${escapeHtml(v.issue)}</div>` : ''}
                        </div>`;
                      }).join('')}
                    </div>
                    <div style="margin-top:8px;">
                      <button type="button" class="action-btn action-btn-secondary" id="btn-validate-hreflang-returns" style="font-size:var(--fs-small); padding:6px 12px; min-height:var(--target-secondary); cursor:pointer; display:inline-flex; align-items:center; gap:6px;" title="${getActiveLanguage() === 'en' ? 'Check whether alternate language pages link back to this URL (Google requirement)' : 'Verificar se as páginas em outros idiomas possuem link de retorno confirmatório para esta URL (exigência oficial do Google)'}">
                        ${state.hreflangValidation ? (getActiveLanguage() === 'en' ? '🔄 Re-validate Return Links' : '🔄 Revalidar Return Links') : (getActiveLanguage() === 'en' ? '🔄 Validate Return Links (Bidirectional Hreflang)' : '🔄 Validar Return Links (Hreflang Bidirecional)')}
                      </button>
                    </div>
                    <div id="hreflang-validation-slot">
                      ${state.hreflangValidation ? renderHreflangValidationHtml(state.hreflangValidation) : ''}
                    </div>
                  ` : ''}
                </div>
              `}
            </div>
          </div>

          <div class="audit-card" id="card-meta-charset">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'Content-Type &amp; Encoding (Charset)' : 'Content-Type &amp; Codificação (Charset)'}</span>
              <span class="audit-counter ${state.contentType?.status === 'good' ? 'counter-good' : (state.contentType?.status === 'warn' ? 'counter-warn' : 'counter-danger')}">
                ${escapeHtml(state.contentType?.label || 'UTF-8')}
              </span>
            </div>
            <div class="audit-card-value">
              <div style="display:flex; flex-direction:column; gap:4px; font-size:14px; line-height:1.4;">
                <div><strong>${getActiveLanguage() === 'en' ? 'Detected Charset:' : 'Charset Detectado:'}</strong> <span style="color:${state.contentType?.status === 'good' ? 'var(--good)' : 'var(--warn)'}; font-weight:600;">${escapeHtml(state.contentType?.charset || 'UTF-8')}</span></div>
                <div><strong>MIME Type:</strong> <code>${escapeHtml(state.contentType?.mimeType || 'text/html')}</code></div>
                ${state.contentType?.httpEquivContent ? `
                  <div><strong>Meta http-equiv:</strong> <code>${escapeHtml(state.contentType.httpEquivContent)}</code></div>
                ` : ''}
                <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                  ${state.contentType?.isUtf8
                    ? (getActiveLanguage() === 'en' ? '✓ Universal UTF-8 encoding active (full support for accented characters and emojis without mojibake).' : '✓ Codificação UTF-8 padrão universal para a web (suporte total a caracteres acentuados e emojis sem problemas de moji-bake).')
                    : (getActiveLanguage() === 'en' ? '⚠️ Non-UTF-8 encoding detected. Recommended to migrate to UTF-8 to avoid indexing issues with special characters.' : '⚠️ Codificação diferente de UTF-8. Recomendado migrar para UTF-8 para evitar problemas de indexação de caracteres especiais.')}
                </div>
              </div>
            </div>
          </div>

          <div class="audit-card" id="card-meta-social">
            <div class="audit-card-title">
              <span>Social Cards (OpenGraph &amp; Twitter Card)</span>
              <span class="audit-counter ${state.social?.status === 'good' ? 'counter-good' : (state.social?.status === 'warn' ? 'counter-warn' : 'counter-danger')}">
                ${state.social?.hasOg && state.social?.hasTwitter ? (getActiveLanguage() === 'en' ? 'COMPLETE (OG + X)' : 'COMPLETO (OG + X)') : (state.social?.hasOg ? (getActiveLanguage() === 'en' ? 'OG ONLY' : 'APENAS OG') : (state.social?.hasTwitter ? (getActiveLanguage() === 'en' ? 'X/TWITTER ONLY' : 'APENAS X/TWITTER') : t('missing').toUpperCase()))}
              </span>
            </div>
            <div class="audit-card-value">
              <div style="display:flex; flex-direction:column; gap:6px; font-size:14px; line-height:1.4;">
                <div>
                  <strong>OpenGraph (Facebook/LinkedIn/WhatsApp):</strong> 
                  ${state.social?.hasOg ? `<span style="color:var(--good); font-weight:600;">✓ ${getActiveLanguage() === 'en' ? 'Detected' : 'Detectado'} (${state.social.ogCount} tags)</span>` : `<span style="color:var(--danger); font-weight:600;">✕ ${getActiveLanguage() === 'en' ? 'Missing or incomplete' : 'Ausente ou incompleto'}</span>`}
                  <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                    og:title: <code>${escapeHtml(state.social?.ogTags['og:title'] || (getActiveLanguage() === 'en' ? '✕ Missing' : '✕ Falta'))}</code> | 
                    og:image: <code>${state.social?.ogTags['og:image'] ? (getActiveLanguage() === 'en' ? '✓ Set' : '✓ Configurada') : (getActiveLanguage() === 'en' ? '✕ Missing' : '✕ Falta')}</code> | 
                    og:type: <code>${escapeHtml(state.social?.ogTags['og:type'] || 'website')}</code>
                  </div>
                </div>
                <div style="margin-top:4px; padding-top:4px; border-top:1px solid rgba(255,255,255,0.06);">
                  <strong>Twitter / X Card:</strong> 
                  ${state.social?.hasTwitter ? `<span style="color:var(--good); font-weight:600;">✓ ${getActiveLanguage() === 'en' ? 'Detected' : 'Detectado'} (${state.social.twitterCount} tags)</span>` : `<span style="color:var(--danger); font-weight:600;">✕ ${t('missing')}</span>`}
                  <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                    twitter:card: <code>${escapeHtml(state.social?.twitterTags['twitter:card'] || (getActiveLanguage() === 'en' ? '✕ Missing' : '✕ Falta'))}</code> | 
                    twitter:title: <code>${escapeHtml(state.social?.twitterTags['twitter:title'] || (getActiveLanguage() === 'en' ? '✕ Missing' : '✕ Falta'))}</code> | 
                    twitter:image: <code>${state.social?.twitterTags['twitter:image'] ? (getActiveLanguage() === 'en' ? '✓ Set' : '✓ Configurada') : (getActiveLanguage() === 'en' ? '✕ Missing' : '✕ Falta')}</code>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="audit-card" id="card-meta-title">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'Page Title' : 'Title da Página'}</span>
              <span class="audit-counter ${state.titleStatus === 'good' ? 'counter-good' : (state.titleStatus === 'warn' ? 'counter-warn' : 'counter-danger')}">
                ${state.titleLength} ${getActiveLanguage() === 'en' ? 'chars (Ideal: 50-60)' : 'caracteres (Ideal: 50-60)'}
              </span>
            </div>
            <div class="audit-card-value">${escapeHtml(state.title || (getActiveLanguage() === 'en' ? 'NOT SET' : 'NÃO CONFIGURADO'))}</div>
          </div>

          <div class="audit-card" id="card-meta-desc">
            <div class="audit-card-title">
              <span>Meta Description</span>
              <span class="audit-counter ${state.descriptionStatus === 'good' ? 'counter-good' : 'counter-warn'}">
                ${state.descriptionLength} ${getActiveLanguage() === 'en' ? 'chars (Ideal: 120-160)' : 'caracteres (Ideal: 120-160)'}
              </span>
            </div>
            <div class="audit-card-value">${escapeHtml(state.description || (getActiveLanguage() === 'en' ? 'NOT SET' : 'NÃO CONFIGURADA'))}</div>
          </div>

          <div class="audit-card" id="card-meta-canon">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'Canonical URL' : 'URL Canônica'}</span>
              <span class="audit-counter ${state.canonicalStatus === 'good' ? 'counter-good' : 'counter-warn'}">
                ${escapeHtml(trDynamic(state.canonicalText))}
              </span>
            </div>
            <div class="audit-card-value url-truncate" style="max-width:100%;" title="${escapeHtml(state.canonical || '')}">
              ${escapeHtml(state.canonical || t('missing'))}
            </div>
          </div>

          <div class="audit-card" id="card-meta-robots">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'Meta Robots &amp; Directives' : 'Meta Robots &amp; Diretivas'}</span>
              <span class="audit-counter ${state.robotsStatus === 'good' ? 'counter-good' : 'counter-danger'}">
                ${state.robotsStatus === 'good' ? (getActiveLanguage() === 'en' ? 'Indexable' : 'Indexável') : (getActiveLanguage() === 'en' ? 'NoIndex Detected' : 'NoIndex Detectado')}
              </span>
            </div>
            <div class="audit-card-value">${escapeHtml(state.robots)}</div>
          </div>

          ${(() => {
            const rt = state.robotsTxt;
            const isRtLoading = Boolean(rt?.loading);
            const isRtBlocked = !isRtLoading && Boolean(rt?.isBlocked);
            const isRtError = !isRtLoading && !isRtBlocked && Boolean(rt && (rt.hasError || rt.redirected || rt.exists === false || (rt.status !== null && rt.status !== undefined && rt.status !== 200)));
            const rtBadgeClass = (isRtBlocked || isRtError) ? 'counter-danger' : (isRtLoading ? 'counter-warn' : 'counter-good');
            const rtBadgeText = isRtLoading
              ? (getActiveLanguage() === 'en' ? 'Checking...' : 'Verificando...')
              : isRtBlocked
                ? t('blocked').toUpperCase()
                : isRtError
                  ? (rt?.redirected ? (getActiveLanguage() === 'en' ? 'REDIRECT 3XX' : 'REDIRECIONAMENTO') : (rt?.status ? `HTTP ${rt.status}` : (getActiveLanguage() === 'en' ? 'ERROR' : 'ERRO')))
                  : t('allowed').toUpperCase();
            return `
          <div class="audit-card" id="card-meta-robots-txt">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'Robots.txt (Googlebot Crawling)' : 'Robots.txt (Rastreamento do Googlebot)'}</span>
              <span class="audit-counter ${rtBadgeClass}">
                ${rtBadgeText}
              </span>
            </div>
            <div class="audit-card-value">
              ${isRtLoading ? `
                <div style="color:var(--text-muted); font-size:14px;">${getActiveLanguage() === 'en' ? 'Fetching robots.txt directives from server...' : 'Consultando diretivas do arquivo robots.txt no servidor...'}</div>
              ` : isRtBlocked ? `
                <div style="color:var(--danger); font-weight:700; margin-bottom:4px;">
                  🚫 ${getActiveLanguage() === 'en' ? 'Crawling Blocked for Googlebot!' : 'Rastreamento Bloqueado para o Googlebot!'}
                </div>
                <div style="font-size:14px; line-height:1.4;">
                  ${getActiveLanguage() === 'en' ? 'Matching rule:' : 'Regra correspondente:'} <code>${escapeHtml(rt.matchedRule || 'Disallow')}</code><br>
                  ${escapeHtml(trDynamic(rt.reason) || '')}
                </div>
                ${rt?.robotsUrl ? `
                  <div style="font-size:14px; margin-top:6px;">
                    <a href="${escapeHtml(rt.robotsUrl)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:underline;">
                      ${getActiveLanguage() === 'en' ? 'Open raw robots.txt ↗' : 'Abrir robots.txt original ↗'}
                    </a>
                  </div>
                ` : ''}
              ` : isRtError ? `
                <div style="color:var(--danger); font-weight:700; margin-bottom:4px;">
                  ✕ ${rt?.redirected
                    ? (getActiveLanguage() === 'en' ? 'Error: robots.txt returned a redirect (3xx)' : 'Erro: robots.txt retornou redirecionamento (3xx)')
                    : (getActiveLanguage() === 'en' ? `Error accessing robots.txt (HTTP ${rt?.status || 'Error'})` : `Erro ao acessar robots.txt (HTTP ${rt?.status || 'Erro'})`)}
                </div>
                <div style="font-size:14px; color:var(--text-muted); line-height:1.4;">
                  ${escapeHtml(trDynamic(rt?.reason) || (getActiveLanguage() === 'en' ? 'robots.txt did not return HTTP 200.' : 'O arquivo robots.txt não retornou código HTTP 200.'))}
                </div>
                ${rt?.robotsUrl ? `
                  <div style="font-size:14px; margin-top:6px;">
                    <a href="${escapeHtml(rt.robotsUrl)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:underline;">
                      ${getActiveLanguage() === 'en' ? 'Open raw robots.txt ↗' : 'Abrir robots.txt original ↗'}
                    </a>
                  </div>
                ` : ''}
              ` : `
                <div style="color:var(--good); font-weight:600; margin-bottom:4px;">
                  ✓ ${getActiveLanguage() === 'en' ? 'Allowed for Googlebot crawling' : 'Permitido para rastreamento pelo Googlebot'}
                </div>
                <div style="font-size:14px; color:var(--text-muted); line-height:1.4;">
                  ${escapeHtml(trDynamic(rt?.reason) || (getActiveLanguage() === 'en' ? 'No Disallow rule blocks this URL.' : 'Nenhuma regra Disallow bloqueia esta URL.'))}
                </div>
                ${rt?.robotsUrl ? `
                  <div style="font-size:14px; margin-top:6px;">
                    <a href="${escapeHtml(rt.robotsUrl)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:underline;">
                      ${getActiveLanguage() === 'en' ? 'Open raw robots.txt ↗' : 'Abrir robots.txt original ↗'}
                    </a>
                  </div>
                ` : ''}
              `}
            </div>
          </div>`;
          })()}

          <!-- CARD COMPARATIVO DE ROBOTS (HTML vs HTTP vs CRAWL) -->
          <div class="audit-card" id="card-robots-comparison" style="grid-column: 1 / -1;">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'Indexing Comparison Matrix (Robots &amp; Directives)' : 'Matriz Comparativa de Indexação (Robots &amp; Diretivas)'}</span>
              <span class="audit-counter ${(!((state.robots || '').toLowerCase().includes('noindex')) && ((state.xRobotsTag || state.ssl?.xRobotsTag || '').toLowerCase().includes('noindex'))) ? 'counter-danger' : 'counter-good'}">
                ${(!((state.robots || '').toLowerCase().includes('noindex')) && ((state.xRobotsTag || state.ssl?.xRobotsTag || '').toLowerCase().includes('noindex'))) ? (getActiveLanguage() === 'en' ? 'Indexing Conflict' : 'Conflito de Indexação') : (getActiveLanguage() === 'en' ? 'Directives Aligned' : 'Diretivas Alinhadas')}
              </span>
            </div>
            <div class="audit-card-value">
              ${(!((state.robots || '').toLowerCase().includes('noindex')) && ((state.xRobotsTag || state.ssl?.xRobotsTag || '').toLowerCase().includes('noindex'))) ? `
                <div style="background:rgba(239,68,68,0.1); border:1px solid var(--danger); border-radius:8px; padding:10px 14px; margin-bottom:12px; font-size:14px; color:var(--danger); line-height:1.4;">
                  🚨 ${getActiveLanguage() === 'en'
                    ? `<strong>Critical Mismatch Detected!</strong> HTML <code>&lt;meta name="robots"&gt;</code> allows indexing, but the HTTP header sent <code>X-Robots-Tag: ${escapeHtml(state.xRobotsTag || state.ssl?.xRobotsTag || '')}</code>. Search engines obey the stricter rule: <strong>this page will NOT be indexed!</strong>`
                    : `<strong>Divergência Crítica Detectada!</strong> A tag HTML <code>&lt;meta name="robots"&gt;</code> permite indexação, porém o servidor enviou o cabeçalho HTTP <code>X-Robots-Tag: ${escapeHtml(state.xRobotsTag || state.ssl?.xRobotsTag || '')}</code>. Motores de busca respeitam a regra mais restritiva: <strong>esta página NÃO será indexada!</strong>`}
                </div>
              ` : ''}

              <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:10px; margin-top:8px;">
                <div style="background:var(--chip-bg); border:1px solid var(--border); border-radius:8px; padding:10px;">
                  <div style="font-size:14px; font-weight:700; color:var(--text-muted); margin-bottom:4px;">1. Meta Robots (HTML DOM)</div>
                  <div style="font-size:14px; font-weight:700; color:${(state.robots || '').toLowerCase().includes('noindex') ? 'var(--danger)' : 'var(--good)'};">
                    ${escapeHtml(state.robots || (getActiveLanguage() === 'en' ? 'index, follow (implicit)' : 'index, follow (implícito)'))}
                  </div>
                </div>

                <div style="background:var(--chip-bg); border:1px solid var(--border); border-radius:8px; padding:10px;">
                  <div style="font-size:14px; font-weight:700; color:var(--text-muted); margin-bottom:4px;">2. X-Robots-Tag (${getActiveLanguage() === 'en' ? 'HTTP Header' : 'Cabeçalho HTTP'})</div>
                  <div style="font-size:14px; font-weight:700; color:${(state.xRobotsTag || state.ssl?.xRobotsTag || '').toLowerCase().includes('noindex') ? 'var(--danger)' : 'var(--text-main)'};">
                    ${escapeHtml(state.xRobotsTag || state.ssl?.xRobotsTag || (getActiveLanguage() === 'en' ? 'Not sent (Allowed)' : 'Não enviado (Permitido)'))}
                  </div>
                </div>

                <div style="background:var(--chip-bg); border:1px solid var(--border); border-radius:8px; padding:10px;">
                  <div style="font-size:14px; font-weight:700; color:var(--text-muted); margin-bottom:4px;">3. Robots.txt (${getActiveLanguage() === 'en' ? 'Crawling' : 'Rastreamento'})</div>
                  <div style="font-size:14px; font-weight:700; color:${(state.robotsTxt?.isBlocked || state.robotsTxt?.hasError || state.robotsTxt?.redirected || state.robotsTxt?.exists === false || (state.robotsTxt?.status !== null && state.robotsTxt?.status !== undefined && state.robotsTxt?.status !== 200)) ? 'var(--danger)' : 'var(--good)'};">
                    ${state.robotsTxt?.isBlocked ? (getActiveLanguage() === 'en' ? '🚫 Blocked for Googlebot' : '🚫 Bloqueado para Googlebot') : state.robotsTxt?.redirected ? (getActiveLanguage() === 'en' ? '✕ Error (Redirect 3xx)' : '✕ Erro (Redirecionamento)') : (state.robotsTxt?.hasError || state.robotsTxt?.exists === false || (state.robotsTxt?.status !== null && state.robotsTxt?.status !== undefined && state.robotsTxt?.status !== 200)) ? (getActiveLanguage() === 'en' ? `✕ Error (HTTP ${state.robotsTxt?.status || 'Error'})` : `✕ Erro (HTTP ${state.robotsTxt?.status || 'Erro'})`) : (getActiveLanguage() === 'en' ? '✓ Crawling Allowed' : '✓ Rastreamento Liberado')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- SIMULADOR INTERATIVO DE ROBOTS.TXT -->
          <div class="audit-card" id="card-robots-simulator" style="grid-column: 1 / -1;">
            <div class="audit-card-title">
              <span>🤖 ${getActiveLanguage() === 'en' ? 'Robots.txt Rules Simulator (Googlebot)' : 'Simulador de Regras do Robots.txt (Googlebot)'}</span>
              <button type="button" class="action-btn action-btn-secondary" id="btn-toggle-robots-sim" style="font-size:14px; padding:3px 10px; cursor:pointer;">
                ${getActiveLanguage() === 'en' ? 'Open Simulator ▾' : 'Abrir Simulador ▾'}
              </button>
            </div>
            <div class="audit-card-value">
              <div id="robots-sim-body" style="display:none; margin-top:10px;">
                <div style="font-size:14px; color:var(--text-muted); margin-bottom:8px;">
                  ${getActiveLanguage() === 'en' ? 'Test how robots.txt directives affect Googlebot crawling for any URL path in real time:' : 'Teste como as diretivas do arquivo robots.txt afetam o rastreamento do Googlebot para qualquer path da URL em tempo real:'}
                </div>
                <div style="display:flex; gap:8px; align-items:center; margin-bottom:10px; flex-wrap:wrap;">
                  <label style="font-size:14px; font-weight:700; color:var(--text-main);">${getActiveLanguage() === 'en' ? 'URL Path:' : 'Path da URL:'}</label>
                  <input type="text" id="robots-sim-path" value="${escapeHtml(window.location.pathname)}" style="flex:1; min-width:240px; background:var(--modal-card); color:var(--text-main); border:1px solid var(--modal-border); border-radius:6px; padding:6px 10px; font-size:14px; font-family:var(--font-mono);">
                  <button type="button" class="action-btn action-btn-primary" id="btn-run-robots-sim" style="font-size:14px; padding:6px 14px; cursor:pointer;">
                    ⚡ ${getActiveLanguage() === 'en' ? 'Test Rule' : 'Testar Regra'}
                  </button>
                </div>
                <div id="robots-sim-result" style="padding:10px 14px; border-radius:6px; font-size:14px; margin-bottom:10px; display:none;"></div>
                <label style="font-size:14px; font-weight:700; color:var(--text-main); display:block; margin-bottom:4px;">${getActiveLanguage() === 'en' ? 'robots.txt rules (editable for testing):' : 'Regras do robots.txt (editáveis para teste):'}</label>
                <textarea id="robots-sim-editor" rows="6" style="width:100%; box-sizing:border-box; background:var(--modal-card); color:var(--text-main); border:1px solid var(--modal-border); border-radius:6px; padding:8px 10px; font-size:14px; font-family:var(--font-mono); resize:vertical;">${escapeHtml(state.robotsTxt?.rawText || '')}</textarea>
              </div>
            </div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>Viewport (Mobile)</span>
              <span class="audit-counter ${state.viewportStatus === 'good' ? 'counter-good' : 'counter-warn'}">
                ${state.viewportStatus === 'good' ? (getActiveLanguage() === 'en' ? 'Responsive' : 'Responsivo') : (getActiveLanguage() === 'en' ? 'Warning' : 'Atenção')}
              </span>
            </div>
            <div class="audit-card-value">${escapeHtml(state.viewport || (getActiveLanguage() === 'en' ? 'Not set' : 'Não configurado'))}</div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'HTML Size' : 'Tamanho do HTML'}</span>
              <span class="audit-counter counter-good">${state.htmlFormatted}</span>
            </div>
            <div class="audit-card-value">
              ${getActiveLanguage() === 'en' ? 'Transfer / DOM:' : 'Transferência / DOM:'} <strong>${state.htmlBytes.toLocaleString()} bytes</strong>
            </div>
          </div>

          <div class="audit-card">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'Document Iframes' : 'Iframes no Documento'}</span>
              <span class="audit-counter ${state.iframesCount === 0 ? 'counter-good' : 'counter-warn'}">
                ${state.iframesCount} iframe(s)
              </span>
            </div>
            <div class="audit-card-value">
              ${state.iframesCount === 0 ? `
                <div style="color:var(--good); font-weight:600;">✓ ${getActiveLanguage() === 'en' ? 'No iframes detected. All content lives in the native page DOM.' : 'Nenhum iframe detectado. Todo o conteúdo reside no DOM nativo da página.'}</div>
              ` : `
                <div style="color:var(--warn); font-weight:700; margin-bottom:4px;">
                  ⚠️ ${state.iframesCount} ${getActiveLanguage() === 'en' ? 'embedded iframe(s) in the document.' : 'iframe(s) embutido(s) no documento.'}
                </div>
                <div style="font-size:14px; color:var(--text-muted); line-height:1.4;">
                  <strong>${getActiveLanguage() === 'en' ? 'SEO Impact:' : 'Impacto SEO:'}</strong> ${getActiveLanguage() === 'en' ? 'Googlebot crawls iframes as separate pages and generally does <em>not</em> associate their text and links with the parent URL. Critical SEO elements should never live inside iframes.' : 'O Googlebot rastreia iframes como páginas separadas e geralmente <em>não associa</em> os textos e links contidos neles à relevância da URL pai. Elementos críticos para SEO nunca devem residir em iframes.'}
                </div>
                <div style="margin-top:6px; max-height:80px; overflow-y:auto; font-size:14px;">
                  ${state.iframesList.map((f, idx) => `
                    <div style="padding:2px 0; border-bottom:1px solid rgba(255,255,255,0.05); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                      #${idx + 1}: <code>${escapeHtml(f.src || (getActiveLanguage() === 'en' ? '(no src)' : '(sem src)'))}</code> ${f.title ? `— <em>${escapeHtml(f.title)}</em>` : ''}
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 2: HEADINGS & HIERARQUIA (v2.0) -->
      <div class="tab-pane" id="tab-headings"><div id="card-headings-h1"></div></div>

      <!-- TAB 3: LINKS SEMÂNTICOS & DOBRAS (v2.0) -->
      <div class="tab-pane" id="tab-links"></div>

      <!-- TAB: BREADCRUMBS (v2.6.2) -->
      <div class="tab-pane" id="tab-breadcrumbs"><div id="card-breadcrumbs"></div>
        ${renderBreadcrumbsTabHtml()}
      </div>

      <!-- TAB: EDITORIAL & E-E-A-T (v2.6.2) -->
      <div class="tab-pane" id="tab-editorial"><div id="card-editorial"></div>
        ${renderEditorialTabHtml()}
      </div>

      <!-- TAB 4: SITEMAP XML (v2.0) -->
      <div class="tab-pane" id="tab-sitemap"><div id="card-sitemap"></div></div>

      <!-- TAB 5: URL VARIANTS -->
      <div class="tab-pane" id="tab-variants">
        <div id="card-variants">
        <p style="font-size:14px; color:var(--text-muted); margin-bottom:12px;">
          ${getActiveLanguage() === 'en' ? 'Real-time check of the 4 core canonical URL variants:' : 'Checagem em tempo real das 4 variantes canônicas fundamentais da URL:'}
        </p>
        <table class="audit-table">
          <thead>
            <tr>
              <th>${getActiveLanguage() === 'en' ? 'Tested Variant' : 'Variante Testada'}</th>
              <th>${getActiveLanguage() === 'en' ? 'Test URL' : 'URL do Teste'}</th>
              <th>${getActiveLanguage() === 'en' ? 'HTTP Status' : 'Status HTTP'}</th>
              <th>${getActiveLanguage() === 'en' ? 'Redirect / Target' : 'Redirecionamento / Destino'}</th>
              <th>${getActiveLanguage() === 'en' ? 'SEO Diagnosis' : 'Diagnóstico SEO'}</th>
            </tr>
          </thead>
          <tbody>
            ${renderVariantsTableRows()}
          </tbody>
        </table>
        </div>
      </div>

      <!-- TAB 6: ASSETS, CSS & MEDIA -->
      <div class="tab-pane" id="tab-assets"><div id="card-assets"></div>
        <!-- Diagnósticos de HTML, Webfonts, CSS & Dimensões de Imagem -->
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap:10px; margin-bottom:14px;">
          <!-- Card HTML Size -->
          <div class="audit-card" id="card-assets-html" style="margin:0;">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'HTML Document Size' : 'Tamanho do Documento HTML'}</span>
              <span class="audit-counter ${state.htmlBytes >= 250 * 1024 ? 'counter-danger' : (state.htmlBytes >= 100 * 1024 ? 'counter-warn' : 'counter-good')}">
                ${escapeHtml(state.htmlFormatted || '0 KB')}
              </span>
            </div>
            <div class="audit-card-value" style="font-size:14px; line-height:1.4;">
              <div><strong>${getActiveLanguage() === 'en' ? 'Recommended limits:' : 'Limites recomendados:'}</strong> &lt; 100 KB (Ideal) | &gt; 250 KB (${t('critical')})</div>
              <div style="font-size:14px; color:var(--text-muted); margin-top:4px;">
                ${state.htmlBytes >= 250 * 1024
                  ? (getActiveLanguage() === 'en' ? '🚨 Very heavy HTML: impacts TTFB, download, and DOM parsing.' : '🚨 HTML muito pesado: impacta TTFB, download e parsing do DOM.')
                  : (state.htmlBytes >= 100 * 1024
                    ? (getActiveLanguage() === 'en' ? '⚠️ HTML above 100 KB: consider reducing inline scripts or excessive DOM.' : '⚠️ HTML acima de 100 KB: avalie reduzir scripts inline ou DOM excessivo.')
                    : (getActiveLanguage() === 'en' ? '✓ Lean HTML document size, fast to crawl.' : '✓ Tamanho de documento HTML enxuto e rápido para rastreamento.'))}
              </div>
            </div>
          </div>

          <!-- Card Webfonts -->
          <div class="audit-card" style="margin:0;">
            <div class="audit-card-title">
              <span>Webfonts (@font-face)</span>
              <span class="audit-counter ${state.webfontsDiagnostics?.status === 'good' ? 'counter-good' : 'counter-warn'}">
                ${state.webfontsDiagnostics?.totalCount || 0} (${state.webfontsDiagnostics?.totalFormatted || '0 KB'})
              </span>
            </div>
            <div class="audit-card-value" style="font-size:14px; line-height:1.4;">
              <div style="display:flex; flex-wrap:wrap; gap:4px; margin-bottom:6px;">
                <span style="padding:1px 6px; border-radius:4px; font-weight:700; background:var(--rx-green-3); color:var(--good);">WOFF2: ${state.webfontsDiagnostics?.woff2Count || 0}</span>
                <span style="padding:1px 6px; border-radius:4px; font-weight:700; background:var(--chip); color:var(--accent);">WOFF: ${state.webfontsDiagnostics?.woffCount || 0}</span>
                <span style="padding:1px 6px; border-radius:4px; font-weight:700; background:var(--chip); color:var(--text-main);">${getActiveLanguage() === 'en' ? 'Loaded:' : 'Carregadas:'} ${state.webfontsDiagnostics?.loadedFacesCount || 0}/${state.webfontsDiagnostics?.declaredFacesCount || 0}</span>
                ${(state.webfontsDiagnostics?.ttfCount || 0) + (state.webfontsDiagnostics?.otfCount || 0) > 0 ? `
                  <span style="padding:1px 6px; border-radius:4px; font-weight:700; background:var(--rx-red-3); color:var(--danger);">TTF/OTF: ${(state.webfontsDiagnostics?.ttfCount || 0) + (state.webfontsDiagnostics?.otfCount || 0)} (${getActiveLanguage() === 'en' ? 'Uncompressed' : 'Sem compressão'})</span>
                ` : ''}
              </div>
              ${state.webfontsDiagnostics?.items?.length > 0 ? `
                <div style="max-height:65px; overflow-y:auto; margin-bottom:4px; font-size:14px;">
                  ${state.webfontsDiagnostics.items.slice(0, 3).map(f => `
                    <div style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; padding:1px 0;">
                      <strong>[${f.format}]</strong> <code>${escapeHtml(f.name)}</code> (${f.formatted})
                    </div>
                  `).join('')}
                </div>
              ` : ''}
              <div style="font-size:14px; color:var(--text-muted);">${escapeHtml(trDynamic(state.webfontsDiagnostics?.recommendation) || '')}</div>
            </div>
          </div>

          <!-- Card CSS Rules & @import & !important -->
          <div class="audit-card" style="margin:0;">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'CSS Analysis' : 'Análise de CSS'}</span>
              <span class="audit-counter ${state.cssDiagnostics?.status === 'good' ? 'counter-good' : (state.cssDiagnostics?.status === 'warn' ? 'counter-warn' : 'counter-danger')}">
                ${state.cssDiagnostics?.rulesCount || 0} ${getActiveLanguage() === 'en' ? 'rules' : 'regras'}
              </span>
            </div>
            <div class="audit-card-value" style="font-size:14px; line-height:1.4;">
              <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                <span>${getActiveLanguage() === 'en' ? '@import in CSS:' : '@import em CSS:'} <strong style="color:${state.cssDiagnostics?.importCount > 0 ? 'var(--danger)' : 'var(--good)'};">${state.cssDiagnostics?.importCount || 0} ${getActiveLanguage() === 'en' ? 'detected' : 'detectado(s)'}</strong></span>
                <span>!important: <strong style="color:${state.cssDiagnostics?.importantCount > 25 ? 'var(--warn)' : 'var(--good)'};">${state.cssDiagnostics?.importantCount || 0}x</strong></span>
              </div>
              <div style="font-size:14px; margin-bottom:4px; color:var(--text-muted);">
                Stylesheets: <strong>${state.cssDiagnostics?.sheetsCount || 0}</strong> | Inline &lt;style&gt;: <strong>${state.cssDiagnostics?.inlineStylesCount || 0}</strong>
              </div>
              ${state.cssDiagnostics?.importRules?.length > 0 ? `
                <div style="background:rgba(239,68,68,0.1); border-left:3px solid var(--danger); padding:4px 6px; font-size:14px; color:var(--danger); margin-bottom:4px;">
                  @import: <code>${escapeHtml(state.cssDiagnostics.importRules.join(', '))}</code>
                </div>
              ` : ''}
              <div style="font-size:14px; color:var(--text-muted);">${escapeHtml(trDynamic(state.cssDiagnostics?.recommendation) || '')}</div>
            </div>
          </div>

          <!-- Card Dimensões de Imagem (CLS & Aspect Ratio) -->
          <div class="audit-card" style="margin:0;">
            <div class="audit-card-title">
              <span>${getActiveLanguage() === 'en' ? 'Image Dimensions (CLS &amp; Retina)' : 'Dimensões de Imagem (CLS &amp; Retina)'}</span>
              <span class="audit-counter ${state.imageDimensions?.status === 'good' ? 'counter-good' : 'counter-warn'}">
                ${state.imageDimensions?.missingDimensionsCount === 0 ? (getActiveLanguage() === 'en' ? '✓ DIMENSIONS OK' : '✓ DIMENSÕES OK') : `⚠️ ${state.imageDimensions?.missingDimensionsCount} ${getActiveLanguage() === 'en' ? 'MISSING WIDTH/HEIGHT' : 'SEM WIDTH/HEIGHT'}`}
              </span>
            </div>
            <div class="audit-card-value" style="font-size:14px; line-height:1.4;">
              <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                <span>${getActiveLanguage() === 'en' ? 'Total Images:' : 'Total Imagens:'} <strong>${state.imageDimensions?.totalImages || 0}</strong></span>
                <span>Oversized: <strong style="color:${(state.imageDimensions?.oversizedCount || 0) > 0 ? 'var(--warn)' : 'var(--good)'};">${state.imageDimensions?.oversizedCount || 0}</strong></span>
              </div>
              ${state.imageDimensions?.missingDimensionsCount > 0 ? `
                <div style="color:var(--warn); font-weight:700; margin-top:2px;">
                  ⚠️ ${state.imageDimensions.missingDimensionsCount} ${getActiveLanguage() === 'en' ? 'image(s) missing explicit width/height (CLS risk)!' : 'imagem(ns) sem width/height explícitos (risco de CLS)!'}
                </div>
              ` : `
                <div style="color:var(--good); margin-top:2px;">✓ ${getActiveLanguage() === 'en' ? 'All images have width and height attributes.' : 'Todas as imagens com atributos width e height.'}</div>
              `}
              <div style="font-size:14px; color:var(--text-muted); margin-top:3px;">${escapeHtml(trDynamic(state.imageDimensions?.recommendation) || '')}</div>
            </div>
          </div>
        </div>

        <div id="card-assets-heavy">
          <div style="font-size:14px; color:var(--text-muted); margin-bottom:14px; line-height:1.5;">
            ${getActiveLanguage() === 'en' ? 'Size thresholds:' : 'Limites de peso:'}
            <span style="color:var(--accent);">${getActiveLanguage() === 'en' ? 'Images' : 'Imagens'} &gt; 100 KB</span> | 
            <span style="color:var(--accent);">JS &gt; 850 KB</span> | 
            <span style="color:var(--accent);">CSS &gt; 250 KB</span> | 
            <span style="color:var(--accent);">${getActiveLanguage() === 'en' ? 'Fonts' : 'Fontes'} &gt; 100 KB</span>
          </div>
          ${renderHeavyAssetsTables()}
        </div>
      </div>

      <!-- TAB 7: CORE WEB VITALS -->
      <div class="tab-pane" id="tab-vitals">
        <div class="vitals-grid" id="card-vitals-web-vitals">
          <div class="vital-card" id="card-vitals-ttfb">
            <div class="vital-name">TTFB</div>
            <div class="vital-metric ${getVitalClass(state.vitals.ttfb, 800, 1800)}">
              ${state.vitals.ttfb !== null ? state.vitals.ttfb + 'ms' : (getActiveLanguage() === 'en' ? 'Measuring...' : 'Calculando...')}
            </div>
            <div class="vital-desc">Time to First Byte (&lt; 800ms)</div>
          </div>

          <div class="vital-card" id="card-vitals-fcp">
            <div class="vital-name">FCP</div>
            <div class="vital-metric ${getVitalClass(state.vitals.fcp, 1800, 3000)}">
              ${state.vitals.fcp !== null ? (state.vitals.fcp / 1000).toFixed(2) + 's' : (getActiveLanguage() === 'en' ? 'Measuring...' : 'Calculando...')}
            </div>
            <div class="vital-desc">First Contentful Paint (&lt; 1.8s)</div>
          </div>

          <div class="vital-card" id="card-vitals-lcp">
            <div class="vital-name">LCP</div>
            <div class="vital-metric ${getVitalClass(state.vitals.lcp, 2500, 4000)}">
              ${state.vitals.lcp !== null ? (state.vitals.lcp / 1000).toFixed(2) + 's' : (getActiveLanguage() === 'en' ? 'Measuring...' : 'Calculando...')}
            </div>
            <div class="vital-desc">${state.vitals.lcpElement ? `${getActiveLanguage() === 'en' ? 'Target:' : 'Alvo:'} <code>${escapeHtml(state.vitals.lcpElement)}</code>` : 'Largest Contentful Paint (&le; 2.5s)'}</div>
          </div>

          <div class="vital-card" id="card-vitals-cls">
            <div class="vital-name">CLS</div>
            <div class="vital-metric ${getVitalClass(state.vitals.cls, 0.1, 0.25)}">
              ${state.vitals.cls}
            </div>
            <div class="vital-desc">Session Windows (&le; 0.1)</div>
          </div>

          <div class="vital-card" id="card-vitals-inp">
            <div class="vital-name">INP (p98)</div>
            <div class="vital-metric ${getVitalClass(state.vitals.inp, 200, 500)}" id="modal-metric-inp">
              ${state.vitals.inp !== null ? state.vitals.inp + 'ms' : (getActiveLanguage() === 'en' ? 'Waiting' : 'Aguardando')}
            </div>
            <div class="vital-desc" id="modal-desc-inp-worst">
              ${state.vitals.lastInp && state.vitals.worstInp
                ? `${getActiveLanguage() === 'en' ? 'Last:' : 'Último:'} ${state.vitals.lastInp}ms | ${getActiveLanguage() === 'en' ? 'Worst:' : 'Pior:'} ${state.vitals.worstInp}ms`
                : (state.vitals.worstInp ? `${getActiveLanguage() === 'en' ? 'Session worst:' : 'Pior da sessão:'} ${state.vitals.worstInp}ms` : 'Interaction to Next Paint (&le; 200ms)')}
            </div>
          </div>
        </div>

        <!-- Caixa de Seleção para Ativar/Desativar Medição de INP em Tempo Real + Throttling Simulado -->
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-top:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <label class="settings-label" style="background:transparent; border:none; padding:0; cursor:pointer; display:flex; align-items:flex-start; gap:10px; flex:1; min-width:240px;">
            <input type="checkbox" id="chk-toggle-live-inp" ${currentSettings.measureLiveInp ? 'checked' : ''} style="margin-top:2px;">
            <div>
              <strong>⚡ ${getActiveLanguage() === 'en' ? 'Continuous INP Measurement (Mouse Clicks + LoAF)' : 'Medição Contínua de INP (Cliques do Mouse + LoAF)'}</strong>
              <div style="font-size:14px; color:var(--text-muted); margin-top:3px; line-height:1.4;">
                ${currentSettings.measureLiveInp
        ? (getActiveLanguage() === 'en' ? '✓ Enabled: Logging every click, script attribution (LoAF), and throttling state.' : '✓ Ativado: Registrando cada clique, atribuição de script (LoAF) e cenário de throttling.')
        : (getActiveLanguage() === 'en' ? 'Disabled (Light Mode): Showing only initial page-load INP.' : 'Desativado (Modo Leve): Exibindo apenas o INP capturado no carregamento da página.')}
              </div>
            </div>
          </label>
          <button class="hud-btn ${state.throttleActive ? 'app-btn-throttle-active' : 'hud-btn-copy'}" id="btn-modal-toggle-throttle" title="${getActiveLanguage() === 'en' ? 'Toggle 4x CPU + Slow 4G Network via Chrome DevTools Protocol' : 'Ativar/desativar CPU 4x + Rede 4G Lento via Chrome DevTools Protocol'}">
            ${state.throttleActive
              ? (getActiveLanguage() === 'en' ? '🔴 4G + 4x CPU ACTIVE (Stop)' : '🔴 4G + CPU 4x ATIVO (Parar)')
              : (getActiveLanguage() === 'en' ? '🐢 Simulate 4x CPU + Slow 4G' : '🐢 Simular CPU 4x + 4G Lento')}
          </button>
        </div>

        <!-- Toggle Modo Avançado: WebPerf Lab (Lazy-Loaded) -->
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-top:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <label class="settings-label" style="background:transparent; border:none; padding:0; cursor:pointer; display:flex; align-items:flex-start; gap:10px; flex:1; min-width:240px;">
            <input type="checkbox" id="chk-toggle-webperf-lab" ${currentSettings.webperfLabEnabled ? 'checked' : ''} style="margin-top:2px;">
            <div>
              <strong>🔬 ${getActiveLanguage() === 'en' ? 'Advanced Mode: WebPerf Lab (LCP Subparts, CLS Culprits, Hints &amp; 3rd-Party)' : 'Modo Avançado: WebPerf Lab (LCP Subparts, CLS Causadores, Hints &amp; 3rd-Party)'}</strong>
              <div style="font-size:13px; color:var(--text-muted); margin-top:3px; line-height:1.4;" id="webperf-lab-toggle-desc">
                ${currentSettings.webperfLabEnabled
        ? (getActiveLanguage() === 'en' ? '✓ Enabled: Displaying on-demand advanced diagnostics (Ref: WebPerf Snippets — MIT).' : '✓ Ativado: Exibindo diagnósticos avançados sob demanda (Ref: WebPerf Snippets — MIT).')
        : (getActiveLanguage() === 'en' ? 'Disabled by default (Light Mode: 0 KB loaded). Enable for deep CWV &amp; network diagnostics.' : 'Desativado por padrão (Modo Leve: 0 KB carregados). Ative para diagnóstico profundo de CWV e rede.')}
              </div>
            </div>
          </label>
          <a href="https://github.com/nucliweb/webperf-snippets" target="_blank" rel="noopener" style="font-size:13px; color:var(--accent); text-decoration:none; font-weight:600; white-space:nowrap;" title="Credits: nucliweb/webperf-snippets (MIT)">
            GitHub: webperf-snippets ↗
          </a>
        </div>

        <div id="webperf-lab-slot">${currentSettings.webperfLabEnabled && cachedWebPerfLabModule && state.webperfLabData ? cachedWebPerfLabModule.renderWebPerfLabHtml(state.webperfLabData, getActiveLanguage()) : ''}</div>

        <!-- Bloqueio de Renderização, Cascata & Coverage -->
        <div class="audit-card" style="margin-top:14px;">
          <div class="audit-card-title" style="display:flex; justify-content:space-between; align-items:center;">
            <span>${getActiveLanguage() === 'en' ? 'Render-Blocking &amp; Loading Waterfall' : 'Bloqueio de Renderização &amp; Cascata de Carregamento'}</span>
            <span class="audit-counter ${state.renderBlockingDiagnostics?.status === 'good' ? 'counter-good' : (state.renderBlockingDiagnostics?.status === 'warn' ? 'counter-warn' : 'counter-danger')}">
              ${(state.renderBlockingDiagnostics?.blockingCssCount || 0) + (state.renderBlockingDiagnostics?.blockingJsCount || 0)} ${getActiveLanguage() === 'en' ? 'blocking resource(s)' : 'recurso(s) bloqueante(s)'}
            </span>
          </div>
          <div class="audit-card-value">
            <div style="display:flex; flex-direction:column; gap:8px; font-size:14px; line-height:1.4;">
              <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
                <div>
                  <strong>${getActiveLanguage() === 'en' ? 'Blocking CSS in &lt;head&gt;:' : 'CSS Bloqueante no &lt;head&gt;:'}</strong>
                  <span style="color:${state.renderBlockingDiagnostics?.blockingCssCount > 2 ? 'var(--warn)' : 'var(--good)'}; font-weight:700; margin-left:4px;">
                    ${state.renderBlockingDiagnostics?.blockingCssCount || 0} stylesheet(s)
                  </span>
                  ${state.renderBlockingDiagnostics?.blockingCss?.length > 0 ? `
                    <div style="margin-top:4px; max-height:80px; overflow-y:auto; font-size:14px;">
                      ${state.renderBlockingDiagnostics.blockingCss.map(c => `
                        <div style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; padding:1px 0;">
                          <code>${escapeHtml(c.fileName)}</code> <span style="color:var(--text-muted);">(${c.formatted})</span>
                        </div>
                      `).join('')}
                    </div>
                  ` : `<div style="font-size:14px; color:var(--good); margin-top:4px;">✓ ${getActiveLanguage() === 'en' ? 'No blocking stylesheets in <head>.' : 'Nenhuma folha de estilo bloqueante no topo.'}</div>`}
                </div>

                <div>
                  <strong>${getActiveLanguage() === 'en' ? 'Blocking JS Scripts in &lt;head&gt;:' : 'Scripts JS Bloqueantes no &lt;head&gt;:'}</strong>
                  <span style="color:${state.renderBlockingDiagnostics?.blockingJsCount > 0 ? 'var(--danger)' : 'var(--good)'}; font-weight:700; margin-left:4px;">
                    ${state.renderBlockingDiagnostics?.blockingJsCount || 0} ${getActiveLanguage() === 'en' ? 'synchronous script(s)' : 'script(s) síncrono(s)'}
                  </span>
                  ${state.renderBlockingDiagnostics?.blockingJs?.length > 0 ? `
                    <div style="margin-top:4px; max-height:80px; overflow-y:auto; font-size:14px;">
                      ${state.renderBlockingDiagnostics.blockingJs.map(s => `
                        <div style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; padding:1px 0; color:var(--danger);">
                          <code>${escapeHtml(s.fileName)}</code> (${getActiveLanguage() === 'en' ? 'no defer/async' : 'sem defer/async'})
                        </div>
                      `).join('')}
                    </div>
                  ` : `<div style="font-size:14px; color:var(--good); margin-top:4px;">✓ ${getActiveLanguage() === 'en' ? 'All scripts use defer, async, or module.' : 'Todos os scripts usam defer, async ou module.'}</div>`}
                </div>
              </div>

              ${state.renderBlockingDiagnostics?.cascadeIssues?.length > 0 ? `
                <div style="background:rgba(239,68,68,0.1); border-left:3px solid var(--danger); padding:6px 8px; border-radius:0 6px 6px 0; font-size:14px; color:var(--danger);">
                  <strong>${getActiveLanguage() === 'en' ? 'Waterfall Issue:' : 'Falha de Cascata:'}</strong> ${state.renderBlockingDiagnostics.cascadeIssues.map(ci => escapeHtml(trDynamic(ci))).join(' | ')}
                </div>
              ` : ''}

              <!-- Inventário Real de Recursos Bloqueantes (renderBlockingStatus) -->
              <div style="border-top:1px solid rgba(255,255,255,0.06); padding-top:6px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <strong>${getActiveLanguage() === 'en' ? 'Blocking Inventory (native renderBlockingStatus API):' : 'Inventário Bloqueante (API nativa renderBlockingStatus):'}</strong>
                  <span style="font-size:14px; color:var(--text-muted);">${getActiveLanguage() === 'en' ? 'Measured Total:' : 'Total Medido:'} ${escapeHtml(state.renderBlockingDiagnostics?.totalBlockingFormatted || '0 KB')}</span>
                </div>
                <div style="font-size:14px; color:var(--text-muted); margin-top:3px;">
                  ${state.renderBlockingDiagnostics?.coverageItems?.length > 0 ? `
                    ${getActiveLanguage() === 'en' ? 'Resources identified by the browser or synchronous &lt;head&gt; as blocking first paint:' : 'Recursos identificados pelo navegador ou &lt;head&gt; síncrono como bloqueadores do primeiro paint:'}
                    <div style="margin-top:4px; display:flex; flex-direction:column; gap:3px;">
                      ${state.renderBlockingDiagnostics.coverageItems.slice(0, 6).map(ci => `
                        <div style="display:flex; justify-content:space-between; font-size:14px; background:rgba(255,255,255,0.02); padding:2px 6px; border-radius:4px;">
                          <span>[${ci.type}] <code>${escapeHtml(ci.name)}</code></span>
                          <span style="color:var(--warn);">${escapeHtml(ci.sizeFormatted)}${ci.verifiedByBrowser ? ' · ✓ renderBlockingStatus' : ''}</span>
                        </div>
                      `).join('')}
                    </div>
                  ` : (getActiveLanguage() === 'en' ? 'No blocking resources detected during initial load.' : 'Nenhum recurso bloqueante detectado no carregamento inicial.')}
                </div>
              </div>

              <!-- Lazyload Above the Fold & Impacto em LCP -->
              <div style="border-top:1px solid rgba(255,255,255,0.06); padding-top:6px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <strong>Lazyload Above the Fold (LCP):</strong>
                  <span style="color:${state.lazyloadAboveFold?.status === 'good' ? 'var(--good)' : 'var(--danger)'}; font-weight:600;">
                    ${state.lazyloadAboveFold?.lazyAboveFoldCount === 0 ? (getActiveLanguage() === 'en' ? '✓ Optimized' : '✓ Otimizado') : `🚨 ${state.lazyloadAboveFold?.lazyAboveFoldCount} ${getActiveLanguage() === 'en' ? 'with loading="lazy" above fold' : 'com loading="lazy" no topo'}`}
                  </span>
                </div>
                <div style="font-size:14px; color:var(--text-muted); margin-top:3px;">
                  ${state.lazyloadAboveFold?.lcpPreloadDetected ? (getActiveLanguage() === 'en' ? '✓ &lt;link rel="preload" as="image"&gt; tag detected to accelerate LCP rendering.' : '✓ Tag &lt;link rel="preload" as="image"&gt; detectada para acelerar a renderização LCP.') : (getActiveLanguage() === 'en' ? 'No explicit LCP image preload in &lt;head&gt;.' : 'Sem preload explícito de imagem LCP no &lt;head&gt;.')}
                  ${escapeHtml(trDynamic(state.lazyloadAboveFold?.recommendation) || '')}
                </div>
              </div>

              <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                💡 ${escapeHtml(trDynamic(state.renderBlockingDiagnostics?.recommendation) || '')}
              </div>
            </div>
          </div>
        </div>

        <!-- Histórico e Auditoria de Interações (INP Live Log) -->
        <div class="audit-card" style="margin-top:14px;">
          <div class="audit-card-title" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <span>
              <strong>${getActiveLanguage() === 'en' ? 'Mouse Click History (INP Log)' : 'Histórico de Cliques do Mouse (INP Log)'}</strong>
              <span class="audit-counter ${state.vitals.interactions.length > 0 ? 'counter-good' : 'counter-warn'}" id="inp-interactions-count" style="margin-left:6px;">
                ${state.vitals.interactions.length} ${getActiveLanguage() === 'en' ? 'recorded' : 'registrada(s)'}
              </span>
            </span>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button class="hud-btn hud-btn-copy" id="btn-export-inp-csv" title="${getActiveLanguage() === 'en' ? 'Download standardized CSV (domain+date+time_inp.csv)' : 'Baixar CSV padronizado (dominio+data+hora_inp.csv) pronto para concatenação'}">
                📥 ${getActiveLanguage() === 'en' ? 'Download INP CSV' : 'Baixar CSV INP'}
              </button>
              <button class="hud-btn hud-btn-copy" id="btn-copy-inp-excel" title="${getActiveLanguage() === 'en' ? 'Copy all clicks to paste into Excel or Google Sheets (TSV)' : 'Copiar todos os cliques para colar no Excel ou Google Sheets (TSV)'}">
                📊 ${getActiveLanguage() === 'en' ? 'Copy for Excel' : 'Copiar p/ Excel'}
              </button>
              <button class="hud-btn hud-btn-copy" id="btn-copy-inp-md" title="${getActiveLanguage() === 'en' ? 'Copy all clicks formatted as Markdown table' : 'Copiar todos os cliques formatados em tabela Markdown'}">
                📝 ${getActiveLanguage() === 'en' ? 'Copy Markdown' : 'Copiar Markdown'}
              </button>
            </div>
          </div>
          <div class="audit-card-value" style="margin-top:10px;" id="inp-interactions-table-slot">
            ${renderInteractionsTableHtml()}
          </div>
        </div>

        <div style="margin-top:12px; font-size:13px; color:var(--text-muted); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
          <span>${getActiveLanguage() === 'en' ? 'Core Web Vitals metrics aligned with W3C / Chrome CrUX &amp;' : 'Métricas Core Web Vitals alinhadas ao padrão W3C / Chrome CrUX &amp;'} <a href="https://github.com/nucliweb/webperf-snippets" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none;">WebPerf Snippets (MIT) ↗</a></span>
        </div>
      </div>

      <!-- TAB 8: STRUCTURED DATA -->
      <div class="tab-pane" id="tab-schemas">
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
          <a class="action-btn action-btn-secondary" style="text-decoration:none; display:inline-flex; align-items:center; gap:6px; font-size:14px; padding:6px 12px;" href="https://search.google.com/test/rich-results?url=${encodeURIComponent(window.location.href)}" target="_blank" rel="noopener" title="${getActiveLanguage() === 'en' ? 'Test Rich Results on Google' : 'Testar Rich Results no Google'}">
            🔍 Google Rich Results Test ↗
          </a>
          <a class="action-btn action-btn-secondary" style="text-decoration:none; display:inline-flex; align-items:center; gap:6px; font-size:14px; padding:6px 12px;" href="https://validator.schema.org/#url=${encodeURIComponent(window.location.href)}" target="_blank" rel="noopener" title="${getActiveLanguage() === 'en' ? 'Validate markup on Schema.org' : 'Validar marcação no Schema.org Oficial'}">
            📋 ${getActiveLanguage() === 'en' ? 'Schema.org Validator ↗' : 'Validador Schema.org ↗'}
          </a>
        </div>
        <div class="audit-card" id="card-schemas">
          <div class="audit-card-title">
            <span>${getActiveLanguage() === 'en' ? 'Structured Data Types Found' : 'Tipos de Dados Estruturados Encontrados'} (${state.schemas.length})</span>
            <span class="audit-counter ${state.schemas.length > 0 ? 'counter-good' : 'counter-warn'}">
              ${state.schemas.length > 0 ? (getActiveLanguage() === 'en' ? 'Detected' : 'Detectado') : (getActiveLanguage() === 'en' ? 'No Schema' : 'Nenhum Schema')}
            </span>
          </div>
          <div class="audit-card-value">
            ${state.schemas.length > 0
        ? `<div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:6px;">
                  ${state.schemas.map(s => `<span class="badge-status badge-200" style="font-size:14px; padding:4px 10px;">${escapeHtml(s)}</span>`).join('')}
                 </div>`
        : (getActiveLanguage() === 'en' ? 'No JSON-LD or Microdata structured data detected.' : 'Nenhum dado estruturado JSON-LD ou Microdata detectado.')
      }
          </div>
        </div>

        ${state.rawSchemas.length > 0 ? `
          <div class="audit-card" style="margin-top:14px;">
            <div class="audit-card-title">${getActiveLanguage() === 'en' ? 'Declared JSON-LD' : 'JSON-LD Declarado'} (${state.rawSchemas.length} ${getActiveLanguage() === 'en' ? 'blocks' : 'blocos'})</div>
            <div class="audit-card-value">
              <pre class="audit-code-pre">${escapeHtml(JSON.stringify(state.rawSchemas, null, 2))}</pre>
            </div>
          </div>
        ` : ''}
      </div>

      <!-- TAB 9: TAGS & CONSENTIMENTO LGPD (v2.5) -->
      <div class="tab-pane" id="tab-tags"><div id="card-tags"></div></div>

      <!-- TAB: TECNOLOGIAS EMBARCADAS (STACK DETECTOR) v2.6.3 -->
      <div class="tab-pane" id="tab-tech"></div>

      <!-- TAB: ADEQUAÇÃO AGENTIC (AR-SEO + A2A + WebMCP) v2.10.0 -->
      <div class="tab-pane" id="tab-agentic"></div>

      <!-- TAB 11: HISTÓRICO & DIFF ON-PAGE -->
      <div class="tab-pane" id="tab-diff"></div>

      <!-- TAB 12: POMODORO & TAREFAS -->
      <div class="tab-pane" id="tab-pomodoro"></div>

      <!-- TAB 13: CROSSTAGS (TICKETS DE ACOMPANHAMENTO) -->
      <div class="tab-pane" id="tab-crosstags"></div>

      <!-- TAB 14: SCRIPTS & COMANDOS LOCAIS (v2.16.0) -->
      <div class="tab-pane" id="tab-scripts"></div>

      <!-- TAB 10: SETTINGS v2.6 -->
      <div class="tab-pane" id="tab-settings">
        <div class="settings-section-title">🌐 ${t('lang_label')} ${getActiveLanguage() === 'en' ? '&amp; Support' : '&amp; Apoio'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:14px; margin-bottom:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div>
              <strong style="font-size:14px;">🌐 ${t('lang_label')}</strong>
              <div style="font-size:14px; color:var(--text-muted); margin-top:3px;">
                ${t('lang_desc')}
              </div>
            </div>
            <select id="maciota-settings-lang-select" style="font-size:14px; padding:6px 12px; border-radius:6px; background:var(--modal-card); color:var(--text); border:1px solid var(--border);">
              <option value="auto" ${currentSettings.language === 'auto' || !currentSettings.language ? 'selected' : ''}>Auto (${getActiveLanguage() === 'pt-BR' ? 'Português' : 'English'})</option>
              <option value="en" ${currentSettings.language === 'en' ? 'selected' : ''}>English (Primary / Default)</option>
              <option value="pt-BR" ${currentSettings.language === 'pt-BR' || currentSettings.language === 'pt' ? 'selected' : ''}>Português (Brasil)</option>
            </select>
          </div>
          <div style="margin-top:12px; padding-top:12px; border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div>
              <strong style="font-size:14px; color:var(--warn);">☕ ${getActiveLanguage() === 'en' ? 'Buy Me a Coffee' : 'Pague-me um Café / Buy Me a Coffee'}</strong>
              <div style="font-size:14px; color:var(--text-muted); margin-top:3px;">
                ${getActiveLanguage() === 'en' ? 'Support the creator (José SEO Ayres) to keep the extension active and updated!' : 'Apoie o criador (José SEO Ayres) para manter a extensão ativa e atualizada!'}
              </div>
            </div>
            <a href="https://buymeacoffee.com/joseayres" target="_blank" rel="noopener noreferrer" style="background:#f59e0b; color:#0f172a; text-decoration:none; font-weight:800; font-size:14px; padding:6px 14px; border-radius:6px; white-space:nowrap;">
              ☕ buymeacoffee.com/joseayres ↗
            </a>
          </div>
        </div>

        <div class="settings-section-title">☕ ${getActiveLanguage() === 'en' ? 'Persistent Mode (Folder Auto-Save)' : 'Modo Persistente (Auto-Save em Pasta)'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--border); border-radius:8px; padding:12px; margin-bottom:14px; display:flex; flex-direction:column; gap:10px;">
          <label class="settings-label" style="background:transparent; border:none; padding:0; cursor:pointer;">
            <input type="checkbox" id="modal-chk-persist-global" ${currentSettings.persistentGlobal ? 'checked' : ''}>
            <div>
              <strong style="color:var(--warn);">${getActiveLanguage() === 'en' ? 'Enable Persistent Mode for ALL websites by default' : 'Ativar Modo Persistente para TODOS os websites por padrão'}</strong>
              <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                ${getActiveLanguage() === 'en'
                  ? `Automatically saves spreadsheet-ready reports (domain+date+time) to <code>Downloads/${escapeHtml(currentSettings.persistentFolder || 'MaciotaSEO')}/</code>.`
                  : `Salva automaticamente planilhas prontas para concatenação (dominio+data+hora) em <code>Downloads/${escapeHtml(currentSettings.persistentFolder || 'MaciotaSEO')}/</code>.`}
              </div>
            </div>
          </label>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <input type="text" id="modal-input-persist-folder" value="${escapeHtml(currentSettings.persistentFolder || 'MaciotaSEO')}" placeholder="MaciotaSEO" class="settings-select" style="flex:1; min-width:180px; font-family:monospace;">
            <button id="modal-btn-save-persist-folder" class="hud-btn hud-btn-copy">${getActiveLanguage() === 'en' ? '💾 Save Folder' : '💾 Salvar Pasta'}</button>
            <button id="modal-btn-open-persist-hub" class="hud-btn">${getActiveLanguage() === 'en' ? '☕ Open Full Panel' : '☕ Abrir Painel Completo'}</button>
          </div>
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px; margin-top:6px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.08);">
            <div>
              <label style="display:block; font-size:14px; font-weight:700; color:var(--text-main); margin-bottom:4px;">
                ${getActiveLanguage() === 'en' ? 'Same Page (same URL):' : 'Mesma Página (mesma URL):'}
              </label>
              <select id="modal-select-persist-same-page" class="settings-select" style="width:100%;">
                <option value="always" ${currentSettings.persistentSamePageFreq === 'always' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Every time' : 'Todas as vezes'}</option>
                <option value="1h" ${currentSettings.persistentSamePageFreq === '1h' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Every 1 hour' : 'A cada 1 hora'}</option>
                <option value="6h" ${currentSettings.persistentSamePageFreq === '6h' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Every 6 hours' : 'A cada 6 horas'}</option>
                <option value="12h" ${currentSettings.persistentSamePageFreq === '12h' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Every 12 hours' : 'A cada 12 horas'}</option>
                <option value="24h" ${(currentSettings.persistentSamePageFreq || '24h') === '24h' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Every 24 hours (1 day)' : 'A cada 24 horas (1 dia)'}</option>
                <option value="7d" ${currentSettings.persistentSamePageFreq === '7d' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Every 7 days' : 'A cada 7 dias'}</option>
                <option value="never" ${currentSettings.persistentSamePageFreq === 'never' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Once only (never)' : 'Apenas 1 vez (nunca)'}</option>
              </select>
            </div>
            <div>
              <label style="display:block; font-size:14px; font-weight:700; color:var(--text-main); margin-bottom:4px;">
                ${getActiveLanguage() === 'en' ? 'Between Different Pages (Cooldown):' : 'Entre Páginas Diferentes (Espera):'}
              </label>
              <select id="modal-select-persist-cooldown" class="settings-select" style="width:100%;">
                <option value="0" ${Number(currentSettings.persistentCooldownMin) === 0 ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'No wait (0 min)' : 'Sem espera (0 min)'}</option>
                <option value="1" ${Number(currentSettings.persistentCooldownMin) === 1 ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Minimum 1 minute' : 'Mínimo 1 minuto'}</option>
                <option value="2" ${(currentSettings.persistentCooldownMin ?? 2) === 2 ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Minimum 2 minutes' : 'Mínimo 2 minutos'}</option>
                <option value="5" ${Number(currentSettings.persistentCooldownMin) === 5 ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Minimum 5 minutes' : 'Mínimo 5 minutos'}</option>
                <option value="10" ${Number(currentSettings.persistentCooldownMin) === 10 ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Minimum 10 minutes' : 'Mínimo 10 minutos'}</option>
                <option value="15" ${Number(currentSettings.persistentCooldownMin) === 15 ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Minimum 15 minutes' : 'Mínimo 15 minutos'}</option>
                <option value="30" ${Number(currentSettings.persistentCooldownMin) === 30 ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Minimum 30 minutes' : 'Mínimo 30 minutos'}</option>
              </select>
            </div>
          </div>
        </div>

        <div class="settings-section-title">${getActiveLanguage() === 'en' ? 'Quick Apps Toolbar (v2.6)' : 'Barra de Aplicativos Preferidos (v2.6)'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px;">
          <label class="settings-label" style="background:transparent; border:none; padding:0;">
            <input type="checkbox" id="modal-chk-apps-bar" ${currentSettings.showAppsBar ? 'checked' : ''}>
            <div>
              <strong>${getActiveLanguage() === 'en' ? 'Enable Secondary Quick Apps Bar' : 'Ativar Segunda Barra de Aplicativos Rápidos'}</strong>
              <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                ${getActiveLanguage() === 'en'
                  ? 'Includes Search Console, Analytics, Simulated INP (4G+CPU), 1-Click Lighthouse (Mobile/Desktop), User-Agent, and NOJS toggles.'
                  : 'Inclui GSC, GA4, INP Simulado (4G+CPU), Lighthouse 1-Clique (Mobile/Desktop), User-Agent e controle de JavaScript (NOJS).'}
              </div>
            </div>
          </label>
        </div>

        <div class="settings-section-title">${getActiveLanguage() === 'en' ? 'Continuous INP Measurement (v2.4)' : 'Medição Contínua de INP (v2.4)'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px;">
          <label class="settings-label" style="background:transparent; border:none; padding:0; cursor:pointer;">
            <input type="checkbox" id="modal-chk-measure-inp" ${currentSettings.measureLiveInp ? 'checked' : ''}>
            <div>
              <strong>${getActiveLanguage() === 'en' ? 'Measure INP Exclusively on Mouse Clicks' : 'Medir INP Exclusivamente em Cliques do Mouse'}</strong>
              <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                ${getActiveLanguage() === 'en'
                  ? 'When disabled (ultra-light default), loads only the initial page-load INP.'
                  : 'Quando desativado (padrão ultra-leve), carrega apenas o INP registrado no carregamento inicial da página.'}
              </div>
            </div>
          </label>
        </div>

        <div class="settings-section-title">🔬 ${getActiveLanguage() === 'en' ? 'Advanced Mode: WebPerf Lab' : 'Modo Avançado: WebPerf Lab'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px;">
          <label class="settings-label" style="background:transparent; border:none; padding:0; cursor:pointer;">
            <input type="checkbox" id="modal-chk-webperf-lab" ${currentSettings.webperfLabEnabled ? 'checked' : ''}>
            <div>
              <strong>${getActiveLanguage() === 'en' ? 'Enable WebPerf Lab in Core Web Vitals tab' : 'Ativar WebPerf Lab na aba Core Web Vitals'}</strong>
              <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                ${getActiveLanguage() === 'en'
                  ? 'Lazy-loads (0 KB idle cost) LCP Subparts, CLS culprits, Resource Hints, 1st/3rd-Party, and LoAF.'
                  : 'Carrega sob demanda (0 KB no modo padrão) LCP Subparts, causadores de CLS, Resource Hints, 1st/3rd-Party e LoAF.'}
              </div>
            </div>
          </label>
        </div>

        <div class="settings-section-title">⏱️ ${getActiveLanguage() === 'en' ? 'Productivity: Pomodoro & Crosstags (0 KB Idle)' : 'Produtividade: Pomodoro & Crosstags (0 KB em Espera)'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px; display:flex; flex-direction:column; gap:10px;">
          <label class="settings-label" style="background:transparent; border:none; padding:0; cursor:pointer;">
            <input type="checkbox" id="modal-chk-pomodoro" ${currentSettings.pomodoroEnabled ? 'checked' : ''}>
            <div>
              <strong>${getActiveLanguage() === 'en' ? 'Enable Pomodoro & Tasks on HUD Bar' : 'Ativar Pomodoro & Tarefas na Barra'}</strong>
              <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                ${getActiveLanguage() === 'en'
                  ? 'Disabled by default (0 KB idle). Adds clock + controls to the always-visible bar, tab-linked auto-tracking, and 30-min drift balloons.'
                  : 'Desativado por padrão (0 KB em espera). Adiciona relógio e controles na barra sempre visível, vínculo com abas e lembretes a cada 30 min.'}
              </div>
            </div>
          </label>
          <label class="settings-label" style="background:transparent; border:none; padding:0; cursor:pointer;">
            <input type="checkbox" id="modal-chk-crosstags" ${currentSettings.crosstagEnabled ? 'checked' : ''}>
            <div>
              <strong>${getActiveLanguage() === 'en' ? 'Enable Crosstag Pill (Follow-up Tickets)' : 'Ativar Pílula Crosstag (Tickets de Acompanhamento)'}</strong>
              <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                ${getActiveLanguage() === 'en'
                  ? 'Disabled by default. Shows a 1-click copyable ++yymmddhhmm ticket pill in the always-visible HUD bar.'
                  : 'Desativado por padrão. Exibe na barra sempre visível uma pílula ++aammddhhmm copiável com 1 clique.'}
              </div>
            </div>
          </label>
        </div>

        <div class="settings-section-title">🛠️ ${getActiveLanguage() === 'en' ? 'Tab JavaScript Control (DevTools)' : 'Controle de JavaScript da Aba (DevTools)'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="flex:1; min-width:240px;">
            <strong>${state.isJsDisabled ? (getActiveLanguage() === 'en' ? '🚫 JavaScript DISABLED on this tab' : '🚫 JavaScript DESATIVADO nesta aba') : (getActiveLanguage() === 'en' ? '✓ JavaScript active on this tab' : '✓ JavaScript ativo nesta aba')}</strong>
            <div style="font-size:14px; color:var(--text-muted); margin-top:2px; line-height:1.4;">
              ${getActiveLanguage() === 'en'
                ? 'When JS is disabled via DevTools, Chrome also pauses in-page panels. To re-enable anytime, use the <strong>extension icon (NOJS badge)</strong> in the toolbar or click <strong>Cancel</strong> on Chrome’s top banner.'
                : 'Ao desativar o JS via DevTools, o Chrome pausa também os painéis dentro da página. Para reativar a qualquer momento, use o <strong>ícone da extensão (badge NOJS)</strong> na barra do navegador ou clique em <strong>Cancelar</strong> no aviso superior do Chrome.'}
            </div>
          </div>
          <button type="button" class="action-btn ${state.isJsDisabled ? 'action-btn-primary' : 'action-btn-secondary'}" id="btn-settings-toggle-js">
            ${state.isJsDisabled ? (getActiveLanguage() === 'en' ? '✓ Re-enable JavaScript' : '✓ Reativar JavaScript') : (getActiveLanguage() === 'en' ? '🚫 Disable JavaScript' : '🚫 Desativar JavaScript')}
          </button>
        </div>

        <div class="settings-section-title">🏛️ ${getActiveLanguage() === 'en' ? 'Author, Credits &amp; Open-Source Acknowledgments' : 'Autor, Créditos &amp; Agradecimentos Open-Source'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px; font-size:14px; line-height:1.45; display:flex; flex-direction:column; gap:8px;">
          <div>
            <strong>Maciota Technical SEO</strong> — ${getActiveLanguage() === 'en' ? 'Created with passion by' : 'Criado por'} <strong>José SEO Ayres</strong>
            <div style="color:var(--text-muted); margin-top:2px;">
              <a href="https://maciota.com.br" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none; font-weight:600;">maciota.com.br ↗</a>
              &nbsp;·&nbsp;
              <a href="https://www.linkedin.com/in/joseseoayres/" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none; font-weight:600;">LinkedIn ↗</a>
              &nbsp;·&nbsp;
              <a href="https://buymeacoffee.com/joseayres" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none; font-weight:600;">☕ Buy Me a Coffee ↗</a>
            </div>
          </div>
          <div style="border-top:1px solid var(--border); padding-top:8px;">
            <strong>WebPerf Snippets (${getActiveLanguage() === 'en' ? 'MIT License' : 'Licença MIT'})</strong> — Joan León &amp; WebPerf team
            <div style="color:var(--text-muted); margin-top:2px;">
              ${getActiveLanguage() === 'en'
                ? 'With deep gratitude for the open-source CWV formulas (TTFB/LCP with <code>activationStart</code>, CLS Session Windows, <code>renderBlockingStatus</code>, LoAF) that power WebPerf Lab.'
                : 'Com imensa gratidão pelas fórmulas open-source de CWV (TTFB/LCP com <code>activationStart</code>, CLS Session Windows, <code>renderBlockingStatus</code>, LoAF) que inspiram o WebPerf Lab.'}
              <a href="https://github.com/nucliweb/webperf-snippets" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none; font-weight:600; margin-left:4px;">github.com/nucliweb/webperf-snippets ↗</a>
            </div>
          </div>
          <div style="border-top:1px solid var(--border); padding-top:8px;">
            <strong>Radix Colors &amp; Radix Icons (${getActiveLanguage() === 'en' ? 'MIT License' : 'Licença MIT'})</strong> — WorkOS / Radix UI
            <div style="color:var(--text-muted); margin-top:2px;">
              ${getActiveLanguage() === 'en'
                ? '12-step semantic color scales (Light/Dark with WCAG/APCA contrast) and 15×15px SVG vector icons.'
                : 'Escala semântica de 12 passos (Light/Dark com contraste WCAG/APCA) e ícones vetoriais SVG 15×15px.'}
              <a href="https://github.com/radix-ui" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none; font-weight:600; margin-left:4px;">github.com/radix-ui ↗</a>
            </div>
          </div>
          <div style="border-top:1px solid var(--border); padding-top:8px;">
            <strong>${getActiveLanguage() === 'en' ? 'Open Web Standards &amp; Community' : 'Padrões Abertos da Web &amp; Comunidade'}</strong>
            <div style="color:var(--text-muted); margin-top:2px;">
              ${getActiveLanguage() === 'en'
                ? 'Thank you to Google Search Central, web.dev, Lighthouse/CrUX, Schema.org, W3C, IETF (RFC 9309 &amp; BCP 47), llmstxt.org, and Cloudflare Agentic Readiness.'
                : 'Agradecimento especial a Google Search Central, web.dev, Lighthouse/CrUX, Schema.org, W3C, IETF (RFC 9309 e BCP 47), llmstxt.org e Cloudflare Agentic Readiness.'}
            </div>
          </div>
        </div>

        <div class="settings-section-title">${getActiveLanguage() === 'en' ? 'HUD Screen Position' : 'Posicionamento da Legenda na Tela'}</div>
        <div class="settings-grid">
          <label class="settings-label">
            <input type="radio" name="hud-pos" value="bottom-center" ${currentSettings.position === 'bottom-center' ? 'checked' : ''}>
            <span>${getActiveLanguage() === 'en' ? 'Bottom Center (Cinema)' : 'Rodapé Centralizado (Cinema)'}</span>
          </label>
          <label class="settings-label">
            <input type="radio" name="hud-pos" value="bottom-bar" ${currentSettings.position === 'bottom-bar' ? 'checked' : ''}>
            <span>${getActiveLanguage() === 'en' ? 'Full Bottom Bar' : 'Barra de Rodapé Completa'}</span>
          </label>
          <label class="settings-label">
            <input type="radio" name="hud-pos" value="top-bar" ${currentSettings.position === 'top-bar' ? 'checked' : ''}>
            <span>${getActiveLanguage() === 'en' ? 'Top Bar' : 'Barra Superior (Topo)'}</span>
          </label>
          <label class="settings-label">
            <input type="radio" name="hud-pos" value="floating-pill" ${currentSettings.position === 'floating-pill' ? 'checked' : ''}>
            <span>${getActiveLanguage() === 'en' ? 'Floating Corner Pill' : 'Pílula Flutuante Canto'}</span>
          </label>
        </div>

        <div class="settings-section-title">${getActiveLanguage() === 'en' ? 'Visual Theme &amp; Font Size' : 'Tema Visual &amp; Tamanho do Texto'}</div>
        <div style="display:flex; gap:16px; flex-wrap:wrap; margin-bottom:16px;">
          <div>
            <label style="font-size:14px; color:var(--text-muted); display:block; margin-bottom:4px;">${t('theme_label')}:</label>
            <select class="settings-select" id="select-theme">
              <option value="system" ${activeThemeSetting === 'system' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'System (Follow OS)' : 'Sistema (Segue SO)'}</option>
              <option value="light" ${activeThemeSetting === 'light' ? 'selected' : ''}>${t('theme_light')}</option>
              <option value="dark" ${activeThemeSetting === 'dark' ? 'selected' : ''}>${t('theme_dark')}</option>
            </select>
          </div>
          <div>
            <label style="font-size:14px; color:var(--text-muted); display:block; margin-bottom:4px;">${getActiveLanguage() === 'en' ? 'Font Size:' : 'Tamanho da Fonte:'}</label>
            <select class="settings-select" id="select-font-size">
              <option value="small" ${currentSettings.fontSize === 'small' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Small (11px)' : 'Pequeno (11px)'}</option>
              <option value="medium" ${currentSettings.fontSize === 'medium' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Medium (13px)' : 'Médio (13px)'}</option>
              <option value="large" ${currentSettings.fontSize === 'large' ? 'selected' : ''}>${getActiveLanguage() === 'en' ? 'Large (15px)' : 'Grande (15px)'}</option>
            </select>
          </div>
        </div>

        <div class="settings-section-title">${getActiveLanguage() === 'en' ? 'CSV / Spreadsheet Export Format (v2.4.9)' : 'Formato de Exportação CSV / Planilhas (v2.4.9)'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px;">
          <div style="font-size:14px; color:var(--text-muted); margin-bottom:8px;">
            ${getActiveLanguage() === 'en' ? 'Choose the delimiter character compatible with your spreadsheet locale:' : 'Escolha o caractere delimitador compatível com o idioma das suas planilhas:'}
          </div>
          <div style="display:flex; gap:12px; flex-wrap:wrap;">
            <label class="settings-label" style="flex:1; min-width:200px; cursor:pointer;">
              <input type="radio" name="modal-csv-delimiter" value="," ${currentSettings.csvDelimiter !== ';' ? 'checked' : ''}>
              <div>
                <strong>${getActiveLanguage() === 'en' ? 'Comma (,) — International' : 'Vírgula (,) — Internacional'}</strong>
                <div style="font-size:14px; color:var(--text-muted);">${getActiveLanguage() === 'en' ? 'Recommended for English Excel &amp; Google Sheets (EN / US)' : 'Recomendado para Excel e Google Sheets em Inglês (EN / US)'}</div>
              </div>
            </label>
            <label class="settings-label" style="flex:1; min-width:200px; cursor:pointer;">
              <input type="radio" name="modal-csv-delimiter" value=";" ${currentSettings.csvDelimiter === ';' ? 'checked' : ''}>
              <div>
                <strong>${getActiveLanguage() === 'en' ? 'Semicolon (;) — Brazil / Europe' : 'Ponto e vírgula (;) — Brasil / Europa'}</strong>
                <div style="font-size:14px; color:var(--text-muted);">${getActiveLanguage() === 'en' ? 'Recommended for Portuguese / European Excel' : 'Recomendado para Excel em Português (PT / BR)'}</div>
              </div>
            </label>
          </div>
        </div>

        <div class="settings-section-title">${getActiveLanguage() === 'en' ? 'URL Exclusion Patterns' : 'Padrões de Exclusão de URLs'}</div>
        <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px; margin-bottom:14px;">
          <div style="font-size:14px; color:var(--text-muted); margin-bottom:6px;">
            ${getActiveLanguage() === 'en' ? 'Hide HUD on the domains below (comma-separated):' : 'A legenda não será exibida nos domínios abaixo (separados por vírgula):'}
          </div>
          <textarea id="modal-txt-excluded" class="settings-select" style="width:100%; height:50px; resize:vertical; font-family:inherit; box-sizing:border-box;">${(currentSettings.excludedUrls || []).join(', ')}</textarea>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px;">
            <button id="modal-btn-save-excluded" class="action-btn" style="font-size:14px;">${getActiveLanguage() === 'en' ? 'Save Exclusions' : 'Salvar Exclusões'}</button>
            <a href="https://www.linkedin.com/in/joseseoayres/" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none; font-size:14px; font-weight:600;">
              By José SEO Ayres ↗
            </a>
          </div>
        </div>

        <div class="settings-section-title">${getActiveLanguage() === 'en' ? 'Chips to Display on HUD Bar' : 'Chips a Exibir na Barra de Legenda'}</div>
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
    const isEn = getActiveLanguage() === 'en';
    if (state.variantsLoading) {
      return `<tr><td colspan="5" style="text-align:center; padding:16px; color:var(--text-muted);">${isEn ? 'Probing URL variants in the background...' : 'Consultando variantes de URL em segundo plano...'}</td></tr>`;
    }
    if (!state.variants || state.variants.length === 0) {
      return `<tr><td colspan="5" style="text-align:center; padding:16px; color:var(--warn);">${isEn ? 'Could not probe URL variants.' : 'Não foi possível realizar a sondagem de variantes de URL.'}</td></tr>`;
    }

    const variantTypeMap = {
      'HTTP (Inseguro)': 'HTTP (Insecure)',
      'HTTPS (Seguro)': 'HTTPS (Secure)',
      'Com www': 'With www',
      'Sem www': 'Without www',
      'Com barra final (/)': 'With trailing slash (/)',
      'Sem barra final': 'Without trailing slash',
      'Case Sensitive (Caminho alternado)': 'Case Sensitive (Swapped case)'
    };

    return state.variants.map((v) => {
      let badgeClass = 'badge-200';
      if (v.status >= 300 && v.status < 400) badgeClass = 'badge-300';
      else if (v.status >= 400 || v.status === 0) badgeClass = 'badge-400';

      let diag = '';
      if (v.isRedirect) {
        diag = `<span style="color:var(--good)">✓ ${isEn ? 'Redirects properly' : 'Redireciona corretamente'}</span>`;
      } else if (v.status === 200) {
        diag = `<span style="color:var(--warn)">⚠️ ${isEn ? 'Returns 200 (Warning if no canonical)' : 'Responde 200 (Alerta se não houver canônica)'}</span>`;
      } else if (v.status === 404) {
        diag = `<span style="color:var(--text-muted)">404 ${isEn ? 'Not found' : 'Não encontrado'}</span>`;
      } else if (v.status === 0) {
        diag = `<span style="color:var(--danger)">⚠️ ${isEn ? 'Unreachable' : 'Inacessível'} (${escapeHtml(v.statusText || (isEn ? 'Network/CORS error' : 'Erro de rede/CORS'))})</span>`;
      } else {
        diag = `<span style="color:var(--text-muted)">${escapeHtml(v.statusText)}</span>`;
      }

      const displayType = isEn ? (variantTypeMap[v.type] || v.type) : v.type;

      return `
        <tr>
          <td><strong>${escapeHtml(displayType)}</strong></td>
          <td><span class="url-truncate" title="${escapeHtml(v.url)}">${escapeHtml(v.url)}</span></td>
          <td><span class="badge-status ${badgeClass}">${v.status || (isEn ? 'Error' : 'Erro')}</span></td>
          <td><span class="url-truncate" title="${escapeHtml(v.redirectLocation || '-')}">${escapeHtml(v.redirectLocation || '-')}</span></td>
          <td>${diag}</td>
        </tr>
      `;
    }).join('');
  }

  function renderHeavyAssetsTables() {
    const isEn = getActiveLanguage() === 'en';
    const { images, js, css, fonts } = state.heavyAssets;
    if (state.totalHeavyCount === 0) {
      return `
        <div class="audit-card">
          <div class="audit-card-title">${isEn ? 'All Optimized!' : 'Tudo Otimizado!'}</div>
          <div class="audit-card-value" style="color:var(--good); font-size:14px;">
            ✓ ${isEn ? 'No asset exceeded the defined size thresholds (Images >100k, JS >850k, CSS >250k, Fonts >100k).' : 'Nenhum recurso ultrapassou os limites de peso definidos (Imagens &gt;100k, JS &gt;850k, CSS &gt;250k, Fontes &gt;100k).'}
          </div>
        </div>
      `;
    }

    let html = '';
    function makeSection(title, list, badgeColor) {
      if (list.length === 0) return '';
      return `
        <div style="margin-bottom:18px;">
          <div style="font-size:14px; font-weight:700; color:var(--text-main); margin-bottom:6px; display:flex; align-items:center; gap:8px;">
            <span>${title}</span>
            <span class="audit-counter ${badgeColor}">${list.length} ${isEn ? (list.length === 1 ? 'item' : 'items') : 'item(ns)'}</span>
          </div>
          <table class="audit-table">
            <thead>
              <tr>
                <th>${isEn ? 'File' : 'Arquivo'}</th>
                <th>${isEn ? 'Size' : 'Tamanho'}</th>
                <th>${isEn ? 'Full URL' : 'URL Completa'}</th>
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

    html += makeSection(isEn ? 'Heavy Images (&gt; 100 KB)' : 'Imagens Pesadas (&gt; 100 KB)', images, 'counter-warn');
    html += makeSection(isEn ? 'Heavy JavaScript (&gt; 850 KB)' : 'JavaScript Pesado (&gt; 850 KB)', js, 'counter-danger');
    html += makeSection(isEn ? 'Heavy CSS Stylesheets (&gt; 250 KB)' : 'Folhas de Estilo CSS Pesadas (&gt; 250 KB)', css, 'counter-warn');
    html += makeSection(isEn ? 'Heavy Web Fonts (&gt; 100 KB)' : 'Fontes Web Pesadas (&gt; 100 KB)', fonts, 'counter-warn');
    return html;
  }

  function renderInteractionsTableRowsHtml() {
    const isEn = getActiveLanguage() === 'en';
    if (!state.vitals.interactions || state.vitals.interactions.length === 0) {
      return `
        <tr>
          <td colspan="11" style="padding:16px; text-align:center; color:var(--text-muted); font-size:14px; line-height:1.5;">
            ${isEn ? 'No clicks recorded yet.' : 'Nenhum clique registrado ainda.'}<br>
            <span style="font-size:14px; opacity:0.8;">
              ${currentSettings.measureLiveInp
          ? (isEn ? 'Measurement is active. Click any button or link on the page to log latency.' : 'A medição está ativa. Clique em qualquer botão ou link da página para registrar a latência.')
          : (isEn ? 'Enable the checkbox above or click "🐢 Simulate 4x CPU + Slow 4G" to measure clicks under throttling.' : 'Ative a caixa de seleção acima ou clique em "🐢 Simular CPU 4x + 4G Lento" para medir cliques em cenário simulado.')}
            </span>
          </td>
        </tr>
      `;
    }

    return state.vitals.interactions.slice().reverse().map(item => {
      const statusClass = item.status === 'Bom' ? 'chip-good' : (item.status === 'Atenção' ? 'chip-warn' : 'chip-danger');
      const sel = item.targetSelector || 'click';
      const selDisplay = sel.length > 25 ? sel.slice(0, 25) + '…' : sel;
      const desc = item.elementDescriptor || '<click>';
      const profile = item.throttleProfile || 'Padrão';
      const script = item.culpritScript || '-';

      const loafTooltip = (item.loafScripts && item.loafScripts.length > 0)
        ? item.loafScripts.map((s, idx) => `${idx + 1}. [${s.invoker}] -> ${s.sourceFileName}: ${s.duration}ms`).join('\n')
        : script;
      const scriptCountBadge = (item.loafScripts && item.loafScripts.length > 1)
        ? `<span style="font-size:14px; background:rgba(192,132,252,0.2); color:#c084fc; padding:1px 4px; border-radius:3px; margin-left:4px;" title="${escapeHtml(loafTooltip)}">+${item.loafScripts.length - 1}</span>`
        : '';

      return `
        <tr>
          <td>#${item.id}</td>
          <td style="color:var(--text-muted);">${item.time}</td>
          <td>
            <div style="font-weight:600; color:var(--text-main); max-width:180px; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(desc)}">
              ${escapeHtml(desc)}
            </div>
            ${item.targetText ? `<div style="font-size:14px; color:var(--text-muted); max-width:180px; overflow:hidden; text-overflow:ellipsis;">"${escapeHtml(item.targetText)}"</div>` : ''}
          </td>
          <td>
            <code class="inp-code-pill" title="${escapeHtml(sel)}">
              ${escapeHtml(selDisplay)}
            </code>
          </td>
          <td><span style="font-size:14px; color:${profile !== 'Padrão' ? 'var(--warn)' : 'var(--text-muted)'}; font-weight:${profile !== 'Padrão' ? '700' : '400'};">${escapeHtml(profile)}</span></td>
          <td><strong class="${statusClass}">${item.duration}ms</strong></td>
          <td style="color:var(--text-muted);">${item.inputDelay}ms</td>
          <td style="color:var(--text-muted);">${item.processingTime}ms</td>
          <td style="color:var(--text-muted);">${item.presentationDelay}ms</td>
          <td>
            <code class="inp-code-pill" style="color:var(--accent); max-width:180px; display:inline-block; overflow:hidden; text-overflow:ellipsis; vertical-align:middle;" title="${escapeHtml(loafTooltip)}">
              ${escapeHtml(script.length > 22 ? script.slice(0, 22) + '…' : script)}
            </code>
            ${scriptCountBadge}
          </td>
          <td><span class="badge-status ${item.status === 'Bom' ? 'badge-200' : (item.status === 'Atenção' ? 'badge-300' : 'badge-400')}">${item.status}</span></td>
        </tr>
      `;
    }).join('');
  }

  function renderInteractionsTableHtml() {
    const isEn = getActiveLanguage() === 'en';
    return `
      <div class="inp-table-wrap">
        <table class="inp-table">
          <thead>
            <tr>
              <th>#</th>
              <th>${isEn ? 'Time' : 'Horário'}</th>
              <th>${isEn ? 'Clicked Element' : 'Elemento Clicado'}</th>
              <th>${isEn ? 'CSS Selector' : 'Seletor CSS'}</th>
              <th>${isEn ? 'Scenario' : 'Cenário'}</th>
              <th>${isEn ? 'Total INP' : 'INP Total'}</th>
              <th>${isEn ? 'Input Delay' : 'Atraso Entrada'}</th>
              <th>${isEn ? 'Processing' : 'Processamento'}</th>
              <th>${isEn ? 'Render Delay' : 'Atraso Render'}</th>
              <th>Script (LoAF)</th>
              <th>${isEn ? 'Rating' : 'Classificação'}</th>
            </tr>
          </thead>
          <tbody id="inp-interactions-table-rows">
            ${renderInteractionsTableRowsHtml()}
          </tbody>
        </table>
      </div>
    `;
  }

  function setupVitalsTabListeners() {
    const chkLiveInp = shadowRoot.getElementById('chk-toggle-live-inp');
    if (chkLiveInp) {
      chkLiveInp.addEventListener('change', () => {
        currentSettings.measureLiveInp = Boolean(chkLiveInp.checked);
        saveSettings({ measureLiveInp: currentSettings.measureLiveInp });
        renderModalContent();
        showToast(currentSettings.measureLiveInp
          ? 'Medição de cliques ativada!'
          : 'Modo leve ativado (apenas INP do carregamento)');
      });
    }

    const chkWebPerfLab = shadowRoot.getElementById('chk-toggle-webperf-lab');
    if (chkWebPerfLab) {
      chkWebPerfLab.addEventListener('change', () => {
        currentSettings.webperfLabEnabled = Boolean(chkWebPerfLab.checked);
        saveSettings({ webperfLabEnabled: currentSettings.webperfLabEnabled });
        const settingsChk = shadowRoot.getElementById('modal-chk-webperf-lab');
        if (settingsChk) settingsChk.checked = currentSettings.webperfLabEnabled;
        const desc = shadowRoot.getElementById('webperf-lab-toggle-desc');
        if (desc) {
          desc.textContent = currentSettings.webperfLabEnabled
            ? '✓ Ativado: Exibindo diagnósticos avançados sob demanda (Ref: WebPerf Snippets — MIT).'
            : 'Desativado por padrão (Modo Leve: 0 KB carregados). Ative para diagnóstico profundo de CWV e rede.';
        }
        loadWebPerfLabSlot();
        showToast(currentSettings.webperfLabEnabled
          ? 'WebPerf Lab ativado!'
          : 'WebPerf Lab desativado (Modo Padrão)');
      });
    }

    const btnThrottle = shadowRoot.getElementById('btn-modal-toggle-throttle');
    if (btnThrottle) {
      btnThrottle.addEventListener('click', async (e) => {
        e.stopPropagation();
        await toggleThrottleInpMode(4, 'slow4g');
        renderModalContent();
      });
    }

    const btnExportInp = shadowRoot.getElementById('btn-export-inp-csv');
    if (btnExportInp) {
      btnExportInp.addEventListener('click', (e) => {
        e.stopPropagation();
        exportInpCsv();
      });
    }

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

    const btnValHreflang = shadowRoot.getElementById('btn-validate-hreflang-returns');
    if (btnValHreflang) {
      btnValHreflang.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!state.lang?.hreflangs || state.lang.hreflangs.length === 0) return;
        btnValHreflang.disabled = true;
        btnValHreflang.textContent = '⏳ Validando links de retorno...';

        chrome.runtime.sendMessage({
          action: 'VALIDATE_HREFLANG_RETURNS',
          currentUrl: window.location.href,
          hreflangs: state.lang.hreflangs
        }, (res) => {
          btnValHreflang.disabled = false;
          btnValHreflang.textContent = '🔄 Revalidar Return Links';
          if (res && res.success && Array.isArray(res.items)) {
            state.hreflangValidation = res.items;
            const slot = shadowRoot.getElementById('hreflang-validation-slot');
            if (slot) {
              slot.innerHTML = renderHreflangValidationHtml(res.items);
            }
            showToast('✓ Validação de Hreflang Return Links concluída!');
          } else {
            showToast('Erro ao validar links de retorno de hreflang.');
          }
        });
      });
    }
  }

  function renderHreflangValidationHtml(items) {
    if (!items || items.length === 0) return '';
    const allValid = items.every(i => i.hasReturn);
    return `
      <div style="margin-top:10px; border:1px solid var(--border); border-radius:var(--radius); overflow:hidden; background:var(--surface);">
        <div style="padding:8px 12px; font-weight:700; font-size:var(--fs-small); background:var(--chip); border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <span>Auditoria de Links de Retorno (Google Bidirecional):</span>
          <span class="audit-counter ${allValid ? 'counter-good' : 'counter-danger'}">
            ${allValid ? '✓ 100% CONFIRMADO' : '🚨 ERRO DE RETORNO DETECTADO'}
          </span>
        </div>
        <table class="audit-table" style="font-size:var(--fs-small); margin:0;">
          <thead>
            <tr>
              <th>Idioma</th>
              <th>URL de Destino</th>
              <th>Status</th>
              <th>Link de Retorno (Recíproco)</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(item => `
              <tr>
                <td><strong>${escapeHtml(item.code)}</strong></td>
                <td style="max-width:220px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                  <a href="${escapeHtml(item.href)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none;">${escapeHtml(item.href)}</a>
                </td>
                <td>${item.status ? `HTTP ${item.status}` : '<span style="color:var(--danger)">Erro</span>'}</td>
                <td>
                  ${item.hasReturn ? `
                    <span style="color:var(--good); font-weight:700;">✓ Retorno OK (${escapeHtml(item.returnCode || 'detectado')})</span>
                  ` : `
                    <span style="color:var(--danger); font-weight:700;" title="A página de destino não declara link rel alternate apontando de volta para esta URL. O Google Search Console ignora a anotação!">
                      🚨 Ausente (Google ignora)
                    </span>
                  `}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div style="padding:8px 12px; font-size:var(--fs-small); color:var(--text-2); border-top:1px solid var(--border); line-height:var(--lh-body);">
          ${allValid 
            ? '✓ Todas as versões linguísticas confirmam a reciprocidade. O Google Search Console aceita plenamente a internacionalização.' 
            : '⚠️ Tags hreflang sem link recíproco são descartadas pelo Google para evitar associações unilaterais indevidas.'}
        </div>
      </div>
    `;
  }

  function copyInteractionsToExcel() {
    if (!state.vitals.interactions || state.vitals.interactions.length === 0) {
      showToast('Nenhuma interação registrada para copiar.');
      return;
    }
    const { isoLocal } = getLocalTimestampInfo();
    const domain = getCurrentCleanDomain();
    const url = window.location.href;
    const headers = ['Data_Hora', 'Dominio', 'URL', '#', 'Horário', 'Elemento', 'Seletor CSS', 'Texto', 'Cenário', 'INP Total (ms)', 'Atraso Entrada (ms)', 'Processamento (ms)', 'Atraso Render (ms)', 'Script (LoAF)', 'Classificação'];
    const rows = state.vitals.interactions.map(item => [
      isoLocal,
      domain,
      url,
      item.id,
      item.time,
      item.elementDescriptor.replace(/[\t\r\n]+/g, ' '),
      item.targetSelector,
      item.targetText.replace(/[\t\r\n]+/g, ' '),
      item.throttleProfile || 'Padrão',
      item.duration,
      item.inputDelay,
      item.processingTime,
      item.presentationDelay,
      item.culpritScript || '-',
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
    const header = '| # | Horário | Elemento | Seletor CSS | Cenário | INP Total | Entrada | Proc. | Render | Script (LoAF) | Status |';
    const divider = '|---|---|---|---|---|---|---|---|---|---|---|';
    const rows = state.vitals.interactions.map(item => {
      const elSafe = item.elementDescriptor.replace(/\|/g, '\\|');
      const selSafe = item.targetSelector.replace(/\|/g, '\\|');
      const scriptSafe = (item.culpritScript || '-').replace(/\|/g, '\\|');
      return `| ${item.id} | ${item.time} | \`${elSafe}\` | \`${selSafe}\` | ${item.throttleProfile || 'Padrão'} | ${item.duration}ms | ${item.inputDelay}ms | ${item.processingTime}ms | ${item.presentationDelay}ms | \`${scriptSafe}\` | ${item.status} |`;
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
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '0';
      ta.style.width = '2em';
      ta.style.height = '2em';
      ta.style.padding = '0';
      ta.style.border = 'none';
      ta.style.outline = 'none';
      ta.style.boxShadow = 'none';
      ta.style.background = 'transparent';
      document.body.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const successful = document.execCommand('copy');
      document.body.removeChild(ta);
      if (successful) {
        showToast(msg);
      } else {
        showToast('Falha ao copiar para o clipboard.');
      }
    } catch (e) {
      showToast('Falha ao copiar para o clipboard.');
    }
  }

  function renderChipCheckboxes() {
    const isEn = getActiveLanguage() === 'en';
    const chipsMap = [
      { key: 'status', label: isEn ? 'HTTP Status (Redirect / 200)' : 'Status HTTP (Redirect / 200)' },
      { key: 'ssl', label: isEn ? 'SSL Certificate / HTTPS' : 'Certificado SSL / HTTPS' },
      { key: 'doctype', label: 'DocType (HTML5 / W3C)' },
      { key: 'lang', label: 'HTML Lang & Hreflang' },
      { key: 'contentType', label: 'Content-Type / Charset' },
      { key: 'social', label: 'Social (OpenGraph & Twitter Card)' },
      { key: 'ttfb', label: isEn ? 'TTFB (Time to First Byte)' : 'TTFB (Tempo até o 1º Byte)' },
      { key: 'vitals', label: 'Core Web Vitals (LCP, CLS, INP)' },
      { key: 'title', label: isEn ? 'Title (Length & Count)' : 'Title (Tamanho & Contagem)' },
      { key: 'desc', label: 'Meta Description' },
      { key: 'canonical', label: isEn ? 'Canonical URL' : 'URL Canônica' },
      { key: 'robots', label: 'Meta Robots (index/noindex)' },
      { key: 'robotsTxt', label: isEn ? 'Robots.txt (Googlebot Crawl)' : 'Robots.txt (Bloqueio do Googlebot)' },
      { key: 'headings', label: 'Headings (v2.0)' },
      { key: 'sitemap', label: isEn ? 'XML Sitemap Presence (v2.0)' : 'Presença em Sitemap XML (v2.0)' },
      { key: 'schema', label: isEn ? 'Schema Types' : 'Tipos de Schemas' },
      { key: 'tags', label: isEn ? 'Tracking Tags & Privacy (v2.5)' : 'Tags de Rastreamento & LGPD (v2.5)' },
      { key: 'htmlSize', label: isEn ? 'HTML Size' : 'Tamanho do HTML' },
      { key: 'heavyAssets', label: isEn ? 'Heavy Assets (&gt;Limits)' : 'Assets Pesados (&gt;Limites)' },
      { key: 'variants', label: isEn ? 'URL Variants' : 'Variantes de URL' }
    ];

    return chipsMap.map(({ key, label }) => `
      <label class="settings-label">
        <input type="checkbox" data-chip-key="${key}" ${currentSettings.chips[key] !== false ? 'checked' : ''}>
        <span>${label}</span>
      </label>
    `).join('');
  }

  function setupSettingsListeners() {
    const chkPersistGlobal = shadowRoot.getElementById('modal-chk-persist-global');
    if (chkPersistGlobal) {
      chkPersistGlobal.addEventListener('change', () => {
        saveSettings({ persistentGlobal: Boolean(chkPersistGlobal.checked) });
        showToast(chkPersistGlobal.checked
          ? 'Modo Persistente Global ATIVADO para todos os websites!'
          : 'Modo Persistente Global desativado.');
        if (chkPersistGlobal.checked) {
          lastAutoSavedUrl = '';
          schedulePersistentAutoSave(600);
        }
      });
    }

    const btnSavePersistFolder = shadowRoot.getElementById('modal-btn-save-persist-folder');
    if (btnSavePersistFolder) {
      btnSavePersistFolder.addEventListener('click', () => {
        const inp = shadowRoot.getElementById('modal-input-persist-folder');
        const folder = (inp?.value || 'MaciotaSEO').trim() || 'MaciotaSEO';
        saveSettings({ persistentFolder: folder });
        showToast(`Pasta de destino salva: Downloads/${folder}`);
      });
    }

    const btnOpenPersistHub = shadowRoot.getElementById('modal-btn-open-persist-hub');
    if (btnOpenPersistHub) {
      btnOpenPersistHub.addEventListener('click', () => {
        openPersistentHubModal();
      });
    }

    const selPersistSamePage = shadowRoot.getElementById('modal-select-persist-same-page');
    if (selPersistSamePage) {
      selPersistSamePage.addEventListener('change', () => {
        saveSettings({ persistentSamePageFreq: selPersistSamePage.value });
        showToast(`Regularidade da mesma página: ${selPersistSamePage.selectedOptions[0]?.text}`);
      });
    }

    const selPersistCooldown = shadowRoot.getElementById('modal-select-persist-cooldown');
    if (selPersistCooldown) {
      selPersistCooldown.addEventListener('change', () => {
        saveSettings({ persistentCooldownMin: Number(selPersistCooldown.value) });
        saveSettings({ webperfLabEnabled: currentSettings.webperfLabEnabled });
        const vitalsChk = shadowRoot.getElementById('chk-toggle-webperf-lab');
        if (vitalsChk) vitalsChk.checked = currentSettings.webperfLabEnabled;
        showToast(currentSettings.webperfLabEnabled
          ? 'WebPerf Lab ativado!'
          : 'WebPerf Lab desativado (Modo Padrão)');
      });
    }

    const chkModalPomodoro = shadowRoot.getElementById('modal-chk-pomodoro');
    if (chkModalPomodoro) {
      chkModalPomodoro.addEventListener('change', () => {
        const enabled = Boolean(chkModalPomodoro.checked);
        currentSettings.pomodoroEnabled = enabled;
        saveSettings({ pomodoroEnabled: enabled });
        if (isContextValid()) {
          chrome.runtime.sendMessage({ action: 'POMODORO_SET_ENABLED', enabled }, () => {});
        }
        updateHudView();
        showToast(enabled ? 'Pomodoro ativado na barra!' : 'Pomodoro desativado (0 KB em espera).');
      });
    }

    const chkModalCrosstags = shadowRoot.getElementById('modal-chk-crosstags');
    if (chkModalCrosstags) {
      chkModalCrosstags.addEventListener('change', () => {
        const enabled = Boolean(chkModalCrosstags.checked);
        currentSettings.crosstagEnabled = enabled;
        saveSettings({ crosstagEnabled: enabled });
        updateHudView();
        startCrosstagMinuteTick();
        showToast(enabled ? 'Pílula Crosstag ativada!' : 'Pílula Crosstag desativada.');
      });
    }

    const btnSettingsJs = shadowRoot.getElementById('btn-settings-toggle-js');
    if (btnSettingsJs) {
      btnSettingsJs.addEventListener('click', () => {
        toggleDisableJs(!state.isJsDisabled, false);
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
        saveMaciotaTheme(themeSelect.value);
      });
    }

    const fontSelect = shadowRoot.getElementById('select-font-size');
    if (fontSelect) {
      fontSelect.addEventListener('change', () => {
        saveSettings({ fontSize: fontSelect.value });
      });
    }

    const delimRadios = shadowRoot.querySelectorAll('input[name="modal-csv-delimiter"]');
    delimRadios.forEach((r) => {
      r.addEventListener('change', () => {
        if (r.checked) {
          const newDelim = r.value;
          currentSettings.csvDelimiter = newDelim;
          saveSettings({ csvDelimiter: newDelim });
          shadowRoot.querySelectorAll('.delim-pill').forEach(p => {
            p.classList.toggle('is-active', p.getAttribute('data-delim') === newDelim);
          });
          updateExportButtons(activeModalTabId);
          showToast(`Delimitador CSV: "${newDelim}" (${newDelim === ',' ? 'Vírgula - EN/US' : 'Ponto e Vírgula - PT/BR'})`);
        }
      });
    });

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

    if (currentSettings.webperfLabEnabled && activeModalTabId === 'tab-vitals') {
      loadWebPerfLabSlot();
    }
  }

  function getExportRows() {
    try { analyzeLangAndHreflang(); } catch (_) {}
    const hreflangRows = (state.lang?.hreflangs || []).map(h => ({
      categoria: 'Internacionalização',
      metrica: `Hreflang [${h.code}]`,
      valor: h.href || '-',
      status: h.validation?.status === 'danger' ? 'INVÁLIDO' : (h.validation?.status === 'warn' ? 'NÃO CANÔNICO' : 'VÁLIDO')
    }));
    const rows = [
      { categoria: 'Geral', metrica: 'URL da Página', valor: window.location.href, status: 'Auditada' },
      {
        categoria: 'Geral',
        metrica: 'Status HTTP',
        valor: state.hasRedirect ? `200 OK (${state.redirectCount} redirect(s) na navegação - ${state.redirectDuration}ms)` : '200 OK (Direto)',
        status: state.hasRedirect ? 'COM REDIRECT' : 'DIRETO'
      },
      {
        categoria: 'Segurança',
        metrica: 'Protocolo HTTPS',
        valor: state.ssl.isHttps ? 'HTTPS Seguro' : 'HTTP Não Seguro',
        status: state.ssl.isHttps ? 'SEGURO' : 'INSEGURO'
      },
      {
        categoria: 'Segurança',
        metrica: 'Versão do TLS',
        valor: state.ssl.tlsVersion || (state.ssl.isHttps ? 'TLS 1.3' : 'N/A'),
        status: state.ssl.tlsGrade === 'danger' ? 'OBSOLETO' : (state.ssl.tlsGrade === 'excellent' ? 'MODERNO (estável)' : 'SEGURO')
      },
      {
        categoria: 'Segurança',
        metrica: 'Certificado SSL',
        valor: state.ssl.valid ? `${state.ssl.statusText} (${state.ssl.issuer || 'Emissor verificado'})` : state.ssl.reason,
        status: state.ssl.valid ? (state.ssl.daysRemaining !== null && state.ssl.daysRemaining < 15 ? 'EXPIRANDO EM BREVE' : 'VÁLIDO') : 'INVÁLIDO'
      },
      {
        categoria: 'Segurança',
        metrica: 'Validade do Certificado',
        valor: state.ssl.daysRemaining !== null ? `${state.ssl.daysRemaining} dia(s) restante(s) (Expira: ${state.ssl.expiresAt || '-'})` : (state.ssl.isHttps ? 'Ativo' : 'N/A'),
        status: state.ssl.daysRemaining !== null ? (state.ssl.daysRemaining < 15 ? 'ATENÇÃO' : 'OK') : (state.ssl.isHttps ? 'OK' : 'ALERTA')
      },
      {
        categoria: 'Segurança',
        metrica: 'Cabeçalho HSTS',
        valor: state.ssl.hsts ? `HSTS Ativo (${state.ssl.hstsHeader || 'Presente'})` : 'HSTS Ausente',
        status: state.ssl.hsts ? 'SEGURO' : 'RECOMENDADO'
      },
      {
        categoria: 'Segurança',
        metrica: 'Conteúdo Misto (Mixed Content)',
        valor: state.ssl.mixedContentCount > 0 ? `${state.ssl.mixedContentCount} recurso(s) HTTP inseguro(s)` : 'Nenhum recurso HTTP inseguro encontrado',
        status: state.ssl.mixedContentCount > 0 ? 'CONTEÚDO MISTO DETECTADO' : '100% HTTPS'
      },
      {
        categoria: 'Segurança',
        metrica: 'Security Headers Score',
        valor: state.ssl.securityHeaders ? `${state.ssl.securityHeaders.score} de ${state.ssl.securityHeaders.total} proteções ativas` : (state.ssl.isHttps ? 'Validando' : 'Inseguro (HTTP)'),
        status: state.ssl.securityHeaders ? (state.ssl.securityHeaders.score >= 3 ? 'SEGURO' : 'ATENÇÃO') : 'N/A'
      },
      {
        categoria: 'Segurança',
        metrica: 'ClickJacking Protection',
        valor: state.ssl.securityHeaders?.clickjacking ? (state.ssl.securityHeaders.clickjacking.protected ? `Protegido (${state.ssl.securityHeaders.clickjacking.mechanism || 'Ativo'})` : 'Vulnerável (Ausente)') : 'N/A',
        status: state.ssl.securityHeaders?.clickjacking?.protected ? 'SEGURO' : 'VULNERÁVEL'
      },
      {
        categoria: 'Segurança',
        metrica: 'MIME Type Sniffing (X-Content-Type-Options)',
        valor: state.ssl.securityHeaders?.contentSniffing ? (state.ssl.securityHeaders.contentSniffing.protected ? 'Protegido (nosniff)' : 'Ausente') : 'N/A',
        status: state.ssl.securityHeaders?.contentSniffing?.protected ? 'SEGURO' : 'RECOMENDADO'
      },
      {
        categoria: 'Segurança',
        metrica: 'Content-Security-Policy (CSP)',
        valor: state.ssl.securityHeaders?.csp ? (state.ssl.securityHeaders.csp.active ? `Ativo (${state.ssl.securityHeaders.csp.directivesPresent?.join(', ') || 'Diretivas básicas'})` : 'Ausente') : 'N/A',
        status: state.ssl.securityHeaders?.csp?.active ? (state.ssl.securityHeaders.csp.directivesMissing?.length === 0 ? 'COMPLETO' : 'PARCIAL') : 'RECOMENDADO'
      },
      {
        categoria: 'Performance de Rede',
        metrica: 'Compressão HTTP (Content-Encoding)',
        valor: state.networkPerf?.compression?.isCompressed ? `${state.networkPerf.compression.encoding.toUpperCase()} (${state.networkPerf.compression.ratio})` : 'Sem compressão',
        status: state.networkPerf?.compression?.status === 'good' ? 'COMPRIMIDO' : 'ATENÇÃO'
      },
      {
        categoria: 'Performance de Rede',
        metrica: 'Cabeçalho Last-Modified',
        valor: state.networkPerf?.lastModified?.date || 'Não declarado',
        status: state.networkPerf?.lastModified?.hasHeader ? 'PRESENTE' : 'AUSENTE'
      },
      {
        categoria: 'Performance de Rede',
        metrica: 'Cache-Control (HTTP)',
        valor: state.networkPerf?.caching?.summary || 'Padrão',
        status: state.networkPerf?.caching?.status?.toUpperCase() || 'INFO'
      },
      {
        categoria: 'Estrutura DOM',
        metrica: 'Total de Elementos no DOM',
        valor: `${state.domDiagnostics?.totalElements || 0} nós`,
        status: state.domDiagnostics?.totalElements > 1400 ? 'EXCESSIVO' : (state.domDiagnostics?.totalElements > 800 ? 'MODERADO' : '0 recursos acima dos limites configurados')
      },
      {
        categoria: 'Estrutura DOM',
        metrica: 'Profundidade Máxima DOM (Max Depth)',
        valor: `${state.domDiagnostics?.maxDepth || 0} níveis`,
        status: (state.domDiagnostics?.maxDepth || 0) < 32 ? 'ADEQUADO' : 'PROFUNDO'
      },
      {
        categoria: 'CSS & Estilos',
        metrica: 'Total de Regras CSS',
        valor: `${state.cssDiagnostics?.rulesCount || 0} regras (${state.cssDiagnostics?.sheetsCount || 0} stylesheets, ${state.cssDiagnostics?.inlineStylesCount || 0} style)`,
        status: 'INFO'
      },
      {
        categoria: 'CSS & Estilos',
        metrica: 'Regras @import em CSS',
        valor: state.cssDiagnostics?.importCount > 0 ? `${state.cssDiagnostics.importCount} detectada(s)` : 'Zero @import',
        status: state.cssDiagnostics?.importCount > 0 ? 'ALERTA (BLOQUEIO)' : '0 recursos acima dos limites configurados'
      },
      {
        categoria: 'CSS & Estilos',
        metrica: 'Uso de !important em CSS',
        valor: `${state.cssDiagnostics?.importantCount || 0} ocorrência(s)`,
        status: (state.cssDiagnostics?.importantCount || 0) > 25 ? 'ATENÇÃO' : 'ACEITÁVEL'
      },
      {
        categoria: 'Tipografia Web',
        metrica: 'Webfonts Carregadas',
        valor: `${state.webfontsDiagnostics?.totalCount || 0} fontes (${state.webfontsDiagnostics?.totalFormatted || '0 KB'})`,
        status: 'INFO'
      },
      {
        categoria: 'Tipografia Web',
        metrica: 'Formatos Modernos (WOFF2)',
        valor: `${state.webfontsDiagnostics?.woff2Count || 0} WOFF2, ${state.webfontsDiagnostics?.woffCount || 0} WOFF, ${(state.webfontsDiagnostics?.ttfCount || 0) + (state.webfontsDiagnostics?.otfCount || 0)} TTF/OTF`,
        status: (state.webfontsDiagnostics?.ttfCount || 0) + (state.webfontsDiagnostics?.otfCount || 0) > 0 ? 'CONVERTER TTF/OTF' : 'MODERNO (WOFF2)'
      },
      {
        categoria: 'Performance & Renderização',
        metrica: 'Recursos Bloqueantes de Renderização',
        valor: `${(state.renderBlockingDiagnostics?.blockingCssCount || 0) + (state.renderBlockingDiagnostics?.blockingJsCount || 0)} recurso(s) (${state.renderBlockingDiagnostics?.blockingCssCount || 0} CSS, ${state.renderBlockingDiagnostics?.blockingJsCount || 0} JS)`,
        status: (state.renderBlockingDiagnostics?.blockingJsCount || 0) > 0 ? 'CRÍTICO' : ((state.renderBlockingDiagnostics?.blockingCssCount || 0) > 0 ? 'ATENÇÃO' : 'ZERO BLOQUEIOS')
      },
      {
        categoria: 'Performance & LCP',
        metrica: 'Lazyload Above the Fold (Viewport Inicial)',
        valor: state.lazyloadAboveFold?.lazyAboveFoldCount > 0 ? `${state.lazyloadAboveFold.lazyAboveFoldCount} imagem(ns) no topo com loading='lazy'` : 'Nenhuma imagem no topo com lazyloading atrasado',
        status: state.lazyloadAboveFold?.lazyAboveFoldCount > 0 ? 'ERRO DE LCP' : '0 recursos acima dos limites configurados'
      },
      {
        categoria: 'Estrutura',
        metrica: 'Doctype (Tipo de Documento)',
        valor: state.doctype?.declared ? state.doctype.summary : 'Ausente (Quirks Mode)',
        status: state.doctype?.status === 'good' ? 'HTML5 (STANDARD)' : (state.doctype?.declared ? 'LEGADO' : 'QUIRKS MODE')
      },
      {
        categoria: 'Internacionalização',
        metrica: 'HTML Lang',
        valor: state.lang?.hasLang ? `lang="${state.lang.code}"` : 'Ausente',
        status: state.lang?.hasLang ? 'CONFIGURADO' : 'AUSENTE'
      },
      {
        categoria: 'Internacionalização',
        metrica: 'Hreflang Tags',
        valor: state.lang?.hreflangs && state.lang.hreflangs.length > 0 ? `${state.lang.hreflangs.length} tag(s) declarada(s) (detalhadas abaixo)` : 'Nenhuma tag hreflang',
        status: `${state.lang?.hreflangCount || 0} idioma(s)`
      },
      ...hreflangRows,
      {
        categoria: 'Metatags',
        metrica: 'Content-Type / Charset',
        valor: `${state.contentType?.mimeType || 'text/html'}; charset=${state.contentType?.charset || 'UTF-8'}`,
        status: state.contentType?.isUtf8 ? 'UTF-8 (STANDARD)' : 'ATENÇÃO'
      },
      {
        categoria: 'Redes Sociais',
        metrica: 'OpenGraph (Facebook/LinkedIn)',
        valor: state.social?.hasOg ? `Detectado (${state.social.ogCount} tags)` : 'Ausente ou incompleto',
        status: state.social?.hasOg ? 'PRESENTE' : 'AUSENTE'
      },
      {
        categoria: 'Redes Sociais',
        metrica: 'Twitter / X Card',
        valor: state.social?.hasTwitter ? `Detectado (${state.social.twitterCount} tags)` : 'Ausente',
        status: state.social?.hasTwitter ? 'PRESENTE' : 'AUSENTE'
      },
      { categoria: 'Metatags', metrica: 'Title', valor: `${state.title} (${state.titleLength} caracteres)`, status: state.titleStatus.toUpperCase() },
      { categoria: 'Metatags', metrica: 'Meta Description', valor: `${state.description || 'Ausente'} (${state.descriptionLength} caracteres)`, status: state.descriptionStatus.toUpperCase() },
      { categoria: 'Metatags', metrica: 'Canonical', valor: state.canonical || 'Ausente', status: state.canonicalText },
      { categoria: 'Metatags', metrica: 'Meta Robots', valor: state.robots, status: state.robotsStatus.toUpperCase() },
      {
        categoria: 'Rastreabilidade',
        metrica: 'Robots.txt (Googlebot)',
        valor: state.robotsTxt?.isBlocked ? `Bloqueada (${state.robotsTxt.matchedRule || 'Disallow'})` : (state.robotsTxt?.redirected ? `Erro (Redirecionamento 3xx)` : ((state.robotsTxt?.hasError || state.robotsTxt?.exists === false || (state.robotsTxt?.status && state.robotsTxt.status !== 200)) ? `Erro HTTP ${state.robotsTxt?.status || 'Falha'}` : 'Liberada para rastreamento')),
        status: state.robotsTxt?.isBlocked ? 'BLOQUEADA' : (state.robotsTxt?.redirected ? 'ERRO REDIRECIONAMENTO' : ((state.robotsTxt?.hasError || state.robotsTxt?.exists === false || (state.robotsTxt?.status && state.robotsTxt.status !== 200)) ? `ERRO HTTP ${state.robotsTxt?.status || ''}`.trim() : 'PERMITIDO'))
      },
      { categoria: 'Metatags', metrica: 'Viewport', valor: state.viewport || 'Ausente', status: state.viewportStatus.toUpperCase() },
      { categoria: 'Estrutura', metrica: 'Headings H1', valor: state.h1List.join(' | ') || 'Ausente', status: `${state.h1List.length} tag(s)` },
      { categoria: 'Estrutura', metrica: 'Presença em Sitemap', valor: state.sitemapResult?.listed ? `Sim (${state.sitemapResult.sitemapUrl})` : 'Não listada', status: state.sitemapResult?.listed ? 'OK' : 'ALERTA' },
      { categoria: 'Estrutura', metrica: 'Schemas Encontrados', valor: state.schemas.join(', ') || 'Nenhum', status: `${state.schemas.length} tipos` },
      { categoria: 'Breadcrumbs', metrica: 'Conformidade Breadcrumbs', valor: state.breadcrumbs?.label || '-', status: state.breadcrumbs?.summary || '-' },
      { categoria: 'Breadcrumbs', metrica: 'BreadcrumbList (Schema.org)', valor: state.breadcrumbs?.hasSchema ? `${state.breadcrumbs?.schemaItems?.length || 0} item(ns)` : 'Ausente', status: state.breadcrumbs?.hasSchema ? 'PRESENTE' : 'AUSENTE' },
      { categoria: 'Breadcrumbs', metrica: 'Breadcrumbs no Frontend (DOM)', valor: state.breadcrumbs?.hasFrontend ? `${state.breadcrumbs?.frontendItems?.length || 0} nível(is)` : 'Ausente', status: state.breadcrumbs?.hasFrontend ? 'VISÍVEL' : (state.editorial?.isContentPage ? 'OBRIGATÓRIO AUSENTE' : 'NÃO DETECTADO') },
      { categoria: 'Editorial & E-E-A-T', metrica: 'Classificação de Conteúdo', valor: state.editorial?.isContentPage ? 'Página Editorial (Blog/Artigo/Notícia)' : 'Página Institucional / Geral', status: state.editorial?.isContentPage ? 'EDITORIAL' : 'GERAL' },
      { categoria: 'Editorial & E-E-A-T', metrica: 'Autor no Frontend', valor: state.editorial?.authorName || 'Não detectado', status: state.editorial?.hasAuthor ? 'IDENTIFICADO' : (state.editorial?.isContentPage ? 'ALERTA: AUSENTE' : 'OPCIONAL') },
      { categoria: 'Editorial & E-E-A-T', metrica: 'Autor no Schema.org', valor: state.editorial?.schemaAuthorName || 'Não declarado', status: state.editorial?.schemaAuthors?.length > 0 ? `${state.editorial.schemaAuthors.length} declarado(s)` : 'AUSENTE' },
      { categoria: 'Editorial & E-E-A-T', metrica: 'Coerência Autor (Frontend vs Schema)', valor: state.editorial?.authorComparison?.label || '-', status: state.editorial?.authorComparison?.details || '-' },
      { categoria: 'Editorial & E-E-A-T', metrica: 'Link da Bio do Autor', valor: state.editorial?.authorHref || '-', status: state.editorial?.hasAuthorLink ? 'LINK PRESENTE' : 'SEM LINK' },
      { categoria: 'Editorial & E-E-A-T', metrica: 'Atributo rel="author"', valor: state.editorial?.hasRelAuthor ? 'rel="author" presente' : 'Ausente', status: state.editorial?.hasRelAuthor ? 'CONFORME GOOGLE' : (state.editorial?.hasAuthorLink ? 'FALTA REL=AUTHOR' : 'SEM LINK') },
      { categoria: 'Editorial & E-E-A-T', metrica: 'Data de Publicação / Modificação', valor: state.editorial?.dateDisplay || 'Não detectada', status: state.editorial?.hasDate ? `${state.editorial?.dateType === 'modified' ? 'ATUALIZADO' : 'PUBLICADO'}` : (state.editorial?.isContentPage ? 'ALERTA: SEM DATA' : 'OPCIONAL') },
      { categoria: 'Tecnologias (Stack)', metrica: 'CMS / E-commerce', valor: state.techAnalysis?.summary?.cms || 'Não detectado', status: state.techAnalysis?.summary?.primaryCms || '-' },
      { categoria: 'Tecnologias (Stack)', metrica: 'Framework Web / JS', valor: state.techAnalysis?.summary?.framework || 'Não detectado', status: state.techAnalysis?.summary?.primaryFramework || '-' },
      { categoria: 'Tecnologias (Stack)', metrica: 'CDN / Servidor', valor: state.techAnalysis?.summary?.cdn || 'Não detectado', status: state.techAnalysis?.summary?.primaryCdn || '-' },
      { categoria: 'Tecnologias (Stack)', metrica: 'Tag Manager', valor: state.techAnalysis?.summary?.tagManager || 'Nenhum', status: 'OK' },
      { categoria: 'Tecnologias (Stack)', metrica: 'Analytics & RUM', valor: state.techAnalysis?.summary?.analytics || 'Nenhum', status: 'OK' },
      { categoria: 'Tecnologias (Stack)', metrica: 'Advertising & Pixels', valor: state.techAnalysis?.summary?.advertising || 'Nenhum', status: 'OK' },
      { categoria: 'Tecnologias (Stack)', metrica: 'UI & CSS Framework', valor: state.techAnalysis?.summary?.uiCss || 'Não detectado', status: 'OK' },
      { categoria: 'Tecnologias (Stack)', metrica: 'Total de Tecnologias', valor: String(state.techAnalysis?.totalCount || 0), status: `${state.techAnalysis?.totalCount || 0} detectadas` },
      { categoria: 'Tecnologias (Stack)', metrica: 'Stack Completa', valor: state.techAnalysis?.summary?.allList || 'Nenhuma detectada', status: 'OK' },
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

  function getActiveTabExportData(tabId) {
    const currentTab = tabId || activeModalTabId || 'tab-meta';
    const TAB_NAMES = {
      'tab-findings': 'Achados da Página',
      'tab-meta': 'Documento, HTTP & Metas',
      'tab-headings': 'Headings (H1-H6)',
      'tab-links': 'Links Semânticos',
      'tab-breadcrumbs': 'Breadcrumbs',
      'tab-editorial': 'Editorial & E-E-A-T',
      'tab-sitemap': 'Sitemap XML',
      'tab-variants': 'Variantes de URL',
      'tab-assets': 'Assets, CSS & Mídia',
      'tab-vitals': 'Core Web Vitals & WebPerf',
      'tab-schemas': 'Schema & Dados Estruturados',
      'tab-tags': 'Tags & LGPD',
      'tab-tech': 'Tecnologias Detectadas',
      'tab-agentic': 'Adequação Agentic',
      'tab-diff': 'Histórico & Diff On-Page',
      'tab-pomodoro': 'Pomodoro & Tarefas',
      'tab-crosstags': 'Crosstags (Tickets)',
      'tab-scripts': 'Scripts & Comandos',
      'tab-settings': 'Configurações'
    };
    const tabName = TAB_NAMES[currentTab] || 'Metatags';

    if (currentTab === 'tab-findings') {
      const headers = ['Severidade', 'Achado / Diagnóstico', 'Contexto / Valor', 'Veredito & Recomendação', 'Aba de Origem'];
      const findings = typeof getAllFindingsList === 'function' ? getAllFindingsList() : [];
      const rows = [];
      if (findings && findings.length > 0) {
        findings.forEach(f => {
          rows.push([
            f.severity === 'err' ? 'ERRO (!)' : 'ALERTA (AVISO)',
            f.name || '-',
            f.value || '-',
            f.verdictText || '-',
            f.tabId ? (TAB_NAMES[f.tabId] || f.tabId) : '-'
          ]);
        });
      } else {
        rows.push(['OK', 'Nenhum problema encontrado', '100% em conformidade', 'A página não apresenta alertas ou erros críticos de SEO', 'Geral']);
      }
      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-meta') {
      try { analyzeLangAndHreflang(); } catch (_) {}
      const headers = ['Item / Métrica', 'Valor Detectado', 'Status / Classificação', 'Detalhes & Recomendações'];
      const hreflangMetaRows = (state.lang?.hreflangs || []).map(h => [
        `Hreflang [${h.code}]`,
        h.href || '-',
        h.validation?.status === 'danger' ? 'INVÁLIDO' : (h.validation?.status === 'warn' ? 'NÃO CANÔNICO' : 'VÁLIDO'),
        h.validation?.issue || 'Tag hreflang declarada na página'
      ]);
      const rows = [
        ['URL da Página', window.location.href, 'Auditada', 'URL da página em análise'],
        ['Status HTTP', state.hasRedirect ? `30x ➔ 200 OK (${state.redirectCount}x)` : '200 OK', state.hasRedirect ? 'COM REDIRECT' : 'DIRETO', state.hasRedirect ? `Latência de redirecionamento: ${state.redirectDuration}ms` : 'Acesso direto sem saltos'],
        ['Protocolo HTTPS', state.ssl?.isHttps ? 'HTTPS Seguro' : 'HTTP Não Seguro', state.ssl?.isHttps ? 'SEGURO' : 'INSEGURO', state.ssl?.isHttps ? 'Conexão criptografada via TLS' : 'Conexão insegura via HTTP puro'],
        ['Versão do TLS', state.ssl?.tlsVersion || (state.ssl?.isHttps ? 'TLS 1.3' : 'N/A'), state.ssl?.tlsGrade === 'danger' ? 'OBSOLETO' : (state.ssl?.tlsGrade === 'excellent' ? 'MODERNO (estável)' : 'SEGURO'), state.ssl?.tlsRecommendation || (state.ssl?.isHttps ? 'Criptografia moderna de ponta a ponta ativa' : 'Página sem criptografia')],
        ['Certificado SSL', state.ssl?.valid ? (state.ssl.statusText || 'Válido') : (state.ssl?.reason || 'Inválido'), state.ssl?.valid ? (state.ssl.daysRemaining !== null && state.ssl.daysRemaining < 15 ? 'EXPIRANDO EM BREVE' : 'VÁLIDO') : 'INVÁLIDO', `Emissor: ${state.ssl?.issuer || 'Verificado'}`],
        ['Validade do Certificado', state.ssl?.daysRemaining !== null ? `${state.ssl.daysRemaining} dia(s) restante(s)` : (state.ssl?.isHttps ? 'Ativo' : 'N/A'), state.ssl?.daysRemaining !== null ? (state.ssl.daysRemaining < 15 ? 'ATENÇÃO' : 'OK') : 'N/A', `Expira em: ${state.ssl?.expiresAt || '-'}`],
        ['Cabeçalho HSTS', state.ssl?.hsts ? 'HSTS Ativo' : 'HSTS Ausente', state.ssl?.hsts ? 'SEGURO' : 'RECOMENDADO', state.ssl?.hstsHeader || 'Strict-Transport-Security'],
        ['Conteúdo Misto (Mixed Content)', state.ssl?.mixedContentCount > 0 ? `${state.ssl.mixedContentCount} recurso(s) inseguro(s)` : 'Nenhum recurso HTTP inseguro', state.ssl?.mixedContentCount > 0 ? 'CONTEÚDO MISTO DETECTADO' : '100% HTTPS', state.ssl?.mixedContentCount > 0 ? 'Existem requisições HTTP dentro da página HTTPS' : 'Todos os recursos carregam via HTTPS'],
        ['Security Headers Score', state.ssl?.securityHeaders ? `${state.ssl.securityHeaders.score}/${state.ssl.securityHeaders.total} ativas` : (state.ssl?.isHttps ? 'Validando' : 'Inseguro'), state.ssl?.securityHeaders?.score >= 3 ? 'SEGURO' : 'ATENÇÃO', 'Proteções essenciais de cabeçalhos de segurança'],
        ['ClickJacking Protection', state.ssl?.securityHeaders?.clickjacking?.protected ? `Protegido (${state.ssl.securityHeaders.clickjacking.mechanism || 'Ativo'})` : 'Vulnerável (Ausente)', state.ssl?.securityHeaders?.clickjacking?.protected ? 'SEGURO' : 'VULNERÁVEL', state.ssl?.securityHeaders?.clickjacking?.recommendation || 'Content-Security-Policy: frame-ancestors ou X-Frame-Options'],
        ['MIME Sniffing (nosniff)', state.ssl?.securityHeaders?.contentSniffing?.protected ? 'Ativo (nosniff)' : 'Ausente', state.ssl?.securityHeaders?.contentSniffing?.protected ? 'SEGURO' : 'RECOMENDADO', state.ssl?.securityHeaders?.contentSniffing?.recommendation || 'X-Content-Type-Options: nosniff'],
        ['Content-Security-Policy (CSP)', state.ssl?.securityHeaders?.csp?.active ? `Ativo (${state.ssl.securityHeaders.csp.directivesPresent?.join(', ') || 'Diretivas'})` : 'Ausente', state.ssl?.securityHeaders?.csp?.active ? (state.ssl.securityHeaders.csp.directivesMissing?.length === 0 ? 'COMPLETO' : 'PARCIAL') : 'RECOMENDADO', state.ssl?.securityHeaders?.csp?.recommendation || 'script-src, object-src, base-uri, frame-src'],
        ['Doctype (Tipo de Documento)', state.doctype?.declared ? (state.doctype.summary || 'HTML5') : 'Ausente (Quirks Mode)', state.doctype?.status === 'good' ? 'HTML5 STANDARD' : (state.doctype?.declared ? 'LEGADO' : 'QUIRKS MODE'), state.doctype?.type || 'HTML5'],
        ['HTML Lang', state.lang?.hasLang ? `lang="${state.lang.code}"` : 'Ausente', state.lang?.hasLang ? 'CONFIGURADO' : 'AUSENTE', 'Atributo de idioma principal da página'],
        ['Hreflang Tags', state.lang?.hreflangs && state.lang.hreflangs.length > 0 ? `${state.lang.hreflangs.length} tag(s) declarada(s) (detalhadas abaixo)` : 'Nenhuma tag', `${state.lang?.hreflangCount || 0} idioma(s)`, 'Tags de idioma alternativo para SEO internacional'],
        ...hreflangMetaRows,
        ['Content-Type / Charset', `${state.contentType?.mimeType || 'text/html'}; charset=${state.contentType?.charset || 'UTF-8'}`, state.contentType?.isUtf8 ? 'UTF-8 STANDARD' : 'ATENÇÃO', state.contentType?.summary || 'MIME Type e Codificação de Caracteres'],
        ['OpenGraph (Social Cards)', state.social?.hasOg ? `Detectado (${state.social.ogCount} tags)` : 'Ausente', state.social?.hasOg ? 'PRESENTE' : 'AUSENTE', 'Tags para compartilhamento em redes sociais'],
        ['Twitter / X Card', state.social?.hasTwitter ? `Detectado (${state.social.twitterCount} tags)` : 'Ausente', state.social?.hasTwitter ? 'PRESENTE' : 'AUSENTE', 'Tags para pré-visualização no X (Twitter)'],
        ['Title', state.title || 'Ausente', `${state.titleLength || 0} caracteres (${(state.titleStatus || '').toUpperCase()})`, state.titleStatus === 'good' ? 'Comprimento ideal (30-65 caracteres)' : (state.titleLength < 30 ? 'Muito curto (<30 caracteres)' : 'Muito longo (>65 caracteres)')],
        ['Meta Description', state.description || 'Ausente', `${state.descriptionLength || 0} caracteres (${(state.descriptionStatus || '').toUpperCase()})`, state.description ? (state.descriptionStatus === 'good' ? 'Comprimento ideal (70-160 caracteres)' : 'Revisar comprimento') : 'Tag ausente no HTML'],
        ['Canonical', state.canonical || 'Não declarada', (state.canonicalStatus || '').toUpperCase(), state.canonicalText || 'URL canônica declarada'],
        ['Meta Robots', state.robots || 'Ausente (index, follow implícito)', (state.robotsStatus || '').toUpperCase(), 'Diretivas de indexação para robôs de busca'],
        ['Robots.txt (Googlebot)', state.robotsTxt?.isBlocked ? `Bloqueada (${state.robotsTxt.matchedRule || 'Disallow'})` : (state.robotsTxt?.redirected ? `Erro (Redirecionamento 3xx)` : ((state.robotsTxt?.hasError || state.robotsTxt?.exists === false || (state.robotsTxt?.status && state.robotsTxt.status !== 200)) ? `Erro HTTP ${state.robotsTxt?.status || 'Falha'}` : 'Liberada para rastreamento')), state.robotsTxt?.isBlocked ? 'BLOQUEADA' : (state.robotsTxt?.redirected ? 'ERRO REDIRECIONAMENTO' : ((state.robotsTxt?.hasError || state.robotsTxt?.exists === false || (state.robotsTxt?.status && state.robotsTxt.status !== 200)) ? `ERRO HTTP ${state.robotsTxt?.status || ''}`.trim() : 'PERMITIDO')), state.robotsTxt?.robotsUrl || state.robotsTxt?.url || '/robots.txt'],
        ['Viewport', state.viewport || 'Ausente', (state.viewportStatus || '').toUpperCase(), state.viewportStatus === 'good' ? 'Mobile-Friendly' : 'Não configurado para mobile'],
        ['Iframes Embutidos', `${state.iframesCount || 0} iframe(s)`, state.iframesCount === 0 ? 'DOM LIMPO' : `ATENÇÃO (${state.iframesCount} DETECTADOS)`, state.iframesCount > 0 ? 'Iframes pesados podem prejudicar TTFB e INP' : 'Zero iframes embutidos'],
        ['Tamanho do HTML', state.htmlFormatted || '0 KB', `${state.htmlBytes || 0} bytes`, (state.htmlBytes || 0) > 100000 ? 'HTML pesado (>100KB)' : 'HTML leve (<100KB)'],
        ['Compressão HTTP', state.networkPerf?.compression?.isCompressed ? `${(state.networkPerf.compression.encoding || 'COMPRIMIDO').toUpperCase()} (${state.networkPerf.compression.ratio})` : 'Sem compressão', state.networkPerf?.compression?.status === 'good' ? 'COMPRIMIDO' : 'ATENÇÃO', state.networkPerf?.compression?.recommendation || 'Brotli/Gzip'],
        ['Last-Modified (HTTP)', state.networkPerf?.lastModified?.date || 'Não declarado', state.networkPerf?.lastModified?.hasHeader ? 'PRESENTE' : 'AUSENTE', 'Data de modificação fornecida pelo servidor'],
        ['Cache-Control (HTTP)', state.networkPerf?.caching?.summary || 'Padrão', state.networkPerf?.caching?.status?.toUpperCase() || 'INFO', state.networkPerf?.caching?.cacheControl || 'Diretivas de cache'],
        ['Elementos do DOM', `${state.domDiagnostics?.totalElements || 0} nós`, state.domDiagnostics?.status === 'good' ? '0 recursos acima dos limites configurados' : (state.domDiagnostics?.status === 'warn' ? 'MODERADO' : 'EXCESSIVO'), 'Contagem total de elementos HTML no documento (Meta: <800)'],
        ['Profundidade Máxima DOM', `${state.domDiagnostics?.maxDepth || 0} níveis`, (state.domDiagnostics?.maxDepth || 0) < 32 ? 'ADEQUADO' : 'PROFUNDO', state.domDiagnostics?.deepestSelector || 'Caminho do elemento mais aninhado (Meta: <32)']
      ];
      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-headings') {
      const headers = ['Nível', 'Texto do Heading', 'Caracteres', 'Hierarquia / Origem', 'Diagnóstico SEO / Problemas'];
      const rows = [];

      let items = state.headingsAnalysis?.items;
      if (!items || items.length === 0) {
        const domHeadings = deepQuerySelectorAll('h1, h2, h3, h4, h5, h6');
        items = domHeadings.map((el, idx) => {
          const tag = el.tagName.toUpperCase();
          const txt = (el.textContent || '').replace(/[\t\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
          const issues = [];
          if (!txt) issues.push('Heading vazio');
          if (txt.length > 80) issues.push('Heading longo (>80ch)');
          return { tag, tagName: tag, level: parseInt(tag.charAt(1), 10) || 1, text: txt, isShadowDom: false, issues };
        });
      }

      if (items && items.length > 0) {
        items.forEach((item, idx) => {
          const tag = item.tag || item.tagName || (item.level ? `H${item.level}` : 'H');
          const cleanText = String(item.text || '').replace(/[\t\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
          const isShadow = Boolean(item.isShadowDom);
          const origText = isShadow ? 'Shadow DOM' : `DOM (#${idx + 1})`;
          const diagText = item.issues && item.issues.length > 0 ? item.issues.join('; ') : 'OK';

          rows.push([
            tag,
            cleanText || '(Heading Vazio)',
            String(cleanText.length),
            origText,
            diagText
          ]);
        });
      } else {
        rows.push(['H1-H6', 'Nenhum heading H1-H6 encontrado nesta página', '0', 'DOM', 'ALERTA: Ausência de tags de cabeçalho estrutural']);
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-links') {
      const headers = ['Texto Âncora', 'URL de Destino', 'Status HTTP', 'Tipo (Interno/Subdomínio/Externo)', 'Posição / Dobra', 'Rel (Dofollow/Nofollow)', 'Target'];
      const rows = [];

      let links = state.linksAnalysis?.links;
      if (!links || links.length === 0) {
        const currentHost = window.location.hostname;
        const domLinks = deepQuerySelectorAll('a[href]');
        links = domLinks.map(el => {
          const rawHref = el.getAttribute('href') || '';
          let fullUrl = el.href || rawHref;
          let isInternal = true;
          let isSubdomain = false;
          let linkType = 'internal';
          try {
            const parsed = new URL(el.href, window.location.href);
            fullUrl = parsed.href;
            if (parsed.hostname === currentHost) {
              isInternal = true;
              linkType = 'internal';
            } else if (parsed.hostname.endsWith('.' + currentHost) || currentHost.endsWith('.' + parsed.hostname)) {
              isSubdomain = true;
              linkType = 'subdomain';
            } else {
              isInternal = false;
              linkType = 'external';
            }
          } catch (_) { }
          const rel = el.getAttribute('rel') || '';
          return {
            text: (el.textContent || '').trim().replace(/\s+/g, ' ') || el.getAttribute('title') || '',
            url: fullUrl,
            isInternal,
            isSubdomain,
            linkType,
            zone: 'BODY',
            isNofollow: rel.toLowerCase().includes('nofollow'),
            target: el.getAttribute('target') || '_self'
          };
        }).filter(l => l.url && !l.url.startsWith('javascript:'));
      }

      if (links && links.length > 0) {
        const statusMap = state.linksStatusMap || {};
        links.forEach(l => {
          const st = statusMap[l.url];
          let statusStr = 'Pendente';
          if (st) {
            if (st.status === 200) statusStr = '200 OK';
            else if (st.status >= 300 && st.status < 400) statusStr = `${st.status} Redir`;
            else if (st.status >= 400) statusStr = `${st.status} Quebrado`;
            else statusStr = 'Erro / Timeout';
          }
          rows.push([
            l.text || '(Sem texto âncora / Imagem)',
            l.url,
            statusStr,
            l.isSubdomain ? 'Subdomínio' : (l.isInternal ? 'Interno' : 'Externo'),
            l.zone || 'BODY',
            l.isNofollow ? 'Nofollow' : 'Dofollow',
            l.target || '_self'
          ]);
        });
      } else {
        rows.push(['Links', 'Nenhum link encontrado nesta página', '-', '-', '-', '-', '-']);
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-breadcrumbs') {
      const headers = ['Origem / Tipo', 'Posição / Nível', 'Nome / Rótulo', 'URL / Destino', 'Status de Conformidade'];
      const rows = [];
      const bc = state.breadcrumbs || {};
      const schemaItems = bc.schemaItems || [];
      const frontendItems = bc.frontendItems || [];

      if (schemaItems.length > 0) {
        schemaItems.forEach((item, idx) => {
          rows.push([
            'Schema.org (BreadcrumbList)',
            String(item.position || (idx + 1)),
            item.name || '-',
            item.url || '-',
            'DADO ESTRUTURADO OK'
          ]);
        });
      } else {
        rows.push(['Schema.org (BreadcrumbList)', '-', 'Nenhum item estruturado', '-', bc.hasSchema ? 'Detectado via Microdata' : 'AUSENTE NO SCHEMA']);
      }

      if (frontendItems.length > 0) {
        frontendItems.forEach((item, idx) => {
          rows.push([
            'Frontend Visual (DOM)',
            String(idx + 1),
            item.name || '-',
            item.href || '-',
            'VISÍVEL NO FRONTEND'
          ]);
        });
      } else {
        rows.push(['Frontend Visual (DOM)', '-', 'Nenhum breadcrumb visual', '-', state.editorial?.isContentPage ? 'ALERTA: OBRIGATÓRIO EM CONTEÚDO' : 'NÃO DETECTADO']);
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-editorial') {
      const headers = ['Pilar E-E-A-T', 'Valor Detectado', 'Status / Conformidade', 'Recomendação Google Search Central'];
      const ed = state.editorial || {};
      const rows = [
        ['Classificação da Página', ed.isContentPage ? 'Conteúdo Editorial (/blog, /noticias, /artigos ou Schema Article)' : 'Institucional / Geral', ed.isContentPage ? 'EDITORIAL' : 'GERAL', ed.isContentPage ? 'Exige transparência de autoria e datas' : 'Critérios E-E-A-T recomendados'],
        ['Autor no Frontend', ed.authorName || 'Não detectado', ed.hasAuthor ? 'IDENTIFICADO' : (ed.isContentPage ? 'ALERTA: AUSENTE' : 'OPCIONAL'), 'Exibir claramente o nome da pessoa ou entidade que produziu o texto'],
        ['Autor no Schema.org', ed.schemaAuthorName || 'Não declarado', ed.schemaAuthors && ed.schemaAuthors.length > 0 ? 'DECLARADO NO SCHEMA' : 'AUSENTE NO SCHEMA', 'Informar a propriedade author (Person/Organization) no dado estruturado Article'],
        ['Validação Frontend vs Schema', ed.authorComparison?.label || '-', ed.authorComparison?.match === 'match' ? 'COINCIDE (OK)' : (ed.authorComparison?.match === 'divergent' ? 'DIVERGÊNCIA CRÍTICA' : (ed.authorComparison?.label || '-')), ed.authorComparison?.details || 'Validar correspondência do autor'],
        ['Link da Bio / Perfil do Autor', ed.authorHref || '-', ed.hasAuthorLink ? 'PRESENTE' : (ed.isContentPage ? 'RECOMENDADO' : 'N/A'), 'O nome do autor deve apontar para uma página com mini-bio e credenciais'],
        ['Atributo rel="author"', ed.hasRelAuthor ? 'Presente (rel="author")' : (ed.hasAuthorLink ? 'Ausente no link' : 'Sem link de autor'), ed.hasRelAuthor ? 'CONFORME DIRETRIZES' : (ed.hasAuthorLink ? 'ADICIONAR rel="author"' : 'AUSENTE'), 'Diretriz oficial do Google para associar a entidade de autoria'],
        ['Data de Publicação / Atualização', ed.dateDisplay || 'Não detectada', ed.hasDate ? (ed.dateType === 'modified' ? 'DATA MODIFICADA' : 'DATA PUBLICADA') : (ed.isContentPage ? 'ALERTA: SEM DATA' : 'OPCIONAL'), 'Informar quando o artigo foi ao ar ou revisado para indicar frescor de conteúdo'],
        ['Diagnóstico Geral E-E-A-T', ed.label || 'OK', ed.status ? ed.status.toUpperCase() : 'OK', ed.summary || 'Avaliação concluída']
      ];

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-sitemap') {
      const headers = ['Item / Sitemap XML', 'Status / Presença', 'URLs no Arquivo', 'Detalhes / Diagnóstico'];
      const rows = [
        ['URL Auditada', state.sitemapResult?.listed ? 'SIM (Listada no Sitemap)' : 'NÃO (Não Encontrada)', '-', state.sitemapResult?.sitemapUrl ? `Listada em: ${state.sitemapResult.sitemapUrl}` : (state.sitemapResult?.error || 'URL ausente em todos os sitemaps verificados')]
      ];

      if (state.sitemapResult?.checkedSitemaps && state.sitemapResult.checkedSitemaps.length > 0) {
        state.sitemapResult.checkedSitemaps.forEach(s => {
          rows.push([
            s.sitemapUrl,
            s.listed ? 'URL PRESENTE' : (s.status === 200 ? '200 OK' : `Status ${s.status}`),
            String(s.totalUrls || s.urlCount || 0),
            s.error || (s.listed ? 'URL listada neste sitemap' : 'Sitemap verificado com sucesso')
          ]);
        });
      } else if (state.sitemapResult?.sitemapUrl) {
        rows.push(['Sitemap Localizado', state.sitemapResult.listed ? 'URL Presente' : 'URL Ausente', String(state.sitemapResult.totalUrlsScanned || 0), state.sitemapResult.sitemapUrl]);
      } else {
        rows.push(['Sitemap Padrão', 'Verificação pendente ou não localizado', '0', '/sitemap.xml']);
      }

      if (state.sitemapResult?.llmsTxt) {
        const lt = state.sitemapResult.llmsTxt;
        rows.push([
          '/llms.txt (AI Search Feed)',
          lt.exists ? `Presente (HTTP ${lt.status || 200})` : 'Ausente (404)',
          lt.exists ? `${lt.charCount || 0} caracteres` : '0',
          lt.exists ? (lt.title ? `Título: ${lt.title}` : 'Arquivo presente') : 'Recomendado para LLMs e buscas generativas'
        ]);
        if (lt.hasFullTxt) {
          rows.push(['/llms-full.txt (Extendido)', 'Presente', '-', lt.fullUrl || '/llms-full.txt']);
        }
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-variants') {
      const headers = ['Variante de Host / Protocolo', 'URL Testada', 'Status HTTP', 'Código', 'Destino do Redirecionamento', 'Diagnóstico SEO'];
      const rows = [];

      if (state.variants && state.variants.length > 0) {
        state.variants.forEach(v => {
          let diag = 'OK';
          if (v.status === 200 && state.canonical && v.url !== state.canonical) {
            diag = 'ALERTA: Responde 200 mas diverge da Canônica';
          } else if (v.redirectLocation) {
            diag = `Redireciona para: ${v.redirectLocation}`;
          } else if (v.status !== 200) {
            diag = v.statusText || 'Código inesperado';
          }
          rows.push([
            v.type,
            v.url,
            v.statusText,
            String(v.status),
            v.redirectLocation || '-',
            diag
          ]);
        });
      } else {
        rows.push(['Variantes de URL', window.location.href, 'Não checado', '-', '-', 'Abra a aba Variantes de URL para executar o teste automático das 4 versões']);
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-assets') {
      const headers = ['Tipo de Asset', 'Nome do Arquivo', 'Tamanho Formatado', 'Tamanho (Bytes)', 'Limite Recomendado', 'URL Completa'];
      const rows = [];

      rows.push(['Diagnóstico Webfonts', `${state.webfontsDiagnostics?.totalCount || 0} fontes (${state.webfontsDiagnostics?.totalFormatted || '0 KB'})`, `${state.webfontsDiagnostics?.woff2Count || 0} WOFF2 | ${state.webfontsDiagnostics?.woffCount || 0} WOFF | ${(state.webfontsDiagnostics?.ttfCount || 0) + (state.webfontsDiagnostics?.otfCount || 0)} TTF/OTF`, String(state.webfontsDiagnostics?.totalBytes || 0), '< 250 KB Total', state.webfontsDiagnostics?.recommendation || 'WOFF2 recomendado']);
      rows.push(['Diagnóstico CSS', `${state.cssDiagnostics?.rulesCount || 0} regras`, `@import: ${state.cssDiagnostics?.importCount || 0} | !important: ${state.cssDiagnostics?.importantCount || 0}x`, '0', '0 @import / <25 !important', state.cssDiagnostics?.recommendation || 'Regras de CSS dentro dos limites']);
      rows.push(['Lazyload Above Fold', `${state.lazyloadAboveFold?.aboveFoldImagesCount || 0} imagens na dobra`, state.lazyloadAboveFold?.lazyAboveFoldCount === 0 ? '✓ Zero erros de LCP' : `🚨 ${state.lazyloadAboveFold?.lazyAboveFoldCount} com loading=lazy`, String(state.lazyloadAboveFold?.lazyAboveFoldCount || 0), '0 com lazy no topo', state.lazyloadAboveFold?.recommendation || 'LCP dentro dos limites']);

      if (state.imageDimensionsAnalysis) {
        const ida = state.imageDimensionsAnalysis;
        rows.push([
          'Dimensões de Imagem (CLS)',
          `${ida.clsRisksCount || 0} imagem(ns) sem largura/altura`,
          ida.clsRisksCount === 0 ? '✓ ESTÁVEL' : `🚨 ${ida.clsRisksCount} COM RISCO DE CLS`,
          String(ida.clsRisksCount || 0),
          '0 sem dimensões explícitas',
          `Total auditadas: ${ida.totalImages || 0} | Com dimensões: ${ida.withExplicitDimensions || 0}`
        ]);
      }

      const images = state.heavyAssets?.images || [];
      const js = state.heavyAssets?.js || [];
      const css = state.heavyAssets?.css || [];
      const fonts = state.heavyAssets?.fonts || [];

      images.forEach(i => rows.push(['Imagem', i.fileName, i.formatted, String(i.size), '> 100 KB', i.url]));
      js.forEach(j => rows.push(['JavaScript', j.fileName, j.formatted, String(j.size), '> 850 KB', j.url]));
      css.forEach(c => rows.push(['CSS', c.fileName, c.formatted, String(c.size), '> 250 KB', c.url]));
      fonts.forEach(f => rows.push(['Fonte', f.fileName, f.formatted, String(f.size), '> 100 KB', f.url]));

      if (rows.length === 0) {
        rows.push(['Assets', 'Nenhum asset acima dos limites recomendados', '0 KB', '0', 'Todos abaixo dos limites', window.location.href]);
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-vitals') {
      const headers = ['Métrica / Interação', 'Valor Medido', 'Classificação', 'Limite Ideal', 'Detalhes Técnicos / Elemento Alvo'];
      const rows = [
        ['TTFB (Time to First Byte)', state.vitals?.ttfb !== null ? `${state.vitals.ttfb} ms` : '-', state.vitals?.ttfb === null ? '-' : (state.vitals.ttfb < 800 ? 'BOM' : 'ATENÇÃO'), '< 800 ms', 'Tempo de resposta do servidor inicial'],
        ['FCP (First Contentful Paint)', state.vitals?.fcp !== null ? `${(state.vitals.fcp / 1000).toFixed(2)} s` : '-', state.vitals?.fcp === null ? '-' : (state.vitals.fcp < 1800 ? 'BOM' : 'ATENÇÃO'), '< 1.8 s', 'Primeiro elemento desenhado na tela'],
        ['LCP (Largest Contentful Paint)', state.vitals?.lcp !== null ? `${(state.vitals.lcp / 1000).toFixed(2)} s` : '-', state.vitals?.lcp === null ? '-' : (state.vitals.lcp < 2500 ? 'BOM' : 'ATENÇÃO'), '< 2.5 s', 'Renderização do maior bloco de conteúdo'],
        ['CLS (Cumulative Layout Shift)', String(state.vitals?.cls ?? 0), (state.vitals?.cls ?? 0) < 0.1 ? 'BOM' : 'ATENÇÃO', '< 0.10', 'Mudança inesperada de layout'],
        ['Recursos Bloqueantes (Render-Blocking)', `${(state.renderBlockingDiagnostics?.blockingCssCount || 0) + (state.renderBlockingDiagnostics?.blockingJsCount || 0)} recurso(s)`, (state.renderBlockingDiagnostics?.blockingJsCount || 0) > 0 ? 'CRÍTICO' : ((state.renderBlockingDiagnostics?.blockingCssCount || 0) > 0 ? 'ATENÇÃO' : 'BOM'), '0 Bloqueios', `CSS Bloqueante: ${state.renderBlockingDiagnostics?.blockingCssCount || 0} | JS Bloqueante: ${state.renderBlockingDiagnostics?.blockingJsCount || 0}`],
        ['Inventário Bloqueante (renderBlockingStatus)', state.renderBlockingDiagnostics?.totalBlockingFormatted || '0 KB', (state.renderBlockingDiagnostics?.coverageItems?.length || 0) > 0 ? 'ATENÇÃO' : 'BOM', '0 recursos bloqueantes', (state.renderBlockingDiagnostics?.coverageItems || []).map(ci => `${ci.type}: ${ci.name} (${ci.sizeFormatted})`).join(' | ') || 'Nenhum recurso bloqueante'],
        ['Lazyload Above the Fold (LCP)', state.lazyloadAboveFold?.lazyAboveFoldCount === 0 ? '✓ Otimizado' : `🚨 ${state.lazyloadAboveFold?.lazyAboveFoldCount} com loading="lazy"`, state.lazyloadAboveFold?.lazyAboveFoldCount === 0 ? 'BOM' : 'ERRO GRAVE', '0 loading=lazy no topo', state.lazyloadAboveFold?.recommendation || 'LCP'],
        ['INP (p98 da Sessão)', state.vitals?.inp !== null ? `${state.vitals.inp} ms` : '-', state.vitals?.inp === null ? '-' : (state.vitals.inp <= 200 ? 'BOM' : (state.vitals.inp <= 500 ? 'ATENÇÃO' : 'RUIM')), '<= 200 ms', `Última interação: ${state.vitals?.lastInp !== null ? state.vitals.lastInp + 'ms' : '-'} | Pior: ${state.vitals?.worstInp !== null ? state.vitals.worstInp + 'ms' : '-'}`],
        ['INP (Pior da Sessão)', state.vitals?.worstInp !== null ? `${state.vitals.worstInp} ms` : '-', state.vitals?.worstInp === null ? '-' : (state.vitals.worstInp <= 200 ? 'BOM' : (state.vitals.worstInp <= 500 ? 'ATENÇÃO' : 'RUIM')), '<= 200 ms', 'Pior tempo de resposta a interação da sessão'],
        ['Total de Interações Registradas', `${state.vitals?.interactions?.length || 0} evento(s)`, 'OK', '-', 'Histórico de eventos capturados pelo PerformanceObserver']
      ];

      if (currentSettings.webperfLabEnabled && state.webperfLabData) {
        const lab = state.webperfLabData;
        if (lab.lcpBreakdown?.available) {
          const lb = lab.lcpBreakdown;
          rows.push([
            'WebPerf Lab: LCP Subparts',
            `${lb.totalMs} ms`,
            lb.totalMs <= 2500 ? 'BOM' : (lb.totalMs <= 4000 ? 'ATENÇÃO' : 'CRÍTICO'),
            '<= 2500 ms',
            lb.taoRestricted
              ? `Alvo: ${lb.element} | TTFB: ${lb.ttfbMs}ms | Pós-TTFB: ${lb.postTtfbMs}ms (Restrito por TAO)`
              : `Alvo: ${lb.element} | TTFB: ${lb.ttfbMs}ms | Load Delay: ${lb.loadDelayMs}ms | Load Time: ${lb.loadDurationMs}ms | Render Delay: ${lb.renderDelayMs}ms`
          ]);
        }
        rows.push([
          'WebPerf Lab: Resource Hints',
          `${lab.resourceHints?.issuesCount || 0} alerta(s)`,
          (lab.resourceHints?.issuesCount || 0) > 0 ? 'ATENÇÃO' : 'BOM',
          '0 alertas',
          `Preloads: ${lab.resourceHints?.preloadTotal || 0} (órfãos: ${lab.resourceHints?.orphanPreloads?.length || 0}) | Preconnects: ${lab.resourceHints?.preconnectTotal || 0} | Preload async/defer: ${lab.resourceHints?.preloadAsyncDeferAntiPatterns?.length || 0}`
        ]);
        rows.push([
          'WebPerf Lab: 1st vs 3rd-Party',
          `${lab.partiesBreakdown?.firstPartyCount || 0} / ${lab.partiesBreakdown?.thirdPartyCount || 0} req(s)`,
          'INFO',
          '-',
          `Total medido: ${formatBytes(lab.partiesBreakdown?.totalTransferBytes || 0)} (${lab.partiesBreakdown?.taoHiddenCount || 0} sem TAO)`
        ]);
      }

      if (state.vitals?.interactions && state.vitals.interactions.length > 0) {
        state.vitals.interactions.forEach(item => {
          rows.push([
            `Interação #${item.id} (${item.eventType})`,
            `${item.duration} ms`,
            item.status,
            '< 200 ms',
            `Entrada: ${item.inputDelay}ms | Proc: ${item.processingTime}ms | Render: ${item.presentationDelay}ms | Cenário: ${item.throttleProfile || 'Padrão'} | LoAF: ${item.culpritScript || '-'} | ${item.elementDescriptor} [${item.targetSelector}]`
          ]);
        });
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-schemas') {
      const headers = ['#', 'Tipo de Schema (@type)', 'Formato', 'Propriedades / Conteúdo JSON-LD'];
      const rows = [];

      if (state.rawSchemas && state.rawSchemas.length > 0) {
        state.rawSchemas.forEach((s, idx) => {
          const type = s['@type'] || (Array.isArray(s['@graph']) ? s['@graph'].map(g => g['@type']).filter(Boolean).join(', ') : 'Schema');
          rows.push([
            String(idx + 1),
            type,
            'JSON-LD',
            JSON.stringify(s)
          ]);
        });
      } else if (state.schemas && state.schemas.length > 0) {
        state.schemas.forEach((s, idx) => {
          rows.push([
            String(idx + 1),
            s,
            'Detectado no HTML',
            'Tipo de dado estruturado reconhecido na página'
          ]);
        });
      } else {
        rows.push(['1', 'Nenhum schema detectado', '-', 'Nenhum script JSON-LD ou marcação Microdata identificada']);
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-tags') {
      const headers = ['Ferramenta / Tag', 'ID / Contêiner', 'Evento Disparado', 'Disparo (ms)', 'Consent Mode v2', 'Diagnóstico LGPD / Status'];
      const rows = [];

      let analysis = state.tagsAnalysis;
      if (!analysis) {
        const entries = performance.getEntriesByType('resource');
        const fallbackEvents = [];
        entries.forEach(e => {
          const url = e.name || '';
          if (url.includes('google-analytics.com/g/collect') || url.includes('/g/collect?')) {
            fallbackEvents.push(['Google Analytics 4', 'GA4', 'page_view', `${Math.round(e.startTime || 0)}ms`, url.includes('gcs=G100') ? 'G100 (Denied)' : (url.includes('gcs=G111') ? 'G111 (Granted)' : 'Ausente'), 'Disparo GA4']);
          } else if (url.includes('googletagmanager.com/gtm.js') || url.includes('/gtm.js?')) {
            fallbackEvents.push(['Google Tag Manager', 'GTM', 'gtm.js', `${Math.round(e.startTime || 0)}ms`, '-', 'Contêiner Carregado']);
          } else if (url.includes('facebook.com/tr')) {
            fallbackEvents.push(['Meta Pixel', 'Pixel Facebook', 'PageView', `${Math.round(e.startTime || 0)}ms`, 'Ausente', 'Disparo Meta Pixel']);
          }
        });
        if (fallbackEvents.length > 0) {
          rows.push(...fallbackEvents);
        } else {
          rows.push(['Rastreamento', 'N/A', 'Nenhum evento capturado', '0ms', '-', 'Nenhuma tag de analytics ou mídia detectada']);
        }
      } else {
        if (analysis.events && analysis.events.length > 0) {
          analysis.events.forEach(ev => {
            rows.push([
              ev.tool,
              ev.tagId,
              ev.eventName,
              `${ev.timeMs}ms`,
              ev.gcsInfo ? ev.gcsInfo.label : '-',
              ev.complianceMsg
            ]);
          });
        } else {
          rows.push(['Rastreamento', 'N/A', 'Nenhum evento capturado', '0ms', '-', 'Nenhuma tag conhecida detectada']);
        }

        if (analysis.cookies && analysis.cookies.length > 0) {
          analysis.cookies.forEach(c => {
            rows.push([
              `Cookie: ${c.name}`,
              c.vendor,
              `Armazenado (${c.category})`,
              '-',
              '-',
              c.statusLabel
            ]);
          });
        }
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-tech') {
      const headers = ['Categoria', 'Tecnologia', 'Versão', 'Evidência / Detalhes'];
      const rows = [];
      const analysis = state.techAnalysis;

      if (analysis && analysis.items && analysis.items.length > 0) {
        analysis.items.forEach(t => {
          rows.push([
            t.category,
            t.name,
            t.version || '-',
            t.evidence || 'Detectado no DOM/Rede'
          ]);
        });
      } else {
        rows.push(['Stack', 'Nenhuma tecnologia detectada', '-', 'Abra a aba Tecnologias para rodar a varredura completa']);
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-agentic') {
      const lang = getActiveLanguage();
      if (cachedAgenticModule && state.agenticAudit) {
        const exp = cachedAgenticModule.getAgenticExportRows(state.agenticAudit, lang);
        return { title: tabName, headers: exp.headers, rows: exp.rows };
      }
      return {
        title: tabName,
        headers: lang === 'en'
          ? ['ID', 'Pillar', 'Check', 'Severity', 'Status', 'Evidence', 'How to Fix']
          : ['ID', 'Pilar', 'Verificação', 'Severidade', 'Status', 'Evidência', 'Como Corrigir'],
        rows: [['-', 'Agentic', lang === 'en' ? 'Audit not executed on this tab' : 'Auditoria não executada nesta aba', '-', lang === 'en' ? 'PENDING' : 'PENDENTE', lang === 'en' ? 'Open the Agentic Readiness tab to run the probe' : 'Abra a aba Adequação Agentic para rodar a sondagem', '-']]
      };
    }

    if (currentTab === 'tab-diff') {
      const headers = ['Parâmetro On-Page', `Visita Anterior (${state.diffAnalysis?.lastVisit || 'Referência'})`, 'Visita Atual (Agora)', 'Status da Alteração', 'Severidade'];
      const rows = [];
      const diff = state.diffAnalysis;

      if (diff && diff.diffs && diff.diffs.length > 0) {
        diff.diffs.forEach(d => {
          rows.push([
            d.label || d.key || '-',
            d.previous !== null && d.previous !== undefined && String(d.previous).trim() !== '' ? String(d.previous) : '(Vazio)',
            d.current !== null && d.current !== undefined && String(d.current).trim() !== '' ? String(d.current) : '(Vazio)',
            d.isDifferent ? (d.changeNote || 'ALTERADO') : 'INALTERADO',
            d.isDifferent ? (d.critical === 'danger' ? 'CRÍTICO' : (d.critical === 'warn' ? 'ATENÇÃO' : 'INFO')) : 'OK'
          ]);
        });
      } else if (diff?.isFirstVisit) {
        rows.push(['Geral', 'N/A', 'Snapshot inicial salvo', 'BASELINE GRAVADO', 'INFO']);
      } else {
        rows.push(['Geral', 'Visita anterior', 'Visita atual', 'SEM ALTERAÇÕES (100% IDÊNTICO)', 'OK']);
      }

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-pomodoro') {
      const lang = getActiveLanguage();
      const isEn = lang === 'en';
      const headers = isEn
        ? ['Date', 'Moment / Type', 'Task / Summary', 'Planned (min)', 'Executed (min)', 'Status', 'Linked Tabs']
        : ['Data', 'Momento / Tipo', 'Tarefa / Resumo', 'Planejado (min)', 'Executado (min)', 'Status', 'Abas Vinculadas'];
      const rows = [];
      let totalFocusedSec = 0;

      (pomodoroTasksCache || []).forEach((tk) => {
        const execSec = Number(tk.elapsedSec || 0);
        totalFocusedSec += execSec;
        const execMin = (execSec / 60).toFixed(1);
        const isActive = pomodoroStateCache.activeTaskId === tk.id;
        const statusStr = tk.done
          ? (isEn ? 'DONE' : 'CONCLUÍDA')
          : (isActive && isPomodoroRunning() ? (isEn ? 'RUNNING' : 'EM FOCO') : (isEn ? 'PENDING' : 'PENDENTE'));
        const patterns = Array.isArray(tk.tabRules?.patterns) && tk.tabRules.patterns.length > 0
          ? `${tk.tabRules?.matchMode || 'ANY'}: ${tk.tabRules.patterns.join(', ')}`
          : '-';
        rows.push([
          tk.dueDate || '-',
          tk.moment || 'Raciocínio',
          tk.title || '-',
          String(tk.durationMin || 25),
          execMin,
          statusStr,
          patterns
        ]);
      });

      const liveOverMs = pomodoroStateCache.overtimeSince ? Math.max(0, Date.now() - pomodoroStateCache.overtimeSince) : 0;
      const totalIdleMs = (Number(pomodoroStateCache.idleTotalMs) || 0) + liveOverMs;
      const totalIdleMin = (totalIdleMs / 60000).toFixed(1);
      const totalFocusedMin = (totalFocusedSec / 60).toFixed(1);

      rows.push([
        '-',
        isEn ? 'Summary' : 'Resumo',
        isEn ? 'Completed Pomodoro Cycles & Total Focus' : 'Ciclos Pomodoro Concluídos & Foco Total',
        String(pomodoroStateCache.completedCycles || 0) + (isEn ? ' cycle(s)' : ' ciclo(s)'),
        totalFocusedMin,
        isEn ? 'FOCUS TOTAL' : 'TOTAL FOCADO',
        '-'
      ]);
      rows.push([
        '-',
        'Idle Time',
        isEn ? 'Post-Zero Idle / Overtime Accumulated' : 'Tempo Ocioso / Pós-Zero Acumulado',
        '-',
        totalIdleMin,
        liveOverMs > 0 ? (isEn ? 'IDLE NOW' : 'OCIOSO AGORA') : 'OK',
        '-'
      ]);

      return { title: tabName, headers, rows };
    }

    if (currentTab === 'tab-settings') {
      const headers = ['Configuração', 'Status / Valor Atual', 'Descrição'];
      const rows = [
        ['Posição da Legenda HUD', currentSettings.position, 'Localização visual da barra na viewport'],
        ['Tema de Cores', currentSettings.theme, 'Tema visual da extensão'],
        ['Tamanho da Tipografia', currentSettings.fontSize, 'Escala de fontes dos badges e modal'],
        ['Barra de Apps Rápidos', currentSettings.showAppsBar ? 'Ativada' : 'Desativada', 'Acesso direto a GSC, GA4, Semrush e Screaming Frog CLI'],
        ['Medição de INP ao Vivo', currentSettings.measureLiveInp ? 'Ativada' : 'Desativada', 'Monitora cliques e digitação em tempo real'],
        ['Delimitador CSV', currentSettings.csvDelimiter === ';' ? '; (Ponto e vírgula - PT/BR)' : ', (Vírgula - EN/US)', 'Caractere separador de colunas nas exportações CSV'],
        ['Status da Legenda', currentSettings.visible ? 'Visível' : 'Oculta', 'Visibilidade geral do HUD'],
        ['Desdobramento Padrão', currentSettings.isBarUnfolded ? 'Desdobrado' : 'Compacto', 'Exibição de linha secundária'],
        ['Regularidade Mesma Página (Persistência)', currentSettings.persistentSamePageFreq || '24h', 'Frequência mínima para re-salvar a mesma URL'],
        ['Espera Entre Páginas (Persistência)', `${currentSettings.persistentCooldownMin ?? 2} min`, 'Intervalo mínimo entre downloads de páginas diferentes']
      ];

      return { title: tabName, headers, rows };
    }

    const rows = getExportRows().map(r => [r.categoria, r.metrica, r.valor, r.status]);
    return { title: tabName, headers: ['Categoria', 'Métrica', 'Valor', 'Status / Detalhes'], rows };
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    (shadowRoot || document.body).appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        if (link.parentNode) link.parentNode.removeChild(link);
        URL.revokeObjectURL(url);
      } catch (_) {}
    }, 2000);
  }

  async function copyToClipboard() {
    const exportData = getActiveTabExportData(activeModalTabId);
    const headers = exportData.headers;
    const rows = exportData.rows;
    const tabName = exportData.title;

    function sanitizeCell(val) {
      if (val === null || val === undefined) return '';
      return String(val).replace(/[\t\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    }

    const tsvLines = [headers.map(sanitizeCell).join('\t')];
    rows.forEach(r => {
      tsvLines.push(r.map(sanitizeCell).join('\t'));
    });
    const tsvContent = tsvLines.join('\r\n');

    const htmlTable = `
      <table border="1" style="border-collapse:collapse; font-family:Arial,sans-serif; font-size:14px;">
        <thead>
          <tr style="background-color:#1e293b; color:#ffffff; font-weight:bold;">
            ${headers.map(h => `<th style="padding:6px 12px; border:1px solid #94a3b8; text-align:left;">${escapeHtml(sanitizeCell(h))}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${rows.map((row, idx) => `
            <tr style="background-color:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
              ${row.map(cell => `<td style="padding:6px 12px; border:1px solid #cbd5e1; vertical-align:top;">${escapeHtml(sanitizeCell(cell))}</td>`).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    let copied = false;

    // Nível 1: ClipboardItem com rich HTML + TSV (mantém formatação e cores no Excel / Google Sheets)
    if (navigator.clipboard && window.ClipboardItem) {
      try {
        const textBlob = new Blob([tsvContent], { type: 'text/plain' });
        const htmlBlob = new Blob([htmlTable], { type: 'text/html' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': textBlob,
            'text/html': htmlBlob
          })
        ]);
        copied = true;
      } catch (_) {}
    }

    // Nível 2: Clipboard writeText padrão
    if (!copied && navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(tsvContent);
        copied = true;
      } catch (_) {}
    }

    // Nível 3: Textarea invisível com execCommand('copy')
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = tsvContent;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '0';
        ta.style.width = '2em';
        ta.style.height = '2em';
        ta.style.padding = '0';
        ta.style.border = 'none';
        ta.style.outline = 'none';
        ta.style.boxShadow = 'none';
        ta.style.background = 'transparent';
        document.body.appendChild(ta);
        ta.focus({ preventScroll: true });
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        const successful = document.execCommand('copy');
        document.body.removeChild(ta);
        if (successful) copied = true;
      } catch (_) {}
    }

    if (copied) {
      showToast(`Itens de ${tabName} copiados! Cole no Excel ou Google Sheets (Ctrl+V)`);
    } else {
      showToast(`Não foi possível copiar automaticamente para a área de transferência.`);
    }
  }

  function exportCsv() {
    const exportData = getActiveTabExportData(activeModalTabId);
    const tabName = exportData.title;
    const delim = currentSettings.csvDelimiter === ';' ? ';' : ',';
    const { isoLocal } = getLocalTimestampInfo();
    const cleanDomain = getCurrentCleanDomain();
    const pageUrl = window.location.href;

    const headers = ['Data_Hora', 'Dominio', 'URL', 'Aba', ...exportData.headers];
    const rows = exportData.rows.map(r => [isoLocal, cleanDomain, pageUrl, tabName, ...r]);

    function escapeCsv(val) {
      if (val === null || val === undefined) return '""';
      const s = String(val).replace(/[\t\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim().replace(/"/g, '""');
      return `"${s}"`;
    }

    const csvLines = [headers.map(escapeCsv).join(delim)];
    rows.forEach(r => {
      csvLines.push(r.map(escapeCsv).join(delim));
    });

    const csvContent = '\uFEFF' + csvLines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const filename = buildStandardExportFilename(tabName, 'csv');
    downloadBlob(blob, filename);
    showToast(`Planilha baixada: ${filename}`);
  }

  function exportMarkdown() {
    const exportData = getActiveTabExportData(activeModalTabId);
    const headers = exportData.headers;
    const rows = exportData.rows;
    const tabName = exportData.title;

    let md = `# Relatório de Auditoria: ${tabName}\n\n`;
    md += `**URL Auditada:** ${window.location.href}  \n`;
    md += `**Aba em Foco:** ${tabName}  \n`;
    md += `**Data da Auditoria:** ${new Date().toLocaleString()}  \n\n`;
    md += `| ${headers.map(h => String(h).replace(/\|/g, '\\|').replace(/[\t\r\n]+/g, ' ').trim()).join(' | ')} |\n`;
    md += `| ${headers.map(() => ':---').join(' | ')} |\n`;

    rows.forEach(r => {
      md += `| ${r.map(cell => String(cell ?? '').replace(/\|/g, '\\|').replace(/[\t\r\n]+/g, ' ').trim()).join(' | ')} |\n`;
    });

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const filename = buildStandardExportFilename(tabName, 'md');
    downloadBlob(blob, filename);
    showToast(`Relatório Markdown baixado: ${filename}`);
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
          .meta { font-size:14px; color: #64748b; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; font-size:14px; margin-top: 10px; }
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

  function loadSettings() {
    if (!isContextValid()) {
      updateHudView();
      return;
    }
    try {
      const storageArea = chrome.storage.sync || chrome.storage.local;
      try {
        state.isMinimized = sessionStorage.getItem('maciota.barCollapsed') === '1';
      } catch (_) {}
      try {
        chrome.storage.local.remove(['maciota.barCollapsed']);
      } catch (_) {}
      storageArea.get(['seo_subtitles_settings', 'maciota.theme', 'maciota.csvSeparator', 'maciota.language'], (result) => {
        if (!isContextValid()) {
          updateHudView();
          return;
        }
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
        if (result && result['maciota.language']) {
          currentSettings.language = result['maciota.language'];
        }
        if (result && result['maciota.csvSeparator']) {
          currentSettings.csvDelimiter = result['maciota.csvSeparator'];
        }
        if (result && result['maciota.theme']) {
          activeThemeSetting = result['maciota.theme'];
        } else if (currentSettings.theme && ['system', 'light', 'dark'].includes(currentSettings.theme)) {
          activeThemeSetting = currentSettings.theme;
        } else {
          activeThemeSetting = 'system';
        }
        currentSettings.theme = activeThemeSetting;
        applyActiveTheme(activeThemeSetting);
        if (typeof window.__maciotaRefreshLanguageUI === 'function') {
          window.__maciotaRefreshLanguageUI();
        } else {
          updateHudView();
        }
        if (currentSettings.pomodoroEnabled) {
          setupPomodoroAudioGestureUnlock();
          syncPomodoroStateFromStorage(() => {
            updateHudView();
            startPomodoroUiTick();
          });
        }
        if (currentSettings.crosstagEnabled) {
          startCrosstagMinuteTick();
        }
        schedulePersistentAutoSave(3500);
        try {
          chrome.runtime.sendMessage({ action: 'GET_THROTTLE_STATE' }, (res) => {
            if (chrome.runtime.lastError || !res) return;
            if (res.active) {
              state.throttleActive = true;
              state.throttleCpuRate = res.cpuRate || 4;
              state.throttleNetworkPreset = res.networkPreset || 'slow4g';
              const appsBarSlot = shadowRoot && shadowRoot.getElementById('hud-apps-bar-slot');
              if (appsBarSlot && currentSettings.showAppsBar) {
                appsBarSlot.innerHTML = '';
                updateHudView();
              }
            }
          });
        } catch (_) {}
      });
    } catch (e) {
      updateHudView();
    }
  }

  function saveSettings(partial) {
    currentSettings = { ...currentSettings, ...partial };
    if (isCurrentUrlExcluded() && autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
    if (!isContextValid()) {
      updateHudView();
      if (state.isModalOpen) renderModalContent();
      return;
    }
    try {
      const storageArea = chrome.storage.sync || chrome.storage.local;
      storageArea.set({ seo_subtitles_settings: currentSettings });
    } catch (e) { }
    updateHudView();
    if (state.isModalOpen) renderModalContent();
  }

  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (!isContextValid()) return;
      if (changes['maciota.csvSeparator']) {
        currentSettings.csvDelimiter = changes['maciota.csvSeparator'].newValue || ',';
      }
      if (changes['maciota.language']) {
        currentSettings.language = changes['maciota.language'].newValue || 'auto';
        if (typeof window.__maciotaRefreshLanguageUI === 'function') {
          window.__maciotaRefreshLanguageUI();
        } else {
          updateHudView();
          if (state.isModalOpen) {
            renderModalContent();
            switchModalTab(activeModalTabId);
          }
        }
      }
      if (changes['maciota.theme']) {
        activeThemeSetting = changes['maciota.theme'].newValue || 'system';
        applyActiveTheme(activeThemeSetting);
      }
      if (changes.seo_subtitles_settings) {
        currentSettings = {
          ...DEFAULT_SETTINGS,
          ...changes.seo_subtitles_settings.newValue,
          chips: {
            ...DEFAULT_SETTINGS.chips,
            ...(changes.seo_subtitles_settings.newValue?.chips || {})
          }
        };
        if (isCurrentUrlExcluded() && autoSaveTimer) {
          clearTimeout(autoSaveTimer);
          autoSaveTimer = null;
        }
        updateHudView();
        if (state.isModalOpen) renderModalContent();
      }
      if (changes.google_incident_state || changes.google_feed_state) {
        fetchGoogleAlertsState();
      }
    });
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'THROTTLE_STATE_CHANGED') {
      state.throttleActive = Boolean(request.active);
      if (!state.throttleActive) {
        state.throttleCpuRate = 1;
        state.throttleNetworkPreset = 'none';
        showToast('Throttling DevTools encerrado (CPU/Rede normais).');
      }
      const appsBarSlot = shadowRoot && shadowRoot.getElementById('hud-apps-bar-slot');
      if (appsBarSlot && currentSettings.showAppsBar) {
        appsBarSlot.innerHTML = '';
      }
      updateHudView();
      if (state.isModalOpen && activeModalTabId === 'tab-vitals') renderModalContent();
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'OPEN_PERSISTENT_HUB') {
      openPersistentHubModal();
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'SPA_URL_CHANGED') {
      handleSpaRouteTransition(request.newUrl || window.location.href);
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'SETTINGS_UPDATED') {
      const prevLang = getActiveLanguage();
      currentSettings = {
        ...DEFAULT_SETTINGS,
        ...request.settings,
        chips: {
          ...DEFAULT_SETTINGS.chips,
          ...(request.settings?.chips || {})
        }
      };
      if (getActiveLanguage() !== prevLang && typeof window.__maciotaRefreshLanguageUI === 'function') {
        window.__maciotaRefreshLanguageUI();
      } else {
        updateHudView();
        if (state.isModalOpen) renderModalContent();
      }
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'TOGGLE_SUBTITLES') {
      if (typeof window.__maciotaHandleToggleShortcut === 'function') {
        window.__maciotaHandleToggleShortcut();
      } else if (state.isModalOpen) {
        closeAuditModal();
      } else {
        if (state.isMinimized) setBarCollapsed(false);
        openAuditModal();
      }
      sendResponse({ isModalOpen: state.isModalOpen });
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
    if (request.action === 'POMODORO_STATE_UPDATED') {
      if (Array.isArray(request.tasks)) pomodoroTasksCache = request.tasks;
      if (request.state) pomodoroStateCache = { ...pomodoroStateCache, ...request.state };
      if (!pomodoroStateCache.overtimeSince) restorePomodoroTabTitle();
      if (currentSettings.pomodoroEnabled) {
        updateHudView();
        updatePomodoroHudTicker();
        startPomodoroUiTick();
        if (state.isModalOpen && activeModalTabId === 'tab-pomodoro') {
          loadPomodoroTabContent(shadowRoot && shadowRoot.getElementById('tab-pomodoro'));
        }
      }
      sendResponse({ success: true });
      return;
    }
    if (request.action === 'POMODORO_BALLOON') {
      if (currentSettings.pomodoroEnabled) {
        const isEn = getActiveLanguage() === 'en';
        let title = request.title || '';
        let sub = '';
        if (request.kind === 'context-switch') {
          title = isEn ? `⏱️ Switched: ${request.title}` : `⏱️ Tarefa ativa: ${request.title}`;
          sub = `${request.moment || ''} · ${request.durationMin || 25} min`;
        } else if (request.kind === 'drift-reminder') {
          title = isEn ? '🕒 Scheduled task waiting' : '🕒 Tarefa do dia aguardando';
          sub = request.title || '';
        } else if (request.kind === 'block-done') {
          title = request.mode === 'focus'
            ? (isEn ? '☕ Break complete!' : '☕ Pausa concluída!')
            : (isEn ? '✓ Focus block complete!' : '✓ Bloco de foco concluído!');
          sub = request.title || (request.mode === 'focus'
            ? (isEn ? 'Ready for the next task.' : 'Pronto para a próxima tarefa.')
            : (isEn ? 'Time for a short rest.' : 'Hora de uma pausa leve.'));
          if (!request.endedAtMs || lastChimedEndTime !== request.endedAtMs) {
            lastChimedEndTime = request.endedAtMs || Date.now();
            playPomodoroChime();
          }
          triggerPomodoroTabTitleCue();
          if (getPomodoroAlertCfg().pulse && shadowRoot) {
            const clk = shadowRoot.getElementById('hud-pomo-clock-btn');
            if (clk) {
              clk.classList.remove('is-pomo-done-pulse');
              void clk.offsetWidth;
              clk.classList.add('is-pomo-done-pulse');
              setTimeout(() => clk.classList.remove('is-pomo-done-pulse'), 5000);
            }
          }
        }
        showPomodoroBalloon(title, sub, request.kind || 'context-switch', { mode: request.mode });
      }
      sendResponse({ success: true });
      return;
    }
  });

  // Radix Icons (MIT, https://github.com/radix-ui/icons) — 15x15 crisp SVG icons, zero React dependency
  const RX_ICON_PATHS = {
    clipboard: '<path fill-rule="evenodd" clip-rule="evenodd" d="M5 2V1.5C5 1.22386 5.22386 1 5.5 1H9.5C9.77614 1 10 1.22386 10 1.5V2H11.5C12.3284 2 13 2.67157 13 3.5V12.5C13 13.3284 12.3284 14 11.5 14H3.5C2.67157 14 2 13.3284 2 12.5V3.5C2 2.67157 2.67157 2 3.5 2H5ZM6 2H9V3H6V2ZM5 3V3.5C5 3.77614 5.22386 4 5.5 4H9.5C9.77614 4 10 3.77614 10 3.5V3H11.5C11.7761 3 12 3.22386 12 3.5V12.5C12 12.7761 11.7761 13 11.5 13H3.5C3.22386 13 3 12.7761 3 12.5V3.5C3 3.22386 3.22386 3 3.5 3H5Z" fill="currentColor"/>',
    download: '<path fill-rule="evenodd" clip-rule="evenodd" d="M7.50005 1.04999C7.74858 1.04999 7.95005 1.25146 7.95005 1.49999V8.41359L10.1819 6.18179C10.3576 6.00605 10.6425 6.00605 10.8182 6.18179C10.994 6.35753 10.994 6.64245 10.8182 6.81819L7.81825 9.81819C7.64251 9.99392 7.35759 9.99392 7.18185 9.81819L4.18185 6.81819C4.00611 6.64245 4.00611 6.35753 4.18185 6.18179C4.35759 6.00605 4.64251 6.00605 4.81825 6.18179L7.05005 8.41359V1.49999C7.05005 1.25146 7.25152 1.04999 7.50005 1.04999ZM2.5 10C2.77614 10 3 10.2239 3 10.5V12C3 12.5539 3.44565 13 3.99635 13H11.0012C11.5529 13 12 12.5528 12 12V10.5C12 10.2239 12.2239 10 12.5 10C12.7761 10 13 10.2239 13 10.5V12C13 13.1041 12.1063 14 11.0012 14H3.99635C2.89019 14 2 13.103 2 12V10.5C2 10.2239 2.22386 10 2.5 10Z" fill="currentColor"/>',
    magnifyingGlass: '<path fill-rule="evenodd" clip-rule="evenodd" d="M10 6.5C10 8.433 8.433 10 6.5 10C4.567 10 3 8.433 3 6.5C3 4.567 4.567 3 6.5 3C8.433 3 10 4.567 10 6.5ZM9.30884 10.0159C8.53901 10.6318 7.56251 11 6.5 11C4.01472 11 2 8.98528 2 6.5C2 4.01472 4.01472 2 6.5 2C8.98528 2 11 4.01472 11 6.5C11 7.56251 10.6318 8.53901 10.0159 9.30884L12.8536 12.1464C13.0488 12.3417 13.0488 12.6583 12.8536 12.8536C12.6583 13.0488 12.3417 13.0488 12.1464 12.8536L9.30884 10.0159Z" fill="currentColor"/>',
    cross2: '<path fill-rule="evenodd" clip-rule="evenodd" d="M11.7816 4.03157C12.0062 3.80702 12.0062 3.44295 11.7816 3.2184C11.5571 2.99385 11.193 2.99385 10.9685 3.2184L7.50005 6.68682L4.03164 3.2184C3.80708 2.99385 3.44301 2.99385 3.21846 3.2184C2.99391 3.44295 2.99391 3.80702 3.21846 4.03157L6.68688 7.49999L3.21846 10.9684C2.99391 11.193 2.99391 11.557 3.21846 11.7816C3.44301 12.0061 3.80708 12.0061 4.03164 11.7816L7.50005 8.31316L10.9685 11.7816C11.193 12.0061 11.5571 12.0061 11.7816 11.7816C12.0062 11.557 12.0062 11.193 11.7816 10.9684L8.31322 7.49999L11.7816 4.03157Z" fill="currentColor"/>',
    chevronDown: '<path fill-rule="evenodd" clip-rule="evenodd" d="M3.13523 6.15803C3.3241 5.95657 3.64052 5.94637 3.84197 6.13523L7.5 9.56464L11.158 6.13523C11.3595 5.94637 11.6759 5.95657 11.8648 6.15803C12.0536 6.35949 12.0434 6.67591 11.842 6.86477L7.84197 10.6148C7.64964 10.7951 7.35036 10.7951 7.15803 10.6148L3.15803 6.86477C2.95657 6.67591 2.94637 6.35949 3.13523 6.15803Z" fill="currentColor"/>',
    chevronUp: '<path fill-rule="evenodd" clip-rule="evenodd" d="M3.13523 8.84197C3.3241 9.04343 3.64052 9.05363 3.84197 8.86477L7.5 5.43536L11.158 8.86477C11.3595 9.05363 11.6759 9.04343 11.8648 8.84197C12.0536 8.64051 12.0434 8.32409 11.842 8.13523L7.84197 4.38523C7.64964 4.20492 7.35036 4.20492 7.15803 4.38523L3.15803 8.13523C2.95657 8.32409 2.94637 8.64051 3.13523 8.84197Z" fill="currentColor"/>',
    chevronLeft: '<path fill-rule="evenodd" clip-rule="evenodd" d="M8.84182 3.13514C9.04327 3.32401 9.05348 3.64042 8.86462 3.84188L5.43521 7.49991L8.86462 11.1579C9.05348 11.3594 9.04327 11.6758 8.84182 11.8647C8.64036 12.0535 8.32394 12.0433 8.13508 11.8419L4.38508 7.84188C4.20477 7.64955 4.20477 7.35027 4.38508 7.15794L8.13508 3.15794C8.32394 2.95648 8.64036 2.94628 8.84182 3.13514Z" fill="currentColor"/>',
    chevronRight: '<path fill-rule="evenodd" clip-rule="evenodd" d="M6.1584 3.13508C6.35985 2.94621 6.67627 2.95642 6.86514 3.15788L10.6151 7.15788C10.7954 7.3502 10.7954 7.64949 10.6151 7.84182L6.86514 11.8418C6.67627 12.0433 6.35985 12.0535 6.1584 11.8646C5.95694 11.6757 5.94673 11.3593 6.1356 11.1579L9.565 7.49985L6.1356 3.84182C5.94673 3.64036 5.95694 3.32394 6.1584 3.13508Z" fill="currentColor"/>',
    table: '<path fill-rule="evenodd" clip-rule="evenodd" d="M1 3C1 2.44772 1.44772 2 2 2H13C13.5523 2 14 2.44772 14 3V12C14 12.5523 13.5523 13 13 13H2C1.44772 13 1 12.5523 1 12V3ZM2 3V5.5H7V3H2ZM8 3V5.5H13V3H8ZM13 6.5H8V9H13V6.5ZM13 10H8V12H13V10ZM7 12V10H2V12H7ZM2 9H7V6.5H2V9Z" fill="currentColor"/>',
    fileText: '<path fill-rule="evenodd" clip-rule="evenodd" d="M3.5 2C3.22386 2 3 2.22386 3 2.5V12.5C3 12.7761 3.22386 13 3.5 13H11.5C11.7761 13 12 12.7761 12 12.5V6H8.5C8.22386 6 8 5.77614 8 5.5V2H3.5ZM9 2.70711L11.2929 5H9V2.70711ZM2 2.5C2 1.67157 2.67157 1 3.5 1H8.5C8.63261 1 8.75979 1.05268 8.85355 1.14645L12.8536 5.14645C12.9473 5.24021 13 5.36739 13 5.5V12.5C13 13.3284 12.3284 14 11.5 14H3.5C2.67157 14 2 13.3284 2 12.5V2.5ZM4.5 7.5C4.5 7.22386 4.72386 7 5 7H10C10.2761 7 10.5 7.22386 10.5 7.5C10.5 7.77614 10.2761 8 10 8H5C4.72386 8 4.5 7.77614 4.5 7.5ZM5 9.5C4.72386 9.5 4.5 9.72386 4.5 10C4.5 10.2761 4.72386 10.5 5 10.5H8.5C8.77614 10.5 9 10.2761 9 10C9 9.72386 8.77614 9.5 8.5 9.5H5Z" fill="currentColor"/>',
    printer: '<path fill-rule="evenodd" clip-rule="evenodd" d="M4 2.5C4 2.22386 4.22386 2 4.5 2H10.5C10.7761 2 11 2.22386 11 2.5V5H4V2.5ZM3 5V2.5C3 1.67157 3.67157 1 4.5 1H10.5C11.3284 1 12 1.67157 12 2.5V5H12.5C13.3284 5 14 5.67157 14 6.5V10.5C14 11.3284 13.3284 12 12.5 12H12V13.5C12 13.7761 11.7761 14 11.5 14H3.5C3.22386 14 3 13.7761 3 13.5V12H2.5C1.67157 12 1 11.3284 1 10.5V6.5C1 5.67157 1.67157 5 2.5 5H3ZM4 9.5V13H11V9.5H4ZM2.5 6C2.22386 6 2 6.22386 2 6.5V10.5C2 10.7761 2.22386 11 2.5 11H3V9C3 8.72386 3.22386 8.5 3.5 8.5H11.5C11.7761 8.5 12 8.72386 12 9V11H12.5C12.7761 11 13 10.7761 13 10.5V6.5C13 6.22386 12.7761 6 12.5 6H2.5Z" fill="currentColor"/>',
    globe: '<path fill-rule="evenodd" clip-rule="evenodd" d="M7.5 1C3.91015 1 1 3.91015 1 7.5C1 11.0899 3.91015 14 7.5 14C11.0899 14 14 11.0899 14 7.5C14 3.91015 11.0899 1 7.5 1ZM2.15027 6.95H4.53827C4.63352 5.18259 5.14949 3.60037 5.87325 2.40861C3.85735 3.05953 2.3574 4.81263 2.15027 6.95ZM5.53963 6.95H9.46037C9.35473 5.15836 8.76524 3.57188 7.93291 2.49573C7.79045 2.46582 7.64611 2.45 7.5 2.45C7.35389 2.45 7.20955 2.46582 7.06709 2.49573C6.23476 3.57188 5.64527 5.15836 5.53963 6.95ZM10.4617 6.95H12.8497C12.6426 4.81263 11.1427 3.05953 9.12675 2.40861C9.85051 3.60037 10.3665 5.18259 10.4617 6.95ZM12.8497 8.05H10.4617C10.3665 9.81741 9.85051 11.3996 9.12675 12.5914C11.1427 11.9405 12.6426 10.1874 12.8497 8.05ZM9.46037 8.05H5.53963C5.64527 9.84164 6.23476 11.4281 7.06709 12.5043C7.20955 12.5342 7.35389 12.55 7.5 12.55C7.64611 12.55 7.79045 12.5342 7.93291 12.5043C8.76524 11.4281 9.35473 9.84164 9.46037 8.05ZM4.53827 8.05H2.15027C2.3574 10.1874 3.85735 11.9405 5.87325 12.5914C5.14949 11.3996 4.63352 9.81741 4.53827 8.05Z" fill="currentColor"/>'
  };
  function rxIcon(name, size = 15) {
    const p = RX_ICON_PATHS[name];
    if (!p) return '';
    return `<svg class="rx-icon" width="${size}" height="${size}" viewBox="0 0 15 15" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${p}</svg>`;
  }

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
    return `
:host{all:initial;position:static;z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}:host,:root{--font-ui:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;--font-mono:ui-monospace,"Cascadia Mono","SF Mono",Consolas,"Liberation Mono",monospace;--fs-bar:14px;--fs-small:14px;--fs-body:16px;--fs-h2:18px;--fs-h1:20px;--lh-body:1.5;--lh-title:1.25;--lh-bar:1.25;--fw-regular:400;--fw-strong:600;--sp-1:4px;--sp-2:8px;--sp-3:12px;--sp-4:16px;--sp-5:24px;--sp-6:32px;--radius:6px;--target-primary:44px;--target-secondary:32px;--focus-ring:2px;--font-base:var(--fs-bar);--font-badge:var(--fs-small);font-family:var(--font-ui)}:host,:host([data-theme="dark"]),:root[data-theme="dark"],[data-theme="dark"]{color-scheme:dark;--rx-slate-1:#111113;--rx-slate-2:#18191b;--rx-slate-3:#212225;--rx-slate-4:#272a2d;--rx-slate-6:#363a3f;--rx-slate-7:#43484e;--rx-slate-11:#b0b4ba;--rx-slate-12:#edeef0;--rx-blue-9:#0090ff;--rx-blue-11:#70b8ff;--rx-green-3:rgba(16,185,129,0.16);--rx-amber-3:rgba(245,158,11,0.16);--rx-red-3:rgba(239,68,68,0.16);--bg:var(--rx-slate-1);--surface:var(--rx-slate-2);--chip:rgba(255,255,255,0.08);--chip-hud-rest:rgba(255,255,255,0.07);--bg-hud-border:rgba(255,255,255,0.16);--text:var(--rx-slate-12);--text-2:var(--rx-slate-11);--neutral:#c3ccd8;--ok:#6ee7b7;--warn:#fcd34d;--err:#fca5a5;--info:var(--rx-blue-11);--border:var(--rx-slate-6);--focus:var(--rx-blue-11);--bg-hud:rgba(17,17,19,0.36);--border-hud:var(--rx-slate-7);--text-main:var(--rx-slate-12);--text-muted:var(--rx-slate-11);--accent:var(--rx-blue-11);--accent-rgb:112,184,255;--chip-bg:var(--rx-slate-3);--good:#6ee7b7;--danger:#fca5a5;--modal-bg:var(--rx-slate-1);--modal-card:var(--rx-slate-2);--modal-border:var(--rx-slate-6);--accent-contrast:#0f172a}:host([data-theme="light"]),:root[data-theme="light"],[data-theme="light"]{color-scheme:light;--rx-slate-1:#fcfcfd;--rx-slate-2:#f9f9fb;--rx-slate-3:#f0f0f3;--rx-slate-4:#e8e8ec;--rx-slate-6:#d9d9e0;--rx-slate-7:#cdced6;--rx-slate-11:#60646c;--rx-slate-12:#1c2024;--rx-blue-9:#0090ff;--rx-blue-11:#0d54c8;--rx-green-3:rgba(6,78,59,0.10);--rx-amber-3:rgba(113,63,18,0.10);--rx-red-3:rgba(153,27,27,0.10);--bg:var(--rx-slate-2);--surface:var(--rx-slate-1);--chip:var(--rx-slate-3);--chip-hud-rest:rgba(255,255,255,0.28);--bg-hud-border:rgba(28,32,36,0.16);--text:var(--rx-slate-12);--text-2:var(--rx-slate-11);--neutral:#374151;--ok:#064e3b;--warn:#713f12;--err:#991b1b;--info:var(--rx-blue-11);--border:var(--rx-slate-7);--focus:var(--rx-blue-11);--bg-hud:rgba(252,252,253,0.38);--border-hud:var(--rx-slate-7);--text-main:var(--rx-slate-12);--text-muted:var(--rx-slate-11);--accent:var(--rx-blue-11);--accent-rgb:13,84,200;--chip-bg:var(--rx-slate-3);--good:#064e3b;--danger:#991b1b;--modal-bg:var(--rx-slate-2);--modal-card:var(--rx-slate-1);--modal-border:var(--rx-slate-6);--accent-contrast:#ffffff}.rx-icon{display:inline-block;vertical-align:middle;flex-shrink:0}.hud-radar-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:#10b981;border:1px solid rgba(110,231,183,0.75);flex-shrink:0}:focus-visible{outline:var(--focus-ring) solid var(--focus) !important;outline-offset:2px !important}.seo-subtitle-wrapper{position:fixed;z-index:2147483647;pointer-events:none;transition:opacity 0.2s ease,background-color 0.2s ease;display:flex;justify-content:center;align-items:center}.pos-bottom-center{bottom:16px;left:0;right:0;margin:0 auto}.pos-bottom-bar{bottom:0;left:0;right:0;width:100%}.pos-bottom-bar .hud-chip,.hud-btn,.hud-brand,.app-btn,.hud-chip-vitals{flex-shrink:0;white-space:nowrap}.hud-chip:hover{border-color:var(--focus);background:var(--surface)}.chip-label{color:var(--text-muted);font-size:var(--fs-bar);text-transform:none;letter-spacing:0.1px;line-height:1}.chip-val{font-weight:600;font-variant-numeric:tabular-nums;line-height:1;display:inline-block;white-space:nowrap}.chip-good{color:var(--good)}.chip-warn{color:var(--warn)}.chip-danger{color:var(--danger)}.hud-btn{background:var(--chip);border:1px solid var(--border);border-radius:var(--radius);color:var(--text);display:inline-flex;align-items:center;justify-content:center;padding:var(--sp-1) var(--sp-2);font-size:var(--fs-bar);font-weight:var(--fw-regular);min-height:var(--target-secondary);min-width:var(--target-secondary);gap:var(--sp-1);cursor:pointer;box-sizing:border-box;backdrop-filter:none;-webkit-backdrop-filter:none;transition:background-color 0.15s ease,border-color 0.15s ease,color 0.15s ease}.hud-btn:hover{color:var(--text-main);background:var(--rx-slate-4);border-color:var(--border-hud)}.hud-btn-copy{background:rgba(var(--accent-rgb),0.14);color:var(--accent);border:1px solid rgba(var(--accent-rgb),0.32);min-height:var(--target-secondary);min-width:var(--target-secondary);padding:var(--sp-1) var(--sp-2);font-size:var(--fs-bar);line-height:1}.hud-btn-copy:hover{background:rgba(var(--accent-rgb),0.24);color:var(--text-main)}.hud-btn-js-off{background:var(--rx-red-3) !important;color:var(--err) !important;border:1px solid var(--err) !important;font-weight:var(--fw-strong) !important}.hud-btn-js-off:hover{background:rgba(239,68,68,0.28) !important;color:var(--text) !important}.hud-btn-unfold{color:var(--accent);font-size:var(--fs-bar);padding:var(--sp-1) var(--sp-2);border-radius:6px;line-height:1;border:1px solid transparent;display:inline-flex;align-items:center;justify-content:center}.hud-btn-unfold:hover{background:rgba(var(--accent-rgb),0.18);border-color:rgba(var(--accent-rgb),0.35);color:var(--text-main)}.hud-btn-unfold.active{background:rgba(var(--accent-rgb),0.22);border-color:rgba(var(--accent-rgb),0.4);color:var(--text-main)}.hud-unfold-arrow{display:inline-flex;align-items:center;justify-content:center}.seo-minimized-pill{position:fixed;bottom:20px;right:20px;z-index:2147483647;pointer-events:auto !important;background:var(--bg-hud);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid var(--border-hud);border-radius:20px;padding:8px 14px;min-height:var(--target-primary);color:var(--text);cursor:pointer !important;box-shadow:0 4px 15px rgba(0,0,0,0.4);font-size:var(--fs-bar);font-weight:700;display:inline-flex;align-items:center;gap:8px;transition:background-color 0.15s ease,border-color 0.15s ease}.seo-minimized-pill:hover{background:var(--surface);border-color:var(--focus)}.seo-toast{position:fixed;bottom:60px;left:50%;transform:translateX(-50%) translateY(20px);background:#0f172a;border:1px solid #10b981;color:#f8fafc;padding:8px 18px;border-radius:30px;font-size:var(--fs-bar);font-weight:600;box-shadow:0 10px 25px rgba(0,0,0,0.6);z-index:2147483647;opacity:0;pointer-events:none;transition:opacity 0.2s ease,transform 0.2s ease;display:flex;align-items:center;gap:8px}.seo-toast.show{transform:translateX(-50%) translateY(0);opacity:1}.seo-modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,0.7);backdrop-filter:blur(8px);z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:20px;opacity:0;pointer-events:none;transition:opacity 0.2s ease}.seo-modal-overlay.open{opacity:1;pointer-events:auto}.seo-modal{background:var(--modal-bg);border:1px solid var(--modal-border);box-shadow:0 25px 50px -12px rgba(0,0,0,0.7);border-radius:16px;width:100%;max-width:960px;max-height:88vh;display:flex;flex-direction:column;overflow:hidden;color:var(--text-main)}@keyframes modalPop{0%{transform:scale(0.96) translateY(10px);opacity:0}100%{transform:scale(1) translateY(0);opacity:1}}.modal-header{flex-shrink:0;padding:16px 20px;background:rgba(255,255,255,0.02);border-bottom:1px solid var(--modal-border);display:flex;align-items:center;justify-content:space-between}.modal-title-wrap{display:flex;align-items:center;gap:10px}.modal-title{font-size:17px;font-weight:700;color:var(--text-main);display:flex;align-items:center;gap:8px}.modal-subtitle{font-size:var(--fs-bar);color:var(--text-muted);max-width:500px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.modal-close-btn{background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);color:var(--text-muted);font-size:16px;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all 0.15s ease}.modal-close-btn:hover{background:rgba(255,255,255,0.15);color:#fff}.modal-action-bar{flex-shrink:0;padding:10px 20px;background:rgba(0,0,0,0.2);border-bottom:1px solid var(--modal-border);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.action-buttons-group{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.action-btn{background:var(--modal-card);border:1px solid var(--modal-border);color:var(--text-main);padding:6px 12px;border-radius:8px;font-size:var(--fs-bar);font-weight:600;display:inline-flex;align-items:center;gap:6px;cursor:pointer;transition:all 0.15s ease}.action-btn:hover{border-color:var(--accent);background:rgba(255,255,255,0.08)}.action-btn-primary{background:#1d4ed8 !important;color:#ffffff !important;border:1px solid #1e40af !important;font-weight:700 !important;box-shadow:0 2px 8px rgba(29,78,216,0.35);transition:all 0.18s ease}.action-btn-primary:hover{background:#2563eb !important;color:#ffffff !important;filter:none !important;box-shadow:0 4px 12px rgba(29,78,216,0.45)}.finding-jump-btn{background:#1d4ed8 !important;color:#ffffff !important;border:1px solid #1e40af !important;font-weight:700 !important}.finding-jump-btn:hover{background:#2563eb !important;color:#ffffff !important}.csv-delim-bar-widget{display:inline-flex;align-items:center;gap:5px;background:rgba(255,255,255,0.04);border:1px solid var(--modal-border);padding:3px 8px;border-radius:8px;font-size:var(--fs-bar)}.delim-tag{color:var(--text-muted);font-weight:600;font-size:var(--fs-bar);user-select:none}.delim-pills-group{display:inline-flex;background:rgba(0,0,0,0.35);border-radius:6px;padding:2px;gap:2px}.delim-pill{background:transparent;border:none;color:var(--text-muted);font-size:var(--fs-bar);font-weight:700;padding:2px 8px;border-radius:4px;cursor:pointer;transition:all 0.15s ease;line-height:1.2}.delim-pill:hover{color:var(--text-main);background:rgba(255,255,255,0.08)}.delim-pill.is-active{background:var(--accent);color:#0f172a;box-shadow:0 1px 4px rgba(var(--accent-rgb),0.3)}.modal-body{padding:24px 24px 32px 24px;overflow-y:auto;flex:1}.tab-pane{display:none;padding-top:2px}.tab-pane.active{display:block}.audit-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-top:4px;margin-bottom:20px}.audit-card{background:var(--modal-card);border:1px solid var(--modal-border);border-radius:10px;padding:14px}.audit-card-title{font-size:var(--fs-bar);font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:var(--text-muted);margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.audit-card-value{font-size:14px;color:var(--text-main);word-break:break-word;line-height:1.4}.audit-counter{font-size:var(--fs-bar);padding:2px 6px;border-radius:10px;font-weight:700;white-space:nowrap;flex-shrink:0}.counter-good{background:var(--rx-green-3);color:var(--good)}.counter-warn{background:var(--rx-amber-3);color:var(--warn)}.counter-danger{background:var(--rx-red-3);color:var(--danger)}.audit-table{width:100%;border-collapse:collapse;font-size:var(--fs-bar);margin-top:6px}.audit-table th{text-align:left;padding:8px 10px;background:var(--rx-slate-3);color:var(--text-muted);font-weight:600;border-bottom:1px solid var(--modal-border)}.audit-table td{padding:8px 10px;border-bottom:1px solid var(--border);color:var(--text-main);vertical-align:middle}.audit-table tr:hover td{background:var(--rx-slate-3)}.url-truncate{max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-block;vertical-align:middle}.badge-status{display:inline-block;padding:2px 7px;border-radius:6px;font-size:var(--fs-bar);font-weight:700}.badge-200{background:var(--rx-green-3);color:var(--good);border:1px solid rgba(16,185,129,0.4)}.badge-300{background:var(--rx-amber-3);color:var(--warn);border:1px solid rgba(245,158,11,0.4)}.badge-400,.badge-500{background:var(--rx-red-3);color:var(--danger);border:1px solid rgba(239,68,68,0.4)}.vitals-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}.vital-card{background:var(--modal-card);border:1px solid var(--modal-border);border-radius:10px;padding:12px;text-align:center}.vital-metric{font-size:20px;font-weight:800;margin:6px 0}.vital-name{font-size:var(--fs-bar);font-weight:700;color:var(--text-muted)}.vital-desc{font-size:var(--fs-bar);color:var(--text-muted)}.settings-section-title{font-size:var(--fs-bar);font-weight:700;margin:14px 0 8px;color:var(--accent)}.settings-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin-bottom:14px}.settings-label{display:flex;align-items:center;gap:8px;font-size:var(--fs-bar);cursor:pointer;background:var(--modal-card);padding:8px 12px;border-radius:8px;border:1px solid var(--modal-border);transition:all 0.15s ease}.settings-label:hover{border-color:var(--accent)}.settings-label input[type="checkbox"]{accent-color:var(--accent);width:15px;height:15px;cursor:pointer}.settings-select{background:var(--modal-card);color:var(--text-main);border:1px solid var(--modal-border);padding:6px 10px;border-radius:8px;font-size:var(--fs-bar);outline:none;cursor:pointer}.hud-alerts-slot{display:inline-flex;align-items:center;gap:4px;flex-shrink:0;white-space:nowrap}.hud-alerts-slot:empty{display:none}.hud-apps-checkbox-label{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;white-space:nowrap;min-height:var(--target-secondary);min-width:var(--target-secondary);background:var(--chip);border:1px solid var(--border);border-radius:var(--radius);padding:var(--sp-1) var(--sp-2);font-size:var(--fs-bar);font-weight:var(--fw-strong);color:var(--text-2);cursor:pointer;transition:background-color 0.15s ease,border-color 0.15s ease,color 0.15s ease;user-select:none}.hud-apps-checkbox-label:hover{background:var(--rx-slate-4);color:var(--text-main);border-color:var(--focus)}.hud-apps-checkbox-label.is-active,.hud-apps-checkbox-label:has(input:checked){background:rgba(var(--accent-rgb),0.15);border-color:rgba(var(--accent-rgb),0.45);color:var(--accent)}.hud-apps-checkbox-label input[type="checkbox"]{accent-color:var(--accent);cursor:pointer;width:14px;height:14px;margin:0}.apps-label-text{line-height:1;white-space:nowrap}.google-alerts-group{margin-right:4px}.hud-alert-btn{background:var(--chip);border:1px solid var(--border);border-radius:var(--radius);min-width:var(--target-secondary);min-height:var(--target-secondary);padding:var(--sp-1) var(--sp-2);display:inline-flex;align-items:center;justify-content:center;gap:0;cursor:pointer;color:var(--text);transition:background-color 0.15s ease,border-color 0.15s ease}.hud-alert-btn:hover{background:var(--surface)}.alert-bomb{border-color:var(--err);background:var(--rx-red-3)}.alert-bomb:hover{background:rgba(239,68,68,0.28)}.alert-gold{border-color:var(--warn);background:var(--rx-amber-3)}.alert-gold:hover{background:rgba(245,158,11,0.28)}.alert-badge-text{font-size:var(--fs-bar);letter-spacing:0.2px}.is-ongoing-alert{display:inline-flex;align-items:center}.seo-alert-card{position:fixed;bottom:60px;left:50%;transform:translateX(-50%);background:var(--surface);border:1px solid var(--border);box-shadow:0 20px 40px rgba(0,0,0,0.65);border-radius:12px;padding:14px;width:90vw;max-width:440px;z-index:2147483647;color:var(--text)}.seo-alert-card .card-header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border);padding-bottom:8px;margin-bottom:10px}.card-close-x{background:transparent;border:1px solid var(--border);border-radius:var(--radius);color:var(--text-2);font-size:14px;min-width:var(--target-secondary);min-height:var(--target-secondary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.card-btn-dismiss{background:var(--chip);border:1px solid var(--border);color:var(--text-2);min-height:var(--target-secondary);padding:5px 10px;border-radius:6px;font-size:var(--fs-bar);cursor:pointer}.card-btn-dismiss:hover{background:var(--rx-slate-4);color:var(--text)}.card-btn-action{background:#facc15;color:#0f172a;min-height:var(--target-secondary);padding:5px 12px;border-radius:6px;font-size:var(--fs-bar);font-weight:700;text-decoration:none;display:inline-flex;align-items:center}.card-btn-action:hover{background:#fde047}.seo-apps-bar{margin-bottom:var(--sp-1) !important;background:var(--bg-hud) !important;backdrop-filter:blur(8px) saturate(1.15) !important;-webkit-backdrop-filter:blur(8px) saturate(1.15) !important;border:1px solid var(--bg-hud-border) !important;border-radius:var(--radius) !important;padding:var(--sp-1) var(--sp-2) !important;display:inline-flex !important;align-items:center !important;gap:var(--sp-1) !important;font-size:var(--fs-bar) !important;font-family:var(--font-ui) !important;box-shadow:0 4px 12px rgba(0,0,0,0.18) !important;pointer-events:auto !important;opacity:1 !important;transition:background-color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease !important}.seo-apps-bar:hover,.seo-apps-bar:focus-within{opacity:1 !important;background:var(--surface) !important;border-color:var(--focus) !important;box-shadow:0 6px 16px rgba(0,0,0,0.28) !important}.apps-bar-label{font-size:var(--fs-bar);font-weight:var(--fw-strong);color:var(--text-2);padding:var(--sp-1) var(--sp-2);border-radius:var(--radius);background:var(--chip);border:1px solid var(--border)}.app-btn{background:var(--chip);border:1px solid var(--border);border-radius:var(--radius);padding:var(--sp-1) var(--sp-2);color:var(--text);text-decoration:none;font-size:var(--fs-bar);font-weight:var(--fw-regular);min-height:var(--target-secondary);min-width:var(--target-secondary);display:inline-flex;align-items:center;justify-content:center;gap:var(--sp-1);cursor:pointer;box-sizing:border-box;backdrop-filter:none;-webkit-backdrop-filter:none;transition:background-color 0.15s ease,border-color 0.15s ease}.app-btn:hover{background:var(--surface);border-color:var(--focus)}.app-btn-active{background:var(--rx-green-3);border-color:var(--ok);color:var(--ok)}.app-btn-frog{background:var(--rx-green-3);border-color:var(--ok)}.app-btn-group{display:inline-flex;align-items:center}.app-btn-group .app-btn:first-child{border-top-right-radius:0;border-bottom-right-radius:0;border-right:none}.app-btn-gear{background:var(--chip);color:var(--text);border:1px solid var(--border);border-left:none;border-top-right-radius:var(--radius);border-bottom-right-radius:var(--radius);border-top-left-radius:0;border-bottom-left-radius:0;padding:var(--sp-1) var(--sp-2);font-size:var(--fs-bar);min-height:var(--target-secondary);min-width:var(--target-secondary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.app-btn-gear:hover{background:var(--rx-slate-4)}.app-dropdown-wrap{position:relative;display:inline-block}.app-dropdown-menu{position:absolute;bottom:110%;left:0;background:var(--surface);border:1px solid var(--border);border-radius:8px;box-shadow:0 10px 25px rgba(0,0,0,0.55);min-width:220px;padding:6px;display:none;z-index:2147483647}.app-dropdown-menu.show{display:block}.dropdown-header{font-size:var(--fs-bar);font-weight:700;text-transform:none;color:var(--text-2);padding:4px 8px}.dropdown-item{display:flex;align-items:center;width:100%;min-height:var(--target-secondary);text-align:left;background:transparent;border:none;padding:6px 8px;color:var(--text);font-size:var(--fs-bar);border-radius:4px;cursor:pointer;text-decoration:none;transition:background-color 0.15s ease}.dropdown-item:hover{background:var(--chip);color:var(--text)}.dropdown-divider{height:1px;background:var(--border);margin:4px 0}.headings-tree-list{display:flex;flex-direction:column;gap:6px;margin-top:10px}.heading-tree-item{display:flex;align-items:center;gap:8px;background:var(--modal-card);border:1px solid var(--modal-border);padding:6px 12px;border-radius:8px;font-size:var(--fs-bar);transition:border-color 0.15s ease}.heading-has-issue{border-color:var(--err);background:var(--rx-red-3)}.heading-tag-pill{font-weight:800;font-size:var(--fs-bar);padding:2px 6px;border:1px solid;border-radius:4px}.heading-text-content{flex:1;color:var(--text-main);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.heading-empty{color:var(--danger);font-style:italic}.heading-char-count{font-size:var(--fs-bar);color:var(--text-muted)}.heading-issue-badge{font-size:var(--fs-bar);font-weight:700;color:var(--err);background:var(--rx-red-3);padding:2px 6px;border-radius:4px}.hud-persist-checkbox-label{padding:var(--sp-1) var(--sp-2) !important}.hud-persist-checkbox-label.is-active{background:var(--rx-green-3) !important;border-color:var(--ok) !important;color:var(--ok) !important}.app-btn-pro{border-color:var(--warn) !important;color:var(--warn) !important}.app-btn-pro:hover{background:var(--rx-amber-3) !important;color:var(--text) !important}.app-btn-throttle-active{background:var(--rx-red-3) !important;border-color:var(--err) !important;color:var(--err) !important;font-weight:var(--fw-strong) !important}#hud-open-details,.hud-btn-details,#hud-minimize-btn,#hud-toggle-unfold,.modal-close-btn,#btn-export-excel,.action-btn-primary{min-height:var(--target-primary) !important;min-width:var(--target-primary) !important;box-sizing:border-box}.hud-chip,.app-btn,.app-btn-gear,.hud-chip{background:var(--chip) !important;border:1px solid transparent !important;color:var(--text-2) !important;min-height:var(--target-secondary) !important;padding:var(--sp-1) var(--sp-2) !important;gap:var(--sp-1) !important;display:inline-flex !important;align-items:center !important;box-sizing:border-box !important;font-family:var(--font-ui) !important;font-size:var(--fs-bar) !important;font-weight:var(--fw-regular) !important;cursor:pointer !important;border-radius:var(--radius) !important;text-decoration:none !important;line-height:var(--lh-bar) !important}.hud-chip:focus-visible{outline:var(--focus-ring) solid var(--focus) !important;outline-offset:2px !important}.hud-chip[data-state="loading"]{border:1px solid transparent !important}.hud-chip[data-state="loading"] .chip-label,.hud-chip[data-state="loading"] .chip-val{color:var(--text-2) !important;font-weight:var(--fw-regular) !important}.hud-chip[data-state="ok"]{border:1px solid transparent !important}.hud-chip[data-state="ok"] .chip-label,.hud-chip[data-state="ok"] .chip-val{color:var(--text-2) !important;font-weight:var(--fw-regular) !important}.hud-chip[data-state="warn"]{border:1px solid var(--warn) !important}.hud-chip[data-state="warn"] .chip-label{color:var(--text) !important;font-weight:var(--fw-regular) !important}.hud-chip[data-state="warn"] .chip-val{color:var(--warn) !important;font-weight:var(--fw-strong) !important}.hud-chip[data-state="err"]{border:1px solid var(--err) !important}.hud-chip[data-state="err"] .chip-label{color:var(--text) !important;font-weight:var(--fw-regular) !important}.hud-chip[data-state="err"] .chip-val{color:var(--err) !important;font-weight:var(--fw-strong) !important}.hud-chip[data-state="not_detected"]{border:1px dashed var(--neutral) !important}.hud-chip[data-state="not_detected"] .chip-label,.hud-chip[data-state="not_detected"] .chip-val{color:var(--neutral) !important;font-weight:var(--fw-regular) !important}.hud-chip[data-state="not_verified"]{border:1px dashed var(--neutral) !important}.hud-chip[data-state="not_verified"] .chip-label,.hud-chip[data-state="not_verified"] .chip-val{color:var(--neutral) !important;font-weight:var(--fw-regular) !important}.chip-state-icon{display:inline-block;margin-left:var(--sp-1);font-family:var(--font-ui);font-weight:var(--fw-strong);line-height:1}.hud-chip[data-state="warn"] .chip-state-icon{color:var(--warn)}.hud-chip[data-state="err"] .chip-state-icon{color:var(--err)}.hud-chip[data-state="not_detected"] .chip-state-icon,.hud-chip[data-state="not_verified"] .chip-state-icon{color:var(--neutral)}.chip-val{font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:inline-block;vertical-align:middle}.chip-val-status,.chip-val-ssl,.chip-val-doctype,.chip-val-lang,.chip-val-content-type,.chip-val-social,.chip-val-canon,.chip-val-sitemap,.chip-val-robots,.chip-val-robots-txt,.chip-val-headings,.chip-val-schema,.chip-val-breadcrumb,.chip-val-editorial,.chip-val-tags,.chip-val-heavy,.chip-val-variants{min-width:0;text-align:left}.chip-val-ttfb{min-width:46px;text-align:right}.chip-val-fcp,.chip-val-lcp{min-width:36px;text-align:right}.chip-val-cls{min-width:34px;text-align:right}.chip-val-inp{min-width:44px;text-align:right}.chip-val-desc,.chip-val-title{min-width:38px;text-align:right}.chip-val-html{min-width:56px;text-align:right}.hud-findings-counter{background:var(--chip);border:1px solid var(--border);border-radius:var(--radius);color:var(--text-2);padding:var(--sp-1) var(--sp-2);font-size:var(--fs-bar);font-family:var(--font-ui);min-height:var(--target-secondary);display:inline-flex;align-items:center;justify-content:center;gap:4px;flex-shrink:0;white-space:nowrap;font-variant-numeric:tabular-nums;cursor:pointer;margin-right:var(--sp-1);box-sizing:border-box}.hud-findings-counter.has-findings{color:var(--text);border-color:var(--border)}.hud-findings-counter.has-findings .counter-err{background:transparent !important;color:var(--err);font-weight:var(--fw-strong)}.hud-findings-counter.has-findings .counter-warn{background:transparent !important;color:var(--warn);font-weight:var(--fw-strong)}.hud-findings-counter:hover{background:var(--surface);border-color:var(--focus)}.hud-findings-counter:focus-visible{outline:var(--focus-ring) solid var(--focus) !important;outline-offset:2px !important}.modal-header{background:var(--surface) !important;border-bottom:1px solid var(--border) !important;padding:var(--sp-3) var(--sp-4) !important;display:flex !important;align-items:center !important;justify-content:space-between !important;gap:var(--sp-2) !important}.modal-title{font-size:var(--fs-h1) !important;font-weight:var(--fw-strong) !important;line-height:var(--lh-title) !important;color:var(--text) !important}.modal-subtitle,#modal-url-subtitle{font-family:var(--font-mono) !important;font-size:var(--fs-small) !important;color:var(--text-2) !important;overflow-wrap:anywhere !important;word-break:break-word !important;line-height:var(--lh-body) !important}.modal-action-bar{background:var(--surface) !important;border-bottom:1px solid var(--border) !important;padding:var(--sp-2) var(--sp-4) !important;display:flex !important;align-items:center !important;justify-content:space-between !important;gap:var(--sp-2) !important;flex-wrap:wrap !important}.export-dropdown-wrap{position:relative;display:inline-block}.export-dropdown-menu{display:none;position:absolute;top:calc(100%+var(--sp-1));left:0;background:var(--surface) !important;border:1px solid var(--border) !important;border-radius:var(--radius) !important;box-shadow:0 8px 24px rgba(0,0,0,0.35) !important;min-width:220px;padding:var(--sp-2);z-index:100;flex-direction:column;gap:var(--sp-1)}.export-dropdown-wrap.is-open .export-dropdown-menu{display:flex !important}.export-menu-item{display:flex;align-items:center;width:100%;min-height:var(--target-secondary);padding:var(--sp-1) var(--sp-2);background:transparent;border:1px solid transparent;border-radius:var(--radius);color:var(--text);font-family:var(--font-ui);font-size:var(--fs-small);text-align:left;cursor:pointer;box-sizing:border-box}.export-menu-item:hover{background:var(--chip);border-color:var(--border)}.export-menu-item:focus-visible{outline:var(--focus-ring) solid var(--focus) !important;outline-offset:2px !important}.export-menu-divider{height:1px;background:var(--border);margin:var(--sp-1) 0}.export-delim-group{padding:var(--sp-1) var(--sp-2)}.modal-body-layout{display:flex !important;flex:1 !important;min-height:0 !important;overflow:hidden !important}.modal-nav-sidebar{width:200px !important;flex-shrink:0 !important;background:var(--surface) !important;border-right:1px solid var(--border) !important;display:flex !important;flex-direction:column !important;overflow-y:auto !important;padding:var(--sp-2) var(--sp-1) !important;gap:2px !important;box-sizing:border-box !important}.modal-nav-divider{font-size:var(--fs-small) !important;color:var(--text-2) !important;font-weight:var(--fw-strong) !important;padding:var(--sp-2) var(--sp-2) var(--sp-1) !important;user-select:none !important;text-transform:none !important}.modal-nav-item{display:flex !important;align-items:center !important;justify-content:space-between !important;width:100% !important;min-height:var(--target-secondary) !important;padding:var(--sp-1) var(--sp-2) !important;background:transparent !important;border:1px solid transparent !important;border-radius:var(--radius) !important;color:var(--text) !important;font-family:var(--font-ui) !important;font-size:var(--fs-small) !important;font-weight:var(--fw-regular) !important;text-align:left !important;cursor:pointer !important;text-decoration:none !important;box-sizing:border-box !important;gap:var(--sp-1) !important}.modal-nav-item:hover{background:var(--chip) !important;border-color:var(--border) !important}.modal-nav-item.active{background:var(--chip) !important;border-color:var(--focus) !important;color:var(--text) !important;font-weight:var(--fw-strong) !important}.modal-nav-item:focus-visible{outline:var(--focus-ring) solid var(--focus) !important;outline-offset:2px !important}.nav-item-title{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nav-item-counter{font-size:var(--fs-small);font-variant-numeric:tabular-nums;white-space:nowrap;flex-shrink:0}.nav-count-err{color:var(--err) !important;font-weight:var(--fw-strong) !important}.nav-count-warn{color:var(--warn) !important;font-weight:var(--fw-strong) !important}.modal-content-area{flex:1 !important;min-width:0 !important;overflow-y:auto !important;padding:var(--sp-4) !important;background:var(--bg) !important}@media (max-width:720px){.modal-body-layout{flex-direction:column !important}.modal-nav-sidebar{width:100% !important;border-right:none !important;border-bottom:1px solid var(--border) !important;flex-direction:row !important;flex-wrap:wrap !important;max-height:180px !important;gap:var(--sp-1) !important}.modal-nav-divider{width:100% !important;padding:var(--sp-1) var(--sp-2) !important}.modal-nav-item{width:auto !important;flex-grow:1 !important}}.audit-card{background:var(--surface) !important;border:1px solid var(--border) !important;border-radius:var(--radius) !important;padding:var(--sp-3) var(--sp-4) !important;margin-bottom:var(--sp-3) !important;color:var(--text) !important;display:flex !important;flex-direction:column !important;gap:var(--sp-2) !important}.card-title,.audit-card-title{font-size:var(--fs-h2) !important;font-weight:var(--fw-strong) !important;line-height:var(--lh-title) !important;color:var(--text) !important;text-transform:none !important;margin:0 !important}.card-verdict{display:flex !important;align-items:center !important;gap:var(--sp-2) !important;flex-wrap:wrap !important;font-size:var(--fs-body) !important}.card-verdict-badge{display:inline-flex !important;align-items:center !important;padding:var(--sp-1) var(--sp-2) !important;border-radius:var(--radius) !important;border:1px solid !important;background:var(--chip) !important;font-size:var(--fs-small) !important;font-weight:var(--fw-strong) !important;line-height:1 !important}.card-verdict-text{font-size:var(--fs-body) !important;font-weight:var(--fw-regular) !important;color:var(--text) !important}.card-evidence{font-size:var(--fs-body) !important;color:var(--text) !important;line-height:var(--lh-body) !important}.card-explanation-wrap{border-top:1px solid var(--border) !important;padding-top:var(--sp-2) !important;margin-top:var(--sp-1) !important}.why-matters-btn{background:transparent !important;border:1px solid var(--border) !important;border-radius:var(--radius) !important;color:var(--text-2) !important;font-family:var(--font-ui) !important;font-size:var(--fs-small) !important;padding:var(--sp-1) var(--sp-2) !important;min-height:var(--target-secondary) !important;cursor:pointer !important;display:inline-flex !important;align-items:center !important;gap:var(--sp-1) !important}.why-matters-btn:hover{background:var(--chip) !important;color:var(--text) !important}.why-matters-btn:focus-visible{outline:var(--focus-ring) solid var(--focus) !important;outline-offset:2px !important}.card-explanation-content{margin-top:var(--sp-2) !important;padding:var(--sp-2) var(--sp-3) !important;background:var(--chip) !important;border-radius:var(--radius) !important;font-size:var(--fs-small) !important;color:var(--text-2) !important;line-height:var(--lh-body) !important}.finding-badge{display:inline-block !important;padding:2px 8px !important;border-radius:var(--radius) !important;font-size:var(--fs-small) !important;font-weight:var(--fw-strong) !important}.badge-err{background:var(--chip) !important;color:var(--err) !important;border:1px solid var(--err) !important}.badge-warn{background:var(--chip) !important;color:var(--warn) !important;border:1px solid var(--warn) !important}.modal-nav-sidebar[role="tablist"]{outline:none}.modal-nav-item[role="tab"]{outline-offset:2px}.tab-pane[role="tabpanel"]{outline:none}@media (max-width:900px),(max-height:600px){.seo-modal{width:98vw !important;max-height:96vh !important}.modal-header{padding:var(--sp-2) var(--sp-3) !important}.modal-action-bar{padding:var(--sp-1) var(--sp-3) !important}.modal-content-area{padding:var(--sp-2) !important}}.seo-subtitle-bar{pointer-events:auto !important;background:var(--bg-hud) !important;backdrop-filter:blur(8px) saturate(1.15) !important;-webkit-backdrop-filter:blur(8px) saturate(1.15) !important;border:1px solid var(--bg-hud-border) !important;box-shadow:0 8px 24px -6px rgba(0,0,0,0.22) !important;border-radius:30px !important;padding:6px 14px !important;display:inline-flex !important;flex-direction:column !important;gap:var(--sp-1) !important;font-size:var(--fs-bar) !important;font-family:var(--font-ui) !important;line-height:var(--lh-bar) !important;color:var(--text) !important;width:auto !important;max-width:95vw !important;user-select:none !important;box-sizing:border-box !important;opacity:1 !important;transition:background-color 0.2s ease,box-shadow 0.2s ease,border-color 0.2s ease,border-radius 0.2s ease !important}.seo-subtitle-bar:not(:hover):not(:focus-within) .hud-chip,.seo-subtitle-bar:not(:hover):not(:focus-within) .hud-btn,.seo-subtitle-bar:not(:hover):not(:focus-within) .hud-findings-counter,.seo-subtitle-bar:not(:hover):not(:focus-within) .hud-apps-checkbox-label:not(.is-active),.seo-apps-bar:not(:hover):not(:focus-within) .app-btn,.seo-apps-bar:not(:hover):not(:focus-within) .app-btn-gear,.seo-apps-bar:not(:hover):not(:focus-within) .apps-bar-label{background:var(--chip-hud-rest) !important}.seo-subtitle-bar:hover,.seo-subtitle-bar:focus-within{opacity:1 !important;background:var(--surface) !important;border-color:var(--focus) !important;box-shadow:0 10px 30px -5px rgba(0,0,0,0.28) !important}.seo-subtitle-bar.is-unfolded{border-radius:18px !important;padding:6px 14px 8px !important}.pos-bottom-bar .seo-subtitle-bar,.pos-top-bar .seo-subtitle-bar{border-radius:0 !important;max-width:100% !important;width:100% !important}.hud-main-row{display:flex !important;align-items:center !important;gap:var(--sp-2) !important;width:auto !important;max-width:100% !important;flex-wrap:nowrap !important;box-sizing:border-box !important}.hud-chips-viewport{display:inline-flex !important;align-items:center !important;gap:4px !important;flex:1 1 auto !important;min-width:0 !important;max-width:100% !important}.hud-scroll-btn{min-width:var(--target-secondary) !important;min-height:var(--target-secondary) !important;padding:var(--sp-1) !important;flex-shrink:0 !important;background:var(--chip) !important;border:1px solid var(--border) !important;color:var(--text) !important}.hud-scroll-btn[hidden]{display:none !important}.hud-chips-primary{display:inline-flex !important;align-items:center !important;gap:var(--sp-1) !important;flex-wrap:nowrap !important;overflow-x:auto !important;scrollbar-width:none !important;box-sizing:border-box !important;flex-shrink:1 !important;min-width:0 !important}.hud-chips-primary::-webkit-scrollbar{display:none !important}.hud-actions{display:inline-flex !important;align-items:center !important;gap:var(--sp-1) !important;margin-left:var(--sp-1) !important;flex-shrink:0 !important}.hud-secondary-row{display:flex !important;align-items:center !important;justify-content:flex-start !important;flex-wrap:wrap !important;gap:8px !important;width:100% !important;padding-top:6px !important;margin-top:var(--sp-1) !important;border-top:1px solid var(--bg-hud-border) !important;box-sizing:border-box !important}.hud-secondary-row .hud-chip{flex:0 1 auto !important;justify-content:flex-start !important;gap:6px !important;min-width:max-content !important;max-width:440px}.hud-secondary-row .hud-chip-vitals{max-width:460px}.hud-productivity-strip{display:inline-flex;align-items:center;gap:4px;flex-shrink:0}.hud-productivity-strip[hidden]{display:none !important}.hud-pomo-wrap{position:relative;display:inline-flex;align-items:center;gap:3px;flex-shrink:0}.hud-pomo-clock-btn{display:inline-flex !important;align-items:center !important;gap:5px !important;padding:4px 8px !important;min-height:32px !important;position:relative;overflow:hidden}.hud-pomo-ctrl-btn{min-width:28px !important;min-height:32px !important;padding:4px 6px !important;display:inline-flex !important;align-items:center !important;justify-content:center !important}.hud-pomo-progress{position:absolute;left:0;right:0;bottom:0;height:2px;background:rgba(255,255,255,0.12)}.hud-pomo-progress-fill{display:block;height:100%;background:var(--accent);transition:width 0.3s linear}.hud-pomo-popover{position:absolute;bottom:calc(100% + 8px);left:0;min-width:300px;max-width:380px;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:10px;box-shadow:0 12px 30px rgba(0,0,0,0.35);z-index:20;pointer-events:auto}.hud-pomo-popover[hidden]{display:none !important}.pos-top-bar .hud-pomo-popover{bottom:auto;top:calc(100% + 8px)}.hud-crosstag-pill{min-height:32px !important;padding:4px 10px !important;display:inline-flex !important;align-items:center !important;color:var(--accent) !important;border:1px solid var(--border) !important}.hud-pomodoro-balloon{position:fixed;bottom:76px;left:24px;max-width:340px;background:var(--surface);border:1.5px solid var(--accent);border-radius:12px;padding:10px 14px;box-shadow:0 10px 28px rgba(0,0,0,0.28);pointer-events:none;opacity:0;transform:translateY(8px);transition:opacity 0.25s ease,transform 0.25s ease;z-index:2147483646}.hud-pomodoro-balloon.is-visible{opacity:1;transform:translateY(0)}.hud-pomodoro-balloon.has-actions{pointer-events:auto}@keyframes pomoBreathingGlow{0%,100%{box-shadow:0 0 0 0 rgba(245,158,11,0)}50%{box-shadow:0 0 0 4px rgba(245,158,11,0.45);border-color:var(--warn)}}.hud-pomo-clock-btn.is-pomo-done-pulse{animation:pomoBreathingGlow 1.5s ease-in-out 3}@media (prefers-reduced-motion: reduce){.hud-pomo-clock-btn.is-pomo-done-pulse{animation:none !important;border-color:var(--warn) !important}}.theme-select{min-height:var(--target-secondary);padding:var(--sp-1) var(--sp-2);background:var(--chip);color:var(--text);border:1px solid var(--border);border-radius:var(--radius);font-family:var(--font-ui);font-size:var(--fs-small);cursor:pointer}.finding-fix-hint{margin-top:var(--sp-2);padding:var(--sp-2) var(--sp-3);background:var(--chip);border-left:2px solid var(--border);border-radius:0 var(--radius) var(--radius) 0;font-size:var(--fs-small);color:var(--text);line-height:var(--lh-body)}.audit-code-pre{max-height:260px;overflow:auto;background:var(--rx-slate-3) !important;border:1px solid var(--border) !important;border-radius:6px;padding:12px;font-size:14px !important;color:var(--text) !important;font-family:var(--font-mono) !important;line-height:1.45}@media (prefers-reduced-motion: no-preference){.seo-modal-overlay.open .seo-modal{animation:modalPop 0.2s cubic-bezier(0.16,1,0.3,1)}}@media (forced-colors: active){.seo-subtitle-bar,.seo-apps-bar,.seo-modal,.seo-minimized-pill{background:Canvas !important;color:CanvasText !important;border:1px solid CanvasText !important}.hud-chip,.hud-btn,.app-btn,.modal-nav-item,.action-btn{border:1px solid ButtonText !important;color:ButtonText !important;background:ButtonFace !important}.hud-chip[data-state="err"],.hud-chip[data-state="warn"],.modal-nav-item.active{outline:2px solid Highlight !important;outline-offset:1px !important}}
`;
  }

  function init() {
    if (document.contentType && !document.contentType.includes('html')) return;
    if (document.documentElement && document.documentElement.nodeName.toLowerCase() !== 'html') return;
    try { analyzeMetatags(); } catch (e) { console.warn('[Maciota SEO] analyzeMetatags:', e); }
    try { analyzeStructuredData(); } catch (e) { console.warn('[Maciota SEO] analyzeStructuredData:', e); }
    try { analyzeEditorial(); } catch (e) { console.warn('[Maciota SEO] analyzeEditorial:', e); }
    try { analyzeBreadcrumbs(); } catch (e) { console.warn('[Maciota SEO] analyzeBreadcrumbs:', e); }
    try { analyzeResources(); } catch (e) { console.warn('[Maciota SEO] analyzeResources:', e); }

    try {
      initShadowDom();
      updateHudView();
      loadSettings();
      loadCardHelpPreferences();
    } catch (e) {
      console.error('[Maciota SEO] init error:', e);
    }

    try { setupSpaRouteListener(); } catch (e) { }
    try { setupDomMutationObserver(); } catch (e) { }

    try { setupPerformanceObservers(); } catch (e) { }
    try { requestUrlVariants(); } catch (e) { }
    try { fetchGoogleAlertsState(); } catch (e) { }
    try { syncDevToolsTabState(); } catch (e) { }
    try { checkSitemap(); } catch (e) { }
    try { checkLlmsTxt(); } catch (e) { }
    try { checkRobotsTxt(); } catch (e) { }
    try { checkSslCertificate(); } catch (e) { }
    try { scheduleTechDetection(); } catch (e) { }
    try { scheduleDiffCheck(); } catch (e) { }

    window.addEventListener('pagehide', () => {
      try {
        const count = state.vitals?.interactions?.length || 0;
        if (isContextValid() && !isCurrentUrlExcluded() && isPersistentEnabledForCurrentSite() && currentSettings.persistentSaveInp !== false && count > lastSavedInpCount) {
          lastSavedInpCount = count;
          const csv = buildInpCsvStringSync();
          const filename = buildStandardExportFilename('inp', 'csv');
          chrome.runtime.sendMessage({
            action: 'SAVE_PERSISTENT_FILE',
            folder: currentSettings.persistentFolder || 'MaciotaSEO',
            domain: getCurrentCleanDomain(),
            filename,
            content: csv
          }).catch(() => {});
        }
      } catch (_) {}
    });

    setTimeout(() => {
      try {
        analyzeResources();
        updateHudView();
        scheduleTechDetection();
      } catch (e) { }
    }, 2500);

    window.addEventListener('load', () => {
      try {
        scheduleTechDetection();
      } catch (_) { }
    });

    console.log('%c[Maciota Technical SEO v2.16.0] Barra inicializada. Pressione Alt+S para alternar exibição.', 'color:#facc15; font-weight:bold;');
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    init();
  } else {
    window.addEventListener('DOMContentLoaded', init, { once: true });
  }

})();
