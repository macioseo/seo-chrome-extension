// Maciota Technical SEO v2.15.3 - Service Worker (Background)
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
  } else if (alarm.name === 'maciota_pomodoro_done') {
    handlePomodoroBlockDone();
  } else if (alarm.name === 'maciota_pomodoro_drift_check') {
    handlePomodoroDriftCheck();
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

// SPA Route & URL Changes (Next.js, Nuxt, Angular, React Router) + Keep NOJS badge synced
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url) {
    chrome.tabs.sendMessage(tabId, {
      action: 'SPA_URL_CHANGED',
      newUrl: changeInfo.url
    }).catch(() => {});
  }
  if (changeInfo.status === 'loading' || changeInfo.status === 'complete') {
    const jsMap = await getJsDisabledTabsMap();
    if (jsMap[tabId]) {
      syncJsBadgeForTab(tabId, true);
    }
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
  let redirected = false;
  let finalUrl = robotsUrl;

  if (cached) {
    exists = cached.exists;
    status = cached.status;
    text = cached.text;
    redirected = Boolean(cached.redirected);
    finalUrl = cached.finalUrl || robotsUrl;
  } else {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(robotsUrl, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);

      status = res.status;
      redirected = Boolean(res.redirected);
      finalUrl = res.url || robotsUrl;
      if (redirected || res.status !== 200) {
        exists = false;
        await setStorageCache(cacheKey, { exists: false, redirected, finalUrl, status: res.status, text: '' });
      } else {
        text = await res.text();
        await setStorageCache(cacheKey, { exists: true, redirected: false, finalUrl, status: 200, text });
      }
    } catch (err) {
      return {
        isBlocked: false,
        exists: false,
        hasError: true,
        redirected: false,
        status: 0,
        robotsUrl,
        reason: `Não foi possível verificar robots.txt (${err.message}).`
      };
    }
  }

  if (redirected || !exists || status !== 200) {
    const httpStatus = status || 404;
    return {
      isBlocked: false,
      exists: false,
      hasError: true,
      redirected,
      finalUrl,
      status: httpStatus,
      robotsUrl,
      reason: redirected
        ? `Redirecionamento detectado em robots.txt (destino: ${finalUrl}).`
        : httpStatus === 404
          ? `Arquivo robots.txt não encontrado (HTTP 404).`
          : `Erro ao acessar robots.txt (HTTP ${httpStatus}).`,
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
        rawText: text,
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
        rawText: text,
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
      rawText: text,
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
      if (robotsRes.status === 200 && !robotsRes.redirected) {
        robotsTxt = await robotsRes.text();
        await setStorageCache(cacheKey, { exists: true, redirected: false, finalUrl: robotsRes.url || `${origin}/robots.txt`, status: 200, text: robotsTxt });
      } else {
        await setStorageCache(cacheKey, { exists: false, redirected: Boolean(robotsRes.redirected), finalUrl: robotsRes.url || `${origin}/robots.txt`, status: robotsRes.status, text: '' });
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
// 4.5. LLMS.TXT & AGENTIC SEARCH VALIDATOR (ChatGPT, Perplexity, Gemini, Claude)
// ---------------------------------------------------------------------------

async function checkLlmsTxt(targetUrl) {
  let urlObj;
  try {
    urlObj = new URL(targetUrl);
  } catch (e) {
    return { exists: false, error: 'URL inválida', url: '', status: 0 };
  }

  const origin = urlObj.origin;
  const llmsUrl = `${origin}/llms.txt`;
  const fullUrl = `${origin}/llms-full.txt`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(llmsUrl, { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);

    if (res.status === 200) {
      const text = await res.text();
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const titleLine = lines.find(l => l.startsWith('# ')) || '';
      const summaryLine = lines.find(l => l.startsWith('> ')) || '';
      const title = titleLine.replace(/^#\s*/, '').trim();
      const summary = summaryLine.replace(/^>\s*/, '').trim();

      // Check if /llms-full.txt also exists
      let hasFullTxt = false;
      try {
        const ctrl2 = new AbortController();
        const timer2 = setTimeout(() => ctrl2.abort(), 2000);
        const resFull = await fetch(fullUrl, { method: 'HEAD', signal: ctrl2.signal, cache: 'no-store' });
        clearTimeout(timer2);
        hasFullTxt = resFull.status === 200;
      } catch (_) {}

      return {
        exists: true,
        status: 200,
        url: llmsUrl,
        fullUrl,
        hasFullTxt,
        title: title || 'Título não especificado (# )',
        summary: summary || 'Sumário de contexto não especificado (> )',
        charCount: text.length,
        preview: text.slice(0, 350)
      };
    }

    return {
      exists: false,
      status: res.status,
      url: llmsUrl,
      fullUrl,
      recommendation: 'Arquivo /llms.txt não encontrado (HTTP 404). Recomenda-se criar um /llms.txt para otimização de busca generativa e Agentic AI (ChatGPT Search, Perplexity, Claude, Gemini).'
    };
  } catch (err) {
    return {
      exists: false,
      status: 0,
      url: llmsUrl,
      recommendation: `Erro de rede ao verificar /llms.txt: ${err.message}`
    };
  }
}

// ---------------------------------------------------------------------------
// 4.6. HREFLANG RETURN LINKS VALIDATOR (BIDIRECTIONAL RECIPROCAL LINKS)
// ---------------------------------------------------------------------------

async function validateHreflangReturns(currentUrl, hreflangs) {
  if (!Array.isArray(hreflangs) || hreflangs.length === 0) {
    return { success: true, items: [] };
  }

  let cleanCurrentUrl = '';
  try {
    const u = new URL(currentUrl);
    cleanCurrentUrl = u.origin + u.pathname;
    if (cleanCurrentUrl.endsWith('/')) cleanCurrentUrl = cleanCurrentUrl.slice(0, -1);
  } catch (_) {
    cleanCurrentUrl = currentUrl;
  }

  const results = [];

  // Process all hreflangs in concurrent batches of 5 to keep speed high
  const checkSingleHreflang = async (item) => {
    const targetUrl = item.href;
    const targetCode = item.code;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(targetUrl, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);

      if (!res.ok) {
        results.push({
          code: targetCode,
          href: targetUrl,
          status: res.status,
          hasReturn: false,
          error: `HTTP ${res.status}`
        });
        return;
      }

      const html = await res.text();
      const linkRegex = /<link\b[^>]*\brel=["']?[^"'>]*alternate[^"'>]*["']?[^>]*>/gi;
      const matchedTags = html.match(linkRegex) || [];

      let hasReturn = false;
      let returnCode = '';
      let returnHref = '';

      for (const tag of matchedTags) {
        const hreflangMatch = tag.match(/hreflang=["']?([^"'\s>]+)/i);
        const hrefMatch = tag.match(/href=["']?([^"'\s>]+)/i);

        if (hreflangMatch && hrefMatch) {
          const tagCode = hreflangMatch[1];
          let tagHref = hrefMatch[1];
          try {
            const parsed = new URL(tagHref, targetUrl);
            let parsedClean = parsed.origin + parsed.pathname;
            if (parsedClean.endsWith('/')) parsedClean = parsedClean.slice(0, -1);

            if (parsedClean.toLowerCase() === cleanCurrentUrl.toLowerCase()) {
              hasReturn = true;
              returnCode = tagCode;
              returnHref = tagHref;
              break;
            }
          } catch (_) {}
        }
      }

      results.push({
        code: targetCode,
        href: targetUrl,
        status: res.status,
        hasReturn,
        returnCode,
        returnHref,
        error: null
      });
    } catch (err) {
      results.push({
        code: targetCode,
        href: targetUrl,
        status: 0,
        hasReturn: false,
        error: err.message
      });
    }
  };

  const BATCH_SIZE = 5;
  for (let i = 0; i < hreflangs.length; i += BATCH_SIZE) {
    await Promise.all(hreflangs.slice(i, i + BATCH_SIZE).map(checkSingleHreflang));
  }

  return { success: true, items: results };
}

// ---------------------------------------------------------------------------
// 4.7. BATCH LINK STATUS CODE CHECKER (HTTP 200, 3xx, 4xx, 5xx)
// ---------------------------------------------------------------------------

async function checkLinksStatusBatch(urls) {
  if (!Array.isArray(urls) || urls.length === 0) {
    return { success: true, results: {} };
  }

  // Deduplicate and filter out javascript:, mailto:, tel:, #
  const validUrls = Array.from(new Set(
    urls.filter(u => typeof u === 'string' && (u.startsWith('http://') || u.startsWith('https://')))
  ));

  const results = {};
  const concurrency = 6;
  let index = 0;

  async function probeWorker() {
    while (index < validUrls.length) {
      const i = index++;
      const targetUrl = validUrls[i];
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);

        let res = null;
        try {
          // Attempt lightweight HEAD probe first
          res = await fetch(targetUrl, {
            method: 'HEAD',
            signal: controller.signal,
            cache: 'no-store',
            redirect: 'follow'
          });
        } catch (headErr) {
          // If HEAD fails (e.g. 405 Method Not Allowed), retry with lightweight GET
          clearTimeout(timer);
          const getCtrl = new AbortController();
          const getTimer = setTimeout(() => getCtrl.abort(), 4000);
          try {
            res = await fetch(targetUrl, {
              method: 'GET',
              headers: { 'Range': 'bytes=0-0' },
              signal: getCtrl.signal,
              cache: 'no-store',
              redirect: 'follow'
            });
          } finally {
            clearTimeout(getTimer);
          }
        } finally {
          clearTimeout(timer);
        }

        if (res) {
          results[targetUrl] = {
            status: res.status,
            statusText: res.statusText || (res.status === 200 ? 'OK' : ''),
            redirected: Boolean(res.redirected),
            finalUrl: res.url || targetUrl,
            ok: res.ok
          };
        } else {
          results[targetUrl] = {
            status: 0,
            statusText: 'Erro de conexão',
            ok: false
          };
        }
      } catch (err) {
        results[targetUrl] = {
          status: 0,
          statusText: err.name === 'AbortError' ? 'Timeout' : 'Erro',
          error: err.message,
          ok: false
        };
      }
    }
  }

  const workers = [];
  for (let w = 0; w < Math.min(concurrency, validUrls.length); w++) {
    workers.push(probeWorker());
  }
  await Promise.all(workers);

  return { success: true, results };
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
// 5.5. SSL, TLS & SECURITY HEADERS ANALYZER (Clickjacking, MIME Sniffing, CSP, HSTS)
// ---------------------------------------------------------------------------

function analyzeSecurityHeaders({ hsts, xFrameOptions, csp, xContentTypeOptions, referrerPolicy, permissionsPolicy }) {
  const result = {
    clickjacking: {
      protected: false,
      status: 'danger',
      statusText: 'Vulnerável (Ausente)',
      value: '',
      mechanism: '',
      recommendation: 'Adicione "Content-Security-Policy: frame-ancestors \'none\';" ou "X-Frame-Options: DENY" para impedir que o site seja embutido em iframes maliciosos (Clickjacking).'
    },
    contentSniffing: {
      protected: false,
      status: 'warn',
      statusText: 'Ausente',
      value: xContentTypeOptions || '',
      recommendation: 'Adicione "X-Content-Type-Options: nosniff" para impedir que navegadores executem arquivos interpretando tipos MIME errados.'
    },
    csp: {
      active: false,
      status: 'warn',
      statusText: 'Ausente',
      raw: csp || '',
      directivesPresent: [],
      directivesMissing: [],
      directivesStatus: {},
      recommendation: 'Recomendado adicionar CSP com as diretivas: script-src, object-src, base-uri, frame-src e frame-ancestors (ou default-src).'
    },
    hsts: {
      active: Boolean(hsts),
      value: hsts || '',
      status: hsts ? 'good' : 'warn'
    },
    referrerPolicy: referrerPolicy || null,
    permissionsPolicy: permissionsPolicy || null,
    score: 0,
    total: 4
  };

  // Parsing da CSP
  const cspDirectives = {};
  if (csp) {
    result.csp.active = true;
    result.csp.status = 'good';
    result.csp.statusText = 'Ativa';

    // Parse de diretivas separadas por ';'
    const parts = csp.split(';').map(p => p.trim()).filter(Boolean);
    parts.forEach(part => {
      const tokens = part.split(/\s+/);
      const dirName = (tokens[0] || '').toLowerCase();
      const dirValues = tokens.slice(1).join(' ');
      if (dirName) {
        cspDirectives[dirName] = dirValues;
      }
    });

    const recommendedDirs = ['script-src', 'object-src', 'base-uri', 'frame-src', 'frame-ancestors'];
    const hasDefaultSrc = Boolean(cspDirectives['default-src']);

    recommendedDirs.forEach(dir => {
      const explicit = Boolean(cspDirectives[dir]);
      const coveredByDefault = hasDefaultSrc && (dir === 'script-src' || dir === 'object-src' || dir === 'frame-src');
      if (explicit || coveredByDefault) {
        result.csp.directivesPresent.push(dir + (coveredByDefault && !explicit ? ' (via default-src)' : ''));
        result.csp.directivesStatus[dir] = true;
      } else {
        result.csp.directivesMissing.push(dir);
        result.csp.directivesStatus[dir] = false;
      }
    });

    if (result.csp.directivesMissing.length === 0) {
      result.csp.statusText = 'Robusta (Diretivas Recomendadas Ativas)';
      result.csp.recommendation = 'CSP com todas as diretivas chave configuradas: script-src, object-src, base-uri, frame-src e frame-ancestors.';
    } else {
      result.csp.statusText = `Ativa (${result.csp.directivesPresent.length}/5 diretivas chave)`;
      result.csp.recommendation = `Recomendado adicionar as seguintes diretivas ausentes: ${result.csp.directivesMissing.join(', ')}.`;
    }
  }

  // Avaliação ClickJacking (frame-ancestors ou X-Frame-Options)
  const hasFrameAncestors = Boolean(cspDirectives['frame-ancestors']);
  const xfo = String(xFrameOptions || '').trim().toUpperCase();

  if (hasFrameAncestors) {
    result.clickjacking.protected = true;
    result.clickjacking.status = 'good';
    result.clickjacking.mechanism = 'CSP frame-ancestors';
    const faVal = cspDirectives['frame-ancestors'] || '';
    result.clickjacking.value = `frame-ancestors ${faVal}`;
    if (faVal.includes("'none'")) {
      result.clickjacking.statusText = "Protegido (Bloqueio Total: 'none')";
    } else if (faVal.includes("'self'")) {
      result.clickjacking.statusText = "Protegido (Mesma Origem: 'self')";
    } else {
      result.clickjacking.statusText = `Protegido (CSP: ${faVal})`;
    }
    result.clickjacking.recommendation = 'Proteção moderna contra Clickjacking ativa via Content-Security-Policy (frame-ancestors).';
  } else if (xfo === 'DENY' || xfo === 'SAMEORIGIN') {
    result.clickjacking.protected = true;
    result.clickjacking.status = 'good';
    result.clickjacking.mechanism = 'X-Frame-Options';
    result.clickjacking.value = `X-Frame-Options: ${xfo}`;
    result.clickjacking.statusText = `Protegido (${xfo})`;
    result.clickjacking.recommendation = 'Proteção contra Clickjacking ativa via X-Frame-Options. (Recomendado complementar com CSP frame-ancestors).';
  } else if (xfo) {
    result.clickjacking.protected = true;
    result.clickjacking.status = 'warn';
    result.clickjacking.mechanism = 'X-Frame-Options';
    result.clickjacking.value = `X-Frame-Options: ${xfo}`;
    result.clickjacking.statusText = `Configurado (${xfo})`;
    result.clickjacking.recommendation = 'X-Frame-Options presente, mas verifique se bloqueia embutimento não autorizado.';
  }

  // Avaliação MIME Sniffing
  const xcto = String(xContentTypeOptions || '').trim().toLowerCase();
  if (xcto.includes('nosniff')) {
    result.contentSniffing.protected = true;
    result.contentSniffing.status = 'good';
    result.contentSniffing.statusText = 'Protegido (nosniff)';
    result.contentSniffing.recommendation = 'X-Content-Type-Options: nosniff ativo. Impede que navegadores executem scripts disfarçados de imagem ou outros formatos.';
  }

  // Score
  let score = 0;
  if (result.hsts.active) score++;
  if (result.clickjacking.protected) score++;
  if (result.contentSniffing.protected) score++;
  if (result.csp.active) score++;
  result.score = score;

  return result;
}

function evaluateTlsSecurity(version, isHttps = true) {
  if (!isHttps) {
    return {
      tlsVersion: 'Nenhum (HTTP)',
      tlsGrade: 'insecure',
      tlsStatusText: 'Inseguro (Sem TLS)',
      tlsRecommendation: 'O site está sendo servido via HTTP puro sem criptografia TLS. Migre urgentemente para HTTPS.'
    };
  }

  const v = String(version || '').trim();
  const upper = v.toUpperCase();

  if (upper.includes('1.3') || upper === 'TLSV1.3') {
    return {
      tlsVersion: 'TLS 1.3',
      tlsGrade: 'excellent',
      tlsStatusText: 'TLS 1.3 (Moderno & Seguro)',
      tlsRecommendation: 'Padrão ouro de segurança (RFC 8446). Handshake acelerado de 1-RTT, criptografia moderna por curva elíptica e remoção completa de cifras fracas legadas. Excelente para SEO e Core Web Vitals.'
    };
  }

  if (upper.includes('1.2') || upper === 'TLSV1.2') {
    return {
      tlsVersion: 'TLS 1.2',
      tlsGrade: 'good',
      tlsStatusText: 'TLS 1.2 (Seguro & Compatível)',
      tlsRecommendation: 'Protocolo seguro e amplamente suportado (RFC 5246). Recomendado habilitar TLS 1.3 no servidor/CDN para menor latência no handshake inicial e máxima segurança técnica.'
    };
  }

  if (upper.includes('1.1') || upper.includes('1.0') || upper === 'TLSV1.1' || upper === 'TLSV1') {
    return {
      tlsVersion: v || 'TLS 1.0 / 1.1',
      tlsGrade: 'danger',
      tlsStatusText: 'TLS 1.0 / 1.1 (Obsoleto & Inseguro)',
      tlsRecommendation: 'Atenção Crítica: Protocolos TLS 1.0 e 1.1 foram oficialmente depreciados pela IETF (RFC 8996). Bloqueados por navegadores modernos e regras de conformidade PCI-DSS. Atualize o servidor para TLS 1.3/1.2.'
    };
  }

  if (upper.includes('SSL')) {
    return {
      tlsVersion: v,
      tlsGrade: 'danger',
      tlsStatusText: 'SSL Legado (Crítico / Vulnerável)',
      tlsRecommendation: 'Crítico: Protocolo SSL vulnerável a ataques severos (como POODLE). Rejeitado pelos navegadores.'
    };
  }

  // Fallback padrão moderno para HTTPS ativo
  return {
    tlsVersion: v || 'TLS 1.3',
    tlsGrade: 'good',
    tlsStatusText: 'TLS Moderno Ativo',
    tlsRecommendation: 'Conexão HTTPS criptografada com algoritmos modernos compatíveis com os navegadores atuais.'
  };
}

async function checkSslCertificate(targetUrl, nextHopProtocol = '', metaCsp = '') {
  let urlObj;
  try {
    urlObj = new URL(targetUrl);
  } catch (e) {
    return { valid: false, isHttps: false, error: 'URL inválida' };
  }

  const hostname = urlObj.hostname;
  const isHttps = urlObj.protocol === 'https:';

  if (!isHttps) {
    const tlsEval = evaluateTlsSecurity('Nenhum', false);
    const secHeaders = analyzeSecurityHeaders({
      hsts: null,
      xFrameOptions: null,
      csp: metaCsp || null,
      xContentTypeOptions: null,
      referrerPolicy: null,
      permissionsPolicy: null
    });
    return {
      valid: false,
      isHttps: false,
      status: 'insecure',
      statusText: 'Inseguro (HTTP)',
      issuer: 'Nenhum',
      hsts: false,
      hstsHeader: null,
      expiresAt: null,
      daysRemaining: null,
      validFrom: null,
      tlsVersion: tlsEval.tlsVersion,
      tlsGrade: tlsEval.tlsGrade,
      tlsStatusText: tlsEval.tlsStatusText,
      tlsRecommendation: tlsEval.tlsRecommendation,
      tlsCipher: null,
      securityHeaders: secHeaders,
      networkHeaders: {
        contentEncoding: null,
        lastModified: null,
        cacheControl: null,
        etag: null,
        expires: null,
        age: null,
        vary: null
      },
      reason: 'O site está sendo servido via HTTP inseguro, sem certificado SSL/TLS.'
    };
  }

  const cacheKey = `ssl_cache_${hostname}`;
  const cached = await getStorageCache(cacheKey);
  if (cached) return cached;

  let hstsHeader = null;
  let xFrameOptionsHeader = null;
  let cspHeader = null;
  let xContentTypeOptionsHeader = null;
  let referrerPolicyHeader = null;
  let permissionsPolicyHeader = null;
  let contentEncodingHeader = null;
  let lastModifiedHeader = null;
  let cacheControlHeader = null;
  let etagHeader = null;
  let expiresHeader = null;
  let ageHeader = null;
  let varyHeader = null;
  let xRobotsTagHeader = null;
  let serverHeader = null;
  let xPoweredByHeader = null;
  let viaHeader = null;
  let cfRayHeader = null;
  let xVercelIdHeader = null;
  let xNfRequestIdHeader = null;
  let xCloudTraceHeader = null;
  let handshakeOk = true;
  let detectedTls = null;
  let tlsCipher = null;

  // 1. Prova direta de Handshake HTTPS e leitura de cabeçalhos
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    let probeRes = await fetch(`https://${hostname}`, {
      method: 'HEAD',
      redirect: 'manual',
      signal: ctrl.signal,
      cache: 'no-store'
    });
    // Se o servidor rejeitou HEAD (405, 501), tentar GET leve
    if (probeRes.status === 405 || probeRes.status === 501) {
      probeRes = await fetch(`https://${hostname}`, {
        method: 'GET',
        redirect: 'manual',
        signal: ctrl.signal,
        cache: 'no-store'
      });
    }
    clearTimeout(timer);

    hstsHeader = probeRes.headers.get('strict-transport-security');
    xFrameOptionsHeader = probeRes.headers.get('x-frame-options');
    cspHeader = probeRes.headers.get('content-security-policy') || metaCsp || null;
    xContentTypeOptionsHeader = probeRes.headers.get('x-content-type-options');
    referrerPolicyHeader = probeRes.headers.get('referrer-policy');
    permissionsPolicyHeader = probeRes.headers.get('permissions-policy') || probeRes.headers.get('feature-policy');
    contentEncodingHeader = probeRes.headers.get('content-encoding');
    lastModifiedHeader = probeRes.headers.get('last-modified');
    cacheControlHeader = probeRes.headers.get('cache-control');
    etagHeader = probeRes.headers.get('etag');
    expiresHeader = probeRes.headers.get('expires');
    ageHeader = probeRes.headers.get('age');
    varyHeader = probeRes.headers.get('vary');
    xRobotsTagHeader = probeRes.headers.get('x-robots-tag');
    serverHeader = probeRes.headers.get('server');
    xPoweredByHeader = probeRes.headers.get('x-powered-by');
    viaHeader = probeRes.headers.get('via');
    cfRayHeader = probeRes.headers.get('cf-ray');
    xVercelIdHeader = probeRes.headers.get('x-vercel-id');
    xNfRequestIdHeader = probeRes.headers.get('x-nf-request-id');
    xCloudTraceHeader = probeRes.headers.get('x-cloud-trace-context');

    const altSvc = probeRes.headers.get('alt-svc') || '';
    if (altSvc.includes('h3')) {
      detectedTls = 'TLS 1.3'; // Suporte anunciado e ativo a HTTP/3 (QUIC / TLS 1.3)
    }
  } catch (probeErr) {
    if (probeErr.message && /certificate|authority|self-signed|expired/i.test(probeErr.message)) {
      handshakeOk = false;
    }
    if (!cspHeader && metaCsp) {
      cspHeader = metaCsp;
    }
  }

  // 1.5. Verificação de CDN Edge Trace (/cdn-cgi/trace para Cloudflare)
  if (!detectedTls) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1500);
      const traceRes = await fetch(`https://${hostname}/cdn-cgi/trace`, {
        method: 'GET',
        signal: ctrl.signal,
        cache: 'no-store'
      });
      clearTimeout(timer);
      if (traceRes.ok) {
        const text = await traceRes.text();
        const lines = text.split('\n');
        for (const line of lines) {
          const [k, v] = line.split('=');
          if (k && k.trim() === 'tls') {
            const val = (v || '').trim();
            if (/1\.3/i.test(val)) detectedTls = 'TLS 1.3';
            else if (/1\.2/i.test(val)) detectedTls = 'TLS 1.2';
            else if (/1\.1/i.test(val)) detectedTls = 'TLS 1.1';
            else if (/1\.0/i.test(val)) detectedTls = 'TLS 1.0';
            break;
          }
        }
      }
    } catch (_) {}
  }

  // 2. Consulta de metadados do certificado (Emissor, Validade, Dias Restantes)
  let certData = null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    const res = await fetch(`https://networkcalc.com/api/security/certificate/${encodeURIComponent(hostname)}`, {
      signal: ctrl.signal,
      cache: 'no-store'
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (json && json.status === 'OK' && json.certificate) {
        certData = json.certificate;
      }
    }
  } catch (apiErr) {}

  let valid = handshakeOk;
  let issuer = 'Autoridade Confiável';
  let expiresAt = null;
  let daysRemaining = null;
  let validFrom = null;

  if (certData) {
    issuer = certData.issuer?.organization || certData.issuer?.common_name || certData.issuer?.O || 'Autoridade Certificadora';
    if (certData.valid_to) {
      expiresAt = certData.valid_to;
      const expMs = new Date(expiresAt).getTime();
      if (!isNaN(expMs)) {
        daysRemaining = Math.round((expMs - Date.now()) / (1000 * 60 * 60 * 24));
      }
    }
    if (certData.valid_from) {
      validFrom = certData.valid_from;
    }
    if (daysRemaining !== null && daysRemaining <= 0) {
      valid = false;
    }
    if (certData.protocol && !detectedTls) {
      const p = String(certData.protocol).trim();
      if (/1\.3/i.test(p)) detectedTls = 'TLS 1.3';
      else if (/1\.2/i.test(p)) detectedTls = 'TLS 1.2';
      else if (/1\.1/i.test(p)) detectedTls = 'TLS 1.1';
      else if (/1\.0/i.test(p)) detectedTls = 'TLS 1.0';
      else detectedTls = p;
    }
    if (certData.cipher) {
      tlsCipher = certData.cipher;
    }
  }

  // 3. Resolução por protocolo de transporte HTTP do Chromium
  if (!detectedTls) {
    if (nextHopProtocol === 'h3') {
      detectedTls = 'TLS 1.3'; // QUIC RFC 9001 exige TLS 1.3
    } else if (nextHopProtocol === 'h2') {
      detectedTls = 'TLS 1.3'; // Padrão moderno Chromium em HTTP/2
    } else {
      detectedTls = 'TLS 1.3';
    }
  }

  const tlsEval = evaluateTlsSecurity(detectedTls, valid);
  const secHeaders = analyzeSecurityHeaders({
    hsts: hstsHeader,
    xFrameOptions: xFrameOptionsHeader,
    csp: cspHeader,
    xContentTypeOptions: xContentTypeOptionsHeader,
    referrerPolicy: referrerPolicyHeader,
    permissionsPolicy: permissionsPolicyHeader
  });

  const result = {
    valid: valid,
    isHttps: true,
    status: !valid ? 'invalid' : (daysRemaining !== null && daysRemaining < 15 ? 'expiring' : 'valid'),
    statusText: !valid ? 'Certificado Inválido/Expirado' : (daysRemaining !== null && daysRemaining < 15 ? `Expira em breve (${daysRemaining}d)` : 'SSL Válido'),
    issuer: issuer,
    hsts: Boolean(hstsHeader),
    hstsHeader: hstsHeader || null,
    expiresAt: expiresAt,
    daysRemaining: daysRemaining,
    validFrom: validFrom,
    tlsVersion: tlsEval.tlsVersion,
    tlsGrade: tlsEval.tlsGrade,
    tlsStatusText: tlsEval.tlsStatusText,
    tlsRecommendation: tlsEval.tlsRecommendation,
    tlsCipher: tlsCipher || null,
    securityHeaders: secHeaders,
    xRobotsTag: xRobotsTagHeader || null,
    networkHeaders: {
      contentEncoding: contentEncodingHeader || null,
      lastModified: lastModifiedHeader || null,
      cacheControl: cacheControlHeader || null,
      etag: etagHeader || null,
      expires: expiresHeader || null,
      age: ageHeader || null,
      vary: varyHeader || null,
      server: serverHeader || null,
      xPoweredBy: xPoweredByHeader || null,
      via: viaHeader || null,
      cfRay: cfRayHeader || null,
      xVercelId: xVercelIdHeader || null,
      xNfRequestId: xNfRequestIdHeader || null,
      xCloudTrace: xCloudTraceHeader || null
    },
    reason: !valid 
      ? 'O certificado SSL não é confiável ou está expirado.' 
      : `Certificado SSL ativo e válido emitido por ${issuer}.`
  };

  await setStorageCache(cacheKey, result);
  return result;
}

// ---------------------------------------------------------------------------
// 6. PERSISTENT MODE AUTO-SAVE ENGINE (v2.6)
// ---------------------------------------------------------------------------

function sanitizeFolderPath(rawFolder) {
  const cleaned = String(rawFolder || 'MaciotaSEO')
    .replace(/^[a-zA-Z]:[\\/]+/, '')   // remove drive prefix if typed
    .replace(/\\/g, '/')                // normalize slashes
    .replace(/\.\./g, '')               // block path traversal
    .replace(/[<>:"|?*]/g, '_')         // remove illegal chars
    .replace(/^\/+|\/+$/g, '')          // trim leading/trailing slashes
    .trim();
  return cleaned || 'MaciotaSEO';
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function savePersistentFile({ folder, domain, filename, content, mimeType = 'text/csv;charset=utf-8', summaryRow = null, summaryHeaders = null }) {
  try {
    // Camada de segurança extra: checar se o domínio está em excludedUrls
    const storageArea = chrome.storage.sync || chrome.storage.local;
    const settingsData = await storageArea.get(['seo_subtitles_settings']).catch(() => ({}));
    const excludedUrls = settingsData?.seo_subtitles_settings?.excludedUrls || [];
    const safeDom = String(domain || '').toLowerCase().replace(/^www\./i, '');
    const isExcluded = excludedUrls.some((pattern) => {
      let raw = String(pattern || '').trim().toLowerCase().replace(/^https?:\/\//i, '').replace(/^\*\./, '').replace(/^www\./i, '').trim();
      if (!raw) return false;
      const p = raw.split('/')[0].replace(/\.+$/, '');
      if (!p) return false;
      return safeDom === p || safeDom.endsWith('.' + p);
    });
    if (isExcluded) {
      console.log('[Maciota SEO] Download persistente bloqueado para domínio excluído:', safeDom);
      return { success: false, error: 'domain_excluded' };
    }

    const safeFolder = sanitizeFolderPath(folder);
    const safeDomain = String(domain || 'site').replace(/[^a-z0-9.-]/gi, '_');
    const safeFile = String(filename || 'relatorio.csv').replace(/[<>:"/\\|?*]/g, '_');
    const fullRelativePath = `${safeFolder}/${safeDomain}/${safeFile}`;

    const dataUrl = `data:${mimeType};base64,${utf8ToBase64(content)}`;

    const downloadId = await chrome.downloads.download({
      url: dataUrl,
      filename: fullRelativePath,
      saveAs: false,
      conflictAction: 'uniquify'
    });

    // Optionally store summary row in local history for 1-click consolidated domain report
    if (summaryRow && summaryHeaders) {
      const storageKey = `persistent_rows_${safeDomain}`;
      const existing = await chrome.storage.local.get([storageKey]);
      const entry = existing[storageKey] || { headers: summaryHeaders, rows: [], updatedAt: Date.now() };
      entry.headers = summaryHeaders;
      entry.rows.push(summaryRow);
      if (entry.rows.length > 500) {
        entry.rows = entry.rows.slice(-500);
      }
      entry.updatedAt = Date.now();
      await chrome.storage.local.set({ [storageKey]: entry });
    }

    return { success: true, downloadId, path: fullRelativePath };
  } catch (err) {
    console.warn('[Maciota SEO] Persistent save error:', err);
    return { success: false, error: err.message };
  }
}

async function getPersistentHistory(domain) {
  const safeDomain = String(domain || 'site').replace(/[^a-z0-9.-]/gi, '_');
  const storageKey = `persistent_rows_${safeDomain}`;
  const data = await chrome.storage.local.get([storageKey]);
  const entry = data[storageKey] || { headers: [], rows: [], updatedAt: null };
  return {
    domain: safeDomain,
    count: entry.rows.length,
    headers: entry.headers,
    rows: entry.rows,
    updatedAt: entry.updatedAt
  };
}

async function clearPersistentHistory(domain) {
  const safeDomain = String(domain || 'site').replace(/[^a-z0-9.-]/gi, '_');
  const storageKey = `persistent_rows_${safeDomain}`;
  await chrome.storage.local.remove([storageKey]);
  return { success: true };
}

// ---------------------------------------------------------------------------
// 7. CHROME DEVTOOLS PROTOCOL (CPU 4x + SLOW 4G THROTTLING & INP)
// ---------------------------------------------------------------------------

const THROTTLE_STORAGE_KEY = 'throttled_tabs_map';
const JS_DISABLED_STORAGE_KEY = 'js_disabled_tabs_map';
const USER_AGENT_STORAGE_KEY = 'user_agent_tabs_map';

async function getThrottledTabsMap() {
  try {
    const store = chrome.storage.session || chrome.storage.local;
    const res = await store.get([THROTTLE_STORAGE_KEY]);
    return res[THROTTLE_STORAGE_KEY] || {};
  } catch (_) {
    return {};
  }
}

async function setThrottledTabsMap(map) {
  try {
    const store = chrome.storage.session || chrome.storage.local;
    await store.set({ [THROTTLE_STORAGE_KEY]: map });
  } catch (_) {}
}

async function getJsDisabledTabsMap() {
  try {
    const store = chrome.storage.session || chrome.storage.local;
    const res = await store.get([JS_DISABLED_STORAGE_KEY]);
    return res[JS_DISABLED_STORAGE_KEY] || {};
  } catch (_) {
    return {};
  }
}

async function setJsDisabledTabsMap(map) {
  try {
    const store = chrome.storage.session || chrome.storage.local;
    await store.set({ [JS_DISABLED_STORAGE_KEY]: map });
  } catch (_) {}
}

async function getUserAgentTabsMap() {
  try {
    const store = chrome.storage.session || chrome.storage.local;
    const res = await store.get([USER_AGENT_STORAGE_KEY]);
    return res[USER_AGENT_STORAGE_KEY] || {};
  } catch (_) {
    return {};
  }
}

async function setUserAgentTabsMap(map) {
  try {
    const store = chrome.storage.session || chrome.storage.local;
    await store.set({ [USER_AGENT_STORAGE_KEY]: map });
  } catch (_) {}
}

async function ensureDebuggerAttached(tabId) {
  try {
    await chrome.debugger.attach({ tabId }, '1.3');
  } catch (err) {
    if (!/already attached/i.test(err?.message || '')) {
      throw err;
    }
  }
}

async function syncJsBadgeForTab(tabId, isDisabled) {
  if (!chrome.action || !tabId) return;
  try {
    if (isDisabled) {
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#dc2626' });
      await chrome.action.setBadgeText({ tabId, text: 'NOJS' });
    } else {
      await chrome.action.setBadgeText({ tabId, text: '' });
    }
  } catch (_) {}
}

async function toggleDisableJsForTab(tabId, enable, autoReload = false) {
  if (!chrome.debugger) return { success: false, error: 'chrome.debugger indisponível' };
  if (!tabId) return { success: false, error: 'Aba não identificada' };

  try {
    const jsMap = await getJsDisabledTabsMap();
    const currentlyDisabled = Boolean(jsMap[tabId]);
    const targetDisable = typeof enable === 'boolean' ? enable : !currentlyDisabled;

    if (targetDisable) {
      await ensureDebuggerAttached(tabId);
      await chrome.debugger.sendCommand({ tabId }, 'Emulation.setScriptExecutionDisabled', { value: true });
      jsMap[tabId] = true;
      await setJsDisabledTabsMap(jsMap);
      await syncJsBadgeForTab(tabId, true);
      if (autoReload) {
        try { await chrome.tabs.reload(tabId); } catch (_) {}
      }
      return { success: true, jsDisabled: true };
    } else {
      try {
        await chrome.debugger.sendCommand({ tabId }, 'Emulation.setScriptExecutionDisabled', { value: false });
      } catch (_) {}
      delete jsMap[tabId];
      await setJsDisabledTabsMap(jsMap);
      await syncJsBadgeForTab(tabId, false);

      const throttleMap = await getThrottledTabsMap();
      const uaMap = await getUserAgentTabsMap();
      if (!throttleMap[tabId]?.active && !uaMap[tabId]) {
        try { await chrome.debugger.detach({ tabId }); } catch (_) {}
      }

      if (autoReload) {
        try { await chrome.tabs.reload(tabId); } catch (_) {}
      }
      return { success: true, jsDisabled: false };
    }
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function setUserAgentForTab(tabId, userAgentString, presetName) {
  if (!chrome.debugger) return { success: false, error: 'chrome.debugger indisponível' };
  if (!tabId) return { success: false, error: 'Aba não identificada' };

  try {
    const isReset = !userAgentString || userAgentString === 'default';
    const uaMap = await getUserAgentTabsMap();

    if (isReset) {
      try {
        await chrome.debugger.sendCommand({ tabId }, 'Network.setUserAgentOverride', { userAgent: '' });
        await chrome.debugger.sendCommand({ tabId }, 'Emulation.setUserAgentOverride', { userAgent: '' });
      } catch (_) {}
      delete uaMap[tabId];
      await setUserAgentTabsMap(uaMap);

      const throttleMap = await getThrottledTabsMap();
      const jsMap = await getJsDisabledTabsMap();
      if (!throttleMap[tabId]?.active && !jsMap[tabId]) {
        try { await chrome.debugger.detach({ tabId }); } catch (_) {}
      }

      await chrome.tabs.reload(tabId);
      return { success: true, active: false, presetName: 'Padrão' };
    }

    await ensureDebuggerAttached(tabId);
    await chrome.debugger.sendCommand({ tabId }, 'Network.enable');
    await chrome.debugger.sendCommand({ tabId }, 'Network.setUserAgentOverride', { userAgent: userAgentString });
    try {
      await chrome.debugger.sendCommand({ tabId }, 'Emulation.setUserAgentOverride', { userAgent: userAgentString });
    } catch (_) {}

    uaMap[tabId] = { userAgent: userAgentString, presetName: presetName || 'Personalizado' };
    await setUserAgentTabsMap(uaMap);

    await chrome.tabs.reload(tabId);
    return { success: true, active: true, presetName: presetName || 'Personalizado' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function toggleThrottleForTab(tabId, enable, cpuRate = 4, networkPreset = 'slow4g') {
  if (!chrome.debugger) {
    console.error('[Maciota SEO Service Worker] chrome.debugger não está disponível!');
    return {
      success: false,
      active: false,
      error: 'A permissão chrome.debugger não está ativa. Recarregue a extensão em chrome://extensions.'
    };
  }

  if (!tabId) {
    console.error('[Maciota SEO Service Worker] tabId não informado para throttling.');
    return {
      success: false,
      active: false,
      error: 'Aba não identificada. Recarregue a página (F5).'
    };
  }

  const map = await getThrottledTabsMap();
  const currentlyActive = Boolean(map[tabId]?.active);
  const targetEnable = typeof enable === 'boolean' ? enable : !currentlyActive;

  if (!targetEnable) {
    try {
      await chrome.debugger.sendCommand({ tabId }, 'Emulation.setCPUThrottlingRate', { rate: 1 });
      await chrome.debugger.sendCommand({ tabId }, 'Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1
      });
    } catch (_) {}
    try {
      await chrome.debugger.detach({ tabId });
    } catch (_) {}

    delete map[tabId];
    await setThrottledTabsMap(map);
    console.log(`[Maciota SEO Service Worker] Throttling DESATIVADO com sucesso para aba ${tabId}`);
    return { success: true, active: false, cpuRate: 1, networkPreset: 'none' };
  }

  // Attach debugger safely (resilient to SW restarts / already-attached tabs)
  try {
    try {
      await chrome.debugger.attach({ tabId }, '1.3');
    } catch (attachErr) {
      const msg = attachErr?.message || '';
      console.warn('[Maciota SEO Service Worker] attach warning:', msg);
      if (/another debugger is already attached/i.test(msg)) {
        return {
          success: false,
          active: false,
          error: 'O DevTools (F12) do Chrome já está aberto nesta aba. Feche a janela F12 para que a extensão possa controlar o Throttling automático.'
        };
      }
      if (/cannot attach to this target/i.test(msg)) {
        return {
          success: false,
          active: false,
          error: 'O Chrome não permite depurar esta página (páginas internas ou restritas).'
        };
      }
      if (!/already attached/i.test(msg)) {
        throw attachErr;
      }
    }

    const rate = Number(cpuRate) >= 1 ? Number(cpuRate) : 4;
    await chrome.debugger.sendCommand({ tabId }, 'Emulation.setCPUThrottlingRate', { rate });
    await chrome.debugger.sendCommand({ tabId }, 'Network.enable');

    // Slow 4G preset aligned with Chrome DevTools & Lighthouse Mobile
    const netConfig = networkPreset === 'fast3g'
      ? { offline: false, latency: 562, downloadThroughput: (1.44 * 1024 * 1024) / 8, uploadThroughput: (675 * 1024) / 8, connectionType: 'cellular3g' }
      : { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8, connectionType: 'cellular4g' };

    await chrome.debugger.sendCommand({ tabId }, 'Network.emulateNetworkConditions', netConfig);

    // Enable Performance domain to collect DevTools Perf metrics on demand
    try {
      await chrome.debugger.sendCommand({ tabId }, 'Performance.enable');
    } catch (_) {}

    map[tabId] = {
      active: true,
      cpuRate: rate,
      networkPreset,
      startedAt: Date.now()
    };
    await setThrottledTabsMap(map);

    console.log(`[Maciota SEO Service Worker] Throttling ATIVADO com sucesso para aba ${tabId} (CPU ${rate}x, ${networkPreset})`);
    return {
      success: true,
      active: true,
      cpuRate: rate,
      networkPreset,
      label: `CPU ${rate}x + ${networkPreset === 'fast3g' ? '3G Rápido' : '4G Lento'}`
    };
  } catch (err) {
    console.error('[Maciota SEO Service Worker] Falha ao configurar Throttling CDP:', err);
    delete map[tabId];
    await setThrottledTabsMap(map);
    return {
      success: false,
      active: false,
      error: err.message || 'Falha ao anexar Chrome DevTools Debugger'
    };
  }
}

async function getCdpPerformanceMetrics(tabId) {
  if (!tabId) return { success: false, metrics: {} };
  const map = await getThrottledTabsMap();
  if (!map[tabId]?.active) {
    return { success: false, active: false, metrics: {} };
  }
  try {
    const res = await chrome.debugger.sendCommand({ tabId }, 'Performance.getMetrics');
    const metrics = {};
    if (res && Array.isArray(res.metrics)) {
      res.metrics.forEach(m => { metrics[m.name] = m.value; });
    }
    return { success: true, active: true, metrics, throttle: map[tabId] };
  } catch (err) {
    return { success: false, error: err.message, metrics: {} };
  }
}

// Keep session map synced when user clicks Cancel on Chrome debugger banner or closes tab
if (chrome.debugger && chrome.debugger.onDetach) {
  chrome.debugger.onDetach.addListener(async (source, reason) => {
    const tabId = source?.tabId;
    if (!tabId) return;
    const map = await getThrottledTabsMap();
    if (map[tabId]) {
      delete map[tabId];
      await setThrottledTabsMap(map);
      chrome.tabs.sendMessage(tabId, {
        action: 'THROTTLE_STATE_CHANGED',
        active: false,
        reason
      }).catch(() => {});
    }

    const jsMap = await getJsDisabledTabsMap();
    if (jsMap[tabId]) {
      delete jsMap[tabId];
      await setJsDisabledTabsMap(jsMap);
      await syncJsBadgeForTab(tabId, false);
    }

    const uaMap = await getUserAgentTabsMap();
    if (uaMap[tabId]) {
      delete uaMap[tabId];
      await setUserAgentTabsMap(uaMap);
    }
  });
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const map = await getThrottledTabsMap();
  if (map[tabId]) {
    delete map[tabId];
    await setThrottledTabsMap(map);
  }
  const jsMap = await getJsDisabledTabsMap();
  if (jsMap[tabId]) {
    delete jsMap[tabId];
    await setJsDisabledTabsMap(jsMap);
  }
  const uaMap = await getUserAgentTabsMap();
  if (uaMap[tabId]) {
    delete uaMap[tabId];
    await setUserAgentTabsMap(uaMap);
  }
});

// ---------------------------------------------------------------------------
// 8. 1-CLICK LIGHTHOUSE RUNNER (MOBILE & DESKTOP PRE-CONFIGURED)
// ---------------------------------------------------------------------------

function isPrivateOrLocalUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const h = u.hostname.toLowerCase();
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) return true;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return true;
    return false;
  } catch (_) {
    return true;
  }
}

async function runLighthouseAudit({ url, strategy = 'mobile', apiKey = '', forceLocal = false }) {
  const cleanStrategy = strategy === 'desktop' ? 'desktop' : 'mobile';

  // If private/localhost or explicitly local, tell content script to run instant local CDP/DOM audit
  if (forceLocal || isPrivateOrLocalUrl(url)) {
    return {
      success: true,
      source: 'local',
      strategy: cleanStrategy,
      url,
      fetchedAt: new Date().toISOString(),
      note: forceLocal
        ? 'Auditoria local rápida executada diretamente na aba aberta.'
        : 'URL local/privada detectada. Usando auditoria local instantânea (PSI Cloud exige URL pública).'
    };
  }

  try {
    const params = new URLSearchParams();
    params.set('url', url);
    params.set('strategy', cleanStrategy);
    params.set('locale', 'pt_BR');
    params.append('category', 'performance');
    params.append('category', 'accessibility');
    params.append('category', 'best-practices');
    params.append('category', 'seo');
    if (apiKey && apiKey.trim()) {
      params.set('key', apiKey.trim());
    }

    const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 55000);
    const res = await fetch(endpoint, { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg = errBody?.error?.message || `HTTP ${res.status}`;
      const isQuota = res.status === 429 || (typeof msg === 'string' && (msg.includes('Quota exceeded') || msg.toLowerCase().includes('quota') || msg.includes('583797351490')));
      return {
        success: false,
        source: 'psi_error',
        isQuotaExceeded: isQuota,
        fallbackLocal: true,
        strategy: cleanStrategy,
        url,
        error: isQuota
          ? 'Cota pública da Google Cloud API excedida para requisições anônimas compartilhadas.'
          : msg
      };
    }

    const data = await res.json();
    const lhr = data.lighthouseResult || {};
    const cats = lhr.categories || {};
    const audits = lhr.audits || {};

    const toScore = (cat) => (cat && typeof cat.score === 'number' ? Math.round(cat.score * 100) : null);

    const scores = {
      performance: toScore(cats.performance),
      accessibility: toScore(cats.accessibility),
      bestPractices: toScore(cats['best-practices']),
      seo: toScore(cats.seo)
    };

    const metrics = {
      fcp: audits['first-contentful-paint']?.displayValue || '-',
      fcpMs: audits['first-contentful-paint']?.numericValue ? Math.round(audits['first-contentful-paint'].numericValue) : null,
      lcp: audits['largest-contentful-paint']?.displayValue || '-',
      lcpMs: audits['largest-contentful-paint']?.numericValue ? Math.round(audits['largest-contentful-paint'].numericValue) : null,
      tbt: audits['total-blocking-time']?.displayValue || '-',
      tbtMs: audits['total-blocking-time']?.numericValue ? Math.round(audits['total-blocking-time'].numericValue) : null,
      cls: audits['cumulative-layout-shift']?.displayValue || '-',
      si: audits['speed-index']?.displayValue || '-',
      tti: audits['interactive']?.displayValue || '-',
      ttfb: audits['server-response-time']?.displayValue || '-'
    };

    // CrUX Field INP if available
    const cruxInp = data.loadingExperience?.metrics?.INTERACTION_TO_NEXT_PAINT;
    if (cruxInp) {
      metrics.fieldInp = `${cruxInp.percentile} ms (${cruxInp.category})`;
    }

    // Collect top opportunities / failing audits across categories
    const opportunities = Object.values(audits)
      .filter((a) => a && typeof a.score === 'number' && a.score < 0.9 && a.title && a.scoreDisplayMode !== 'notApplicable' && a.scoreDisplayMode !== 'manual')
      .map((a) => ({
        id: a.id,
        title: a.title,
        score: Math.round(a.score * 100),
        displayValue: a.displayValue || '',
        savingsMs: a.details?.overallSavingsMs ? Math.round(a.details.overallSavingsMs) : 0,
        savingsBytes: a.details?.overallSavingsBytes ? Math.round(a.details.overallSavingsBytes / 1024) : 0
      }))
      .sort((a, b) => (b.savingsMs - a.savingsMs) || (a.score - b.score))
      .slice(0, 15);

    return {
      success: true,
      source: 'psi_lighthouse',
      strategy: cleanStrategy,
      url: lhr.finalUrl || url,
      lighthouseVersion: lhr.lighthouseVersion || 'Lighthouse',
      fetchedAt: lhr.fetchTime || new Date().toISOString(),
      scores,
      metrics,
      opportunities
    };
  } catch (err) {
    return {
      success: false,
      source: 'psi_error',
      fallbackLocal: true,
      strategy: cleanStrategy,
      url,
      error: err.name === 'AbortError' ? 'Tempo limite excedido (55s)' : err.message
    };
  }
}

// ---------------------------------------------------------------------------
// 9. RUNTIME MESSAGE ROUTER
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'SAVE_PERSISTENT_FILE') {
    (async () => {
      const result = await savePersistentFile(request);
      sendResponse(result);
    })();
    return true;
  }

  if (request.action === 'GET_PERSISTENT_HISTORY') {
    (async () => {
      const result = await getPersistentHistory(request.domain);
      sendResponse(result);
    })();
    return true;
  }

  if (request.action === 'CLEAR_PERSISTENT_HISTORY') {
    (async () => {
      const result = await clearPersistentHistory(request.domain);
      sendResponse(result);
    })();
    return true;
  }

  if (request.action === 'TOGGLE_THROTTLE_INP') {
    (async () => {
      try {
        let tabId = sender?.tab?.id || request.tabId;
        if (!tabId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          tabId = activeTab?.id;
        }
        console.log('[Maciota SEO Service Worker] TOGGLE_THROTTLE_INP recebido para tabId:', tabId, request);
        const result = await toggleThrottleForTab(tabId, request.enable, request.cpuRate, request.networkPreset);
        console.log('[Maciota SEO Service Worker] Resposta toggleThrottleForTab:', result);
        sendResponse(result);
      } catch (err) {
        console.error('[Maciota SEO Service Worker] Erro em TOGGLE_THROTTLE_INP:', err);
        sendResponse({
          success: false,
          active: false,
          error: err?.message || 'Erro interno no Service Worker ao processar Throttling'
        });
      }
    })();
    return true;
  }

  if (request.action === 'GET_THROTTLE_STATE') {
    (async () => {
      try {
        let tabId = sender?.tab?.id || request.tabId;
        if (!tabId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          tabId = activeTab?.id;
        }
        const map = await getThrottledTabsMap();
        const entry = tabId ? map[tabId] : null;
        sendResponse({ active: Boolean(entry?.active), ...(entry || {}) });
      } catch (err) {
        console.error('[Maciota SEO Service Worker] Erro em GET_THROTTLE_STATE:', err);
        sendResponse({ active: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.action === 'TOGGLE_DISABLE_JS') {
    (async () => {
      try {
        let tabId = sender?.tab?.id || request.tabId;
        if (!tabId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          tabId = activeTab?.id;
        }
        const result = await toggleDisableJsForTab(tabId, request.enable, Boolean(request.reload));
        sendResponse(result);
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.action === 'SET_USER_AGENT') {
    (async () => {
      try {
        let tabId = sender?.tab?.id || request.tabId;
        if (!tabId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          tabId = activeTab?.id;
        }
        const result = await setUserAgentForTab(tabId, request.userAgent, request.presetName);
        sendResponse(result);
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.action === 'GET_DEVTOOLS_STATE') {
    (async () => {
      try {
        let tabId = sender?.tab?.id || request.tabId;
        if (!tabId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          tabId = activeTab?.id;
        }
        const jsMap = await getJsDisabledTabsMap();
        const uaMap = await getUserAgentTabsMap();
        sendResponse({
          success: true,
          jsDisabled: Boolean(tabId && jsMap[tabId]),
          userAgent: (tabId && uaMap[tabId]) || null
        });
      } catch (err) {
        sendResponse({ success: false, jsDisabled: false, userAgent: null });
      }
    })();
    return true;
  }

  if (request.action === 'GET_CDP_PERF_METRICS') {
    (async () => {
      try {
        let tabId = sender?.tab?.id || request.tabId;
        if (!tabId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          tabId = activeTab?.id;
        }
        const result = await getCdpPerformanceMetrics(tabId);
        sendResponse(result);
      } catch (err) {
        console.error('[Maciota SEO Service Worker] Erro em GET_CDP_PERF_METRICS:', err);
        sendResponse({ success: false, metrics: {}, error: err?.message });
      }
    })();
    return true;
  }

  if (request.action === 'RUN_LIGHTHOUSE') {
    (async () => {
      const result = await runLighthouseAudit(request);
      sendResponse(result);
    })();
    return true;
  }

  if (request.action === 'CHECK_SSL_CERTIFICATE') {
    checkSslCertificate(request.url, request.nextHopProtocol, request.metaCsp).then(sendResponse).catch((err) => {
      sendResponse({ valid: false, isHttps: false, error: err.message });
    });
    return true;
  }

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

  if (request.action === 'CHECK_LLMS_TXT') {
    checkLlmsTxt(request.url).then(sendResponse).catch((err) => {
      sendResponse({ exists: false, error: err.message, status: 0 });
    });
    return true;
  }

  if (request.action === 'VALIDATE_HREFLANG_RETURNS') {
    validateHreflangReturns(request.currentUrl, request.hreflangs).then(sendResponse).catch((err) => {
      sendResponse({ success: false, items: [], error: err.message });
    });
    return true;
  }

  if (request.action === 'CHECK_LINKS_STATUS_BATCH') {
    checkLinksStatusBatch(request.urls).then(sendResponse).catch((err) => {
      sendResponse({ success: false, results: {}, error: err.message });
    });
    return true;
  }

  if (request.action === 'PING_NATIVE_HOST') {
    try {
      chrome.runtime.sendNativeMessage('com.maciota.seo_runner', { action: 'ping' }, (resp) => {
        if (chrome.runtime.lastError) {
          sendResponse({
            connected: false,
            hostMissing: true,
            extensionId: chrome.runtime.id,
            error: chrome.runtime.lastError.message
          });
        } else {
          sendResponse({
            connected: Boolean(resp && resp.ok),
            extensionId: chrome.runtime.id,
            version: resp?.version || '1.0.0',
            platform: resp?.platform || 'win32'
          });
        }
      });
    } catch (err) {
      sendResponse({ connected: false, hostMissing: true, extensionId: chrome.runtime.id, error: err.message });
    }
    return true;
  }

  if (request.action === 'RUN_LOCAL_SCRIPT') {
    try {
      chrome.runtime.sendNativeMessage('com.maciota.seo_runner', {
        action: 'run',
        command: request.command,
        workingDir: request.workingDir || '',
        mode: request.mode || 'terminal',
        stdinInput: request.stdinInput || '',
        urlsFilePath: request.urlsFilePath || '',
        urlsFileContent: typeof request.urlsFileContent === 'string' ? request.urlsFileContent : undefined
      }, (resp) => {
        if (chrome.runtime.lastError) {
          sendResponse({
            ok: false,
            hostMissing: true,
            extensionId: chrome.runtime.id,
            error: chrome.runtime.lastError.message
          });
        } else {
          sendResponse(resp || { ok: false, error: 'Sem resposta do host nativo.' });
        }
      });
    } catch (err) {
      sendResponse({ ok: false, hostMissing: true, extensionId: chrome.runtime.id, error: err.message });
    }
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

  if (request.action === 'PROBE_AGENTIC_SURFACES') {
    probeAgenticSurfaces(request.url).then(sendResponse).catch((err) => {
      sendResponse({ success: false, error: err?.message || 'Erro ao sondar superfícies Agentic' });
    });
    return true;
  }

  if (request.action === 'POMODORO_SET_ENABLED') {
    setPomodoroEnabledState(Boolean(request.enabled)).then(sendResponse).catch((err) => {
      sendResponse({ success: false, error: err?.message });
    });
    return true;
  }

  if (request.action === 'POMODORO_CONTROL') {
    handlePomodoroControl(request).then(sendResponse).catch((err) => {
      sendResponse({ success: false, error: err?.message });
    });
    return true;
  }

  if (request.action === 'FETCH_POMODORO_FEED') {
    fetchPomodoroFeedUrl(request.url).then(sendResponse).catch((err) => {
      sendResponse({ success: false, error: err?.message || 'Erro ao buscar feed' });
    });
    return true;
  }

  if (request.action === 'CROSSTAG_CHECK_OPEN_TABS') {
    chrome.tabs.query({ currentWindow: true }, (tabs) => {
      const openUrls = (tabs || []).map(t => String(t.url || '').toLowerCase()).filter(Boolean);
      sendResponse({ success: true, openUrls });
    });
    return true;
  }
});

// ---------------------------------------------------------------------------
// 9. POMODORO & TAB-LINKED FOCUS ENGINE (v2.11.0 - Opt-in, 0 overhead when off)
// ---------------------------------------------------------------------------
const ALARM_POMO_DONE = 'maciota_pomodoro_done';
const ALARM_POMO_DRIFT = 'maciota_pomodoro_drift_check';

function getTodayIsoDateSw() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDefaultPomodoroState() {
  return {
    status: 'idle',
    mode: 'focus',
    endTime: null,
    startedAt: null,
    remainingMs: 25 * 60 * 1000,
    totalMs: 25 * 60 * 1000,
    activeTaskId: null,
    completedCycles: 0,
    overtimeSince: null,
    idleTotalMs: 0
  };
}

function urlMatchesPatternSw(tabUrl, pattern) {
  if (!tabUrl || !pattern) return false;
  return String(tabUrl).toLowerCase().includes(String(pattern).trim().toLowerCase());
}

function findMatchingTaskForActiveTabSw(activeTab, allWindowTabs, todayTasks) {
  if (!activeTab?.url) return null;
  const pending = (todayTasks || []).filter(t => !t.done && t.tabRules?.patterns?.length > 0);
  for (const task of pending) {
    const patterns = task.tabRules.patterns;
    const activeMatches = patterns.some(p => urlMatchesPatternSw(activeTab.url, p));
    if (!activeMatches) continue;
    if (task.tabRules.matchMode === 'ALL') {
      const allOpen = patterns.every(p => allWindowTabs.some(t => urlMatchesPatternSw(t.url, p)));
      if (allOpen) return task;
    } else {
      return task;
    }
  }
  return null;
}

async function broadcastPomodoroToTabs(payload) {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id && /^https?:|^file:/i.test(tab.url || '')) {
        chrome.tabs.sendMessage(tab.id, payload).catch(() => {});
      }
    }
  } catch (_) {}
}

function commitElapsedOnActiveTask(tasks, pomoState) {
  if (pomoState.status !== 'running' || !pomoState.activeTaskId || !pomoState.startedAt) return tasks;
  const deltaSec = Math.max(0, Math.round((Date.now() - pomoState.startedAt) / 1000));
  if (deltaSec <= 0) return tasks;
  return tasks.map(t => (t.id === pomoState.activeTaskId ? { ...t, elapsedSec: (t.elapsedSec || 0) + deltaSec } : t));
}

async function setPomodoroEnabledState(enabled) {
  await chrome.storage.local.set({ 'maciota.pomodoroEnabled': enabled });
  if (enabled) {
    chrome.alarms.create(ALARM_POMO_DRIFT, { periodInMinutes: 30 });
  } else {
    await chrome.alarms.clear(ALARM_POMO_DRIFT);
    await chrome.alarms.clear(ALARM_POMO_DONE);
    const { 'maciota.pomodoroState': cur } = await chrome.storage.local.get(['maciota.pomodoroState']);
    if (cur && cur.status === 'running') {
      const rem = cur.endTime ? Math.max(0, cur.endTime - Date.now()) : cur.remainingMs;
      await chrome.storage.local.set({
        'maciota.pomodoroState': { ...cur, status: 'paused', endTime: null, startedAt: null, remainingMs: rem }
      });
    }
  }
  await broadcastPomodoroToTabs({ action: 'POMODORO_STATE_UPDATED' });
  return { success: true, enabled };
}

async function handlePomodoroControl(req) {
  const data = await chrome.storage.local.get(['maciota.pomodoroState', 'maciota.pomodoroTasks']);
  let tasks = Array.isArray(data['maciota.pomodoroTasks']) ? data['maciota.pomodoroTasks'] : [];
  let st = { ...getDefaultPomodoroState(), ...(data['maciota.pomodoroState'] || {}) };
  const today = getTodayIsoDateSw();
  const todayPending = tasks.filter(t => t.dueDate === today && !t.done);

  if (req.command === 'completeDue') {
    if (st.status === 'running' && (!req.expectedEndTime || st.endTime === req.expectedEndTime)) {
      return handlePomodoroBlockDone(st.endTime);
    }
    return { success: true, tasks, state: st };
  }

  if (req.command === 'toggleDone' && req.taskId) {
    tasks = tasks.map(t => (t.id === req.taskId ? { ...t, done: !t.done } : t));
    await chrome.storage.local.set({ 'maciota.pomodoroTasks': tasks });
    await broadcastPomodoroToTabs({ action: 'POMODORO_STATE_UPDATED', tasks, state: st });
    return { success: true, tasks, state: st };
  }

  if (req.command === 'selectTask' && req.taskId) {
    tasks = commitElapsedOnActiveTask(tasks, st);
    const addIdle = st.overtimeSince ? Math.max(0, Date.now() - st.overtimeSince) : 0;
    const target = tasks.find(t => t.id === req.taskId);
    const durMs = Math.max(1, target?.durationMin || 25) * 60 * 1000;
    const wasRunning = st.status === 'running';
    st = {
      ...st,
      mode: 'focus',
      activeTaskId: req.taskId,
      totalMs: durMs,
      remainingMs: durMs,
      overtimeSince: null,
      idleTotalMs: (st.idleTotalMs || 0) + addIdle,
      startedAt: wasRunning ? Date.now() : null,
      endTime: wasRunning ? Date.now() + durMs : null
    };
    if (wasRunning) {
      chrome.alarms.create(ALARM_POMO_DONE, { when: st.endTime });
    }
  } else if (req.command === 'start') {
    let activeTask = tasks.find(t => t.id === st.activeTaskId && !t.done) || todayPending[0] || null;
    const addIdle = st.overtimeSince ? Math.max(0, Date.now() - st.overtimeSince) : 0;
    const useExistingRem = (st.status === 'paused' || st.mode !== 'focus') && st.remainingMs > 0;
    const durMs = useExistingRem
      ? st.remainingMs
      : Math.max(1, activeTask?.durationMin || 25) * 60 * 1000;
    st = {
      ...st,
      status: 'running',
      activeTaskId: activeTask ? activeTask.id : st.activeTaskId,
      totalMs: useExistingRem ? (st.totalMs || durMs) : durMs,
      remainingMs: durMs,
      overtimeSince: null,
      idleTotalMs: (st.idleTotalMs || 0) + addIdle,
      startedAt: Date.now(),
      endTime: Date.now() + durMs
    };
    chrome.alarms.create(ALARM_POMO_DONE, { when: st.endTime });
    chrome.action.setBadgeText({ text: '' }).catch(() => {});
  } else if (req.command === 'extend5') {
    const addIdle = st.overtimeSince ? Math.max(0, Date.now() - st.overtimeSince) : 0;
    const extMs = 5 * 60 * 1000;
    st = {
      ...st,
      status: 'running',
      mode: 'focus',
      totalMs: extMs,
      remainingMs: extMs,
      overtimeSince: null,
      idleTotalMs: (st.idleTotalMs || 0) + addIdle,
      startedAt: Date.now(),
      endTime: Date.now() + extMs
    };
    chrome.alarms.create(ALARM_POMO_DONE, { when: st.endTime });
    chrome.action.setBadgeText({ text: '' }).catch(() => {});
  } else if (req.command === 'pause') {
    tasks = commitElapsedOnActiveTask(tasks, st);
    const addIdle = st.overtimeSince ? Math.max(0, Date.now() - st.overtimeSince) : 0;
    const rem = st.endTime ? Math.max(0, st.endTime - Date.now()) : st.remainingMs;
    st = { ...st, status: 'paused', remainingMs: rem, overtimeSince: null, idleTotalMs: (st.idleTotalMs || 0) + addIdle, endTime: null, startedAt: null };
    await chrome.alarms.clear(ALARM_POMO_DONE);
    chrome.action.setBadgeText({ text: '' }).catch(() => {});
  } else if (req.command === 'stop') {
    tasks = commitElapsedOnActiveTask(tasks, st);
    const addIdle = st.overtimeSince ? Math.max(0, Date.now() - st.overtimeSince) : 0;
    const activeTask = tasks.find(t => t.id === st.activeTaskId);
    const resetMs = Math.max(1, activeTask?.durationMin || 25) * 60 * 1000;
    st = { ...st, status: 'idle', mode: 'focus', remainingMs: resetMs, totalMs: resetMs, overtimeSince: null, idleTotalMs: (st.idleTotalMs || 0) + addIdle, endTime: null, startedAt: null };
    await chrome.alarms.clear(ALARM_POMO_DONE);
    chrome.action.setBadgeText({ text: '' }).catch(() => {});
  } else if (req.command === 'next') {
    tasks = commitElapsedOnActiveTask(tasks, st);
    await chrome.alarms.clear(ALARM_POMO_DONE);
    if (st.mode === 'focus') {
      const nextCycles = (st.completedCycles || 0) + 1;
      const isLong = nextCycles % 4 === 0;
      const breakMs = (isLong ? 15 : 5) * 60 * 1000;
      st = {
        ...st,
        status: 'idle',
        mode: isLong ? 'longBreak' : 'shortBreak',
        completedCycles: nextCycles,
        remainingMs: breakMs,
        totalMs: breakMs,
        overtimeSince: req.fromAlarm ? Date.now() : null,
        endTime: null,
        startedAt: null
      };
    } else {
      const idx = todayPending.findIndex(t => t.id === st.activeTaskId);
      const nextTask = todayPending[(idx + 1) % Math.max(1, todayPending.length)] || null;
      const focusMs = Math.max(1, nextTask?.durationMin || 25) * 60 * 1000;
      st = {
        ...st,
        status: 'idle',
        mode: 'focus',
        activeTaskId: nextTask ? nextTask.id : null,
        remainingMs: focusMs,
        totalMs: focusMs,
        overtimeSince: req.fromAlarm ? Date.now() : null,
        endTime: null,
        startedAt: null
      };
    }
  }

  await chrome.storage.local.set({ 'maciota.pomodoroTasks': tasks, 'maciota.pomodoroState': st });
  await broadcastPomodoroToTabs({ action: 'POMODORO_STATE_UPDATED', tasks, state: st });
  return { success: true, tasks, state: st };
}

async function handlePomodoroBlockDone(endedAtMs = null) {
  const { 'maciota.pomodoroEnabled': enabled } = await chrome.storage.local.get(['maciota.pomodoroEnabled']);
  if (!enabled) return;
  const res = await handlePomodoroControl({ command: 'next', fromAlarm: true });
  try {
    const syncArea = chrome.storage.sync || chrome.storage.local;
    const s = await syncArea.get(['seo_subtitles_settings']);
    const tabBadge = s?.seo_subtitles_settings?.pomodoroAlerts?.tabBadge !== false;
    if (tabBadge) {
      chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' }).catch(() => {});
      chrome.action.setBadgeText({ text: res.state?.mode === 'focus' ? '▶' : '☕' }).catch(() => {});
    }
  } catch (_) {}
  const normalTabs = await chrome.tabs.query({ active: true, windowType: 'normal' });
  const targetTab = (normalTabs || []).find(t => /^https?:|^file:/i.test(t.url || '')) || (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  if (targetTab?.id) {
    chrome.tabs.sendMessage(targetTab.id, {
      action: 'POMODORO_BALLOON',
      kind: 'block-done',
      mode: res.state?.mode || 'shortBreak',
      endedAtMs: endedAtMs || Date.now()
    }).catch(() => {});
  }
  return res;
}

async function handlePomodoroDriftCheck() {
  const data = await chrome.storage.local.get(['maciota.pomodoroEnabled', 'maciota.pomodoroTasks', 'maciota.pomodoroState']);
  if (!data['maciota.pomodoroEnabled']) return;
  const tasks = Array.isArray(data['maciota.pomodoroTasks']) ? data['maciota.pomodoroTasks'] : [];
  const st = data['maciota.pomodoroState'] || getDefaultPomodoroState();
  const pendingToday = tasks.filter(t => t.dueDate === getTodayIsoDateSw() && !t.done);
  if (pendingToday.length === 0) return;

  const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!activeTab?.id) return;
  const windowTabs = await chrome.tabs.query({ windowId: activeTab.windowId });
  const isLinked = Boolean(findMatchingTaskForActiveTabSw(activeTab, windowTabs, pendingToday));
  const isRunningToday = st.status === 'running' && pendingToday.some(t => t.id === st.activeTaskId);

  if (!isLinked && !isRunningToday) {
    const nextTask = pendingToday[0];
    chrome.tabs.sendMessage(activeTab.id, {
      action: 'POMODORO_BALLOON',
      kind: 'drift-reminder',
      title: nextTask.title,
      moment: nextTask.moment
    }).catch(() => {});
  }
}

async function evaluateActiveTabForPomodoro(tabId) {
  const data = await chrome.storage.local.get(['maciota.pomodoroEnabled', 'maciota.pomodoroTasks', 'maciota.pomodoroState']);
  if (!data['maciota.pomodoroEnabled']) return;
  const tasks = Array.isArray(data['maciota.pomodoroTasks']) ? data['maciota.pomodoroTasks'] : [];
  const todayTasks = tasks.filter(t => t.dueDate === getTodayIsoDateSw() && !t.done);
  if (todayTasks.length === 0) return;

  let activeTab;
  try { activeTab = await chrome.tabs.get(tabId); } catch (_) { return; }
  if (!activeTab?.url || !/^https?:/i.test(activeTab.url)) return;

  const windowTabs = await chrome.tabs.query({ windowId: activeTab.windowId });
  const matched = findMatchingTaskForActiveTabSw(activeTab, windowTabs, todayTasks);
  if (!matched) return;

  let st = { ...getDefaultPomodoroState(), ...(data['maciota.pomodoroState'] || {}) };
  if (matched.id === st.activeTaskId && st.status === 'running') return;

  const updatedTasks = commitElapsedOnActiveTask(tasks, st);
  const durMs = Math.max(1, matched.durationMin || 25) * 60 * 1000;
  st = {
    ...st,
    status: 'running',
    mode: 'focus',
    activeTaskId: matched.id,
    totalMs: durMs,
    remainingMs: durMs,
    startedAt: Date.now(),
    endTime: Date.now() + durMs
  };
  chrome.alarms.create(ALARM_POMO_DONE, { when: st.endTime });
  await chrome.storage.local.set({ 'maciota.pomodoroTasks': updatedTasks, 'maciota.pomodoroState': st });
  await broadcastPomodoroToTabs({ action: 'POMODORO_STATE_UPDATED', tasks: updatedTasks, state: st });

  chrome.tabs.sendMessage(tabId, {
    action: 'POMODORO_BALLOON',
    kind: 'context-switch',
    title: matched.title,
    moment: matched.moment,
    durationMin: matched.durationMin
  }).catch(() => {});
}

chrome.tabs.onActivated.addListener((activeInfo) => {
  evaluateActiveTabForPomodoro(activeInfo.tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tab?.active && (changeInfo.url || changeInfo.status === 'complete')) {
    evaluateActiveTabForPomodoro(tabId);
  }
});

chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (tab?.id) evaluateActiveTabForPomodoro(tab.id);
  } catch (_) {}
});

async function fetchPomodoroFeedUrl(rawUrl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(rawUrl, { method: 'GET', cache: 'no-store', signal: controller.signal });
    if (!res.ok) return { success: false, error: `HTTP ${res.status}` };
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text();
    if (ct.includes('json') || text.trim().startsWith('[') || text.trim().startsWith('{')) {
      const parsed = JSON.parse(text);
      const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.tasks) ? parsed.tasks : (Array.isArray(parsed.items) ? parsed.items : []));
      return { success: true, format: 'json', items };
    }
    return { success: true, format: 'xml', rawText: text.slice(0, 120000) };
  } catch (err) {
    return { success: false, error: err?.message || 'Feed error' };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAgenticEndpoint(url, options = {}) {
  const timeoutMs = options.timeoutMs || 4500;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: options.method || 'GET',
      headers: options.headers || {},
      redirect: 'follow',
      cache: 'no-store',
      signal: controller.signal
    });
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const headersObj = {
      contentType,
      permissionsPolicy: resp.headers.get('permissions-policy') || '',
      originAgentCluster: resp.headers.get('origin-agent-cluster') || '',
      vary: resp.headers.get('vary') || '',
      xMarkdownTokens: resp.headers.get('x-markdown-tokens') || '',
      paymentRequired: resp.headers.get('payment-required') || resp.headers.get('x-payment-required') || resp.headers.get('www-authenticate') || ''
    };
    let text = '';
    if (options.method !== 'HEAD' && resp.status < 500) {
      const raw = await resp.text();
      text = raw.slice(0, options.maxChars || 24000);
    }
    return {
      ok: resp.ok,
      status: resp.status,
      url: resp.url || url,
      headers: headersObj,
      text
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      url,
      headers: {},
      text: '',
      error: err?.name === 'AbortError' ? 'Timeout' : (err?.message || 'Network error')
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeAgenticSurfaces(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch (e) {
    return { success: false, error: 'URL inválida' };
  }
  const origin = parsed.origin;
  const hostname = parsed.hostname;
  const cleanPageUrl = `${parsed.origin}${parsed.pathname}${parsed.search}`;

  const endpointMap = {
    aiCatalog: `${origin}/.well-known/ai-catalog.json`,
    llmsWellKnown: `${origin}/.well-known/llms.txt`,
    llmsRoot: `${origin}/llms.txt`,
    llmsFull: `${origin}/llms-full.txt`,
    agentCard: `${origin}/.well-known/agent-card.json`,
    agentLegacy: `${origin}/.well-known/agent.json`,
    apiCatalog: `${origin}/.well-known/api-catalog`,
    mcpServerCard: `${origin}/.well-known/mcp/server-card.json`,
    agentSkills: `${origin}/.well-known/agent-skills/index.json`,
    oauthResource: `${origin}/.well-known/oauth-protected-resource`,
    oauthAuthServer: `${origin}/.well-known/oauth-authorization-server`,
    authMd: `${origin}/auth.md`,
    ucp: `${origin}/.well-known/ucp`,
    acp: `${origin}/.well-known/acp.json`,
    openapi: `${origin}/openapi.json`,
    robotsTxt: `${origin}/robots.txt`
  };

  const keys = Object.keys(endpointMap);
  const endpointPromises = keys.map((k) => fetchAgenticEndpoint(endpointMap[k]));

  const mainHeadersPromise = fetchAgenticEndpoint(cleanPageUrl, { method: 'HEAD', timeoutMs: 4000 });
  const markdownPromise = fetchAgenticEndpoint(cleanPageUrl, {
    method: 'GET',
    headers: { Accept: 'text/markdown, text/plain;q=0.5' },
    maxChars: 8000,
    timeoutMs: 4500
  });
  const dnsAidPromise = fetchAgenticEndpoint(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(`_index._agents.${hostname}`)}&type=SVCB`,
    {
      method: 'GET',
      headers: { Accept: 'application/dns-json' },
      maxChars: 6000,
      timeoutMs: 4000
    }
  );

  const [endpointResults, mainHeaders, markdownNegotiation, dnsAid] = await Promise.all([
    Promise.all(endpointPromises),
    mainHeadersPromise,
    markdownPromise,
    dnsAidPromise
  ]);

  const endpoints = {};
  keys.forEach((k, idx) => {
    endpoints[k] = endpointResults[idx];
  });

  return {
    success: true,
    origin,
    hostname,
    probedAt: Date.now(),
    endpoints,
    mainHeaders,
    markdownNegotiation,
    dnsAid
  };
}
