# 🎬 Maciota Technical SEO — Instant SEO HUD & Audit Extension

Uma extensão de SEO **absurdamente leve, rápida e intuitiva**, inspirada no formato de **legendas cinematográficas de filmes**.

**Criado por:** [José SEO Ayres](https://www.linkedin.com/in/joseseoayres/)  
**Versão:** 2.2.0 (Manifest V3)

---

## ✨ Destaques & Funcionalidades (v2.2)

### 1. 🎯 Seta Manual para Desdobrar & Estabilidade Dimensional Absoluta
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
