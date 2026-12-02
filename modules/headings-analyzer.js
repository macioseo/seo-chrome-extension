// SEO Subtitles v2.0 - Headings & Hierarchy Analyzer Module
// Analyzes DOM headings H1-H6, validates hierarchy, detects skips and empty tags.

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

export function analyzeHeadings(lang = 'pt-BR') {
  const isEn = lang === 'en';
  const elements = deepQuerySelectorAll('h1, h2, h3, h4, h5, h6');
  const counts = { h1: 0, h2: 0, h3: 0, h4: 0, h5: 0, h6: 0 };
  const items = [];
  const issues = [];

  let previousLevel = 0;

  elements.forEach((el, index) => {
    const tagName = el.tagName.toUpperCase();
    const level = parseInt(tagName.charAt(1), 10);
    counts[tagName.toLowerCase()]++;

    const isShadowDom = Boolean(el.getRootNode() && el.getRootNode() !== document);
    const rawText = (el.textContent || '').replace(/[\t\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
    const isEmpty = rawText.length === 0;
    const isTooLong = rawText.length > 80;

    const itemIssues = [];

    // 1. Checa se o primeiro heading da página é H1
    if (index === 0 && level !== 1) {
      itemIssues.push(isEn ? `Page does not start with H1 (starts with ${tagName})` : `Página não inicia com H1 (inicia com ${tagName})`);
      issues.push(isEn ? `First heading is ${tagName} instead of H1` : `Primeiro heading é ${tagName} em vez de H1`);
    }

    // 2. Checa salto de hierarquia (ex: H1 -> H3 sem H2)
    if (previousLevel > 0 && level > previousLevel + 1) {
      const skipped = [];
      for (let s = previousLevel + 1; s < level; s++) {
        skipped.push('H' + s);
      }
      const issueStr = isEn
        ? `Hierarchy skip: skipped ${skipped.join(', ')} (jumped from H${previousLevel} to H${level})`
        : `Salto hierárquico: pulou ${skipped.join(', ')} (foi de H${previousLevel} para H${level})`;
      itemIssues.push(issueStr);
      issues.push(issueStr);
    }

    // 3. Checa heading vazio
    if (isEmpty) {
      itemIssues.push(isEn ? 'Empty heading (no text content)' : 'Heading vazio (sem conteúdo textual)');
      issues.push(isEn ? `Empty <${tagName}> tag found` : `Tag <${tagName}> vazia encontrada`);
    }

    // 4. Checa heading muito longo
    if (isTooLong) {
      itemIssues.push(isEn ? `Text too long (${rawText.length} characters)` : `Texto muito longo (${rawText.length} caracteres)`);
    }

    items.push({
      index: index + 1,
      tag: tagName,
      tagName,
      level,
      text: isEmpty ? (isEn ? '(Empty)' : '(Vazio)') : rawText,
      length: rawText.length,
      isShadowDom,
      issues: itemIssues,
      hasIssue: itemIssues.length > 0
    });

    previousLevel = level;
  });

  // Alertas globais de H1
  if (counts.h1 === 0) {
    issues.unshift(isEn ? 'CRITICAL: No <h1> found on this page' : 'CRÍTICO: Nenhum <h1> encontrado na página');
  } else if (counts.h1 > 1) {
    issues.push(isEn ? `WARNING: Multiple <h1> tags found (${counts.h1} tags)` : `ALERTA: Múltiplos <h1> encontrados (${counts.h1} tags)`);
  }

  // Status resumido para chip
  let chipStatus = 'good';
  let chipText = '✓ OK';
  if (counts.h1 === 0) {
    chipStatus = 'danger';
    chipText = '0 H1';
  } else if (counts.h1 > 1) {
    chipStatus = 'warn';
    chipText = `${counts.h1}x H1`;
  } else if (issues.length > 0) {
    chipStatus = 'warn';
    chipText = isEn ? '⚠️ Skip' : '⚠️ Salto';
  }

  return {
    total: elements.length,
    counts,
    items,
    issues,
    chipStatus,
    chipText,
    isHierarchyValid: issues.length === 0
  };
}

export function renderHeadingsHtml(analysis, lang = 'pt-BR') {
  const isEn = lang === 'en';
  const { counts, items, issues } = analysis;

  const shadowCount = items.filter(i => i.isShadowDom).length;

  let html = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <span class="audit-counter ${counts.h1 === 1 ? 'counter-good' : (counts.h1 === 0 ? 'counter-danger' : 'counter-warn')}">H1: ${counts.h1}</span>
        <span class="audit-counter counter-good">H2: ${counts.h2}</span>
        <span class="audit-counter counter-good">H3: ${counts.h3}</span>
        <span class="audit-counter" style="background:rgba(255,255,255,0.08);">H4: ${counts.h4}</span>
        <span class="audit-counter" style="background:rgba(255,255,255,0.08);">H5: ${counts.h5}</span>
        <span class="audit-counter" style="background:rgba(255,255,255,0.08);">H6: ${counts.h6}</span>
        ${shadowCount > 0 ? `<span class="audit-counter" style="background:var(--chip); color:var(--accent); border:1px solid var(--border);" title="${isEn ? 'Encapsulated in Web Components / Shadow DOM' : 'Encapsulados em Web Components / Shadow DOM'}">🔮 ${shadowCount} Shadow DOM</span>` : ''}
      </div>
      <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
        <button type="button" class="action-btn action-btn-secondary" id="btn-toggle-headings-hl" style="font-size:14px; padding:4px 10px; cursor:pointer;" title="${isEn ? 'Highlight H1-H6 tags with colored outlines and badges directly on the page' : 'Destacar tags H1-H6 com contornos e badges coloridos diretamente na página'}">
          ${isEn ? '🎨 Highlight Headings on Page' : '🎨 Destacar Headings na Página'}
        </button>
        <div style="font-size:14px; font-weight:700;">
          Total: ${items.length} Headings | 
          ${issues.length === 0 
            ? `<span style="color:var(--good)">${isEn ? '✓ Perfect Hierarchy' : '✓ Hierarquia Perfeita'}</span>` 
            : `<span style="color:var(--warn)">⚠️ ${issues.length} ${isEn ? 'Issue(s) Detected' : 'Problema(s) Detectado(s)'}</span>`}
        </div>
      </div>
    </div>
  `;

  if (issues.length > 0) {
    html += `
      <div style="background:rgba(239,68,68,0.1); border:1px solid var(--danger); border-radius:8px; padding:10px 14px; margin-bottom:14px; font-size:14px; color:var(--danger);">
        <strong>${isEn ? 'Hierarchy Issues Found:' : 'Problemas Encontrados na Hierarquia:'}</strong>
        <ul style="margin:4px 0 0 16px; line-height:1.4;">
          ${issues.map(iss => `<li>${escapeHtml(iss)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  if (items.length === 0) {
    return html + `<div style="color:var(--danger); font-size:14px;">${isEn ? 'No heading tags (H1 through H6) were found in the DOM of this page.' : 'Nenhuma tag de cabeçalho (H1 a H6) foi encontrada no DOM desta página.'}</div>`;
  }

  html += '<div class="headings-tree-list">';
  items.forEach(item => {
    const indentPx = (item.level - 1) * 18;
    const badgeColor = item.level === 1 ? 'var(--warn)' : (item.level === 2 ? 'var(--accent)' : (item.level === 3 ? 'var(--good)' : 'var(--text-2)'));
    
    html += `
      <div class="heading-tree-item ${item.hasIssue ? 'heading-has-issue' : ''}" style="margin-left:${indentPx}px;">
        <span class="heading-tag-pill" style="border-color:${badgeColor}; color:${badgeColor};">[${item.tag}]</span>
        <span class="heading-text-content ${item.text === '(Vazio)' || item.text === '(Empty)' ? 'heading-empty' : ''}">${escapeHtml(item.text)}</span>
        ${item.isShadowDom ? `<span style="font-size:14px; background:var(--chip); color:var(--accent); border:1px solid var(--border); padding:1px 4px; border-radius:3px; margin-right:4px;" title="${isEn ? 'Heading encapsulated in Web Component / Shadow DOM' : 'Heading encapsulado em Web Component / Shadow DOM'}">Shadow DOM</span>` : ''}
        <span class="heading-char-count">${item.length}ch</span>
        ${item.hasIssue ? `<span class="heading-issue-badge" title="${escapeHtml(item.issues.join(' | '))}">⚠️ ${escapeHtml(item.issues[0])}</span>` : ''}
      </div>
    `;
  });
  html += '</div>';

  return html;
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
