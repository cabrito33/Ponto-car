# Ponto Car · Fase 5B.2B · Pipeline e interações

A migration `20261203185449_crm_pipeline.sql` complementa o [modelo CRM](fase-5-crm-modelo.md) e as [operações de triagem](fase-5-crm-operacoes.md). As duas RPCs exigem administrador ativo com AAL2 no JWT e na sessão. Reutilizam os bloqueios de autorização e conservação e bloqueiam a oportunidade antes de aplicar a revisão esperada. A autoria da interação e da auditoria vem da sessão. A API continua sem permissões de escrita direta nas tabelas.

| RPC | Contrato |
| --- | --- |
| `crm_transition_opportunity(p_opportunity_id, p_expected_revision, p_stage, p_loss_reason, p_confirm_won)` | Aplica uma transição válida e devolve a nova revisão. Aceita `p_loss_reason` apenas em `lost` e exige `p_confirm_won = true` para `won`. O fecho usa a hora da base e cancela as tarefas abertas da oportunidade no mesmo instante e na mesma transação. As tarefas já resolvidas e o inventário mantêm-se. |
| `crm_record_interaction(p_operation_id, p_opportunity_id, p_expected_revision, p_kind, p_direction, p_outcome, p_body, p_occurred_at)` | Regista uma interação e devolve `interaction_id` e `revision`. Canais comerciais `call, email, whatsapp, visit` exigem direção `inbound/outbound` e resultado explícito `reached/attempted`. Uma `note` exige direção `internal`, conteúdo e resultado nulo. O corpo usa texto simples com limite de 2 000 caracteres. A data tem de estar entre a criação da oportunidade e a hora da base. A RPC só regista o histórico. |

O pipeline permite `new → contacted`, `contacted → negotiating/proposal`, `negotiating → proposal`, `proposal → negotiating/won` e de qualquer etapa aberta para `lost`. Uma oportunidade ganha ou perdida mantém o estado terminal. Perder exige um dos motivos `no_response`, `no_interest`, `price`, `unavailable` ou `other`.

Um contacto efetivo é uma interação comercial com resultado `reached`. O primeiro instante efetivo atualiza `first_contacted_at` e avança a revisão quando altera esse campo. A mudança para `contacted` é explícita e confirma que a interação existe. Tentativas, notas e pedidos recebidos na triagem ficam no histórico. Após o fecho podem ser acrescentadas interações; só as ocorridas até ao fecho podem ajustar a data do primeiro contacto. Interações que não mudam esse campo não avançam a revisão da oportunidade.

Após uma falha de rede, repetir o mesmo registo com o UUID original e a mesma data de ocorrência. A base guarda uma impressão HMAC da operação numa tabela privada e devolve o resultado original enquanto a interação existir. Usar o mesmo UUID com outro conteúdo dá `23505`. Uma nova interação ou transição com revisão desatualizada dá `40001`; atualizar os dados e reconciliar a decisão antes de repetir. Uma transição inválida dá `23514` e uma operação bloqueada por conservação ou pela fase terminal dá `55000`.

A interface TOTP, a submissão pública, o envio de mensagens e a restante gestão de tarefas/test-drives ficam para etapas seguintes.

[Funções no Supabase](https://supabase.com/docs/guides/database/functions) · [Bloqueios do PostgreSQL](https://www.postgresql.org/docs/17/explicit-locking.html)
