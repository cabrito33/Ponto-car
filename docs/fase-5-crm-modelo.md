# Ponto Car · Fase 5B.1 · Modelo e autorização

Esta etapa concretiza o [desenho do CRM](fase-5-crm.md) com as decisões de acesso aprovadas para 5B.1. A migration `20261203175321_crm_model.sql` cria o modelo e as políticas. Os testes usam apenas dados fictícios e correm no Supabase descartável da CI.

| Identidade | Leitura CRM pela Data API | Escrita CRM pela Data API |
| --- | --- | --- |
| Visitante | Sem grant | Sem grant |
| Funcionário, mesmo em AAL2 | Sem linhas visíveis | Sem grant |
| Administrador com AAL1, conta desativada ou sessão revogada/expirada | Sem linhas visíveis | Sem grant |
| Administrador ativo com token e sessão AAL2 válidos | Tabelas operacionais e auditoria | Sem grant nesta etapa |
| Processador e publicador de fotografias | Sem linhas visíveis, mesmo se tiverem perfil admin | Sem grant |

O predicado CRM reusa a verificação de perfil, conta e sessão do catálogo e confirma AAL2 tanto no JWT como em `auth.sessions`. O schema privado continua fora da Data API. Os dados submetidos ficam em triagem, separados do contacto e da oportunidade. A auditoria regista operações, identificadores e transições da oportunidade, sem copiar campos pessoais. A eliminação de registos por SQL autorizado propaga-se para as relações e eventos associados.

A configuração de retenção começa vazia e as marcações de conservação impedem a eliminação do contacto ou pedido indicado. A aplicação destas marcações ao tratamento comercial, os prazos, o fluxo de direitos e qualquer expurgo periódico pertencem à etapa de privacidade. Não há endpoint público, credencial de receção ou RPC de escrita. As invariantes que dependem do fluxo completo, como criação de um contacto com pelo menos um canal na mesma operação, triagem e transições autorizadas do pipeline, serão aplicadas pelas mutações transacionais nas etapas seguintes. A inscrição, o desafio e a recuperação de TOTP continuam a ser necessários antes do lançamento comercial.

[RLS do Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Sessões do Supabase Auth](https://supabase.com/docs/guides/auth/sessions)
