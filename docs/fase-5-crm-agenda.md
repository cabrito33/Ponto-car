# Ponto Car · Fase 5B.2C · Tarefas, test-drives e oportunidades

A migration `20261204195148_crm_scheduling.sql` complementa o [pipeline CRM](fase-5-crm-pipeline.md). As RPCs exigem administrador ativo, sessão válida e AAL2 no JWT e na base. Mantêm os bloqueios de autorização e conservação, a escrita direta permanece bloqueada e o ator de auditoria vem da sessão.

| RPC | Contrato |
| --- | --- |
| `crm_create_task` | Cria uma tarefa numa oportunidade aberta, na revisão esperada, e devolve o UUID da tarefa. Exige um tipo do modelo, título entre 1 e 120 caracteres, prazo finito e responsável autorizado. |
| `crm_edit_task` | Edita título, prazo e responsável numa tarefa aberta, mediante revisão. Devolve a nova revisão. |
| `crm_resolve_task` | Transita uma tarefa aberta para `done` ou `cancelled`, regista a resolução e devolve a nova revisão. Ambos os estados são terminais. |
| `crm_update_test_drive` | Confirma ou reagenda um pedido aceite, sob revisão, numa oportunidade aberta e com a mesma viatura. Uma marcação confirmada pode ser dada como realizada a partir da hora agendada. Um pedido aceite por marcar ou confirmado pode ser cancelado expressamente. Realização e cancelamento preservam o último horário. A devolução é a revisão nova. |
| `crm_create_opportunity` | Cria uma oportunidade nova para um contacto existente e devolve o UUID. Valida origem, viatura e responsável quando indicados. Uma oportunidade aberta com o mesmo contacto e a mesma viatura, incluindo ambas sem viatura, é equivalente. A criação de outra exige `p_allow_equivalent = true`. A origem e o responsável não alteram a equivalência. |

O responsável das novas tarefas e o responsável explícito na oportunidade têm de ser administradores ativos e elegíveis. O acesso às RPCs continua a depender da sessão AAL2 do utilizador que executa a ação. A auditoria das tarefas regista os estados e responsáveis anteriores e novos, incluindo o cancelamento no fecho comercial, sem copiar o título. Uma oportunidade adicional pode referenciar uma viatura existente em rascunho ou publicada, enquanto uma viatura arquivada fica excluída.

Cada test-drive confirmado ocupa 30 minutos, do início inclusive ao fim exclusive. Registar a realização mantém o intervalo ocupado até ao fim. Duas marcações da mesma viatura podem ser contíguas. A RPC serializa as confirmações e mantém um bloqueio partilhado na viatura até ao commit. Só confirma ou reagenda se a viatura estiver publicada e disponível. As horas usam `timestamptz` e representam instantes UTC. A interface futura deverá apresentar os horários em `Europe/Lisbon`, explicitar o desvio no envio e desambiguar a hora repetida na mudança de hora. Um test-drive não é uma reserva da viatura. Alterações posteriores ao inventário mantêm as marcações existentes e exigem decisão explícita para as cancelar. A auditoria guarda autor, estados e horários anterior e novo, sem copiar nomes, contactos ou texto livre.

Para repetir uma criação após falha de rede, reutilizar o UUID de operação e o mesmo conteúdo. Um recibo privado guarda a impressão HMAC e as referências necessárias. Uma repetição válida devolve o ID original enquanto o registo existir. `23505` indica colisão de chave ou oportunidade equivalente por confirmar, `40001` indica que é preciso atualizar a revisão e `23P01` indica sobreposição de marcações. O bloqueio por indisponibilidade, conservação ou estado fechado devolve `55000`.

O âmbito é exclusivamente SQL. A interface, o TOTP, a submissão pública e o envio de mensagens ficam de fora.
