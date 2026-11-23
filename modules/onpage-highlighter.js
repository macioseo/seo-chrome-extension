// SEO Subtitles v2.6.7 - On-Page Visual Highlighter Module
// Injects colored outlines and semantic badges directly on the host page
// for live client presentations, technical audits and SEO reviews.

let isHeadingsActive = false;
let isLinksActive = false;
const STYLE_ID = 'maciota-highlighter-styles';

function getRootDomain(hostname) {
  if (!hostname) return '';
  const parts = hostname.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 1) return hostname;
  const ipPattern = /^(\d{1,3}\.){3}\d{1,3}$/;
  if (ipPattern.test(hostname) || hostname === 'localhost') return hostname;

  const multiPartSuffixes = [
    'com.br', 'net.br', 'org.br', 'gov.br', 'edu.br', 'adv.br', 'arq.br', 'bio.br',
    'co.uk', 'org.uk', 'me.uk', 'ltd.uk', 'plc.uk',
    'com.au', 'net.au', 'org.au', 'edu.au',
    'co.nz', 'net.nz', 'org.nz',
    'co.za', 'org.za',
    'co.jp', 'ne.jp', 'or.jp',
    'com.ar', 'org.ar', 'gob.ar',
    'com.mx', 'org.mx', 'gob.mx',
    'com.co', 'org.co', 'edu.co'
  ];

  for (let i = 0; i < parts.length - 1; i++) {
    const candidate = parts.slice(i).join('.');
    if (multiPartSuffixes.includes(candidate)) {
      if (i > 0) return parts[i - 1] + '.' + candidate;
      return candidate;
    }
  }

  return parts.slice(-2).join('.');
}

function ensureStylesInjected() {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.setAttribute('data-maciota-ignore', 'true');
  style.textContent = `
    /* Maciota On-Page Highlighters */
    .maciota-hl-h1 { outline: 3px solid #ef4444 !important; outline-offset: 2px !important; position: relative !important; background-color: rgba(239, 68, 68, 0.08) !important; }
    .maciota-hl-h2 { outline: 3px solid #f59e0b !important; outline-offset: 2px !important; position: relative !important; background-color: rgba(245, 158, 11, 0.08) !important; }
    .maciota-hl-h3 { outline: 3px solid #10b981 !important; outline-offset: 2px !important; position: relative !important; background-color: rgba(16, 185, 129, 0.08) !important; }
    .maciota-hl-h4 { outline: 2px solid #3b82f6 !important; outline-offset: 2px !important; position: relative !important; background-color: rgba(59, 130, 246, 0.08) !important; }
    .maciota-hl-h5 { outline: 2px solid #8b5cf6 !important; outline-offset: 2px !important; position: relative !important; background-color: rgba(139, 92, 246, 0.08) !important; }
    .maciota-hl-h6 { outline: 2px solid #ec4899 !important; outline-offset: 2px !important; position: relative !important; background-color: rgba(236, 72, 153, 0.08) !important; }

    .maciota-hl-badge {
      display: inline-block !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace !important;
      font-size: 13px !important;
      font-weight: 800 !important;
      line-height: 1 !important;
      padding: 4px 8px !important;
      border-radius: 4px !important;
      color: #ffffff !important;
      margin-right: 6px !important;
      vertical-align: middle !important;
      z-index: 2147483640 !important;
      box-shadow: 0 2px 5px rgba(0,0,0,0.3) !important;
      letter-spacing: 0.5px !important;
      text-transform: uppercase !important;
      pointer-events: none !important;
    }
    .maciota-hl-badge-h1 { background: #ef4444 !important; }
    .maciota-hl-badge-h2 { background: #f59e0b !important; }
    .maciota-hl-badge-h3 { background: #10b981 !important; }
    .maciota-hl-badge-h4 { background: #3b82f6 !important; }
    .maciota-hl-badge-h5 { background: #8b5cf6 !important; }
    .maciota-hl-badge-h6 { background: #ec4899 !important; }

    /* Links Highlight */
    .maciota-hl-link-internal {
      outline: 2px solid #38bdf8 !important;
      outline-offset: 1px !important;
      background-color: rgba(56, 189, 248, 0.12) !important;
      position: relative !important;
    }
    .maciota-hl-link-subdomain {
      outline: 2px solid #fbbf24 !important;
      outline-offset: 1px !important;
      background-color: rgba(251, 191, 36, 0.15) !important;
      position: relative !important;
    }
    .maciota-hl-link-external {
      outline: 2px solid #c084fc !important;
      outline-offset: 1px !important;
      background-color: rgba(192, 132, 252, 0.12) !important;
      position: relative !important;
    }
    .maciota-hl-link-nofollow {
      outline-style: dashed !important;
      outline-color: #f97316 !important;
    }
  `;
  document.head.appendChild(style);
}

function removeStylesIfUnused() {
  if (!isHeadingsActive && !isLinksActive) {
    const style = document.getElementById(STYLE_ID);
    if (style) style.remove();
  }
}

export function isHeadingsHighlightActive() {
  return isHeadingsActive;
}

export function isLinksHighlightActive() {
  return isLinksActive;
}

export function toggleHeadingsHighlight(forceState) {
  const targetState = typeof forceState === 'boolean' ? forceState : !isHeadingsActive;
  isHeadingsActive = targetState;

  // Clean up any existing heading badges & classes
  document.querySelectorAll('.maciota-hl-badge').forEach(b => b.remove());
  document.querySelectorAll('.maciota-hl-h1, .maciota-hl-h2, .maciota-hl-h3, .maciota-hl-h4, .maciota-hl-h5, .maciota-hl-h6').forEach(el => {
    el.classList.remove('maciota-hl-h1', 'maciota-hl-h2', 'maciota-hl-h3', 'maciota-hl-h4', 'maciota-hl-h5', 'maciota-hl-h6');
  });

  if (!isHeadingsActive) {
    removeStylesIfUnused();
    return false;
  }

  ensureStylesInjected();

  const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
  headings.forEach(el => {
    // Ignore internal Maciota elements if any leak
    if (el.closest('#seo-subtitles-root') || el.closest('.seo-hud-host')) return;

    const tag = el.tagName.toLowerCase();
    el.classList.add(`maciota-hl-${tag}`);

    const badge = document.createElement('span');
    badge.className = `maciota-hl-badge maciota-hl-badge-${tag}`;
    badge.textContent = `[${tag.toUpperCase()}]`;

    // Prepend inside heading so it flows naturally
    el.prepend(badge);
  });

  return true;
}

export function toggleLinksHighlight(forceState) {
  const targetState = typeof forceState === 'boolean' ? forceState : !isLinksActive;
  isLinksActive = targetState;

  // Clean up existing link highlights
  document.querySelectorAll('.maciota-hl-link-internal, .maciota-hl-link-subdomain, .maciota-hl-link-external, .maciota-hl-link-nofollow').forEach(el => {
    el.classList.remove('maciota-hl-link-internal', 'maciota-hl-link-subdomain', 'maciota-hl-link-external', 'maciota-hl-link-nofollow');
  });

  if (!isLinksActive) {
    removeStylesIfUnused();
    return false;
  }

  ensureStylesInjected();

  const currentHost = window.location.hostname;
  const currentRoot = getRootDomain(currentHost);
  const links = document.querySelectorAll('a[href]');

  links.forEach(el => {
    if (el.closest('#seo-subtitles-root') || el.closest('.seo-hud-host')) return;

    const href = el.getAttribute('href') || '';
    if (!href || href.startsWith('javascript:') || href.startsWith('#')) return;

    let parsed = null;
    try {
      parsed = new URL(el.href, window.location.href);
    } catch (_) {
      return;
    }

    if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) return;

    const linkHost = parsed.hostname;
    const linkRoot = getRootDomain(linkHost);

    let linkType = 'external';
    if (linkHost === currentHost) {
      linkType = 'internal';
    } else if (linkRoot === currentRoot) {
      linkType = 'subdomain';
    } else {
      linkType = 'external';
    }

    el.classList.add(`maciota-hl-link-${linkType}`);

    const rel = (el.getAttribute('rel') || '').toLowerCase();
    if (rel.includes('nofollow')) {
      el.classList.add('maciota-hl-link-nofollow');
    }
  });

  return true;
}

export function clearAllHighlights() {
  toggleHeadingsHighlight(false);
  toggleLinksHighlight(false);
  removeStylesIfUnused();
}
