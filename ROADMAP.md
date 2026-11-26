# Roadmap de Recursos Futuros — Maciota Technical SEO

Este documento registra as especificações funcionais e técnicas planejadas para as próximas versões da extensão **Maciota Technical SEO**.

---

## 1. Comparação Avançada: HTML Original vs. DOM Renderizado vs. DOM Pós-Interação

- **Visibilidade:** Exclusiva do **Dashboard** (não exibir na barra flutuante HUD para manter leveza e ergonomia).
- **Camadas de Comparação:**
  1. **HTML Original (Server Response):** Conteúdo entregue diretamente pelo servidor antes da execução de scripts.
  2. **DOM Renderizado (Initial JS Hydration):** Conteúdo injetado ou modificado via JavaScript durante o carregamento inicial.
  3. **DOM Pós-Interação:** Conteúdo que somente passa a existir ou ficar visível após interação real do usuário na página (rolagem de tela / *scroll*, cliques em abas/acordeões, *lazy-render*, etc.).
- **Highlight Visual na Página:**
  - Incluir no Dashboard a opção de **destacar (*highlight*)** diretamente sobre a página os blocos de conteúdo injetados via JavaScript e os elementos revelados apenas após interação.

---

## 2. Severidade Agravada para Itens/Problemas Exclusivos de JavaScript

- **Visibilidade:** Exclusiva do **Dashboard**.
- **Regra de Diagnóstico:**
  - Qualquer elemento crítico de SEO (títulos, links internos, textos principais, dados estruturados, canônicas, breadcrumbs) ou problema técnico que exista **somente no DOM renderizado via JavaScript** e **não conste no HTML original** deve receber classificação de **severidade mais grave** (alerta crítico prioritário).
- **Justificativa Técnica (exibida no diagnóstico):**
  - O Googlebot realiza o rastreamento primário em HTML estático, podendo haver um **atraso (delay) de até 4 semanas** até que ocorra a segunda onda de renderização em JavaScript — além de o processamento JS ser cerca de **9 vezes mais custoso** computacionalmente do que a leitura direta de HTML.

---

## 3. Modo de Comparação Competitiva & Histórico Passivo de SERP (Google / Bing)

### 3.1. Comparação Multi-Site (POV do Cliente)
- **Funcionamento:** Uma vez ativado o **Modo de Comparação**, a extensão registra e compara tecnicamente as **categorias de páginas** acessadas em cada website (ex.: home, categoria, produto de um e-commerce do cliente *vs.* concorrentes).
- **Perspectiva:** Toda a matriz comparativa (metatags, estrutura de headings, Core Web Vitals, headers de segurança, dependência JS, links semânticos, schema) deve ser apresentada sob o **POV (Point of View) do site do cliente**, destacando vantagens e lacunas frente aos concorrentes.

### 3.2. Captura Passiva e Histórico de SERPs (Google & Bing)
- **Quando a página acessada for uma SERP do Google ou Bing:**
  - Capturar o texto integral do **AI Overview** (quando exibido).
  - Capturar os resultados listados: **Title**, **Description** e **URL** (tratando/registrando inclusive URLs de redirecionamento ou camuflagem do Google).
- **Histórico Temporal por Termo de Pesquisa:**
  - Armazenar localmente um **histórico cronológico** dos *Titles* e *Descriptions* exibidos ao longo do tempo para cada **termo de pesquisa (query)**, permitindo comparar alterações de snippet, reescritas de título pelo buscador e evolução do *AI Overview*.
- **Política Anti-Scraping (Risco Mínimo de Penalidade):**
  - A captura deve ocorrer **exclusivamente** sobre o DOM da página SERP que o usuário já abriu e está visualizando manualmente no navegador.
  - **Proibido** disparar requisições em background, *crawlers* automáticos ou consultas sequenciais à SERP, garantindo **risco mínimo de bloqueio ou penalidade por scraping**.

---

## 4. Rastreamento de Rota de Rede (Estilo `tracert` do Windows) — *Somente a partir da v5.0+*

- **Horizonte:** Ideia estacionada para o futuro distante (**versão 5.0 em diante**).
- **Objetivo Funcional:**
  - Executar rastreamento automático de rota até o domínio da página acessada, exibindo os saltos (roteadores/hops), IPs/hostnames e tempo de resposta em ms (similar ao `tracert` do Windows 11).
  - **Frequência por Domínio:** Executado automaticamente **1 vez por dia por domínio** por padrão (independentemente de quantas URLs diferentes desse domínio sejam visitadas no dia), com opção nas configurações para escolher **quantas vezes por dia** a varredura pode rodar.
  - **Leveza & Ergonomia:** Execução assíncrona sem impactar a navegação ou a barra flutuante (HUD).
- **Restrição Técnica de Arquitetura (Manifest V3):**
  - Extensões do Chrome não possuem acesso a sockets *raw* (ICMP/UDP com manipulação de TTL). Portanto, na v5.0+ será necessário decidir entre:
    1. **Modo Híbrido (`nativeMessaging` + Host local no Windows)** para executar o `tracert` real do sistema operacional com fallback web; ou
    2. **Modo 100% Navegador** (sem saltos intermediários de roteador, focado em cadeia DNS/CNAME, IP/PoP de CDN e latência por etapa HTTP).
