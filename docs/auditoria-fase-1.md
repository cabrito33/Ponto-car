# Auditoria técnica — fase 1

Repositório: `cabrito33/Ponto-car`. Base: `main` em `1fa6335`. Branch: `codex/fase-1-auditoria`.
Trabalho iniciado em 18-11-2026. A paleta, tipografia, imagens existentes, cartões e estrutura Next.js/React/TypeScript/Tailwind foram preservados. Não foram integrados backend, autenticação ou serviços pagos; não houve alteração de domínio, deploy manual ou merge.

## Problemas corrigidos

| Área | Problema confirmado | Correção |
| --- | --- | --- |
| Contactos | Abrir o WhatsApp substituía o formulário por uma confirmação de encaminhamento/receção sem evidência | Formulário permanece preenchido; explicação prévia, mensagem de estado sem sucesso fictício e link para reabrir a mensagem |
| Retoma/encomenda | A ação parecia enviar um pedido; etiquetas não associadas e limites numéricos ausentes | “Continuar no WhatsApp”, explicação de envio manual, validação nativa e adicional, labels/IDs, autocomplete, limites de comprimento e números |
| Catálogo | Favoritos/comparação sem ação | Contexto React partilhado e página `/selecionadas`, remover/limpar, limite de três, estado `aria-pressed` |
| Disponibilidade | Contagem de 12 incluía uma viatura reservada | 11 disponíveis; lista, homepage, filtros, orçamento, semelhantes e adaptador usam disponíveis; estados reservado/vendido continuam explícitos nas fichas |
| Pesquisa | “C200” não encontrava “Classe C / C 200 d” | Pesquisa em modelo e versão, normalização de espaços/acentos, parâmetros URL como fonte dos filtros, voltar preserva a pesquisa |
| SEO | Base localhost fixa e descrição comercial de dados fictícios | URL configurável, metadata por rota, canonical, OG estático, robots e sitemap; `noindex,nofollow` obrigatório no catálogo demo |
| Contactos institucionais | Email/morada em falta, domingo presumido e “Aberto Agora” fixo | Contactos da fonte oficial, horário a confirmar sem inventar abertura, remoção das coordenadas aproximadas |
| Mapas/privacidade | Dois iframes Google carregados automaticamente e políticas sobre tecnologias inexistentes | Link de pesquisa da morada por iniciativa do visitante, descrição factual dos formulários/URLs/memória/alojamento e revisão jurídica assinalada |
| Financiamento | Capital+juros denominado “Montante total imputado”; entrada podia ultrapassar o valor da viatura | Total explicitamente sem encargos, sem MTIC/TAEG, taxa e prazo hipotéticos, entrada limitada ao valor, proteção contra parâmetros inválidos |
| Acessibilidade/móvel | `main` aninhado, campos sem nome, foco removido, ações pequenas e etiquetas sobrepostas | Um `main`, nomes associados, foco visível, skip link, menu com estado/Escape, controlos de cartão 44 px, tabela deslocável e pesquisa adaptada a móvel |

## Decisões de implementação

- Favoritos e comparação só existem na memória da página. Mantêm-se na navegação interna e são apagados ao recarregar/fechar. A UI explica esta limitação. Sem cookies, `localStorage`, dependências adicionais ou base de dados.
- Os formulários não guardam os dados no site. Ao continuar, estes entram no URL do WhatsApp e podem constar do histórico e ser tratados pelo serviço externo. O envio final é manual; não existe confirmação de entrega. O link alternativo funciona mesmo quando a nova janela é bloqueada, mas essa condição de bloqueio não foi forçada num navegador.
- As 12 fichas existentes permanecem dados de demonstração, sem substituição por inventário da internet. Não foram alterados preços ou características. Imagens e direitos de utilização carecem de validação.
- `NEXT_PUBLIC_SITE_URL` tem prioridade; sem ela usa-se `VERCEL_URL`, depois `VERCEL_PROJECT_PRODUCTION_URL`. Sem configuração de alojamento, localhost é apenas o fallback local. `.env.example` explica a configuração; não foi alterado nenhum ambiente remoto.
- `isDemoCatalog=true` impede indexação mesmo que `SITE_INDEXING_ENABLED=true`. O sitemap não expõe URLs fictícios. O robots permite rastrear para que o motor leia `noindex`, conforme a [documentação da Google](https://developers.google.com/search/docs/crawling-indexing/block-indexing). Não se apresentam dados estruturados de ofertas reais.
- O primeiro gerador dinâmico de Open Graph falhou no Windows (`Invalid URL` em `@vercel/og`). A solução final é um PNG estático gerado com o Sharp existente e o logótipo do repositório; não há dependência desse gerador em runtime.
- O simulador usa amortização de capital e juros, sem comissões, impostos, seguros ou outros encargos. Por isso não calcula MTIC nem TAEG; a distinção foi confrontada com o [Banco de Portugal](https://clientebancario.bportugal.pt/pt-pt/taxas-de-juro-no-credito-aos-consumidores). Não constitui proposta ou aprovação de crédito.

## Validação inicial — antes da revisão da PR

Ambiente: Windows/PowerShell, Node 24.20.0, Next.js 14.2.35; servidor compilado ligado apenas a `127.0.0.1`.

| Verificação | Resultado |
| --- | --- |
| `npm run lint` | Passou, sem warnings ou erros |
| `npx tsc --noEmit` | Passou |
| `npm run build` | Passou após substituir o gerador OG; 29 páginas geradas |
| `npm test` | 7 testes passaram, com `node:test` e TypeScript já instalado |
| `npm run test:smoke` | 2 testes de integração HTTP passaram; 24 rotas HTML, incluindo as 12 fichas, links internos, imagens, noindex, canonical, OG, robots, sitemap e 404 |
| Navegador integrado, 390 px | Formulário de contactos, retoma, encomenda, simulador, homepage, pesquisa e comparação inspecionados; sem overflow horizontal nos pontos medidos |
| Navegador integrado, 320/768/1440 px | Stock em 320, contactos em 768, homepage em 1440 inspecionados; não equivale a testes em dispositivos físicos |
| Consola | Sessão limpa: sem erros/warnings nos fluxos verificados. Uma sessão mantida durante reinícios de build registou falhas de prefetch RSC; não se reproduziram com servidor estável numa nova sessão |
| `npm audit --omit=dev` | **Falhou: 3 dependências afetadas, 1 crítica e 2 altas. Pendência antes de produção** |

Os testes unitários cobrem disponibilidade (incluindo fixture vendida), paginação, pesquisa por versão/acentos, seleção/limite/remoção, amortização e entradas inválidas, codificação do WhatsApp, validação de espaços/telefone e precedência/validação do URL canónico.

No navegador foram executados: obrigatórios vazios; nome só com espaços; telefone inválido; preparação válida de contacto mantendo valores e sem sucesso fictício; ano futuro fora do limite, quilómetros e orçamento negativos; pesquisa `C200`, estado vazio e limpar, ordenação por preço, voltar de uma ficha mantendo filtro; três comparações e bloqueio da quarta, remoção, limpeza, favoritos entre páginas e reset após recarregar; entrada total seguida de redução do valor da viatura; menu móvel abrir/fechar por Escape. Não foi enviada qualquer mensagem final ao stand.

Limites: não foram realizados testes em Safari/iOS, Android físico, leitores de ecrã, auditoria WCAG completa, Lighthouse, entrega de mensagens ou configuração efetiva do alojamento. Os testes HTTP não executam JavaScript; o `h1` de stock dentro de Suspense foi verificado no navegador. Não se declara conformidade jurídica ou prontidão integral para produção.

## Pendências e textos ainda visíveis

1. **Dependências:** as vulnerabilidades da auditoria inicial foram resolvidas na revisão descrita abaixo. As auditorias completas atuais dão zero. Mantêm-se os riscos de ciclo de suporte de Next.js 15 e ESLint 9; não foi testada a exploração dos avisos.
2. **Proprietário:** confirmar telefone, email e morada publicados na [fonte oficial](https://www.pontocar.pt/contactos), consultada em 18-11-2026. Não se confunde morada de contacto com sede. Confirmar entidade, NIF, horários, histórico e redes sociais.
3. **Texto público pendente:** `/sobre-nos` ainda mostra “Histórico institucional e ano de fundação oficial: [A confirmar com o stand]”. Deve ser substituído por informação validada ou removido na revisão editorial. `DevPlaceholderNotice` é apenas de desenvolvimento; os avisos de demonstração são intencionais e também aparecem no build de produção.
4. **Condições comerciais herdadas:** serviços, sobre nós, fichas e rodapé mantêm referências a garantia, prazos de financiamento, avaliação gratuita, revisão/inspeção e acompanhamento que exigem confirmação. A homepage foi revista; a descrição original do exemplo em destaque é agora explicitamente rotulada como demonstração, sem alterar dados do catálogo. Os limites 36/120 também constam da página oficial, mas alcance, elegibilidade, cobertura, custo, disponibilidade e execução devem ser confirmados. Há referências a parceiros de crédito em `/sobre-nos`; exigem validação da identidade/registo e revisão jurídica. Não foram acrescentadas condições comerciais.
5. **Jurídico:** políticas, termos, identificação do responsável, fundamentos legais, prazos, destinatários/transferências, direitos, registos de alojamento, RAL e acesso ao Livro de Reclamações precisam de validação. Os textos atuais descrevem o protótipo, não uma operação comercial aprovada.
6. **Stock/imagens:** integração real, autorização e qualidade das fotografias, equipamento, preços, IVA e garantias são pendências. Ver também `docs/fotos-a-substituir.md` e `docs/credits.md`; as atribuições de licenciamento herdadas não foram revalidadas.
7. **Domínio/indexação:** só depois da aprovação do proprietário e stock real se deve definir o URL final, rever metadata/OG/sitemap e retirar deliberadamente o bloqueio de indexação. Nenhuma migração para `pontocar.pt` foi efetuada.

## Riscos de regressão e roteiro de revisão

- Mudanças de filtros por URL devem ser verificadas com voltar/avançar, links a partir da homepage, limpar, IVA e ordenação; links com parâmetros inválidos não devem apresentar `NaN`.
- Favoritos dependem da navegação interna Next.js; recarregar limpa a seleção por decisão explícita. Confirmar limite de três e scroll horizontal da tabela no telemóvel.
- Formulários devem ser testados com WhatsApp instalado/ausente e bloqueador de popups. Não enviar dados reais de teste ao stand. Confirmar o aviso antes do clique, URL codificado e dados mantidos após o clique.
- Repetir contraste/foco e leitura das etiquetas a 320, 390, 768 e 1440 px, especialmente os botões sobre fotografias e barra móvel fixa.
- No simulador, colocar entrada máxima e reduzir preço; capital nunca deve ficar negativo. Confirmar que nenhum resultado é apresentado como MTIC ou TAEG.
- Executar os comandos do README. Servir o build com `npm run start -- --hostname 127.0.0.1` antes de `npm run test:smoke`.
- Rever `robots.txt`, `sitemap.xml`, canonical e `noindex` no HTML compilado, tanto com variável pública como com fallback Vercel. Testar futura ativação apenas depois de substituir o catálogo fictício.

O inventário completo de ficheiros alterados consta do separador **Files changed** da PR. As áreas principais são `app/`, `components/cars/`, `components/common/`, `components/layout/`, `src/config/site-config.ts`, `src/lib/`, `tests/`, `.env.example`, `public/opengraph.png`, `scripts/generate-og.cjs`, `README.md` e este relatório.

## Revisão da PR #1 — 19-11-2026

### Segurança e compatibilidade

Foram executados `npm audit` e `npm audit --omit=dev` (formato JSON). Os relatórios integrais estão em [security/before-full.json](security/before-full.json), [security/before-production.json](security/before-production.json), [security/after-full.json](security/after-full.json) e [security/after-production.json](security/after-production.json). Contagens referem-se a pacotes afetados, não a CVEs distintos.

| Âmbito | Antes | Depois |
| --- | --- | --- |
| Toda a árvore | 9: 1 crítico, 8 altos | 0; exit 0 |
| Produção | 3: 1 crítico, 2 altos | 0; exit 0 |

Pacotes afetados inicialmente: `next`, `sharp`, `postcss`, `eslint-config-next`, `@next/eslint-plugin-next`, `glob`, `minimatch`, `@typescript-eslint/parser` e `@typescript-eslint/typescript-estree`. A árvore de desenvolvimento propagava avisos de glob/minimatch através dos plugins e parser. PostCSS existia diretamente e dentro de Next.js; atualizar apenas a dependência direta deixaria uma cópia vulnerável. Sharp incluía avisos relativos a bibliotecas nativas libvips/libheif/librsvg. Os JSON anteriores preservam todos os identificadores, intervalos e caminhos transitivos.

Os quatro avisos solicitados foram consultados na GitHub Advisory Database e confrontados com a árvore instalada:

| Aviso oficial | Risco e primeira correção relevante | Resolução |
| --- | --- | --- |
| [GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw) | Possível RCE no processamento de imagens SVG em Linux/glibc; Next 15.5.28 / Sharp 0.35.5 | Next 15.5.29 e Sharp 0.35.5, também na resolução transitiva de Next |
| [GHSA-p293-qw3h-jr36](https://github.com/advisories/GHSA-p293-qw3h-jr36) | RCE em servidores com filesystem Windows; Next 15.5.24 | Next 15.5.29 |
| [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) | Falha de memória em librsvg, possível RCE em certas condições Linux/glibc; Sharp 0.35.5 | Sharp 0.35.5 e respetivos binários distribuídos |
| [GHSA-r28c-9q8g-f849](https://github.com/advisories/GHSA-r28c-9q8g-f849) | Leitura de ficheiros `.map` por path traversal ao processar CSS não confiável; PostCSS 8.5.18 | PostCSS 8.5.33 em toda a árvore, cobrindo também os restantes avisos posteriores |

Não foi usado `npm audit fix --force`, `--legacy-peer-deps` ou supressão de auditorias. Versões explícitas e lockfile atualizado; `npm ci` reinstalou a árvore com sucesso. `npm ls --all` terminou com exit 0, sem peers inválidos. Os avisos de peer durante a primeira substituição de React 18 desapareceram na instalação limpa.

| Dependência | Antes → depois |
| --- | --- |
| Next.js / eslint-config-next | 14.2.35 / 14.2.4 → 15.5.29 / 15.5.29 |
| React / React DOM | 18.3.1 → 19.3.1, versões alinhadas |
| Sharp | 0.33.4 → 0.35.5 |
| PostCSS | 8.4.38 (e 8.4.31 transitivo) → 8.5.33 |
| TypeScript | 5.4.5 → 5.9.3 |
| Tipos React / React DOM | 18.3.3 / 18.3.0 → 19.3.0 / 19.3.0 |
| ESLint | 8.57.0 → 9.39.5, configuração flat e CLI direta |
| Framer Motion / next-themes | 11.2.0 / 0.3.0 → 12.43.0 / 0.4.6, peers React 19 |
| lucide-react | 0.344.0 → 0.511.0, peer React 19 |
| @eslint/eslintrc | 3.3.7 explícito para adaptar a configuração Next 15 a flat config |

Tailwind 3.4.1 e Autoprefixer 10.4.16 foram preservados; ambos resolvem PostCSS 8.5.33. O override `postcss: "$postcss"` é deliberado: Next 15 ainda declara 8.4.31. A compilação CSS e a inspeção do tema foram repetidas. Remover o override só quando a árvore nativa de dependências deixar de instalar versões vulneráveis.

A migração segue o [guia oficial Next 15](https://nextjs.org/docs/app/guides/upgrading/version-15): `params` das fichas e metadata passam a Promise/await, React e tipos são alinhados. Next atualizou o target TypeScript para ES2017 e os tipos de rotas. `next typegen` antecede TypeScript na CI para funcionar num checkout limpo. O runtime suportado pelo projeto é Node 24; a CI fixa 24.20.0.

**Limitações de manutenção:** [Next 15 está em Maintenance LTS até 31-01-2027](https://nextjs.org/support-policy). Foi escolhida a última correção dessa linha para limitar o salto de framework. Preparar Next 16 antes dessa data. [ESLint 9 já está EOL](https://eslint.org/version-support/); não tem vulnerabilidades reportadas nesta árvore, mas não recebe manutenção. A configuração Next 15 declara peers até ESLint 9; não foi forçado ESLint 10 incompatível. Esta dívida de tooling deve acompanhar a migração seguinte. Zero no audit não equivale a ausência de todas as falhas possíveis.

### Interface e CI

- `DemoNotice` permanece apenas no layout global, no final do conteúdo. Retiradas as instâncias da homepage e ficha, incluindo o espaçador `pt-20` extra. O hero identifica o protótipo na etiqueta e no subtítulo; a ficha mantém a etiqueta de demonstração e o preço ilustrativo. O aviso continua em todas as páginas sem deslocar o hero.
- O painel `detailed-filters` existe sempre no DOM e usa `hidden={!detailedOpen}`. `aria-controls` resolve exatamente esse ID e `aria-expanded` usa o mesmo estado. Testados clique, Enter e etiquetas dos 15 controlos do catálogo.
- Homepage: removidas afirmações de stock real/chegadas reais, quilometragem autêntica, garantia incluída, prazo de financiamento garantido e retoma imediata. Faixa animada, indicadores e preços agora contextualizados como demonstração. Fotografias, preços e características do catálogo não foram alterados.
- CI `.github/workflows/verify.yml`: PRs para main, `contents: read`, checkout sem credenciais persistidas, timeout e cancelamento de execução antiga. Actions fixadas por SHA integral, conferidas nas releases oficiais. `npm ci`, lint, typegen/TypeScript, unitários, build, smoke HTTP e duas auditorias. Auditorias executam mesmo após falha anterior, publicam resumo e JSON por 14 dias; qualquer vulnerabilidade ou erro de auditoria falha o job. Não contém tokens ou segredos.
- Smoke HTTP ganhou regressões para exatamente um aviso global por rota e ausência das afirmações inadequadas da homepage. Não foram adicionadas bibliotecas de testes.

### Verificações da revisão

| Verificação | Resultado efetivamente observado |
| --- | --- |
| `npm ci` | Passou; aviso de fim de suporte de ESLint 9 documentado |
| `npm ls --all` | Passou, exit 0 |
| `npm run lint` | Passou, zero warnings/erros |
| `npx next typegen` / `npx tsc --noEmit` | Passaram |
| `npm test` | 7/7 passaram |
| `npm run build` | Passou, 29 páginas geradas |
| `npm run test:smoke` | 2/2 passaram; 24 rotas HTML, links/imagens/SEO/404 e aviso único |
| `npm audit` / `npm audit --omit=dev` | Ambos exit 0, zero vulnerabilidades |
| Workflow local | YAML analisado; permissões e pins SHA verificados |
| GitHub Actions, Ubuntu 24.04 / Node 24.20.0 | [Execução 44589277780](https://github.com/cabrito33/Ponto-car/actions/runs/44589277780) aprovada em 1m10s no commit ca08a04: instalação, ESLint, TypeScript, unitários, build, smoke, auditorias e publicação dos relatórios |
| Integrações automáticas existentes | Vercel: sucesso. Cloudflare Workers: falha “This Worker does not exist on your account”, já presente no commit anterior 9ad8c9c; não resulta da atualização. Não foram alteradas integrações remotas |
| Navegador, desktop 1440 px | Homepage/hero, pesquisa C200, catálogo, filtros expandir/recolher, ficha Mercedes e voltar com filtro, favoritos e comparação até três; quarto bloqueado, remover/limpar |
| Navegador, 390 px | Seleção/tabela, menu abrir/Escape/navegação para contactos, validação de contacto vazio/telefone inválido, preparação de contacto e retoma; estado explica envio manual, sem confirmação fictícia |
| Limites retoma | Ano 2099 e quilómetros -1 rejeitados; valores válidos permitem preparar mensagem |
| Medições móveis | Sem overflow da página nos pontos medidos em seleção, contactos e retoma (scrollWidth 382, viewport 390); tabela tem deslocamento próprio |
| Encomenda/simulador nesta revisão | Encomenda aberta e campos inspecionados. Interação final de encomenda e nova validação visual/funcional do simulador **não concluídas**: automação do navegador interrompida por não conseguir confirmar o URL com segurança |
| Consola nesta revisão | **Não concluída** a recolha final de consola; não se reutiliza como prova atual o resultado da fase inicial |

Capturas de homepage, catálogo, ficha, seleção e contactos foram inspecionadas: tema dark, imagens, tipografia, cartões e alinhamento mantidos nas vistas observadas. Não houve comparação automática de píxeis nem validação visual completa de todas as rotas. Os testes a 320/768 px, Safari, dispositivos físicos e leitores de ecrã não foram repetidos após a migração. Não foi enviada nenhuma mensagem final ao stand.

**Estado de entrega:** correções implementadas e verificações automatizadas locais e na CI aprovadas. **Ainda não se declara a PR pronta para merge**: falta concluir a validação visual/funcional restante e esclarecer/corrigir a integração Cloudflare Workers inexistente (falha anterior à revisão). Essa configuração externa não foi alterada. As pendências comerciais/jurídicas e de stock real acima continuam a impedir uma declaração de prontidão para produção. Não houve merge nem alteração manual da produção.
