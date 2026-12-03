// Maciota Technical SEO v2.14.1 - Popup Controller

document.addEventListener('DOMContentLoaded', () => {
  const DEFAULT_SETTINGS = {
    visible: true,
    language: 'auto',
    showAppsBar: false,
    persistentGlobal: false,
    persistentSamePageFreq: '24h',
    persistentCooldownMin: 2,
    position: 'bottom-center',
    fontSize: 'medium',
    theme: 'cinema',
    isBarUnfolded: false,
    excludedUrls: ['google.com', 'facebook.com', 'instagram.com', 'linkedin.com', 'twitter.com', 'x.com'],
    chips: {
      status: true,
      ssl: true,
      doctype: true,
      lang: true,
      contentType: true,
      social: true,
      ttfb: true,
      vitals: true,
      title: true,
      desc: true,
      canonical: true,
      robots: true,
      robotsTxt: true,
      headings: true,
      sitemap: true,
      schema: true,
      htmlSize: true,
      heavyAssets: true,
      variants: true,
      breadcrumbs: true,
      editorial: true
    }
  };

  let currentSettings = { ...DEFAULT_SETTINGS };

  // Elements
  const toggleVisible = document.getElementById('toggle-visible');
  const toggleAppsBar = document.getElementById('toggle-apps-bar');
  const togglePersistGlobal = document.getElementById('toggle-persist-global');
  const jsDisabledBanner = document.getElementById('js-disabled-banner');
  const btnPopupReenableJs = document.getElementById('btn-popup-reenable-js');
  const btnPopupToggleJs = document.getElementById('btn-popup-toggle-js');
  const popupJsStatusDesc = document.getElementById('popup-js-status-desc');
  const selectPosition = document.getElementById('select-position');
  const selectTheme = document.getElementById('select-theme');
  const selectFont = document.getElementById('select-font');
  const selectLanguage = document.getElementById('select-language');
  const toastEl = document.getElementById('toast-popup');
  const btnRefreshAlerts = document.getElementById('btn-refresh-alerts');
  const txtExcludedUrls = document.getElementById('txt-excluded-urls');
  const btnSaveExcluded = document.getElementById('btn-save-excluded');

  let activeTabId = null;
  let activeTabJsDisabled = false;

  function getPopupActiveLang() {
    const pref = currentSettings.language || 'auto';
    if (pref === 'en') return 'en';
    if (pref === 'pt-BR' || pref === 'pt') return 'pt-BR';
    const nav = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
    return nav.startsWith('pt') ? 'pt-BR' : 'en';
  }

  function applyPopupLanguage() {
    const isEn = getPopupActiveLang() === 'en';
    document.documentElement.lang = isEn ? 'en' : 'pt-BR';
    const setText = (sel, text) => {
      const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
      if (el) el.textContent = text;
    };

    setText('#popup-actions-title', isEn ? 'Quick 1-click actions' : 'Ações rápidas em 1 clique');
    setText('#btn-quick-copy span:last-child', isEn ? 'Copy for Excel / Docs' : 'Copiar p/ Excel / Docs');
    setText('#btn-export-csv span', isEn ? 'Download CSV' : 'Baixar CSV');
    setText('#btn-export-md span', 'Markdown');
    setText('#btn-export-pdf span', isEn ? 'PDF / Print' : 'PDF / Print');
    setText('label[for="toggle-apps-bar"].field-title-strong', isEn ? 'Secondary Apps Bar' : 'Segunda Barra de Apps');
    setText('label[for="toggle-persist-global"].field-title-strong', isEn ? 'Global Persistent Mode' : 'Modo Persistente Global');
    const persistHelper = document.querySelector('label[for="toggle-persist-global"]')?.nextElementSibling;
    if (persistHelper) persistHelper.textContent = isEn ? 'Automatically save all websites by default' : 'Salvar automaticamente todos os websites por padrão';
    setText('#popup-js-status-label', isEn ? 'Tab JavaScript (DevTools)' : 'JavaScript da Aba (DevTools)');
    setText('#btn-popup-reenable-js', isEn ? '✓ Re-enable JavaScript & Reload Tab' : '✓ Reativar JavaScript e Recarregar Aba');
    setText('#popup-cfg-title', isEn ? 'HUD settings' : 'Configurações da legenda');
    setText('label[for="select-position"]', isEn ? 'Screen position:' : 'Posição na tela:');
    setText('label[for="select-theme"]', isEn ? 'Visual theme:' : 'Tema visual:');
    setText('label[for="select-font"]', isEn ? 'Font size:' : 'Tamanho da fonte:');
    setText('label[for="select-language"]', isEn ? 'Language / Idioma:' : 'Idioma / Language:');
    setText('#popup-excl-title', isEn ? 'URL exclusion patterns' : 'Padrões de exclusão de URLs');
    setText('label[for="txt-excluded-urls"]', isEn ? 'Hide on these domains (comma-separated):' : 'Não exibir nos domínios abaixo (separados por vírgula):');
    setText('#btn-save-excluded', isEn ? 'Save exclusions' : 'Salvar exclusões');
    setText('#popup-chips-title', isEn ? 'Metrics shown on HUD' : 'Informações na legenda');
    if (btnRefreshAlerts) btnRefreshAlerts.textContent = isEn ? 'Check Google Feeds ↻' : 'Checar Feeds Google ↻';

    const chipLabels = {
      status: isEn ? 'HTTP Status' : 'Status HTTP',
      ssl: isEn ? 'SSL Certificate' : 'Certificado SSL',
      doctype: 'DocType (HTML5)',
      lang: 'Lang & Hreflang',
      contentType: 'Charset / Type',
      social: 'Social (OG & X)',
      ttfb: isEn ? 'TTFB (1st Byte)' : 'TTFB (1º Byte)',
      vitals: 'Vitals (LCP, CLS)',
      title: 'Title & Chars',
      desc: 'Meta Description',
      canonical: isEn ? 'Canonical URL' : 'URL Canônica',
      robots: 'Meta Robots',
      robotsTxt: 'Robots.txt',
      headings: 'Headings (H1–H6)',
      sitemap: 'Sitemap XML',
      schema: 'Schemas JSON-LD',
      htmlSize: isEn ? 'HTML Size' : 'Tamanho HTML',
      heavyAssets: isEn ? 'Assets > Limits' : 'Assets > Limites',
      variants: isEn ? 'URL Variants' : 'Variantes de URL',
      breadcrumbs: 'Breadcrumbs',
      editorial: 'Editorial E-E-A-T'
    };
    Object.entries(chipLabels).forEach(([key, label]) => {
      const span = document.querySelector(`#chip-${key} + span`);
      if (span) span.textContent = label;
    });

    renderPopupJsControls(activeTabJsDisabled);
  }

  function renderPopupJsControls(isDisabled) {
    activeTabJsDisabled = Boolean(isDisabled);
    const isEn = getPopupActiveLang() === 'en';
    if (jsDisabledBanner) {
      jsDisabledBanner.hidden = !activeTabJsDisabled;
    }
    if (btnPopupToggleJs) {
      btnPopupToggleJs.textContent = activeTabJsDisabled
        ? (isEn ? '✓ Re-enable JS' : '✓ Reativar JS')
        : (isEn ? '🚫 Disable JS' : '🚫 Desativar JS');
      btnPopupToggleJs.classList.toggle('btn-js-state-off', activeTabJsDisabled);
    }
    if (popupJsStatusDesc) {
      popupJsStatusDesc.textContent = activeTabJsDisabled
        ? (isEn ? 'JS disabled on this tab. Click the button or banner above to re-enable.' : 'JS desativado nesta aba. Clique ao lado ou no banner acima para reativar.')
        : (isEn ? 'Disable to audit raw HTML; re-enable here if the page HUD pauses.' : 'Desative para auditar HTML puro; reative por aqui se a barra na página pausar.');
    }
  }

  function syncActiveTabDevToolsState() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      activeTabId = tabs && tabs[0] ? tabs[0].id : null;
      if (!activeTabId) return;
      chrome.runtime.sendMessage({ action: 'GET_DEVTOOLS_STATE', tabId: activeTabId }, (res) => {
        if (chrome.runtime.lastError || !res?.success) return;
        renderPopupJsControls(Boolean(res.jsDisabled));
      });
    });
  }
  syncActiveTabDevToolsState();

  function setTabJsStateFromPopup(targetDisable, autoReload = true) {
    if (!activeTabId) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        activeTabId = tabs && tabs[0] ? tabs[0].id : null;
        if (activeTabId) setTabJsStateFromPopup(targetDisable, autoReload);
      });
      return;
    }
    chrome.runtime.sendMessage({
      action: 'TOGGLE_DISABLE_JS',
      tabId: activeTabId,
      enable: Boolean(targetDisable),
      reload: Boolean(autoReload)
    }, (res) => {
      if (chrome.runtime.lastError || !res?.success) {
        showToast(res?.error || 'Erro ao alterar JS da aba');
        return;
      }
      renderPopupJsControls(Boolean(res.jsDisabled));
      showToast(res.jsDisabled ? 'JS desativado na aba!' : 'JS reativado! Recarregando...');
    });
  }

  if (btnPopupReenableJs) {
    btnPopupReenableJs.addEventListener('click', () => setTabJsStateFromPopup(false, true));
  }
  if (btnPopupToggleJs) {
    btnPopupToggleJs.addEventListener('click', () => setTabJsStateFromPopup(!activeTabJsDisabled, true));
  }

  const chipKeys = [
    'status', 'ssl', 'doctype', 'lang', 'contentType', 'social',
    'ttfb', 'vitals', 'title', 'desc', 'canonical', 'robots',
    'robotsTxt', 'headings', 'sitemap', 'schema', 'htmlSize',
    'heavyAssets', 'variants', 'breadcrumbs', 'editorial'
  ];
  const chipInputs = {};
  chipKeys.forEach(k => {
    chipInputs[k] = document.getElementById(`chip-${k}`);
  });

  // Action Buttons
  const btnCopy = document.getElementById('btn-quick-copy');
  const btnCsv = document.getElementById('btn-export-csv');
  const btnMd = document.getElementById('btn-export-md');
  const btnPdf = document.getElementById('btn-export-pdf');

  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('show');
    setTimeout(() => {
      toastEl.classList.remove('show');
    }, 2000);
  }

  // Load saved preferences
  const storage = chrome.storage.sync || chrome.storage.local;
  storage.get(['seo_subtitles_settings'], (result) => {
    if (result && result.seo_subtitles_settings) {
      currentSettings = {
        ...DEFAULT_SETTINGS,
        ...result.seo_subtitles_settings,
        chips: {
          ...DEFAULT_SETTINGS.chips,
          ...(result.seo_subtitles_settings.chips || {})
        }
      };
    }

    // Apply values to UI
    toggleVisible.checked = currentSettings.visible !== false;
    if (toggleAppsBar) toggleAppsBar.checked = !!currentSettings.showAppsBar;
    if (togglePersistGlobal) togglePersistGlobal.checked = !!currentSettings.persistentGlobal;
    selectPosition.value = currentSettings.position || 'bottom-center';
    selectTheme.value = currentSettings.theme || 'cinema';
    selectFont.value = currentSettings.fontSize || 'medium';
    if (selectLanguage) {
      selectLanguage.value = currentSettings.language || 'auto';
    }
    applyPopupLanguage();

    if (txtExcludedUrls) {
      txtExcludedUrls.value = (currentSettings.excludedUrls || []).join(', ');
    }

    chipKeys.forEach(k => {
      if (chipInputs[k]) {
        chipInputs[k].checked = currentSettings.chips[k] !== false;
      }
    });
  });

  if (btnSaveExcluded) {
    btnSaveExcluded.addEventListener('click', () => {
      const raw = txtExcludedUrls?.value || '';
      const list = raw.split(/[,\n]/).map(s => s.trim().toLowerCase()).filter(Boolean);
      currentSettings.excludedUrls = list;
      saveAndNotify();
      showToast('Exclusões salvas!');
    });
  }

  function saveAndNotify() {
    storage.set({
      seo_subtitles_settings: currentSettings,
      'maciota.language': currentSettings.language || 'auto'
    }, () => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id) {
          chrome.tabs.sendMessage(tabs[0].id, {
            action: 'SETTINGS_UPDATED',
            settings: currentSettings
          }).catch(() => { });
        }
      });
    });
  }

  // Listeners for UI Changes
  toggleVisible.addEventListener('change', () => {
    currentSettings.visible = toggleVisible.checked;
    saveAndNotify();
  });

  if (toggleAppsBar) {
    toggleAppsBar.addEventListener('change', () => {
      currentSettings.showAppsBar = toggleAppsBar.checked;
      saveAndNotify();
    });
  }

  if (togglePersistGlobal) {
    togglePersistGlobal.addEventListener('change', () => {
      currentSettings.persistentGlobal = togglePersistGlobal.checked;
      saveAndNotify();
      showToast(togglePersistGlobal.checked ? 'Persistência Global ATIVA!' : 'Persistência Global desativada');
    });
  }

  selectPosition.addEventListener('change', () => {
    currentSettings.position = selectPosition.value;
    saveAndNotify();
  });

  selectTheme.addEventListener('change', () => {
    currentSettings.theme = selectTheme.value;
    saveAndNotify();
  });

  selectFont.addEventListener('change', () => {
    currentSettings.fontSize = selectFont.value;
    saveAndNotify();
  });

  if (selectLanguage) {
    selectLanguage.addEventListener('change', () => {
      currentSettings.language = selectLanguage.value;
      saveAndNotify();
      applyPopupLanguage();
      const langLabel = currentSettings.language === 'en' ? 'Language: English' : (currentSettings.language === 'pt-BR' ? 'Idioma: Português (Brasil)' : 'Language: Auto');
      showToast(langLabel);
    });
  }

  chipKeys.forEach(k => {
    if (chipInputs[k]) {
      chipInputs[k].addEventListener('change', () => {
        currentSettings.chips[k] = chipInputs[k].checked;
        saveAndNotify();
      });
    }
  });

  if (btnRefreshAlerts) {
    btnRefreshAlerts.addEventListener('click', () => {
      btnRefreshAlerts.textContent = 'Checando...';
      chrome.runtime.sendMessage({ action: 'REFRESH_GOOGLE_ALERTS' }, (res) => {
        btnRefreshAlerts.textContent = 'Checar Feeds Google ↻';
        showToast('Feeds atualizados!');
      });
    });
  }

  async function sendActionToActiveTab(actionName, toastText) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    chrome.tabs.sendMessage(tab.id, { action: actionName }, (res) => {
      if (chrome.runtime.lastError) {
        showToast('Abra uma página normal');
      } else {
        showToast(toastText);
      }
    });
  }

  btnCopy.addEventListener('click', () => {
    sendActionToActiveTab('COPY_ALL_DATA', 'Copiado p/ Excel!');
  });

  btnCsv.addEventListener('click', () => {
    sendActionToActiveTab('EXPORT_CSV', 'CSV Baixado!');
  });

  btnMd.addEventListener('click', () => {
    sendActionToActiveTab('EXPORT_MD', 'Markdown Baixado!');
  });

  btnPdf.addEventListener('click', () => {
    sendActionToActiveTab('EXPORT_PDF', 'Abrindo Impressão...');
  });
});
