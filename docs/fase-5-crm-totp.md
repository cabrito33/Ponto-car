# Ponto Car · Fase 5B.3 · MFA do CRM

1. Iniciar sessão no painel com a conta individual de administrador. Abrir **CRM**.
2. Na primeira utilização, escolher **Configurar autenticador**. Ler o QR com a aplicação de autenticação ou copiar a chave diretamente para a aplicação. Confirmar com o código de seis dígitos. Manter a hora automática no dispositivo.
3. Após novo login, abrir o CRM e confirmar com um código do fator associado. Terminar a sessão no painel quando acabar de usar o CRM.

O QR e a chave são apresentados na própria página, sem URLs externas, parâmetros de pesquisa, armazenamento local da aplicação ou respostas em cache. A API recebe apenas pedidos JSON da mesma origem e usa destinos internos fixos. A aplicação limita por conta a três inscrições e dez verificações por dez minutos, além dos limites nativos do Supabase Auth. Os limites da aplicação complementam os limites nativos do fornecedor nas chamadas diretas a Auth. Nenhum código, token, QR ou chave deve ser copiado para logs, tickets, gravações ou capturas.

A guarda do servidor exige uma leitura confirmada do utilizador no Supabase Auth e o estado `ready` devolvido pelo PostgreSQL. O PostgreSQL confirma perfil ativo de administrador, sessão própria válida, AAL2 no JWT e na sessão e o mesmo fator TOTP verificado associado ao CRM. A verificação não usa metadados editáveis pelo utilizador. A remoção do fator bloqueia o CRM mesmo com um JWT antigo. A primeira associação do fator deve decorrer sob supervisão no lançamento. A configuração TOTP versionada nesta fase aplica-se apenas ao Supabase descartável. O painel de inventário mantém o acesso atual. Antes do lançamento comercial continua a ser necessário exigir TOTP/AAL2 em todo o painel.

## Recuperação supervisionada

1. Confirmar a identidade do titular por um canal independente e registar o pedido no registo interno de incidentes. Não pedir códigos, chaves nem partilha do ecrã do autenticador.
2. Desativar o perfil administrativo, revogar todas as sessões da conta com os controlos administrativos de Auth e verificar que uma sessão anterior já não lê nem escreve no CRM. Se houver suspeita de conta comprometida, seguir o procedimento de incidente e renovar as credenciais.
3. O operador autorizado remove os fatores comprometidos através dos controlos administrativos do Supabase. Depois de confirmar que o perfil continua desativado e que as sessões foram revogadas, limpa apenas a associação do titular em `private.crm_totp_bindings` por operação administrativa autorizada e auditada. Esta ação não está acessível na aplicação nem na Data API.
4. Reativar o perfil para uma nova inscrição supervisionada. Exigir a verificação de um código do novo fator antes de devolver acesso ao CRM. Confirmar a recusa dos tokens antigos e o sucesso de uma nova sessão AAL2.

Não há códigos de emergência nem exceções AAL1 no CRM. A página demonstra o acesso e a contagem de contactos. O dashboard comercial fica para outra fase. Mantém-se o contrato de cookies SSR usado nas transferências diretas de fotografias pelo navegador. A separação dessa sessão das operações do navegador deve ser avaliada antes de alargar o MFA ao restante painel.

[TOTP no Supabase](https://supabase.com/docs/guides/auth/auth-mfa/totp) · [Sessões do Supabase](https://supabase.com/docs/guides/auth/sessions) · [Limites de Auth](https://supabase.com/docs/guides/auth/rate-limits)
