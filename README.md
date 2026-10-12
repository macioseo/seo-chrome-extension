# 🎬 Maciota Technical SEO — Instant SEO HUD & Audit Extension

Uma extensão de SEO **absurdamente leve, rápida e intuitiva**, inspirada no formato de **legendas cinematográficas de filmes**.

**Criado por:** [José SEO Ayres](https://www.linkedin.com/in/joseseoayres/?)  
**Versão:** 2.1.0 (Manifest V3)

---

## ✨ Destaques & Funcionalidades

### 1. 🏷️ Identidade & Créditos
- Nome oficial da extensão: **Maciota Technical SEO**.
- Link integrado no popup e no modal para o perfil do LinkedIn de **José SEO Ayres**:  
  👉 [https://www.linkedin.com/in/joseseoayres/?](https://www.linkedin.com/in/joseseoayres/?)

---

### 2. 🚫 Lista de Padrões de Exclusão de URLs
- Configure quais domínios ou padrões de URL **não devem exibir a extensão** (ex: `google.com`, `facebook.com`, `instagram.com`, `linkedin.com`, `twitter.com`, `x.com`).
- Personalize e edite a lista diretamente pelo menu de popup ou na aba de configurações do modal.
- A extensão verifica o host da página e suspende a execução automaticamente se o domínio estiver na lista, garantindo zero interferência visual e zero consumo de CPU nesses sites.

---

### 3. 🔄 Indicador HTTP Avançado & Detecção de Redirecionamentos
- **Indicador Dinâmico na Legenda:**
  - Se a URL acessada sofreu redirecionamento (301, 302, 307 ou 308):
    - O chip exibe em destaque: `[HTTP: 30x ➔ 200 (1x)]` com alerta visual colorido.
  - Se a URL respondeu diretamente sem redirecionamento:
    - O chip exibe: `[HTTP: 200 OK]`.
- **Diagnóstico Completo nos Detalhes:**
  - Quantidade exata de saltos de redirect na navegação (`navEntry.redirectCount`).
  - Tempo em milissegundos gasto na cadeia de redirecionamentos (`redirectDuration`).
  - Orientação técnica de SEO: alerta para atualizar links internos e sitemaps para a URL final 200, evitando consumo desnecessário de crawl budget e latência de TTFB.

---

### 4. 🔔 Notificações Inteligentes do Google (Aparecem Somente Quando Há Novidade!)
- 💣 **Google Algorithm Update:** Ícone de bomba com o 'G' do Google em relevo e pavio aceso com animação pulsante para atualizações do `https://status.search.google.com/incidents.json`.
- ✨ **Google Search Central Blog:** Ícone de barras de ouro reluzentes para novas publicações do feed `https://feeds.feedburner.com/blogspot/amDG`.
- **Se não houver novidades, os ícones ficam completamente ocultos.**

---

### 5. ⚡ Segunda Barra Opcional de Aplicativos (Carregamento Sob Demanda)
- **Zero consumo de memória se desativada:** Módulo `modules/apps-bar.js` carregado apenas quando a caixa de seleção for ativada.
- **GSC Inteligente (Multi-contas sem depender de `/u/<n>/`):** Vinculação em 1 clique por domínio e abertura universal da propriedade e inspeção de URL.
- **GA4:** Vinculação rápida de ID de propriedade.
- **Ahrefs & Semrush:** Abertura direta do Site Explorer e Domain Overview.
- **Botify:** Acesso rápido ao painel.
- 🐸 **Screaming Frog CLI:** Gera o comando de terminal completo da URL atual e download de script `.bat` executável em 1 clique.

---

### 6. 📑 Headings, Links Semânticos & Sitemaps XML
- **Árvore de Headings (H1 a H6):** Validação estrita de hierarquia e identificação de saltos (ex: H2 ➔ H4 sem passar por H3).
- **Links por Dobras & Altura em Pixels:** Mapeamento automático de links no Menu Topo (<120px), 1ª Dobra (Above-the-fold), Corpo e Rodapé (>85% da página).
- **Presença em Sitemap XML:** Leitura de `robots.txt`, resolução de *Sitemap Index* e verificação se a URL atual está declarada.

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
