# Ponto Car · Fase 5A · Desenho técnico do CRM

Estado: proposta para aprovação humana. Base inspecionada: `ca7ee712ca9ccb8ff3629d18c9379b3565041af4`. Âmbito: captação, triagem e acompanhamento comercial. Faturação, pagamentos, concessão de crédito e aprovação automática de financiamento ficam fora desta fase.

## Arquitetura proposta

| Opção | Avaliação |
| --- | --- |
| Next.js e Supabase existentes, com entrada pública isolada e triagem | Recomendada. Reutiliza sessões, PostgreSQL, catálogo e painel. A triagem permite confirmar a identidade antes de associar dados enviados por terceiros. |
| Inserção direta por RPC concedida a `anon` | Menos credenciais operacionais. Expõe uma segunda via de entrada que teria de aplicar, por si própria, todos os controlos de abuso e validação. |
| CRM externo | Pode reduzir o trabalho de interface. Acrescenta sincronização, custos e outro subcontratante para dados pessoais. |

- Reutilizar `sessionClient()` em `src/lib/supabase/admin.ts`, o shell e os padrões de lista, paginação e estados do painel. Criar uma zona CRM com guarda própria e shell partilhado, fora do layout que chama `requireAdmin()`. O acesso de catálogo continua a depender de `is_catalog_admin` e as duas autorizações são independentes.
- Usar Server Components para leituras, ações de servidor para alterações internas e um Route Handler Node.js para receção pública. Validar autorização em cada operação. Respostas com dados privados usam `no-store`, sem pré-geração, telemetria de conteúdo ou pesquisa com email/telefone no URL.
- Reutilizar padrões visuais das páginas públicas e validação de conveniência de `src/lib/contact.ts`. Nos fluxos atuais, preparar um texto para WhatsApp não confirma o envio da mensagem. Preservar os canais existentes como ações independentes. Registar telefonemas, visitas, email e WhatsApp manualmente após o contacto real.
- Ligar ao catálogo por `public.vehicles.id` (UUID). O inventário continua a decidir publicação e disponibilidade. Na submissão, aceitar pedidos de informação apenas para viaturas publicadas e test-drives apenas para publicadas e disponíveis. Na confirmação comercial voltar a verificar disponibilidade. Uma alteração posterior ao inventário mantém o histórico e assinala a indisponibilidade no CRM. Concluir uma oportunidade não altera o inventário.
- Ativar a escrita pública apenas em `CATALOG_MODE=supabase` e com flag explícita em ambiente autorizado. Em demonstração, manter o catálogo e os fluxos públicos atuais. Qualquer demonstração do CRM usa apenas exemplos fictícios identificados e sem ligação à base ou envio de notificações.

## Modelo relacional

Nomes propostos. Identificadores de negócio UUID, datas `timestamptz` em UTC e colunas obrigatórias por omissão salvo indicação. Tabelas operacionais `crm_*` em `public` com grants explícitos e RLS. Membros e controlos técnicos em `private`. Referências operacionais à equipa usam `staff_profiles.id` e podem ficar nulas na eliminação da conta. O procedimento de saída desativa o perfil e reatribui o trabalho antes de eliminar a conta.

| Tabela | Campos, chaves e regras |
| --- | --- |
| `private.crm_members` | `staff_id` PK/FK para `staff_profiles` com cascade, `role` em `sales, manager`. O perfil tem de estar ativo. Provisionamento por operação administrativa controlada. |
| `crm_contacts` | `id` PK, `name` (1–120), `created_at`, `updated_at`, `revision`. Um contacto pode ter várias oportunidades. Criar o contacto e pelo menos um canal na mesma transação. |
| `crm_contact_points` | `id` PK, `contact_id` FK cascade, `kind` em `email, phone`, `normalized_value` até 254 caracteres, `created_at`. UNIQUE `(contact_id, kind, normalized_value)`. Índice não único `(kind, normalized_value)` para detetar canais partilhados e candidatos. Preservar pelo menos um canal nas edições normais. |
| `crm_opportunities` | `id` PK, `contact_id` FK cascade, `vehicle_id` FK opcional com `SET NULL`, `vehicle_label` opcional (marca/modelo/ano no momento da associação), `owner_id` FK opcional, `origin` em `site, whatsapp, phone, email, walk_in, referral, other`, `stage`, `created_at`, `updated_at`, `first_contacted_at`, `closed_at`, `loss_reason` e `revision`. Os três campos de datas/motivo após `updated_at` são opcionais. Fecho obrigatório nas etapas terminais, motivo codificado obrigatório apenas em `lost`. Uma oportunidade representa uma intenção comercial e tem no máximo uma viatura de interesse atual. |
| `crm_requests` | `id` PK, `kind` em `general, vehicle_info, trade_in, test_drive`, `origin` com o vocabulário de oportunidades, `entry_point` em lista controlada (ex. página de contactos ou ficha), `received_at`, `status` em `pending, accepted, rejected`, `reviewed_at` e `reviewed_by` opcionais, `opportunity_id` FK opcional com cascade, `vehicle_id` FK opcional com `SET NULL`, `vehicle_label` opcional. Para pendentes, `submitted_name`, `submitted_email`, `submitted_phone` (nome e pelo menos um canal) e `message` opcional até 2 000 caracteres. Pedidos aceites exigem oportunidade e dados de revisão. Na resolução, retirar nome/canais da entrada e copiar a mensagem útil para a interação, limpando a cópia da entrada. Pedidos rejeitados ficam sem conteúdo pessoal e sem oportunidade. Exigir viatura na criação de `vehicle_info` e `test_drive` e conservar o rótulo se o catálogo a eliminar. |
| `crm_trade_ins` | `request_id` PK/FK cascade, `make`, `model` (1–80 cada), `year` inteiro entre 1886 e o ano corrente mais um à entrada, `mileage_km` inteiro entre 0 e 2 milhões. Só para `trade_in`. Eliminar na rejeição. A viatura de retoma pertence ao cliente e não entra no inventário através deste fluxo. |
| `crm_test_drives` | `request_id` PK/FK cascade, `preferred_from`, `preferred_until` opcionais em par e ordenados, `scheduled_at` opcional, `status` em `requested, confirmed, completed, cancelled`, `revision`. Só para `test_drive`. A hora é obrigatória na confirmação e realização. Eliminar na rejeição. Representa um pedido sujeito a confirmação humana, sem reserva automática. |
| `crm_interactions` | `id` PK, `opportunity_id` FK cascade, `request_id` FK opcional com `SET NULL`, `actor_id` FK opcional, `kind` em `incoming_request, call, email, whatsapp, visit, note`, `direction` em `inbound, outbound, internal`, `outcome` opcional em `reached, attempted` para ações de contacto, `body` opcional até 2 000 caracteres (obrigatório para notas), `occurred_at`, `created_at`. Uma interação inicial por pedido aceite (índice único parcial em `request_id` para `incoming_request`). |
| `crm_tasks` | `id` PK, `opportunity_id` FK cascade, `assignee_id` FK, `kind` em `follow_up, review_trade_in, schedule_test_drive, other`, `title` até 120, `due_at`, `status` em `open, done, cancelled`, `resolved_at` opcional e obrigatório nos estados finais, `created_at`, `revision`. Se a conta atribuída for eliminada, aceitar responsável nulo e sinalizar tarefas abertas por reatribuir. |
| `crm_events` | `id` PK, `opportunity_id` FK opcional com cascade, `actor_id` FK opcional, `action` codificada, `from_stage` e `to_stage` opcionais, `occurred_at`, `operation_id` UUID de correlação. Sem nomes, conteúdos ou cópia integral de linhas. Eventos sem oportunidade para operações de privacidade guardam apenas ação, data, operador e referência opaca do processo. |
| `private.crm_rate_windows`, `private.crm_submissions` | Contadores com PK `(scope, key_hmac, window_start)`, `count` e `expires_at`. Recibos de idempotência com PK `key_hmac`, `payload_hmac`, `created_at`, `expires_at` e FK opcional ao pedido com cascade. Índice em `(payload_hmac, created_at)` e em `expires_at` nas duas tabelas. Sem corpo ou endereço IP bruto. |
| `private.crm_privacy_holds` | `contact_id` PK/FK cascade, `case_ref` opaca, `reason_code`, `review_at`, `created_at`, `actor_id` FK opcional. Aplicar também a pedidos ainda pendentes que o gestor identifique no processo, com associação restrita ao pedido em tabela homóloga. A data sinaliza revisão e nunca levanta o bloqueio por si só. |

Cada pedido aceite liga a uma oportunidade e, por esta, ao contacto. A oportunidade pode reunir vários pedidos do mesmo contexto e tem interações e tarefas próprias. Um pedido pendente ainda não tem contacto. As constraints locais cobrem limites, enums, nulabilidade condicional e ordem de datas. As escritas controladas asseguram invariantes entre tabelas, incluindo a associação dos detalhes ao tipo de pedido e a coerência entre pedido e oportunidade referenciados por uma interação.

Indexar FKs usadas em joins/eliminação e caminhos de lista `(created_at DESC, id DESC)`, `(stage, created_at DESC, id DESC)`, `(owner_id, stage, created_at DESC, id DESC)`, origem e viatura, triagem por `(status, received_at, id)`, interações por oportunidade e data e tarefas abertas por responsável e prazo. Adicionar índices de texto só com evidência de necessidade.

## Fluxo comercial e integridade

1. **Entrada.** Pedidos de contacto geral, informação, retoma e test-drive entram em triagem. Um comercial também pode criar um potencial cliente e a primeira oportunidade manualmente. A origem da oportunidade é a do primeiro pedido aceite ou a declarada no registo manual. Cada pedido conserva a sua própria origem. Um clique para WhatsApp não conta como pedido recebido.
2. **Triagem.** Comparar canais e contexto, confirmar identidade quando necessário e criar ou escolher contacto e oportunidade. Promover o pedido, registar a interação e criar uma tarefa inicial de seguimento numa só transação. Retoma segue para avaliação humana. Test-drive segue para proposta de horário e confirmação manual. O horário pedido não constitui reserva.
3. **Pipeline.** `new → contacted → negotiating → proposal → won` corresponde a novo, contactado, em negociação, proposta apresentada e concluído. Permitir `contacted → proposal` para proposta direta, `proposal → negotiating` para rever condições e passagem de qualquer etapa aberta para `lost` (perdido), com motivo obrigatório. O estado `contacted` requer interação de contacto efetivo. Tentativas sem resposta ficam no histórico. Concluir exige confirmação comercial da venda. Fechos são terminais e cancelam tarefas abertas na mesma transação. Um novo interesse abre outra oportunidade.
4. **Concorrência.** Seguir o padrão de revisão monotónica usado no inventário. Validar `expected_revision` sob bloqueio da linha nas entidades editáveis. Devolver conflito recuperável e pedir atualização antes de repetir. Na triagem, bloquear o pedido antes de o resolver e devolver o resultado autorizado de uma repetição da mesma operação. Usar restrições e ordem consistente de bloqueios nas operações que tocam várias entidades, incluindo retenção e deduplicação.
5. **Auditoria.** Registar criação, associação, atribuição, mudanças de etapa, resolução de tarefa e operações sensíveis com ator vindo de `auth.uid()`, hora do servidor e detalhe estruturado mínimo. Eventos e histórico comercial são acrescentados pela operação que os origina, com exceções restritas para retificação e eliminação. Reutilizar o padrão de `vehicle_activity` e revisão, com histórico CRM separado.

### Duplicados

Normalizar espaços e domínio do email, sem retirar pontos ou etiquetas `+`. Usar comparação sem distinção de maiúsculas como sugestão, preservando a parte local para entrega. Validar telefone para E.164 com país explícito ou Portugal como predefinição visível. Procurar candidatos por canal normalizado e usar nome apenas como apoio. Um telefone partilhado ou dois canais que apontem para pessoas diferentes exigem confirmação manual. Serializar pesquisa e criação nas mutações internas por locks transacionais sobre os canais normalizados, em ordem estável. Uma exceção por canal partilhado exige decisão explícita registada. Sugerir reaproveitar oportunidade aberta para a mesma intenção e viatura, permitindo contactos repetidos legítimos. Fusão de contactos é operação de gestor, transacional, com confirmação e preservação do histórico.

O formulário gera uma chave aleatória por envio e reutiliza-a numa repetição de rede. A comparação do HMAC do payload normalizado distingue repetição de reutilização indevida da chave. Suprimir reenvios idênticos com chaves novas durante 10 minutos por impressão HMAC do conteúdo normalizado, incluindo tipo e viatura, com lock transacional por impressão e consulta ao recibo anterior. Retomar a análise de duplicados comerciais na triagem, sem fusão automática a partir de dados enviados ao site.

## Permissões, RLS e MFA

A equipa é partilhada num único stand. O responsável atribuído organiza trabalho, enquanto a visibilidade comercial é comum entre membros ativos. Aprovar esta regra antes de implementar. Um administrador de inventário só recebe acesso ao CRM se for inscrito no CRM. Um comercial sem acesso ao inventário vê os dados de catálogo publicados e o rótulo conservado na sua oportunidade.

| Operação | Visitante / sem função CRM / AAL1 | Comercial AAL2 | Gestor AAL2 | Identidade de receção |
| --- | --- | --- | --- | --- |
| Enviar formulário público pelo Next.js | Sim | Sim | Sim | Apenas execução da função de receção |
| Consultar pedidos, contactos, oportunidades, interações, tarefas e indicadores | — | Equipa CRM | Equipa CRM | — |
| Criar, triar, editar, atribuir, registar interações e avançar pipeline | — | Funções comerciais | Funções comerciais | — |
| Consultar eventos de auditoria, fundir contactos, exportar um titular, eliminar ou gerir retenção | — | — | Funções específicas com motivo | — |
| Gerir membros CRM | — | — | Pedido ao operador autorizado | — |

- Revogar grants automáticos de tabelas e EXECUTE de funções de `PUBLIC`, `anon` e `authenticated` e conceder explicitamente o necessário. Nas leituras, políticas `TO authenticated` ligam `auth.uid()` a perfil ativo, membership CRM e `auth.jwt()->>'aal' = 'aal2'`. Excluir a identidade técnica de fotografias. Eventos reservados a gestores. Sem DML direto para clientes. Métricas usam consultas parametrizadas sob RLS ou RPC invoker.
- As mutações usam funções próprias, com wrappers invoker quando necessário para Data API e implementação em `private`, com `SECURITY DEFINER` apenas para obter os privilégios daquela operação. Proprietários de funções sem login, distintos dos donos das tabelas e sem BYPASSRLS. Conceder grants por operação (incluindo colunas e políticas RLS `USING`/`WITH CHECK` para os papéis internos). Cada função volta a validar AAL2, membro ativo, função comercial e invariantes. Fixar `search_path = ''`, qualificar objetos e parametrizar argumentos. Helpers de membership só avaliam a própria sessão. Proteger também os caminhos diretos à Data API.
- TOTP/AAL2 é condição de lançamento comercial para acessos internos que tratem dados, com inscrição, desafio, recuperação supervisionada, desativação e revogação. Validar AAL2 tanto no servidor Next.js como no PostgreSQL. Cobrir também o painel preexistente no passo de lançamento, depois de testar recuperação e distinguir as identidades técnicas com permissões próprias. [RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security) · [MFA TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp)

## Entrada pública e prevenção de abuso

A [Fase 5D.1](fase-5-crm-entrada-publica.md) documenta o contrato do endpoint, os limites implementados e a configuração da ligação PostgreSQL.

O navegador faz POST para o Next.js. O servidor usa uma credencial PostgreSQL dedicada, só no runtime Node.js, sem `service_role` nem a conta `postgres`. A role de login tem apenas CONNECT, USAGE no schema privado necessário e EXECUTE da função de receção, sem pertença a papéis mais privilegiados. Rever grants herdados de `PUBLIC` sobre funções e schemas existentes e provar que a conta não acede a dados nem a outras funções de negócio. A função privada tem proprietário sem login e privilégios mínimos para validar o alvo publicado, operar contadores/recibos e inserir o pedido e os detalhes da triagem. A operação devolve apenas um resultado técnico. Confirmar no ambiente descartável o suporte do pooler ao login dedicado, TLS com verificação e limites de ligação. Usar pool em modo transação sem prepared statements e validar a concorrência real. Se o isolamento ou o acesso não puder ser demonstrado, manter o formulário de gravação desativado e rever a arquitetura. [Ligações PostgreSQL no Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)

- Limite de 8 KiB efetivos antes de interpretar o corpo, tipo de conteúdo esperado, validação por tipo de pedido e rejeição de campos extra. Validar nomes, email/telefone, UUID, limites de texto, ano, quilometragem e janela futura em Europe/Lisbon. Validar a viatura na transação por bloqueio compatível com a alteração do estado. Usar texto simples, sem anexos ou HTML. Aceitar apenas origens do site previstas para pedidos de navegador, sem confiar em Origin como identificação.
- Começar com 5 pedidos por 10 minutos e 20 por dia por IP de origem confirmado pela plataforma, 3 por hora por canal normalizado e um teto global inicial de 120 por minuto. Aplicar contadores atómicos partilhados por todas as instâncias antes da gravação, com janela e `Retry-After` quando aplicável. As decisões de bloqueio retornam um resultado controlado sem reverter os contadores. A falha do limitador devolve indisponibilidade e oferece o canal manual existente. Percorrer cenários de NAT e IPv6 e ajustar limiares com métricas agregadas. Para limites por canal, usar a mesma resposta genérica dos pedidos aceites, sem prometer seguimento individual, e incluir sempre um canal alternativo. O servidor contabiliza a decisão sem gravar o pedido silenciado.
- Usar honeypot acessível e sinais agregados antes de considerar um desafio com fornecedor externo. Separar chaves HMAC por finalidade, retirar IP bruto e payload dos registos e impedir que erros SQL, identificadores ou correspondências saiam no corpo da resposta. A resposta pública indica receção, nunca marcação confirmada. Erros de validação devolvem mensagens por campo sem ecoar valores. Tratar timeouts e repetições sem duplicar pedidos.
- Usar prazos curtos de execução, consultas parametrizadas e manutenção com eliminação de contadores/recibos. Rever explicitamente caminhos REST/GraphQL, wrappers antigos, papel da receção, privilégios por omissão e caches privadas.

## Pesquisa, indicadores e notificações

Na lista interna, permitir pesquisa por nome, email/telefone normalizados e rótulo da viatura, com filtros por fase, origem, responsável, viatura, intervalo e tarefas vencidas. Usar 25 linhas por omissão, máximo 100 e cursor opaco com `created_at, id` para ordenar de forma determinística. A triagem usa `received_at, id`. Tratar carregamento, vazio, erro, permissões e conflito. Guardar os filtros não pessoais no URL, mantendo termos pessoais em memória e usando pedido autenticado sem cache.

Calcular no PostgreSQL sobre o universo visível ao papel. Apresentar período, origem e definição, com fronteiras de data em Europe/Lisbon e sem dados simulados em produção.

| Indicador | Definição |
| --- | --- |
| Pedidos recebidos e fila | Contagem de pedidos recebidos no período, excluindo os rejeitados da contagem comercial. Mostrar rejeições e pendências separadamente por estado atual. |
| Pipeline e fechos | Distribuição atual das oportunidades criadas no intervalo. Fechos ganhos e perdidos no intervalo por `closed_at`, com taxa de ganho igual a ganhos / (ganhos + perdidos). Exibir «sem dados» se o denominador for zero. |
| Tempo de resposta a pedidos | Para os pedidos comerciais recebidos no período (pendentes ou aceites), medir desde `received_at` até à primeira interação de saída com contacto efetivo na oportunidade, ocorrida após a receção. Inclui espera em triagem. Uma interação pode responder a vários pedidos da mesma oportunidade. Mostrar mediana dos respondidos e cobertura (respondidos / pedidos comerciais do período), com pendentes no denominador. |
| Seguimento | Tarefas abertas vencidas à hora da consulta e test-drives confirmados ou realizados por data agendada, com o estado indicado. |

O painel com fila, prazos e responsável basta para o arranque se o stand validar a rotina de consulta. O email é opcional se houver pedidos sem resposta dentro do prazo acordado. Começar por um resumo interno em horário útil, via infraestrutura de envio já aprovada pelo stand, com contagens e ligação autenticada ao painel, sem dados de clientes. Se ativado, usar um registo de envios com chave única por destinatário e janela, tentativas limitadas, sem duplicar pedidos nem bloquear a receção. Confirmar entregabilidade, custos, prazos e subcontratante antes de configurar. O lançamento base não depende de um fornecedor de email.

## Proteção de dados e riscos

Recolher nome de contacto, um canal utilizável e detalhe indispensável ao pedido. Retoma usa marca, modelo, ano e quilometragem. Test-drive usa apenas preferências de horário. Não pedir NIF, morada, documentos, matrícula, VIN ou dados financeiros. Informar junto aos campos livres que não devem conter dados sensíveis. Evitar perfis de marketing, rastreio de cliques e exportações em massa.

Responsável comercial e responsável pelo tratamento devem validar finalidade, identidade e contacto de privacidade, fundamento por fluxo, fornecedores, localização, acesso, prazos e texto público. Para diligências solicitadas pelo titular, avaliar art. 6.º, n.º 1, al. b) quando aplicável. Para seguimento ou proteção contra abuso sob interesse legítimo, avaliar necessidade e ponderação antes de o adotar. O aviso informa os titulares sobre finalidades, conservação, destinatários e direitos. Nenhuma lista de marketing resulta desta recolha. [RGPD, arts. 5.º, 6.º, 12.º–22.º, 25.º, 28.º e 32.º](https://eur-lex.europa.eu/eli/reg/2016/679/oj)

| Risco | Medida proposta |
| --- | --- |
| Leitura cruzada, escalada e conta comprometida | Membership ativa, AAL2, RLS e teste de todos os caminhos, autorização por operação e revogação na saída da equipa. |
| Registo errado, spam ou pedidos a viatura indisponível | Triagem humana, limites distribuídos, idempotência e verificação de estado na entrada e confirmação. |
| Perda de histórico ou decisões concorrentes | Revisão otimista, bloqueios, constraints e auditoria mínima na transação que aplica a decisão. |
| Dados em cópias técnicas ou esquecidos | Exclusão de payload dos logs, retenção por classe, expurgo verificado e plano de restauração que reaplique eliminações antes de reabrir acessos. |

Proposta de retenção para aprovação: contadores e recibos até 48 horas, triagem não resolvida até 30 dias com revisão prévia, rejeições sem conteúdo até 30 dias, oportunidades encerradas até 12 meses após fecho e oportunidades abertas revistas após 6 meses sem atividade. Eliminar os contactos sem oportunidades no mesmo expurgo, salvo bloqueio vigente. Conservar eventos administrativos mínimos até 12 meses, sujeitos ao fim da associação pessoal quando a oportunidade é eliminada. Definir o prazo efetivo de backups com o fornecedor. Executar expurgo periódico por operação restrita a gestor com pré-visualização de contagens, ou automatizar depois com identidade de manutenção própria. Eliminar mensagens, tarefas e detalhes por cascata, pedidos pendentes relacionados só após confirmação de identidade e recibos associados. Recalcular indicadores após expurgo e apresentar o horizonte de dados retidos.

Para direitos dos titulares, usar canal oficial, confirmar identidade de forma proporcional, localizar canais alternativos e pedidos pendentes, registar data/prazo e responsável, exportar apenas os dados pertinentes após revisão de terceiros, corrigir, restringir ou eliminar conforme aplicável. A restrição exclui o processo das leituras, indicadores e mutações comerciais normais, incluindo tarefas, deduplicação operacional e expurgo. O gestor acede por operação de privacidade auditada. Verificar o bloqueio também nas relações filhas e na triagem de novos pedidos com correspondência exata ao registo restrito, para encaminhar a exceção ao gestor sem expor o motivo. Tratar backups como de acesso limitado, com expiração e reaplicação de eliminações a partir de um registo de recuperação protegido com identificadores mínimos.

A [Fase 5E.1](fase-5-crm-privacidade.md) documenta as políticas de isolamento, a triagem reservada e os critérios de atribuição de responsáveis.

## Decisões que exigem aprovação

1. Adotar a entrada isolada com login dedicado e a equipa CRM com visibilidade partilhada. Nomear quem tria, quem gere acessos e quem cobre ausências.
2. Confirmar transições, significado de concluído, prazo de resposta, disponibilidade requerida para test-drive e tratamento operacional de conflitos de agenda. Definir responsáveis pelos indicadores.
3. Aprovar finalidade e fundamentos, aviso, prazos, direitos, gestão de backups e procedimento de eliminação com o responsável pelo tratamento. Validar também fornecedores e recuperação de acesso com TOTP.
4. Aprovar limiares iniciais e canais alternativos. Iniciar sem email automático. Decidir posteriormente se a rotina precisa de um resumo e qual o canal aprovado.

## Implementação após aprovação

| Etapa | Responsável proposto | Entrega e dependências |
| --- | --- | --- |
| 1 | Codex | Migrations de modelo, grants, RLS, autorizações e contrato tipado de leituras/mutações, com testes locais de fronteiras. Em paralelo com 2 e 3 sobre contratos acordados. |
| 2 | Antigravity | Formulários públicos, integração visual de ficha e contactos e estados de submissão. Usar adaptador fictício até 4. |
| 3 | Antigravity | Ecrãs CRM e componentes partilhados do painel, listas e detalhe, fila, tarefas e indicadores. Usar fixtures sintéticos e adaptador fictício até 5. Manter as alterações de UI do painel neste pacote para evitar conflitos. |
| 4 | Codex | Receção privada, validação, limitação, idempotência e expiração local. Depende de 1. Integrar com 2 após testes do contrato, com ativação desligada por omissão. |
| 5 | Codex | Operações de triagem, pipeline, tarefas, deduplicação, privacidade e consultas de indicadores. Incrementos pequenos. Depende de 1. Integrar com 3 por operação validada. |
| 6 | Codex e Antigravity | Codex valida integração de Auth/TOTP, RLS, concorrência, retenção e regressões. Antigravity valida experiência com Playwright e teclado em desktop, tablet e móvel. Depende de 2–5. Demonstração e ambiente descartável precedem a revisão de lançamento. |

Separar alterações por ficheiro e contrato. Codex é responsável pelas migrations, serviços e autenticação. Antigravity é responsável pela interface e testes de navegador. Combinar alterações ao shell ou aos contratos antes da integração.

## Estratégia de testes e critérios de aceitação

Verificação futura em base descartável, com dados e perfis sintéticos. Testes unitários para normalização, validação, calendário, pipeline e fórmulas. Testes PostgreSQL e Data API para constraints, scopes, concorrência, limpeza, indicadores e permissões efetivas. Playwright para os percursos completos e regressões de catálogo, painel e fotografias. Executar lint, tipos, build, testes e revisão de segurança na implementação.

- Os quatro formulários geram pedidos do tipo e origem certos. Retoma e test-drive guardam apenas os campos definidos. Submissões inválidas, limitadas ou simultâneas não criam duplicados nem revelam o estado do CRM. Bloqueios não revertem os incrementos de limitação. A perda de disponibilidade durante a submissão ou confirmação é tratada.
- Sem sessão, com AAL1, sem membership ou com perfil desativado, os acessos CRM falham na aplicação e nas chamadas diretas. A conta de receção consegue executar apenas a sua operação e os papéis comerciais respeitam a matriz. TOTP, recuperação e revogação passam nos testes de lançamento.
- Um comercial consegue triar, atribuir, registar interações, criar tarefas e concluir ou perder oportunidades conforme a matriz de transições. Edições concorrentes resultam em conflito recuperável e as transações não deixam gravações parciais. Nomes iguais ou canais partilhados não fundem contactos automaticamente.
- Listas paginadas e pesquisa respeitam o universo autorizado. Os indicadores batem certo com uma fixture de resultados conhecidos, incluindo ausência de dados, limites de datas e tarefas vencidas.
- O exercício de direitos e a eliminação de dados funcionam com validação da identidade, controlo de acesso, registo mínimo e procedimento de backups ensaiado. A implementação depende da aprovação dos prazos e do aviso.
- Demonstração mantém catálogo e canais atuais sem recolha CRM. As permissões de inventário e fotografias mantêm o isolamento existente. Os formulários e o painel respondem com estados de sucesso, vazio, erro e conflito acessíveis.
