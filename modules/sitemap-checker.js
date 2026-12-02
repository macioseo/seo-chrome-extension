// SEO Subtitles v2.0 - Sitemap Checker Module
// Communicates with background worker to inspect robots.txt, sitemaps, and sitemap index.

export function requestSitemapCheck(currentUrl, callback) {
  try {
    chrome.runtime.sendMessage({ action: 'CHECK_PAGE_SITEMAP', url: currentUrl }, (response) => {
      if (chrome.runtime.lastError || !response) {
        callback({ listed: false, error: 'Erro de comunicação', checkedSitemaps: [] });
      } else {
        callback(response);
      }
    });
  } catch (e) {
    callback({ listed: false, error: e.message, checkedSitemaps: [] });
  }
}

export function renderSitemapHtml(result, llmsResult, lang = 'pt-BR') {
  const isEn = lang === 'en';
  if (!result) {
    return `<div style="color:var(--text-muted); padding:10px;">${isEn ? 'Checking sitemaps and AI context (/llms.txt)...' : 'Verificando sitemaps e contexto para IA (/llms.txt)...'}</div>`;
  }

  const { listed, sitemapUrl, checkedSitemaps, totalUrlsScanned } = result;

  let html = `
    <!-- Card 1: Sitemap Presença -->
    <div class="audit-card" style="margin-bottom:14px;">
      <div class="audit-card-title">
        <span>${isEn ? 'XML Sitemap Presence Diagnosis' : 'Diagnóstico de Presença em Sitemap XML'}</span>
        <span class="audit-counter ${listed ? 'counter-good' : 'counter-danger'}">
          ${listed ? (isEn ? '✓ URL LISTED IN SITEMAP' : '✓ URL LISTADA NO SITEMAP') : (isEn ? '✕ NOT FOUND IN SITEMAP' : '✕ NÃO ENCONTRADA NO SITEMAP')}
        </span>
      </div>
      <div class="audit-card-value">
        ${listed ? `
          <div style="color:var(--good); font-weight:600; margin-bottom:6px;">
            ${isEn ? 'The current URL was successfully found in the following sitemap file:' : 'A URL atual foi localizada com sucesso no seguinte arquivo de sitemap:'}
          </div>
          <div style="background:var(--chip); border:1px solid var(--border); padding:8px 12px; border-radius:6px; font-family:monospace; font-size:14px; color:var(--accent);">
            <a href="${escapeHtml(sitemapUrl)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none;">${escapeHtml(sitemapUrl)} ↗</a>
          </div>
        ` : `
          <div style="color:var(--danger); font-weight:600; margin-bottom:6px;">
            ${isEn ? 'Warning: Current URL was not found in the sitemaps analyzed from robots.txt.' : 'Atenção: A URL atual não foi encontrada nos arquivos de sitemap analisados a partir do robots.txt.'}
          </div>
          <p style="font-size:14px; color:var(--text-muted); line-height:1.4;">
            ${isEn ? 'Important canonical pages should be listed in a <code>sitemap.xml</code> to facilitate discovery and Googlebot crawling.' : 'Páginas canônicas importantes devem estar declaradas em um <code>sitemap.xml</code> para facilitar a descoberta e o crawl do Googlebot.'}
          </p>
        `}
      </div>
    </div>

    <!-- Card 2: Validação Agentic & AI Search (/llms.txt) -->
    <div class="audit-card" style="margin-bottom:14px;">
      <div class="audit-card-title">
        <span>${isEn ? 'AI Search &amp; Agentic SEO (/llms.txt)' : 'Busca por IA &amp; Agentic SEO (/llms.txt)'}</span>
        <span class="audit-counter ${llmsResult?.exists ? 'counter-good' : 'counter-warn'}">
          ${llmsResult?.exists ? (isEn ? '✓ /llms.txt DETECTED' : '✓ /llms.txt DETECTADO') : (isEn ? '⚠️ /llms.txt MISSING' : '⚠️ /llms.txt AUSENTE')}
        </span>
      </div>
      <div class="audit-card-value">
        ${llmsResult?.exists ? `
          <div style="display:flex; flex-direction:column; gap:6px; font-size:14px; line-height:1.4;">
            <div style="color:var(--good); font-weight:700;">
              ✓ ${isEn ? 'This domain has an active <code>/llms.txt</code> file for autonomous agents and generative search!' : 'O domínio possui arquivo <code>/llms.txt</code> ativo para agentes autônomos e busca generativa!'}
            </div>
            <div><strong>${isEn ? 'Declared Title:' : 'Título Declarado:'}</strong> ${escapeHtml(isEn && llmsResult.title === 'Título não especificado (# )' ? 'Title not specified (# )' : llmsResult.title)}</div>
            ${llmsResult.summary ? `<div><strong>${isEn ? 'Summary:' : 'Sumário:'}</strong> <em>"${escapeHtml(isEn && llmsResult.summary === 'Sumário de contexto não especificado (> )' ? 'Context summary not specified (> )' : llmsResult.summary)}"</em></div>` : ''}
            <div style="display:flex; gap:10px; margin-top:6px; flex-wrap:wrap; align-items:center;">
              <a href="${escapeHtml(llmsResult.url)}" target="_blank" rel="noopener" class="action-btn action-btn-secondary" style="font-size:var(--fs-small); padding:4px 10px; min-height:var(--target-secondary); text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                📄 ${isEn ? 'Open' : 'Abrir'} /llms.txt (${(llmsResult.charCount || 0).toLocaleString()} chars) ↗
              </a>
              ${llmsResult.hasFullTxt ? `
                <a href="${escapeHtml(llmsResult.fullUrl)}" target="_blank" rel="noopener" class="action-btn action-btn-secondary" style="font-size:var(--fs-small); padding:4px 10px; min-height:var(--target-secondary); text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                  📚 ${isEn ? 'Open' : 'Abrir'} /llms-full.txt ↗
                </a>
              ` : `<span style="font-size:var(--fs-small); color:var(--text-2); align-self:center;">(${isEn ? 'No' : 'Sem'} /llms-full.txt)</span>`}
            </div>
          </div>
        ` : `
          <div style="font-size:var(--fs-small); line-height:var(--lh-body);">
            <div style="color:var(--warn); font-weight:700; margin-bottom:4px;">
              ${isEn ? `No <code>/llms.txt</code> file found at domain root (HTTP ${llmsResult?.status || 404}).` : `Nenhum arquivo <code>/llms.txt</code> encontrado na raiz do domínio (HTTP ${llmsResult?.status || 404}).`}
            </div>
            <p style="color:var(--text-2); margin-bottom:8px;">
              ${isEn ? 'The <code>/llms.txt</code> standard guides AI search engines and agents with curated Markdown context about your site.' : 'O padrão <code>/llms.txt</code> orienta motores de busca por IA e agentes (ChatGPT Search, Perplexity, Gemini e Claude) com contexto curado em Markdown sobre o conteúdo do seu site.'}
            </p>
            <a href="https://llmstxt.org/" target="_blank" rel="noopener" class="action-btn action-btn-secondary" style="font-size:var(--fs-small); padding:6px 12px; min-height:var(--target-secondary); text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
              🌐 ${isEn ? 'View official spec at llmstxt.org ↗' : 'Ver especificação oficial em llmstxt.org ↗'}
            </a>
          </div>
        `}
      </div>
    </div>

    <!-- Card 3: Sitemaps Analisados -->
    <div class="audit-card">
      <div class="audit-card-title">
        <span>${isEn ? 'Analyzed Sitemaps' : 'Sitemaps Analisados'} (${checkedSitemaps ? checkedSitemaps.length : 0})</span>
        <span class="audit-counter" style="background:var(--chip); color:var(--text);">
          ${isEn ? 'URLs Scanned:' : 'URLs Escaneadas:'} ${totalUrlsScanned || 0}
        </span>
      </div>
      <div class="audit-card-value">
        ${checkedSitemaps && checkedSitemaps.length > 0 ? `
          <ul style="padding-left:18px; font-size:14px; line-height:1.6; margin-top:4px;">
            ${checkedSitemaps.map(s => `
              <li>
                <a href="${escapeHtml(s)}" target="_blank" rel="noopener" style="color:${s === sitemapUrl ? 'var(--good)' : 'var(--text-main)'}; text-decoration:none;">
                  ${escapeHtml(s)} ${s === sitemapUrl ? `<strong>(${isEn ? 'Contains this page' : 'Contém esta página'} ✓)</strong>` : ''}
                </a>
              </li>
            `).join('')}
          </ul>
        ` : `<span style="color:var(--text-muted)">${isEn ? 'No sitemap found in robots.txt or default paths.' : 'Nenhum sitemap encontrado no robots.txt ou nos caminhos padrões.'}</span>`}
      </div>
    </div>
  `;

  return html;
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
