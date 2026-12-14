// SEO Subtitles v2.6 - Apps Bar Module
// Renders the secondary floating toolbar for fast SEO Apps integration:
// GSC, GA4, PSI, Ahrefs, Semrush, Botify, Screaming Frog CLI, INP Throttling (4G+CPU) & 1-Click Lighthouse.
// Loaded ONLY when user has enabled "showAppsBar".

export function renderAppsBar(targetWrapper, currentUrl, showToast, toolCallbacks = {}) {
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

  // Read saved GSC / GA4 bindings + registered local scripts
  chrome.storage.sync.get(['gsc_properties', 'ga4_properties', 'sf_cli_template'], (result) => {
    chrome.storage.local.get(['maciota_custom_scripts'], (localRes) => {
    if (targetWrapper.querySelector('#seo-apps-secondary-bar')) return;
    const gscMap = result.gsc_properties || {};
    const ga4Map = result.ga4_properties || {};
    const sfTemplate = result.sf_cli_template || 'ScreamingFrogSEOSpiderCli --crawl "{URL}" --headless --save-crawl --output-folder "%USERPROFILE%\\Documents\\SFrogReports"';
    const customScripts = Array.isArray(localRes?.maciota_custom_scripts) ? localRes.maciota_custom_scripts : [];

    const linkedGsc = gscMap[cleanDomain] || gscMap[hostname];
    const linkedGa4 = ga4Map[cleanDomain] || ga4Map[hostname];
    const isThrottleOn = Boolean(toolCallbacks.isThrottleActive && toolCallbacks.isThrottleActive());

    appsBar.innerHTML = `
      <div class="apps-bar-label">Apps:</div>

      <!-- 1. GOOGLE SEARCH CONSOLE -->
      <div class="app-dropdown-wrap">
        <div class="app-btn-group">
          <button class="app-btn ${linkedGsc ? 'app-btn-active' : ''}" id="btn-app-gsc-main" title="${linkedGsc ? 'Abrir GSC de ' + cleanDomain + ' em nova aba' : 'Vincular URL da Propriedade GSC para ' + cleanDomain}">
            <span class="app-icon">📈</span>
            <span>GSC${linkedGsc ? ' ✓' : ' +'}</span>
          </button>
          <button class="app-btn app-btn-gear" id="btn-app-gsc-options" title="Opções do GSC (Inspecionar URL / Alterar)">
            ⚙️
          </button>
        </div>
        <div class="app-dropdown-menu" id="menu-app-gsc">
          <div class="dropdown-header">Google Search Console (${cleanDomain})</div>
          ${linkedGsc ? `
            <a class="dropdown-item" href="${getGscDirectUrl(linkedGsc, cleanDomain)}" target="_blank" rel="noopener">
              📊 Abrir Propriedade Cadastrada ↗
            </a>
            <a class="dropdown-item" href="${getGscInspectUrl(linkedGsc, currentUrl, cleanDomain)}" target="_blank" rel="noopener">
              🔍 Inspecionar URL Atual no GSC ↗
            </a>
            <div class="dropdown-divider"></div>
            <button class="dropdown-item btn-link-action" id="btn-rebind-gsc">
              ✏️ Colar / Alterar URL do GSC
            </button>
            <button class="dropdown-item btn-link-action" id="btn-unbind-gsc" style="color:var(--danger);">
              🗑️ Desvincular GSC deste site
            </button>
          ` : `
            <div style="font-size:var(--fs-small); color:var(--text-2); padding:4px 8px;">Nenhuma propriedade vinculada:</div>
            <button class="dropdown-item btn-link-action" id="btn-bind-gsc-prompt">
              📋 Colar URL da Propriedade GSC
            </button>
            <button class="dropdown-item btn-link-action" id="btn-bind-domain-gsc">
              ⚡ Usar padrão sc-domain:${cleanDomain}
            </button>
          `}
        </div>
      </div>

      <!-- 2. GOOGLE ANALYTICS 4 -->
      <div class="app-dropdown-wrap">
        <div class="app-btn-group">
          <button class="app-btn ${linkedGa4 ? 'app-btn-active' : ''}" id="btn-app-ga4-main" title="${linkedGa4 ? 'Abrir GA4 de ' + cleanDomain + ' em nova aba' : 'Vincular URL ou ID do GA4 para ' + cleanDomain}">
            <span class="app-icon">📊</span>
            <span>GA4${linkedGa4 ? ' ✓' : ' +'}</span>
          </button>
          <button class="app-btn app-btn-gear" id="btn-app-ga4-options" title="Opções do GA4 (Alterar URL / ID)">
            ⚙️
          </button>
        </div>
        <div class="app-dropdown-menu" id="menu-app-ga4">
          <div class="dropdown-header">Google Analytics 4 (${cleanDomain})</div>
          ${linkedGa4 ? `
            <a class="dropdown-item" href="${getGa4DirectUrl(linkedGa4)}" target="_blank" rel="noopener">
              📈 Abrir Relatórios do GA4 ↗
            </a>
            <div class="dropdown-divider"></div>
            <button class="dropdown-item btn-link-action" id="btn-rebind-ga4">
              ✏️ Colar / Alterar URL ou ID do GA4
            </button>
            <button class="dropdown-item btn-link-action" id="btn-unbind-ga4" style="color:var(--danger);">
              🗑️ Desvincular GA4 deste site
            </button>
          ` : `
            <div style="font-size:var(--fs-small); color:var(--text-2); padding:4px 8px;">Nenhuma propriedade vinculada:</div>
            <button class="dropdown-item btn-link-action" id="btn-bind-ga4-prompt">
              📋 Colar URL ou ID da Propriedade GA4
            </button>
          `}
        </div>
      </div>

      <!-- 3. GOOGLE PAGESPEED INSIGHTS (PSI) -->
      <div class="app-dropdown-wrap">
        <div class="app-btn-group">
          <a class="app-btn" id="btn-app-psi-main" href="https://pagespeed.web.dev/analysis?url=${encodeURIComponent(currentUrl)}&hl=pt-br&form_factor=mobile" target="_blank" rel="noopener" title="Abrir e analisar no PageSpeed Insights (Mobile)">
            <span class="app-icon" style="color:#38bdf8;">⚡</span>
            <span>PSI</span>
          </a>
          <button class="app-btn app-btn-gear" id="btn-app-psi-options" title="Opções do PageSpeed Insights (Mobile / Desktop)">
            ⚙️
          </button>
        </div>
        <div class="app-dropdown-menu" id="menu-app-psi">
          <div class="dropdown-header">PageSpeed Insights</div>
          <button class="dropdown-item btn-link-action" id="btn-psi-mobile">
            📱 Testar no Celular (Mobile) ↗
          </button>
          <button class="dropdown-item btn-link-action" id="btn-psi-desktop">
            💻 Testar no Computador (Desktop) ↗
          </button>
          <div class="dropdown-divider"></div>
          <a class="dropdown-item" href="https://pagespeed.web.dev/?hl=pt-br" target="_blank" rel="noopener">
            🏠 Página Inicial do PSI ↗
          </a>
        </div>
      </div>

      <!-- 4. AHREFS -->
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
          <div style="font-size:var(--fs-small); color:var(--text-2); padding:4px 8px; line-height:1.3;">
            Comando pré-configurado pronto para terminal ou agendamento.
          </div>
        </div>
      </div>

      <!-- 7. INP SIMULADO (CPU 4x + 4G LENTO VIA DEVTOOLS CDP) -->
      <div class="app-dropdown-wrap">
        <div class="app-btn-group">
          <button class="app-btn ${isThrottleOn ? 'app-btn-throttle-active' : 'app-btn-pro'}" id="btn-app-inp-throttle" title="${isThrottleOn ? 'Throttling ATIVO (CPU 4x + 4G Lento). Clique para desativar.' : '1-Clique: ativa CPU 4x + Rede 4G Lento + Captura de Cliques INP (DevTools)'}">
            <span class="app-icon">${isThrottleOn ? '🔴' : '🐢'}</span>
            <span>${isThrottleOn ? '4G+CPU 4x ON' : 'INP 4G+CPU'}</span>
          </button>
          <button class="app-btn app-btn-gear" id="btn-app-inp-options" title="Opções de INP Simulado e Extração">
            ⚙️
          </button>
        </div>
        <div class="app-dropdown-menu" id="menu-app-inp">
          <div class="dropdown-header">INP Simulado — DevTools</div>
          <button class="dropdown-item btn-link-action" id="btn-inp-preset-4x">
            🐢 CPU 4x (Recomendado) + 4G Lento
          </button>
          <button class="dropdown-item btn-link-action" id="btn-inp-preset-6x">
            🔥 CPU 6x (Mobile Básico) + 4G Lento
          </button>
          <div class="dropdown-divider"></div>
          <button class="dropdown-item btn-link-action" id="btn-inp-open-log">
            📊 Ver Cliques &amp; Scripts (INP Log)
          </button>
          <button class="dropdown-item btn-link-action" id="btn-inp-export-csv">
            📥 Baixar CSV INP (dominio+data+hora)
          </button>
        </div>
      </div>

      <!-- 8. LIGHTHOUSE 1-CLIQUE (MOBILE & DESKTOP PRÉ-CONFIGURADOS) -->
      <div class="app-dropdown-wrap">
        <div class="app-btn-group">
          <button type="button" class="app-btn app-btn-pro" id="btn-app-lh-mobile" title="Disparar Lighthouse Mobile (Pré-configurado) em 1 clique" aria-label="Disparar Lighthouse Mobile">
            <span class="app-icon" aria-hidden="true">🔦</span>
            <span>LH Mobile</span>
          </button>
          <button type="button" class="app-btn app-btn-pro" id="btn-app-lh-desktop" title="Disparar Lighthouse Desktop (Pré-configurado) em 1 clique" aria-label="Disparar Lighthouse Desktop" style="border-left:1px solid var(--border);">
            <span aria-hidden="true">💻</span>
          </button>
          <button class="app-btn app-btn-gear" id="btn-app-lh-options" title="Opções do Lighthouse (Modo Local / API Key)">
            ⚙️
          </button>
        </div>
        <div class="app-dropdown-menu" id="menu-app-lh">
          <div class="dropdown-header">Lighthouse 1-Clique</div>
          <button class="dropdown-item btn-link-action" id="btn-lh-run-mobile">
            📱 Lighthouse Mobile (Cloud PSI)
          </button>
          <button class="dropdown-item btn-link-action" id="btn-lh-run-desktop">
            💻 Lighthouse Desktop (Cloud PSI)
          </button>
          <div class="dropdown-divider"></div>
          <button class="dropdown-item btn-link-action" id="btn-lh-run-local">
            ⚡ Auditoria Local Rápida (Localhost/Intranet)
          </button>
          <button class="dropdown-item btn-link-action" id="btn-lh-api-key">
            🔑 Configurar Chave API PSI (Opcional)
          </button>
        </div>
      </div>

      <!-- 9. WAYBACK MACHINE (ARCHIVE.ORG) -->
      <a class="app-btn" href="https://web.archive.org/web/*/${encodeURIComponent(currentUrl)}" target="_blank" rel="noopener" title="Consultar histórico desta URL no Wayback Machine (Archive.org)">
        <span class="app-icon" style="color:#a78bfa;">⏳</span>
        <span>Archive</span>
      </a>

      <!-- 10. ON-PAGE HIGHLIGHTS -->
      <div class="app-dropdown-wrap">
        <button class="app-btn app-btn-pro" id="btn-app-highlights" title="Destacar elementos visuais (Headings e Links) na página">
          <span class="app-icon">🎨</span>
          <span>Highlights ▾</span>
        </button>
        <div class="app-dropdown-menu" id="menu-app-highlights">
          <div class="dropdown-header">On-Page Highlighters</div>
          <button class="dropdown-item btn-link-action" id="btn-hl-headings">
            🏷️ Destacar Headings (H1–H6)
          </button>
          <button class="dropdown-item btn-link-action" id="btn-hl-links">
            🔗 Destacar Links (Internos/Subdomínios/Externos)
          </button>
          <div class="dropdown-divider"></div>
          <button class="dropdown-item btn-link-action" id="btn-hl-clear">
            🧹 Limpar Todos os Destaques
          </button>
        </div>
      </div>

      <!-- 11. DEVTOOLS (JS / CSS / USER-AGENT) -->
      <div class="app-dropdown-wrap">
        <button class="app-btn app-btn-pro" id="btn-app-devtools" title="Ações Rápidas de DevTools: Desativar JS, CSS ou alterar User-Agent">
          <span class="app-icon">🛠️</span>
          <span>DevTools ▾</span>
        </button>
        <div class="app-dropdown-menu" id="menu-app-devtools">
          <div class="dropdown-header">Ferramentas de Renderização</div>
          <button class="dropdown-item btn-link-action" id="btn-devtools-toggle-js">
            ${toolCallbacks.isJsDisabled && toolCallbacks.isJsDisabled() ? '✓ Reativar JavaScript (1 clique)' : '🚫 Desativar JavaScript (1 clique)'}
          </button>
          <button class="dropdown-item btn-link-action" id="btn-devtools-toggle-css">
            🎨 Desativar CSS (1 clique)
          </button>
          <div class="dropdown-divider"></div>
          <div class="dropdown-header">Simular User-Agent (Bot)</div>
          <button class="dropdown-item btn-link-action" id="btn-ua-googlebot-mobile">
            📱 Googlebot Smartphone
          </button>
          <button class="dropdown-item btn-link-action" id="btn-ua-googlebot-desktop">
            💻 Googlebot Desktop
          </button>
          <button class="dropdown-item btn-link-action" id="btn-ua-bingbot">
            🔍 Bingbot
          </button>
          <button class="dropdown-item btn-link-action" id="btn-ua-reset">
            🔄 Restaurar Padrão (Navegador)
          </button>
        </div>
      </div>

      <!-- 12. SCRIPTS & COMANDOS LOCAIS (PYTHON / BAT / NPM) -->
      <div class="app-dropdown-wrap">
        <button class="app-btn app-btn-pro" id="btn-app-scripts" title="Executar scripts Python, .bat e npm cadastrados no Dashboard">
          <span class="app-icon">🖥️</span>
          <span>Scripts${customScripts.length > 0 ? ` (${customScripts.length})` : ''} ▾</span>
        </button>
        <div class="app-dropdown-menu" id="menu-app-scripts">
          <div class="dropdown-header">Scripts &amp; Comandos Locais</div>
          ${customScripts.length === 0 ? `
            <div style="font-size:var(--fs-small); color:var(--text-2); padding:4px 8px;">Nenhum script cadastrado.</div>
          ` : customScripts.map((s) => `
            <button class="dropdown-item btn-link-action btn-apps-run-script" data-script-id="${String(s.id || '').replace(/"/g, '&quot;')}">
              ▶ ${String(s.name || 'Script').replace(/</g, '&lt;')}
            </button>
          `).join('')}
          <div class="dropdown-divider"></div>
          <button class="dropdown-item btn-link-action" id="btn-apps-manage-scripts">
            ⚙️ Cadastrar / Gerenciar no Dashboard
          </button>
        </div>
      </div>
    `;

    targetWrapper.prepend(appsBar);
    setupAppListeners(appsBar, targetWrapper, cleanDomain, origin, currentUrl, linkedGsc, linkedGa4, sfTemplate, showToast, toolCallbacks, customScripts);
    });
  });
}

export function getGscDirectUrl(savedGsc, domain) {
  if (!savedGsc) return 'https://search.google.com/search-console';
  const trimmed = savedGsc.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    if (trimmed.includes('search.google.com')) return trimmed;
    return `https://search.google.com/search-console?resource_id=${encodeURIComponent(trimmed)}`;
  }
  if (trimmed.startsWith('sc-domain:')) {
    return `https://search.google.com/search-console?resource_id=${encodeURIComponent(trimmed)}`;
  }
  return `https://search.google.com/search-console?resource_id=${encodeURIComponent('sc-domain:' + trimmed)}`;
}

export function getGscInspectUrl(savedGsc, currentUrl, domain) {
  let userPrefix = '';
  let resourceId = '';
  const trimmed = (savedGsc || '').trim();

  if (trimmed.includes('search.google.com')) {
    const uMatch = trimmed.match(/\/u\/(\d+)/i);
    userPrefix = uMatch ? `/u/${uMatch[1]}` : '';
    const resMatch = trimmed.match(/[?&]resource_id=([^&#]+)/i);
    resourceId = resMatch ? decodeURIComponent(resMatch[1]) : (trimmed.startsWith('sc-domain:') ? trimmed : `sc-domain:${domain}`);
  } else if (trimmed) {
    resourceId = trimmed;
  } else {
    resourceId = `sc-domain:${domain}`;
  }

  return `https://search.google.com${userPrefix}/search-console/inspect?resource_id=${encodeURIComponent(resourceId)}&id=${encodeURIComponent(currentUrl)}`;
}

export function getGa4DirectUrl(savedGa4) {
  if (!savedGa4) return 'https://analytics.google.com/analytics/web/';
  const trimmed = savedGa4.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const cleanPid = trimmed.replace(/\D/g, '');
  if (cleanPid) {
    return `https://analytics.google.com/analytics/web/#/p${cleanPid}/reports/reportinghub`;
  }
  return 'https://analytics.google.com/analytics/web/';
}

function setupAppListeners(appsBar, targetWrapper, cleanDomain, origin, currentUrl, linkedGsc, linkedGa4, sfTemplate, showToast, toolCallbacks = {}, customScripts = []) {
  // Dropdown toggles (for gear options buttons, frog, highlights, devtools and scripts)
  const dropdownWraps = appsBar.querySelectorAll('.app-dropdown-wrap');
  dropdownWraps.forEach((wrap) => {
    const trigger = wrap.querySelector('.app-btn-gear, .app-btn-frog, #btn-app-highlights, #btn-app-devtools, #btn-app-scripts');
    const menu = wrap.querySelector('.app-dropdown-menu');
    if (trigger && menu) {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = menu.classList.contains('show');
        closeAllDropdowns();
        if (!isOpen) menu.classList.add('show');
      });
    }
  });

  // Clean up any previous document click listener to prevent listener leaks on re-render
  if (targetWrapper.__appsBarAbortController) {
    try { targetWrapper.__appsBarAbortController.abort(); } catch (_) {}
  }
  const abortCtrl = new AbortController();
  targetWrapper.__appsBarAbortController = abortCtrl;
  document.addEventListener('click', () => closeAllDropdowns(), { signal: abortCtrl.signal });

  function closeAllDropdowns() {
    appsBar.querySelectorAll('.app-dropdown-menu').forEach(m => m.classList.remove('show'));
  }

  function reloadAppsBar() {
    targetWrapper.innerHTML = '';
    renderAppsBar(targetWrapper, currentUrl, showToast, toolCallbacks);
  }

  function saveGscBinding(domainKey, propertyVal) {
    if (!propertyVal) return;
    chrome.storage.sync.get(['gsc_properties'], (res) => {
      const map = res.gsc_properties || {};
      map[domainKey] = propertyVal.trim();
      chrome.storage.sync.set({ gsc_properties: map }, () => {
        if (showToast) showToast(`GSC vinculado com sucesso para ${domainKey}!`);
        reloadAppsBar();
      });
    });
  }

  function unbindGsc(domainKey) {
    chrome.storage.sync.get(['gsc_properties'], (res) => {
      const map = res.gsc_properties || {};
      delete map[domainKey];
      chrome.storage.sync.set({ gsc_properties: map }, () => {
        if (showToast) showToast(`GSC desvinculado de ${domainKey}.`);
        reloadAppsBar();
      });
    });
  }

  function promptBindGsc() {
    const defaultVal = linkedGsc || `https://search.google.com/search-console?resource_id=sc-domain%3A${cleanDomain}`;
    const input = prompt(
      `Cole a URL da propriedade do Google Search Console para ${cleanDomain}:\n\n` +
      `Exemplo:\nhttps://search.google.com/u/1/search-console?resource_id=https%3A%2F%2Fwww.${cleanDomain}%2F\n` +
      `(ou sc-domain:${cleanDomain})`,
      defaultVal
    );
    if (input && input.trim()) {
      const val = input.trim();
      saveGscBinding(cleanDomain, val);
      window.open(getGscDirectUrl(val, cleanDomain), '_blank', 'noopener,noreferrer');
    }
  }

  function saveGa4Binding(domainKey, propertyVal) {
    if (!propertyVal) return;
    chrome.storage.sync.get(['ga4_properties'], (res) => {
      const map = res.ga4_properties || {};
      map[domainKey] = propertyVal.trim();
      chrome.storage.sync.set({ ga4_properties: map }, () => {
        if (showToast) showToast(`GA4 vinculado com sucesso para ${domainKey}!`);
        reloadAppsBar();
      });
    });
  }

  function unbindGa4(domainKey) {
    chrome.storage.sync.get(['ga4_properties'], (res) => {
      const map = res.ga4_properties || {};
      delete map[domainKey];
      chrome.storage.sync.set({ ga4_properties: map }, () => {
        if (showToast) showToast(`GA4 desvinculado de ${domainKey}.`);
        reloadAppsBar();
      });
    });
  }

  function promptBindGa4() {
    const defaultVal = linkedGa4 || '';
    const input = prompt(
      `Cole a URL da propriedade do Google Analytics 4 (GA4) para ${cleanDomain}:\n\n` +
      `Exemplo:\nhttps://analytics.google.com/analytics/web/?authuser=1#/p412345678/reports/reportinghub\n` +
      `(ou o número da propriedade)`,
      defaultVal
    );
    if (input && input.trim()) {
      const val = input.trim();
      saveGa4Binding(cleanDomain, val);
      window.open(getGa4DirectUrl(val), '_blank', 'noopener,noreferrer');
    }
  }

  // GSC Main Button Click
  const btnGscMain = appsBar.querySelector('#btn-app-gsc-main');
  if (btnGscMain) {
    btnGscMain.addEventListener('click', (e) => {
      e.stopPropagation();
      if (linkedGsc) {
        window.open(getGscDirectUrl(linkedGsc, cleanDomain), '_blank', 'noopener,noreferrer');
      } else {
        promptBindGsc();
      }
    });
  }

  // GSC Menu Actions
  const btnBindGscPrompt = appsBar.querySelector('#btn-bind-gsc-prompt');
  if (btnBindGscPrompt) btnBindGscPrompt.addEventListener('click', promptBindGsc);

  const btnBindDomainGsc = appsBar.querySelector('#btn-bind-domain-gsc');
  if (btnBindDomainGsc) {
    btnBindDomainGsc.addEventListener('click', () => {
      const defaultDomain = `sc-domain:${cleanDomain}`;
      saveGscBinding(cleanDomain, defaultDomain);
      window.open(getGscDirectUrl(defaultDomain, cleanDomain), '_blank', 'noopener,noreferrer');
    });
  }

  const btnRebindGsc = appsBar.querySelector('#btn-rebind-gsc');
  if (btnRebindGsc) btnRebindGsc.addEventListener('click', promptBindGsc);

  const btnUnbindGsc = appsBar.querySelector('#btn-unbind-gsc');
  if (btnUnbindGsc) btnUnbindGsc.addEventListener('click', () => unbindGsc(cleanDomain));

  // GA4 Main Button Click
  const btnGa4Main = appsBar.querySelector('#btn-app-ga4-main');
  if (btnGa4Main) {
    btnGa4Main.addEventListener('click', (e) => {
      e.stopPropagation();
      if (linkedGa4) {
        window.open(getGa4DirectUrl(linkedGa4), '_blank', 'noopener,noreferrer');
      } else {
        promptBindGa4();
      }
    });
  }

  // GA4 Menu Actions
  const btnBindGa4Prompt = appsBar.querySelector('#btn-bind-ga4-prompt');
  if (btnBindGa4Prompt) btnBindGa4Prompt.addEventListener('click', promptBindGa4);

  const btnRebindGa4 = appsBar.querySelector('#btn-rebind-ga4');
  if (btnRebindGa4) btnRebindGa4.addEventListener('click', promptBindGa4);

  const btnUnbindGa4 = appsBar.querySelector('#btn-unbind-ga4');
  if (btnUnbindGa4) btnUnbindGa4.addEventListener('click', () => unbindGa4(cleanDomain));

  // PageSpeed Insights (PSI) Handlers
  function openPsiAnalysis(formFactor = 'mobile') {
    const activeUrl = window.location.href;
    const psiUrl = `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(activeUrl)}&hl=pt-br&form_factor=${formFactor}`;
    window.open(psiUrl, '_blank', 'noopener,noreferrer');
    if (showToast) showToast(`Abrindo PageSpeed Insights (${formFactor === 'mobile' ? 'Mobile' : 'Desktop'})...`);
  }

  const btnPsiMain = appsBar.querySelector('#btn-app-psi-main');
  if (btnPsiMain) {
    btnPsiMain.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openPsiAnalysis('mobile');
    });
  }

  const btnPsiMobile = appsBar.querySelector('#btn-psi-mobile');
  if (btnPsiMobile) {
    btnPsiMobile.addEventListener('click', (e) => {
      e.preventDefault();
      openPsiAnalysis('mobile');
      closeAllDropdowns();
    });
  }

  const btnPsiDesktop = appsBar.querySelector('#btn-psi-desktop');
  if (btnPsiDesktop) {
    btnPsiDesktop.addEventListener('click', (e) => {
      e.preventDefault();
      openPsiAnalysis('desktop');
      closeAllDropdowns();
    });
  }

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
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
      a.download = `${cleanDomain}_${stamp}_sfrog_crawl.bat`;
      a.click();
      if (showToast) showToast('Script .bat baixado! Dê duplo clique para executar.');
      closeAllDropdowns();
    });
  }

  // --- INP THROTTLING (CPU 4x + SLOW 4G VIA CDP) ---
  const btnInpThrottle = appsBar.querySelector('#btn-app-inp-throttle');
  if (btnInpThrottle) {
    btnInpThrottle.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (toolCallbacks.onToggleThrottle) {
        await toolCallbacks.onToggleThrottle(4, 'slow4g');
        reloadAppsBar();
      }
    });
  }

  appsBar.querySelector('#btn-inp-preset-4x')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onToggleThrottle) {
      await toolCallbacks.onToggleThrottle(4, 'slow4g', true);
      reloadAppsBar();
    }
  });

  appsBar.querySelector('#btn-inp-preset-6x')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onToggleThrottle) {
      await toolCallbacks.onToggleThrottle(6, 'slow4g', true);
      reloadAppsBar();
    }
  });

  appsBar.querySelector('#btn-inp-open-log')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onOpenInpLog) toolCallbacks.onOpenInpLog();
  });

  appsBar.querySelector('#btn-inp-export-csv')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onExportInpCsv) toolCallbacks.onExportInpCsv();
  });

  // --- 1-CLICK LIGHTHOUSE (MOBILE & DESKTOP) ---
  appsBar.querySelector('#btn-app-lh-mobile')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (toolCallbacks.onRunLighthouse) toolCallbacks.onRunLighthouse('mobile', false);
  });

  appsBar.querySelector('#btn-app-lh-desktop')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (toolCallbacks.onRunLighthouse) toolCallbacks.onRunLighthouse('desktop', false);
  });

  appsBar.querySelector('#btn-lh-run-mobile')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onRunLighthouse) toolCallbacks.onRunLighthouse('mobile', false);
  });

  appsBar.querySelector('#btn-lh-run-desktop')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onRunLighthouse) toolCallbacks.onRunLighthouse('desktop', false);
  });

  appsBar.querySelector('#btn-lh-run-local')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onRunLighthouse) toolCallbacks.onRunLighthouse('mobile', true);
  });

  appsBar.querySelector('#btn-lh-api-key')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onConfigurePsiKey) toolCallbacks.onConfigurePsiKey();
  });

  // --- ON-PAGE HIGHLIGHTS (HEADINGS & LINKS) ---
  appsBar.querySelector('#btn-hl-headings')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onToggleHeadingsHighlight) {
      const active = await toolCallbacks.onToggleHeadingsHighlight();
      if (showToast) showToast(active ? '🏷️ Headings (H1–H6) destacados na página!' : 'Destaques de Headings removidos.');
    }
  });

  appsBar.querySelector('#btn-hl-links')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onToggleLinksHighlight) {
      const active = await toolCallbacks.onToggleLinksHighlight();
      if (showToast) showToast(active ? '🔗 Links destacados na página (Internos, Subdomínios, Externos, Nofollow)!' : 'Destaques de Links removidos.');
    }
  });

  appsBar.querySelector('#btn-hl-clear')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onClearAllHighlights) {
      toolCallbacks.onClearAllHighlights();
      if (showToast) showToast('🧹 Todos os destaques visuais foram limpos da página.');
    }
  });

  // --- DEVTOOLS: DISABLE JS & DISABLE CSS ---
  appsBar.querySelector('#btn-devtools-toggle-js')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onToggleDisableJs) {
      await toolCallbacks.onToggleDisableJs();
    }
  });

  appsBar.querySelector('#btn-devtools-toggle-css')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onToggleDisableCss) {
      toolCallbacks.onToggleDisableCss();
    }
  });

  // --- DEVTOOLS: USER-AGENT OVERRIDE ---
  const GOOGLEBOT_MOBILE = 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.116 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
  const GOOGLEBOT_DESKTOP = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
  const BINGBOT = 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)';

  appsBar.querySelector('#btn-ua-googlebot-mobile')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onSetUserAgent) {
      await toolCallbacks.onSetUserAgent(GOOGLEBOT_MOBILE, 'Googlebot Smartphone');
    }
  });

  appsBar.querySelector('#btn-ua-googlebot-desktop')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onSetUserAgent) {
      await toolCallbacks.onSetUserAgent(GOOGLEBOT_DESKTOP, 'Googlebot Desktop');
    }
  });

  appsBar.querySelector('#btn-ua-bingbot')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onSetUserAgent) {
      await toolCallbacks.onSetUserAgent(BINGBOT, 'Bingbot');
    }
  });

  appsBar.querySelector('#btn-ua-reset')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onSetUserAgent) {
      await toolCallbacks.onSetUserAgent('default', 'Padrão (Navegador)');
    }
  });

  // --- SCRIPTS & COMANDOS LOCAIS ---
  appsBar.querySelector('#btn-apps-manage-scripts')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllDropdowns();
    if (toolCallbacks.onOpenScriptsTab) {
      toolCallbacks.onOpenScriptsTab();
    }
  });

  appsBar.querySelectorAll('.btn-apps-run-script').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      closeAllDropdowns();
      const script = customScripts.find((s) => s.id === btn.dataset.scriptId);
      if (!script) return;
      try {
        const modUrl = chrome.runtime.getURL('modules/scripts-runner.js');
        const mod = await import(modUrl);
        const savedCtx = await mod.getSavedContextParams(cleanDomain);
        const needsClient = /\{CLIENTE\}/.test(script.command || '') && !savedCtx.cliente;
        if (needsClient) {
          if (showToast) showToast('Informe o nome do cliente / URLs no Dashboard (Scripts).');
          if (toolCallbacks.onOpenScriptsTab) toolCallbacks.onOpenScriptsTab();
          return;
        }
        if (showToast) showToast(`▶ Executando "${script.name}"...`);
        const res = await mod.executeRegisteredScript(script, {
          currentUrl,
          cliente: savedCtx.cliente,
          configPath: savedCtx.configPath,
          urlsText: currentUrl
        });
        if (res.hostMissing) {
          if (showToast) showToast('Host Nativo não conectado. Abrindo aba Scripts no Dashboard...');
          if (toolCallbacks.onOpenScriptsTab) toolCallbacks.onOpenScriptsTab();
        } else if (res.ok) {
          if (showToast) showToast(res.mode === 'terminal' ? `🖥️ Terminal aberto para "${script.name}"!` : `✓ "${script.name}" finalizado!`);
        } else {
          if (showToast) showToast(`Erro ao executar "${script.name}": ${res.error || 'verifique no Dashboard'}`);
        }
      } catch (err) {
        if (showToast) showToast(`Erro ao carregar runner de scripts: ${err.message}`);
      }
    });
  });
}
