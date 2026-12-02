// Maciota Technical SEO v2.6.7 - On-Page History & Diff Engine
// Compares current page metadata and DOM structure against local snapshots of previous visits.
// Stored locally in chrome.storage.local without any external network transfer.

const STORAGE_KEY = 'maciota_history_snapshots';
const MAX_SNAPSHOTS_STORED = 400; // LRU cap to ensure zero storage quota pressure

export function normalizeUrlKey(url) {
  try {
    const u = new URL(url);
    let key = u.origin + u.pathname;
    if (key.endsWith('/') && key.length > (u.origin.length + 1)) {
      key = key.slice(0, -1);
    }
    return key.toLowerCase();
  } catch (_) {
    return String(url || '').toLowerCase();
  }
}

export function buildCurrentSnapshot(state, currentUrl = window.location.href) {
  const date = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

  let firstH1 = '';
  if (state.headingsAnalysis?.items && state.headingsAnalysis.items.length > 0) {
    const h1Item = state.headingsAnalysis.items.find(h => h.level === 1);
    firstH1 = h1Item ? h1Item.text : '';
  } else if (Array.isArray(state.h1List) && state.h1List.length > 0) {
    firstH1 = state.h1List[0] || '';
  } else {
    const domH1 = document.querySelector('h1');
    firstH1 = domH1 ? (domH1.textContent || '').trim().replace(/\s+/g, ' ') : '';
  }

  const titleStr = typeof state.title === 'string' ? state.title : (state.title?.text || document.title || '');
  const descStr = typeof state.description === 'string' ? state.description : (state.description?.text || '');
  const canonicalStr = typeof state.canonical === 'string' ? state.canonical : (state.canonical?.url || '');

  const directives = state.metaRobots?.directives;
  const metaRobotsText = Array.isArray(directives) && directives.length > 0
    ? directives.join(', ')
    : (state.robots || state.metaRobots?.content || 'index, follow (padrão)');

  let wordCount = state.wordCountComp?.renderedWords ?? state.editorial?.wordCount ?? state.wordCount ?? null;
  if (wordCount === null) {
    const bodyText = (document.body?.innerText || '').trim();
    wordCount = bodyText ? bodyText.split(/\s+/).filter(Boolean).length : 0;
  }

  const headingsTotal = state.headingsAnalysis?.items?.length ?? document.querySelectorAll('h1, h2, h3, h4, h5, h6').length;
  const linksTotal = state.linksAnalysis?.counts?.total ?? document.querySelectorAll('a[href]').length;
  const imagesMissingAlt = state.images?.missingAlt ?? document.querySelectorAll('img:not([alt]), img[alt=""]').length;

  return {
    url: currentUrl,
    timestamp: Date.now(),
    isoDate,
    fields: {
      status: state.status || state.httpStatus || 200,
      title: titleStr,
      titleLength: state.titleLength ?? state.title?.length ?? titleStr.length,
      description: descStr,
      descLength: state.descriptionLength ?? state.description?.length ?? descStr.length,
      canonical: canonicalStr,
      metaRobots: metaRobotsText,
      firstH1: firstH1 || '(Sem H1)',
      wordCount,
      headingsTotal,
      linksTotal,
      imagesMissingAlt
    }
  };
}

export function compareSnapshots(refSnapshot, curSnapshot) {
  if (!refSnapshot || !refSnapshot.fields || !curSnapshot || !curSnapshot.fields) {
    return { hasChanges: false, totalChanges: 0, diffs: [] };
  }

  const rf = refSnapshot.fields;
  const cf = curSnapshot.fields;

  const definitions = [
    { key: 'title', label: 'Meta Title', critical: 'warn' },
    { key: 'description', label: 'Meta Description', critical: 'info' },
    { key: 'canonical', label: 'URL Canônica (rel="canonical")', critical: 'danger' },
    { key: 'metaRobots', label: 'Diretivas Robots (noindex/nofollow)', critical: 'danger' },
    { key: 'firstH1', label: 'Heading Principal (H1)', critical: 'warn' },
    { key: 'status', label: 'Status HTTP', critical: 'danger' },
    { key: 'wordCount', label: 'Total de Palavras no Conteúdo', critical: 'info' },
    { key: 'headingsTotal', label: 'Total de Headings (H1–H6)', critical: 'info' },
    { key: 'linksTotal', label: 'Total de Links Extraídos', critical: 'info' },
    { key: 'imagesMissingAlt', label: 'Imagens Sem Atributo ALT', critical: 'warn' }
  ];

  const diffs = [];
  let totalChanges = 0;

  definitions.forEach(def => {
    const prevVal = rf[def.key] !== undefined ? rf[def.key] : '';
    const curVal = cf[def.key] !== undefined ? cf[def.key] : '';

    const isDifferent = String(prevVal).trim() !== String(curVal).trim();
    if (isDifferent) totalChanges++;

    let changeNote = 'Inalterado';
    if (isDifferent) {
      if (def.key === 'wordCount') {
        const diffNum = Number(curVal) - Number(prevVal);
        changeNote = diffNum > 0 ? `+${diffNum} palavras` : `${diffNum} palavras`;
      } else if (def.key === 'canonical') {
        changeNote = '⚠️ CANONICAL ALTERADA';
      } else if (def.key === 'metaRobots') {
        changeNote = '⚠️ DIRETIVAS ALTERADAS';
      } else if (def.key === 'status') {
        changeNote = '⚠️ STATUS HTTP MUDOU';
      } else {
        changeNote = 'MODIFICADO';
      }
    }

    diffs.push({
      key: def.key,
      label: def.label,
      previous: prevVal,
      current: curVal,
      isDifferent,
      critical: isDifferent ? def.critical : 'ok',
      changeNote
    });
  });

  return {
    hasChanges: totalChanges > 0,
    totalChanges,
    diffs
  };
}

export async function getStoredHistory(currentUrl) {
  return new Promise((resolve) => {
    try {
      const urlKey = normalizeUrlKey(currentUrl);
      chrome.storage.local.get([STORAGE_KEY], (res) => {
        const store = res[STORAGE_KEY] || {};
        resolve(store[urlKey] || null);
      });
    } catch (_) {
      resolve(null);
    }
  });
}

export async function recordSnapshotAndGetDiff(state, currentUrl = window.location.href) {
  return new Promise((resolve) => {
    try {
      const urlKey = normalizeUrlKey(currentUrl);
      const currentSnap = buildCurrentSnapshot(state, currentUrl);

      chrome.storage.local.get([STORAGE_KEY], (res) => {
        const store = res[STORAGE_KEY] || {};
        const existing = store[urlKey];

        if (!existing || !existing.reference) {
          // Primeira visita nesta URL
          const newEntry = {
            url: currentUrl,
            firstVisited: currentSnap.isoDate,
            lastVisited: currentSnap.isoDate,
            visitCount: 1,
            reference: currentSnap
          };
          store[urlKey] = newEntry;

          // Trim se exceder o limite de armazenamento
          pruneStoreIfFull(store);
          chrome.storage.local.set({ [STORAGE_KEY]: store }, () => {
            resolve({
              isFirstVisit: true,
              hasChanges: false,
              totalChanges: 0,
              reference: currentSnap,
              current: currentSnap,
              diffs: [],
              lastVisit: currentSnap.isoDate,
              visitCount: 1
            });
          });
        } else {
          // Visita subsequente: compara contra a referência
          const comparison = compareSnapshots(existing.reference, currentSnap);
          existing.lastVisited = currentSnap.isoDate;
          existing.visitCount = (existing.visitCount || 1) + 1;
          store[urlKey] = existing;

          chrome.storage.local.set({ [STORAGE_KEY]: store }, () => {
            resolve({
              isFirstVisit: false,
              hasChanges: comparison.hasChanges,
              totalChanges: comparison.totalChanges,
              reference: existing.reference,
              current: currentSnap,
              diffs: comparison.diffs,
              lastVisit: existing.reference.isoDate,
              visitCount: existing.visitCount
            });
          });
        }
      });
    } catch (err) {
      resolve({
        isFirstVisit: false,
        hasChanges: false,
        totalChanges: 0,
        diffs: [],
        error: err.message
      });
    }
  });
}

export async function resetReferenceBaseline(state, currentUrl = window.location.href) {
  return new Promise((resolve) => {
    try {
      const urlKey = normalizeUrlKey(currentUrl);
      const newRefSnap = buildCurrentSnapshot(state, currentUrl);

      chrome.storage.local.get([STORAGE_KEY], (res) => {
        const store = res[STORAGE_KEY] || {};
        const existing = store[urlKey] || { url: currentUrl, visitCount: 1 };
        existing.reference = newRefSnap;
        existing.lastReset = newRefSnap.isoDate;
        store[urlKey] = existing;

        chrome.storage.local.set({ [STORAGE_KEY]: store }, () => {
          resolve({
            success: true,
            isFirstVisit: false,
            hasChanges: false,
            totalChanges: 0,
            reference: newRefSnap,
            current: newRefSnap,
            diffs: compareSnapshots(newRefSnap, newRefSnap).diffs,
            lastVisit: newRefSnap.isoDate,
            visitCount: existing.visitCount || 1
          });
        });
      });
    } catch (err) {
      resolve({ success: false, error: err.message });
    }
  });
}

function pruneStoreIfFull(store) {
  const keys = Object.keys(store);
  if (keys.length > MAX_SNAPSHOTS_STORED) {
    const sorted = keys.map(k => ({ k, t: store[k]?.reference?.timestamp || 0 }))
      .sort((a, b) => a.t - b.t);
    const toRemove = sorted.slice(0, keys.length - MAX_SNAPSHOTS_STORED);
    toRemove.forEach(item => {
      delete store[item.k];
    });
  }
}

export function renderDiffTabHtml(diffData, lang = 'pt-BR') {
  const isEn = lang === 'en';
  if (!diffData) {
    return `<div style="color:var(--text-muted); padding:10px;">${isEn ? 'Computing on-page change history...' : 'Calculando histórico de alterações on-page...'}</div>`;
  }

  const { isFirstVisit, hasChanges, totalChanges, diffs, lastVisit, visitCount } = diffData;

  let html = `
    <!-- Card de Cabeçalho do Diff -->
    <div class="audit-card" style="margin-bottom:14px;">
      <div class="audit-card-title" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <span>
          <strong>${isEn ? 'On-Page Historical Change Comparator' : 'Comparador Histórico de Mudanças On-Page'}</strong>
          <span class="audit-counter ${hasChanges ? 'counter-danger' : 'counter-good'}" style="margin-left:6px;">
            ${isFirstVisit ? (isEn ? '1st Audit (Baseline Saved)' : '1ª Auditoria (Baseline Gravado)') : (hasChanges ? `⚠️ ${totalChanges} ${isEn ? 'Change(s)' : 'Alteração(ões)'}` : (isEn ? '✓ 100% Unchanged' : '✓ 100% Inalterado'))}
          </span>
        </span>
        <div style="display:flex; gap:8px; align-items:center;">
          <button type="button" class="action-btn action-btn-secondary" id="btn-reset-diff-baseline" style="font-size:var(--fs-small); padding:6px 12px; min-height:var(--target-secondary); cursor:pointer; display:inline-flex; align-items:center; gap:6px;" title="${isEn ? 'Set current page data as the new baseline for future comparisons' : 'Definir os dados atuais da página como o novo ponto de partida para futuras comparações'}">
            ${isEn ? '💾 Update Reference Snapshot' : '💾 Atualizar Snapshot de Referência'}
          </button>
        </div>
      </div>
      <div class="audit-card-value" style="font-size:var(--fs-small); line-height:var(--lh-body);">
        <div style="display:flex; gap:16px; flex-wrap:wrap; margin-bottom:8px;">
          <div>${isEn ? 'Reference Point:' : 'Ponto de Referência:'} <strong>${escapeHtml(lastVisit || (isEn ? 'Today' : 'Hoje'))}</strong></div>
          <div>${isEn ? 'Audits on this URL:' : 'Auditorias nesta URL:'} <strong>${visitCount || 1}x</strong></div>
          <div>${isEn ? 'Storage:' : 'Armazenamento:'} <span style="color:var(--good); font-weight:600;">${isEn ? 'Local &amp; Private (chrome.storage)' : 'Local e Seguro (chrome.storage)'}</span></div>
        </div>
        ${isFirstVisit ? `
          <div style="background:var(--chip); border-left:3px solid var(--accent); padding:10px 14px; border-radius:var(--radius); color:var(--text); margin-top:6px;">
            ℹ️ ${isEn
              ? '<strong>First visit recorded for this page!</strong> Current metatags, canonical, robots, and content structure have been saved locally. Future audits on this URL will automatically highlight any on-page changes here.'
              : '<strong>Primeira visita registrada nesta página!</strong> O snapshot atual de metatags, canonical, robots e estrutura de conteúdo foi gravado no navegador. Em auditorias futuras nesta mesma URL, qualquer alteração on-page será comparada e destacada automaticamente nesta aba.'}
          </div>
        ` : (hasChanges ? `
          <div style="background:var(--chip); border-left:3px solid var(--danger); padding:10px 14px; border-radius:var(--radius); color:var(--danger); margin-top:6px;">
            🚨 ${isEn
              ? `<strong>Attention:</strong> <strong>${totalChanges} change(s)</strong> detected in on-page elements since the visit saved on <strong>${escapeHtml(lastVisit)}</strong>. Review the comparison table below to verify if changes were intentional.`
              : `<strong>Atenção:</strong> Foram detectadas <strong>${totalChanges} alterações</strong> nos elementos on-page desde a visita gravada em <strong>${escapeHtml(lastVisit)}</strong>. Revise a tabela comparativa abaixo para auditar se as mudanças foram planejadas.`}
          </div>
        ` : `
          <div style="background:var(--chip); border-left:3px solid var(--good); padding:10px 14px; border-radius:var(--radius); color:var(--good); margin-top:6px;">
            ✓ ${isEn
              ? `<strong>Identical page:</strong> No on-page changes detected. Meta Title, Description, Canonical, Robots, H1, and counts match the reference from <strong>${escapeHtml(lastVisit)}</strong>.`
              : `<strong>Página idêntica:</strong> Nenhuma alteração on-page foi detectada. Meta Title, Description, Canonical, Robots, H1 e contagens continuam idênticos à referência de <strong>${escapeHtml(lastVisit)}</strong>.`}
          </div>
        `)}
      </div>
    </div>
  `;

  if (!isFirstVisit && diffs && diffs.length > 0) {
    html += `
      <div class="audit-card">
        <div class="audit-card-title">
          <span>${isEn ? 'On-Page Comparison Table (Side-by-Side Diff)' : 'Tabela Comparativa On-Page (Diff Lado a Lado)'}</span>
          <span style="font-size:var(--fs-small); color:var(--text-2); font-weight:var(--fw-regular);">${isEn ? 'Highlighted rows indicate changes' : 'Linhas destacadas indicam modificações'}</span>
        </div>
        <div class="audit-card-value" style="margin-top:8px;">
          <table class="audit-table">
            <thead>
              <tr>
                <th style="width:22%;">${isEn ? 'Parameter' : 'Parâmetro'}</th>
                <th style="width:34%;">${isEn ? 'Previous Visit' : 'Visita Anterior'} (${escapeHtml(lastVisit)})</th>
                <th style="width:34%;">${isEn ? 'Current Visit (Now)' : 'Visita Atual (Agora)'}</th>
                <th style="width:10%;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${diffs.map(d => {
                let badgeClass = 'counter-good';
                let badgeText = '✓ OK';
                let rowBg = '';

                if (d.isDifferent) {
                  if (d.critical === 'danger') {
                    badgeClass = 'counter-danger';
                    badgeText = isEn ? '🚨 CRITICAL' : '🚨 CRÍTICO';
                    rowBg = 'background:rgba(239,68,68,0.1);';
                  } else if (d.critical === 'warn') {
                    badgeClass = 'counter-warn';
                    badgeText = isEn ? '⚠️ CHANGED' : '⚠️ ALTERADO';
                    rowBg = 'background:rgba(245,158,11,0.1);';
                  } else {
                    badgeClass = 'counter-good';
                    badgeText = isEn ? 'ℹ️ UPDATED' : 'ℹ️ MUDOU';
                    rowBg = 'background:rgba(56,189,248,0.08);';
                  }
                }

                const formatDiffVal = (v) => (v !== undefined && v !== null && v !== '')
                  ? escapeHtml(String(v))
                  : `<em style="color:var(--text-2)">${isEn ? '(Empty)' : '(Vazio)'}</em>`;

                const diffLabelMap = {
                  'URL Canônica (rel="canonical")': 'Canonical URL (rel="canonical")',
                  'Diretivas Robots (noindex/nofollow)': 'Robots Directives (noindex/nofollow)',
                  'Heading Principal (H1)': 'Primary Heading (H1)',
                  'Contagem de Headings (H1-H6)': 'Headings Count (H1-H6)',
                  'Contagem de Links': 'Links Count',
                  'Schemas Estruturados': 'Structured Schemas'
                };
                const displayLabel = isEn ? (diffLabelMap[d.label] || d.label) : d.label;

                return `
                  <tr style="${rowBg}">
                    <td><strong>${escapeHtml(displayLabel)}</strong></td>
                    <td style="word-break:break-word; font-size:var(--fs-small); color:${d.isDifferent ? 'var(--text-2)' : 'var(--text)'};">
                      ${formatDiffVal(d.previous)}
                    </td>
                    <td style="word-break:break-word; font-size:var(--fs-small); font-weight:${d.isDifferent ? 'var(--fw-strong)' : 'var(--fw-regular)'}; color:${d.isDifferent ? 'var(--accent)' : 'var(--text)'};">
                      ${formatDiffVal(d.current)}
                    </td>
                    <td>
                      <span class="audit-counter ${badgeClass}" style="white-space:nowrap; font-size:var(--fs-small);">
                        ${badgeText}
                      </span>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  return html;
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
