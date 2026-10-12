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

export function renderSitemapHtml(result) {
  if (!result) {
    return '<div style="color:var(--text-muted); padding:10px;">Verificando sitemaps da página...</div>';
  }

  const { listed, sitemapUrl, checkedSitemaps, totalUrlsScanned, error } = result;

  let html = `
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
          <div style="background:rgba(0,0,0,0.3); padding:8px 12px; border-radius:6px; font-family:monospace; font-size:12px; color:var(--accent);">
            <a href="${escapeHtml(sitemapUrl)}" target="_blank" rel="noopener" style="color:var(--accent); text-decoration:none;">${escapeHtml(sitemapUrl)} ↗</a>
          </div>
        ` : `
          <div style="color:var(--danger); font-weight:600; margin-bottom:6px;">
            Atenção: A URL atual não foi encontrada nos arquivos de sitemap analisados a partir do robots.txt.
          </div>
          <p style="font-size:12px; color:var(--text-muted); line-height:1.4;">
            Páginas canônicas importantes devem estar declaradas em um <code>sitemap.xml</code> para facilitar a descoberta e o crawl do Googlebot.
          </p>
        `}
      </div>
    </div>

    <div class="audit-card">
      <div class="audit-card-title">
        <span>Sitemaps Analisados (${checkedSitemaps ? checkedSitemaps.length : 0})</span>
        <span class="audit-counter" style="background:rgba(255,255,255,0.08);">
          URLs Escaneadas: ${totalUrlsScanned || 0}
        </span>
      </div>
      <div class="audit-card-value">
        ${checkedSitemaps && checkedSitemaps.length > 0 ? `
          <ul style="padding-left:18px; font-size:12px; line-height:1.6; margin-top:4px;">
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
