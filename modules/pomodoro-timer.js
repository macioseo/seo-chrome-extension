// Maciota Technical SEO v2.15.3 - Pomodoro & Tasks Module (Lazy-Loaded)
// Zero-overhead when disabled. Supports Momentos, MD/JSON/RSS-Atom intake, and Tab-Linked Auto-Tracking.

export const MOMENTS = ['Planejamento', 'Raciocínio', 'Mecânico', 'Comunicação'];

export function getTodayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeMoment(raw) {
  const s = String(raw || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (s.includes('comun') || s.includes('comm')) return 'Comunicação';
  if (s.includes('mecan') || s.includes('mech') || s.includes('exec')) return 'Mecânico';
  if (s.includes('rac') || s.includes('reason') || s.includes('focus') || s.includes('deep')) return 'Raciocínio';
  if (s.includes('plan')) return 'Planejamento';
  return 'Raciocínio';
}

export function getMomentLabel(moment, lang = 'pt-BR') {
  const isEn = lang === 'en';
  const map = {
    Planejamento: isEn ? 'Planning' : 'Planejamento',
    Raciocínio: isEn ? 'Reasoning' : 'Raciocínio',
    Mecânico: isEn ? 'Mechanical' : 'Mecânico',
    Comunicação: isEn ? 'Communication' : 'Comunicação'
  };
  return map[moment] || moment;
}

export function getMomentStyle(moment) {
  switch (moment) {
    case 'Planejamento':
      return { color: 'var(--accent)', bg: 'var(--chip)', icon: '🧭' };
    case 'Raciocínio':
      return { color: 'var(--good)', bg: 'var(--rx-green-3)', icon: '🧠' };
    case 'Mecânico':
      return { color: 'var(--warn)', bg: 'var(--rx-amber-3)', icon: '⚙️' };
    case 'Comunicação':
      return { color: 'var(--info)', bg: 'var(--chip)', icon: '💬' };
    default:
      return { color: 'var(--text-2)', bg: 'var(--chip)', icon: '📌' };
  }
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toIsoDate(rawDate) {
  if (!rawDate) return getTodayIsoDate();
  const s = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return getTodayIsoDate();
}

export function parseTasksFromMarkdown(mdText) {
  if (!mdText || typeof mdText !== 'string') return [];
  const fullRe = /^-\s*\[([ xX])\]\s*(\d{4}-\d{2}-\d{2})\s*\|\s*\[([^\]]+)\]\s*\|\s*(\d+)m?\s*\|\s*(.+)$/;
  const simpleRe = /^-\s*\[([ xX])\]\s*(.+)$/;
  const today = getTodayIsoDate();
  const tasks = [];

  mdText.split(/\r?\n/).forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) return;
    const mFull = line.match(fullRe);
    if (mFull) {
      tasks.push({
        id: `md-${Date.now()}-${idx}`,
        done: mFull[1].toLowerCase() === 'x',
        dueDate: mFull[2],
        moment: normalizeMoment(mFull[3]),
        durationMin: Math.max(1, Math.min(180, parseInt(mFull[4], 10) || 25)),
        elapsedSec: 0,
        title: mFull[5].trim(),
        tabRules: { matchMode: 'ANY', patterns: [] }
      });
      return;
    }
    const mSimple = line.match(simpleRe);
    if (mSimple) {
      tasks.push({
        id: `md-${Date.now()}-${idx}`,
        done: mSimple[1].toLowerCase() === 'x',
        dueDate: today,
        moment: 'Raciocínio',
        durationMin: 25,
        elapsedSec: 0,
        title: mSimple[2].trim(),
        tabRules: { matchMode: 'ANY', patterns: [] }
      });
    }
  });
  return tasks;
}

export function exportTasksToMarkdown(tasks = []) {
  if (!tasks.length) return '# Pomodoro Tasks\n';
  return tasks.map((t) => {
    const chk = t.done ? 'x' : ' ';
    const date = toIsoDate(t.dueDate);
    const mom = normalizeMoment(t.moment);
    const mins = Math.max(1, parseInt(t.durationMin, 10) || 25);
    return `- [${chk}] ${date} | [${mom}] | ${mins}m | ${t.title}`;
  }).join('\n');
}

export function parseTasksFromFeedPayload(payload) {
  if (!payload) return [];
  if (payload.format === 'json' && Array.isArray(payload.items)) {
    return payload.items.map((item, idx) => ({
      id: item.id ? String(item.id) : `json-${Date.now()}-${idx}`,
      title: String(item.title || item.name || item.task || 'Untitled Task').trim(),
      dueDate: toIsoDate(item.dueDate || item.date || item.due || item.published),
      moment: normalizeMoment(item.moment || item.category || item.tag),
      durationMin: Math.max(1, Math.min(180, parseInt(item.durationMin || item.minutes || item.duration, 10) || 25)),
      elapsedSec: 0,
      done: Boolean(item.done || item.completed),
      tabRules: {
        matchMode: item.tabRules?.matchMode === 'ALL' ? 'ALL' : 'ANY',
        patterns: Array.isArray(item.tabRules?.patterns) ? item.tabRules.patterns.filter(Boolean) : []
      }
    }));
  }

  if (payload.format === 'xml' && typeof payload.rawText === 'string') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(payload.rawText, 'text/xml');
      const rssItems = Array.from(doc.querySelectorAll('item, entry'));
      return rssItems.slice(0, 60).map((node, idx) => {
        const title = (node.querySelector('title')?.textContent || 'Feed Task').trim();
        const rawDate = node.querySelector('pubDate, updated, published, date')?.textContent || '';
        const cat = node.querySelector('category')?.getAttribute('term') || node.querySelector('category')?.textContent || '';
        const durMatch = title.match(/\b(\d{1,3})\s*m(?:in)?\b/i);
        return {
          id: `rss-${Date.now()}-${idx}`,
          title,
          dueDate: toIsoDate(rawDate),
          moment: normalizeMoment(cat || title),
          durationMin: durMatch ? Math.max(1, Math.min(180, parseInt(durMatch[1], 10))) : 25,
          elapsedSec: 0,
          done: false,
          tabRules: { matchMode: 'ANY', patterns: [] }
        };
      });
    } catch (_) {
      return [];
    }
  }

  return [];
}

export function filterTasksByScope(tasks = [], scope = 'day') {
  const today = getTodayIsoDate();
  const now = new Date();
  if (scope === 'day') {
    return tasks.filter((t) => toIsoDate(t.dueDate) === today);
  }
  if (scope === 'week') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(start.getTime() + 7 * 86400000);
    return tasks.filter((t) => {
      const d = new Date(`${toIsoDate(t.dueDate)}T12:00:00`);
      return d >= start && d <= end;
    });
  }
  if (scope === 'month') {
    const ym = today.slice(0, 7);
    return tasks.filter((t) => toIsoDate(t.dueDate).startsWith(ym));
  }
  return tasks;
}

export function renderTodayPopoverHtml(tasks = [], pomoState = {}, lang = 'pt-BR') {
  const isEn = lang === 'en';
  const todayTasks = filterTasksByScope(tasks, 'day');
  const pendingCount = todayTasks.filter((t) => !t.done).length;

  const rowsHtml = todayTasks.length === 0
    ? `<div style="padding:12px; font-size:13px; color:var(--text-2); text-align:center; line-height:1.45;">
        ${isEn
          ? 'No tasks registered in the dashboard for today. Open <strong>Details → Pomodoro &amp; Tasks</strong> to add or import.'
          : 'Nenhuma tarefa foi cadastrada no dashboard para hoje. Abra <strong>Detalhes → Pomodoro &amp; Tarefas</strong> para cadastrar ou importar.'}
       </div>`
    : todayTasks.map((t) => {
        const isActive = pomoState?.activeTaskId === t.id;
        const st = getMomentStyle(t.moment);
        const minsDone = Math.floor((t.elapsedSec || 0) / 60);
        return `
          <div class="pomo-pop-row" style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:7px 9px; border-radius:6px; background:${isActive ? 'var(--rx-green-3)' : 'var(--chip)'}; border:1px solid ${isActive ? 'var(--good)' : 'var(--border)'}; margin-bottom:5px;">
            <button type="button" class="pomo-pop-select" data-task-id="${escapeHtml(t.id)}" style="background:none; border:none; color:var(--text); text-align:left; cursor:pointer; flex:1; min-width:0; display:flex; align-items:center; gap:6px; font-size:13px;">
              <span>${isActive ? '▶' : st.icon}</span>
              <span style="font-size:12px; color:${st.color}; font-weight:600; flex-shrink:0;">[${escapeHtml(getMomentLabel(t.moment, lang))} · ${t.durationMin}m]</span>
              <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; ${t.done ? 'text-decoration:line-through; opacity:0.6;' : 'font-weight:600;'}">${escapeHtml(t.title)}</span>
            </button>
            <span style="font-size:11px; color:var(--text-2); flex-shrink:0;">${minsDone}m</span>
            <button type="button" class="pomo-pop-done" data-task-id="${escapeHtml(t.id)}" title="${isEn ? 'Toggle done' : 'Marcar como concluída'}" style="min-width:26px; min-height:26px; border-radius:4px; border:1px solid var(--border); background:var(--surface); color:var(--text); cursor:pointer; font-size:12px;">
              ${t.done ? '✓' : '○'}
            </button>
          </div>
        `;
      }).join('');

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; padding-bottom:6px; border-bottom:1px solid var(--border);">
      <strong style="font-size:13px; color:var(--text);">🕒 ${isEn ? "Today's Tasks" : 'Tarefas de Hoje'} (${getTodayIsoDate()})</strong>
      <span style="font-size:12px; color:var(--text-2);">${pendingCount} ${isEn ? 'pending' : 'pendente(s)'}</span>
    </div>
    <div style="max-height:240px; overflow-y:auto;">${rowsHtml}</div>
    <div style="margin-top:6px; padding-top:6px; border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; font-size:12px;">
      <span style="color:var(--text-2);">${isEn ? 'Mode:' : 'Modo:'} <strong>${pomoState?.mode === 'shortBreak' ? (isEn ? 'Short Break' : 'Pausa Curta') : (pomoState?.mode === 'longBreak' ? (isEn ? 'Long Break' : 'Pausa Longa') : (isEn ? 'Focus' : 'Foco'))}</strong></span>
      <button type="button" id="pomo-pop-open-tab" style="background:none; border:none; color:var(--accent); font-weight:600; cursor:pointer; font-size:12px;">
        ${isEn ? 'Manage all tasks ↗' : 'Gerenciar tarefas ↗'}
      </button>
    </div>
  `;
}

export function renderPomodoroTabHtml({ enabled, tasks = [], pomoState = {}, scope = 'day', feedUrl = '', alerts = {}, volume = 70, lang = 'pt-BR' }) {
  const isEn = lang === 'en';
  const alertCfg = {
    pulse: alerts.pulse !== false,
    overtime: alerts.overtime !== false,
    sound: alerts.sound !== false,
    balloonActions: alerts.balloonActions !== false,
    tabBadge: alerts.tabBadge !== false
  };
  const safeVol = Math.max(0, Math.min(100, Number(volume ?? 70)));
  const filtered = filterTasksByScope(tasks, scope);
  const today = getTodayIsoDate();

  const tasksHtml = filtered.length === 0
    ? `<div style="padding:14px; text-align:center; color:var(--text-muted); font-size:14px;">${isEn ? 'No tasks in this period.' : 'Nenhuma tarefa neste período.'}</div>`
    : filtered.map((t) => {
        const st = getMomentStyle(t.moment);
        const isActive = pomoState?.activeTaskId === t.id;
        const patterns = t.tabRules?.patterns || [];
        return `
          <div style="border:1px solid ${isActive ? 'var(--good)' : 'var(--modal-border)'}; background:${isActive ? 'var(--rx-green-3)' : 'var(--modal-card)'}; border-radius:8px; padding:10px 12px; margin-bottom:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:200px;">
                <input type="checkbox" class="pomo-task-check" data-task-id="${escapeHtml(t.id)}" ${t.done ? 'checked' : ''} style="cursor:pointer;">
                <span style="font-size:12px; padding:2px 8px; border-radius:999px; background:${st.bg}; color:${st.color}; border:1px solid var(--border); font-weight:600;">
                  ${st.icon} ${escapeHtml(getMomentLabel(t.moment, lang))}
                </span>
                <strong style="font-size:14px; color:var(--text); ${t.done ? 'text-decoration:line-through; opacity:0.6;' : ''}">${escapeHtml(t.title)}</strong>
              </div>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span style="font-size:12px; color:var(--text-2);">${escapeHtml(t.dueDate)} · ${t.durationMin}m (${Math.floor((t.elapsedSec || 0) / 60)}m ${isEn ? 'done' : 'feito'})</span>
                <button type="button" class="action-btn action-btn-secondary pomo-task-focus-btn" data-task-id="${escapeHtml(t.id)}" style="min-height:30px; padding:3px 10px; font-size:12px;">
                  ${isActive ? (isEn ? 'Active' : 'Ativa') : (isEn ? '▶ Focus' : '▶ Focar')}
                </button>
                <button type="button" class="action-btn action-btn-secondary pomo-task-del-btn" data-task-id="${escapeHtml(t.id)}" style="min-height:30px; padding:3px 8px; font-size:12px;" title="${isEn ? 'Delete task' : 'Excluir tarefa'}">
                  ✕
                </button>
              </div>
            </div>
            ${patterns.length > 0 ? `
              <div style="margin-top:6px; font-size:12px; color:var(--text-2);">
                🔗 <strong>${t.tabRules?.matchMode === 'ALL' ? (isEn ? 'All open tabs:' : 'Todas abertas:') : (isEn ? 'Any matching tab:' : 'Qualquer aba:')}</strong>
                <code>${escapeHtml(patterns.join(' , '))}</code>
              </div>
            ` : ''}
          </div>
        `;
      }).join('');

  return `
    <div style="display:flex; flex-direction:column; gap:14px;">
      <!-- Ativação & Conceito -->
      <div class="audit-card">
        <div class="audit-card-title">
          <span>🕒 ${isEn ? 'Pomodoro Timeboxing &amp; ADHD-Friendly Moments' : 'Pomodoro de Organização &amp; Momentos (TDAH-Friendly)'}</span>
          <label style="display:inline-flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; text-transform:none; font-weight:600; color:var(--text);">
            <input type="checkbox" id="pomo-tab-toggle-enabled" ${enabled ? 'checked' : ''}>
            <span>${enabled ? (isEn ? 'Enabled on HUD' : 'Ativo na Barra') : (isEn ? 'Disabled (0 KB idle)' : 'Desativado (0 KB em espera)')}</span>
          </label>
        </div>
        <div style="font-size:13px; color:var(--text-2); line-height:1.45;">
          ${isEn
            ? 'Organize tasks by cognitive Moment (Planning, Reasoning, Mechanical, Communication), link tasks to open browser tabs or URL combinations, and get non-invasive balloon reminders every 30 min if you drift off-schedule.'
            : 'Organize tarefas por Momentos cognitivos (Planejamento, Raciocínio, Mecânico, Comunicação), vincule tarefas a abas abertas ou combinações de páginas e receba balões suaves a cada 30 min caso desvie da lista do dia.'}
        </div>
      </div>

      <!-- Nova Tarefa + Vinculação de Abas -->
      <div class="audit-card">
        <div class="audit-card-title">
          <span>➕ ${isEn ? 'Add Task &amp; Tab Auto-Tracking Rules' : 'Nova Tarefa &amp; Vinculação Automática de Abas'}</span>
        </div>
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap:8px; margin-bottom:8px;">
          <input type="text" id="pomo-new-title" placeholder="${isEn ? 'Task title...' : 'Nome da tarefa...'}" class="settings-select" style="grid-column: span 2;">
          <select id="pomo-new-moment" class="settings-select">
            ${MOMENTS.map(m => `<option value="${m}">${getMomentLabel(m, lang)}</option>`).join('')}
          </select>
          <input type="number" id="pomo-new-mins" value="25" min="1" max="180" class="settings-select" title="${isEn ? 'Duration (minutes)' : 'Duração (minutos)'}">
          <input type="date" id="pomo-new-date" value="${today}" class="settings-select">
        </div>
        <div style="display:grid; grid-template-columns: 2fr 1fr auto; gap:8px; align-items:center; flex-wrap:wrap;">
          <input type="text" id="pomo-new-patterns" placeholder="${isEn ? 'Linked URL patterns (comma-separated, e.g. docs.google.com, github.com)' : 'URLs vinculadas (vírgula, ex: docs.google.com, analytics.google.com)'}" class="settings-select">
          <select id="pomo-new-matchmode" class="settings-select">
            <option value="ANY">${isEn ? 'Match ANY URL' : 'Qualquer aba (ANY)'}</option>
            <option value="ALL">${isEn ? 'Require ALL open (Combination)' : 'Todas abertas (Combinação ALL)'}</option>
          </select>
          <button type="button" id="pomo-btn-add-task" class="action-btn action-btn-primary" style="min-height:34px; padding:6px 14px;">
            ${isEn ? '+ Add Task' : '+ Adicionar'}
          </button>
        </div>
      </div>

      <!-- Lista Filtrada (Dia / Semana / Mês) -->
      <div class="audit-card">
        <div class="audit-card-title" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <span>📋 ${isEn ? 'Task Schedule' : 'Agenda de Tarefas'} (${filtered.length})</span>
          <div style="display:flex; gap:6px;">
            <button type="button" class="action-btn ${scope === 'day' ? 'action-btn-primary' : 'action-btn-secondary'} pomo-scope-btn" data-scope="day" style="min-height:30px; padding:3px 10px; font-size:12px;">${isEn ? 'Today' : 'Dia'}</button>
            <button type="button" class="action-btn ${scope === 'week' ? 'action-btn-primary' : 'action-btn-secondary'} pomo-scope-btn" data-scope="week" style="min-height:30px; padding:3px 10px; font-size:12px;">${isEn ? 'Week' : 'Semana'}</button>
            <button type="button" class="action-btn ${scope === 'month' ? 'action-btn-primary' : 'action-btn-secondary'} pomo-scope-btn" data-scope="month" style="min-height:30px; padding:3px 10px; font-size:12px;">${isEn ? 'Month' : 'Mês'}</button>
          </div>
        </div>
        ${tasksHtml}
      </div>

      <!-- Importar / Exportar MD, JSON & RSS/Atom -->
      <div class="audit-card">
        <div class="audit-card-title">
          <span>🔗 ${isEn ? 'Import / Sync (Markdown, JSON or RSS/Atom Feed)' : 'Importar / Sincronizar (Markdown, JSON ou Feed RSS/Atom)'}</span>
        </div>
        <div style="display:flex; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
          <input type="url" id="pomo-feed-url" value="${escapeHtml(feedUrl)}" placeholder="${isEn ? 'Paste JSON or RSS/Atom feed URL...' : 'Cole a URL de um JSON ou Feed RSS/Atom...'}" class="settings-select" style="flex:1; min-width:220px;">
          <button type="button" id="pomo-btn-sync-feed" class="action-btn action-btn-secondary" style="min-height:34px; padding:6px 12px;">
            ${isEn ? '↻ Sync Feed' : '↻ Sincronizar Feed'}
          </button>
        </div>
        <textarea id="pomo-md-box" rows="4" class="settings-select" style="width:100%; font-family:var(--font-mono); font-size:12px; resize:vertical;" placeholder="- [ ] ${today} | [Raciocínio] | 25m | ${isEn ? 'Example task' : 'Exemplo de tarefa'}"></textarea>
        <div style="display:flex; gap:8px; margin-top:8px; flex-wrap:wrap;">
          <button type="button" id="pomo-btn-import-md" class="action-btn action-btn-secondary" style="min-height:32px; padding:4px 12px; font-size:13px;">
            ${isEn ? '📥 Import Markdown' : '📥 Importar Markdown'}
          </button>
          <button type="button" id="pomo-btn-export-md" class="action-btn action-btn-secondary" style="min-height:32px; padding:4px 12px; font-size:13px;">
            ${isEn ? '📤 Generate / Download .md' : '📤 Gerar / Baixar .md'}
          </button>
        </div>
        <div style="margin-top:10px; padding:8px 10px; border-radius:6px; background:var(--chip); border:1px solid var(--border); font-size:12px; color:var(--text-2); line-height:1.45;">
          💡 ${isEn
            ? '<strong>Full Report (Pomodoros, Tasks &amp; Idle Time):</strong> use <strong>Copy to Excel</strong> or <strong>Export (CSV / MD / PDF)</strong> in the top bar of this modal to export your complete time-tracking &amp; idle report.'
            : '<strong>Relatório completo (Pomodoros, Tarefas &amp; Idle Time):</strong> utilize os botões <strong>Copiar para Excel</strong> ou <strong>Exportar (CSV / MD / PDF)</strong> no topo desta janela para exportar seu relatório completo de tempo focado e ocioso.'}
        </div>
      </div>

      <!-- Alertas Suaves (TDAH) — Ativos por padrão quando Pomodoro está ligado -->
      <div class="audit-card">
        <div class="audit-card-title" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <span>🔔 ${isEn ? 'Gentle End-of-Block Microinteractions (ADHD-Friendly)' : 'Alertas Suaves ao Zerar (TDAH-Friendly)'}</span>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:600; color:var(--text-2); text-transform:none;">
              <span>${isEn ? 'Volume:' : 'Altura:'}</span>
              <input type="range" id="pomo-alert-volume" min="0" max="100" step="5" value="${safeVol}" style="width:90px; cursor:pointer;">
              <span id="pomo-alert-volume-val" style="min-width:34px; font-family:var(--font-mono); color:var(--text);">${safeVol}%</span>
            </label>
            <button type="button" id="pomo-btn-test-sound" class="action-btn action-btn-secondary" style="min-height:28px; padding:2px 10px; font-size:12px;">
              ${isEn ? '🔊 Test Chime' : '🔊 Testar Som'}
            </button>
          </div>
        </div>
        <div style="font-size:12px; color:var(--text-2); margin-bottom:10px;">
          ${isEn
            ? 'Active by default when Pomodoro is enabled to counter time blindness without blocking overlays. Toggle off any cue below:'
            : 'Ativos por padrão ao ligar o Pomodoro para combater a cegueira temporal sem bloquear a tela. Desative qualquer item abaixo:'}
        </div>
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:8px;">
          <label class="settings-label" style="cursor:pointer;">
            <input type="checkbox" class="pomo-alert-chk" data-alert-key="pulse" ${alertCfg.pulse ? 'checked' : ''}>
            <span>${isEn ? 'Breathing glow pulse on clock pill' : 'Pulso suave (Breathing Glow) no relógio'}</span>
          </label>
          <label class="settings-label" style="cursor:pointer;">
            <input type="checkbox" class="pomo-alert-chk" data-alert-key="overtime" ${alertCfg.overtime ? 'checked' : ''}>
            <span>${isEn ? 'Overtime counter (+MM:SS) after zero' : 'Contador de tempo extra (+MM:SS) após zerar'}</span>
          </label>
          <label class="settings-label" style="cursor:pointer;">
            <input type="checkbox" class="pomo-alert-chk" data-alert-key="sound" ${alertCfg.sound ? 'checked' : ''}>
            <span>${isEn ? 'Soft 2-note chime (Web Audio)' : 'Sino suave de 2 notas (Web Audio)'}</span>
          </label>
          <label class="settings-label" style="cursor:pointer;">
            <input type="checkbox" class="pomo-alert-chk" data-alert-key="balloonActions" ${alertCfg.balloonActions ? 'checked' : ''}>
            <span>${isEn ? 'Balloon with quick Start Break / +5m' : 'Balão com atalhos Iniciar Pausa / +5m'}</span>
          </label>
          <label class="settings-label" style="cursor:pointer;">
            <input type="checkbox" class="pomo-alert-chk" data-alert-key="tabBadge" ${alertCfg.tabBadge ? 'checked' : ''}>
            <span>${isEn ? 'Extension badge & tab title cue' : 'Badge no ícone e sinal no título da aba'}</span>
          </label>
        </div>
      </div>
    </div>
  `;
}
