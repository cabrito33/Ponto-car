# Fase 5C.2B — Pipeline, interações, tarefas e agenda

Em **Oportunidades**, a ficha apresenta a etapa atual, os marcos temporais guardados e as transições permitidas no pipeline comercial através de `crm_transition_opportunity`. A passagem para **Contactado** exige uma interação prévia com contacto efetivo. O fecho como **Perdido** exige motivo codificado e o fecho como **Concluído (ganho)** exige confirmação explícita. Ambos os fechos cancelam as tarefas abertas da oportunidade na mesma transação, não alteram o inventário e impedem a reabertura de estados terminais.

O histórico de **Interações** é cronológico e paginado na ficha da oportunidade. Permite registar chamadas, emails, WhatsApp, visitas e notas internas com `crm_record_interaction`, distinguindo direção e resultado do contacto, validando conteúdo e data de ocorrência em `Europe/Lisbon` e permitindo registos após o fecho sem enviar mensagens nem emails automáticos.

Em **Tarefas**, tanto na ficha da oportunidade como na lista `/admin/crm/tarefas`, as tarefas são agrupadas em vencidas, futuras e resolvidas. É possível criar tarefas em oportunidades abertas (`crm_create_task`), editar título, prazo e responsável (`crm_edit_task`), e concluir ou cancelar mediante confirmação (`crm_resolve_task`), atribuindo ao próprio, mantendo o responsável atual ou indicando o UUID de outro administrador elegível sem expor o diretório de administradores.

Em **Agenda** (`/admin/crm/agenda`) e nos test-drives ligados à ficha da oportunidade, cada marcação apresenta cliente, viatura, estado, preferência e horário confirmado em `Europe/Lisbon`, informando que cada marcação ocupa 30 minutos. As ações de confirmação, reagendamento, realização e cancelamento usam `crm_update_test_drive`, convertem datas para instantes UTC com desambiguação na mudança de hora, tratam sobreposições (`SQLSTATE 23P01`) e indisponibilidade da viatura, e sinalizam marcações cuja viatura deixou de estar disponível sem as cancelar automaticamente.

Todas as consultas e mutações exigem AAL2 no servidor, validação de origem (CSRF), respostas sem cache, preservação de UUID de operação e conteúdo nas repetições de rede, e reconciliação de revisões sem perder o rascunho.

Os testes unitários cobrem a conversão `Europe/Lisbon` (incluindo mudança da hora) e as validações de comando/SQLSTATE. Os testes de navegador com Supabase descartável, TOTP real e dados fictícios cobrem transições permitidas e recusadas, fecho com cancelamento de tarefas, repetição de interações, criação/edição/resolução de tarefas, agenda de test-drives com sobreposição e indisponibilidade, conflitos de revisão, AAL1/revogação e responsividade a 320, 390, 768 e 1440 px.

A data inicial de uma interação preserva o instante preciso fornecido pelo servidor até à edição manual do campo, evitando arredondamentos anteriores à criação da oportunidade. Os testes de agenda identificam cada pedido pelo UUID e aguardam a atualização da interface antes de verificar a base.
