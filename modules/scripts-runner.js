// Maciota Technical SEO v2.16.0 - Local Scripts & Commands Runner Module
// Lazy-loaded ONLY when user opens the Scripts Dashboard tab or clicks a script in Apps Bar.

const STORAGE_SCRIPTS_KEY = 'maciota_custom_scripts';
const STORAGE_CLIENT_MAP_KEY = 'maciota_script_client_map';
const STORAGE_LAST_CONFIG_KEY = 'maciota_script_last_config';

export const SCRIPT_PRESETS = [
  {
    id: 'preset_npm_urls',
    label: 'npm run audit (URLs diretas)',
    name: 'CWV Audit — URLs Diretas (npm)',
    type: 'npm',
    mode: 'terminal',
    workingDir: 'C:\\Audits\\cwv-auditor',
    command: 'npm run audit -- --cliente "{CLIENTE}" {URLS}',
    defaultConfig: '',
    writesUrlsFile: false
  },
  {
    id: 'preset_npm_config',
    label: 'npm run audit (--config urls.txt)',
    name: 'CWV Audit — Arquivo urls.txt (npm)',
    type: 'npm',
    mode: 'terminal',
    workingDir: 'C:\\Audits\\cwv-auditor',
    command: 'npm run audit -- --cliente "{CLIENTE}" --config {CONFIG}',
    defaultConfig: 'config/urls.txt',
    writesUrlsFile: true
  },
  {
    id: 'preset_bat_interactive',
    label: 'auditar.bat (Interativo)',
    name: 'CWV Audit — Modo Interativo (.bat)',
    type: 'bat',
    mode: 'terminal',
    workingDir: 'C:\\Audits\\cwv-auditor',
    command: 'auditar.bat',
    defaultConfig: '',
    writesUrlsFile: false
  },
  {
    id: 'preset_python_url',
    label: 'Script Python (URL atual)',
    name: 'Auditoria Python (URL atual)',
    type: 'python',
    mode: 'capture',
    workingDir: '',
    command: 'python audit.py --url "{URL}"',
    defaultConfig: '',
    writesUrlsFile: false
  }
];

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseUrlsInput(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const urls = [];
  for (const line of lines) {
    // Supports "URL", "URL | Template", or "URL\tTemplate" (Excel/Sheets 2-column paste)
    let candidate = line;
    if (line.includes('\t')) {
      candidate = line.split('\t')[0].trim();
    } else if (line.includes('|')) {
      candidate = line.split('|')[0].trim();
    } else if (/\s+/.test(line)) {
      candidate = line.split(/\s+/)[0].trim();
    }
    if (/^https?:\/\//i.test(candidate)) {
      urls.push(candidate);
    }
  }
  return { urls, rawLines: lines };
}

export function resolveScriptCommand(script, ctx = {}) {
  const currentUrl = ctx.currentUrl || window.location.href;
  let origin = '';
  let cleanDomain = '';
  try {
    const u = new URL(currentUrl);
    origin = u.origin;
    cleanDomain = u.hostname.replace(/^www\./, '');
  } catch (_) {}

  const cliente = String(ctx.cliente || cleanDomain || 'Cliente').trim();
  const configPath = String(ctx.configPath || script.defaultConfig || 'config/urls.txt').trim();
  const parsed = parseUrlsInput(ctx.urlsText || currentUrl);
  const urlsArgs = (parsed.urls.length > 0 ? parsed.urls : [currentUrl])
    .map((u) => `"${u.replace(/"/g, '')}"`)
    .join(' ');

  const cmd = String(script.command || '')
    .replace(/\{URL\}/g, currentUrl)
    .replace(/\{ORIGIN\}/g, origin)
    .replace(/\{DOMAIN\}/g, cleanDomain)
    .replace(/\{CLIENTE\}/g, cliente.replace(/"/g, ''))
    .replace(/\{URLS\}/g, urlsArgs)
    .replace(/\{CONFIG\}/g, configPath);

  return {
    command: cmd,
    cliente,
    configPath,
    urlsFileContent: parsed.rawLines.length > 0 ? parsed.rawLines.join('\n') + '\n' : `${currentUrl}\n`
  };
}

export function getRegisteredScripts() {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([STORAGE_SCRIPTS_KEY], (res) => {
        if (chrome.runtime.lastError) {
          resolve([]);
          return;
        }
        resolve(Array.isArray(res[STORAGE_SCRIPTS_KEY]) ? res[STORAGE_SCRIPTS_KEY] : []);
      });
    } catch (_) {
      resolve([]);
    }
  });
}

export function saveRegisteredScripts(scripts) {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.set({ [STORAGE_SCRIPTS_KEY]: scripts }, () => resolve());
    } catch (_) {
      resolve();
    }
  });
}

export function getSavedContextParams(domain) {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([STORAGE_CLIENT_MAP_KEY, STORAGE_LAST_CONFIG_KEY], (res) => {
        const map = res[STORAGE_CLIENT_MAP_KEY] || {};
        resolve({
          cliente: map[domain] || '',
          configPath: res[STORAGE_LAST_CONFIG_KEY] || 'config/urls.txt'
        });
      });
    } catch (_) {
      resolve({ cliente: '', configPath: 'config/urls.txt' });
    }
  });
}

export function saveContextParams(domain, cliente, configPath) {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([STORAGE_CLIENT_MAP_KEY], (res) => {
        const map = res[STORAGE_CLIENT_MAP_KEY] || {};
        if (domain && cliente) map[domain] = cliente;
        chrome.storage.local.set({
          [STORAGE_CLIENT_MAP_KEY]: map,
          [STORAGE_LAST_CONFIG_KEY]: configPath || 'config/urls.txt'
        }, () => resolve());
      });
    } catch (_) {
      resolve();
    }
  });
}

export function pingNativeHost() {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ action: 'PING_NATIVE_HOST' }, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ connected: false, hostMissing: true, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp || { connected: false, hostMissing: true });
      });
    } catch (err) {
      resolve({ connected: false, hostMissing: true, error: err.message });
    }
  });
}

export function executeRegisteredScript(script, ctx = {}) {
  const resolved = resolveScriptCommand(script, ctx);
  const payload = {
    action: 'RUN_LOCAL_SCRIPT',
    command: resolved.command,
    workingDir: script.workingDir || '',
    mode: script.mode || 'terminal',
    urlsFilePath: script.writesUrlsFile ? resolved.configPath : '',
    urlsFileContent: script.writesUrlsFile ? resolved.urlsFileContent : undefined
  };

  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(payload, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({
            ok: false,
            hostMissing: true,
            resolvedCommand: resolved.command,
            error: chrome.runtime.lastError.message
          });
          return;
        }
        resolve({ ...(resp || { ok: false }), resolvedCommand: resolved.command });
      });
    } catch (err) {
      resolve({ ok: false, hostMissing: true, resolvedCommand: resolved.command, error: err.message });
    }
  });
}

export function downloadBatForScript(script, ctx = {}) {
  const resolved = resolveScriptCommand(script, ctx);
  const lines = ['@echo off'];
  if (script.workingDir) {
    lines.push(`cd /d "${script.workingDir}"`);
  }
  lines.push(`echo Executando: ${script.name}`);
  lines.push(resolved.command);
  lines.push('pause');

  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'application/bat' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const safeName = (script.name || 'script').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 40);
  a.download = `${safeName}.bat`;
  a.click();
}

function getTypeBadge(type) {
  switch (type) {
    case 'python': return { label: 'PYTHON', color: '#38bdf8' };
    case 'bat': return { label: '.BAT', color: '#f59e0b' };
    case 'npm': return { label: 'NPM', color: '#ef4444' };
    default: return { label: 'CLI', color: '#a78bfa' };
  }
}

export async function renderScriptsDashboardTab(pane, currentUrl, lang = 'en', showToast, onScriptsChanged) {
  if (!pane) return;
  const isEn = lang === 'en';

  let cleanDomain = '';
  try {
    cleanDomain = new URL(currentUrl).hostname.replace(/^www\./, '');
  } catch (_) {}

  const [scripts, savedCtx, hostStatus] = await Promise.all([
    getRegisteredScripts(),
    getSavedContextParams(cleanDomain),
    pingNativeHost()
  ]);

  let editingId = null;

  function render() {
    const extId = hostStatus.extensionId || chrome.runtime?.id || '<SEU_EXTENSION_ID>';
    const hostOk = Boolean(hostStatus.connected);

    pane.innerHTML = `
      <div class="audit-section-header">
        <div>
          <h3 style="margin:0;">${isEn ? 'Scripts &amp; Local Commands (Python, .BAT, npm)' : 'Scripts &amp; Comandos Locais (Python, .BAT, npm)'}</h3>
          <div style="font-size:13px; color:var(--text-muted); margin-top:4px;">
            ${isEn
              ? 'Register your audit scripts here and run them 1-click from the Apps Bar or Dashboard. Zero idle overhead.'
              : 'Cadastre seus scripts de auditoria aqui e execute em 1 clique pela barra Apps ou pelo Dashboard. Zero impacto no carregamento.'}
          </div>
        </div>
      </div>

      <!-- STATUS DO HOST NATIVO -->
      <div class="audit-card" style="margin-bottom:14px; border-left:4px solid ${hostOk ? 'var(--good)' : 'var(--warn)'};">
        <div class="audit-card-title">
          <span>🖥️ ${isEn ? 'Local Execution Bridge (Chrome Native Messaging)' : 'Ponte de Execução Local (Chrome Native Messaging)'}</span>
          <span class="audit-counter ${hostOk ? 'counter-good' : 'counter-warn'}">
            ${hostOk ? (isEn ? 'CONNECTED' : 'CONECTADO') : (isEn ? 'NOT INSTALLED' : 'NÃO INSTALADO')}
          </span>
        </div>
        <div class="audit-card-value" style="font-size:13px; line-height:1.5;">
          ${hostOk ? `
            <span style="color:var(--good); font-weight:600;">✓ ${isEn ? 'Ready to launch Python, .BAT and npm scripts directly.' : 'Pronto para executar scripts Python, .BAT e npm diretamente.'}</span>
            <button type="button" class="action-btn" id="scripts-btn-ping" style="margin-left:8px;">🔄 ${isEn ? 'Re-test' : 'Testar novamente'}</button>
          ` : `
            <div>${isEn
              ? 'To execute local commands directly from Chrome (without downloading .bat), run the host installer once:'
              : 'Para executar comandos locais direto do Chrome (sem precisar baixar .bat), execute o instalador do host uma única vez:'}</div>
            <div style="margin-top:8px; display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
              <code style="padding:4px 8px; background:var(--chip-bg); border:1px solid var(--border); border-radius:4px;">native-host\\install-host.bat ${escapeHtml(extId)}</code>
              <button type="button" class="action-btn" id="scripts-btn-copy-install">📋 ${isEn ? 'Copy Command' : 'Copiar Comando'}</button>
              <button type="button" class="action-btn" id="scripts-btn-ping">🔄 ${isEn ? 'Test Connection' : 'Testar Conexão'}</button>
            </div>
            <div style="margin-top:6px; color:var(--text-muted); font-size:12px;">
              ${isEn
                ? 'Requires Node.js installed. While not installed, you can still Copy Commands and Download .BAT launchers.'
                : 'Requer Node.js instalado. Enquanto não instalar, você ainda pode Copiar Comandos e Baixar arquivos .BAT prontos.'}
            </div>
          `}
        </div>
      </div>

      <!-- PARÂMETROS DA EXECUÇÃO ATUAL -->
      <div class="audit-card" style="margin-bottom:14px;">
        <div class="audit-card-title">
          <span>⚙️ ${isEn ? 'Execution Context &amp; Parameters' : 'Parâmetros da Auditoria Atual'}</span>
          <span style="font-size:12px; color:var(--text-muted);">${isEn ? 'Placeholders:' : 'Variáveis:'} <code>{CLIENTE}</code> <code>{URL}</code> <code>{URLS}</code> <code>{CONFIG}</code> <code>{DOMAIN}</code></span>
        </div>
        <div class="audit-card-value" style="display:grid; grid-template-columns: 1fr 1fr; gap:10px; font-size:13px;">
          <div>
            <label style="display:block; font-weight:600; margin-bottom:4px;">{CLIENTE} (${escapeHtml(cleanDomain || 'site')})</label>
            <input type="text" id="scripts-ctx-cliente" value="${escapeHtml(savedCtx.cliente || '')}" placeholder="Ex: Acme Corp" style="width:100%; box-sizing:border-box; padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--chip-bg); color:var(--text-main);">
          </div>
          <div>
            <label style="display:block; font-weight:600; margin-bottom:4px;">{CONFIG} (${isEn ? 'Config file path' : 'Caminho do arquivo .txt'})</label>
            <input type="text" id="scripts-ctx-config" value="${escapeHtml(savedCtx.configPath || 'config/urls.txt')}" placeholder="config/urls.txt" style="width:100%; box-sizing:border-box; padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--chip-bg); color:var(--text-main);">
          </div>
          <div style="grid-column: 1 / -1;">
            <label style="display:block; font-weight:600; margin-bottom:4px;">{URLS} (${isEn ? '1 per line — accepts URL, URL | Template or Excel/Sheets 2 columns' : '1 por linha — aceita URL, URL | Template ou 2 colunas do Excel/Sheets'})</label>
            <textarea id="scripts-ctx-urls" rows="3" style="width:100%; box-sizing:border-box; padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--chip-bg); color:var(--text-main); font-family:var(--font-mono); font-size:12px;">${escapeHtml(currentUrl)}</textarea>
          </div>
        </div>
      </div>

      <!-- LISTA DE SCRIPTS CADASTRADOS -->
      <div class="audit-card" style="margin-bottom:14px;">
        <div class="audit-card-title">
          <span>📜 ${isEn ? 'Registered Scripts' : 'Scripts Cadastrados'}</span>
          <span class="audit-counter">${scripts.length}</span>
        </div>
        <div class="audit-card-value" id="scripts-list-container">
          ${scripts.length === 0 ? `
            <div style="color:var(--text-muted); font-size:13px; padding:8px 0;">
              ${isEn ? 'No scripts registered yet. Use the form or quick presets below to add your first script.' : 'Nenhum script cadastrado ainda. Use o formulário ou os modelos rápidos abaixo para cadastrar.'}
            </div>
          ` : scripts.map((s) => {
            const badge = getTypeBadge(s.type);
            return `
              <div style="border:1px solid var(--border); border-radius:8px; padding:10px; margin-bottom:8px; background:var(--chip-bg);">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-size:11px; font-weight:700; padding:2px 6px; border-radius:4px; background:${badge.color}; color:#0f172a;">${badge.label}</span>
                    <strong>${escapeHtml(s.name)}</strong>
                    <span style="font-size:11px; color:var(--text-muted);">(${s.mode === 'capture' ? (isEn ? 'Background' : 'Background/Saída') : (isEn ? 'Interactive Terminal' : 'Terminal Interativo')})</span>
                  </div>
                  <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" class="action-btn btn-script-run" data-id="${escapeHtml(s.id)}" style="background:var(--accent); color:#0f172a; font-weight:700;">▶ ${isEn ? 'Run' : 'Executar'}</button>
                    <button type="button" class="action-btn btn-script-copy" data-id="${escapeHtml(s.id)}">📋 ${isEn ? 'Copy' : 'Copiar'}</button>
                    <button type="button" class="action-btn btn-script-bat" data-id="${escapeHtml(s.id)}">💾 .bat</button>
                    <button type="button" class="action-btn btn-script-edit" data-id="${escapeHtml(s.id)}">✏️</button>
                    <button type="button" class="action-btn btn-script-del" data-id="${escapeHtml(s.id)}" style="color:var(--danger);">🗑️</button>
                  </div>
                </div>
                <div style="font-family:var(--font-mono); font-size:12px; color:var(--text-muted); margin-top:6px; word-break:break-all;">
                  ${s.workingDir ? `<div>📁 ${escapeHtml(s.workingDir)}</div>` : ''}
                  <div>❯ ${escapeHtml(s.command)}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- SAÍDA DO ÚLTIMO COMANDO (MODO BACKGROUND) -->
      <div class="audit-card" id="scripts-output-card" style="display:none; margin-bottom:14px;">
        <div class="audit-card-title">
          <span>📟 ${isEn ? 'Command Output' : 'Saída do Comando'}</span>
          <span class="audit-counter" id="scripts-output-status"></span>
        </div>
        <pre class="audit-code-pre" id="scripts-output-pre" style="margin:0; white-space:pre-wrap;"></pre>
      </div>

      <!-- CADASTRO / EDIÇÃO DE SCRIPT -->
      <div class="audit-card">
        <div class="audit-card-title">
          <span id="scripts-form-title">➕ ${isEn ? 'Register New Script / Command' : 'Cadastrar Novo Script / Comando'}</span>
        </div>
        <div class="audit-card-value" style="font-size:13px;">
          <div style="margin-bottom:10px; display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <span style="color:var(--text-muted); font-size:12px;">${isEn ? 'Quick presets:' : 'Modelos rápidos:'}</span>
            ${SCRIPT_PRESETS.map((p) => `
              <button type="button" class="action-btn btn-script-preset" data-preset="${escapeHtml(p.id)}" style="font-size:12px;">+ ${escapeHtml(p.label)}</button>
            `).join('')}
          </div>

          <div style="display:grid; grid-template-columns: 2fr 1fr 1fr; gap:10px; margin-bottom:10px;">
            <div>
              <label style="display:block; font-weight:600; margin-bottom:4px;">${isEn ? 'Name' : 'Nome'}</label>
              <input type="text" id="script-f-name" placeholder="Ex: Auditoria CWV (npm)" style="width:100%; box-sizing:border-box; padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--chip-bg); color:var(--text-main);">
            </div>
            <div>
              <label style="display:block; font-weight:600; margin-bottom:4px;">${isEn ? 'Type' : 'Tipo'}</label>
              <select id="script-f-type" style="width:100%; padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--chip-bg); color:var(--text-main);">
                <option value="npm">npm</option>
                <option value="python">Python (.py)</option>
                <option value="bat">Executável (.bat)</option>
                <option value="cmd">Comando CLI</option>
              </select>
            </div>
            <div>
              <label style="display:block; font-weight:600; margin-bottom:4px;">${isEn ? 'Execution Mode' : 'Modo de Execução'}</label>
              <select id="script-f-mode" style="width:100%; padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--chip-bg); color:var(--text-main);">
                <option value="terminal">${isEn ? 'Interactive Terminal' : 'Terminal Interativo'}</option>
                <option value="capture">${isEn ? 'Background (Capture Output)' : 'Background (Capturar Saída)'}</option>
              </select>
            </div>
          </div>

          <div style="margin-bottom:10px;">
            <label style="display:block; font-weight:600; margin-bottom:4px;">${isEn ? 'Working Directory (optional)' : 'Pasta do Projeto / Diretório (opcional)'}</label>
            <input type="text" id="script-f-workdir" placeholder="Ex: C:\\Audits\\cwv-auditor" style="width:100%; box-sizing:border-box; padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--chip-bg); color:var(--text-main); font-family:var(--font-mono);">
          </div>

          <div style="margin-bottom:10px;">
            <label style="display:block; font-weight:600; margin-bottom:4px;">${isEn ? 'Command' : 'Comando'}</label>
            <input type="text" id="script-f-cmd" placeholder='Ex: npm run audit -- --cliente "{CLIENTE}" {URLS}' style="width:100%; box-sizing:border-box; padding:6px 8px; border-radius:6px; border:1px solid var(--border); background:var(--chip-bg); color:var(--text-main); font-family:var(--font-mono);">
          </div>

          <div style="display:flex; align-items:center; gap:14px; margin-bottom:12px; flex-wrap:wrap;">
            <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
              <input type="checkbox" id="script-f-write-urls">
              <span>${isEn ? 'Write {URLS} into {CONFIG} file before running' : 'Gravar {URLS} no arquivo {CONFIG} antes de executar'}</span>
            </label>
          </div>

          <div style="display:flex; gap:8px;">
            <button type="button" class="action-btn" id="script-f-save" style="background:var(--accent); color:#0f172a; font-weight:700;">💾 ${isEn ? 'Save Script' : 'Salvar Script'}</button>
            <button type="button" class="action-btn" id="script-f-cancel" style="display:none;">${isEn ? 'Cancel Edit' : 'Cancelar Edição'}</button>
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  function getContextFromInputs() {
    const cliente = pane.querySelector('#scripts-ctx-cliente')?.value || '';
    const configPath = pane.querySelector('#scripts-ctx-config')?.value || 'config/urls.txt';
    const urlsText = pane.querySelector('#scripts-ctx-urls')?.value || currentUrl;
    saveContextParams(cleanDomain, cliente, configPath);
    return { currentUrl, cliente, configPath, urlsText };
  }

  function bindEvents() {
    pane.querySelector('#scripts-btn-ping')?.addEventListener('click', async () => {
      const res = await pingNativeHost();
      Object.assign(hostStatus, res);
      if (showToast) {
        showToast(res.connected ? '✓ Host Nativo conectado!' : 'Host Nativo ainda não conectado.');
      }
      render();
    });

    pane.querySelector('#scripts-btn-copy-install')?.addEventListener('click', () => {
      const extId = hostStatus.extensionId || chrome.runtime?.id || '';
      const cmd = `native-host\\install-host.bat ${extId}`;
      navigator.clipboard.writeText(cmd).then(() => {
        if (showToast) showToast('Comando de instalação copiado! Execute na pasta da extensão.');
      });
    });

    pane.querySelectorAll('.btn-script-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = SCRIPT_PRESETS.find((p) => p.id === btn.dataset.preset);
        if (!preset) return;
        pane.querySelector('#script-f-name').value = preset.name;
        pane.querySelector('#script-f-type').value = preset.type;
        pane.querySelector('#script-f-mode').value = preset.mode;
        pane.querySelector('#script-f-workdir').value = preset.workingDir;
        pane.querySelector('#script-f-cmd').value = preset.command;
        pane.querySelector('#script-f-write-urls').checked = Boolean(preset.writesUrlsFile);
        if (preset.defaultConfig) {
          const cfgEl = pane.querySelector('#scripts-ctx-config');
          if (cfgEl) cfgEl.value = preset.defaultConfig;
        }
      });
    });

    pane.querySelector('#script-f-save')?.addEventListener('click', async () => {
      const name = pane.querySelector('#script-f-name').value.trim();
      const type = pane.querySelector('#script-f-type').value;
      const mode = pane.querySelector('#script-f-mode').value;
      const workingDir = pane.querySelector('#script-f-workdir').value.trim();
      const command = pane.querySelector('#script-f-cmd').value.trim();
      const writesUrlsFile = Boolean(pane.querySelector('#script-f-write-urls').checked);

      if (!name || !command) {
        if (showToast) showToast('Informe pelo menos Nome e Comando do script.');
        return;
      }

      if (editingId) {
        const idx = scripts.findIndex((s) => s.id === editingId);
        if (idx >= 0) {
          scripts[idx] = { ...scripts[idx], name, type, mode, workingDir, command, writesUrlsFile };
        }
        editingId = null;
      } else {
        scripts.push({
          id: `scr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          type,
          mode,
          workingDir,
          command,
          writesUrlsFile
        });
      }

      await saveRegisteredScripts(scripts);
      if (onScriptsChanged) onScriptsChanged(scripts);
      if (showToast) showToast('✓ Script salvo com sucesso!');
      render();
    });

    pane.querySelector('#script-f-cancel')?.addEventListener('click', () => {
      editingId = null;
      render();
    });

    pane.querySelectorAll('.btn-script-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = scripts.find((item) => item.id === btn.dataset.id);
        if (!s) return;
        editingId = s.id;
        pane.querySelector('#scripts-form-title').textContent = `✏️ ${isEn ? 'Edit Script' : 'Editar Script'}: ${s.name}`;
        pane.querySelector('#script-f-name').value = s.name;
        pane.querySelector('#script-f-type').value = s.type || 'cmd';
        pane.querySelector('#script-f-mode').value = s.mode || 'terminal';
        pane.querySelector('#script-f-workdir').value = s.workingDir || '';
        pane.querySelector('#script-f-cmd').value = s.command || '';
        pane.querySelector('#script-f-write-urls').checked = Boolean(s.writesUrlsFile);
        pane.querySelector('#script-f-cancel').style.display = 'inline-flex';
        pane.querySelector('#script-f-name').focus();
      });
    });

    pane.querySelectorAll('.btn-script-del').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = scripts.findIndex((item) => item.id === btn.dataset.id);
        if (idx < 0) return;
        scripts.splice(idx, 1);
        await saveRegisteredScripts(scripts);
        if (onScriptsChanged) onScriptsChanged(scripts);
        if (showToast) showToast('Script removido.');
        render();
      });
    });

    pane.querySelectorAll('.btn-script-copy').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = scripts.find((item) => item.id === btn.dataset.id);
        if (!s) return;
        const resolved = resolveScriptCommand(s, getContextFromInputs());
        const full = s.workingDir ? `cd /d "${s.workingDir}" && ${resolved.command}` : resolved.command;
        navigator.clipboard.writeText(full).then(() => {
          if (showToast) showToast('📋 Comando copiado!');
        });
      });
    });

    pane.querySelectorAll('.btn-script-bat').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = scripts.find((item) => item.id === btn.dataset.id);
        if (!s) return;
        downloadBatForScript(s, getContextFromInputs());
        if (showToast) showToast('💾 Arquivo .bat baixado!');
      });
    });

    pane.querySelectorAll('.btn-script-run').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const s = scripts.find((item) => item.id === btn.dataset.id);
        if (!s) return;
        const ctx = getContextFromInputs();
        if (showToast) showToast(`▶ Executando "${s.name}"...`);
        const res = await executeRegisteredScript(s, ctx);

        if (res.hostMissing) {
          if (showToast) showToast('Host Nativo não instalado. Instale o host ou use Copiar / .bat.');
          return;
        }

        if (res.mode === 'terminal' && res.ok) {
          if (showToast) showToast(`🖥️ Terminal aberto para "${s.name}"!`);
          return;
        }

        const outCard = pane.querySelector('#scripts-output-card');
        const outPre = pane.querySelector('#scripts-output-pre');
        const outStatus = pane.querySelector('#scripts-output-status');
        if (outCard && outPre && outStatus) {
          outCard.style.display = 'block';
          outStatus.className = `audit-counter ${res.ok ? 'counter-good' : 'counter-danger'}`;
          outStatus.textContent = res.ok ? `OK (exit ${res.exitCode ?? 0})` : `ERRO (exit ${res.exitCode ?? '?'})`;
          const parts = [`$ ${res.resolvedCommand}`];
          if (res.stdout) parts.push(res.stdout);
          if (res.stderr) parts.push(`[stderr]\n${res.stderr}`);
          if (res.error) parts.push(`[erro]\n${res.error}`);
          outPre.textContent = parts.join('\n\n');
        }
      });
    });
  }

  render();
}
