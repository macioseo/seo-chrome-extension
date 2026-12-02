// Módulo Lazy-Loaded: Auditor de Adequação Agentic (AR-SEO 2.1.3-r03 + Google A2A + WebMCP)
// Carregado sob demanda apenas ao abrir a aba Agentic (0 KB no carregamento inicial da página).

const KNOWN_AI_BOTS = [
  'gptbot',
  'claudebot',
  'perplexitybot',
  'google-extended',
  'bytespider',
  'ccbot',
  'anthropic-ai',
  'chatgpt-user',
  'cohere-ai',
  'oai-searchbot',
  'claude-searchbot',
  'applebot-extended',
  'meta-externalagent'
];

const SEVERITY_PENALTY = {
  CRITICAL: 25,
  HIGH: 15,
  MEDIUM: 5,
  LOW: 2
};

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function tryParseJson(text) {
  if (!text || typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

function isJsonEndpointValid(ep) {
  if (!ep || ep.status !== 200) return { valid: false, json: null };
  const ct = (ep.headers?.contentType || '').toLowerCase();
  if (ct.includes('text/html')) return { valid: false, json: null };
  const parsed = tryParseJson(ep.text);
  return { valid: parsed !== null && typeof parsed === 'object', json: parsed };
}

function isTextEndpointValid(ep) {
  if (!ep || ep.status !== 200) return false;
  const ct = (ep.headers?.contentType || '').toLowerCase();
  if (ct.includes('text/html')) return false;
  const trimmed = (ep.text || '').trim();
  if (!trimmed || /^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) return false;
  return trimmed.length > 0;
}

export function inspectWebMcpDom() {
  const toolForms = Array.from(document.querySelectorAll('form[toolname], [toolname]'));
  const toolDescriptions = Array.from(document.querySelectorAll('[tooldescription]'));
  const autoSubmitCount = document.querySelectorAll('[toolautosubmit]').length;
  const paramDescCount = document.querySelectorAll('[param_description]').length;

  let hasImperativeApi = typeof navigator !== 'undefined' && typeof navigator.modelContext !== 'undefined';
  let hasWindowWebMcp = typeof window !== 'undefined' && typeof window.webmcp !== 'undefined';
  let inlineScriptSignal = false;

  if (!hasImperativeApi && !hasWindowWebMcp) {
    const scripts = document.querySelectorAll('script:not([src])');
    for (let i = 0; i < Math.min(scripts.length, 40); i++) {
      const txt = scripts[i].textContent || '';
      if (txt.includes('navigator.modelContext') || txt.includes('window.webmcp')) {
        inlineScriptSignal = true;
        break;
      }
    }
  }

  const toolNames = toolForms
    .map((el) => el.getAttribute('toolname'))
    .filter(Boolean)
    .slice(0, 8);

  return {
    declarativeCount: toolForms.length,
    toolDescriptionCount: toolDescriptions.length,
    autoSubmitCount,
    paramDescCount,
    hasImperativeApi: hasImperativeApi || hasWindowWebMcp || inlineScriptSignal,
    runtimeModelContext: hasImperativeApi,
    toolNames
  };
}

function parseRobotsAgenticDirectives(robotsText) {
  const result = {
    agentmaps: [],
    contentSignals: [],
    blockedBots: [],
    allowedBots: []
  };
  if (!robotsText || typeof robotsText !== 'string') return result;

  const lines = robotsText.split(/\r?\n/);
  let activeAgents = [];

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'agentmap' && val) {
      result.agentmaps.push(val);
    } else if (key === 'content-signal' && val) {
      result.contentSignals.push(val);
    } else if (key === 'user-agent') {
      activeAgents = [val.toLowerCase()];
    } else if (key === 'disallow') {
      if (val === '/' || val === '/*') {
        for (const ua of activeAgents) {
          if (KNOWN_AI_BOTS.includes(ua) && !result.blockedBots.includes(ua)) {
            result.blockedBots.push(ua);
          }
        }
      }
    } else if (key === 'allow') {
      if (val === '/' || val === '/*') {
        for (const ua of activeAgents) {
          if (KNOWN_AI_BOTS.includes(ua) && !result.allowedBots.includes(ua)) {
            result.allowedBots.push(ua);
          }
        }
      }
    }
  }

  return result;
}

function evaluateAgenticChecks(probeData, domWebMcp) {
  const eps = probeData?.endpoints || {};
  const mainHeaders = probeData?.mainHeaders?.headers || {};
  const mdProbe = probeData?.markdownNegotiation || {};
  const dnsAid = probeData?.dnsAid || {};
  const robotsValid = isTextEndpointValid(eps.robotsTxt);
  const robotsParsed = parseRobotsAgenticDirectives(robotsValid ? eps.robotsTxt.text : '');

  const checks = [];

  // 1. ARD-001: /.well-known/ai-catalog.json
  const aiCat = isJsonEndpointValid(eps.aiCatalog);
  const aiCatStr = aiCat.valid ? JSON.stringify(aiCat.json) : '';
  const hasAirId = aiCat.valid && (aiCatStr.includes('urn:ai:') || aiCatStr.includes('urn:air:'));
  checks.push({
    id: 'ARD-001',
    pillar: 'Descoberta & Protocolos',
    title: 'AI Catalog (/.well-known/ai-catalog.json)',
    severity: 'HIGH',
    passed: aiCat.valid && hasAirId,
    partial: aiCat.valid && !hasAirId,
    evidence: aiCat.valid
      ? (hasAirId ? 'JSON válido com identificador urn:ai:/urn:air: detectado.' : 'JSON encontrado, mas sem campo de identificador urn:ai: ou urn:air:.')
      : `HTTP ${eps.aiCatalog?.status || 0} (ausente ou inválido).`,
    remediation: 'Publique /.well-known/ai-catalog.json em JSON válido contendo ao menos um identificador urn:ai: ou urn:air: conforme protocolo AR-SEO.'
  });

  // 2. ARD-002: Agentmap em robots.txt
  checks.push({
    id: 'ARD-002',
    pillar: 'Descoberta & Protocolos',
    title: 'Diretiva Agentmap em robots.txt',
    severity: 'MEDIUM',
    passed: robotsParsed.agentmaps.length > 0,
    partial: false,
    evidence: robotsParsed.agentmaps.length > 0
      ? `Encontrado: ${robotsParsed.agentmaps.join(', ')}`
      : (robotsValid ? 'robots.txt encontrado, mas sem diretiva Agentmap:.' : 'robots.txt inacessível ou ausente.'),
    remediation: 'Adicione "Agentmap: https://seudominio.com/.well-known/ai-catalog.json" ao arquivo /robots.txt.'
  });

  // 3. LLMTXT-001: llms.txt
  const llmsWk = isTextEndpointValid(eps.llmsWellKnown);
  const llmsRt = isTextEndpointValid(eps.llmsRoot);
  const llmsFl = isTextEndpointValid(eps.llmsFull);
  const llmsFound = [
    llmsWk ? '/.well-known/llms.txt' : null,
    llmsRt ? '/llms.txt' : null,
    llmsFl ? '/llms-full.txt' : null
  ].filter(Boolean);
  checks.push({
    id: 'LLMTXT-001',
    pillar: 'Descoberta & Protocolos',
    title: 'Arquivo llms.txt (Documentação para LLMs)',
    severity: 'HIGH',
    passed: llmsWk || llmsRt,
    partial: !llmsWk && !llmsRt && llmsFl,
    evidence: llmsFound.length > 0
      ? `Ativo em: ${llmsFound.join(', ')}`
      : 'Nenhum llms.txt encontrado em /.well-known/llms.txt ou /llms.txt.',
    remediation: 'Crie /llms.txt (e opcionalmente /.well-known/llms.txt e /llms-full.txt) em Markdown estruturado com links canônicos para consumo por agentes.'
  });

  // 4. A2A-001: Google A2A AgentCard
  const a2aPrimary = isJsonEndpointValid(eps.agentCard);
  const a2aLegacy = isJsonEndpointValid(eps.agentLegacy);
  const a2aCard = a2aPrimary.valid ? a2aPrimary.json : (a2aLegacy.valid ? a2aLegacy.json : null);
  const a2aPath = a2aPrimary.valid ? '/.well-known/agent-card.json' : (a2aLegacy.valid ? '/.well-known/agent.json' : null);
  const a2aSkillsCount = Array.isArray(a2aCard?.skills) ? a2aCard.skills.length : 0;
  checks.push({
    id: 'A2A-001',
    pillar: 'Descoberta & Protocolos',
    title: 'Google A2A AgentCard',
    severity: 'MEDIUM',
    passed: Boolean(a2aCard),
    partial: false,
    evidence: a2aCard
      ? `${a2aPath} válido (${a2aCard.name || 'sem nome'} · ${a2aSkillsCount} skill(s)).`
      : 'Nenhum AgentCard A2A encontrado (/.well-known/agent-card.json ou agent.json).',
    remediation: 'Para interoperabilidade agente-a-agente (Google A2A), publique /.well-known/agent-card.json descrevendo name, url, capabilities e skills.'
  });

  // 5. DNS-001: DNS-AID RFC 9460
  const dnsJson = isJsonEndpointValid(dnsAid);
  const dnsAnswers = Array.isArray(dnsJson.json?.Answer) ? dnsJson.json.Answer : [];
  checks.push({
    id: 'DNS-001',
    pillar: 'Descoberta & Protocolos',
    title: 'DNS-AID Descoberta de Agentes (RFC 9460)',
    severity: 'LOW',
    passed: dnsAnswers.length > 0,
    partial: false,
    evidence: dnsAnswers.length > 0
      ? `${dnsAnswers.length} registro(s) SVCB encontrado(s) em _index._agents.${probeData?.hostname || ''}.`
      : `Sem registro SVCB em _index._agents.${probeData?.hostname || ''}.`,
    remediation: 'Opcional avançado: publique registro DNS SVCB em _index._agents.seudominio.com conforme RFC 9460.'
  });

  // 6. WEBMCP-001: WebMCP DOM Markup ou API
  const hasDeclarative = domWebMcp.declarativeCount > 0;
  const hasWebMcp = hasDeclarative || domWebMcp.hasImperativeApi;
  checks.push({
    id: 'WEBMCP-001',
    pillar: 'WebMCP & Execução',
    title: 'Markup Declarativo WebMCP ou API Imperativa',
    severity: 'HIGH',
    passed: hasWebMcp,
    partial: false,
    evidence: hasWebMcp
      ? `${domWebMcp.declarativeCount} elemento(s) com toolname (${domWebMcp.toolNames.join(', ') || 'API JS'}), ${domWebMcp.toolDescriptionCount} tooldescription, API imperativa: ${domWebMcp.hasImperativeApi ? 'sim' : 'não'}.`
      : 'Nenhum atributo toolname/tooldescription nem navigator.modelContext detectado no DOM.',
    remediation: 'Exponha formulários e ações interativas para agentes com atributos WebMCP (toolname, tooldescription, param_description) ou via navigator.modelContext.'
  });

  // 7. WEBMCP-002: Permissions-Policy: tools=(...)
  const permPolicy = mainHeaders.permissionsPolicy || '';
  const hasToolsPolicy = /\btools\s*=/.test(permPolicy.toLowerCase());
  checks.push({
    id: 'WEBMCP-002',
    pillar: 'WebMCP & Execução',
    title: 'Header Permissions-Policy: tools=(...)',
    severity: 'MEDIUM',
    passed: hasToolsPolicy,
    partial: false,
    evidence: hasToolsPolicy
      ? `Header detectado: ${permPolicy}`
      : (permPolicy ? `Permissions-Policy presente, mas sem diretiva tools=(...): ${permPolicy}` : 'Header Permissions-Policy ausente na resposta HTTP.'),
    remediation: 'Adicione "tools=(self)" (ou origens confiáveis) ao cabeçalho HTTP Permissions-Policy para governar execução de WebMCP.'
  });

  // 8. WEBMCP-003: Origin-Agent-Cluster: ?1
  const oac = (mainHeaders.originAgentCluster || '').trim();
  const hasOac = oac === '?1';
  checks.push({
    id: 'WEBMCP-003',
    pillar: 'WebMCP & Execução',
    title: 'Header Origin-Agent-Cluster: ?1',
    severity: 'LOW',
    passed: hasOac,
    partial: false,
    evidence: hasOac ? 'Header Origin-Agent-Cluster: ?1 ativo.' : (oac ? `Valor encontrado: ${oac}` : 'Header Origin-Agent-Cluster ausente.'),
    remediation: 'Configure o cabeçalho HTTP "Origin-Agent-Cluster: ?1" para isolar execução da origem no navegador.'
  });

  // 9. AIBOT-001: AI Crawlers no robots.txt
  const blockedCount = robotsParsed.blockedBots.length;
  checks.push({
    id: 'AIBOT-001',
    pillar: 'Acesso IA & Conteúdo',
    title: 'Acesso de Crawlers de IA no robots.txt',
    severity: 'CRITICAL',
    passed: blockedCount === 0,
    partial: false,
    evidence: blockedCount === 0
      ? (robotsValid ? `Nenhum dos ${KNOWN_AI_BOTS.length} bots de IA monitorados está bloqueado.` : 'robots.txt ausente (sem bloqueio explícito).')
      : `${blockedCount} bot(s) de IA bloqueado(s): ${robotsParsed.blockedBots.join(', ')}`,
    remediation: 'Revise regras Disallow: / em /robots.txt para GPTBot, ClaudeBot, PerplexityBot e OAI-SearchBot se o objetivo for visibilidade em busca e agentes de IA.'
  });

  // 10. MKT-001: Negociação Markdown (Accept: text/markdown)
  const mdCt = (mdProbe.headers?.contentType || '').toLowerCase();
  const mdPassed = mdProbe.status === 200 && mdCt.includes('text/markdown');
  checks.push({
    id: 'MKT-001',
    pillar: 'Acesso IA & Conteúdo',
    title: 'Negociação de Conteúdo Markdown (Accept: text/markdown)',
    severity: 'MEDIUM',
    passed: mdPassed,
    partial: false,
    evidence: mdPassed
      ? `Content-Type: text/markdown retornado${mdProbe.headers?.xMarkdownTokens ? ` (x-markdown-tokens: ${mdProbe.headers.xMarkdownTokens})` : ''}.`
      : `Servidor retornou Content-Type "${mdCt || 'desconhecido'}" (HTTP ${mdProbe.status || 0}) para Accept: text/markdown.`,
    remediation: 'Configure o edge/CDN ou aplicação para responder com Content-Type: text/markdown quando o cliente enviar Accept: text/markdown (economiza tokens e ruído HTML).'
  });

  // 11. SIG-001: Content-Signal em robots.txt
  checks.push({
    id: 'SIG-001',
    pillar: 'Acesso IA & Conteúdo',
    title: 'Diretivas Content-Signal em robots.txt',
    severity: 'LOW',
    passed: robotsParsed.contentSignals.length > 0,
    partial: false,
    evidence: robotsParsed.contentSignals.length > 0
      ? `Sinais declarados: ${robotsParsed.contentSignals.join(' | ')}`
      : 'Nenhuma diretiva Content-Signal encontrada no robots.txt.',
    remediation: 'Opcional: declare permissões granulares de treino/busca/input via "Content-Signal: search=yes, ai-input=yes, ai-train=no" no /robots.txt.'
  });

  // 12. API-001: /.well-known/api-catalog
  const apiCat = isJsonEndpointValid(eps.apiCatalog);
  const apiCt = (eps.apiCatalog?.headers?.contentType || '').toLowerCase();
  checks.push({
    id: 'API-001',
    pillar: 'APIs, MCP, Skills & Commerce',
    title: 'API Catalog (RFC 9727 /.well-known/api-catalog)',
    severity: 'LOW',
    passed: apiCat.valid,
    partial: false,
    evidence: apiCat.valid
      ? `Catálogo JSON ativo (${apiCt || 'json'}).`
      : `HTTP ${eps.apiCatalog?.status || 0} (ausente).`,
    remediation: 'Publique /.well-known/api-catalog em application/linkset+json (RFC 9727) listando suas especificações OpenAPI.'
  });

  // 13. MCP-001: /.well-known/mcp/server-card.json
  const mcpCard = isJsonEndpointValid(eps.mcpServerCard);
  checks.push({
    id: 'MCP-001',
    pillar: 'APIs, MCP, Skills & Commerce',
    title: 'MCP Server Card (/.well-known/mcp/server-card.json)',
    severity: 'LOW',
    passed: mcpCard.valid,
    partial: false,
    evidence: mcpCard.valid
      ? `Server Card válido (${mcpCard.json?.name || mcpCard.json?.serverInfo?.name || 'MCP Server'}).`
      : `HTTP ${eps.mcpServerCard?.status || 0} (ausente).`,
    remediation: 'Se o site oferece servidor MCP remoto, publique /.well-known/mcp/server-card.json com endpoints, transporte e capacidades.'
  });

  // 14. SKILL-001: /.well-known/agent-skills/index.json
  const skillsIdx = isJsonEndpointValid(eps.agentSkills);
  const skillsCount = Array.isArray(skillsIdx.json?.skills) ? skillsIdx.json.skills.length : 0;
  checks.push({
    id: 'SKILL-001',
    pillar: 'APIs, MCP, Skills & Commerce',
    title: 'Agent Skills Index (/.well-known/agent-skills/index.json)',
    severity: 'LOW',
    passed: skillsIdx.valid,
    partial: false,
    evidence: skillsIdx.valid
      ? `Índice válido com ${skillsCount} skill(s) publicada(s).`
      : `HTTP ${eps.agentSkills?.status || 0} (ausente).`,
    remediation: 'Para distribuir habilidades reutilizáveis a agentes, publique /.well-known/agent-skills/index.json.'
  });

  // 15. AUTH-001: OAuth Protected Resource / Auth Server / auth.md
  const oauthRes = isJsonEndpointValid(eps.oauthResource);
  const oauthSrv = isJsonEndpointValid(eps.oauthAuthServer);
  const authMd = isTextEndpointValid(eps.authMd);
  const authFound = [
    oauthRes.valid ? '/.well-known/oauth-protected-resource' : null,
    oauthSrv.valid ? '/.well-known/oauth-authorization-server' : null,
    authMd ? '/auth.md' : null
  ].filter(Boolean);
  checks.push({
    id: 'AUTH-001',
    pillar: 'APIs, MCP, Skills & Commerce',
    title: 'Descoberta de Autenticação para Agentes (OAuth / auth.md)',
    severity: 'LOW',
    passed: authFound.length > 0,
    partial: false,
    evidence: authFound.length > 0
      ? `Ativo em: ${authFound.join(', ')}`
      : 'Nenhum metadado RFC 9728 / OAuth / auth.md detectado.',
    remediation: 'Para APIs ou ações autenticadas por agentes, exponha /.well-known/oauth-protected-resource ou documente o fluxo em /auth.md.'
  });

  // 16. COM-001: Agentic Commerce (x402 / MPP / UCP / ACP)
  const ucpValid = isJsonEndpointValid(eps.ucp);
  const acpValid = isJsonEndpointValid(eps.acp);
  const openApiValid = isJsonEndpointValid(eps.openapi);
  const hasMppOpenApi = openApiValid.valid && JSON.stringify(openApiValid.json).includes('x-payment-info');
  const hasX402 = probeData?.mainHeaders?.status === 402 || Boolean(mainHeaders.paymentRequired);
  const comSignals = [
    hasX402 ? 'x402' : null,
    hasMppOpenApi ? 'MPP (openapi.json)' : null,
    ucpValid.valid ? '/.well-known/ucp' : null,
    acpValid.valid ? '/.well-known/acp.json' : null
  ].filter(Boolean);
  checks.push({
    id: 'COM-001',
    pillar: 'APIs, MCP, Skills & Commerce',
    title: 'Protocolos de Agentic Commerce (x402, MPP, UCP, ACP)',
    severity: 'LOW',
    passed: comSignals.length > 0,
    partial: false,
    evidence: comSignals.length > 0
      ? `Detectado: ${comSignals.join(', ')}`
      : 'Nenhum protocolo de pagamento/checkout agêntico detectado.',
    remediation: 'Aplicável a e-commerce/APIs pagas: considere /.well-known/ucp, /.well-known/acp.json ou cabeçalhos x402.'
  });

  // Score estilo AR-SEO 2.1.3-r03 (100 - soma de penalidades dos checks reprovados)
  let totalPenalty = 0;
  let passedCount = 0;
  for (const c of checks) {
    if (c.passed) {
      passedCount += 1;
    } else {
      const basePenalty = SEVERITY_PENALTY[c.severity] || 2;
      totalPenalty += c.partial ? Math.ceil(basePenalty / 2) : basePenalty;
    }
  }
  const score = Math.max(0, Math.min(100, 100 - totalPenalty));

  return {
    origin: probeData?.origin || window.location.origin,
    hostname: probeData?.hostname || window.location.hostname,
    probedAt: probeData?.probedAt || Date.now(),
    score,
    passedCount,
    totalChecks: checks.length,
    blockedAiBots: robotsParsed.blockedBots,
    checks,
    domWebMcp
  };
}

export async function runAgenticAudit(url) {
  const domWebMcp = inspectWebMcpDom();
  const probeData = await new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ action: 'PROBE_AGENTIC_SURFACES', url }, (resp) => {
        if (chrome.runtime.lastError || !resp || !resp.success) {
          resolve({
            success: false,
            origin: window.location.origin,
            hostname: window.location.hostname,
            probedAt: Date.now(),
            endpoints: {},
            mainHeaders: { headers: {} },
            markdownNegotiation: { headers: {} },
            dnsAid: {},
            error: chrome.runtime.lastError?.message || resp?.error || 'Falha na sondagem'
          });
        } else {
          resolve(resp);
        }
      });
    } catch (err) {
      resolve({
        success: false,
        origin: window.location.origin,
        hostname: window.location.hostname,
        probedAt: Date.now(),
        endpoints: {},
        mainHeaders: { headers: {} },
        markdownNegotiation: { headers: {} },
        dnsAid: {},
        error: err?.message || 'Erro ao comunicar com Service Worker'
      });
    }
  });

  return evaluateAgenticChecks(probeData, domWebMcp);
}

export function renderAgenticTabHtml(audit) {
  if (!audit) {
    return '<div style="padding:14px; color:var(--text-muted); font-size:14px;">Sondando superfícies Agentic...</div>';
  }

  const scoreColor = audit.score >= 80 ? 'var(--good)' : (audit.score >= 50 ? 'var(--warn)' : 'var(--danger)');
  const scoreBg = audit.score >= 80 ? 'var(--rx-green-3)' : (audit.score >= 50 ? 'var(--rx-amber-3)' : 'var(--rx-red-3)');
  const statusLabel = audit.score >= 80
    ? 'Alta Prontidão Agentic'
    : (audit.score >= 50 ? 'Prontidão Parcial' : 'Baixa Prontidão Agentic');

  const pillars = [];
  const pillarMap = new Map();
  for (const c of audit.checks) {
    if (!pillarMap.has(c.pillar)) {
      const list = [];
      pillarMap.set(c.pillar, list);
      pillars.push({ name: c.pillar, items: list });
    }
    pillarMap.get(c.pillar).push(c);
  }

  const pillarsHtml = pillars.map((pillar) => {
    const pPassed = pillar.items.filter((i) => i.passed).length;
    const rowsHtml = pillar.items.map((item) => {
      const badgeText = item.passed ? 'Ativo' : (item.partial ? 'Parcial' : 'Ausente');
      const badgeColor = item.passed ? 'var(--good)' : (item.partial ? 'var(--warn)' : (item.severity === 'CRITICAL' || item.severity === 'HIGH' ? 'var(--danger)' : 'var(--text-muted)'));
      const badgeBg = item.passed ? 'var(--rx-green-3)' : (item.partial ? 'var(--rx-amber-3)' : (item.severity === 'CRITICAL' || item.severity === 'HIGH' ? 'var(--rx-red-3)' : 'var(--chip)'));
      const sevLabel = item.severity === 'CRITICAL' ? 'Crítico' : (item.severity === 'HIGH' ? 'Alto' : (item.severity === 'MEDIUM' ? 'Médio' : 'Baixo'));

      return `
        <div style="border:1px solid var(--modal-border); background:var(--modal-card); border-radius:8px; padding:12px; margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
            <div style="display:flex; flex-direction:column; gap:2px; min-width:0; flex:1;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <code style="font-size:12px; padding:2px 6px; border-radius:4px; background:var(--chip); color:var(--text-2);">${escapeHtml(item.id)}</code>
                <strong style="font-size:14px; color:var(--text);">${escapeHtml(item.title)}</strong>
              </div>
              <div style="font-size:13px; color:var(--text-2); margin-top:4px; word-break:break-word;">
                ${escapeHtml(item.evidence)}
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
              <span style="font-size:12px; padding:3px 8px; border-radius:999px; background:var(--chip); color:var(--text-muted); border:1px solid var(--border);">${sevLabel}</span>
              <span style="font-size:12px; font-weight:600; padding:3px 10px; border-radius:999px; background:${badgeBg}; color:${badgeColor}; border:1px solid var(--border);">${badgeText}</span>
            </div>
          </div>
          ${!item.passed ? `
            <div style="margin-top:8px; padding:8px 10px; border-radius:6px; background:var(--chip); border-left:3px solid ${badgeColor}; font-size:13px; color:var(--text-2);">
              <strong>Como corrigir:</strong> ${escapeHtml(item.remediation)}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    return `
      <div class="audit-card" style="margin-top:14px;">
        <div class="audit-card-title" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <strong>${escapeHtml(pillar.name)}</strong>
          <span style="font-size:13px; color:var(--text-2);">${pPassed} de ${pillar.items.length} ativos</span>
        </div>
        ${rowsHtml}
      </div>
    `;
  }).join('');

  return `
    <div style="display:flex; flex-direction:column; gap:12px;">
      <div style="background:var(--modal-card); border:1px solid var(--modal-border); border-radius:10px; padding:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div style="width:68px; height:68px; border-radius:12px; background:${scoreBg}; border:1px solid ${scoreColor}; display:flex; flex-direction:column; align-items:center; justify-content:center; flex-shrink:0;">
            <span style="font-size:24px; font-weight:700; color:${scoreColor}; line-height:1;">${audit.score}</span>
            <span style="font-size:11px; color:var(--text-2); margin-top:2px;">/ 100</span>
          </div>
          <div>
            <div style="font-size:16px; font-weight:700; color:var(--text);">Adequação Agentic (${escapeHtml(audit.hostname)})</div>
            <div style="font-size:13px; color:${scoreColor}; font-weight:600; margin-top:2px;">${statusLabel} · ${audit.passedCount} de ${audit.totalChecks} verificações ativas</div>
            <div style="font-size:12px; color:var(--text-muted); margin-top:4px;">
              Protocolos AR-SEO, Google A2A AgentCard, WebMCP DOM, llms.txt, Markdown, MCP &amp; AI Bots
            </div>
          </div>
        </div>
        <button type="button" id="btn-rerun-agentic" class="action-btn action-btn-secondary" style="min-height:34px; padding:6px 14px; font-size:13px; font-weight:600; cursor:pointer;">
          ↻ Re-executar Sondagem
        </button>
      </div>

      ${audit.blockedAiBots.length > 0 ? `
        <div style="padding:12px 14px; border-radius:8px; background:var(--rx-red-3); border:1px solid var(--danger); color:var(--text); font-size:13px;">
          <strong>Bloqueio Crítico de Bots de IA:</strong> O arquivo <code>/robots.txt</code> bloqueia <strong>${escapeHtml(audit.blockedAiBots.join(', '))}</strong>, impedindo leitura por agentes e motores de resposta.
        </div>
      ` : ''}

      ${pillarsHtml}
    </div>
  `;
}

export function getAgenticExportRows(audit) {
  const headers = ['ID', 'Pilar', 'Verificação', 'Severidade', 'Status', 'Evidência', 'Como Corrigir'];
  if (!audit || !Array.isArray(audit.checks)) {
    return {
      headers,
      rows: [['-', 'Agentic', 'Auditoria não executada nesta aba', '-', 'PENDENTE', 'Abra a aba Agentic para rodar a sondagem', '-']]
    };
  }
  const rows = audit.checks.map((c) => [
    c.id,
    c.pillar,
    c.title,
    c.severity,
    c.passed ? 'ATIVO' : (c.partial ? 'PARCIAL' : 'AUSENTE'),
    c.evidence,
    c.passed ? '-' : c.remediation
  ]);
  return { headers, rows };
}
