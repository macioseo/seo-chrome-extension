// SEO Subtitles v2.0 - Semantic & Pixel Zones Links Extractor Module
// Classifies links by HTML semantics (header, nav, main, footer)
// and pixel elevation intervals (Menu, Above-the-fold, Body, Footer).

// Deep DOM & Shadow DOM piercing tree walker
export function deepQuerySelectorAll(selector, root = document) {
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

// Traverse closest across shadow boundaries
function findClosest(el, selector) {
  let current = el;
  while (current) {
    if (current.closest) {
      const found = current.closest(selector);
      if (found) return found;
    }
    const root = current.getRootNode ? current.getRootNode() : null;
    if (root && root.host) {
      current = root.host;
    } else {
      break;
    }
  }
  return null;
}

export function getRootDomain(hostname) {
  if (!hostname) return '';
  const clean = hostname.toLowerCase().split(':')[0];
  const parts = clean.split('.');
  if (parts.length <= 2) return clean;
  const secondToLast = parts[parts.length - 2];
  const compoundTlds = ['com', 'co', 'org', 'net', 'gov', 'edu', 'ind', 'agr', 'jus', 'mil'];
  if (parts.length >= 3 && compoundTlds.includes(secondToLast) && parts[parts.length - 1].length === 2) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

export function extractLinks() {
  const currentHost = window.location.hostname;
  const currentRootDomain = getRootDomain(currentHost);
  const pageHeight = Math.max(
    document.documentElement.scrollHeight,
    document.body.scrollHeight,
    window.innerHeight
  );
  const viewportHeight = window.innerHeight;
  const footerThreshold = Math.max(pageHeight - 450, pageHeight * 0.85);

  const anchorElements = deepQuerySelectorAll('a[href]');
  const links = [];

  const counts = {
    total: 0,
    internal: 0,
    subdomain: 0,
    external: 0,
    nofollow: 0,
    emptyAnchor: 0,
    shadowDom: 0,
    menu: 0,
    fold: 0,
    body: 0,
    footer: 0
  };

  anchorElements.forEach((el, idx) => {
    const rawHref = el.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('javascript:') || rawHref.startsWith('#')) return;

    const isShadowDom = Boolean(el.getRootNode() && el.getRootNode() !== document);
    if (isShadowDom) counts.shadowDom++;

    let fullUrl = '';
    let linkType = 'internal'; // 'internal' | 'subdomain' | 'external'
    try {
      const parsed = new URL(el.href, window.location.href);
      fullUrl = parsed.href;
      const targetHost = parsed.hostname.toLowerCase();
      const currentHostLower = currentHost.toLowerCase();
      if (targetHost === currentHostLower) {
        linkType = 'internal';
      } else {
        const targetRoot = getRootDomain(targetHost);
        if (targetRoot && currentRootDomain && targetRoot === currentRootDomain) {
          linkType = 'subdomain';
        } else {
          linkType = 'external';
        }
      }
    } catch (e) {
      fullUrl = rawHref;
      linkType = 'internal';
    }

    // Posição vertical absoluta em pixels
    const rect = el.getBoundingClientRect();
    const absY = Math.round(rect.top + window.scrollY);

    // Semântica do DOM (incluindo piercing de Shadow DOM)
    const inHeaderNav = !!findClosest(el, 'header, nav, [role="navigation"]');
    const inFooter = !!findClosest(el, 'footer, [role="contentinfo"]');
    const inMain = !!findClosest(el, 'main, article, [role="main"]');

    // Classificação por intervalos de pixels e semântica
    let zone = 'Corpo';
    if (inHeaderNav || absY <= 120) {
      zone = 'Menu';
      counts.menu++;
    } else if (inFooter || absY >= footerThreshold) {
      zone = 'Rodapé';
      counts.footer++;
    } else if (absY <= viewportHeight) {
      zone = '1ª Dobra';
      counts.fold++;
    } else {
      zone = 'Corpo';
      counts.body++;
    }

    // Texto Âncora
    let text = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
    if (!text) {
      const img = el.querySelector('img[alt]');
      if (img) text = `[IMG: ${img.getAttribute('alt')}]`;
    }
    const isEmpty = !text;
    if (isEmpty) counts.emptyAnchor++;

    const rel = (el.getAttribute('rel') || '').toLowerCase();
    const isNofollow = rel.includes('nofollow') || rel.includes('sponsored') || rel.includes('ugc');
    if (isNofollow) counts.nofollow++;

    if (linkType === 'internal') counts.internal++;
    else if (linkType === 'subdomain') counts.subdomain++;
    else counts.external++;
    counts.total++;

    links.push({
      index: idx + 1,
      url: fullUrl,
      text: isEmpty ? '(Sem texto âncora)' : text,
      isEmptyAnchor: isEmpty,
      zone,
      absY,
      isInternal: linkType === 'internal',
      isSubdomain: linkType === 'subdomain',
      linkType,
      isShadowDom,
      rel: rel || 'follow',
      isNofollow,
      target: el.getAttribute('target') || '_self'
    });
  });

  return { counts, links, pageHeight, viewportHeight };
}

export function renderLinksHtml(data) {
  const { counts, links, pageHeight } = data;

  let html = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <span class="audit-counter counter-good">Total: ${counts.total}</span>
        <span class="audit-counter" style="background:rgba(var(--accent-rgb),0.15); color:var(--accent); border:1px solid rgba(var(--accent-rgb),0.35);">Internos: ${counts.internal}</span>
        <span class="audit-counter counter-warn" title="Links para outros subdomínios do mesmo domínio raiz">Subdomínios: ${counts.subdomain || 0}</span>
        <span class="audit-counter" style="background:rgba(147,51,234,0.15); color:var(--info); border:1px solid rgba(147,51,234,0.35);">Externos: ${counts.external}</span>
        <span class="audit-counter ${counts.nofollow > 0 ? 'counter-warn' : ''}">Nofollow: ${counts.nofollow}</span>
        ${counts.emptyAnchor > 0 ? `<span class="audit-counter counter-danger" title="Links sem texto âncora prejudicam SEO">Sem Âncora: ${counts.emptyAnchor}</span>` : ''}
        ${counts.shadowDom > 0 ? `<span class="audit-counter" style="background:rgba(147,51,234,0.15); color:var(--info); border:1px solid rgba(147,51,234,0.35);" title="Links encapsulados em Web Components / Shadow DOM">🔮 Shadow DOM: ${counts.shadowDom}</span>` : ''}
      </div>
      <div style="font-size:14px; color:var(--text-muted);">
        Altura Total da Página: <strong>${pageHeight.toLocaleString()}px</strong>
      </div>
    </div>

    <!-- Distribuição por Zonas -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px; margin-bottom:14px;">
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:14px; color:#facc15; font-weight:700;">MENU / TOPO</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.menu}</div>
        <div style="font-size:14px; color:var(--text-muted);">&lt;header&gt; / &lt;120px</div>
      </div>
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:14px; color:var(--accent); font-weight:700;">1ª DOBRA</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.fold}</div>
        <div style="font-size:14px; color:var(--text-muted);">Above-the-fold</div>
      </div>
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:14px; color:#10b981; font-weight:700;">CORPO</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.body}</div>
        <div style="font-size:14px; color:var(--text-muted);">Conteúdo principal</div>
      </div>
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:14px; color:#eab308; font-weight:700;">RODAPÉ</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.footer}</div>
        <div style="font-size:14px; color:var(--text-muted);">&lt;footer&gt; / Fim da pág.</div>
      </div>
    </div>

    <!-- Tabela de Links Filtrável -->
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:6px;">
      <div style="font-size:14px; font-weight:700; color:var(--text-main);">Listagem de Links Extraídos:</div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <button type="button" class="action-btn action-btn-secondary" id="btn-toggle-links-hl" style="font-size:14px; padding:3px 8px; cursor:pointer;" title="Destacar links com contornos coloridos diretamente na página (Interno, Subdomínio, Externo, Nofollow)">
          🎨 Destacar na Página
        </button>
        <input type="text" id="links-search-input" placeholder="Buscar âncora ou URL..." style="background:var(--modal-card); color:var(--text-main); border:1px solid var(--modal-border); border-radius:6px; padding:4px 8px; font-size:14px; outline:none; width:160px;">
        <select id="links-type-filter" class="settings-select" style="padding:3px 6px;">
          <option value="ALL">Todos os Tipos</option>
          <option value="internal">Apenas Internos</option>
          <option value="subdomain">Apenas Subdomínios</option>
          <option value="external">Apenas Externos</option>
          <option value="nofollow">Apenas Nofollow</option>
        </select>
        <select id="links-zone-filter" class="settings-select" style="padding:3px 6px;">
          <option value="ALL">Todas as Zonas</option>
          <option value="Menu">Menu / Topo</option>
          <option value="1ª Dobra">1ª Dobra</option>
          <option value="Corpo">Corpo</option>
          <option value="Rodapé">Rodapé</option>
        </select>
      </div>
    </div>

    <div style="max-height:340px; overflow-y:auto; border:1px solid var(--modal-border); border-radius:8px;">
      <table class="audit-table" id="table-extracted-links">
        <thead>
          <tr>
            <th style="width:12%;">Zona</th>
            <th style="width:10%;">Altura Y</th>
            <th style="width:12%;">Tipo</th>
            <th style="width:30%;">Texto Âncora</th>
            <th style="width:36%;">URL de Destino</th>
          </tr>
        </thead>
        <tbody>
          ${renderLinkRows(links)}
        </tbody>
      </table>
    </div>
  `;

  return html;
}

export function renderLinkRows(linksToRender) {
  if (linksToRender.length === 0) {
    return '<tr><td colspan="5" style="text-align:center; padding:12px; color:var(--text-muted);">Nenhum link encontrado.</td></tr>';
  }

  return linksToRender.map(l => {
    let zoneColor = 'var(--ok)';
    if (l.zone === 'Menu') zoneColor = 'var(--warn)';
    else if (l.zone === '1ª Dobra') zoneColor = 'var(--accent)';
    else if (l.zone === 'Rodapé') zoneColor = 'var(--warn)';

    return `
      <tr data-zone="${l.zone}" data-type="${l.linkType}" data-text="${escapeHtml(l.text.toLowerCase())}" data-url="${escapeHtml(l.url.toLowerCase())}">
        <td><span class="badge-status" style="background:var(--chip); border:1px solid var(--border); color:${zoneColor}; font-weight:700;">${l.zone}</span></td>
        <td style="color:var(--text-muted); font-size:14px;">${l.absY}px</td>
        <td>
          <span style="font-size:14px; font-weight:700; color:${l.isSubdomain ? 'var(--warn)' : (l.isInternal ? 'var(--accent)' : 'var(--info)')};">
            ${l.isSubdomain ? 'Subdomínio' : (l.isInternal ? 'Interno' : 'Externo')}
          </span>
          ${l.isNofollow ? '<span style="font-size:14px; color:#f59e0b; margin-left:3px;">(NF)</span>' : ''}
          ${l.isShadowDom ? '<span style="font-size:14px; background:rgba(168,85,247,0.2); color:#c084fc; border:1px solid rgba(168,85,247,0.4); padding:1px 3px; border-radius:3px; margin-left:3px;" title="Link em Web Component / Shadow DOM">Shadow</span>' : ''}
        </td>
        <td>
          <span style="${l.isEmptyAnchor ? 'color:var(--danger); font-style:italic;' : 'font-weight:600;'}">
            ${escapeHtml(l.text)}
          </span>
        </td>
        <td>
          <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener" class="url-truncate" style="color:var(--accent); text-decoration:none;" title="${escapeHtml(l.url)}">
            ${escapeHtml(l.url)}
          </a>
        </td>
      </tr>
    `;
  }).join('');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
