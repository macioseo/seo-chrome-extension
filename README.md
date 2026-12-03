# 🎬 Maciota Technical SEO — Instant SEO HUD & Audit Extension

Uma extensão de SEO **absurdamente leve, rápida e intuitiva**, inspirada no formato de **legendas cinematográficas de filmes**.

**Criado por:** [José SEO Ayres](https://www.linkedin.com/in/joseseoayres/)  
**Apoie o desenvolvedor:** [Buy Me a Coffee](https://buymeacoffee.com/joseayres)  
**Versão:** 2.13.2 (Manifest V3)

---

## ✨ Destaques & Funcionalidades

### 1. Barra Flutuante de Alto Desempenho (HUD)
- **Fundo Translúcido com Texto 100% Nítido:** Vidro fosco discreto (`opacity: 1` no conteúdo textual em repouso) com alto contraste WCAG, tipografia legível (`>= 14px`) e suporte a `prefers-reduced-motion` / `forced-colors`.
- **Ergonomia e Controle Motor:** Alvos clicáveis confortáveis (`>= 32px` secundários e `>= 44px` primários), caixa mista legível (sem `ALL-CAPS`), botões explícitos de rolagem horizontal quando métricas transbordam e zero animações periféricas infinitas.
- **Métricas Instantâneas:** Status HTTP, SSL/TLS, Doctype, Lang, Content-Type, Social Cards, Core Web Vitals (TTFB, FCP, LCP, CLS, INP), Title, Canônica, Sitemaps, Description, Robots, Headings, Breadcrumbs, Schema, Tags LGPD e Assets Pesados.
- **Atalho Global:** Pressione `Alt + S` para abrir ou recolher o painel instantaneamente.

### 2. Painel de Auditoria & Seção "Achados"
- **Resumo Executivo (Seção Achados):** Lista todos os Erros (`✕ Erro`) e Alertas (`! Alerta`) com ação recomendada (**Como corrigir**) e navegação imediata via botão `Ver Card ➔`.
- **Navegação Vertical:** Organizada em grupos lógicos (Conteúdo, Estrutura, Performance, Outras).
- **Bilingue (EN / PT-BR):** Suporte nativo a Inglês (principal/padrão) e Português do Brasil, detectando automaticamente o idioma do navegador ou configurável nas opções.

### 3. Exportação em 1 Clique
- **Copiar para Excel / Google Sheets:** Exportação tabulada (TSV) pronta para colar com `Ctrl + V`.
- **Downloads:** Exportação em CSV (delimitador configurável vírgula ou ponto e vírgula), Markdown estruturado e Impressão em PDF.

### 4. 🔬 Modo Avançado: WebPerf Lab (Opcional, Lazy-Loaded)
- **Ativação Sob Demanda:** Desativado por padrão (0 KB extras no Modo Padrão); quando ativado na aba *Core Web Vitals* ou em *Configurações*, exibe diagnósticos profundos de **LCP Subparts (4 fases)**, **Causadores de CLS (Session Windows)**, **Resource Hints / Speculation Rules**, **Fontes (`document.fonts`)**, **1st vs 3rd-Party** e **LoAF no carregamento**, sinalizando restrições de `Timing-Allow-Origin` (TAO).

### 5. ☕ Apoie o Criador
Apoie o desenvolvimento contínuo através do link: [https://buymeacoffee.com/joseayres](https://buymeacoffee.com/joseayres).

### 6. 🏛️ Créditos & Licenças Open-Source
- **WebPerf Snippets (Licença MIT):** Fórmulas oficiais de Core Web Vitals (`activationStart` em TTFB/LCP, *Session Windows* em CLS, `renderBlockingStatus === 'blocking'`, INP p98) e diagnósticos do **WebPerf Lab** são inspirados e referenciados no trabalho de **Joan León & time WebPerf** — [github.com/nucliweb/webperf-snippets](https://github.com/nucliweb/webperf-snippets).
- **Radix Colors & Radix Icons (Licença MIT):** Escala semântica de 12 passos (Light/Dark com contraste WCAG/APCA) e ícones SVG vetoriais 15×15px de **WorkOS / Radix UI** — [github.com/radix-ui](https://github.com/radix-ui).

---

## 🔮 Recursos Futuros (Roadmap Oficial)

Lista oficial e exclusiva de novos recursos planejados para as próximas versões:

### 1. 🕵️ Dissecção de Scripts JavaScript & "Empresa por Trás do Código" *(Apenas no Dashboard)*
- **Mapeamento Cirúrgico do DOM:** Escanear e dissecar todos os scripts JS (embutidos e externos).
- **Identificação da Empresa/Fornecedor:** Revelar a empresa proprietária do script (ex: Alphabet, Meta, Hotjar, Criteo, Zendesk) e seu propósito real (Analytics, Ads, Rastreamento de Sessão, Widgets, A/B Testing, Tag Managers).
- **Impacto em Performance:** Auxiliar o especialista a diagnosticar quais scripts de terceiros pesam no carregamento sem poluir a barra principal.

### 2. 🤖 Editor e Análise Comparativa de Robots.txt, X-Robots-Tag e Meta Robots *(Apenas no Dashboard)*
- **Simulador Interativo e Simples:** Interface minimalista para editar o `robots.txt` em tempo real e testar instantaneamente como a alteração afeta a URL atualmente aberta (`Allow` vs `Disallow`).
- **Confronto Comparativo de Indexação:** Confrontar em paralelo as diretivas do arquivo `robots.txt`, do cabeçalho HTTP `X-Robots-Tag` e da meta tag `<meta name="robots">`, alertando instantaneamente sobre conflitos silenciosos (ex: meta tag `index, follow` no HTML, mas cabeçalho HTTP oculto enviando `noindex`, ou página bloqueada no robots.txt que impede o Googlebot de ler uma instrução noindex).
- **Base Técnica Oficial:** Recomendações e regras puxadas diretamente da documentação oficial do Google Search Central (antigo Blog Webmaster do Google).

### 3. ⚡ Validador de Preload, Preconnect & Prefetch *(Apenas no Dashboard)*
- **Auditoria Multicamadas de Resource Hints:** Verificação de instruções de pré-carregamento enviadas via cabeçalho HTTP (`Link: <...>; rel=preload`), tags `<link>` no `<head>` do HTML e APIs modernas (Speculation Rules).
- **Validação de Eficácia Real:** Checar não apenas se a diretiva existe, mas se ela **realmente está ativa** e sendo consumida pelo navegador (evitando desperdício de banda e preloads órfãos alertados pelo Chrome DevTools).

### 4. 🧠 Validação Agentic — Preparação para Web com Agentes de IA *(Pílula na Barra + Detalhamento no Dashboard)*
Avaliação completa de compatibilidade do site com agentes autônomos de IA e LLMs (inspirado no padrão Cloudflare *"Is Site Agentic?"*):
- **AI Documentation & llms.txt:** Checagem e validação da existência dos arquivos `/llms.txt` e `/llms-full.txt` na raiz do domínio (padrão oficial de contexto em Markdown para agentes e LLMs).
- **Discoverability:** `robots.txt`, `sitemap.xml`, Link response headers e DNS for AI Discovery (DNS-AID).
- **Content Accessibility:** Negociação de conteúdo em Markdown (`Accept: text/markdown` para crawlers e agentes de IA).
- **Bot Access Control:** Regras específicas para bots de IA no `robots.txt`, Content Signals e Web Bot Auth.
- **Protocol Discovery:** Descoberta de MCP Server Card, Agent Skills, WebMCP, Catálogo de APIs, OAuth discovery, OAuth Protected Resource (RFC 9728), `Auth.md`, ARD (Agentic Resource Discovery) e Personal Agent Protocol (Poppy).
- **Commerce:** Suporte a protocolos de comércio por agentes: `x402`, `MPP`, `UCP` e `ACP`.
- **Exibição:** Pílula visual de conformidade na barra flutuante (HUD) e painel detalhado de diagnóstico dentro do dashboard.

### 5. 🌐 Dados Reais de Campo (CRuX) na Barra para LCP, CLS e INP *(Assíncrono & Leve)*
- **Substituição na Barra Principal (HUD):** Exibir os dados reais de usuários de campo do Chrome User Experience Report (CRuX) para **LCP**, **CLS** e **INP**, priorizando os dados da URL específica (com fallback automático para dados do Domínio/Origin caso a URL não possua volume suficiente).
- **TTFB Local Mantido:** Manter a medição do TTFB medido localmente em tempo real na máquina do usuário.
- **Execução 100% Assíncrona:** Consulta em segundo plano sem impactar a leveza, fluidez ou carregamento da página.
- **Dashboard Preservado com Comunicação Clara:** No dashboard, a análise local e diagnósticos aprofundados da sessão permanecem exatamente iguais, com aviso visual didático explicando a distinção entre os dados de campo (CRuX na barra) e os dados de laboratório/sessão local (no dashboard), dirimindo qualquer dúvida do usuário.

### 6. 🌍 Auditoria Inteligente de Hreflang para Domínios Globais *(gTLD sem ccTLD)*
- **Detecção de Domínio Sem País:** Se a URL acessada não possuir um ccTLD de país explícito (ex: `.br`, `.ar`, `.pt`, `.uk`, etc.), verificar e validar se a arquitetura possui anotações `hreflang` configuradas.
- **Validação Cruzada & x-default:** Checar se há tags `hreflang` para todas as variações canônicas de idiomas/regiões e a presença obrigatória do valor `x-default` (página de fallback global).
- **Validação de "Return Links" (Hreflang Bidirecional):** *(Apenas no Dashboard)* Verificar se as versões alternativas apontadas possuem a tag recíproca apontando de volta para a URL original, eliminando a principal causa de erros no Google Search Console.

### 7. 📄 Proporção de Palavras: HTML Estático vs. JavaScript Renderizado
- **Diagnóstico de Dependência de Client-Side Rendering (CSR):** Medir e comparar a contagem de palavras visíveis presentes no HTML estático inicial (código-fonte bruto recebido pelo servidor) contra o total de palavras renderizadas após a execução do JavaScript.
- Alerta páginas onde o conteúdo crítico depende 100% de renderização JS no navegador, auxiliando no diagnóstico de indexabilidade para o Googlebot.

### 8. 🔗 Varredura e Status Code de Todos os Links da Página *(Na Análise Semântica do HTML)*
- **Validação de Código HTTP em Lote:** Integrado à análise de links semânticos do HTML, validar assincronamente e exibir o código de resposta HTTP real (200, 301, 302, 404, 500) de cada URL encontrada na página.
- Identificação visual imediata de links quebrados (404), links internos apontando para cadeias de redirecionamento (301/302) ou links inseguros antes mesmo de clicar.

### 9. 🖍️ Destacador Visual na Página *(On-Page Highlighter)*
- **Contornos e Badges Diretamente no DOM:** Toggle visual para contornar e destacar elementos da página renderizada em tempo real:
  - **Headings (H1 a H6):** Bordas coloridas destacando a hierarquia (ex: H1 em vermelho com badge `[H1]`, H2 em azul, H3 em verde), evidenciando saltos indevidos de nível na estrutura.
  - **Links Semânticos:** Contornos específicos diferenciando links internos (verde), externos (azul), nofollow/sponsored/UGC (amarelo) e links quebrados (vermelho piscante).
  - **Imagens:** Destaque em vermelho para imagens sem atributo `alt` ou com `alt` vazio.
- **Impacto para Apresentações:** Recurso de altíssimo impacto visual para reuniões com clientes, alinhamentos com times de produto/devs e auditorias ao vivo.

### 10. ⚡ Toggle de Desativar JavaScript e Desativar CSS em 1 Clique *(Na Barra)*
- **Inspeção Instantânea de Renderização:** Botões de alternância rápida diretamente na barra (`[🚫 JS]` e `[🎨 CSS]`) para desativar ou reativar JavaScript e folhas de estilo CSS na aba ativa com 1 clique.
- **Diagnóstico Prático para Especialistas:** Permite checar instantaneamente como o Googlebot enxerga a página no HTML estático inicial (sem client-side rendering) e inspecionar a ordem semântica natural e acessibilidade do DOM sem a maquiagem do CSS.

### 11. 🕵️ Alteração Dinâmica de User-Agent *(Na Barra)*
- **Emulação Rápida de Crawlers e Bots:** Seletor rápido diretamente na barra para alternar o User-Agent da aba em 1 clique (ex: Googlebot Smartphone, Googlebot Desktop, Bingbot, Applebot, GPTBot, ClaudeBot e navegadores mobile).
- **Diagnóstico de Cloaking & Paywalls:** Permite auditar se o servidor entrega conteúdo diferenciado para bots de busca, testar redirecionamentos específicos de mobile e verificar bloqueios indevidos por WAF.

### 12. 📐 Imagens: Dimensões Intrínsecas vs. Renderizadas *(Apenas no Dashboard)*
- **Diagnóstico Direto de CLS:** Comparativo detalhado no inventário de imagens entre o tamanho real do arquivo (`naturalWidth` × `naturalHeight`) e a dimensão efetivamente renderizada na tela via CSS (`clientWidth` × `clientHeight`).
- **Prevenção de Layout Shift e Sobrecarga:** Alerta imediato para imagens sem atributos explícitos de `width` e `height`, imagens com distorção de aspect ratio ou arquivos gigantescos servidos para exibição em miniaturas.

### 13. 🧩 Testar Schema em 1 Clique nos Validadores Oficiais do Google & Schema.org *(Apenas no Dashboard)*
- **Integração com Testadores Oficiais:** Botões diretos no card de Dados Estruturados (Schema) que abrem a URL da página já carregada nos validadores oficiais da indústria:
  - **Google Rich Results Test:** Validação imediata de elegibilidade para snippets enriquecidos no Google Search.
  - **Schema.org Validator:** Validação técnica da sintaxe JSON-LD e conformidade com a documentação do Schema.org.

### 14. ⏳ Atalho para o Wayback Machine / Archive.org *(Apenas no Dashboard)*
- **Histórico e Recuperação de Versões:** Atalho direto no painel que abre a consulta histórica de snapshots da URL no Internet Archive (`https://web.archive.org/web/*/{URL}`).
- **Auditoria de Migrações e Quedas:** Facilita a investigação de perda de tráfego, mudanças históricas em meta tags, alteração de canônicas e comparação do conteúdo antes e depois de redesigns.

### 15. 🌐 Separação de Links de Subdomínio: Internos vs. Subdomínios vs. Externos *(Apenas no Dashboard)*
- **Refinamento da Arquitetura de Links:** Diferenciação explícita no relatório de links entre links internos do domínio raiz (`example.com`), links para subdomínios da mesma organização (`blog.example.com`, `loja.example.com`) e links para domínios externos de terceiros.
- **Precisão de Link Equity:** Permite avaliar o fluxo de autoridade entre subdomínios corporativos sem distorcer a contagem de links externos.

### 16. 🕒 Comparador Histórico Local de Mudanças On-Page *(Diff de Visitas Anteriores - Apenas no Dashboard)*
- **Detecção Silenciosa de Regressões:** Utilizando o armazenamento local seguro (`chrome.storage.local`), a extensão memoriza um snapshot leve da última auditoria na URL (Title, Description, Canonical, H1 e Meta Robots).
- **Alerta Imediato de Alterações:** Ao revisitar uma página previamente auditada, o dashboard exibe um alerta visual comparando as versões e destacando modificações acidentais ou não comunicadas feitas por clientes ou equipes técnicas (ex: *"Atenção: Meta Robots alterada de 'index' para 'noindex' desde a última visita em 12/Nov"*).
