// SEO Subtitles v2.5.1 - Tags, Analytics & LGPD Consent Auditor Module
// Monitors GTM, GA4, Meta Pixel, TikTok, Ads, Merchant Center, Shopify and audits LGPD/GDPR prior consent & Google Consent Mode v2.

// Deep DOM query helper to pierce shadow roots
export function deepQuerySelectorAll(selector, root = document) {
  const results = [];
  function walk(node) {
    if (!node) return;
    if (node.id === 'seo-subtitles-root' || (node.classList && node.classList.contains('seo-hud-host'))) return;
    if (node.matches && node.matches(selector)) results.push(node);
    if (node.shadowRoot) walk(node.shadowRoot);
    let child = node.firstElementChild;
    while (child) {
      walk(child);
      child = child.nextElementSibling;
    }
  }
  if (root.nodeType === 9) walk(root.documentElement);
  else walk(root);
  return results;
}

// Decode Google Consent Status (gcs)
export function decodeGcs(gcs) {
  if (!gcs) return { label: 'Sem Consent Mode', status: 'missing', detail: 'Parâmetro gcs ausente (Consent Mode desativado)' };
  if (gcs === 'G100') return { label: 'G100 (Ambos Negados)', status: 'good', detail: 'Analytics e Ads Negados (Ping Anônimo Conforme)' };
  if (gcs === 'G111') return { label: 'G111 (Ambos Aceitos)', status: 'granted', detail: 'Analytics e Ads Permitidos (Granted)' };
  if (gcs === 'G110') return { label: 'G110 (Apenas Ads)', status: 'partial', detail: 'Ads Permitido / Analytics Negado' };
  if (gcs === 'G101') return { label: 'G101 (Apenas Analytics)', status: 'partial', detail: 'Analytics Permitido / Ads Negado' };
  return { label: gcs, status: 'unknown', detail: `Código gcs: ${gcs}` };
}

// Google Consent Mode v2 Details (gcd) Decoder
export function decodeGcd(gcd) {
  if (!gcd) return null;
  // gcd string format example: 13t3t3t3t5l1 or 13r3r3r3r5 or 11p1p1p1p5
  const letters = (gcd.match(/[a-z]/gi) || []).map(l => l.toLowerCase());
  const categories = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
  const signals = {};

  const CODE_MAP = {
    'p': { label: 'Negado por Padrão', status: 'denied_default', compliant: true, desc: 'Denied by default (Opt-in estrito)' },
    'q': { label: 'Rejeitado pelo Usuário', status: 'denied_updated', compliant: true, desc: 'Denied updated (Usuário recusou)' },
    't': { label: 'Aceito por Padrão (Forçado)', status: 'granted_default', compliant: false, desc: 'Granted by default (Consentimento presumido)' },
    'r': { label: 'Aceito pelo Usuário (Update)', status: 'granted_updated', compliant: true, desc: 'Granted updated (Consentimento legítimo pós-clique)' },
    'm': { label: 'Negado', status: 'denied_default', compliant: true, desc: 'Denied' },
    'n': { label: 'Rejeitado após Padrão Aceito', status: 'denied_updated', compliant: false, desc: 'Denied after default granted' },
    'u': { label: 'Rejeitado após Padrão Aceito', status: 'denied_updated', compliant: false, desc: 'Denied after default granted' },
    'v': { label: 'Aceito por Padrão e Confirmado', status: 'granted_updated', compliant: false, desc: 'Granted by default & confirmed' },
    'l': { label: 'Não Definido', status: 'unset', compliant: null, desc: 'Unspecified' }
  };

  let hasGrantedByDefault = false;
  let hasGrantedByUser = false;
  let hasDeniedByDefault = false;

  categories.forEach((cat, idx) => {
    const letter = letters[idx] || 'l';
    const info = CODE_MAP[letter] || { label: letter, status: 'unknown', compliant: null, desc: letter };
    signals[cat] = { code: letter, ...info };
    if (letter === 't' || letter === 'v') hasGrantedByDefault = true;
    if (letter === 'r') hasGrantedByUser = true;
    if (letter === 'p' || letter === 'q') hasDeniedByDefault = true;
  });

  let verdict = 'Consent Mode v2 Válido';
  let isSuspicious = false;
  if (hasGrantedByDefault) {
    verdict = 'Falso Consentimento (Granted by Default)';
    isSuspicious = true;
  } else if (hasGrantedByUser) {
    verdict = 'Consentimento Legítimo (Granted após ação do usuário)';
  } else if (hasDeniedByDefault) {
    verdict = 'Modo Seguro (Denied por padrão)';
  } else if (Object.values(signals).every(s => s.code === 'l')) {
    verdict = 'Não Configurado (Unspecified - Consent Mode Ausente)';
  }

  return {
    raw: gcd,
    signals,
    hasGrantedByDefault,
    hasGrantedByUser,
    hasDeniedByDefault,
    verdict,
    isSuspicious
  };
}

// Universal Visual Button Probe: Detects active Accept/Reject/Manage consent buttons
export function detectVisibleConsentButtons() {
  const buttons = Array.from(document.querySelectorAll('button, a[role="button"], input[type="button"], div[role="button"], a.btn, button.btn'));
  
  const acceptKeywords = [
    'aceitar todos', 'aceitar tudo', 'aceitar cookies', 'permitir todos', 'permitir cookies',
    'accept all', 'allow all', 'accept all cookies', 'allow all cookies',
    'aceitar', 'concordar'
  ];
  const secondaryKeywords = [
    'rejeitar todos', 'rejeitar tudo', 'rejeitar cookies', 'recusar todos', 'recusar cookies',
    'reject all', 'deny all', 'decline all', 'reject cookies',
    'gerenciar preferências', 'gerenciar cookies', 'editar preferências', 'configurações de cookies', 'cookie preferences', 'gerenciar'
  ];

  let foundAccept = false;
  let foundSecondary = false;
  let sampleButtonText = null;

  for (const btn of buttons) {
    const text = (btn.textContent || btn.value || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!text || text.length > 45) continue;

    // Check if element is physically visible on screen
    const rect = btn.getBoundingClientRect();
    const style = window.getComputedStyle(btn);
    const isVisible = style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0' && (rect.width > 12 && rect.height > 12);
    if (!isVisible) continue;

    if (acceptKeywords.some(k => text === k || (k.includes(' ') && text.includes(k)))) {
      foundAccept = true;
      sampleButtonText = (btn.textContent || '').trim();
    }
    if (secondaryKeywords.some(k => text === k || (k.includes(' ') && text.includes(k)))) {
      foundSecondary = true;
    }
  }

  // Also check inside open shadow roots (excluding our own extension host and hidden/0x0 elements)
  if (!foundAccept) {
    const customElements = document.querySelectorAll('*');
    for (const el of customElements) {
      if (!el.shadowRoot) continue;
      const elId = typeof el.id === 'string' ? el.id : (el.getAttribute?.('id') || '');
      if (elId && (elId.includes('seo-subtitles') || elId.includes('maciota'))) continue;
      const shadowButtons = Array.from(el.shadowRoot.querySelectorAll('button, a, div[role="button"]'));
      for (const btn of shadowButtons) {
        const text = (btn.textContent || '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (!text || text.length > 45) continue;
        const rect = btn.getBoundingClientRect();
        const style = window.getComputedStyle(btn);
        const isBtnVisible = style.display !== 'none' && style.visibility !== 'hidden' && parseFloat(style.opacity || '1') > 0 && rect.width > 12 && rect.height > 12;
        if (!isBtnVisible) continue;
        if (acceptKeywords.some(k => text === k || (k.includes(' ') && text.includes(k)))) {
          foundAccept = true;
          sampleButtonText = (btn.textContent || '').trim();
          break;
        }
      }
      if (foundAccept) break;
    }
  }

  // Valid consent banner if accept button is visible alongside reject/manage, or page mentions cookies/privacidade
  const bodyText = (document.body ? document.body.innerText || '' : '').toLowerCase();
  const hasCookieContext = bodyText.includes('cookie') || bodyText.includes('privacidade') || bodyText.includes('consent');
  const isBannerVisible = Boolean(foundAccept && (foundSecondary || hasCookieContext));

  return {
    isBannerVisible,
    sampleButtonText
  };
}

function isBannerElementVisible(el, minW = 160, minH = 70) {
  if (!el) return false;
  try {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') <= 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width >= minW && rect.height >= minH;
  } catch (_) {
    return false;
  }
}

function getCookieValue(rawCookies, name) {
  if (!rawCookies) return null;
  const parts = rawCookies.split(';');
  const prefix = name + '=';
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i].trim();
    if (item.startsWith(prefix)) {
      const raw = item.slice(prefix.length);
      try {
        return decodeURIComponent(raw);
      } catch (_) {
        return raw;
      }
    }
  }
  return null;
}

// Robust CMP and Consent Status Detector (Piercing Shadow DOM & Checking Stored Consent)
export function detectCmpStatus() {
  let cmpName = null;
  let isVisible = false;
  let hasStoredConsent = false;
  const rawCookies = document.cookie || '';

  // 1. AdOpt (goadopt.io — e.g. OLX)
  const adoptAcceptBtn = document.getElementById('adopt-accept-all-button');
  const adoptDom = document.querySelector('adopt-controller, #adopt-banner, .adopt-banner, [id*="adopt"], [class*="adopt"], adopt-website, adopt-tag, iframe[src*="goadopt.io"]');
  const hasAdoptScript = Boolean(document.querySelector('script[src*="goadopt.io"], script[src*="adopt"]') || (typeof window !== 'undefined' && (window.AdOpt || window.__adopt || window.adopt)));

  if (adoptAcceptBtn || adoptDom || hasAdoptScript) {
    cmpName = 'AdOpt (LGPD)';

    if (/_?adopt_?consent|adopt_id|goadopt|olx_analytics_consent=granted|olx_marketing_consent=granted/i.test(rawCookies)) {
      hasStoredConsent = true;
    }
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (/adopt/i.test(k)) {
          const val = String(localStorage.getItem(k) || '');
          if (val && val !== 'null' && val !== 'undefined' && !val.includes('"accepted":false')) {
            if (/consent|pref|accept|disclaimer|visitor|status|id/i.test(k) || val.includes('consent')) {
              hasStoredConsent = true;
              break;
            }
          }
        }
      }
    } catch (_) {}

    if (adoptAcceptBtn && isBannerElementVisible(adoptAcceptBtn, 12, 12)) {
      isVisible = true;
    } else if (adoptDom) {
      if (adoptDom.shadowRoot) {
        const candidates = adoptDom.shadowRoot.querySelectorAll('.adopt-banner, .adopt-card, [class*="banner"], [class*="modal"], [class*="disclaimer"], div, section');
        for (const el of candidates) {
          if (isBannerElementVisible(el, 160, 70)) {
            isVisible = true;
            break;
          }
        }
      } else if (isBannerElementVisible(adoptDom, 160, 70)) {
        isVisible = true;
      }
    }

    if (!isVisible && !hasStoredConsent) {
      try {
        const candidates = document.querySelectorAll('div, section, aside, dialog');
        for (const el of candidates) {
          if (el.innerText && (el.innerText.includes('Controle sua privacidade') || (el.innerText.includes('AdOpt') && el.innerText.includes('cookies')))) {
            if (isBannerElementVisible(el, 160, 70)) {
              isVisible = true;
              break;
            }
          }
        }
      } catch (_) {}
    }

    if (!isVisible && !hasStoredConsent && /adopt/i.test(rawCookies)) {
      hasStoredConsent = true;
    }
  }

  // 2. OneTrust (OptanonAlertBoxClosed / lastConsentTs)
  if (!cmpName) {
    const otBanner = document.querySelector('#onetrust-banner-sdk');
    const otSdk = otBanner || document.querySelector('#onetrust-consent-sdk') || (rawCookies.includes('OptanonConsent=') ? document.body : null);
    if (otSdk) {
      cmpName = 'OneTrust';
      if (otBanner && isBannerElementVisible(otBanner, 160, 40)) {
        isVisible = true;
      }
      const optanonVal = getCookieValue(rawCookies, 'OptanonConsent') || '';
      if (rawCookies.includes('OptanonAlertBoxClosed=') || optanonVal.includes('lastConsentTs=')) {
        hasStoredConsent = true;
      }
    }
  }

  // 3. Usercentrics (#usercentrics-cmp-ui Shadow DOM, ignoring 64x64 .privacyButton / .fingerprint)
  if (!cmpName) {
    const uc = document.querySelector('#usercentrics-cmp-ui, #usercentrics-root, div[data-testid="uc-default-wall"]');
    if (uc) {
      cmpName = 'Usercentrics';
      const root = uc.shadowRoot || uc;
      const wall = root.querySelector('.cmp-wrapper, div[data-testid="uc-default-wall"], [class*="cmp "], .main-wrapper');
      if (wall && isBannerElementVisible(wall, 160, 70)) {
        isVisible = true;
      }
      if (rawCookies.includes('uc_user_interaction') || rawCookies.includes('uc_settings')) {
        hasStoredConsent = true;
      }
      if (!hasStoredConsent && typeof window !== 'undefined' && Array.isArray(window.dataLayer)) {
        for (let i = window.dataLayer.length - 1; i >= 0; i--) {
          const item = window.dataLayer[i];
          if (item && item.event === 'consent_status' && (item.type === 'EXPLICIT' || item.action === 'onAcceptAllServices')) {
            hasStoredConsent = true;
            break;
          }
        }
      }
    }
  }

  // 4. Cookiebot (ignoring floating #CookiebotWidget icon)
  if (!cmpName) {
    const cbDialog = document.querySelector('#CybotCookiebotDialog');
    const cbCookie = getCookieValue(rawCookies, 'CookieConsent');
    if (cbDialog || cbCookie) {
      cmpName = 'Cookiebot';
      if (cbDialog && isBannerElementVisible(cbDialog, 160, 70)) {
        isVisible = true;
      }
      if (cbCookie && (cbCookie.includes('explicit') || cbCookie.includes('necessary:true'))) {
        hasStoredConsent = true;
      }
    }
  }

  // 5. Ketch CMP (_swb_consent_ Base64 interactive flag)
  if (!cmpName) {
    let swbRaw = getCookieValue(rawCookies, '_swb_consent_');
    if (!swbRaw) {
      try { swbRaw = localStorage.getItem('_swb_consent_'); } catch (_) {}
    }
    if (swbRaw || rawCookies.includes('_ketch_consent_v1_')) {
      cmpName = 'Ketch CMP';
      if (swbRaw) {
        try {
          const decoded = JSON.parse(atob(swbRaw));
          if (decoded && decoded.interactive === true) {
            hasStoredConsent = true;
          }
        } catch (_) {}
      }
    }
  }

  // 6. Shopify Customer Privacy Native (_shopify_cmp: 3.amp = pending, 3PAM. = granted)
  if (!cmpName) {
    const shopifyCmp = getCookieValue(rawCookies, '_shopify_cmp');
    const shopifyBanner = document.querySelector('#shopify-pc__banner, .shopify-pc__banner__dialog');
    if (shopifyCmp || shopifyBanner) {
      cmpName = 'Shopify Customer Privacy (Nativo)';
      if (shopifyBanner && isBannerElementVisible(shopifyBanner, 160, 50)) {
        isVisible = true;
      }
      if (shopifyCmp) {
        const prefix = shopifyCmp.split('.')[0] || '';
        if (/[PAM]/i.test(prefix)) {
          hasStoredConsent = true;
        }
      }
    }
  }

  // 7. Wix Native Consent Policy (temp: true = pending, !temp && ts = confirmed)
  if (!cmpName) {
    const wixPolicy = getCookieValue(rawCookies, 'consent-policy');
    if (wixPolicy && (rawCookies.includes('_wixCIDX') || rawCookies.includes('_wix_browser_sess') || wixPolicy.includes('"ess"'))) {
      cmpName = 'Wix Consent Policy (Nativo)';
      try {
        const parsed = JSON.parse(wixPolicy);
        if (parsed && !parsed.temp && parsed.ts) {
          hasStoredConsent = true;
        }
      } catch (_) {}
    }
  }

  // 8. TrustArc / Squarespace (notice_behavior alone is NOT consent; cmapi_cookie_privacy / notice_gdpr_prefs IS)
  if (!cmpName) {
    const trusteBtn = document.querySelector('#truste-consent-button');
    const trusteEl = document.querySelector('#truste-consent-track, .truste_box_overlay, #truste-banner, script[src*="truste.com"], script[src*="trustarc.com"]') ||
                     (typeof window !== 'undefined' && (window.truste || window.TrustArc)) ||
                     (rawCookies.includes('notice_behavior=') || rawCookies.includes('cmapi_cookie_privacy='));
    if (trusteBtn || trusteEl) {
      cmpName = 'TrustArc (TrustE)';
      const banner = document.querySelector('#truste-consent-track, .truste_box_overlay, #truste-banner');
      if ((banner && isBannerElementVisible(banner, 160, 50)) || (trusteBtn && isBannerElementVisible(trusteBtn, 12, 12))) {
        isVisible = true;
      }
      if (
        rawCookies.includes('cmapi_cookie_privacy=permit') ||
        rawCookies.includes('notice_gdpr_prefs=') ||
        rawCookies.includes('notice_preferences=')
      ) {
        hasStoredConsent = true;
      } else {
        try {
          if (localStorage.getItem('truste.eu.cookie.cmapi_cookie_privacy') || localStorage.getItem('truste.eu.cookie.notice_gdpr_prefs')) {
            hasStoredConsent = true;
          }
        } catch (_) {}
      }
    }
  }

  // 9. Iubenda
  if (!cmpName) {
    const iub = document.querySelector('#iubenda-cs-banner, .iubenda-cs-banner');
    if (iub) {
      cmpName = 'Iubenda';
      if (isBannerElementVisible(iub, 160, 50)) isVisible = true;
      if (/_iub_cs-[0-9]+/.test(rawCookies)) hasStoredConsent = true;
    }
  }

  // 10. Complianz
  if (!cmpName) {
    const cmplz = document.querySelector('.cmplz-cookiebanner, #cmplz-cookiebanner');
    if (cmplz) {
      cmpName = 'Complianz';
      if (isBannerElementVisible(cmplz, 160, 50)) isVisible = true;
      if (rawCookies.includes('cmplz_consent_status=')) hasStoredConsent = true;
    }
  }

  // 11. Didomi
  if (!cmpName) {
    const didomi = document.querySelector('#didomi-host, #didomi-notice');
    if (didomi) {
      cmpName = 'Didomi';
      if (isBannerElementVisible(didomi, 160, 50)) isVisible = true;
      if (rawCookies.includes('didomi_token')) hasStoredConsent = true;
    }
  }

  // 12. CookieYes
  if (!cmpName) {
    const cy = document.querySelector('.cky-consent-container, #cky-consent-banner');
    if (cy) {
      cmpName = 'CookieYes';
      if (isBannerElementVisible(cy, 160, 50)) isVisible = true;
      if (rawCookies.includes('cookieyes-consent')) hasStoredConsent = true;
    }
  }

  // 13. Axeptio
  if (!cmpName) {
    const ax = document.querySelector('#axeptio_overlay, .axeptio_mount');
    if (ax) {
      cmpName = 'Axeptio';
      if (isBannerElementVisible(ax, 160, 50)) isVisible = true;
      if (rawCookies.includes('axeptio_authorized_vendors')) hasStoredConsent = true;
    }
  }

  // 14. WordPress WP Consent API (wp_consent_*)
  if (!cmpName && rawCookies.includes('wp_consent_')) {
    cmpName = 'WP Consent API (WordPress)';
    if (/wp_consent_(statistics|marketing|preferences)=(allow|deny)/.test(rawCookies)) {
      hasStoredConsent = true;
    }
  }

  // 15. Nuvemshop Native (cookie_consent=1 + tn_track)
  if (!cmpName && (rawCookies.includes('tn_track=') || rawCookies.includes('cookie_consent='))) {
    cmpName = 'Nuvemshop CMP (Nativo)';
    if (/cookie_consent=(1|true)/.test(rawCookies)) {
      hasStoredConsent = true;
    }
  }

  // 16. Cookie Banner wpcb (BigCommerce / WP: wpcb=dismiss)
  if (!cmpName && rawCookies.includes('wpcb=')) {
    cmpName = 'Cookie Banner (wpcb)';
    if (/wpcb=(dismiss|accept|1|true)/i.test(rawCookies)) {
      hasStoredConsent = true;
    }
  }

  // 17. VTEX IO / Custom CMP via localStorage['cookies_category'] or dataLayer cookies_consent
  if (!cmpName) {
    let cookiesCat = null;
    try { cookiesCat = localStorage.getItem('cookies_category'); } catch (_) {}
    const hasDlCookiesConsent = typeof window !== 'undefined' && Array.isArray(window.dataLayer) &&
      window.dataLayer.some(e => e && e.eventCategory === 'cookies_consent');
    if (cookiesCat || hasDlCookiesConsent) {
      cmpName = 'CMP Custom (cookies_category)';
      if ((cookiesCat && cookiesCat.length > 2) || hasDlCookiesConsent) {
        hasStoredConsent = true;
      }
    }
  }

  // 18. Dell VCR (Visitor Consent & Rights / Dell Privacy Engine)
  if (!cmpName) {
    const isDellVcr = Boolean(
      document.querySelector('script[src*="vcr.dell.com"], script[src*="vcr-sdk"]') ||
      document.querySelector('[id*="vcr"], [class*="vcr"], #dell-privacy, #dell-cookie-banner, [data-testid*="vcr"]') ||
      (typeof window !== 'undefined' && (window.vcr || window.dellVcr || window._vcr))
    );
    if (isDellVcr) {
      cmpName = 'Dell VCR (Visitor Consent & Rights)';
      const vcrBanner = document.querySelector('[id*="vcr"], [class*="vcr"], #dell-privacy, #dell-cookie-banner');
      if (vcrBanner && isBannerElementVisible(vcrBanner, 160, 50)) {
        isVisible = true;
      }
      if (rawCookies.includes('dell_consent') || rawCookies.includes('vcr_consent') || rawCookies.includes('notice_gdpr_prefs')) {
        hasStoredConsent = true;
      }
    }
  }

  // 19. Generic CMP Detection (Fallback by ID / Class)
  if (!cmpName) {
    const generic = document.querySelector('[id*="cookie-banner"], [id*="cookie-consent"], [id*="cookie-notice"], [class*="cookie-banner"], [class*="cookie-consent"], [id*="privacy-banner"], [class*="privacy-banner"]');
    if (generic) {
      cmpName = 'Banner CMP Genérico';
      if (isBannerElementVisible(generic, 160, 40)) {
        isVisible = true;
      }
    }
  }

  // 13. Universal Heuristic: Look for any visible fixed/sticky banner with consent or cookie keywords
  if (!isVisible && !hasStoredConsent) {
    try {
      const candidates = document.querySelectorAll('div, section, aside, dialog, footer');
      for (const el of candidates) {
        const text = el.innerText ? el.innerText.toLowerCase() : '';
        if (
          (text.includes('cookie') || text.includes('privacidade') || text.includes('consent')) &&
          (text.includes('aceitar') || text.includes('concordar') || text.includes('accept') || text.includes('preferências') || text.includes('preferences')) &&
          text.length < 1500
        ) {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          if (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            style.opacity !== '0' &&
            (style.position === 'fixed' || style.position === 'sticky' || rect.top > window.innerHeight * 0.4 || rect.bottom > 0) &&
            rect.height > 30 &&
            rect.width > 200
          ) {
            if (!cmpName) cmpName = 'Banner de Consentimento (Detectado no DOM)';
            isVisible = true;
            break;
          }
        }
      }
    } catch (_) {}
  }

  // 14. Universal Visual Button Probe: Check for active Accept/Reject/Manage consent buttons
  const buttonProbe = detectVisibleConsentButtons();
  if (buttonProbe.isBannerVisible) {
    isVisible = true;
    if (!cmpName || cmpName === 'Nenhuma CMP detectada no DOM' || cmpName.includes('Genérico')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (host.includes('mercadolivre') || host.includes('mercadolibre')) {
        cmpName = 'Mercado Livre CMP (Nativo)';
      } else if (host.includes('dell.')) {
        cmpName = 'Dell VCR (Visitor Consent & Rights)';
      } else {
        cmpName = `Banner de Consentimento Ativo (${buttonProbe.sampleButtonText || 'Detectado'})`;
      }
    }
  }

  // Critical Law of Consent: If the banner is physically visible on screen, consent has NOT been granted!
  if (isVisible) {
    hasStoredConsent = false;
  }

  return {
    name: cmpName || 'Nenhuma CMP detectada no DOM',
    isVisible,
    hasStoredConsent,
    hasCmp: Boolean(cmpName)
  };
}

// Known tracking cookies definitions
const TRACKING_COOKIE_DEFS = {
  '_ga': { vendor: 'Google Analytics', category: 'Analytics', desc: 'Identificador único do visitante (Client ID)' },
  '_gid': { vendor: 'Google Analytics', category: 'Analytics', desc: 'Identificador diário de sessão' },
  '_gat': { vendor: 'Google Analytics', category: 'Analytics', desc: 'Controle de taxa de requisições' },
  '_fbp': { vendor: 'Meta (Facebook)', category: 'Marketing', desc: 'Rastreamento de conversão e anúncios do Facebook' },
  '_fbc': { vendor: 'Meta (Facebook)', category: 'Marketing', desc: 'Último clique em anúncio do Facebook (fbclid)' },
  '_gcl_au': { vendor: 'Google Ads', category: 'Marketing', desc: 'Conversion Linker para campanhas do Google Ads' },
  '_gcl_aw': { vendor: 'Google Ads', category: 'Marketing', desc: 'Clique em anúncio do Google Ads (gclid)' },
  '_ttp': { vendor: 'TikTok Ads', category: 'Marketing', desc: 'Pixel de rastreamento do TikTok' },
  '_tt_enable_cookie': { vendor: 'TikTok Ads', category: 'Marketing', desc: 'Habilitação de cookies do TikTok' },
  '_clck': { vendor: 'Microsoft Clarity', category: 'Analytics', desc: 'ID do usuário no Microsoft Clarity' },
  '_clsk': { vendor: 'Microsoft Clarity', category: 'Analytics', desc: 'Sessão e mapa de calor do Clarity' },
  '_hjSession': { vendor: 'Hotjar', category: 'Analytics', desc: 'Sessão ativa de mapa de calor Hotjar' },
  '_hjSessionUser': { vendor: 'Hotjar', category: 'Analytics', desc: 'ID único do usuário no Hotjar' },
  'li_sugr': { vendor: 'LinkedIn Ads', category: 'Marketing', desc: 'Identificador de navegador para LinkedIn Insight' },
  'bcookie': { vendor: 'LinkedIn Ads', category: 'Marketing', desc: 'ID de navegador do LinkedIn' },
  '_cls_v': { vendor: 'CustomerLabs / Clickstream', category: 'Analytics', desc: 'Identificador de visitante Clickstream' },
  '_cls_s': { vendor: 'CustomerLabs / Clickstream', category: 'Analytics', desc: 'Sessão ativa Clickstream' }
};

export function analyzeTagsAndConsent() {
  const events = [];
  const tagsDetected = new Map();
  const issues = [];
  const warnings = [];

  // 1. Detect CMP & Banner Status
  const cmpStatus = detectCmpStatus();
  const isBannerOpen = cmpStatus.isVisible;
  const isConsentConfirmed = cmpStatus.hasStoredConsent && !isBannerOpen;

  // 2. Scan Network Resources from Performance API
  let gaConsentModeStatus = 'not_implemented';
  let gaHasFalseConsent = false;
  let hasGtm = false;
  let hasGa4 = false;
  let hasMeta = false;
  let hasTikTok = false;
  let hasGoogleAds = false;

  try {
    const entries = performance.getEntriesByType('resource');

    entries.forEach((entry) => {
      const url = entry.name || '';
      const timeMs = Math.round(entry.startTime || 0);

      // --- A. Google Analytics 4 (/g/collect, /g/s/collect & Server-Side Proxies) ---
      if (
        url.includes('google-analytics.com/g/collect') ||
        url.includes('analytics.google.com/g/collect') ||
        url.includes('analytics.google.com/g/s/collect') ||
        url.includes('/g/collect') ||
        url.includes('/g/s/collect')
      ) {
        hasGa4 = true;
        let tid = 'GA4';
        let en = 'page_view';
        let gcs = null;
        let gcd = null;

        try {
          const parsed = new URL(url);
          tid = parsed.searchParams.get('tid') || 'G-XXXXXXXX';
          en = parsed.searchParams.get('en') || 'page_view';
          gcs = parsed.searchParams.get('gcs');
          gcd = parsed.searchParams.get('gcd');
        } catch (_) {
          const tidM = url.match(/[?&]tid=([^&]+)/);
          if (tidM) tid = decodeURIComponent(tidM[1]);
          const enM = url.match(/[?&]en=([^&]+)/);
          if (enM) en = decodeURIComponent(enM[1]);
          const gcsM = url.match(/[?&]gcs=([^&]+)/);
          if (gcsM) gcs = decodeURIComponent(gcsM[1]);
          const gcdM = url.match(/[?&]gcd=([^&]+)/);
          if (gcdM) gcd = decodeURIComponent(gcdM[1]);
        }

        const decodedGcs = decodeGcs(gcs);
        const decodedGcd = decodeGcd(gcd);

        let compliance = 'good';
        let complianceMsg = 'Ping Conforme';

        if (!gcs) {
          gaConsentModeStatus = 'not_implemented';
          compliance = 'warn';
          complianceMsg = 'Consent Mode Ausente (Sem gcs)';
        } else if (gcs === 'G100') {
          gaConsentModeStatus = 'active_denied';
          compliance = 'good';
          complianceMsg = 'Modo Seguro (Cookieless Ping G100)';
        } else if (gcs === 'G111') {
          gaConsentModeStatus = 'active_granted';

          if (isBannerOpen) {
            gaHasFalseConsent = true;
            compliance = 'danger';
            complianceMsg = '⚠️ FALSO CONSENTIMENTO: G111 transmitido com banner aberto';
            issues.push(`GA4 (${tid}) enviou gcs=G111 (Aceite Total) enquanto o banner da ${cmpStatus.name} ainda estava visível.`);
          } else if (decodedGcd && decodedGcd.hasGrantedByDefault) {
            gaHasFalseConsent = true;
            compliance = 'warn';
            complianceMsg = '⚠️ FALSO CONSENTIMENTO: G111 forçado por padrão (gcd: Default Granted)';
            warnings.push(`GA4 (${tid}) utiliza 'default: granted' no Consent Mode v2 (${gcd}), presumindo aceite sem ação do usuário.`);
          } else if (!isConsentConfirmed && cmpStatus.hasCmp) {
            gaHasFalseConsent = true;
            compliance = 'warn';
            complianceMsg = 'G111 enviado sem registro de consentimento prévio';
          } else {
            compliance = 'good';
            complianceMsg = 'Consentimento Concedido (G111)';
          }
        } else if (gcs === 'G110' || gcs === 'G101') {
          compliance = isBannerOpen ? 'danger' : 'good';
          complianceMsg = isBannerOpen
            ? `⚠️ FALSO CONSENTIMENTO: ${gcs} transmitido com banner aberto`
            : `Parcial (${decodedGcs.label})`;
        }

        tagsDetected.set(tid, { tool: 'Google Analytics 4', id: tid });

        events.push({
          tool: 'Google Analytics 4',
          tagId: tid,
          eventName: en,
          timeMs,
          gcs,
          gcsInfo: decodedGcs,
          gcdInfo: decodedGcd,
          compliance,
          complianceMsg,
          url
        });
      }

      // --- A2. Universal Analytics Legacy (UA- via /j/collect or /collect?v=1) ---
      else if (
        url.includes('google-analytics.com/j/collect') ||
        (url.includes('google-analytics.com/collect') && (url.includes('v=1') || url.includes('tid=UA-')))
      ) {
        let tid = 'UA-XXXXXXXX';
        try {
          const parsed = new URL(url);
          tid = parsed.searchParams.get('tid') || tid;
        } catch (_) {
          const m = url.match(/[?&]tid=([^&]+)/);
          if (m) tid = decodeURIComponent(m[1]);
        }
        tagsDetected.set(tid, { tool: 'Universal Analytics (Legacy)', id: tid });
        events.push({
          tool: 'Universal Analytics (UA Legacy)',
          tagId: tid,
          eventName: 'pageview (v=1)',
          timeMs,
          gcs: null,
          gcsInfo: { label: 'UA Descontinuado', status: 'warn', detail: 'Tag herdada do Universal Analytics descontinuada pelo Google' },
          gcdInfo: null,
          compliance: 'warn',
          complianceMsg: 'Tag UA Legacy (Descontinuada pelo Google)',
          url
        });
      }

      // --- B. Google Tag Manager (gtm.js) ---
      else if (url.includes('googletagmanager.com/gtm.js') || url.includes('/gtm.js?')) {
        hasGtm = true;
        let gtmId = 'GTM-XXXXXX';
        try {
          const parsed = new URL(url);
          gtmId = parsed.searchParams.get('id') || gtmId;
        } catch (_) {
          const m = url.match(/[?&]id=([^&]+)/);
          if (m) gtmId = decodeURIComponent(m[1]);
        }

        tagsDetected.set(gtmId, { tool: 'Google Tag Manager', id: gtmId });

        events.push({
          tool: 'Google Tag Manager',
          tagId: gtmId,
          eventName: 'gtm.js (Carregamento)',
          timeMs,
          gcs: null,
          gcsInfo: { label: 'Contêiner GTM', status: 'info', detail: 'Script base do GTM carregado' },
          gcdInfo: null,
          compliance: 'good',
          complianceMsg: 'Contêiner Base Carregado',
          url
        });
      }

      // --- C. Meta / Facebook Pixel (tr/) ---
      else if (url.includes('facebook.com/tr') || url.includes('/tr/?') || url.includes('/tr?')) {
        hasMeta = true;
        let fbId = 'Pixel Meta';
        let ev = 'PageView';
        try {
          const parsed = new URL(url);
          fbId = parsed.searchParams.get('id') || fbId;
          ev = parsed.searchParams.get('ev') || ev;
        } catch (_) {
          const idM = url.match(/[?&]id=([^&]+)/);
          if (idM) fbId = decodeURIComponent(idM[1]);
          const evM = url.match(/[?&]ev=([^&]+)/);
          if (evM) ev = decodeURIComponent(evM[1]);
        }

        tagsDetected.set(`Meta_${fbId}`, { tool: 'Meta Pixel', id: fbId });

        const isViolation = isBannerOpen || !isConsentConfirmed;
        const compliance = isViolation ? 'danger' : 'good';
        const complianceMsg = isViolation
          ? (isBannerOpen ? 'VIOLAÇÃO LGPD: Disparo de marketing c/ banner aberto' : 'VIOLAÇÃO LGPD: Disparo de marketing prévio ao aceite')
          : 'Disparo Autorizado (Meta Pixel)';

        if (isViolation) {
          issues.push(`Meta Pixel (${fbId}) disparou '${ev}' sem consentimento do usuário (${isBannerOpen ? 'banner de privacidade ativo na tela' : 'ausência de aceite prévio'}).`);
        }

        events.push({
          tool: 'Meta Pixel (Facebook)',
          tagId: fbId,
          eventName: ev,
          timeMs,
          gcs: null,
          gcsInfo: { label: 'Sem Consent Mode', status: 'missing', detail: 'Pixel de remarketing Meta' },
          gcdInfo: null,
          compliance,
          complianceMsg,
          url
        });
      }

      // --- D. Google Ads Conversion / Remarketing / CCM / View-Through ---
      else if (
        url.includes('googleadservices.com/pagead/conversion') ||
        url.includes('/pagead/1p-user-list') ||
        url.includes('/rmkt/collect') ||
        url.includes('google.com/ccm/collect') ||
        url.includes('doubleclick.net/ccm/s/collect') ||
        url.includes('viewthroughconversion')
      ) {
        hasGoogleAds = true;
        let adsId = 'Google Ads';
        try {
          const parsed = new URL(url);
          adsId = parsed.searchParams.get('tid') || parsed.pathname.split('/').filter(Boolean).pop() || adsId;
        } catch (_) { }

        tagsDetected.set(`GAds_${adsId}`, { tool: 'Google Ads', id: adsId });

        const isViolation = isBannerOpen || !isConsentConfirmed;
        const compliance = isViolation ? 'danger' : 'good';
        const complianceMsg = isViolation
          ? (isBannerOpen ? 'VIOLAÇÃO LGPD: Disparo de Ads c/ banner aberto' : 'VIOLAÇÃO LGPD: Tag de Ads disparada sem consentimento')
          : 'Conversão / Remarketing Ads';

        if (isViolation) {
          issues.push(`Google Ads (${adsId}) disparado sem consentimento do usuário (${isBannerOpen ? 'banner de cookies aberto' : 'sem opt-in'}).`);
        }

        events.push({
          tool: 'Google Ads Remarketing / CCM',
          tagId: adsId,
          eventName: 'Conversion / Ping',
          timeMs,
          gcs: null,
          gcsInfo: { label: 'Ads Ping', status: 'warn', detail: 'Pixel de conversão / CCM de anúncios' },
          gcdInfo: null,
          compliance,
          complianceMsg,
          url
        });
      }

      // --- E. TikTok Pixel ---
      else if (url.includes('analytics.tiktok.com')) {
        hasTikTok = true;
        let ttId = 'TikTok Pixel';
        tagsDetected.set(ttId, { tool: 'TikTok Pixel', id: ttId });

        const isViolation = isBannerOpen || !isConsentConfirmed;
        const compliance = isViolation ? 'danger' : 'good';
        const complianceMsg = isViolation
          ? (isBannerOpen ? 'VIOLAÇÃO LGPD: TikTok Pixel c/ banner aberto' : 'VIOLAÇÃO LGPD: TikTok Pixel antes do aceite')
          : 'Disparo TikTok';

        if (isViolation) {
          issues.push(`TikTok Pixel disparou evento sem consentimento do usuário (${isBannerOpen ? 'banner de privacidade ativo na tela' : 'sem opt-in prévio'}).`);
        }

        events.push({
          tool: 'TikTok Pixel',
          tagId: ttId,
          eventName: 'Pixel Ping / Event',
          timeMs,
          gcs: null,
          gcsInfo: { label: 'TikTok Ads', status: 'warn', detail: 'Pixel de anúncios TikTok' },
          gcdInfo: null,
          compliance,
          complianceMsg,
          url
        });
      }

      // --- F. Google Merchant Center Analytics ---
      else if (url.includes('merchant-center-analytics.goog/mc/collect')) {
        let mcId = 'Merchant Center';
        try {
          const parsed = new URL(url);
          mcId = parsed.searchParams.get('tid') || mcId;
        } catch (_) {}

        tagsDetected.set(`MC_${mcId}`, { tool: 'Google Merchant Center', id: mcId });

        events.push({
          tool: 'Google Merchant Center',
          tagId: mcId,
          eventName: 'Product Telemetry',
          timeMs,
          gcs: null,
          gcsInfo: { label: 'Merchant Center', status: 'info', detail: 'Telemetria de catálogo e produtos Google' },
          gcdInfo: null,
          compliance: 'good',
          complianceMsg: 'Telemetria de Produtos',
          url
        });
      }

      // --- G. Shopify Analytics (1st-Party Collect) ---
      else if (url.includes('/api/collect') || url.includes('/api/event/collect')) {
        tagsDetected.set('Shopify_Analytics', { tool: 'Shopify Analytics', id: '1st-Party' });
        events.push({
          tool: 'Shopify Analytics',
          tagId: '1st-Party Collector',
          eventName: 'Store Telemetry / Event',
          timeMs,
          gcs: null,
          gcsInfo: { label: '1st-Party', status: 'info', detail: 'Coletor nativo de eventos de navegação da Shopify' },
          gcdInfo: null,
          compliance: 'good',
          complianceMsg: 'Coletor Nativo Shopify (1st-Party)',
          url
        });
      }

      // --- H. Dell VCR (Visitor Consent & Rights Telemetry) ---
      else if (url.includes('collector.vcr.dell.com')) {
        tagsDetected.set('Dell_VCR', { tool: 'Dell VCR (Visitor Consent & Rights)', id: 'VCR-SDK' });
        events.push({
          tool: 'Dell VCR Consent Engine',
          tagId: 'VCR-SDK',
          eventName: url.includes('cookie-census') ? 'Cookie Census' : (url.includes('sdk-config') ? 'SDK Config' : 'Ingest / Telemetry'),
          timeMs,
          gcs: null,
          gcsInfo: { label: 'Dell VCR', status: 'info', detail: 'Plataforma proprietária de consentimento da Dell' },
          gcdInfo: null,
          compliance: 'good',
          complianceMsg: 'Plataforma de Privacidade Dell',
          url
        });
      }

      // --- H. Microsoft Clarity ---
      else if (url.includes('clarity.ms')) {
        tagsDetected.set('MS_Clarity', { tool: 'Microsoft Clarity', id: 'Clarity' });
        events.push({
          tool: 'Microsoft Clarity',
          tagId: 'Clarity',
          eventName: 'Telemetry / Session',
          timeMs,
          gcs: null,
          gcsInfo: { label: 'Heatmap / Gravação', status: 'info', detail: 'Mapeamento de sessão e cliques' },
          gcdInfo: null,
          compliance: 'good',
          complianceMsg: 'Gravação de Sessão Ativa',
          url
        });
      }

      // --- I. Hotjar ---
      else if (url.includes('hotjar.com')) {
        tagsDetected.set('Hotjar', { tool: 'Hotjar', id: 'Hotjar' });
        events.push({
          tool: 'Hotjar',
          tagId: 'Hotjar',
          eventName: 'Recording / Heatmap',
          timeMs,
          gcs: null,
          gcsInfo: { label: 'Heatmap', status: 'info', detail: 'Gravação e feedback Hotjar' },
          gcdInfo: null,
          compliance: 'good',
          complianceMsg: 'Script Hotjar Ativo',
          url
        });
      }

      // --- J. LinkedIn Insight ---
      else if (url.includes('px.ads.linkedin.com') || url.includes('snap.licdn.com')) {
        tagsDetected.set('LinkedIn', { tool: 'LinkedIn Insight Tag', id: 'LinkedIn' });
        const isViolation = isBannerOpen || !isConsentConfirmed;
        if (isViolation) issues.push('LinkedIn Insight Tag disparada antes do consentimento do usuário.');
        events.push({
          tool: 'LinkedIn Insight Tag',
          tagId: 'LinkedIn',
          eventName: 'Conversion / Insight',
          timeMs,
          gcs: null,
          gcsInfo: { label: 'LinkedIn Ads', status: 'warn', detail: 'Pixel de anúncios B2B' },
          gcdInfo: null,
          compliance: isViolation ? 'danger' : 'good',
          complianceMsg: isViolation ? 'VIOLAÇÃO LGPD: Disparo LinkedIn prévio' : 'Insight Ativo',
          url
        });
      }
    });
  } catch (e) {
    warnings.push(`Falha ao ler Performance API: ${e.message}`);
  }

  // 3. Scan DOM <script> tags for configured tracking IDs not yet fired or blocked by adblockers
  try {
    const scripts = document.querySelectorAll('script');
    scripts.forEach(s => {
      const src = s.src || '';
      const text = s.textContent || '';

      // GTM in script
      const gtmMatch = src.match(/[?&]id=(GTM-[A-Z0-9]+)/i) || text.match(/['"](GTM-[A-Z0-9]+)['"]/i);
      if (gtmMatch && !tagsDetected.has(gtmMatch[1])) {
        hasGtm = true;
        tagsDetected.set(gtmMatch[1], { tool: 'Google Tag Manager', id: gtmMatch[1] });
        events.push({
          tool: 'Google Tag Manager',
          tagId: gtmMatch[1],
          eventName: 'Declarado no HTML',
          timeMs: 0,
          gcsInfo: { label: 'Bloqueado / Pendente', status: 'warn', detail: 'Script presente no HTML mas sem requisição de rede registrada' },
          compliance: 'warn',
          complianceMsg: 'Tag no HTML (Sem requisição de rede / Bloqueado por AdBlocker)',
          url: src || 'inline script'
        });
      }

      // GA4 in script
      const ga4Match = src.match(/[?&]id=(G-[A-Z0-9]+)/i) || text.match(/['"](G-[A-Z0-9]+)['"]/i);
      if (ga4Match && !tagsDetected.has(ga4Match[1])) {
        hasGa4 = true;
        tagsDetected.set(ga4Match[1], { tool: 'Google Analytics 4', id: ga4Match[1] });
        events.push({
          tool: 'Google Analytics 4',
          tagId: ga4Match[1],
          eventName: 'Configurado no HTML',
          timeMs: 0,
          gcsInfo: { label: 'Aguardando Disparo', status: 'info', detail: 'Measurement ID configurado no HTML' },
          compliance: 'good',
          complianceMsg: 'ID configurado no HTML (Sem hits de rede ainda)',
          url: src || 'inline gtag'
        });
      }

      // Meta Pixel in script
      const metaMatch = text.match(/fbq\s*\(\s*['"]init['"]\s*,\s*['"]([0-9]+)['"]/i);
      if (metaMatch && !tagsDetected.has(`Meta_${metaMatch[1]}`)) {
        hasMeta = true;
        tagsDetected.set(`Meta_${metaMatch[1]}`, { tool: 'Meta Pixel', id: metaMatch[1] });
        events.push({
          tool: 'Meta Pixel (Facebook)',
          tagId: metaMatch[1],
          eventName: 'fbq("init")',
          timeMs: 0,
          gcsInfo: { label: 'Pixel no HTML', status: 'warn', detail: 'Pixel inicializado no script' },
          compliance: 'warn',
          complianceMsg: 'Inicializado no HTML (Sem hit de rede / Bloqueado por AdBlocker)',
          url: 'inline script'
        });
      }
    });
  } catch (_) { }

  // 4. Scan Tracking Cookies in document.cookie
  const cookiesFound = [];
  try {
    const rawCookies = document.cookie || '';
    if (rawCookies) {
      const parts = rawCookies.split(';');
      parts.forEach(part => {
        const trimmed = part.trim();
        const eqIdx = trimmed.indexOf('=');
        const key = eqIdx > -1 ? trimmed.slice(0, eqIdx).trim() : trimmed;
        let def = TRACKING_COOKIE_DEFS[key];
        if (!def) {
          if (key.startsWith('_hjSessionUser')) def = TRACKING_COOKIE_DEFS['_hjSessionUser'];
          else if (key.startsWith('_hjSession')) def = TRACKING_COOKIE_DEFS['_hjSession'];
          else if (key.startsWith('_ga_')) def = TRACKING_COOKIE_DEFS['_ga'];
          else if (key.startsWith('_gat_')) def = TRACKING_COOKIE_DEFS['_gat'];
        }

        if (def) {
          const isDanger = def.category === 'Marketing' && (isBannerOpen || !isConsentConfirmed);
          if (isDanger) {
            issues.push(`Cookie invasivo '${key}' (${def.vendor}) gravado no navegador sem consentimento válido.`);
          }
          cookiesFound.push({
            name: key,
            vendor: def.vendor,
            category: def.category,
            desc: def.desc,
            status: isDanger ? 'danger' : 'warn',
            statusLabel: isDanger ? 'Gravado s/ Consentimento' : (isBannerOpen ? 'Presente com Banner Aberto' : 'Presente no Navegador')
          });
        }
      });
    }
  } catch (_) { }

  // 5. Synthesize LGPD / GDPR Compliance Status
  let lgpdStatus = 'good';
  let lgpdBadgeText = '✓ Conforme (Opt-In Respeitado)';

  // Deduplicate issues for display
  const uniqueIssues = Array.from(new Set(issues));

  if (uniqueIssues.length > 0) {
    lgpdStatus = 'danger';
    lgpdBadgeText = `⚠️ ${uniqueIssues.length} Violação(ões) Detectada(s)`;
  } else if (gaHasFalseConsent || (gaConsentModeStatus === 'not_implemented' && hasGa4)) {
    lgpdStatus = 'warn';
    lgpdBadgeText = '⚠️ Atenção / Consent Mode Ausente';
    if (gaConsentModeStatus === 'not_implemented' && hasGa4) {
      warnings.push('O Google Analytics 4 está disparando sem o Google Consent Mode v2 configurado.');
    }
    if (gaHasFalseConsent) {
      warnings.push('O GA4 transmitiu gcs=G111 (aceite total) sem comprovação de autorização prévia pelo usuário.');
    }
  } else {
    lgpdStatus = 'good';
    lgpdBadgeText = isBannerOpen ? '✓ Conforme (Bloqueio Prévio Ativo)' : '✓ Conforme';
  }

  return {
    summary: {
      totalTags: tagsDetected.size,
      totalEvents: events.length,
      totalCookies: cookiesFound.length,
      issuesCount: uniqueIssues.length,
      hasGtm,
      hasGa4,
      hasMeta,
      hasTikTok,
      hasGoogleAds,
      cmpDetected: cmpStatus.name,
      isCmpVisible: cmpStatus.isVisible,
      hasStoredConsent: cmpStatus.hasStoredConsent,
      gaConsentModeStatus,
      gaHasFalseConsent,
      lgpdStatus,
      lgpdBadgeText
    },
    tagsList: Array.from(tagsDetected.values()),
    events,
    cookies: cookiesFound,
    issues: uniqueIssues,
    warnings
  };
}

function trTagsDynamic(text, isEn) {
  if (!text || !isEn) return text;
  let s = String(text);
  const exactMap = {
    'Banner de Consentimento (Detectado no DOM)': 'Consent Banner (Detected in DOM)',
    'Nenhuma CMP detectada no DOM': 'No CMP detected in DOM',
    'Contêiner Base Carregado': 'Base Container Loaded',
    'Contêiner GTM': 'GTM Container',
    'VIOLAÇÃO LGPD: Disparo de Ads c/ banner aberto': 'PRIVACY VIOLATION: Ads fired with banner open',
    'Gravado s/ Consentimento': 'Stored w/o Consent',
    'Presente com Banner Aberto': 'Present with Banner Open',
    'Conversion Linker para campanhas do Google Ads': 'Conversion Linker for Google Ads campaigns',
    'Identificador único do visitante (Client ID)': 'Unique visitor identifier (Client ID)',
    'Rastreamento de conversão e anúncios do Facebook': 'Facebook conversion & ad tracking',
    '(Carregamento)': '(Page Load)',
    'Conforme LGPD': 'Compliant'
  };
  if (exactMap[s]) return exactMap[s];
  s = s
    .replace(/Violação\(ões\) Detectada\(s\)/g, 'Violation(s) Detected')
    .replace(/disparado sem consentimento do usuário \(banner de cookies aberto\)\./g, 'fired without user consent (cookie banner open).')
    .replace(/disparou '([^']+)' sem consentimento do usuário \(banner de privacidade ativo na tela\)\./g, "fired '$1' without user consent (privacy banner active on screen).")
    .replace(/^Cookie invasivo '([^']+)' \(([^)]+)\) gravado no navegador sem consentimento válido\.$/g, "Invasive cookie '$1' ($2) stored in browser without valid consent.")
    .replace(/VIOLAÇÃO LGPD:/g, 'PRIVACY VIOLATION:')
    .replace(/Disparo de /g, 'Firing of ')
    .replace(/c\/ banner aberto/g, 'with banner open')
    .replace(/sem consentimento/g, 'without consent');
  return s;
}

// Render HTML view inside the tab pane
export function renderTagsHtml(analysis, lang = 'pt-BR') {
  const isEn = lang === 'en';
  const { summary, tagsList, events, cookies, issues, warnings } = analysis;
  const tr = (v) => trTagsDynamic(v, isEn);

  const statusBg = summary.lgpdStatus === 'danger'
    ? 'var(--rx-red-3)'
    : (summary.lgpdStatus === 'warn' ? 'var(--rx-amber-3)' : 'var(--rx-green-3)');
  const statusBorder = summary.lgpdStatus === 'danger'
    ? 'var(--danger)'
    : (summary.lgpdStatus === 'warn' ? 'var(--warn)' : 'var(--good)');
  const statusColor = summary.lgpdStatus === 'danger'
    ? 'var(--danger)'
    : (summary.lgpdStatus === 'warn' ? 'var(--warn)' : 'var(--good)');

  let html = `
    <!-- SCORECARD CARDS -->
    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:10px; margin-bottom:16px;">
      
      <!-- Card 1: Status LGPD -->
      <div style="background:${statusBg}; border:1px solid ${statusBorder}; border-radius:8px; padding:12px;">
        <div style="font-size:14px; letter-spacing:0.2px; color:${statusColor}; font-weight:700; margin-bottom:4px;">
          ${isEn ? 'Privacy / Consent Audit' : 'Auditoria LGPD / Consentimento'}
        </div>
        <div style="font-size:16px; font-weight:800; color:var(--text-main);">
          ${escapeHtml(tr(summary.lgpdBadgeText))}
        </div>
        <div style="font-size:14px; color:var(--text-muted); margin-top:4px;">
          ${issues.length === 0
            ? (summary.isCmpVisible ? (isEn ? '✓ Strict pre-consent blocking active' : '✓ Bloqueio prévio estrito ativo (Conforme LGPD)') : (isEn ? 'No unauthorized pre-consent firing detected' : 'Nenhum disparo ilícito prévio detectado'))
            : `${issues.length} ${isEn ? 'non-compliance issue(s) recorded' : 'não-conformidade(s) registrada(s)'}`}
        </div>
      </div>

      <!-- Card 2: Google Consent Mode v2 -->
      <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px;">
        <div style="font-size:14px; letter-spacing:0.2px; color:var(--accent); font-weight:700; margin-bottom:4px;">
          Google Consent Mode v2
        </div>
        <div style="font-size:15px; font-weight:800; color:var(--text-main);">
          ${summary.gaConsentModeStatus === 'active_denied'
            ? (isEn ? '🟢 Active (G100 Cookieless)' : '🟢 Ativo (G100 Cookieless)')
            : (summary.gaConsentModeStatus === 'active_granted'
              ? (summary.gaHasFalseConsent ? (isEn ? '🔴 False Consent' : '🔴 Falso Consentimento') : (isEn ? '🟢 Active (G111 Granted)' : '🟢 Ativo (G111 Granted)'))
              : (summary.hasGa4 ? (isEn ? '🔴 Not Implemented' : '🔴 Não Implementado') : (isEn ? '⚪ N/A (Blocked/Pending)' : '⚪ N/A (Bloqueado/Pendente)')))}
        </div>
        <div style="font-size:14px; color:var(--text-muted); margin-top:4px;">
          ${summary.gaConsentModeStatus === 'active_denied'
            ? (isEn ? 'Respects safe default denied state' : 'Respeita modo seguro por padrão')
            : (summary.gaConsentModeStatus === 'active_granted'
              ? (summary.gaHasFalseConsent ? (isEn ? 'G111 forced before real user opt-in' : 'G111 forçado antes de autorização real') : (isEn ? 'Legitimate consent confirmed' : 'Consentimento legítimo confirmado'))
              : (summary.hasGa4 ? (isEn ? 'Hits missing consent protocol' : 'Hits sem protocolo de consentimento') : (isEn ? 'Awaiting banner action / No prior GA4 tags' : 'Aguardando ação no banner / Sem tags GA4 prévias')))}
        </div>
      </div>

      <!-- Card 3: Plataforma de Consentimento (CMP) -->
      <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px;">
        <div style="font-size:14px; letter-spacing:0.2px; color:var(--accent); font-weight:700; margin-bottom:4px;">
          ${isEn ? 'Cookie Banner (CMP)' : 'Banner de Cookies (CMP)'}
        </div>
        <div style="font-size:15px; font-weight:800; color:var(--text-main);">
          ${summary.cmpDetected !== 'Nenhuma CMP detectada no DOM' ? `🛡️ ${escapeHtml(tr(summary.cmpDetected))}` : (isEn ? '✕ Not Detected' : '✕ Não Detectado')}
        </div>
        <div style="font-size:14px; color:var(--text-muted); margin-top:4px;">
          ${summary.isCmpVisible
            ? (isEn ? '⚠️ Banner open/visible on screen (Awaiting click)' : '⚠️ Banner aberto/visível na tela (Aguardando clique)')
            : (summary.hasStoredConsent
              ? (isEn ? '✓ Prior consent stored' : '✓ Consentimento prévio armazenado')
              : (summary.cmpDetected !== 'Nenhuma CMP detectada no DOM' ? (isEn ? 'Banner closed / pending' : 'Banner fechado / pendente') : (isEn ? 'No known CMP detected' : 'Ausência de CMP reconhecida')))}
        </div>
      </div>

      <!-- Card 4: Tags e Eventos -->
      <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:12px;">
        <div style="font-size:14px; letter-spacing:0.2px; color:var(--accent); font-weight:700; margin-bottom:4px;">
          ${isEn ? 'Tracking Inventory' : 'Inventário de Rastreamento'}
        </div>
        <div style="font-size:15px; font-weight:800; color:var(--text-main);">
          ${summary.totalTags} Tag(s) | ${summary.totalEvents} ${isEn ? 'Event(s)' : 'Evento(s)'}
        </div>
        <div style="font-size:14px; color:var(--text-muted); margin-top:4px;">
          ${summary.totalCookies} ${isEn ? 'tracking cookie(s) in browser' : 'cookie(s) de rastreamento no browser'}
        </div>
      </div>

    </div>
  `;

  // ALERTA DE PROBLEMAS LGPD
  if (issues.length > 0) {
    html += `
      <div style="background:var(--rx-red-3); border:1px solid var(--danger); border-radius:8px; padding:12px 16px; margin-bottom:14px; font-size:14px; color:var(--danger);">
        <strong style="font-size:14px; display:block; margin-bottom:6px;">⚠️ ${isEn ? 'Privacy / Consent Non-Compliances Detected:' : 'Não Conformidades LGPD / Consentimento Detectadas:'}</strong>
        <ul style="margin:0 0 0 16px; line-height:1.5;">
          ${issues.map(iss => `<li>${escapeHtml(tr(iss))}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  // ALERTA DE AVISOS TÉCNICOS
  if (warnings.length > 0) {
    html += `
      <div style="background:var(--rx-amber-3); border:1px solid var(--warn); border-radius:8px; padding:10px 14px; margin-bottom:14px; font-size:14px; color:var(--warn);">
        <strong>${isEn ? 'Technical Diagnosis:' : 'Diagnóstico Técnico:'}</strong>
        <ul style="margin:4px 0 0 16px; line-height:1.4;">
          ${warnings.map(w => `<li>${escapeHtml(w)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  // SEÇÃO 1: TABELA DE EVENTOS DISPARADOS
  html += `
    <div style="display:flex; justify-content:space-between; align-items:center; margin:16px 0 8px 0; flex-wrap:wrap; gap:8px;">
      <h3 style="margin:0; font-size:14px; letter-spacing:0.2px; color:var(--text-muted);">
        📡 ${isEn ? 'Fired Network Events' : 'Eventos de Rede Disparados'} (${events.length})
      </h3>
      <div style="display:flex; align-items:center; gap:8px;">
        <button id="btn-refresh-tags" class="action-btn" style="font-size:14px; padding:3px 8px; cursor:pointer;" title="${isEn ? 'Re-analyze network events and cookies in the current page state' : 'Reanalisar eventos de rede e cookies no estado atual da página'}">
          ${isEn ? '🔄 Re-analyze Tags' : '🔄 Reanalisar Tags'}
        </button>
        <span style="font-size:14px; color:var(--text-muted);">Performance Resource Timing</span>
      </div>
    </div>
  `;

  if (events.length === 0) {
    html += `
      <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:16px; text-align:center; color:var(--text-muted); font-size:14px; margin-bottom:16px;">
        ${isEn ? 'No network hits from known tags (GA4, GTM, Meta, TikTok, Ads) were captured on this page.' : 'Nenhum disparo de rede de tags conhecidas (GA4, GTM, Meta, TikTok, Ads) foi capturado nesta página.'}
      </div>
    `;
  } else {
    html += `
      <div style="overflow-x:auto; margin-bottom:18px;">
        <table class="audit-table" style="width:100%; border-collapse:collapse; font-size:14px;">
          <thead>
            <tr style="border-bottom:1px solid var(--modal-border); text-align:left; color:var(--text-muted);">
              <th style="padding:8px 10px;">${isEn ? 'Tool' : 'Ferramenta'}</th>
              <th style="padding:8px 10px;">${isEn ? 'ID / Container' : 'ID / Contêiner'}</th>
              <th style="padding:8px 10px;">${isEn ? 'Fired Event' : 'Evento Disparado'}</th>
              <th style="padding:8px 10px;">${isEn ? 'Timing' : 'Momento'}</th>
              <th style="padding:8px 10px;">Consent Mode v2</th>
              <th style="padding:8px 10px;">${isEn ? 'Privacy Diagnosis' : 'Diagnóstico LGPD'}</th>
            </tr>
          </thead>
          <tbody>
            ${events.map(ev => {
              const rowBorder = ev.compliance === 'danger' ? 'background:var(--rx-red-3);' : '';
              const badgeColor = ev.compliance === 'danger' ? 'var(--danger)' : (ev.compliance === 'warn' ? 'var(--warn)' : 'var(--good)');
              const gcdTooltip = ev.gcdInfo ? `gcd: ${ev.gcdInfo.raw} (${ev.gcdInfo.verdict})` : '';
              return `
                <tr style="border-bottom:1px solid var(--border); ${rowBorder}">
                  <td style="padding:8px 10px; font-weight:700; color:var(--text-main);">
                    ${escapeHtml(ev.tool)}
                  </td>
                  <td style="padding:8px 10px; font-family:monospace; color:var(--accent);">
                    ${escapeHtml(ev.tagId)}
                  </td>
                  <td style="padding:8px 10px;">
                    <span style="background:var(--chip); padding:2px 6px; border-radius:4px; font-weight:600;">
                      ${escapeHtml(tr(ev.eventName))}
                    </span>
                  </td>
                  <td style="padding:8px 10px; color:var(--text-muted); font-family:monospace;">
                    ${ev.timeMs}ms
                  </td>
                  <td style="padding:8px 10px;">
                    ${ev.gcsInfo ? `<span title="${escapeHtml(ev.gcsInfo.detail + (gcdTooltip ? ' | ' + gcdTooltip : ''))}">${escapeHtml(tr(ev.gcsInfo.label))}</span>` : '<span style="color:var(--text-muted);">-</span>'}
                  </td>
                  <td style="padding:8px 10px; font-weight:600; color:${badgeColor};">
                    ${escapeHtml(tr(ev.complianceMsg))}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // SEÇÃO 2: AUDITORIA DE COOKIES NO NAVEGADOR
  html += `
    <div style="display:flex; justify-content:space-between; align-items:center; margin:16px 0 8px 0;">
      <h3 style="margin:0; font-size:14px; letter-spacing:0.2px; color:var(--text-muted);">
        🍪 ${isEn ? 'Domain Tracking Cookies' : 'Cookies de Rastreamento no Domínio'} (${cookies.length})
      </h3>
      <span style="font-size:14px; color:var(--text-muted);">${isEn ? 'Inspected via document.cookie' : 'Inspecionado via document.cookie'}</span>
    </div>
  `;

  if (cookies.length === 0) {
    html += `
      <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:8px; padding:14px; text-align:center; color:var(--good); font-size:14px;">
        ✓ ${isEn ? 'No invasive third-party marketing or analytics cookies stored in browser.' : 'Nenhum cookie de terceiros de marketing ou analytics invasivo gravado no navegador.'}
      </div>
    `;
  } else {
    html += `
      <div style="overflow-x:auto;">
        <table class="audit-table" style="width:100%; border-collapse:collapse; font-size:14px;">
          <thead>
            <tr style="border-bottom:1px solid var(--modal-border); text-align:left; color:var(--text-muted);">
              <th style="padding:8px 10px;">${isEn ? 'Cookie Name' : 'Nome do Cookie'}</th>
              <th style="padding:8px 10px;">${isEn ? 'Vendor' : 'Fornecedor'}</th>
              <th style="padding:8px 10px;">${isEn ? 'Category' : 'Categoria'}</th>
              <th style="padding:8px 10px;">${isEn ? 'Purpose' : 'Finalidade'}</th>
              <th style="padding:8px 10px;">${isEn ? 'Compliance' : 'Conformidade'}</th>
            </tr>
          </thead>
          <tbody>
            ${cookies.map(c => {
              const isDanger = c.status === 'danger';
              const color = isDanger ? 'var(--danger)' : 'var(--warn)';
              return `
                <tr style="border-bottom:1px solid var(--border); ${isDanger ? 'background:var(--rx-red-3);' : ''}">
                  <td style="padding:8px 10px; font-family:monospace; font-weight:700; color:var(--text-main);">
                    ${escapeHtml(c.name)}
                  </td>
                  <td style="padding:8px 10px; color:var(--accent);">
                    ${escapeHtml(c.vendor)}
                  </td>
                  <td style="padding:8px 10px;">
                    <span style="background:var(--chip); padding:1px 5px; border-radius:3px; font-size:14px;">
                      ${escapeHtml(c.category)}
                    </span>
                  </td>
                  <td style="padding:8px 10px; color:var(--text-muted); font-size:14px;">
                    ${escapeHtml(tr(c.desc))}
                  </td>
                  <td style="padding:8px 10px; font-weight:600; color:${color};">
                    ${escapeHtml(tr(c.statusLabel))}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  return html;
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
