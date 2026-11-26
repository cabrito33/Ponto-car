# Fase 3 · Administração

A base é o merge da Fase 2 em `77f8917`. O layout raiz mantém fontes e metadados. O grupo `(publico)` contém a navegação comercial. O grupo administrativo `(painel)` acrescenta navegação própria ao dashboard, inventário, criação, edição e atividade. O login fica fora desse grupo. O editor, a paginação e os rótulos comerciais são partilhados entre as páginas administrativas.

| Rota | Operação |
|---|---|
| /admin | Agregação SQL, entradas recentes e histórico |
| /admin/viaturas | Pesquisa, filtros e ordenação em PostgREST, 20 resultados por página |
| /admin/viaturas/nova | Criar rascunho com UUID estável por formulário |
| /admin/viaturas/[id]/editar | Edição, equipamento, estados e pré-visualização dos dados guardados |
| /admin/fotos/[id] | Download autenticado da miniatura existente, com resposta privada sem cache |
| /admin/atividade | Consultar alterações e comparar valores |

## Escrita e autorização

A migration `20261125165448_admin.sql` acrescenta a RPC invoker `save_vehicle`, a agregação `inventory_totals`, a tabela `vehicle_activity` e triggers. A RPC grava viatura e equipamento na mesma transação. Na edição bloqueia a linha e compara o contador monotónico de revisão apresentado com o da linha. A chave primária impede duplicação ao repetir a criação. O slug é criado uma vez. O preço, publicação e restantes alterações da linha ficam documentados pelo trigger também numa escrita direta por PostgREST. Os snapshots contêm apenas colunas da viatura. A alteração de uma associação de equipamento também cria um evento e atualiza a revisão da viatura. O histórico não contém credenciais Auth nem um histórico independente de fotografias.

| Identidade | Catálogo público | Painel e fotografias privadas | Histórico |
|---|---|---|---|
| Visitante, conta comum ou funcionário desativado | Apenas publicações | Acesso recusado | Acesso recusado |
| Administrador ativo | Publicações | Gestão do inventário com RLS | Consulta |
| Operador da base | Acesso operacional | Configuração e atribuição de funções | Administração da base |

As operações usam o cliente da sessão SSR. Cada página de dados, a ação de gravação e a rota de imagens verificam a sessão e o perfil. As Server Actions de Next usam POST e a verificação de origem do framework. O logout usa POST de mesma origem, apaga a sessão no servidor e redireciona para o login com HTTP 303. Os destinos de redirecionamento são internos. O trigger de auditoria tem função privada, search_path fixo e acesso de escrita reservado à base.

A criação começa em rascunho. É possível retirar uma publicação ou arquivá-la. Restaurar exige voltar a rascunho antes de publicar. Os estados comerciais são independentes. Apenas disponível e publicado aparece nas listas públicas. O catálogo consulta a base por pedido. Depois de guardar, o navegador abre a ficha numa nova navegação e recebe a revisão persistida.

## Operação e lançamento

Aplicar a nova migration apenas depois de confirmar o projeto e rever o plano no [guia Supabase](supabase-setup.md). A configuração local usa o limite de login do serviço Auth. No ambiente alojado o operador deve configurar e testar o limite no painel Auth, tendo em conta a origem das chamadas SSR na Vercel. Um limite por IP pode ser partilhado por vários funcionários.

**MFA TOTP é requisito antes do lançamento comercial.** A Fase 3 usa o nível de sessão da Fase 2. Para o lançamento implementar inscrição, desafio, recuperação supervisionada e revogação, e exigir AAL2 na autorização PostgreSQL. Validar também a política de conservação do histórico, que contém identificadores internos de funcionários. [MFA Supabase](https://supabase.com/docs/guides/auth/auth-mfa/totp) · [Limites de Auth](https://supabase.com/docs/guides/auth/rate-limits) · [Segurança no Next.js](https://nextjs.org/docs/15/app/guides/data-security)

## Verificação

O job `verify` instala, verifica tipos, lint, testes unitários, build, smoke e auditorias. O job `database` aplica as migrations em PostgreSQL descartável, compara os tipos gerados e usa Auth e Storage reais. O ensaio Playwright usa uma identidade efémera, verifica o ciclo do anúncio, concorrência, navegação, overflow e consola e produz o artefacto `admin-capturas`. A aplicação mantém as dependências da Fase 2. Playwright 1.65.1 é instalado exclusivamente no runner de testes. A PR regista os resultados e a ligação à execução do commit revisto.

[Manual para o proprietário](manual-administracao.md)

## Resultados observados

Em 25 de novembro de 2026, passaram a instalação determinística, ESLint, geração de rotas, TypeScript, 11 testes unitários, a build em demonstração e dois smoke tests HTTP. As duas auditorias npm reportaram zero vulnerabilidades.

Os jobs verify e database passaram com PostgreSQL, Auth, Storage e Next em modo de produção. Em Chromium, o administrador criou um rascunho, alterou preço, publicou, marcou como vendido, arquivou e restaurou. Uma gravação com revisão antiga falhou. A auditoria registou o preço anterior e o novo e recusou escrita pelo cliente. O logout terminou no login e a rota protegida recusou novo acesso. Foram capturadas quatro páginas em quatro larguras. [Execução verificada](https://github.com/cabrito33/Ponto-car/actions/runs/45660786877)

Capturas desta execução com dados exclusivamente técnicos. [Resumo em desktop](qa-fase-3/1440-resumo.png) · [Inventário em telemóvel](qa-fase-3/390-inventario.png). Os artefactos de cada execução incluem as capturas da respetiva versão.

## Integridade após revisão independente

A migration incremental 20261126093345_integrity.sql substitui o timestamp como token de concorrência por um contador bigint limitado ao intervalo inteiro exato do JavaScript. O trigger controla o valor em cada INSERT/UPDATE, independentemente do valor enviado pelo cliente. Alterações a associações de equipamento incrementam a revisão através dos triggers existentes. Duas gravações RPC concorrentes com a mesma revisão bloqueiam a linha e apenas uma pode ser aceite. updated_at continua a servir para apresentação e ordenação.

O vocabulário de equipamento é imutável, incluindo nomes sem associações, para evitar corridas entre associação e renomeação. Criar um nome corrigido e reassociar cada viatura constitui uma alteração explícita e auditada. Eliminar um equipamento por um administrador ainda é permitido e as associações eliminadas em cascata atualizam as revisões.

A Data API permite INSERT/UPDATE administrativo de viaturas e gestão de associações, sempre com RLS, revisão e auditoria na base. Uma escrita direta não faz por si a comparação otimista da revisão do editor. O editor deve usar save_vehicle para verificar a revisão e gravar viatura e associações atomicamente. Integrações que escrevam diretamente devem assumir essa responsabilidade. DELETE de vehicles é recusado aos clientes, incluindo administradores.

O arquivo continua reversível através do regresso a rascunho. Eliminação definitiva exige operador autorizado, inventário prévio dos objetos, retirada da publicação e remoção controlada pela Storage API. A limpeza de objetos órfãos continua fora desta fase. Apenas o operador da base descartável apaga fixtures dos testes.

A atividade apresenta o nome administrativo atual por consulta protegida. Uma conta sem perfil apresenta “Administrador indisponível” e uma operação sem identidade Auth apresenta “Sistema / operador da base”. Os IDs históricos são preservados. A consulta não devolve email ou outros campos do perfil. Ator e eventos continuam a ser definidos exclusivamente pelos triggers.

## Revalidação de 26 de novembro de 2026

No commit `8c3f355`, a [CI desta revisão](https://github.com/cabrito33/Ponto-car/actions/runs/45793684836) passou com instalação `npm ci`, ESLint, Next typegen, TypeScript, 11 testes unitários, build, 2 smoke HTTP e ambas as auditorias npm sem vulnerabilidades. O job database aplicou todas as migrations numa base descartável, passou o advisor de segurança e confirmou os tipos gerados: 8 testes, incluindo o cenário principal, passaram com PostgreSQL, Auth, Storage, Data API e Playwright administrativo. A Preview Vercel também passou; não foi alterada manualmente.

A nova cobertura usa duas sessões administrativas simultâneas: uma das gravações com a mesma revisão é aceite e a outra falha com conflito. Verifica a invalidação por associação direta de equipamento, a rejeição de renomeação, dois incrementos na mesma transação, a identificação de administrador e operador, a recusa de adulteração do ator e a recusa de DELETE administrativo. O ensaio de navegador repete arquivo/restauro, logout, proteção das rotas, consola, teclado e overflow em 320, 390, 768 e 1440 px, com 16 capturas no artefacto da execução.

Localmente foi reconstruída esta versão em modo demonstração e repetida a suite Chromium pública: 13/13 testes passaram, incluindo navegação, catálogo, seleção/comparação, encomenda e simulador com valores inválidos e limites nas quatro larguras. Não foram detetados erros de consola ou hidratação nestes percursos. Esta verificação não equivale a testes em todos os navegadores, nem valida credenciais ou infraestrutura comerciais. A base comercial não foi modificada.

Conclusão técnica: correções prontas para revisão e merge. O lançamento comercial mantém a obrigação de MFA TOTP/AAL2 e da validação operacional descrita acima.
