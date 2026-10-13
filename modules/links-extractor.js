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

export function extractLinks() {
  const currentHost = window.location.hostname;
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
    let isInternal = true;
    try {
      const parsed = new URL(el.href, window.location.href);
      fullUrl = parsed.href;
      isInternal = parsed.hostname === currentHost || parsed.hostname.endsWith('.' + currentHost);
    } catch (e) {
      fullUrl = rawHref;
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

    if (isInternal) counts.internal++;
    else counts.external++;
    counts.total++;

    links.push({
      index: idx + 1,
      url: fullUrl,
      text: isEmpty ? '(Sem texto âncora)' : text,
      isEmptyAnchor: isEmpty,
      zone,
      absY,
      isInternal,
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
        <span class="audit-counter" style="background:rgba(56,189,248,0.2); color:#38bdf8;">Internos: ${counts.internal}</span>
        <span class="audit-counter" style="background:rgba(168,85,247,0.2); color:#c084fc;">Externos: ${counts.external}</span>
        <span class="audit-counter ${counts.nofollow > 0 ? 'counter-warn' : ''}">Nofollow: ${counts.nofollow}</span>
        ${counts.emptyAnchor > 0 ? `<span class="audit-counter counter-danger" title="Links sem texto âncora prejudicam SEO">Sem Âncora: ${counts.emptyAnchor}</span>` : ''}
        ${counts.shadowDom > 0 ? `<span class="audit-counter" style="background:rgba(168,85,247,0.2); color:#c084fc;" title="Links encapsulados em Web Components / Shadow DOM">🔮 Shadow DOM: ${counts.shadowDom}</span>` : ''}
      </div>
      <div style="font-size:11px; color:var(--text-muted);">
        Altura Total da Página: <strong>${pageHeight.toLocaleString()}px</strong>
      </div>
    </div>

    <!-- Distribuição por Zonas -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px; margin-bottom:14px;">
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:11px; color:#facc15; font-weight:700;">MENU / TOPO</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.menu}</div>
        <div style="font-size:10px; color:var(--text-muted);">&lt;header&gt; / &lt;120px</div>
      </div>
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:11px; color:#38bdf8; font-weight:700;">1ª DOBRA</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.fold}</div>
        <div style="font-size:10px; color:var(--text-muted);">Above-the-fold</div>
      </div>
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:11px; color:#10b981; font-weight:700;">CORPO</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.body}</div>
        <div style="font-size:10px; color:var(--text-muted);">Conteúdo principal</div>
      </div>
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:11px; color:#eab308; font-weight:700;">RODAPÉ</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.footer}</div>
        <div style="font-size:10px; color:var(--text-muted);">&lt;footer&gt; / Fim da pág.</div>
      </div>
    </div>

    <!-- Tabela de Links Filtrável -->
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
      <div style="font-size:12px; font-weight:700; color:var(--text-main);">Listagem de Links Extraídos:</div>
      <div style="display:flex; gap:6px;">
        <input type="text" id="links-search-input" placeholder="Buscar âncora ou URL..." style="background:var(--modal-card); color:var(--text-main); border:1px solid var(--modal-border); border-radius:6px; padding:4px 8px; font-size:11px; outline:none; width:180px;">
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
    let zoneColor = '#10b981';
    if (l.zone === 'Menu') zoneColor = '#facc15';
    else if (l.zone === '1ª Dobra') zoneColor = '#38bdf8';
    else if (l.zone === 'Rodapé') zoneColor = '#eab308';

    return `
      <tr data-zone="${l.zone}" data-text="${escapeHtml(l.text.toLowerCase())}" data-url="${escapeHtml(l.url.toLowerCase())}">
        <td><span class="badge-status" style="background:rgba(255,255,255,0.06); color:${zoneColor};">${l.zone}</span></td>
        <td style="color:var(--text-muted); font-size:11px;">${l.absY}px</td>
        <td>
          <span style="font-size:11px; font-weight:600; color:${l.isInternal ? '#38bdf8' : '#c084fc'};">
            ${l.isInternal ? 'Interno' : 'Externo'}
          </span>
          ${l.isNofollow ? '<span style="font-size:9px; color:#f59e0b; margin-left:3px;">(NF)</span>' : ''}
          ${l.isShadowDom ? '<span style="font-size:9px; background:rgba(168,85,247,0.2); color:#c084fc; border:1px solid rgba(168,85,247,0.4); padding:1px 3px; border-radius:3px; margin-left:3px;" title="Link em Web Component / Shadow DOM">Shadow</span>' : ''}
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
