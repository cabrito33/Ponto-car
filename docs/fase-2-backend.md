# Fase 2 · Backend Ponto Car

## Decisões de arquitetura

A análise da `main` encontrou leituras diretas dos exemplos na homepage, na pesquisa, na ficha e na seleção. A contagem de disponíveis também era calculada no carregamento de um módulo partilhado com o navegador. Cada página tem agora uma entrada no servidor. A interface `Car` continua a ser o contrato dos componentes visuais e o catálogo de demonstração está isolado em `src/lib/catalog/demo.ts`.

| Área | Implementação |
|---|---|
| Fonte | `CATALOG_MODE` escolhe demo ou Supabase. Configuração ausente no modo Supabase, valor de modo inválido e falhas da Data API apresentam um estado de indisponibilidade |
| Leitura pública | `src/lib/catalog/server.ts` usa um cliente sem sessão, filtro de publicação explícito e relações PostgREST. Cada ficha consulta o slug e até três semelhantes. A metadata reutiliza a consulta da ficha no mesmo pedido |
| Atualização | Leituras Supabase sem cache persistente. A ficha é dinâmica para admitir publicação ou arquivo depois da build. A origem da imagem volta a verificar a associação pública em cada pedido |
| Pesquisa | `src/lib/data.ts` filtra e ordena os dados recebidos, com paginação de 12 viaturas e pesquisa normalizada de modelo/versão. O URL preserva filtros, ordenação e página |
| Seleção | Favoritos e comparação continuam em memória e a seleção individual não é enviada ao stand. A página resolve os IDs contra o catálogo público atual |
| Autenticação | Cliente SSR por pedido, middleware limitado a `/admin`, login/logout por Server Actions e verificação do utilizador e da autorização na base em cada acesso |
| SEO | Demonstração por omissão. Indexação bloqueada nos dois modos. Alterar o URL ou configurar Supabase não autoriza indexação |
| Formulários | Mantêm o encaminhamento manual para WhatsApp. A Fase 2 não persiste pedidos de clientes |

Os tipos em `src/lib/supabase/database.types.ts` foram gerados a partir do PostgreSQL do runner. A CI regenera-os e compara o resultado. O adaptador converte nomes e valores nulos para a interface existente e ordena as imagens com a capa em primeiro lugar. Uma viatura sem foto apresenta a marca gráfica Ponto Car.

A alteração da Data API descrita no changelog do Supabase motivou grants explícitos, além de RLS. O cliente público só aceita publishable keys. A aplicação não recebe credencial com bypass de RLS. A chave administrativa efémera da CLI é usada exclusivamente para criar identidades de teste no runner. [Changelog do Supabase](https://supabase.com/changelog)

## Ficheiros e dependências

| Grupo | Ficheiros principais |
|---|---|
| Dados e configuração | `src/lib/catalog/`, `src/lib/supabase/`, `src/lib/types.ts`, `src/lib/data.ts`, `.env.example` |
| Interface | `app/page.tsx`, `app/HomeContent.tsx`, `app/stock/`, `app/selecionadas/`, `components/cars/`, `app/admin/`, `middleware.ts` |
| Imagens, SEO e políticas | `app/media/`, `next.config.js`, `app/layout.tsx`, `app/fonts/`, `src/lib/seo.ts`, políticas e termos |
| Base e verificação | `supabase/config.jsonc`, `supabase/migrations/`, `tests/`, `.github/workflows/verify.yml`, manifests npm |
| Operação | [Configuração](supabase-setup.md), [modelo e diagrama ER](database-schema.md), [matriz de permissões e Storage](security/rls-policies.md) |

Dependências diretas novas fixadas em `@supabase/ssr@0.12.7`, `@supabase/supabase-js@2.119.2` e `server-only@0.0.1`. A CLI 3.4.0 corre fora das dependências da aplicação. Next 15, React 19, TypeScript e Tailwind mantêm as versões da fase anterior.

## Verificações e limites

As verificações de aplicação e de base correm em jobs independentes. A pilha de teste é descartável, com Auth, PostgreSQL, PostgREST e Storage reais. O ensaio de indisponibilidade interrompe apenas o serviço REST desse runner e repõe-no no fim. Nenhuma verificação usa um projeto Supabase alojado.

A CI revelou uma dependência de rede na compilação de `next/font/google`. Os ficheiros WOFF2 latinos de Outfit e Inter usados pelo design passaram a acompanhar o código, juntamente com as licenças OFL. Os testes HTTP também detetaram o efeito de um limite de streaming no estado 404. O catálogo conserva o indicador de carregamento e as fichas inexistentes mantêm a resposta HTTP adequada.

A homepage e o catálogo carregam a lista pública de disponíveis em lotes de 100 para as contagens, filtros e pesquisa imediata no navegador. A seleção carrega os registos publicados para resolver os favoritos sem transmitir as escolhas. O volume transferido cresce com o inventário. Medir o número de registos e o tamanho das respostas antes da abertura comercial. Para inventários grandes, mover facetas, ordenação e paginação para consultas no servidor.

A exploração comercial exige aprovação e configuração de um projeto dedicado, revisão de conteúdo e privacidade, validação das fotografias e ensaio da Preview com as variáveis definitivas. A gestão visual, a normalização de uploads e a limpeza automática de órfãos ficam para uma fase posterior.

## Resultados obtidos em 24 de novembro de 2026

| Verificação | Resultado |
|---|---|
| Instalação, ESLint, Next typegen e TypeScript | Concluídos em Node 24 |
| Testes unitários | 10 passaram, incluindo a rejeição de credenciais inadequadas antes da compilação |
| Build e smoke HTTP em demonstração, sem Supabase | Build concluída. Duas suites passaram, cobrindo as 12 fichas, links, imagens, 404, metadata e indexação |
| Chromium 159 | 13 testes passaram. Cobertura a 320, 390, 768 e 1440 px, encomenda e simulação, pesquisa e navegação com favoritos/comparação |
| Auditorias npm completas e de produção | Zero vulnerabilidades reportadas nas duas |
| PostgreSQL e Auth | CI aplicou a migration a uma base vazia, gerou os tipos e executou o advisor de segurança sem avisos de nível warn/error |
| API, Storage e build de produção contra o Supabase local do runner | Cinco cenários passaram, incluindo os três perfis, negação de autopromoção, isolamento de rascunhos, imagem retirada após arquivo, login/logout, revogação e indisponibilidade da API |
| Configuração alojada com stock comercial | Pendente da autorização de um ambiente dedicado |

Os checks associados a cada commit na PR registam as repetições posteriores. [Execução de integração](https://github.com/cabrito33/Ponto-car/actions/runs/45471359451)

As capturas de homepage, catálogo, ficha BMW e simulador foram comparadas com as da Fase 1 nos quatro tamanhos. A inspeção do catálogo a 390 e 768 px mostrou o mesmo alinhamento de capa e filtros e diferenças no fundo do cabeçalho. A validação de navegador foi feita em Chromium.

A verificação dos ficheiros versionados procurou padrões de chaves privadas, tokens JWT, chaves secretas Supabase e tokens GitHub. Não encontrou correspondências. A aplicação também rejeita chaves públicas mal configuradas antes de as incorporar na build.
