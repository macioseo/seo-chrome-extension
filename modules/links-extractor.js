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

export function renderLinksHtml(data, statusMap = {}, isChecking = false, lang = 'pt-BR') {
  const isEn = lang === 'en';
  const { counts, links, pageHeight } = data;

  const totalChecked = Object.keys(statusMap).length;
  let count200 = 0;
  let count3xx = 0;
  let countBroken = 0;
  let countError = 0;

  if (totalChecked > 0) {
    Object.values(statusMap).forEach(r => {
      if (!r) return;
      if (r.status === 200) count200++;
      else if (r.status >= 300 && r.status < 400) count3xx++;
      else if (r.status >= 400) countBroken++;
      else countError++;
    });
  }

  let html = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <span class="audit-counter counter-good">Total: ${counts.total}</span>
        <span class="audit-counter" style="background:rgba(var(--accent-rgb),0.15); color:var(--accent); border:1px solid rgba(var(--accent-rgb),0.35);">${isEn ? 'Internal' : 'Internos'}: ${counts.internal}</span>
        <span class="audit-counter counter-warn" title="${isEn ? 'Links to other subdomains of the same root domain' : 'Links para outros subdomínios do mesmo domínio raiz'}">${isEn ? 'Subdomains' : 'Subdomínios'}: ${counts.subdomain || 0}</span>
        <span class="audit-counter" style="background:rgba(147,51,234,0.15); color:var(--info); border:1px solid rgba(147,51,234,0.35);">${isEn ? 'External' : 'Externos'}: ${counts.external}</span>
        <span class="audit-counter ${counts.nofollow > 0 ? 'counter-warn' : ''}">Nofollow: ${counts.nofollow}</span>
        ${counts.emptyAnchor > 0 ? `<span class="audit-counter counter-danger" title="${isEn ? 'Links without anchor text hurt SEO' : 'Links sem texto âncora prejudicam SEO'}">${isEn ? 'Empty Anchor' : 'Sem Âncora'}: ${counts.emptyAnchor}</span>` : ''}
        ${counts.shadowDom > 0 ? `<span class="audit-counter" style="background:rgba(147,51,234,0.15); color:var(--info); border:1px solid rgba(147,51,234,0.35);" title="${isEn ? 'Links encapsulated in Web Components / Shadow DOM' : 'Links encapsulados em Web Components / Shadow DOM'}">🔮 Shadow DOM: ${counts.shadowDom}</span>` : ''}
      </div>
      <div style="font-size:14px; color:var(--text-muted);">
        ${isEn ? 'Total Page Height:' : 'Altura Total da Página:'} <strong>${pageHeight.toLocaleString()}px</strong>
      </div>
    </div>

    <!-- Distribuição por Zonas -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px; margin-bottom:14px;">
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:14px; color:var(--warn); font-weight:700;">${isEn ? 'Menu / Top' : 'Menu / Topo'}</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.menu}</div>
        <div style="font-size:14px; color:var(--text-muted);">&lt;header&gt; / &lt;120px</div>
      </div>
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:14px; color:var(--accent); font-weight:700;">${isEn ? '1st Fold' : '1ª Dobra'}</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.fold}</div>
        <div style="font-size:14px; color:var(--text-muted);">Above-the-fold</div>
      </div>
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:14px; color:var(--good); font-weight:700;">${isEn ? 'Body' : 'Corpo'}</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.body}</div>
        <div style="font-size:14px; color:var(--text-muted);">${isEn ? 'Main content' : 'Conteúdo principal'}</div>
      </div>
      <div class="vital-card" style="padding:8px;">
        <div style="font-size:14px; color:var(--warn); font-weight:700;">${isEn ? 'Footer' : 'Rodapé'}</div>
        <div style="font-size:18px; font-weight:800; margin:4px 0;">${counts.footer}</div>
        <div style="font-size:14px; color:var(--text-muted);">&lt;footer&gt; / ${isEn ? 'Bottom' : 'Fim da pág.'}</div>
      </div>
    </div>

    ${totalChecked > 0 ? `
      <!-- Resumo da Auditoria HTTP -->
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px; padding:10px 14px; background:var(--chip-bg); border:1px solid var(--border); border-radius:8px; font-size:14px;">
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <strong style="color:var(--text-main);">📡 ${isEn ? 'HTTP Status Audit' : 'Auditoria de Status HTTP'} (${totalChecked} URLs):</strong>
          <span class="audit-counter counter-good">✓ 200 OK: ${count200}</span>
          <span class="audit-counter counter-warn">↗ 3xx Redir: ${count3xx}</span>
          <span class="audit-counter ${countBroken > 0 ? 'counter-danger' : 'counter-good'}">✕ 4xx/5xx ${isEn ? 'Broken' : 'Quebrados'}: ${countBroken}</span>
          ${countError > 0 ? `<span class="audit-counter" style="background:rgba(239,68,68,0.15); color:var(--danger); border:1px solid var(--danger);">⏱️ ${isEn ? 'Errors/Timeout' : 'Erros/Timeout'}: ${countError}</span>` : ''}
        </div>
      </div>
      ${countBroken > 0 ? `
        <div style="background:rgba(239,68,68,0.1); border:1px solid var(--danger); border-radius:8px; padding:10px 14px; margin-bottom:12px; font-size:14px; color:var(--danger); line-height:1.4;">
          🚨 <strong>${countBroken} ${isEn ? 'broken link(s) (4xx/5xx) detected!' : 'link(s) quebrado(s) (4xx/5xx) detectado(s)!'}</strong> ${isEn ? 'Broken links hurt internal PageRank flow and degrade user experience. Filter below to inspect and fix.' : 'Links quebrados prejudicam o fluxo de PageRank interno e geram frustração ao usuário. Filtre abaixo para inspecionar e corrigir.'}
        </div>
      ` : ''}
    ` : ''}

    <!-- Barra de Ferramentas e Filtros -->
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <span style="font-size:14px; font-weight:700; color:var(--text-main);">${isEn ? 'Links List:' : 'Listagem de Links:'}</span>
        <button type="button" class="action-btn action-btn-primary" id="btn-check-links-status" style="font-size:14px; padding:5px 12px; cursor:pointer;" ${isChecking ? 'disabled' : ''} title="${isEn ? 'Asynchronously checks the real HTTP status (200, 301, 404, 500) of each URL found on the page' : 'Verifica assincronamente o status HTTP real (200, 301, 404, 500) de cada URL encontrada na página'}">
          ${isChecking ? (isEn ? '⏳ Checking HTTP Status...' : '⏳ Verificando Status HTTP...') : (totalChecked > 0 ? (isEn ? '🔄 Re-check HTTP Status' : '🔄 Rechecar Status HTTP') : (isEn ? '⚡ Check Links HTTP Status' : '⚡ Verificar Status HTTP dos Links'))}
        </button>
        <button type="button" class="action-btn action-btn-secondary" id="btn-toggle-links-hl" style="font-size:14px; padding:5px 10px; cursor:pointer;" title="${isEn ? 'Highlight links with colored outlines directly on the page' : 'Destacar links com contornos coloridos diretamente na página'}">
          ${isEn ? '🎨 Highlight on Page' : '🎨 Destacar na Página'}
        </button>
      </div>

      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <input type="text" id="links-search-input" placeholder="${isEn ? 'Search anchor or URL...' : 'Buscar âncora ou URL...'}" style="background:var(--modal-card); color:var(--text-main); border:1px solid var(--modal-border); border-radius:6px; padding:5px 10px; font-size:14px; outline:none; width:170px;">
        <select id="links-status-filter" class="settings-select" style="padding:4px 8px; font-size:14px;">
          <option value="ALL">${isEn ? 'All HTTP Statuses' : 'Todos os Status HTTP'}</option>
          <option value="200">🟢 200 OK</option>
          <option value="3xx">🟡 ${isEn ? '3xx Redirects' : '3xx Redirecionamentos'}</option>
          <option value="broken">🔴 ${isEn ? '4xx/5xx Broken' : '4xx/5xx Quebrados'}</option>
          <option value="error">⏱️ ${isEn ? 'Errors / Timeout' : 'Erros / Timeout'}</option>
          <option value="pending">⚪ ${isEn ? 'Unchecked' : 'Não verificados'}</option>
        </select>
        <select id="links-type-filter" class="settings-select" style="padding:4px 8px; font-size:14px;">
          <option value="ALL">${isEn ? 'All Types' : 'Todos os Tipos'}</option>
          <option value="internal">${isEn ? 'Internal Only' : 'Apenas Internos'}</option>
          <option value="subdomain">${isEn ? 'Subdomains Only' : 'Apenas Subdomínios'}</option>
          <option value="external">${isEn ? 'External Only' : 'Apenas Externos'}</option>
          <option value="nofollow">${isEn ? 'Nofollow Only' : 'Apenas Nofollow'}</option>
        </select>
        <select id="links-zone-filter" class="settings-select" style="padding:4px 8px; font-size:14px;">
          <option value="ALL">${isEn ? 'All Zones' : 'Todas as Zonas'}</option>
          <option value="Menu">${isEn ? 'Menu / Top' : 'Menu / Topo'}</option>
          <option value="1ª Dobra">${isEn ? '1st Fold' : '1ª Dobra'}</option>
          <option value="Corpo">${isEn ? 'Body' : 'Corpo'}</option>
          <option value="Rodapé">${isEn ? 'Footer' : 'Rodapé'}</option>
        </select>
      </div>
    </div>

    <div style="max-height:360px; overflow-y:auto; border:1px solid var(--modal-border); border-radius:8px;">
      <table class="audit-table" id="table-extracted-links">
        <thead>
          <tr>
            <th style="width:11%;">${isEn ? 'Zone' : 'Zona'}</th>
            <th style="width:13%;">${isEn ? 'HTTP Status' : 'Status HTTP'}</th>
            <th style="width:11%;">${isEn ? 'Type' : 'Tipo'}</th>
            <th style="width:30%;">${isEn ? 'Anchor Text' : 'Texto Âncora'}</th>
            <th style="width:35%;">${isEn ? 'Destination URL' : 'URL de Destino'}</th>
          </tr>
        </thead>
        <tbody>
          ${renderLinkRows(links, statusMap, lang)}
        </tbody>
      </table>
    </div>
  `;

  return html;
}

export function renderLinkRows(linksToRender, statusMap = {}, lang = 'pt-BR') {
  const isEn = lang === 'en';
  if (linksToRender.length === 0) {
    return `<tr><td colspan="5" style="text-align:center; padding:14px; color:var(--text-muted); font-size:14px;">${isEn ? 'No links found for the selected filters.' : 'Nenhum link encontrado para os filtros selecionados.'}</td></tr>`;
  }

  return linksToRender.map(l => {
    let zoneColor = 'var(--ok)';
    if (l.zone === 'Menu') zoneColor = 'var(--warn)';
    else if (l.zone === '1ª Dobra') zoneColor = 'var(--accent)';
    else if (l.zone === 'Rodapé') zoneColor = 'var(--warn)';

    const zoneLabel = isEn
      ? (l.zone === '1ª Dobra' ? '1st Fold' : (l.zone === 'Corpo' ? 'Body' : (l.zone === 'Rodapé' ? 'Footer' : l.zone)))
      : l.zone;

    const res = statusMap[l.url];
    let statusBadge = `<span class="badge-status" style="background:var(--chip); color:var(--text-muted); font-size:14px; border:1px solid var(--border);" title="${isEn ? 'HTTP status not yet checked' : 'Status HTTP ainda não verificado'}">${isEn ? 'Pending' : 'Pendente'}</span>`;
    let statusClass = 'pending';

    if (res) {
      if (res.status === 200) {
        statusBadge = '<span class="badge-status badge-200" style="font-size:14px;">200 OK</span>';
        statusClass = '200';
      } else if (res.status >= 300 && res.status < 400) {
        statusBadge = `<span class="badge-status badge-300" style="font-size:14px;" title="${isEn ? 'Redirects to:' : 'Redireciona para:'} ${escapeHtml(res.finalUrl || '')}">${res.status} Redir ↗</span>`;
        statusClass = '3xx';
      } else if (res.status >= 400) {
        statusBadge = `<span class="badge-status badge-400" style="font-size:14px; font-weight:800;" title="${isEn ? 'HTTP Error:' : 'Erro HTTP:'} ${res.status} ${escapeHtml(res.statusText || '')}">${res.status} ${isEn ? 'Broken' : 'Quebrado'} ✕</span>`;
        statusClass = 'broken';
      } else {
        statusBadge = `<span class="badge-status" style="background:rgba(239,68,68,0.15); color:var(--danger); font-size:14px; border:1px solid var(--danger);" title="${escapeHtml(res.error || res.statusText || (isEn ? 'Network error' : 'Erro de rede'))}">${isEn ? 'Error / Timeout' : 'Erro / Timeout'}</span>`;
        statusClass = 'error';
      }
    }

    return `
      <tr data-zone="${l.zone}" data-type="${l.linkType}" data-status="${statusClass}" data-text="${escapeHtml(l.text.toLowerCase())}" data-url="${escapeHtml(l.url.toLowerCase())}">
        <td><span class="badge-status" style="background:var(--chip); border:1px solid var(--border); color:${zoneColor}; font-weight:700;">${zoneLabel}</span></td>
        <td>${statusBadge}</td>
        <td>
          <span style="font-size:14px; font-weight:700; color:${l.isSubdomain ? 'var(--warn)' : (l.isInternal ? 'var(--accent)' : 'var(--info)')};">
            ${l.isSubdomain ? (isEn ? 'Subdomain' : 'Subdomínio') : (l.isInternal ? (isEn ? 'Internal' : 'Interno') : (isEn ? 'External' : 'Externo'))}
          </span>
          ${l.isNofollow ? '<span style="font-size:14px; color:var(--warn); margin-left:3px;">(NF)</span>' : ''}
          ${l.isShadowDom ? `<span style="font-size:14px; background:rgba(147,51,234,0.15); color:var(--info); border:1px solid rgba(147,51,234,0.35); padding:1px 3px; border-radius:3px; margin-left:3px;" title="${isEn ? 'Link in Web Component / Shadow DOM' : 'Link em Web Component / Shadow DOM'}">Shadow</span>` : ''}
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
