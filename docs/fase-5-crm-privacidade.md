# Fase 5E.1 — Restrição de tratamento

Os bloqueios existentes em `private.crm_contact_holds` e `private.crm_request_holds` mantêm a proteção referencial contra eliminação. `restrict_processing = true` exclui o processo da operação comercial. Os bloqueios anteriores conservam este comportamento, em conformidade com as recusas que já existiam nas RPCs. `false` conserva o bloqueio referencial e permite a operação comercial normal, incluindo as alterações decorrentes do ciclo de vida dos registos. `review_at` serve de referência para a revisão por um operador autorizado. O bloqueio nunca caduca automaticamente.

Um contacto restrito fica oculto juntamente com os canais, oportunidades, pedidos associados, tarefas, interações, detalhes do pedido e eventos. Um pedido associado que esteja restrito oculta a oportunidade e todo o respetivo processo comercial, incluindo os pedidos irmãos. A ficha de um contacto que não esteja restrito e as suas oportunidades independentes continuam disponíveis. As mesmas políticas RLS aplicam-se a pesquisas, contagens, fichas, junções e consultas diretas pela Data API. Uma marcação já confirmada continua a ocupar a viatura. Uma tentativa de sobreposição recebe o conflito de agenda habitual, sem detalhes da marcação existente.

Um pedido pendente com correspondência exata de email (sem distinção de maiúsculas) ou telefone normalizado a um contacto restrito fica fora da triagem. Um novo pedido correspondente recebe também uma marcação privada `intake_exact_match` no momento da receção, para revisão pelo operador. A marcação é gravada na mesma transação e mantém-se até revisão explícita, inclusive quando a restrição do contacto é levantada. O visitante recebe a resposta habitual e o fluxo conserva as regras de validação, limitação e idempotência.

As RPCs comerciais verificam a disponibilidade do registo e do processo associado antes de escrever ou devolver um resultado idempotente protegido. Partilham o bloqueio transacional já existente, com bloqueios de leitura sobre as tabelas privadas de marcações. As alterações das marcações são feitas por um operador de base de dados autorizado, em transações curtas. Quando uma operação administrativa também toca em dados comerciais, deve bloquear as tabelas de marcações na ordem contacto, pedido, antes de tocar nos registos comerciais.

O seletor consulta apenas o UUID e o nome de apresentação de perfis administrativos ativos elegíveis, com paginação por UUID. Perfis técnicos associados ao processamento de fotografias, contas inativas, eliminadas, suspensas ou anónimas ficam excluídos. As fichas e tarefas sinalizam responsáveis anteriormente atribuídos que perderam elegibilidade. Na escrita, a conta e o perfil são bloqueados e a elegibilidade é revalidada. Uma atribuição ao próprio usa a identidade da sessão.

| Identidade | Consulta comercial e indicadores | Escritas comerciais | Seletor |
|---|---|---|---|
| Administrador com sessão AAL2 e TOTP CRM válido | Processos sem restrição | RPCs com controlo de revisão e bloqueios | UUID e nome dos elegíveis |
| Administrador em AAL1 ou sessão revogada | Sem linhas | Recusadas | Recusado |
| Perfil inativo, colaborador ou identidade técnica | Sem acesso | Recusadas | Recusado |
| Visitante | Sem acesso | Apenas submissão pelo canal próprio, quando ativado | Sem acesso |
| Operador autorizado de base de dados | Acesso administrativo aos casos de privacidade | Gestão das marcações por procedimento restrito | Fora da operação comercial |

As funções privilegiadas novas permanecem no esquema privado, com `search_path` vazio e permissões explícitas. A RPC pública do seletor corre como invocador. A identidade de receção pública mantém o acesso à sua única operação PostgreSQL. A consulta operacional e a aplicação usam a sessão do utilizador.

Os prazos de conservação permanecem sujeitos a aprovação do responsável pelo tratamento. A gestão dos casos nesta fase usa o procedimento restrito de base de dados. A exportação e a eliminação definitiva pertencem a fases posteriores.
