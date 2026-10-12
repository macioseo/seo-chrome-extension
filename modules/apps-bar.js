// SEO Subtitles v2.0 - Apps Bar Module
// Renders the secondary floating toolbar for fast SEO Apps integration:
// GSC, GA4, Ahrefs, Semrush, Botify, and Screaming Frog CLI.
// Loaded ONLY when user has enabled "showAppsBar".

export function renderAppsBar(targetWrapper, currentUrl, showToast) {
  if (!targetWrapper) return;

  // Impede rigorosamente duplicação da barra de aplicativos
  if (targetWrapper.querySelector('#seo-apps-secondary-bar')) return;

  const urlObj = new URL(currentUrl);
  const hostname = urlObj.hostname;
  const origin = urlObj.origin;
  const cleanDomain = hostname.replace(/^www\./, '');

  const appsBar = document.createElement('div');
  appsBar.id = 'seo-apps-secondary-bar';
  appsBar.className = 'seo-apps-bar';

  // Read saved GSC / GA4 bindings
  chrome.storage.sync.get(['gsc_properties', 'ga4_properties', 'sf_cli_template'], (result) => {
    if (targetWrapper.querySelector('#seo-apps-secondary-bar')) return;
    const gscMap = result.gsc_properties || {};
    const ga4Map = result.ga4_properties || {};
    const sfTemplate = result.sf_cli_template || 'ScreamingFrogSEOSpiderCli --crawl "{URL}" --headless --save-crawl --output-folder "%USERPROFILE%\\Documents\\SFrogReports"';

    const linkedGsc = gscMap[cleanDomain] || gscMap[hostname];
    const linkedGa4 = ga4Map[cleanDomain] || ga4Map[hostname];

    appsBar.innerHTML = `
      <div class="apps-bar-label">APPS:</div>

      <!-- 1. GOOGLE SEARCH CONSOLE -->
      <div class="app-dropdown-wrap">
        <button class="app-btn ${linkedGsc ? 'app-btn-active' : ''}" id="btn-app-gsc" title="Google Search Console">
          <span class="app-icon">📈</span>
          <span>GSC${linkedGsc ? ' ✓' : ''}</span>
        </button>
        <div class="app-dropdown-menu" id="menu-app-gsc">
          <div class="dropdown-header">Google Search Console</div>
          ${linkedGsc ? `
            <a class="dropdown-item" href="${getGscPerformanceUrl(linkedGsc)}" target="_blank" rel="noopener">
              📊 Performance de Busca
            </a>
            <a class="dropdown-item" href="${getGscInspectUrl(linkedGsc, currentUrl)}" target="_blank" rel="noopener">
              🔍 Inspecionar URL Atual
            </a>
            <div class="dropdown-divider"></div>
            <button class="dropdown-item btn-link-action" id="btn-rebind-gsc">
              ⚙️ Propriedade: <strong>${linkedGsc}</strong> (Alterar)
            </button>
          ` : `
            <div style="font-size:11px; color:#94a3b8; padding:4px 8px;">Vincular com 1 clique:</div>
            <button class="dropdown-item btn-link-action" id="btn-bind-domain-gsc">
              + Vincular: <strong>sc-domain:${cleanDomain}</strong>
            </button>
            <button class="dropdown-item btn-link-action" id="btn-bind-url-gsc">
              + Vincular: <strong>${origin}/</strong>
            </button>
          `}
        </div>
      </div>

      <!-- 2. GOOGLE ANALYTICS 4 -->
      <div class="app-dropdown-wrap">
        <button class="app-btn ${linkedGa4 ? 'app-btn-active' : ''}" id="btn-app-ga4" title="Google Analytics 4">
          <span class="app-icon">📊</span>
          <span>GA4${linkedGa4 ? ' ✓' : ''}</span>
        </button>
        <div class="app-dropdown-menu" id="menu-app-ga4">
          <div class="dropdown-header">Google Analytics 4</div>
          ${linkedGa4 ? `
            <a class="dropdown-item" href="https://analytics.google.com/analytics/web/#/p${linkedGa4}/reports/reportinghub" target="_blank" rel="noopener">
              📈 Abrir Relatórios do GA4
            </a>
            <button class="dropdown-item btn-link-action" id="btn-rebind-ga4">
              ⚙️ ID da Propriedade: <strong>p${linkedGa4}</strong> (Alterar)
            </button>
          ` : `
            <div style="font-size:11px; color:#94a3b8; padding:4px 8px;">Vincular Propriedade:</div>
            <button class="dropdown-item btn-link-action" id="btn-bind-ga4">
              + Informar ID da Propriedade GA4
            </button>
          `}
        </div>
      </div>

      <!-- 3. AHREFS -->
      <a class="app-btn" href="https://app.ahrefs.com/site-explorer/overview?target=${encodeURIComponent(currentUrl)}" target="_blank" rel="noopener" title="Abrir no Ahrefs Site Explorer">
        <span class="app-icon" style="color:#f97316;">▲</span>
        <span>Ahrefs</span>
      </a>

      <!-- 4. SEMRUSH -->
      <a class="app-btn" href="https://www.semrush.com/analytics/overview/?q=${encodeURIComponent(cleanDomain)}" target="_blank" rel="noopener" title="Abrir no Semrush Domain Overview">
        <span class="app-icon" style="color:#f59e0b;">⚡</span>
        <span>Semrush</span>
      </a>

      <!-- 5. BOTIFY -->
      <a class="app-btn" href="https://app.botify.com/" target="_blank" rel="noopener" title="Abrir Botify Analytics">
        <span class="app-icon" style="color:#06b6d4;">B</span>
        <span>Botify</span>
      </a>

      <!-- 6. SCREAMING FROG CLI -->
      <div class="app-dropdown-wrap">
        <button class="app-btn app-btn-frog" id="btn-app-frog" title="Screaming Frog CLI (1-Clique)">
          <span class="app-icon">🐸</span>
          <span>SFrog CLI</span>
        </button>
        <div class="app-dropdown-menu" id="menu-app-frog">
          <div class="dropdown-header">Screaming Frog CLI</div>
          <button class="dropdown-item btn-link-action" id="btn-copy-frog-cli">
            📋 Copiar Comando CLI da URL Atual
          </button>
          <button class="dropdown-item btn-link-action" id="btn-download-frog-bat">
            💾 Baixar Script de Execução (.bat)
          </button>
          <div class="dropdown-divider"></div>
          <div style="font-size:10px; color:#64748b; padding:4px 8px; line-height:1.3;">
            Comando pré-configurado pronto para terminal ou agendamento.
          </div>
        </div>
      </div>
    `;

    targetWrapper.prepend(appsBar);
    setupAppListeners(appsBar, cleanDomain, origin, currentUrl, sfTemplate, showToast);
  });
}

function getGscPerformanceUrl(resourceId) {
  // URLs sem /u/n/ fixo para permitir resolução automática da conta ativa
  return `https://search.google.com/search-console/performance/search-analytics?resource_id=${encodeURIComponent(resourceId)}`;
}

function getGscInspectUrl(resourceId, url) {
  return `https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent(resourceId)}&id=${encodeURIComponent(url)}`;
}

function setupAppListeners(appsBar, cleanDomain, origin, currentUrl, sfTemplate, showToast) {
  // Dropdown toggles
  const dropdownWraps = appsBar.querySelectorAll('.app-dropdown-wrap');
  dropdownWraps.forEach((wrap) => {
    const btn = wrap.querySelector('.app-btn');
    const menu = wrap.querySelector('.app-dropdown-menu');
    if (btn && menu) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = menu.classList.contains('show');
        closeAllDropdowns();
        if (!isOpen) menu.classList.add('show');
      });
    }
  });

  document.addEventListener('click', () => closeAllDropdowns());

  function closeAllDropdowns() {
    appsBar.querySelectorAll('.app-dropdown-menu').forEach(m => m.classList.remove('show'));
  }

  // GSC Binding Buttons
  const btnBindDomainGsc = appsBar.querySelector('#btn-bind-domain-gsc');
  if (btnBindDomainGsc) {
    btnBindDomainGsc.addEventListener('click', () => {
      saveGscBinding(cleanDomain, `sc-domain:${cleanDomain}`);
    });
  }

  const btnBindUrlGsc = appsBar.querySelector('#btn-bind-url-gsc');
  if (btnBindUrlGsc) {
    btnBindUrlGsc.addEventListener('click', () => {
      saveGscBinding(cleanDomain, `${origin}/`);
    });
  }

  const btnRebindGsc = appsBar.querySelector('#btn-rebind-gsc');
  if (btnRebindGsc) {
    btnRebindGsc.addEventListener('click', () => {
      const custom = prompt('Digite a propriedade GSC (ex: sc-domain:site.com ou https://site.com/):', `sc-domain:${cleanDomain}`);
      if (custom) saveGscBinding(cleanDomain, custom.trim());
    });
  }

  function saveGscBinding(domainKey, propertyVal) {
    chrome.storage.sync.get(['gsc_properties'], (res) => {
      const map = res.gsc_properties || {};
      map[domainKey] = propertyVal;
      chrome.storage.sync.set({ gsc_properties: map }, () => {
        if (showToast) showToast(`GSC vinculado com sucesso: ${propertyVal}`);
        setTimeout(() => location.reload(), 600);
      });
    });
  }

  // GA4 Binding Buttons
  const btnBindGa4 = appsBar.querySelector('#btn-bind-ga4');
  const btnRebindGa4 = appsBar.querySelector('#btn-rebind-ga4');
  const handleGa4Prompt = () => {
    const pid = prompt('Digite o número da Propriedade do Google Analytics 4 (ex: 345678901):');
    if (pid) {
      const cleanPid = pid.replace(/\D/g, '');
      if (cleanPid) {
        chrome.storage.sync.get(['ga4_properties'], (res) => {
          const map = res.ga4_properties || {};
          map[cleanDomain] = cleanPid;
          chrome.storage.sync.set({ ga4_properties: map }, () => {
            if (showToast) showToast(`GA4 vinculado: p${cleanPid}`);
            setTimeout(() => location.reload(), 600);
          });
        });
      }
    }
  };
  if (btnBindGa4) btnBindGa4.addEventListener('click', handleGa4Prompt);
  if (btnRebindGa4) btnRebindGa4.addEventListener('click', handleGa4Prompt);

  // Screaming Frog CLI Handlers
  const btnCopyFrog = appsBar.querySelector('#btn-copy-frog-cli');
  if (btnCopyFrog) {
    btnCopyFrog.addEventListener('click', () => {
      const cmd = sfTemplate.replace('{URL}', currentUrl).replace('{DOMAIN}', cleanDomain);
      navigator.clipboard.writeText(cmd).then(() => {
        if (showToast) showToast('Comando Screaming Frog CLI copiado!');
        closeAllDropdowns();
      });
    });
  }

  const btnDownloadFrog = appsBar.querySelector('#btn-download-frog-bat');
  if (btnDownloadFrog) {
    btnDownloadFrog.addEventListener('click', () => {
      const cmd = sfTemplate.replace('{URL}', currentUrl).replace('{DOMAIN}', cleanDomain);
      const batContent = `@echo off\r\necho Executando crawl no Screaming Frog para: ${currentUrl}\r\n${cmd}\r\npause\r\n`;
      const blob = new Blob([batContent], { type: 'application/bat' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `crawl_${cleanDomain}_${new Date().toISOString().slice(0, 10)}.bat`;
      a.click();
      if (showToast) showToast('Script .bat baixado! Dê duplo clique para executar.');
      closeAllDropdowns();
    });
  }
}
