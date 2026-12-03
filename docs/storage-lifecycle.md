# Ciclo de vida e credenciais de fotografias

Estado: implementação em curso; este guia será completado com resultados da CI. Não aplicar a projetos comerciais nesta fase.

## Identidade técnica

Criar uma conta Supabase Auth dedicada em cada ambiente isolado. Não atribuir perfil em staff_profiles. A autorização técnica reside em private.photo_processors e só um operador PostgreSQL pode inserir/remover a associação. O navegador não deve conhecer email, password, access_token ou refresh_token dessa conta. A conta usa a publishable key e uma sessão Auth sujeita às políticas restritas; não usar service_role na aplicação.

O operador deve gerar uma password aleatória num gestor de segredos, guardar email/password apenas nas variáveis server-side do ambiente correspondente e limitar quem as pode consultar. Não colar credenciais em SQL versionado, terminal partilhado, documentação ou logs. Configurar uma conta distinta para testes e Preview; não partilhar identidade com outro projeto.

Rotação: provisionar a nova conta técnica, conceder associação privada, atualizar a configuração server-side e validar num ambiente isolado. Antes de retirar a associação antiga, desativar a conta e qualquer perfil de funcionário que lhe tenha sido atribuído indevidamente. Revogar sessões e remover a associação privada; a ausência de perfil ativo deve ser confirmada pelo operador. Tratar pedidos em curso como recuperáveis. Não manter membros antigos indefinidamente.

Revogação urgente: desativar a conta e qualquer perfil administrativo indevido antes de retirar a associação privada, revogar sessões Auth e remover a associação. Estas alterações podem ser agrupadas numa transação operacional quando apropriado; nunca deixar uma antiga conta técnica ativa com um perfil administrativo. Não confiar apenas na expiração do JWT. As políticas verificam associação e sessão atuais. Suspender novos processamentos e investigar operações pendentes antes de reativar. A perda de identidade técnica não deve transformar falhas de acesso em permissões públicas.

## Atores

O administrador humano pede a operação através da sua sessão. A base captura auth.uid como solicitante. A finalização técnica referencia essa operação e volta a verificar a autorização do solicitante, a finalidade, a geração e o lease. O histórico deve distinguir solicitante humano de executor técnico. Não aceitar ator como campo livre num pedido HTTP.

## Segurança do transporte

O original de até 12 MiB vai do navegador diretamente ao bucket privado de staging, com sessão humana e caminho reservado pela base. O pedido ao Next contém IDs e metadados pequenos. Não passa um ficheiro de 12 MiB pela função Vercel. O processador descarrega o original pelo Storage apenas depois de obter lease e autorização atual.

## Recuperação e limpeza

Os objetos não são uma transação SQL. Uma falha após upload pode deixar objetos sem metadados; uma falha de resposta após commit pode ocultar um sucesso. Consultar sempre o estado do mesmo ID de operação antes de repetir ou compensar. Repetições não devem criar IDs diferentes automaticamente.

O processamento HTTP tem orçamento de 45 segundos, dentro de uma rota configurada para 60 segundos. A recuperação dispõe de um transporte separado de até 4 segundos, com a mesma identidade técnica e autorização RLS. Antes de tentar finalizar, uma falha pode marcar a geração como falhada; depois de uma finalização de resultado incerto, apenas se consulta o estado canónico, sem apagar objetos nem presumir rollback. O lease de 90 segundos permite recuperar uma interrupção que impeça também esta consulta.

A limpeza devolve resultados por objeto. Falhas de rede são identificadas como falhas técnicas, não como prova de que o objeto tem referências. Se a atualização do diagnóstico falhar depois de uma limpeza, a resposta conserva os resultados e informa que é necessário atualizar a simulação; não repete a eliminação para reconstruir o relatório.

A limpeza começa por dry-run. Um período mínimo de 24 horas protege operações recentes. Antes de apagar, reclamar o candidato transacionalmente, impedir referências futuras e revalidar. Remover bytes exclusivamente pela Storage API; nunca apagar linhas de storage.objects por SQL. Preservar erros e permitir nova tentativa. Não ativar cron nem limpeza automática em produção.

Publicação e retirada são explícitas. Retirar metadados públicos antes de apagar bytes. Arquivar a viatura bloqueia novas leituras sem depender da conclusão da limpeza. Fotografias já descarregadas por visitantes não podem ser recuperadas pelo servidor.
