// Maciota Technical SEO v2.6.3 - Embedded Technologies & Stack Detector
// Lightweight, non-blocking stack analyzer inspired by Wappalyzer.
// Categorizes CMS, Frameworks, Analytics, Ads, CDN, Security, UI and Performance.

export function detectTechnologies(networkHeaders = {}) {
  const detected = new Map(); // key -> { name, category, version, confidence, evidence }

  function sanitizeVersion(v) {
    if (!v) return '';
    const cleaned = String(v).trim().replace(/^v/i, '').replace(/^\.+|\.+$/g, '');
    return /[a-z0-9]/i.test(cleaned) ? cleaned : '';
  }

  function addTech(key, name, category, version = null, evidence = '') {
    const cleanVer = sanitizeVersion(version);
    if (!detected.has(key)) {
      detected.set(key, {
        id: key,
        name,
        category,
        version: cleanVer,
        evidence: evidence || 'Detectado no DOM/Rede'
      });
    } else if (cleanVer && !detected.get(key).version) {
      detected.get(key).version = cleanVer;
    }
  }

  // Coleta dados leves do ambiente sem travar o navegador
  const html = document.documentElement ? document.documentElement.outerHTML.slice(0, 150000) : '';
  const scripts = Array.from(document.querySelectorAll('script[src], script:not([src])'));
  const links = Array.from(document.querySelectorAll('link[href]'));
  const metas = Array.from(document.querySelectorAll('meta'));

  // Recursos de rede já carregados via Performance API
  const resourceEntries = (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function')
    ? performance.getEntriesByType('resource')
    : [];

  const scriptSrcs = scripts.map(s => s.getAttribute('src') || '').filter(Boolean);
  const linkHrefs = links.map(l => l.getAttribute('href') || '').filter(Boolean);
  const resourceUrls = resourceEntries.map(r => r.name || '');
  const allUrls = [...scriptSrcs, ...linkHrefs, ...resourceUrls];

  // ---------------------------------------------------------------------------
  // 1. METATAGS & GENERATORS
  // ---------------------------------------------------------------------------
  metas.forEach(m => {
    const name = (m.getAttribute('name') || m.getAttribute('property') || '').toLowerCase();
    const content = (m.getAttribute('content') || '').trim();

    if (name === 'generator' && content) {
      if (/wordpress/i.test(content)) {
        const v = (content.match(/wordpress\s*([\d.]+)/i) || [])[1];
        addTech('wordpress', 'WordPress', 'CMS', v, `meta generator: ${content}`);
      } else if (/next\.?js/i.test(content)) {
        const v = (content.match(/next\.?js\s*([\d.]+)/i) || [])[1];
        addTech('nextjs', 'Next.js', 'JavaScript frameworks', v, `meta generator: ${content}`);
      } else if (/shopify/i.test(content)) {
        addTech('shopify', 'Shopify', 'CMS', null, 'meta generator: Shopify');
      } else if (/wix/i.test(content)) {
        addTech('wix', 'Wix', 'CMS', null, 'meta generator: Wix');
      } else if (/webflow/i.test(content)) {
        addTech('webflow', 'Webflow', 'CMS', null, 'meta generator: Webflow');
      } else if (/drupal/i.test(content)) {
        const v = (content.match(/drupal\s*([\d.]+)/i) || [])[1];
        addTech('drupal', 'Drupal', 'CMS', v, `meta generator: ${content}`);
      } else if (/joomla/i.test(content)) {
        const v = (content.match(/joomla\s*([\d.]+)/i) || [])[1];
        addTech('joomla', 'Joomla', 'CMS', v, `meta generator: ${content}`);
      } else if (/gatsby/i.test(content)) {
        const v = (content.match(/gatsby\s*([\d.]+)/i) || [])[1];
        addTech('gatsby', 'Gatsby', 'Static site generators', v, `meta generator: ${content}`);
      } else if (/ghost/i.test(content)) {
        const v = (content.match(/ghost\s*([\d.]+)/i) || [])[1];
        addTech('ghost', 'Ghost', 'CMS', v, `meta generator: ${content}`);
      } else if (/vtex/i.test(content)) {
        addTech('vtex', 'VTEX', 'E-commerce', null, 'meta generator: VTEX');
      } else if (/astro/i.test(content)) {
        addTech('astro', 'Astro', 'Static site generators', null, 'meta generator: Astro');
      }
    }

    if (name.startsWith('og:')) {
      addTech('opengraph', 'Open Graph', 'Miscellaneous', null, 'Metatags Open Graph detectadas');
    }
    if (name.startsWith('twitter:')) {
      addTech('twittercards', 'Twitter Cards', 'Miscellaneous', null, 'Metatags Twitter Cards detectadas');
    }
  });

  // ---------------------------------------------------------------------------
  // 2. DOM & ESTRUTURA INLINE
  // ---------------------------------------------------------------------------
  // Next.js
  const nextDataScript = document.getElementById('__NEXT_DATA__');
  if (nextDataScript || document.getElementById('__next') || document.querySelector('script[src*="/_next/"]')) {
    let nextVersion = null;
    if (nextDataScript) {
      try {
        const parsed = JSON.parse(nextDataScript.textContent || '{}');
        if (parsed.buildId) {
          // Extrai se houver menção
        }
      } catch (_) { }
    }
    // Procura versão nos scripts de chunk
    const nextChunk = allUrls.find(u => u.includes('/_next/static/chunks/'));
    const verMatch = (html.match(/Next\.js\s*v?([\d.]+)/i) || []);
    if (verMatch[1]) nextVersion = verMatch[1];
    addTech('nextjs', 'Next.js', 'JavaScript frameworks', nextVersion, 'Elemento #__next ou scripts /_next/');
    addTech('nextjs-web', 'Next.js', 'Web frameworks', nextVersion, 'Framework SSR/SSG');
    addTech('nextjs-ssg', 'Next.js', 'Static site generators', nextVersion, 'Gerador de Páginas Estáticas');
    addTech('react', 'React', 'JavaScript frameworks', null, 'Base do ecossistema Next.js');
  }

  // React (DOM)
  if (document.querySelector('[data-reactroot], [data-reactid]') || document.querySelector('script[src*="react.production"]') || document.querySelector('script[src*="react-dom"]')) {
    addTech('react', 'React', 'JavaScript frameworks', null, 'Atributo [data-reactroot] ou script react');
  }

  // Vue.js / Nuxt.js
  if (document.getElementById('__nuxt') || document.querySelector('script[src*="/_nuxt/"]') || document.querySelector('[data-server-rendered="true"]')) {
    addTech('nuxtjs', 'Nuxt.js', 'JavaScript frameworks', null, 'Elemento #__nuxt ou rota /_nuxt/');
    addTech('vuejs', 'Vue.js', 'JavaScript frameworks', null, 'Ecossistema Nuxt.js');
  } else if (document.querySelector('[data-v-]') || document.querySelector('[data-vue-]') || document.querySelector('script[src*="vue.min.js"]') || document.querySelector('script[src*="vue.runtime"]')) {
    addTech('vuejs', 'Vue.js', 'JavaScript frameworks', null, 'Atributos [data-v-] no DOM');
  }

  // Angular
  const ngEl = document.querySelector('[ng-version]');
  if (ngEl) {
    const ngVer = ngEl.getAttribute('ng-version');
    addTech('angular', 'Angular', 'JavaScript frameworks', ngVer, `Atributo [ng-version="${ngVer}"]`);
  } else if (document.querySelector('[ng-app], [ng-controller]')) {
    addTech('angularjs', 'AngularJS', 'JavaScript frameworks', '1.x', 'Atributo [ng-app] legado');
  }

  // Preact
  if (document.querySelector('script[src*="preact"]') || html.includes('__preact')) {
    addTech('preact', 'Preact', 'JavaScript libraries', null, 'Script ou objeto preact');
  }

  // Svelte / SvelteKit
  if (document.querySelector('[class*="svelte-"]') || document.querySelector('script[src*="/_app/immutable/"]')) {
    addTech('svelte', 'Svelte', 'JavaScript frameworks', null, 'Classes .svelte-* no DOM');
  }

  // Astro
  if (document.querySelector('astro-island') || html.includes('astro-island') || document.querySelector('html[class*="astro-"]')) {
    addTech('astro', 'Astro', 'Static site generators', null, 'Componentes <astro-island>');
  }

  // Tailwind CSS
  const hasTailwindLink = linkHrefs.some(h => /tailwind/i.test(h));
  const hasTailwindClasses = document.querySelector('[class*="bg-opacity-"], [class*="tracking-tight"], [class*="space-y-"], [class*="grid-cols-"]');
  if (hasTailwindLink || hasTailwindClasses || html.includes('tailwindcss')) {
    addTech('tailwindcss', 'Tailwind CSS', 'UI frameworks', null, hasTailwindLink ? 'Link stylesheet Tailwind' : 'Classes utilitárias Tailwind');
  }

  // Bootstrap
  const hasBootstrapCss = linkHrefs.some(h => /bootstrap(\.min)?\.css/i.test(h));
  const hasBootstrapJs = scriptSrcs.some(s => /bootstrap(\.bundle|\.min)?\.js/i.test(s));
  const hasBootstrapClasses = document.querySelector('.container-fluid, .navbar-toggler, .col-md-6, .col-lg-4');
  if (hasBootstrapCss || hasBootstrapJs || (hasBootstrapClasses && !hasTailwindClasses)) {
    const bootUrl = (hasBootstrapCss ? linkHrefs.find(h => /bootstrap/i.test(h)) : (hasBootstrapJs ? scriptSrcs.find(s => /bootstrap/i.test(s)) : '')) || '';
    const verMatch = bootUrl.match(/bootstrap(?:@|\/|-v?)(\d+(?:\.\d+)*)/i);
    addTech('bootstrap', 'Bootstrap', 'UI frameworks', verMatch ? verMatch[1] : null, 'Classes ou CSS Bootstrap');
  }

  // Widgets DOM (Facebook SDK / WhatsApp)
  if (document.getElementById('fb-root') || document.querySelector('.fb-like, .fb-comments, .fb-page')) {
    addTech('facebook-widgets', 'Facebook Widgets', 'Widgets', null, 'Elemento #fb-root ou plugin social Facebook');
  }
  if (document.querySelector('a[href*="wa.me/"], a[href*="api.whatsapp.com"]')) {
    addTech('whatsapp-widget', 'WhatsApp', 'Widgets', null, 'Link direto WhatsApp (wa.me / api.whatsapp.com)');
  }

  // Priority Hints (Performance)
  if (document.querySelector('[fetchpriority]')) {
    addTech('priority-hints', 'Priority Hints', 'Performance', null, 'Atributo fetchpriority encontrado no DOM');
  }

  // Partytown (Performance)
  if (document.querySelector('script[type="text/partytown"]') || html.includes('partytown')) {
    addTech('partytown', 'Partytown', 'Performance', null, 'Script text/partytown');
  }

  // Speculation Rules (Performance)
  if (document.querySelector('script[type="speculationrules"]')) {
    addTech('speculation-rules', 'Speculation Rules', 'Performance', null, 'Script speculationrules (prerender/prefetch)');
  }

  // Page Builders & Editores (Comuns em artigos e landing pages)
  if (document.querySelector('.elementor, [data-elementor-type]') || html.includes('elementor-')) {
    const vMatch = (html.match(/elementor\/.*?ver=([\d.]+)/i) || [])[1];
    addTech('elementor', 'Elementor', 'Page builders', vMatch, 'Classes .elementor no DOM');
  }
  if (document.querySelector('[class*="wp-block-"], [class*="wp-container-"]')) {
    addTech('gutenberg', 'Gutenberg', 'Editor', null, 'Blocos nativos WordPress Gutenberg');
  }
  if (document.querySelector('.js_composer, .vc_row, .vc_column')) {
    addTech('wpbakery', 'WPBakery', 'Page builders', null, 'Classes .vc_row / js_composer');
  }
  if (document.querySelector('.et_pb_section, #et-boc')) {
    addTech('divi', 'Divi Builder', 'Page builders', null, 'Estrutura Divi Builder');
  }

  // E-commerce & Checkout específico de páginas de produto/carrinho
  if (document.querySelector('.woocommerce, .woocommerce-page, .wc-block-grid')) {
    addTech('woocommerce', 'WooCommerce', 'E-commerce', null, 'Classes .woocommerce no DOM');
  }
  if (document.querySelector('#disqus_thread')) {
    addTech('disqus', 'Disqus', 'Comments', null, 'Contêiner #disqus_thread');
  }

  // ---------------------------------------------------------------------------
  // 3. ANÁLISE DE SCRIPTS & RECURSOS DE REDE (URLS)
  // ---------------------------------------------------------------------------
  allUrls.forEach(rawUrl => {
    const url = rawUrl.toLowerCase();

    // Google Tag Manager
    if (url.includes('googletagmanager.com/gtm.js') || url.includes('gtm.js?id=')) {
      addTech('gtm', 'Google Tag Manager', 'Tag managers', null, 'googletagmanager.com/gtm.js');
    }

    // Google Analytics (GA4)
    if (url.includes('google-analytics.com/g/collect') || url.includes('/g/collect?') || (url.includes('googletagmanager.com/gtag/js') && url.includes('id=g-'))) {
      addTech('ga4', 'Google Analytics (GA4)', 'Analytics', 'GA4', 'google-analytics.com/g/collect');
    } else if (url.includes('google-analytics.com/analytics.js') || (url.includes('googletagmanager.com/gtag/js') && url.includes('id=ua-'))) {
      addTech('ua', 'Google Universal Analytics', 'Analytics', 'UA (Legado)', 'google-analytics.com/analytics.js');
    }

    // Facebook / Meta Pixel
    if (url.includes('connect.facebook.net') || url.includes('fbevents.js') || url.includes('facebook.com/tr')) {
      const verMatch = rawUrl.match(/fbevents.*?v=([\d.]+)/i) || (html.match(/fbevents.*?v=([\d.]+)/i) || []);
      addTech('fb-pixel', 'Facebook Pixel (Meta)', 'Advertising', verMatch[1] || null, 'connect.facebook.net/fbevents.js');
    }

    // Pinterest Conversion Tag & Ads
    if (url.includes('ct.pinterest.com') || url.includes('pintrk') || url.includes('pinit.js')) {
      addTech('pinterest-tag', 'Pinterest Conversion Tag', 'Analytics', null, 'ct.pinterest.com/v3/');
      addTech('pinterest-ads', 'Pinterest Ads', 'Advertising', null, 'Rede Pinterest Ads');
    }

    // Hotjar
    if (url.includes('static.hotjar.com') || url.includes('script.hotjar.com') || url.includes('hotjar-')) {
      addTech('hotjar', 'Hotjar', 'Analytics', null, 'static.hotjar.com');
    }

    // VWO (Visual Website Optimizer)
    if (url.includes('visualwebsiteoptimizer.com') || url.includes('dev.visualwebsiteoptimizer.com') || url.includes('vwo.com')) {
      addTech('vwo-analytics', 'VWO', 'Analytics', null, 'visualwebsiteoptimizer.com');
      addTech('vwo-ab', 'VWO', 'A/B testing', null, 'Plataforma A/B Testing VWO');
    }

    // Datadog (RUM)
    if (url.includes('datadoghq-browser-agent') || url.includes('datadoghq.com') || url.includes('datadog-rum')) {
      addTech('datadog-analytics', 'Datadog', 'Analytics', null, 'datadoghq-browser-agent');
      addTech('datadog-rum', 'Datadog', 'RUM', null, 'Monitoramento Real User (RUM)');
    }

    // Microsoft Clarity
    if (url.includes('clarity.ms/tag/') || url.includes('scripts.clarity.ms')) {
      addTech('clarity', 'Microsoft Clarity', 'Analytics', null, 'clarity.ms');
    }

    // Criteo
    if (url.includes('static.criteo.net') || url.includes('criteo.com/ld/ld.js') || url.includes('criteo.js')) {
      addTech('criteo-ads', 'Criteo', 'Advertising', null, 'static.criteo.net');
      addTech('criteo-retargeting', 'Criteo', 'Retargeting', null, 'Rede de Retargeting Criteo');
    }

    // RTB House
    if (url.includes('creativecdn.com') || url.includes('rtbhouse.com') || url.includes('rtbhouse.net')) {
      addTech('rtb-house', 'RTB House', 'Retargeting', null, 'creativecdn.com / rtbhouse');
    }

    // DoubleClick Floodlight, DFP/GAM & Google Ads
    if (url.includes('fls.doubleclick.net') || url.includes('fls-na.amazon-adsystem') || (url.includes('googleadservices.com/pagead/conversion'))) {
      addTech('floodlight', 'DoubleClick Floodlight', 'Advertising', null, 'fls.doubleclick.net');
    }
    if (url.includes('securepubads.g.doubleclick.net') || url.includes('googletagservices.com/tag/js/gpt.js')) {
      addTech('doubleclick-dfp', 'DoubleClick (Google Ad Manager)', 'Advertising', null, 'securepubads.g.doubleclick.net');
    }
    if (url.includes('googleads.g.doubleclick.net') || url.includes('googleadservices.com')) {
      addTech('google-ads', 'Google Ads', 'Advertising', null, 'googleads.g.doubleclick.net');
    }

    // Microsoft Advertising / Bing Ads (UET)
    if (url.includes('bat.bing.com')) {
      addTech('bing-ads', 'Microsoft Advertising (Bing Ads)', 'Advertising', null, 'bat.bing.com');
    }

    // Facebook SDK
    if (url.includes('connect.facebook.net') && url.includes('sdk.js')) {
      addTech('facebook-widgets', 'Facebook SDK', 'Widgets', null, 'connect.facebook.net/sdk.js');
    }

    // Fontes (Google Fonts, Adobe Fonts, Font Awesome)
    if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
      addTech('google-fonts', 'Google Fonts', 'Font scripts', null, 'fonts.googleapis.com');
    }
    if (url.includes('use.typekit.net') || url.includes('use.typekit.com')) {
      addTech('adobe-fonts', 'Adobe Fonts (Typekit)', 'Font scripts', null, 'use.typekit.net');
    }
    if (url.includes('fontawesome') || url.includes('use.fontawesome.com')) {
      addTech('font-awesome', 'Font Awesome', 'Font scripts', null, 'fontawesome');
    }

    // Security / Captcha Widgets
    if (url.includes('google.com/recaptcha') || url.includes('gstatic.com/recaptcha')) {
      addTech('recaptcha', 'reCAPTCHA', 'Security', null, 'google.com/recaptcha');
    }
    if (url.includes('hcaptcha.com')) {
      addTech('hcaptcha', 'hCaptcha', 'Security', null, 'hcaptcha.com');
    }

    // E-commerce CDNs / Plataformas
    if (url.includes('cdn.shopify.com')) {
      addTech('shopify', 'Shopify', 'E-commerce', null, 'cdn.shopify.com');
    }
    if (url.includes('vteximg.com.br') || url.includes('vtexassets.com')) {
      addTech('vtex', 'VTEX', 'E-commerce', null, 'vtexassets / vteximg');
    }
    if (url.includes('tiendanube.com') || url.includes('nuvemshop.com.br')) {
      addTech('nuvemshop', 'Nuvemshop', 'E-commerce', null, 'nuvemshop / tiendanube');
    }
    if (url.includes('awsli.com.br')) {
      addTech('loja-integrada', 'Loja Integrada', 'E-commerce', null, 'awsli.com.br');
    }
    if (url.includes('tray.com.br') || url.includes('traycorp.com.br')) {
      addTech('tray', 'Tray', 'E-commerce', null, 'tray.com.br');
    }
    if (url.includes('shoplineapp.com') || url.includes('myshopline.com')) {
      addTech('shopline', 'Shopline', 'E-commerce', null, 'shoplineapp.com');
    }

    // Google Cloud Storage / Assets
    if (url.includes('storage.googleapis.com') || url.includes('googleusercontent.com')) {
      addTech('google-cloud', 'Google Cloud', 'Hosting', null, 'googleapis / googleusercontent');
    }

    // LinkedIn Insight Tag
    if (url.includes('snap.licdn.com/li.lms-analytics')) {
      addTech('linkedin-tag', 'LinkedIn Insight Tag', 'Advertising', null, 'snap.licdn.com/li.lms-analytics');
    }

    // TikTok Pixel
    if (url.includes('analytics.tiktok.com')) {
      addTech('tiktok-pixel', 'TikTok Pixel', 'Advertising', null, 'analytics.tiktok.com');
    }

    // Akamai (CDN & Bot Manager)
    if (url.includes('akamai.net') || url.includes('akamaized.net') || url.includes('akamaihd.net') || url.includes('akam/')) {
      addTech('akamai-cdn', 'Akamai', 'CDN', null, 'akamaized.net');
      if (url.includes('akam/13/') || url.includes('akamai-bm') || document.cookie.includes('_abck')) {
        addTech('akamai-bot', 'Akamai Bot Manager', 'Security', null, 'Proteção Akamai Bot Manager (_abck)');
      }
    }

    // Cloudflare (CDN & Security)
    if (url.includes('cloudflare.com') || url.includes('cdnjs.cloudflare.com') || url.includes('/cdn-cgi/')) {
      addTech('cloudflare-cdn', 'Cloudflare', 'CDN', null, 'cdnjs / cdn-cgi');
      if (url.includes('challenges.cloudflare.com') || url.includes('turnstile')) {
        addTech('cloudflare-turnstile', 'Cloudflare Turnstile', 'Security', null, 'Captcha / Bot Turnstile');
      }
    }

    // Securiti (Security & Consent)
    if (url.includes('securiti.ai') || url.includes('securiti-cdn')) {
      addTech('securiti', 'Securiti', 'Security', null, 'Plataforma Securiti.ai');
    }

    // Fastly
    if (url.includes('fastly.net') || url.includes('fastlylb.net')) {
      addTech('fastly', 'Fastly', 'CDN', null, 'fastly.net');
    }

    // AWS CloudFront
    if (url.includes('cloudfront.net')) {
      addTech('cloudfront', 'AWS CloudFront', 'CDN', null, 'cloudfront.net');
    }

    // Vercel
    if (url.includes('vercel.app') || url.includes('vercel-insights') || url.includes('/_vercel/')) {
      addTech('vercel-cdn', 'Vercel', 'CDN', null, 'Infraestrutura Vercel');
    }

    // WordPress Assets
    if (url.includes('/wp-content/') || url.includes('/wp-includes/')) {
      addTech('wordpress', 'WordPress', 'CMS', null, 'Rotas /wp-content/ ou /wp-includes/');
    }

    // Shopify Assets
    if (url.includes('cdn.shopify.com')) {
      addTech('shopify', 'Shopify', 'CMS', null, 'cdn.shopify.com');
    }

    // VTEX Assets & OrderForm
    if (url.includes('vteximg.com.br') || url.includes('vtexassets.com') || url.includes('/api/checkout/pub/orderform')) {
      addTech('vtex', 'VTEX', 'E-commerce', null, 'vtexassets.com');
    }

    // Nuvemshop & Tiendanube
    if (url.includes('tiendanube.com') || url.includes('nuvemshop.com.br')) {
      addTech('nuvemshop', 'Nuvemshop', 'E-commerce', null, 'Plataforma Nuvemshop');
    }

    // Loja Integrada
    if (url.includes('awsli.com.br') || url.includes('lojaintegrada.com.br')) {
      addTech('lojaintegrada', 'Loja Integrada', 'E-commerce', null, 'Plataforma Loja Integrada');
    }

    // Pagamentos & Checkout (em páginas de conversão)
    if (url.includes('js.stripe.com')) {
      addTech('stripe', 'Stripe', 'Payment processors', null, 'js.stripe.com');
    }
    if (url.includes('paypal.com/sdk') || url.includes('paypalobjects.com')) {
      addTech('paypal', 'PayPal', 'Payment processors', null, 'paypal.com/sdk');
    }
    if (url.includes('mercadopago.com')) {
      addTech('mercadopago', 'Mercado Pago', 'Payment processors', null, 'mercadopago.com');
    }

    // CRM, Formulários & Marketing Automation (páginas de contato, artigos e leads)
    if (url.includes('hs-scripts.com') || url.includes('hubspot.com')) {
      addTech('hubspot', 'HubSpot', 'Marketing automation', null, 'hs-scripts.com');
    }
    if (url.includes('d335luupugsy2.cloudfront.net') || url.includes('rdstation.com.br')) {
      addTech('rdstation', 'RD Station', 'Marketing automation', null, 'rdstation.com.br');
    }
    if (url.includes('activecampaign.com') || url.includes('trackcmp.net')) {
      addTech('activecampaign', 'ActiveCampaign', 'Marketing automation', null, 'activecampaign.com');
    }
    if (url.includes('chimpstatic.com') || url.includes('mailchimp.com')) {
      addTech('mailchimp', 'Mailchimp', 'Marketing automation', null, 'mailchimp.com');
    }

    // Atendimento, Chat & Suporte
    if (url.includes('static.zdassets.com') || url.includes('zendesk.com')) {
      addTech('zendesk', 'Zendesk', 'Customer support', null, 'zendesk.com');
    }
    if (url.includes('widget.intercom.io')) {
      addTech('intercom', 'Intercom', 'Customer support', null, 'widget.intercom.io');
    }
    if (url.includes('jivosite.com') || url.includes('jivo.chat')) {
      addTech('jivochat', 'JivoChat', 'Live chat', null, 'jivosite.com');
    }
    if (url.includes('embed.tawk.to')) {
      addTech('tawkto', 'Tawk.to', 'Live chat', null, 'embed.tawk.to');
    }

    // Consent Management Platforms (CMP / Cookies)
    if (url.includes('cdn.cookielaw.org') || url.includes('onetrust.com')) {
      addTech('onetrust', 'OneTrust', 'Cookie compliance', null, 'cdn.cookielaw.org');
    }
    if (url.includes('consent.cookiebot.com')) {
      addTech('cookiebot', 'Cookiebot', 'Cookie compliance', null, 'consent.cookiebot.com');
    }
    if (url.includes('iubenda.com')) {
      addTech('iubenda', 'Iubenda', 'Cookie compliance', null, 'iubenda.com');
    }
    if (url.includes('usercentrics.eu')) {
      addTech('usercentrics', 'Usercentrics', 'Cookie compliance', null, 'usercentrics.eu');
    }

    // core-js
    if (url.includes('core-js') || html.includes('core-js')) {
      const vMatch = rawUrl.match(/core-js[@\/]([\d.]+)/i) || (html.match(/core-js[@\/]([\d.]+)/i) || []);
      addTech('core-js', 'core-js', 'JavaScript libraries', vMatch[1] || null, 'Biblioteca core-js polyfill');
    }

    // jQuery
    if (url.includes('jquery') && (url.endsWith('.js') || url.includes('.js?'))) {
      const vMatch = rawUrl.match(/jquery[.-](\d+(?:\.\d+)*)/i) || [];
      addTech('jquery', 'jQuery', 'JavaScript libraries', vMatch[1] || null, 'Script jQuery');
    }
  });

  // ---------------------------------------------------------------------------
  // 4. PROTOCOLO HTTP/3 & WEB SERVERS / HOSTING (HEADERS HTTP)
  // ---------------------------------------------------------------------------
  const srv = String(networkHeaders?.server || '');
  const srvLower = srv.toLowerCase();
  const xpb = String(networkHeaders?.xPoweredBy || '');
  const via = String(networkHeaders?.via || '').toLowerCase();

  if (srvLower.includes('apache')) {
    const v = (srv.match(/apache\/(\d+(?:\.\d+)*)/i) || [])[1];
    addTech('apache', 'Apache HTTP Server', 'Web servers', v, `Header Server: ${srv}`);
  } else if (srvLower.includes('nginx')) {
    const v = (srv.match(/nginx\/(\d+(?:\.\d+)*)/i) || [])[1];
    addTech('nginx', 'Nginx', 'Web servers', v, `Header Server: ${srv}`);
  } else if (srvLower.includes('litespeed')) {
    addTech('litespeed', 'LiteSpeed', 'Web servers', null, `Header Server: ${srv}`);
  } else if (srvLower.includes('microsoft-iis')) {
    const v = (srv.match(/microsoft-iis\/(\d+(?:\.\d+)*)/i) || [])[1];
    addTech('iis', 'Microsoft IIS', 'Web servers', v, `Header Server: ${srv}`);
  } else if (srvLower.includes('cloudflare') || networkHeaders?.cfRay) {
    addTech('cloudflare-cdn', 'Cloudflare', 'CDN', null, networkHeaders?.cfRay ? `Header CF-Ray` : `Header Server: ${srv}`);
  } else if (srvLower.includes('vercel') || networkHeaders?.xVercelId) {
    addTech('vercel', 'Vercel', 'Hosting', null, 'Header Server/x-vercel-id');
  } else if (srvLower.includes('netlify') || networkHeaders?.xNfRequestId) {
    addTech('netlify', 'Netlify', 'Hosting', null, 'Header Server/x-nf-request-id');
  }

  if (via.includes('google') || networkHeaders?.xCloudTrace || srvLower === 'gws' || srvLower.includes('google frontend')) {
    addTech('google-cloud', 'Google Cloud', 'Hosting', null, via.includes('google') ? `Header Via: ${networkHeaders.via}` : 'Google Cloud / GFE');
  }

  if (/php/i.test(xpb)) {
    const v = (xpb.match(/php\/(\d+(?:\.\d+)*)/i) || [])[1];
    addTech('php', 'PHP', 'Web frameworks', v, `Header X-Powered-By: ${xpb}`);
  } else if (/asp\.net/i.test(xpb)) {
    addTech('aspnet', 'ASP.NET', 'Web frameworks', null, `Header X-Powered-By: ${xpb}`);
  }
  if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    const navEntries = performance.getEntriesByType('navigation');
    if (navEntries.length > 0) {
      const proto = (navEntries[0].nextHopProtocol || '').toLowerCase();
      if (proto.includes('h3') || proto.includes('quic')) {
        addTech('http3', 'HTTP/3', 'Miscellaneous', proto, `Protocolo de navegação: ${proto}`);
      } else if (proto.includes('h2')) {
        addTech('http2', 'HTTP/2', 'Miscellaneous', 'h2', 'Protocolo de navegação: h2');
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5. CONSOLIDAÇÃO & CATEGORIZAÇÃO PARA RELATÓRIOS DE INTELIGÊNCIA
  // ---------------------------------------------------------------------------
  const items = Array.from(detected.values());

  // Agrupamento por Categoria
  const categories = {};
  items.forEach(item => {
    if (!categories[item.category]) {
      categories[item.category] = [];
    }
    categories[item.category].push(item);
  });

  // Destaques de inteligência para colunas planas (Pivot Tables / Resumo Mestre)
  const cmsItems = items.filter(i => ['CMS', 'E-commerce'].includes(i.category));
  const frameworkItems = items.filter(i => ['JavaScript frameworks', 'Web frameworks'].includes(i.category));
  const cdnItems = items.filter(i => i.category === 'CDN');
  const tagManagerItems = items.filter(i => i.category === 'Tag managers');
  const analyticsItems = items.filter(i => ['Analytics', 'RUM'].includes(i.category));
  const adsItems = items.filter(i => ['Advertising', 'Retargeting'].includes(i.category));
  const uiItems = items.filter(i => i.category === 'UI frameworks');

  const summary = {
    totalCount: items.length,
    cms: cmsItems.map(i => i.name + (i.version ? ` (${i.version})` : '')).join(' | ') || 'Nenhum detectado',
    primaryCms: cmsItems.length > 0 ? cmsItems[0].name : 'Custom / Outro',
    framework: frameworkItems.map(i => i.name + (i.version ? ` (${i.version})` : '')).join(' | ') || 'Vanilla / Outro',
    primaryFramework: frameworkItems.length > 0 ? frameworkItems[0].name : 'Vanilla / Custom',
    cdn: cdnItems.map(i => i.name).join(' | ') || 'Direto / Não identificado',
    primaryCdn: cdnItems.length > 0 ? cdnItems[0].name : 'Direto',
    tagManager: tagManagerItems.map(i => i.name).join(' | ') || 'Nenhum',
    analytics: analyticsItems.map(i => i.name).join(' | ') || 'Nenhum',
    advertising: adsItems.map(i => i.name).join(' | ') || 'Nenhum',
    uiCss: uiItems.map(i => i.name).join(' | ') || 'CSS Próprio',
    allList: items.map(i => i.name + (i.version ? ` ${i.version}` : '')).join(', ')
  };

  return {
    items,
    categories,
    summary,
    totalCount: items.length
  };
}

// ---------------------------------------------------------------------------
// RENDERIZAÇÃO VISUAL PARA A ABA DO MODAL
// ---------------------------------------------------------------------------
export function renderTechHtml(analysis, lang = 'pt-BR') {
  const isEn = lang === 'en';
  if (!analysis || !analysis.items || analysis.items.length === 0) {
    return `
      <div class="audit-card">
        <div class="audit-card-title">
          <span>${isEn ? 'Embedded Technologies (Stack Detector)' : 'Tecnologias Embarcadas (Stack Detector)'}</span>
          <span class="audit-counter counter-neutral">${isEn ? '0 Detected' : '0 Detectadas'}</span>
        </div>
        <div class="audit-card-value" style="padding:16px; text-align:center; color:var(--text-muted); font-size:14px;">
          ${isEn ? 'No standard technology (CMS, Framework, Pixel, or CDN) detected on this page.' : 'Nenhuma tecnologia padrão (CMS, Framework, Pixel ou CDN) identificada nesta página.'}
        </div>
      </div>
    `;
  }

  const { items, categories, summary } = analysis;

  // Header com Cards de Inteligência (Stack Resumida)
  const headerHtml = `
    <div class="audit-grid" style="margin-bottom:16px;">
      <div class="audit-card" style="grid-column: 1 / -1;">
        <div class="audit-card-title">
          <span>${isEn ? 'Technology Stack &amp; Platform Intelligence' : 'Stack Tecnológica &amp; Inteligência de Plataforma'}</span>
          <span class="audit-counter counter-good">${summary.totalCount} ${isEn ? 'Technologies Detected' : 'Tecnologias Detectadas'}</span>
        </div>
        <div class="audit-card-value">
          <div style="font-size:14px; line-height:1.5; color:var(--text-main); margin-bottom:8px;">
            ${isEn
              ? 'Automated Wappalyzer-style audit executed across <strong>every visited page</strong> (Home, Articles, Products, Categories, and Landing Pages), helping correlate findings with the underlying tech stack.'
              : 'Auditoria automatizada inspirada no Wappalyzer executada em <strong>todas as páginas visitadas</strong> (Home, Artigos, Produtos, Categorias e Landing Pages), permitindo cruzar os erros encontrados com o ecossistema tecnológico.'}
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:8px; font-size:14px;">
            <div style="padding:4px 8px; background:rgba(255,255,255,0.06); border-radius:4px; border:1px solid rgba(255,255,255,0.1);">
              <strong>CMS / E-comm:</strong> <span style="color:var(--accent);">${escapeHtml(isEn && summary.primaryCms === 'Custom / Outro' ? 'Custom / Other' : summary.primaryCms)}</span>
            </div>
            <div style="padding:4px 8px; background:rgba(255,255,255,0.06); border-radius:4px; border:1px solid rgba(255,255,255,0.1);">
              <strong>Framework:</strong> <span style="color:var(--accent);">${escapeHtml(summary.primaryFramework)}</span>
            </div>
            <div style="padding:4px 8px; background:rgba(255,255,255,0.06); border-radius:4px; border:1px solid rgba(255,255,255,0.1);">
              <strong>CDN / Edge:</strong> <span style="color:var(--accent);">${escapeHtml(isEn && summary.primaryCdn === 'Direto' ? 'Direct' : summary.primaryCdn)}</span>
            </div>
            <div style="padding:4px 8px; background:rgba(255,255,255,0.06); border-radius:4px; border:1px solid rgba(255,255,255,0.1);">
              <strong>Tag Manager:</strong> <span style="color:var(--accent);">${escapeHtml(isEn && summary.tagManager === 'Nenhum' ? 'None' : summary.tagManager)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  // Renderização dos blocos por Categoria
  const categoryOrder = [
    'CMS',
    'E-commerce',
    'Web servers',
    'Hosting',
    'JavaScript frameworks',
    'Web frameworks',
    'Static site generators',
    'Page builders',
    'Editor',
    'Analytics',
    'RUM',
    'Tag managers',
    'Advertising',
    'Retargeting',
    'Payment processors',
    'Marketing automation',
    'Customer support',
    'Live chat',
    'Widgets',
    'Comments',
    'Cookie compliance',
    'A/B testing',
    'Security',
    'CDN',
    'UI frameworks',
    'Font scripts',
    'Performance',
    'JavaScript libraries',
    'Miscellaneous'
  ];

  const presentCategories = Object.keys(categories).sort((a, b) => {
    const idxA = categoryOrder.indexOf(a);
    const idxB = categoryOrder.indexOf(b);
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });

  const cardsHtml = presentCategories.map(cat => {
    const catItems = categories[cat];
    return `
      <div class="audit-card">
        <div class="audit-card-title">
          <span>${escapeHtml(cat)}</span>
          <span class="audit-counter counter-neutral">${catItems.length} item(ns)</span>
        </div>
        <div class="audit-card-value">
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${catItems.map(item => `
              <div style="display:flex; align-items:center; justify-content:space-between; padding:6px 10px; background:var(--chip-bg); border:1px solid var(--border); border-radius:6px;">
                <div>
                  <span style="font-weight:700; color:var(--text-main); font-size:14px;">${escapeHtml(item.name)}</span>
                  ${item.version ? `<span style="font-size:14px; font-weight:800; padding:2px 8px; margin-left:6px; background:#0369a1; color:#ffffff; border-radius:4px; letter-spacing:0.3px;">v${escapeHtml(item.version)}</span>` : ''}
                  <div style="font-size:14px; color:var(--text-muted); margin-top:2px;">
                    ${escapeHtml(item.evidence)}
                  </div>
                </div>
                <span style="font-size:14px; color:var(--text-muted); padding:2px 6px; background:var(--chip); border:1px solid var(--border); border-radius:4px;">
                  ${escapeHtml(item.category)}
                </span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }).join('');

  return `
    ${headerHtml}
    <div class="audit-grid">
      ${cardsHtml}
    </div>
  `;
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
