# Fase 5D.1 — Entrada pública de pedidos

O endpoint `POST /api/crm/pedidos` recebe pedidos destinados à fila de triagem. A operação grava o pedido em `pending`, com origem `site`, e os detalhes de retoma ou de test-drive quando aplicáveis. A criação de contactos, oportunidades e marcações depende da triagem existente. Os canais públicos atuais continuam disponíveis em modo demonstração.

## Contrato HTTP

O cliente envia `Content-Type: application/json` em UTF-8 e `Idempotency-Key` com um UUID aleatório de versão 4. Deve reutilizar a mesma chave e os mesmos dados quando repete um envio após uma falha de ligação. O servidor rejeita corpos acima de 8 KiB mesmo sem `Content-Length`, chaves JSON repetidas, campos desconhecidos e tipos inválidos. Os campos opcionais devem ser omitidos quando vazios.

| Campo | Regra |
| --- | --- |
| `kind` | `general`, `vehicle_info`, `trade_in` ou `test_drive`. |
| `name` | Nome em texto simples, até 120 caracteres. |
| `email` e `phone` | Pelo menos um. Email até 254 caracteres, com domínio normalizado e parte local conservada. Telefone em E.164 ou número português de nove algarismos. |
| `message` | Texto simples opcional até 2 000 caracteres. Pedir apenas o contexto comercial necessário. |
| `vehicleId` | UUID obrigatório para informação e test-drive, opcional em retoma e rejeitado em contacto geral. A viatura tem de estar publicada. O test-drive exige também o estado Disponível. |
| `tradeIn` | Obrigatório em retoma, com `make` e `model` até 80 caracteres, `year` inteiro entre 1886 e o ano corrente em Lisboa mais um, até 2200, e `mileageKm` inteiro entre 0 e 2 000 000. |
| `preferredWindow` | Opcional em test-drive. Inclui `from` e `until` em `AAAA-MM-DDTHH:mm` de `Europe/Lisbon`, futuros e por ordem. Em horas ambíguas, incluir `fromOffset` ou `untilOffset` com `+00:00` ou `+01:00`, conforme o instante. |
| `website` | Campo opcional reservado à armadilha antispam. O formulário futuro deve deixá-lo vazio, fora da sequência de teclado e da árvore de acessibilidade. |

`202 received` confirma o processamento do envio e é também a resposta a uma repetição idêntica, à armadilha antispam e ao limite por canal de contacto. Todos estes casos têm o mesmo corpo, sem identificadores ou confirmação de seguimento. `400` indica dados inválidos, `403` origem recusada, `404` serviço desligado, `409` reutilização da chave com dados diferentes, `413` excesso de bytes, `415` formato incompatível, `422` viatura inelegível, `429` limite de rede ou global e `503` indisponibilidade. Todas as respostas do POST incluem `Cache-Control: private, no-store` e a alternativa `/contactos`. O `429` inclui `Retry-After` em segundos.

## Limites e concorrência

| Âmbito | Limite inicial |
| --- | --- |
| Origem de rede | 5 pedidos por janela de 10 minutos e 20 por dia UTC. Um endereço IPv4 ou prefixo IPv6 /64. |
| Canal de contacto | 3 por hora por email ou telefone normalizado. Quando são fornecidos ambos, aplicam-se ambos os limites. |
| Global | 120 por minuto para pedidos admitidos pelos limites de rede. |

As janelas são fixas e alinhadas em UTC. Pedidos admissíveis no HTTP consomem orçamento de rede antes da validação da viatura e da idempotência. Repetições e viaturas inelegíveis consomem rede e volume global. Pedidos recusados pela rede conservam o incremento nessa rede, sem esgotar o orçamento global. A armadilha é tratada no servidor antes de abrir ligação à base.

A base de dados decide o limite de forma transacional. O servidor deriva identificadores HMAC-SHA-256 com finalidades separadas para rede, email, telefone, chave e conteúdo normalizado. Os contadores não contêm endereços IP, canais ou conteúdo brutos. A identidade de receção não consulta a existência de contactos. O servidor considera apenas o `x-vercel-forwarded-for` da infraestrutura Vercel, valida a origem configurada e recusa `Sec-Fetch-Site` diferente de `same-origin` quando presente. A origem declarada tem função de proteção do navegador. Os controlos de abuso aplicam-se também a clientes programáticos.

Os recibos técnicos por chave expiram em 24 horas. O primeiro pedido equivalente bloqueia outra inserção com o mesmo conteúdo durante 10 minutos, mesmo com chaves diferentes ou em instâncias distintas. A repetição não prolonga essa janela. Em caso de falha na escrita, são revertidos pedido, detalhes, eventos, recibo e contadores. A verificação da viatura mantém um bloqueio partilhado até terminar a transação. Os controlos técnicos expirados são removidos em lotes durante a receção e podem ser removidos pelo operador durante períodos sem tráfego.

## Configuração da ligação

`CRM_PUBLIC_INTAKE_ENABLED=false` é o valor por omissão. A ativação requer `CATALOG_MODE=supabase`, runtime Node.js na Vercel, e:

| Variável apenas no servidor | Valor esperado |
| --- | --- |
| `CRM_PUBLIC_INTAKE_ENABLED` | `true` em ambiente expressamente autorizado. |
| `CRM_PUBLIC_INTAKE_ORIGIN` | Origem HTTPS canónica do site, sem caminho nem barra final. |
| `CRM_PUBLIC_INTAKE_DB_URL` | URI PostgreSQL do pooler partilhado, porta 6543, base `postgres`, utilizador `crm_public_intake.<referência-do-projeto>`. Usar a codificação URL na palavra-passe e deixar a URI sem opções de query. |
| `CRM_PUBLIC_INTAKE_DB_CA` | CA PEM da cadeia do pooler quando necessária. Por omissão o cliente usa as CAs de confiança do runtime. A verificação TLS e do nome do servidor é obrigatória. |
| `CRM_PUBLIC_INTAKE_HMAC_KEY` | 32 bytes aleatórios codificados em 64 algarismos hexadecimais. Rodar a chave depois de suspender a receção e considerar a janela técnica de 24 horas. |

A migração cria o login dedicado com palavra-passe nula. O operador terá de provisionar a palavra-passe num ambiente autorizado antes de ativar a receção. O login pode executar `crm_intake.submit` com privilégios de negócio limitados a essa função. O proprietário da função é um papel sem login e sujeito às políticas RLS. A função usa `search_path` vazio, permissões por coluna onde aplicável e uma chamada parametrizada. O cliente limita cada instância a uma ligação reutilizável e usa uma consulta sem nome em cada transação. A aplicação devolve erros genéricos sem registar excertos SQL, dados do pedido ou segredos. A integração local da CI usa uma CA e uma palavra-passe fictícias, com a mesma verificação TLS e o modo transação de Supavisor.

[Ligações transacionais no Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) · [TLS em node-postgres](https://node-postgres.com/features/ssl) · [Cabeçalhos da Vercel](https://vercel.com/docs/headers/request-headers)

## Privacidade e validação

O contrato recolhe apenas nome, canais de contacto e os dados comerciais da tabela acima. Documentos pessoais, dados financeiros, anexos e consentimentos de marketing estão fora do contrato. As janelas técnicas não estabelecem prazos de conservação dos pedidos ou do CRM. Estes prazos dependem da política aprovada pelo responsável do tratamento.

A CI usa um Supabase descartável com dados fictícios, regenera os tipos de `public` e compara o resultado com a versão do repositório. As verificações abrangem privilégios SQL, regressão do CRM e do catálogo, origens, limite de bytes, concorrência entre instâncias, rollback e configuração desligada em modos demo e Supabase. A configuração de um projeto remoto e a verificação de uma ligação num deployment Vercel ficam para a ativação autorizada.

## Interface pública (Fase 5D.2)

Quando `CATALOG_MODE=supabase`, `CRM_PUBLIC_INTAKE_ENABLED=true` e a configuração server-side (`intakeConfig()`) é válida, o site apresenta os formulários públicos integrados com `POST /api/crm/pedidos`:

- **Contacto geral (`general`)**: na página `/contactos`, preservando os canais de telefone, WhatsApp e email.
- **Informação de viatura (`vehicle_info`)**: na ficha `/stock/[slug]`, com `vehicleId` associado automaticamente.
- **Test-drive (`test_drive`)**: na ficha `/stock/[slug]` apenas quando a viatura está em estado `Disponível`, com preferência de horário opcional em `Europe/Lisbon` (incluindo deteção de horas inexistentes e desambiguação de horas repetidas na mudança da hora). O envio regista um pedido sujeito a confirmação e nunca uma marcação confirmada.
- **Retoma (`trade_in`)**: na página `/servicos/compramos-o-seu-carro`, com associação opcional a uma viatura publicada (`?viatura=<id>` ou seletor na página).

Em modo demonstração (`CATALOG_MODE=demo`), os formulários preservam o fluxo manual via WhatsApp. Em modo real quando a receção pública está desativada ou incompleta, os formulários funcionais ficam ocultos e são apresentados os canais alternativos de contacto.

O cliente envia JSON UTF-8 com `Idempotency-Key` UUID v4, omite campos opcionais vazios, respeita o limite de 8 KiB em bytes, mantém o campo `website` vazio fora da navegação por teclado e da árvore de acessibilidade, reutiliza a mesma chave e corpo em repetições após falha de ligação ou estado ambíguo, respeita `Retry-After` em respostas `429` e preserva os dados introduzidos em caso de erro. Nenhum dado pessoal é colocado em URLs, logs ou armazenamento persistente do navegador.

Os controlos ficam desativados até à hidratação e o formulário declara `method="post"`. Durante o envio, os campos e os separadores de tipo de pedido ficam bloqueados. Se o resultado for incerto ou houver conflito de chave, «Repetir o mesmo pedido» conserva o UUID e o JSON originais. «Abandonar o envio original» pede confirmação, mantém os dados introduzidos e permite que a submissão seguinte use um novo UUID. O navegador pode avisar antes de fechar ou recarregar a página enquanto o envio estiver pendente. A interface apresenta «Envio processado» após `202 received`, sem prometer registo efetivo, seguimento ou marcação.

A regressão Chromium verifica os quatro tipos de pedido, incluindo reserva da viatura após abertura do formulário. Usa uma viatura disponível independente dos cenários de venda e reserva, confirma a perda da resposta após gravação e verifica que a repetição preserva o UUID, o JSON original e uma única linha em triagem. Verifica também os estados de erro `400`, `409`, `422`, `429` e `503`, o modo sem JavaScript, o foco por teclado, a consola, a ausência de dados pessoais nos URLs e as larguras de 320, 390, 768 e 1440 px. Os testes HTTP verificam as respostas reais e os testes de navegador usam respostas controladas para validar a interface de erro, além da resposta `422` real.
