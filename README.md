# 🎬 Maciota Technical SEO — Instant SEO HUD & Audit Extension

Uma extensão de SEO **absurdamente leve, rápida e intuitiva**, inspirada no formato de **legendas cinematográficas de filmes**.

**Criado por:** [José SEO Ayres](https://www.linkedin.com/in/joseseoayres/)  
**Versão:** 2.4.0 (Manifest V3)

---

## ✨ Destaques & Funcionalidades (v2.4)

### 1. ☕ Ícone de Cafezinho com Link Afiliado & Horário Nobre (15h às 17h)
- **Localização:** Posicionado estrategicamente à direita da barra principal, ao lado dos controles rápidos.
- **Modo Monocromático Dinâmico:** Fica monocromático em escala de cinza discreta na maior parte do tempo, preservando foco e elegância.
- **Modo Colorido (15h às 17h):** Fica vibrante e colorido diariamente entre 15h e 17h com brilho e efeito luminoso suave (*coffee glow*).
- **Link Afiliado:** Vinculado diretamente ao link de apoio ao criador (`https://www.buymeacoffee.com/joseseoayres`) abrindo em nova aba sem interferir no modal de auditoria.
- **Tooltip ao Repousar o Mouse:** Exibe imediatamente o texto: *"Que tal um cafezinho? Link afiliado"*.

---

### 2. ⚡ INP em Tempo Real na Barra Principal & Core Web Vitals Agrupados Lado a Lado
- **Todos os Core Web Vitals Juntos e Lado a Lado:** Na barra principal, as 5 métricas essenciais de performance agora ficam agrupadas em conjunto: `TTFB` | `FCP` | `LCP` | `CLS` | `INP`.
- **Atualização a Cada Interação:** O valor de **INP** atualiza instantaneamente a cada clique ou tecla acionada pelo usuário, exibindo o resultado em tempo real.
- **Estabilidade Visual:** Tipografia com largura fixa e números tabulares (`tabular-nums`) para evitar tremores durante a atualização contínua.

---

### 3. 🎯 Captura no Console do Elemento Clicado e Detalhamento de Performance (Event Timing)
- **Identificação do Elemento Alvo:** A extensão identifica precisamente o elemento DOM interagido (tag, ID, classes, seletor CSS e texto do botão/link), ignorando interações no próprio HUD.
- **Quebra em 3 Fases da Latência:**
  1. *Input Delay* (Atraso de Entrada na fila)
  2. *Processing Time* (Tempo de execução dos manipuladores JS)
  3. *Presentation Delay* (Atraso de renderização/pintura do próximo frame)
- **Log Estruturado no DevTools Console:** Agrupamento colorido com `console.groupCollapsed`, `console.table` com os tempos das 3 fases e objeto `PerformanceEventTiming` nativo para auditoria avançada.

---

### 4. 📊 Exportação de Interações para Excel e Markdown
- **Tabela de Interações no Modal de Core Web Vitals:** Histórico completo de eventos registrados na sessão.
- **Copiar p/ Excel (TSV):** Exporta todas as interações formatadas em TSV para colar diretamente em colunas no Microsoft Excel ou Google Sheets (`Ctrl + V`).
- **Copiar Markdown:** Gera tabela formatada em Markdown pronta para documentações no GitHub ou Notion.
- **Integração no Relatório Geral:** Todas as interações também são incluídas nas exportações completas da página.

---

### 5. 🎯 Seta Manual para Desdobrar & Estabilidade Dimensional Absoluta
- **Seta Manual (`▾` / `▴`):** Desdobramento e recolhimento das métricas estendidas controlado exclusivamente pelo clique manual na seta, eliminando qualquer comportamento instável ou acidental.
- **Fim dos tremores por alteração de métricas:** O HUD agora é atualizado *in-place*, sem destruir o DOM quando valores de TTFB, LCP, CLS, sitemap ou variantes chegam.
- **Largura e altura estritamente estáveis:** Chips com altura fixa (22px), alinhamentos rígidos e números tabulares (`tabular-nums`) com larguras mínimas reservadas, garantindo que atualizações de métricas numéricas não alterem as dimensões da barra nem desloquem elementos.
- **Prevenção total de duplicação:** A segunda barra de aplicativos agora conta com guardas atômicas e slot exclusivo, nunca duplicando sua exibição.

---

### 2. ⚡ Caixa de Seleção de Apps Integrada Diretamente na Barra
- Agora a barra principal conta com o seletor rápido `[⚡ Apps]` posicionado estrategicamente ao lado do slot de novidades do Google.
- Com 1 clique você ativa ou desativa a segunda barra de aplicativos rápidos (GSC, GA4, Semrush, Botify e Screaming Frog CLI) sem precisar abrir modais de configuração.
- **Zero consumo de memória:** os scripts da barra de apps só são carregados se a caixa estiver ativada.

---

### 3. 🔔 Notificações do Google com Dismiss Imediato ao Clicar
- 💣 **Google Algorithm Update:** Ícone de bomba com o 'G' do Google em relevo e pavio aceso para incidentes oficiais em `https://status.search.google.com/incidents.json`.
- ✨ **Google Search Central Blog:** Ícone de barras de ouro reluzentes para novas publicações do feed `https://feeds.feedburner.com/blogspot/amDG`.
- **Desaparecimento ao Clicar:** Ao clicar no ícone, o artigo/incidente abre em nova aba e o botão **desaparece imediatamente** da barra, ficando oculto até que surja uma novidade real nos respectivos feeds.
- **Se não houver novidades, os ícones ficam completamente invisíveis.**
- **GSC Inteligente (Multi-contas sem depender de `/u/<n>/`):** Vinculação em 1 clique por domínio e abertura universal da propriedade e inspeção de URL.
- **GA4:** Vinculação rápida de ID de propriedade.
- **Ahrefs & Semrush:** Abertura direta do Site Explorer e Domain Overview.
- **Botify:** Acesso rápido ao painel.
- 🐸 **Screaming Frog CLI:** Gera o comando de terminal completo da URL atual e download de script `.bat` executável em 1 clique.

---

### 4. 🤖 Verificação de Bloqueio em Robots.txt (RFC 9309 / Googlebot)
- **Análise em Tempo Real:** Faz a requisição e interpreta as diretivas do arquivo `robots.txt` no servidor do domínio atual.
- **Conformidade RFC 9309:** Suporte a agrupamento de User-agents (`Googlebot` com precedência sobre `*`), padrões com curinga `*`, âncoras de fim de linha `$`, e precedência para a regra mais específica (maior comprimento) e desempate para `Allow`.
- **Feedback no HUD:** Chip dedicado `Robots.txt` indicando `✓ OK` ou `✕ Bloq` sem deslocamento visual.
- **Card Completo no Modal:** Detalhes da regra correspondente (ex: `Disallow: /admin/`), motivo do bloqueio/liberação e link direto para o arquivo `robots.txt` original.

---

### 5. 🎯 Navegação Direta para Abas do Modal ao Clicar nos Chips
- **1 Clique Direto no Alvo:** Ao clicar em qualquer métrica ou chip na barra (ex: `HTTP`, `TTFB`, `LCP/CLS`, `Sitemap`, `Robots.txt`, `Headings`, `Schema`, `Assets >L`, `Variantes`), o modal de detalhes se abre **imediatamente na aba correspondente**.
- **Fim da navegação manual:** Elimina cliques redundantes para encontrar onde a métrica auditada está detalhada.

---

### 6. 📑 Headings, Links Semânticos & Sitemaps XML
- **Árvore de Headings (H1 a H6):** Validação estrita de hierarquia e identificação de saltos (ex: H2 ➔ H4 sem passar por H3).
- **Links por Dobras & Altura em Pixels:** Mapeamento automático de links no Menu Topo (<120px), 1ª Dobra (Above-the-fold), Corpo e Rodapé (>85% da página).
- **Presença em Sitemap XML:** Leitura de `robots.txt`, resolução de *Sitemap Index* e verificação se a URL atual está declarada.

---

### 7. 🚀 Resiliência Extrema na Web Moderna (SPAs, Reidratação Tardia & Shadow DOM)
- **SPAs & Soft Navigations:** Suporte nativo e instantâneo a aplicações Next.js (App Router / Pages), Nuxt, Angular e React Router. As transições de rota via `history.pushState`, `replaceState`, `popstate` e Chromium `navigation` API disparam reauditoria instantânea em segundo plano, sem exigir F5 ou recarregamento manual da aba.
- **Reidratação Tardia & Streaming SSR:** `MutationObserver` com *debounce inteligente* (250ms) monitora atualizações tardias em `<title>`, `<meta name="description">`, `<link rel="canonical">`, `<meta name="robots">` e `<script type="application/ld+json">` (ex: React Helmet, Next/Head ou client-side fetching), evitando a leitura de dados estáticos falsos ou incompletos.
- **Piercing de Shadow DOM & Web Components:** Algoritmo de busca profunda (`deepQuerySelectorAll`) que ultrapassa as barreiras de Shadow Roots abertos (Lit, Stencil, Micro-frontends). Identifica cabeçalhos e links encapsulados dentro de web components com indicador visual `[Shadow DOM]`.
- **Auditoria de Iframes no Documento:** Detecção e listagem de iframes embutidos na página, acompanhados de alerta técnico SEO sobre a não-indexação de conteúdos de iframes como pertencentes à URL pai pelo Googlebot.

---

### 8. 🛡️ Blindagem Manifest V3 (Persistência no Service Worker, Zero Leaks & Privilégio Mínimo)
- **Service Worker Efêmero Imune a Perda de Estado:** O background script utiliza `chrome.storage.session` e `chrome.storage.local` com TTL de 5 minutos para caches de `robots.txt` e `sitemaps`, sobrevivendo ao encerramento por inatividade de 30 segundos do Chrome sem abortar tarefas ou perder dados.
- **Prevenção Atômica de Memory Leaks:** Todos os `MutationObserver`, `PerformanceObserver` e intervalos de roteamento possuem encerramento garantido (`disconnect()` e `clearInterval()`), sendo destruídos nos eventos `pagehide`, `beforeunload` e quando o contexto da extensão é invalidado. A injeção é restrita estritamente ao topo (`window.top`), ignorando sub-iframes de anúncios.
- **Aprovação Acelerada na Chrome Web Store (Princípio do Menor Privilégio):** Removidas permissões excessivas e arriscadas como `<all_urls>` ou `webRequest`. A extensão solicita apenas `https://*/*` e `http://*/*` e permissões atômicas (`storage`, `activeTab`, `alarms`), atendendo rigorosamente às diretrizes de submissão do Google.

---

### 📋 Ações em 1 Clique & Exportações

- **Copiar p/ Excel / Google Sheets:** Tabela formatada em TSV + HTML pronta para `Ctrl + V` em planilhas com colunas organizadas (incluindo diagnóstico de redirects, headings e sitemaps).
- **Exportar CSV (BOM UTF-8):** Arquivo `.csv` compatível nativamente com Excel em português.
- **Exportar Markdown (.md):** Relatório completo formatado para Notion ou GitHub.
- **Exportar PDF / Imprimir:** Visualização limpa para geração de PDF com 1 clique.

---

## 🛠️ Como Atualizar ou Instalar

1. Abra o Google Chrome e acesse `chrome://extensions`.
2. Se a extensão já estiver carregada, clique no ícone de **recarregar ↻** no card da extensão **Maciota Technical SEO**.
3. Se for uma nova instalação:
   - Ative o **Modo do desenvolvedor** (canto superior direito).
   - Clique em **Carregar sem compactação** e selecione a pasta:
     ```text
     E:\Clientes\Extensões\SEO Assistant
     ```
   *(Ou execute o arquivo `INSTALAR_EXTENSAO.bat` com duplo clique).*
4. Abra a página de testes [test_demo_page.html](file:///e:/Clientes/Extens%C3%B5es/SEO%20Assistant/test_demo_page.html) para visualizar tudo funcionando!
