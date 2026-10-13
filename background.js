// SEO Subtitles v2.4 - Service Worker (Background)
// Manages Google Algorithm Updates, Search Central RSS, Sitemap verification,
// URL variant probes, and keyboard commands with Manifest V3 ephemeral persistence.

const ALARM_INCIDENTS = 'ALARM_CHECK_INCIDENTS';
const ALARM_FEED = 'ALARM_CHECK_FEED';

// ---------------------------------------------------------------------------
// 0. EPHEMERAL SERVICE WORKER SESSION CACHE (SURVIVES 30s IDLE SHUTDOWNS)
// ---------------------------------------------------------------------------

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos de cache em sessão

async function getStorageCache(key) {
  try {
    const storage = chrome.storage.session || chrome.storage.local;
    const data = await storage.get([key]);
    if (data && data[key]) {
      const entry = data[key];
      if (Date.now() - entry.timestamp < CACHE_TTL_MS) {
        return entry.value;
      }
    }
  } catch (e) {}
  return null;
}

async function setStorageCache(key, value) {
  try {
    const storage = chrome.storage.session || chrome.storage.local;
    await storage.set({ [key]: { timestamp: Date.now(), value } });
  } catch (e) {}
}

// ---------------------------------------------------------------------------
// 1. INITIALIZATION & ALARMS
// ---------------------------------------------------------------------------

chrome.runtime.onInstalled.addListener(() => {
  setupAlarms();
  checkGoogleIncidents();
  checkSearchCentralFeed();
});

chrome.runtime.onStartup.addListener(() => {
  setupAlarms();
  checkGoogleIncidents();
  checkSearchCentralFeed();
});

function setupAlarms() {
  chrome.alarms.create(ALARM_INCIDENTS, { periodInMinutes: 60 });
  chrome.alarms.create(ALARM_FEED, { periodInMinutes: 120 });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_INCIDENTS) {
    checkGoogleIncidents();
  } else if (alarm.name === ALARM_FEED) {
    checkSearchCentralFeed();
  }
});

// Keyboard shortcut toggle
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-seo-subtitles') {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        chrome.tabs.sendMessage(tab.id, { action: 'TOGGLE_SUBTITLES' }).catch(() => {});
      }
    } catch (e) {
      console.warn('Error handling toggle command:', e);
    }
  }
});

// SPA Route & URL Changes (Next.js, Nuxt, Angular, React Router)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url) {
    chrome.tabs.sendMessage(tabId, {
      action: 'SPA_URL_CHANGED',
      newUrl: changeInfo.url
    }).catch(() => {});
  }
});

// ---------------------------------------------------------------------------
// 2. GOOGLE INCIDENTS (ALGORITHM UPDATES)
// ---------------------------------------------------------------------------

async function checkGoogleIncidents() {
  try {
    const res = await fetch('https://status.search.google.com/incidents.json', { cache: 'no-store' });
    if (!res.ok) return;
    const incidents = await res.json();
    if (!Array.isArray(incidents) || incidents.length === 0) return;

    // Sort by begin or created descending
    incidents.sort((a, b) => new Date(b.begin || b.created) - new Date(a.begin || a.created));
    const latest = incidents[0];

    // Check if incident is ongoing or occurred in the last 14 days
    const now = Date.now();
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    const beginTime = new Date(latest.begin || latest.created).getTime();
    const endTime = latest.end ? new Date(latest.end).getTime() : null;

    const isOngoing = !latest.end || (endTime && endTime > now);
    const isRecent = (now - beginTime) < fourteenDaysMs || (endTime && (now - endTime) < fourteenDaysMs);

    const storage = await chrome.storage.local.get(['dismissed_incident_id']);
    const isDismissed = storage.dismissed_incident_id === latest.id;

    const hasNewUpdate = (isOngoing || isRecent) && !isDismissed;

    const state = {
      hasUpdate: hasNewUpdate,
      isOngoing: isOngoing,
      incident: {
        id: latest.id,
        number: latest.number,
        title: latest.external_desc || 'Google Search Update',
        begin: latest.begin,
        end: latest.end,
        modified: latest.modified,
        latestUpdateText: latest.updates?.[0]?.text || '',
        url: `https://status.search.google.com/incidents/${latest.id}`
      },
      lastChecked: now
    };

    await chrome.storage.local.set({ google_incident_state: state });
    return state;
  } catch (err) {
    console.warn('Failed to fetch Google Incidents:', err);
  }
}

// ---------------------------------------------------------------------------
// 3. GOOGLE SEARCH CENTRAL BLOG RSS FEED
// ---------------------------------------------------------------------------

async function checkSearchCentralFeed() {
  try {
    const res = await fetch('https://feeds.feedburner.com/blogspot/amDG', { cache: 'no-store' });
    if (!res.ok) return;
    const xml = await res.text();

    const itemMatch = xml.match(/<item>([\s\S]*?)<\/item>/i);
    if (!itemMatch) return;
    const itemStr = itemMatch[1];

    function extractTag(tag) {
      const m = itemStr.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      if (!m) return '';
      return m[1].replace(/<!\[CDATA\[/gi, '').replace(/\]\]>/gi, '').trim();
    }

    const title = extractTag('title');
    const link = extractTag('link');
    const pubDateStr = extractTag('pubDate');
    const descRaw = extractTag('description');
    const excerpt = descRaw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) + '...';

    const pubTime = new Date(pubDateStr).getTime();
    const now = Date.now();
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    const isRecent = !isNaN(pubTime) && (now - pubTime) < fourteenDaysMs;

    const storage = await chrome.storage.local.get(['dismissed_feed_link']);
    const isDismissed = storage.dismissed_feed_link === link;

    const hasNewArticle = isRecent && !isDismissed;

    const state = {
      hasArticle: hasNewArticle,
      article: {
        title,
        link,
        pubDate: pubDateStr,
        excerpt
      },
      lastChecked: now
    };

    await chrome.storage.local.set({ google_feed_state: state });
    return state;
  } catch (err) {
    console.warn('Failed to fetch Search Central feed:', err);
  }
}

// ---------------------------------------------------------------------------
// 4.1. ROBOTS.TXT CHECKER & URL BLOCK VALIDATION (RFC 9309 / Googlebot)
// ---------------------------------------------------------------------------

async function checkRobotsTxt(targetUrl) {
  let urlObj;
  try {
    urlObj = new URL(targetUrl);
  } catch (e) {
    return { isBlocked: false, error: 'URL inválida', exists: false, reason: 'URL inválida' };
  }

  const origin = urlObj.origin;
  const path = urlObj.pathname + (urlObj.search || '');
  const robotsUrl = `${origin}/robots.txt`;

  const cacheKey = `robots_cache_${origin}`;
  let cached = await getStorageCache(cacheKey);
  let text = '';
  let status = 200;
  let exists = true;

  if (cached) {
    exists = cached.exists;
    status = cached.status;
    text = cached.text;
  } else {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(robotsUrl, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);

      status = res.status;
      if (res.status === 404 || !res.ok) {
        exists = false;
        await setStorageCache(cacheKey, { exists: false, status: res.status, text: '' });
      } else {
        text = await res.text();
        await setStorageCache(cacheKey, { exists: true, status: 200, text });
      }
    } catch (err) {
      return {
        isBlocked: false,
        exists: false,
        status: 0,
        robotsUrl,
        reason: `Não foi possível verificar robots.txt (${err.message}).`
      };
    }
  }

  if (!exists) {
    return {
      isBlocked: false,
      exists: false,
      status: status || 404,
      robotsUrl,
      reason: `Arquivo robots.txt não encontrado (HTTP ${status || 404}). Rastreamento liberado.`,
      rule: null
    };
  }

  try {
    const lines = (text || '').split(/\r?\n/);
    const groups = [];
    let currentGroup = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      const uaMatch = line.match(/^User-agent:\s*([^\s#]+)/i);
      if (uaMatch) {
        const ua = uaMatch[1].toLowerCase();
        if (!currentGroup || currentGroup.rules.length > 0) {
          currentGroup = { agents: [], rules: [] };
          groups.push(currentGroup);
        }
        currentGroup.agents.push(ua);
        continue;
      }

      const disMatch = line.match(/^Disallow:\s*([^\s#]*)/i);
      if (disMatch && currentGroup) {
        currentGroup.rules.push({ type: 'disallow', pattern: disMatch[1].trim(), raw: line });
        continue;
      }

      const allowMatch = line.match(/^Allow:\s*([^\s#]*)/i);
      if (allowMatch && currentGroup) {
        currentGroup.rules.push({ type: 'allow', pattern: allowMatch[1].trim(), raw: line });
        continue;
      }
    }

    // Procura grupo específico para googlebot ou fallback para *
    const relevantGroup = groups.find(g => g.agents.includes('googlebot')) ||
                          groups.find(g => g.agents.includes('*'));

    if (!relevantGroup) {
      return {
        isBlocked: false,
        exists: true,
        status: 200,
        robotsUrl,
        reason: 'Nenhuma diretiva para Googlebot ou * encontrada. Rastreamento liberado.',
        rule: null
      };
    }

    function matchRobotsPattern(pattern, testPath) {
      if (!pattern) return false;
      let escaped = pattern
        .replace(/([.+?^=!:${}()|\[\]\/\\])/g, '\\$1')
        .replace(/\*/g, '.*');
      if (escaped.endsWith('\\$')) {
        escaped = escaped.slice(0, -2) + '$';
      } else {
        escaped = '^' + escaped;
      }
      try {
        const reg = new RegExp(escaped);
        return reg.test(testPath);
      } catch (e) {
        return testPath.startsWith(pattern);
      }
    }

    let bestMatch = null;

    for (const r of relevantGroup.rules) {
      if (!r.pattern) continue; // "Disallow: " vazio significa que tudo é permitido
      if (matchRobotsPattern(r.pattern, path)) {
        if (!bestMatch || r.pattern.length > bestMatch.pattern.length) {
          bestMatch = r;
        } else if (r.pattern.length === bestMatch.pattern.length && r.type === 'allow') {
          bestMatch = r;
        }
      }
    }

    if (bestMatch && bestMatch.type === 'disallow') {
      return {
        isBlocked: true,
        exists: true,
        status: 200,
        robotsUrl,
        matchedRule: bestMatch.raw,
        pattern: bestMatch.pattern,
        reason: `BLOQUEADA: A URL corresponde à regra "${bestMatch.raw}" no robots.txt.`
      };
    }

    if (bestMatch && bestMatch.type === 'allow') {
      return {
        isBlocked: false,
        exists: true,
        status: 200,
        robotsUrl,
        matchedRule: bestMatch.raw,
        pattern: bestMatch.pattern,
        reason: `LIBERADA: A URL foi permitida pela regra "${bestMatch.raw}".`
      };
    }

    return {
      isBlocked: false,
      exists: true,
      status: 200,
      robotsUrl,
      matchedRule: null,
      reason: 'Nenhuma regra Disallow correspondente. Rastreamento liberado.'
    };
  } catch (err) {
    return {
      isBlocked: false,
      exists: false,
      status: 0,
      robotsUrl,
      reason: `Não foi possível verificar robots.txt (${err.message}).`
    };
  }
}

// ---------------------------------------------------------------------------
// 4. SITEMAP.XML CHECKER & SITEMAP INDEX RESOLVER
// ---------------------------------------------------------------------------

async function checkPageSitemap(targetUrl) {
  let urlObj;
  try {
    urlObj = new URL(targetUrl);
  } catch (e) {
    return { listed: false, error: 'URL inválida', checkedSitemaps: [] };
  }

  const origin = urlObj.origin;
  const targetClean = origin + urlObj.pathname;
  const targetWithSlash = targetClean.endsWith('/') ? targetClean : targetClean + '/';
  const targetWithoutSlash = targetClean.endsWith('/') ? targetClean.slice(0, -1) : targetClean;

  const sitemapsToInspect = new Set();

  // 1. Inspeciona robots.txt (usando cache em sessão do Service Worker)
  try {
    const cacheKey = `robots_cache_${origin}`;
    let cachedRobots = await getStorageCache(cacheKey);
    let robotsTxt = cachedRobots ? cachedRobots.text : '';

    if (!cachedRobots) {
      const robotsRes = await fetch(`${origin}/robots.txt`, { cache: 'no-store' });
      if (robotsRes.ok) {
        robotsTxt = await robotsRes.text();
        await setStorageCache(cacheKey, { exists: true, status: 200, text: robotsTxt });
      } else {
        await setStorageCache(cacheKey, { exists: false, status: robotsRes.status, text: '' });
      }
    }

    if (robotsTxt) {
      const lines = robotsTxt.split('\n');
      for (const line of lines) {
        const m = line.match(/^Sitemap:\s*(https?:\/\/[^\s]+)/i);
        if (m && m[1]) {
          sitemapsToInspect.add(m[1].trim());
        }
      }
    }
  } catch (e) {}

  // 2. Se nenhum sitemap no robots.txt, inclui padrões comuns
  if (sitemapsToInspect.size === 0) {
    sitemapsToInspect.add(`${origin}/sitemap.xml`);
    sitemapsToInspect.add(`${origin}/sitemap_index.xml`);
  }

  const initialList = Array.from(sitemapsToInspect);
  const checkedSitemaps = [];
  let foundInSitemap = null;
  let totalUrlsScanned = 0;

  // Função auxiliar para inspecionar um único arquivo XML
  async function inspectXml(sitemapUrl, depth = 0) {
    if (foundInSitemap || depth > 2 || checkedSitemaps.length > 8) return;
    checkedSitemaps.push(sitemapUrl);

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(sitemapUrl, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (!res.ok) return;

      const xml = await res.text();

      // Checa se é um Sitemap Index
      const isIndex = /<sitemapindex/i.test(xml) || /<sitemap>[\s\S]*?<loc>/i.test(xml);
      if (isIndex && depth < 2) {
        const childLocs = [];
        const locRegex = /<loc>([\s\S]*?)<\/loc>/gi;
        let match;
        while ((match = locRegex.exec(xml)) !== null) {
          const loc = match[1].trim();
          if (loc && !checkedSitemaps.includes(loc)) {
            childLocs.push(loc);
          }
          if (childLocs.length >= 6) break; // Limite de 6 filhos para manter leveza extrema
        }

        for (const childUrl of childLocs) {
          await inspectXml(childUrl, depth + 1);
          if (foundInSitemap) return;
        }
      } else {
        // É um sitemap de URLs normal: procura a URL alvo
        totalUrlsScanned += (xml.match(/<loc>/gi) || []).length;
        if (xml.includes(targetClean) || xml.includes(targetWithSlash) || xml.includes(targetWithoutSlash)) {
          foundInSitemap = sitemapUrl;
        }
      }
    } catch (e) {}
  }

  for (const sUrl of initialList) {
    await inspectXml(sUrl, 0);
    if (foundInSitemap) break;
  }

  return {
    listed: !!foundInSitemap,
    sitemapUrl: foundInSitemap || (checkedSitemaps[0] || null),
    checkedSitemaps,
    totalUrlsScanned
  };
}

// ---------------------------------------------------------------------------
// 5. URL VARIANTS PROBER (HTTP/HTTPS, WWW, TRAILING SLASH, CASE)
// ---------------------------------------------------------------------------

async function probeUrl(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    let res;
    try {
      res = await fetch(url, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        cache: 'no-store'
      });
    } catch (e) {
      res = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-10' },
        redirect: 'manual',
        signal: controller.signal,
        cache: 'no-store'
      });
    }
    clearTimeout(timer);

    // Na especificação Fetch, quando redirect é 'manual' e o servidor responde 30x,
    // o navegador retorna res.type = 'opaqueredirect' com status 0 por segurança cross-origin.
    if (res.type === 'opaqueredirect' || [301, 302, 307, 308].includes(res.status)) {
      let finalLocation = res.headers?.get('location') || '';
      if (!finalLocation) {
        try {
          const followCtrl = new AbortController();
          const followTimer = setTimeout(() => followCtrl.abort(), 3500);
          const followRes = await fetch(url, {
            method: 'GET',
            headers: { Range: 'bytes=0-10' },
            redirect: 'follow',
            signal: followCtrl.signal,
            cache: 'no-store'
          });
          clearTimeout(followTimer);
          if (followRes.url && followRes.url !== url) {
            finalLocation = followRes.url;
          }
        } catch (eFollow) {}
      }

      return {
        url,
        status: res.status && res.status !== 0 ? res.status : 301,
        statusText: res.statusText || '301/302 Redirect',
        redirectLocation: finalLocation || 'Redirecionamento Detectado',
        isRedirect: true,
        ok: true
      };
    }

    const location = res.headers.get('location') || '';
    return {
      url,
      status: res.status,
      statusText: res.statusText || String(res.status),
      redirectLocation: location,
      isRedirect: Boolean(location),
      ok: res.status >= 200 && res.status < 400
    };
  } catch (err) {
    // Tenta fallback com follow para verificar se foi um redirect bloqueado por CORS
    try {
      const followCtrl = new AbortController();
      const followTimer = setTimeout(() => followCtrl.abort(), 3500);
      const followRes = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-10' },
        redirect: 'follow',
        signal: followCtrl.signal,
        cache: 'no-store'
      });
      clearTimeout(followTimer);
      if (followRes.url && followRes.url !== url) {
        return {
          url,
          status: 301,
          statusText: '301 Redirect',
          redirectLocation: followRes.url,
          isRedirect: true,
          ok: true
        };
      }
    } catch (eFallback) {}

    return {
      url,
      status: 0,
      statusText: err.name === 'AbortError' ? 'Timeout (4s)' : 'Bloqueado/Erro',
      redirectLocation: '',
      isRedirect: false,
      ok: false
    };
  }
}

async function handleUrlVariants(currentUrl) {
  let urlObj;
  try {
    urlObj = new URL(currentUrl);
  } catch (e) {
    return { error: 'URL inválida', variants: [] };
  }

  if (!['http:', 'https:'].includes(urlObj.protocol)) {
    return { error: 'Protocolo não suportado', variants: [] };
  }

  const hostname = urlObj.hostname;
  const pathname = urlObj.pathname;
  const search = urlObj.search;

  const isHttps = urlObj.protocol === 'https:';
  const oppositeProtocol = isHttps ? 'http:' : 'https:';
  const protocolUrl = `${oppositeProtocol}//${hostname}${pathname}${search}`;

  let wwwUrl = '';
  let wwwType = '';
  if (hostname.startsWith('www.')) {
    const nonWwwHost = hostname.replace(/^www\./, '');
    wwwUrl = `${urlObj.protocol}//${nonWwwHost}${pathname}${search}`;
    wwwType = 'Sem www';
  } else {
    wwwUrl = `${urlObj.protocol}//www.${hostname}${pathname}${search}`;
    wwwType = 'Com www';
  }

  let slashUrl = '';
  let slashType = '';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    slashUrl = `${urlObj.protocol}//${hostname}${pathname.slice(0, -1)}${search}`;
    slashType = 'Sem barra final (/)';
  } else if (!pathname.endsWith('/')) {
    slashUrl = `${urlObj.protocol}//${hostname}${pathname}/${search}`;
    slashType = 'Com barra final (/)';
  }

  let caseUrl = '';
  if (pathname.length > 1) {
    const segs = pathname.split('/');
    const lastSeg = segs[segs.length - 1] || segs[segs.length - 2];
    if (lastSeg && lastSeg.length > 0) {
      const inverted = lastSeg[0] === lastSeg[0].toUpperCase() 
        ? lastSeg[0].toLowerCase() + lastSeg.slice(1)
        : lastSeg[0].toUpperCase() + lastSeg.slice(1);
      const newPath = pathname.replace(lastSeg, inverted);
      caseUrl = `${urlObj.protocol}//${hostname}${newPath}${search}`;
    }
  }

  const tests = [
    { type: isHttps ? 'HTTP (Inseguro)' : 'HTTPS (Seguro)', url: protocolUrl, role: 'protocol' },
    { type: wwwType, url: wwwUrl, role: 'www' }
  ];

  if (slashUrl) {
    tests.push({ type: slashType, url: slashUrl, role: 'slash' });
  }

  if (caseUrl) {
    tests.push({ type: 'Case Sensitive (Caminho alternado)', url: caseUrl, role: 'case' });
  }

  const results = await Promise.all(
    tests.map(async (t) => {
      const probe = await probeUrl(t.url);
      return { ...t, ...probe };
    })
  );

  return { variants: results };
}

// ---------------------------------------------------------------------------
// 6. RUNTIME MESSAGE ROUTER
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'CHECK_URL_VARIANTS') {
    handleUrlVariants(request.url).then(sendResponse).catch((err) => {
      sendResponse({ error: err.message, variants: [] });
    });
    return true;
  }

  if (request.action === 'PROBE_PAGE_STATUS') {
    probeUrl(request.url).then(sendResponse).catch((err) => {
      sendResponse({ error: err.message, status: 0 });
    });
    return true;
  }

  if (request.action === 'CHECK_PAGE_SITEMAP') {
    checkPageSitemap(request.url).then(sendResponse).catch((err) => {
      sendResponse({ listed: false, error: err.message, checkedSitemaps: [] });
    });
    return true;
  }

  if (request.action === 'CHECK_ROBOTS_TXT') {
    checkRobotsTxt(request.url).then(sendResponse).catch((err) => {
      sendResponse({ isBlocked: false, error: err.message, exists: false, reason: err.message });
    });
    return true;
  }

  if (request.action === 'GET_GOOGLE_ALERTS_STATE') {
    chrome.storage.local.get(['google_incident_state', 'google_feed_state'], async (data) => {
      let incidentState = data.google_incident_state || null;
      let feedState = data.google_feed_state || null;

      if (!incidentState) {
        try { incidentState = await checkGoogleIncidents(); } catch (e) {}
      }
      if (!feedState) {
        try { feedState = await checkSearchCentralFeed(); } catch (e) {}
      }

      sendResponse({
        incidentState: incidentState || null,
        feedState: feedState || null
      });
    });
    return true;
  }

  if (request.action === 'DISMISS_GOOGLE_INCIDENT') {
    chrome.storage.local.set({ dismissed_incident_id: request.incidentId }, async () => {
      const updated = await checkGoogleIncidents();
      sendResponse({ success: true, updated });
    });
    return true;
  }

  if (request.action === 'DISMISS_SEARCH_CENTRAL_ARTICLE') {
    chrome.storage.local.set({ dismissed_feed_link: request.articleLink }, async () => {
      const updated = await checkSearchCentralFeed();
      sendResponse({ success: true, updated });
    });
    return true;
  }

  if (request.action === 'REFRESH_GOOGLE_ALERTS') {
    Promise.all([checkGoogleIncidents(), checkSearchCentralFeed()]).then(([inc, feed]) => {
      sendResponse({ incidentState: inc, feedState: feed });
    });
    return true;
  }
});
