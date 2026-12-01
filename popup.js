// Maciota Technical SEO v2.9.3 - Popup Controller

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
  const selectPosition = document.getElementById('select-position');
  const selectTheme = document.getElementById('select-theme');
  const selectFont = document.getElementById('select-font');
  const selectLanguage = document.getElementById('select-language');
  const toastEl = document.getElementById('toast-popup');
  const btnRefreshAlerts = document.getElementById('btn-refresh-alerts');
  const txtExcludedUrls = document.getElementById('txt-excluded-urls');
  const btnSaveExcluded = document.getElementById('btn-save-excluded');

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
    storage.set({ seo_subtitles_settings: currentSettings }, () => {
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
