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

## Validação executada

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

1. **Dependências antes de produção:** o audit sinaliza Next.js 14.2.35 (crítico), PostCSS (alto) e Sharp 0.33.4 (alto). A correção recomendada pelo npm envolve atualização principal de Next.js e de Sharp; não foi feito `audit fix --force`. É necessário planear a atualização com testes de compatibilidade. Referências: [Next.js/Windows](https://github.com/advisories/GHSA-p293-qw3h-jr36), [Next.js/imagens](https://github.com/advisories/GHSA-2464-fhr4-w9xw), [PostCSS](https://github.com/advisories/GHSA-r28c-9q8g-f849), [Sharp](https://github.com/advisories/GHSA-wq5f-xc86-pv6w). Não foi testada a exploração desses avisos.
2. **Proprietário:** confirmar telefone, email e morada publicados na [fonte oficial](https://www.pontocar.pt/contactos), consultada em 18-11-2026. Não se confunde morada de contacto com sede. Confirmar entidade, NIF, horários, histórico e redes sociais.
3. **Texto público pendente:** `/sobre-nos` ainda mostra “Histórico institucional e ano de fundação oficial: [A confirmar com o stand]”. Deve ser substituído por informação validada ou removido na revisão editorial. `DevPlaceholderNotice` é apenas de desenvolvimento; os avisos de demonstração são intencionais e também aparecem no build de produção.
4. **Condições comerciais herdadas:** homepage, serviços, sobre nós e rodapé mantêm referências como “garantia até 36 meses”, “até 120 meses”, “retoma na hora”, avaliação gratuita, revisão/inspeção e acompanhamento. Os limites 36/120 também constam da página oficial, mas alcance, elegibilidade, cobertura, custo, disponibilidade e execução devem ser confirmados. Há ainda referências a parceiros de crédito em `/sobre-nos`; exigem validação da identidade/registo e revisão jurídica. Não foram acrescentadas condições comerciais.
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
