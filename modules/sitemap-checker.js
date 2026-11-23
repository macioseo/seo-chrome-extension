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

export function renderSitemapHtml(result, llmsResult) {
  if (!result) {
    return '<div style="color:var(--text-muted); padding:10px;">Verificando sitemaps e contexto para IA (/llms.txt)...</div>';
  }

  const { listed, sitemapUrl, checkedSitemaps, totalUrlsScanned, error } = result;

  let html = `
    <!-- Card 1: Sitemap Presença -->
    <div class="audit-card" style="margin-bottom:14px;">
      <div class="audit-card-title">
        <span>Diagnóstico de Presença em Sitemap XML</span>
        <span class="audit-counter ${listed ? 'counter-good' : 'counter-danger'}">
          ${listed ? '✓ URL LISTADA NO SITEMAP' : '✕ NÃO ENCONTRADA NO SITEMAP'}
        </span>
      </div>
      <div class="audit-card-value">
        ${listed ? `
          <div style="color:var(--good); font-weight:600; margin-bottom:6px;">
            A URL atual foi localizada com sucesso no seguinte arquivo de sitemap:
          </div>
          <div style="background:var(--chip); border:1px solid var(--border); padding:8px 12px; border-radius:6px; font-family:monospace; font-size:14px; color:var(--accent);">
            <a href="${escapeHtml(sitemapUrl)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none;">${escapeHtml(sitemapUrl)} ↗</a>
          </div>
        ` : `
          <div style="color:var(--danger); font-weight:600; margin-bottom:6px;">
            Atenção: A URL atual não foi encontrada nos arquivos de sitemap analisados a partir do robots.txt.
          </div>
          <p style="font-size:14px; color:var(--text-muted); line-height:1.4;">
            Páginas canônicas importantes devem estar declaradas em um <code>sitemap.xml</code> para facilitar a descoberta e o crawl do Googlebot.
          </p>
        `}
      </div>
    </div>

    <!-- Card 2: Validação Agentic & AI Search (/llms.txt) -->
    <div class="audit-card" style="margin-bottom:14px;">
      <div class="audit-card-title">
        <span>Busca por IA & Agentic SEO (/llms.txt)</span>
        <span class="audit-counter ${llmsResult?.exists ? 'counter-good' : 'counter-warn'}">
          ${llmsResult?.exists ? '✓ /llms.txt DETECTADO' : '⚠️ /llms.txt AUSENTE'}
        </span>
      </div>
      <div class="audit-card-value">
        ${llmsResult?.exists ? `
          <div style="display:flex; flex-direction:column; gap:6px; font-size:14px; line-height:1.4;">
            <div style="color:var(--good); font-weight:700;">
              ✓ O domínio possui arquivo <code>/llms.txt</code> ativo para agentes autônomos e busca generativa!
            </div>
            <div><strong>Título Declarado:</strong> ${escapeHtml(llmsResult.title)}</div>
            ${llmsResult.summary ? `<div><strong>Sumário:</strong> <em>"${escapeHtml(llmsResult.summary)}"</em></div>` : ''}
            <div style="display:flex; gap:10px; margin-top:6px; flex-wrap:wrap; align-items:center;">
              <a href="${escapeHtml(llmsResult.url)}" target="_blank" rel="noopener" class="action-btn action-btn-secondary" style="font-size:var(--fs-small); padding:4px 10px; min-height:var(--target-secondary); text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                📄 Abrir /llms.txt (${(llmsResult.charCount || 0).toLocaleString()} chars) ↗
              </a>
              ${llmsResult.hasFullTxt ? `
                <a href="${escapeHtml(llmsResult.fullUrl)}" target="_blank" rel="noopener" class="action-btn action-btn-secondary" style="font-size:var(--fs-small); padding:4px 10px; min-height:var(--target-secondary); text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                  📚 Abrir /llms-full.txt ↗
                </a>
              ` : '<span style="font-size:var(--fs-small); color:var(--text-2); align-self:center;">(Sem /llms-full.txt)</span>'}
            </div>
          </div>
        ` : `
          <div style="font-size:var(--fs-small); line-height:var(--lh-body);">
            <div style="color:var(--warn); font-weight:700; margin-bottom:4px;">
              Nenhum arquivo <code>/llms.txt</code> encontrado na raiz do domínio (HTTP ${llmsResult?.status || 404}).
            </div>
            <p style="color:var(--text-2); margin-bottom:8px;">
              O padrão <code>/llms.txt</code> orienta motores de busca por IA e agentes (ChatGPT Search, Perplexity, Gemini e Claude) com contexto curado em Markdown sobre o conteúdo do seu site.
            </p>
            <a href="https://llmstxt.org/" target="_blank" rel="noopener" class="action-btn action-btn-secondary" style="font-size:var(--fs-small); padding:6px 12px; min-height:var(--target-secondary); text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
              🌐 Ver especificação oficial em llmstxt.org ↗
            </a>
          </div>
        `}
      </div>
    </div>

    <!-- Card 3: Sitemaps Analisados -->
    <div class="audit-card">
      <div class="audit-card-title">
        <span>Sitemaps Analisados (${checkedSitemaps ? checkedSitemaps.length : 0})</span>
        <span class="audit-counter" style="background:var(--chip); color:var(--text);">
          URLs Escaneadas: ${totalUrlsScanned || 0}
        </span>
      </div>
      <div class="audit-card-value">
        ${checkedSitemaps && checkedSitemaps.length > 0 ? `
          <ul style="padding-left:18px; font-size:14px; line-height:1.6; margin-top:4px;">
            ${checkedSitemaps.map(s => `
              <li>
                <a href="${escapeHtml(s)}" target="_blank" rel="noopener" style="color:${s === sitemapUrl ? 'var(--good)' : 'var(--text-main)'}; text-decoration:none;">
                  ${escapeHtml(s)} ${s === sitemapUrl ? '<strong>(Contém esta página ✓)</strong>' : ''}
                </a>
              </li>
            `).join('')}
          </ul>
        ` : '<span style="color:var(--text-muted)">Nenhum sitemap encontrado no robots.txt ou nos caminhos padrões.</span>'}
      </div>
    </div>
  `;

  return html;
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
