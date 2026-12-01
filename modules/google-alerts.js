// SEO Subtitles v2.0 - Google Alerts Module
// Renders the Google Bomb (Algorithm Update) and Gold Bars (Search Central Blog)
// icons ONLY when there is actual new information.

export function createGoogleAlerts(state, onDismiss) {
  const container = document.createElement('div');
  container.className = 'google-alerts-group';
  container.style.display = 'inline-flex';
  container.style.alignItems = 'center';
  container.style.gap = '6px';

  let hasAnyAlert = false;

  // 1. GOOGLE ALGORITHM UPDATE (BOMBA COM G DO GOOGLE)
  if (state.incidentState && state.incidentState.hasUpdate && state.incidentState.incident) {
    hasAnyAlert = true;
    const inc = state.incidentState.incident;
    const bombBtn = document.createElement('button');
    bombBtn.type = 'button';
    bombBtn.className = 'hud-alert-btn alert-bomb';
    const statusText = state.incidentState.isOngoing ? 'Em andamento' : 'Concluído';
    bombBtn.title = `Google Algorithm Update: ${inc.title} (${statusText}) — Clique para abrir em nova aba`;
    bombBtn.setAttribute('aria-label', `Google Algorithm Update: ${inc.title} (${statusText})`);
    bombBtn.innerHTML = `
      <span class="bomb-icon-wrap ${state.incidentState.isOngoing ? 'is-ongoing-alert' : ''}" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style="vertical-align:middle;" aria-hidden="true">
          <!-- Fuse -->
          <path d="M14 6C15 4 16.5 3 18 3.5" stroke="#f59e0b" stroke-width="1.8" stroke-linecap="round"/>
          <circle cx="18.5" cy="3.5" r="1.5" fill="#ef4444" />
          <path d="M18.5 1.5L19 0.5M20.5 3.5L22 3.5M19.5 5L20.5 6" stroke="#fbbf24" stroke-width="1.2" stroke-linecap="round"/>
          <!-- Bomb body -->
          <circle cx="11" cy="13" r="8" fill="#1e293b" stroke="#facc15" stroke-width="1.3"/>
          <rect x="12" y="5.5" width="4" height="2" rx="0.8" transform="rotate(25 12 5.5)" fill="#64748b"/>
          <!-- Embossed Google G -->
          <path d="M14 13H11V14.8H12.7C12.4 15.6 11.8 16 11 16C9.3 16 8.2 14.7 8.2 13C8.2 11.3 9.3 10 11 10C11.8 10 12.5 10.3 13 10.8L14.3 9.5C13.4 8.7 12.3 8.2 11 8.2C8.3 8.2 6.2 10.3 6.2 13C6.2 15.7 8.3 17.8 11 17.8C13.8 17.8 14.8 15.8 14.8 14.2C14.8 13.7 14.7 13.3 14.6 13H14Z" fill="#facc15"/>
        </svg>
      </span>
    `;

    bombBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.open(inc.url || 'https://status.search.google.com/', '_blank');
      // Desaparece após ser clicado e registra dismissal no background
      chrome.runtime.sendMessage({ action: 'DISMISS_GOOGLE_INCIDENT', incidentId: inc.id }, () => {
        if (typeof onDismiss === 'function') onDismiss();
      });
      bombBtn.style.opacity = '0';
      bombBtn.style.transform = 'scale(0.8)';
      setTimeout(() => {
        bombBtn.remove();
        if (container.children.length === 0) container.remove();
      }, 150);
    });

    container.appendChild(bombBtn);
  }

  // 2. SEARCH CENTRAL BLOG FEED (BARRAS DE OURO BRILHANDO)
  if (state.feedState && state.feedState.hasArticle && state.feedState.article) {
    hasAnyAlert = true;
    const art = state.feedState.article;
    const goldBtn = document.createElement('button');
    goldBtn.type = 'button';
    goldBtn.className = 'hud-alert-btn alert-gold';
    goldBtn.title = `Google Search Central Blog: ${art.title} — Clique para abrir em nova aba`;
    goldBtn.setAttribute('aria-label', `Google Search Central Blog: ${art.title}`);
    goldBtn.innerHTML = `
      <span class="gold-icon-wrap" aria-hidden="true">
        <svg width="20" height="16" viewBox="0 0 24 20" fill="none" style="vertical-align:middle;" aria-hidden="true">
          <!-- Sparkles -->
          <path d="M5 2L5.8 3.8L7.6 4.6L5.8 5.4L5 7.2L4.2 5.4L2.4 4.6L4.2 3.8L5 2Z" fill="#fde047"/>
          <path d="M19 1L19.5 2.2L20.7 2.7L19.5 3.2L19 4.4L18.5 3.2L17.3 2.7L18.5 2.2L19 1Z" fill="#fde047"/>
          <!-- Lower Bar -->
          <polygon points="2,14 6,10 18,10 14,14" fill="#f59e0b" stroke="#b45309" stroke-width="0.8"/>
          <polygon points="14,14 18,10 22,12 18,16" fill="#d97706" stroke="#b45309" stroke-width="0.8"/>
          <polygon points="2,14 14,14 18,16 6,16" fill="#fbbf24" stroke="#b45309" stroke-width="0.8"/>
          <!-- Upper Bar -->
          <polygon points="6,9 10,5 20,5 16,9" fill="#fde047" stroke="#b45309" stroke-width="0.8"/>
          <polygon points="16,9 20,5 23,7 19,11" fill="#d97706" stroke="#b45309" stroke-width="0.8"/>
          <polygon points="6,9 16,9 19,11 9,11" fill="#facc15" stroke="#b45309" stroke-width="0.8"/>
        </svg>
      </span>
    `;

    goldBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.open(art.link || 'https://developers.google.com/search/blog', '_blank');
      // Desaparece após ser clicado e registra dismissal no background
      chrome.runtime.sendMessage({ action: 'DISMISS_SEARCH_CENTRAL_ARTICLE', articleLink: art.link }, () => {
        if (typeof onDismiss === 'function') onDismiss();
      });
      goldBtn.style.opacity = '0';
      goldBtn.style.transform = 'scale(0.8)';
      setTimeout(() => {
        goldBtn.remove();
        if (container.children.length === 0) container.remove();
      }, 150);
    });

    container.appendChild(goldBtn);
  }

  return hasAnyAlert ? container : null;
}

function showIncidentModal(incident, isOngoing, onDismiss) {
  const existing = document.getElementById('seo-alert-popup-card');
  if (existing) existing.remove();

  const card = document.createElement('div');
  card.id = 'seo-alert-popup-card';
  card.className = 'seo-alert-card';
  card.innerHTML = `
    <div class="card-header">
      <div style="display:flex; align-items:center; gap:8px;">
        <span style="font-size:18px;">💣</span>
        <strong>Google Search Ranking Update</strong>
      </div>
      <button class="card-close-x" id="btn-close-card">✕</button>
    </div>
    <div class="card-body">
      <div style="display:inline-block; margin-bottom:8px; padding:3px 8px; border-radius:6px; font-size:14px; font-weight:700; ${isOngoing ? 'background:rgba(239,68,68,0.2); color:#ef4444;' : 'background:rgba(16,185,129,0.2); color:#10b981;'}">
        ${isOngoing ? '⚠️ ROLLOUT EM ANDAMENTO' : '✓ CONCLUÍDO RECENTEMENTE'}
      </div>
      <h4 style="margin:4px 0 8px; font-size:14px; color:#f8fafc;">${incident.title}</h4>
      <p style="font-size:14px; color:#94a3b8; line-height:1.4; margin-bottom:10px;">
        ${incident.latestUpdateText || 'Atualização oficial confirmada pelo Google no Search Status Dashboard.'}
      </p>
      <div style="font-size:14px; color:#64748b; margin-bottom:12px;">
        Início: ${incident.begin ? new Date(incident.begin).toLocaleDateString() : 'Recente'} 
        ${incident.end ? `| Fim: ${new Date(incident.end).toLocaleDateString()}` : ''}
      </div>
      <div style="display:flex; gap:8px; justify-content:flex-end;">
        <button class="card-btn-dismiss" id="btn-dismiss-incident">Marcar como visto</button>
        <a href="${incident.url}" target="_blank" rel="noopener" class="card-btn-action">Ver no Google Status ↗</a>
      </div>
    </div>
  `;

  document.body.appendChild(card);

  card.querySelector('#btn-close-card').addEventListener('click', () => card.remove());
  card.querySelector('#btn-dismiss-incident').addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'DISMISS_GOOGLE_INCIDENT', incidentId: incident.id }, () => {
      card.remove();
      if (typeof onDismiss === 'function') onDismiss();
    });
  });
}

function showFeedModal(article, onDismiss) {
  const existing = document.getElementById('seo-alert-popup-card');
  if (existing) existing.remove();

  const card = document.createElement('div');
  card.id = 'seo-alert-popup-card';
  card.className = 'seo-alert-card';
  card.innerHTML = `
    <div class="card-header">
      <div style="display:flex; align-items:center; gap:8px;">
        <span style="font-size:18px;">✨</span>
        <strong>Novo Artigo no Google Search Central</strong>
      </div>
      <button class="card-close-x" id="btn-close-card">✕</button>
    </div>
    <div class="card-body">
      <div style="display:inline-block; margin-bottom:8px; padding:3px 8px; border-radius:6px; font-size:14px; font-weight:700; background:rgba(250,204,21,0.2); color:#facc15;">
        📰 NOVIDADE OFICIAL
      </div>
      <h4 style="margin:4px 0 8px; font-size:14px; color:#f8fafc;">${article.title}</h4>
      <p style="font-size:14px; color:#94a3b8; line-height:1.4; margin-bottom:10px;">
        ${article.excerpt}
      </p>
      <div style="font-size:14px; color:#64748b; margin-bottom:12px;">
        Publicado: ${article.pubDate ? new Date(article.pubDate).toLocaleDateString() : 'Recentemente'}
      </div>
      <div style="display:flex; gap:8px; justify-content:flex-end;">
        <button class="card-btn-dismiss" id="btn-dismiss-feed">Marcar como lido</button>
        <a href="${article.link}" target="_blank" rel="noopener" class="card-btn-action">Ler Artigo Completo ↗</a>
      </div>
    </div>
  `;

  document.body.appendChild(card);

  card.querySelector('#btn-close-card').addEventListener('click', () => card.remove());
  card.querySelector('#btn-dismiss-feed').addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'DISMISS_SEARCH_CENTRAL_ARTICLE', articleLink: article.link }, () => {
      card.remove();
      if (typeof onDismiss === 'function') onDismiss();
    });
  });
}
