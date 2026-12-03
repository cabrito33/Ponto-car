# Fase 4 — Proposta técnica para aprovação

Estado em 26/11/2026: auditoria e desenho; implementação e testes novos ainda não executados. Base: `a732f928099736517d44d4a9cddc552b067c54e2`. Branch: `codex/fase-4-fotografias`. Este documento não declara a fase concluída.

## Auditoria inicial

- `vehicle_images` contém UUID, viatura, bucket, caminho, alt, posição, principal e data. Há uma constraint de caminho e índice único parcial para a principal. Não há estado de processamento, variantes ou prova de validação dos bytes.
- Os buckets existentes são privados, limitados a 8 MiB e JPEG/PNG/WebP. A política administrativa permite atualmente escrita direta nos dois buckets e nos metadados. Assim, proteger apenas o novo botão de upload não seria suficiente.
- As rotas pública e administrativa consultam RLS, devolvem `private, no-store` e `nosniff`. O MIME vem do objeto. A rota pública só permite objetos associados a viaturas publicadas. A configuração Next Image exclui media dinâmica da cache partilhada.
- O editor mostra miniaturas sem gestor. A ficha pública mostra apenas a primeira imagem. O adaptador ordena principal, posição e UUID, mas reduz imagens a URLs e conserva apenas o primeiro alt. CarCard e restante catálogo usam a primeira URL.
- A revisão da viatura já é monotónica. A RPC de gravação bloqueia a viatura e compara a revisão. Fotografias ainda não participam na revisão e auditoria.
- A CI já cria Supabase descartável, aplica migrations, verifica advisors e tipos e executa Auth/Storage/Playwright. Testes antigos de imagens pressupõem escrita direta de conteúdo validado pelo administrador; serão adaptados à nova fronteira de segurança sem perder os cenários de autorização.

## Abordagens

1. Upload pelo servidor, limitado a 3 MiB por original. Mais simples, mas restritivo para fotografias de telemóvel. Não resolve sozinho a necessidade de distinguir bytes processados de escrita direta administrativa.
2. **Proposta recomendada:** upload autenticado direto para bucket privado de preparação; processamento limitado em Node/Sharp; confirmação verificável e publicação explícita. Permite originais maiores sem depender de payloads Vercel pagos. Exige estados de operação e recuperação.
3. Serviço externo de processamento/fila dedicada: não recomendado nesta fase, por custo e dependências operacionais.

A opção 2 é uma proposta do implementador, ainda não uma decisão aprovada pelo proprietário.

## Fronteira de confiança

O navegador e os seus pedidos diretos são tratados como não fiáveis, mesmo com sessão administrativa. A autorização continua a depender do perfil ativo na base em cada operação. Não usar `service_role` para contornar RLS.

Propõe-se uma identidade técnica Supabase Auth dedicada ao processador, autorizada numa tabela privada, sem perfil administrativo e sem poderes sobre viaturas, equipamentos ou funcionários. Credenciais exclusivamente no servidor, nunca `NEXT_PUBLIC_*`, sem `service_role`. O operador cria/configura a conta no ambiente isolado e, posteriormente, no ambiente aprovado; a migration não inclui passwords nem IDs inventados. Sem configuração, a gestão de uploads falha de forma controlada; o modo demonstração continua funcional.

Só esta identidade pode escrever variantes nos buckets finais e confirmar processamento. O administrador humano pode carregar apenas no staging e solicitar operações. Reservas e pedidos de publicação são criados com a própria sessão administrativa; o ator fica definido por `auth.uid()` nessa operação, nunca por um campo arbitrário enviado à finalização. A RPC do processador verifica novamente o perfil ativo desse ator, a viatura, a finalidade da operação, a geração do lease e o estado esperado sob lock. Uma operação de processamento não autoriza publicação. Funções invoker públicas e helpers privados estreitos, com `search_path` vazio e grants mínimos; privilégios da identidade técnica explicitamente limitados a fotografias e operações previamente autorizadas.

O manifesto persistido contém operação, geração, finalidade, viatura, fotografia, caminhos imutáveis, SHA-256 das variantes, dimensões, tamanhos e versão do processador. A existência em `storage.objects` não prova o conteúdo: o servidor confirma os bytes antes de finalizar. Clientes humanos não podem escrever, substituir ou apagar objetos finais, nem fabricar o estado processado. A entrega pública pode assim usar a publishable key e leitura RLS de variantes aprovadas, incluindo acesso direto equivalente pela Storage API: essa via também só recebe bytes já validados. A rota Next verifica adicionalmente o hash; não depender dessa verificação para tornar segura a leitura direta.

Usar `storage.allow_only_operation('object.get_authenticated')` nas políticas de download e negar operações de assinatura. Downloads administrativos conservam a própria sessão. A identidade técnica acede apenas aos objetos de operações válidas ou de limpeza reclamada. Login técnico exclusivamente server-side, sessão sem persistência no navegador e renovação limitada; testar impacto nos limites Auth e falhar fechado se a conta for revogada. Rotação e configuração dessa credencial fazem parte do manual operacional, sem execução remota nesta fase.

Esta configuração adicional é o principal compromisso operacional da proposta. A revisão do desenho rejeitou uma alternativa baseada apenas em prova HMAC: permitir leitura anónima direta do Storage antes de garantir bytes confiáveis poderia contornar a verificação da rota. A identidade técnica com privilégios específicos torna a fronteira verificável pela RLS, sem credenciais de acesso global ao projeto.

## Upload e processamento

- Bucket novo privado `vehicle-staging`, criado apenas por migration local/teste nesta fase.
- Originais até 12 MiB; JPEG, PNG ou WebP estáticos; máximo de 40 milhões de píxeis e 12 000 px por lado. Limites propostos, a validar com medições e fixtures, não com dados de clientes.
- Até 30 fotografias por viatura; reservas pendentes também contam para impedir corridas. Reserva com UUID idempotente, viatura e administrador; caminhos gerados pelo servidor.
- Duas transferências simultâneas no máximo no navegador; um processamento de cada vez por sessão e limite global de leases na base. Um lease expirado invalida a finalização do trabalhador anterior; o número de geração evita efeitos de pedidos atrasados.
- Progresso de transferência real por XMLHttpRequest; processamento tem estado separado, sem percentagem inventada. Cancelamento aborta a transferência quando possível; após finalização é uma operação de remoção. Repetir conserva o ID da operação.
- Node lê os originais do Storage com limite de bytes; nunca recebe o original no body do pedido de processamento. Sharp usa `failOn: 'warning'`, limite de píxeis/canais, verificação da assinatura real, formato, dimensões e frames. Rejeitar SVG, animações, MIME incompatível e ficheiros truncados/corrompidos. Descodificação completa antes de aceitar.
- Corrigir orientação antes de gerar WebP sem EXIF/GPS/XMP. Variante galeria: lado maior 1920 px, qualidade 82; miniatura: 640 px, qualidade 80; ambas sem ampliação e com proporção preservada. Limitar também tamanho final para evitar respostas excessivas.
- Runtime Node, orçamento inicial de 60 segundos por processamento, timeout Sharp menor e concorrência limitada. Confirmar memória real com imagens de teste. Não depender de background work após a resposta nem alterar limites de Server Actions.

## Ciclo de vida e falhas

Operação: `reserved → uploaded → processing → ready`, com `failed`, `cancelled` e expiração recuperável. Cada tentativa tem geração própria; a finalização aceita apenas a geração ativa. Registrar resultados de metadados separadamente de tentativas Storage.

1. Reservar capacidade e caminho privado.
2. Transferir o original e pedir processamento.
3. Validar, gerar as duas variantes e armazená-las em drafts com caminhos únicos.
4. Confirmar por leitura tamanho/hash e finalizar metadados com a identidade técnica restrita. O original fica elegível para limpeza após período de segurança.
5. Publicar explicitamente: copiar variantes para published, confirmar bytes, finalizar autorização de leitura numa transação de metadados. Uma cópia isolada nunca concede visibilidade.
6. Retirar/remover: revogar primeiro nos metadados, incrementar revisão e auditar. Depois remover através da Storage API. Uma falha de remoção deixa trabalho pendente recuperável, não acesso público.

Arquivar/retirar uma viatura bloqueia imediatamente novas leituras públicas pelas políticas, independentemente da limpeza. Retirar a publicação também limpa autorizações de imagem; o restauro para rascunho não volta a autorizá-las automaticamente. Nenhum sistema pode apagar bytes já descarregados por um visitante; a garantia é sobre novos acessos.

Timeouts entre Storage e SQL são recuperados consultando o ID idempotente. Não eliminar automaticamente objetos cujo resultado da finalização seja desconhecido. Reconciliar primeiro. Metadados públicos só apontam para variantes verificadas; objetos em falta produzem placeholder e ocorrência operacional, nunca fotografia de outra viatura.

## Integridade, RPCs e auditoria

Migration incremental: variantes/hash/dimensões, estados e operações; grants mínimos, RLS, autorização privada do processador e funções de transição. Preservar constraints existentes, índice de principal e dados legados. Imagens legadas sem validação permanecem privadas até reprocessamento explícito: não declarar automaticamente bytes antigos como seguros.

RPCs de reserva/finalização e edição de galeria bloqueiam a viatura e comparam a revisão. Reordenação, principal e alt são gravados atomicamente, validando exatamente o conjunto de IDs da galeria, sem duplicados ou IDs de outra viatura. Locks sempre na mesma ordem. A revisão muda em todas as alterações relevantes, inclusive alterações autorizadas de metadados fora da interface.

Retirar escrita genérica de campos de processamento/publicação na Data API. Alterações de galeria passam por RPCs. Storage direto admite só caminhos reservados compatíveis com o estado; download privado administrativo, sem URLs assinados; apagar apenas caminhos tombstoned/órfãos reclamados. Contas comuns, visitantes e perfis revogados não conseguem escrever.

Triggers registam adição, remoção, ordem, principal, alt e publicação com timestamp e valores mínimos. Em alterações humanas diretas, o ator é `auth.uid()`. Em finalizações técnicas, conservar separadamente o solicitante humano capturado na operação e o executor técnico identificado por `auth.uid()`; não atribuir a ação humana ao processador nem aceitar ator fornecido pelo cliente. Manter histórico não adulterável. Não incluir bytes, URLs assinados, tokens ou credenciais. A interface distingue metadados concluídos de limpeza/cópia pendente ou falhada.

## Reconciliação controlada

Comando/manual autenticado com dry-run por omissão e relatório de candidatos: operações interrompidas, variantes sem referência, cópias pendentes e referências sem objeto. Período inicial de segurança: 24 horas.

A eliminação exige opção explícita, autorização atual e uma reclamação transacional de limpeza. Essa reclamação impede nova associação ou finalização do objeto; revalidar referências antes de chamar Storage remove. Nunca apagar linhas de `storage.objects` por SQL. Conservar erros por objeto e permitir repetição. Testar apenas na base descartável. Não configurar cron remoto.

## Interface e catálogo

Secção de fotografias separada do formulário da viatura já criada; mostrar contador, variantes, estados, pré-visualizações, fila e erros individuais. Dropzone com input acessível; reordenar por arrastar e por botões; principal, alt, publicar/retirar e confirmação de remoção. Atualizar a revisão do editor sem descartar silenciosamente campos ainda não gravados: bloquear operações cruzadas com alterações pendentes ou pedir resolução explícita do conflito.

Galeria pública leve com miniaturas, imagem selecionada, modal ampliado, setas, gesto horizontal, Escape e foco restaurado. Container reserva proporção; imagens integrais usam contain; placeholder neutro identificado para ausência/erro. Principal consistente em homepage, catálogo, favoritos e comparação. Adaptador fornece alt/variantes por imagem mantendo compatibilidade com o modo demonstração. Lazy loading de miniaturas e imagens secundárias; nunca pré-carregar todas as variantes grandes.

Media sujeita a autorização mantém `private, no-store` e `nosniff`; não passa pela cache partilhada do otimizador Next. Medir o custo de download/verificação por pedido e o efeito em LCP; não alegar métricas de utilizadores com base em laboratório.

## Sequência de implementação e validação

1. Testes de bytes/processamento e limites com fixtures programáticas; implementar módulo Sharp e relatório de compressão.
2. Migration incremental, estados/RPCs/RLS e testes de acesso direto, revogação, limites e duas sessões concorrentes. Confirmar executavelmente que o filtro de operações permite download e recusa assinatura, e que leituras Storage diretas após retirada não escapam por cache. Aplicar apenas no Supabase descartável e regenerar tipos/advisors.
3. Rotas de preparação/processamento/transições e recuperação; testes de falhas entre Storage/SQL, repetição, hashes e identidade técnica sem privilégios genéricos.
4. Gestor administrativo acessível e integração de revisões sem perda de campos pendentes.
5. Galeria pública, thumbnails e imagem principal consistente.
6. Reconciliação dry-run/execução controlada; testar proteção de referências e trabalhadores atrasados.
7. Repetir todos os checks anteriores e os 25 cenários pedidos; Playwright em 320/390/768/1440 px, capturas reais, consola/hidratação/teclado/foco/erro. Codex Security sobre a implementação final.
8. Documentar resultados medidos, hipóteses de armazenamento para 20/50/100 viaturas e configurações manuais. Criar PR de revisão independente sem merge.

Ficheiros principais: migration nova; `src/lib/photos/*`; rotas sob `app/admin/` e media existente; gestor administrativo; componente público de galeria; tipos/adaptadores; testes de processamento/integração/browser e workflow existente. Criar `docs/image-processing.md` e `docs/storage-lifecycle.md` com a implementação final; atualizar README, manual, guia Supabase, modelo e RLS.

Estimativas de custo serão calculadas com tamanhos medidos: inventário × fotografias/viatura × (galeria + miniatura) × cópias retidas, acrescido de staging pendente. Apresentar separadamente o pior caso de 30 fotografias e o cenário de trabalho, sem inventar preços de planos.

## Limites e estado real

O desenho foi aprovado no commit `e0362a9`. A implementação inclui a migration incremental `20261126201149_photo_lifecycle.sql`, processamento Sharp, RPCs e políticas restritas, rotas HTTP autenticadas, entrega privada de variantes e reconciliação controlada. O gestor administrativo e os testes finais da interface continuam em revisão; a Fase 4 ainda não está concluída.

Verificação confirmada em 02/12/2026: a [CI do commit `3c3baf9`](https://github.com/cabrito33/Ponto-car/actions/runs/46909355336) passou os jobs `verify` e `database`: instalação determinística, ESLint, typegen/TypeScript, 32 testes unitários, build, 2 smoke tests HTTP e ambas as auditorias npm. O ambiente Supabase descartável executou migrations, advisors de segurança ("No issues found"), comparação dos tipos gerados e 8 testes de integração, sem falhas nem testes ignorados. A suíte inclui os cenários internos de Auth, RLS, Storage e rotas HTTP de fotografias; o número de testes de topo não representa o número de asserções.

Depois dessa CI foram corrigidos três problemas da revisão do backend: recuperação com transporte independente após timeout, resposta de processamento ocupado perante uma reclamação concorrente, e preservação dos resultados de limpeza quando o diagnóstico seguinte falha. Os 15 testes locais do servidor e o ESLint passaram após estas correções. Não extrapolar a CI anterior para o código ainda não enviado ou para a interface em curso.

A [CI do commit `95c8993`](https://github.com/cabrito33/Ponto-car/actions/runs/46975547654), concluída em 02/12/2026 e confirmada em 03/12/2026, aprovou também estas correções e o original sintético com exatamente 12 MiB: 37 testes unitários, 2 smoke tests e 8 testes de integração passaram. O teste HTTP enviou os 12 MiB diretamente ao Storage e confirmou as variantes produzidas. Isto comprova a arquitetura na pilha descartável; não constitui medição da latência ou memória numa função Vercel real.

Permanecem pendentes a validação final do gestor em navegador, a revisão de segurança completa do estado final, capturas e repetição da CI sobre a entrega integral. Codex Security está em curso, sem conclusão de segurança emitida. Context7 foi consultado para Sharp e Supabase. Não foram alterados recursos Supabase remotos, domínio ou produção. MFA TOTP/AAL2 continua obrigatório antes do lançamento comercial.

## Fontes consultadas

- [Supabase changelog](https://supabase.com/changelog.md): CLI 3.4.0/config.jsonc já compatível com a CI existente.
- [Storage access control](https://supabase.com/docs/guides/storage/security/access-control) e [downloads privados](https://supabase.com/docs/guides/storage/serving/downloads).
- [Sharp constructor](https://sharp.pixelplumbing.com/api-constructor/), [resize](https://sharp.pixelplumbing.com/api-resize/) e [output](https://sharp.pixelplumbing.com/api-output/), consultados via Context7 para 0.35.5.
- [Next 15 Route Handlers](https://nextjs.org/docs/15/app/getting-started/route-handlers-and-middleware).
- [Vercel Functions limits](https://vercel.com/docs/functions/limitations): payload padrão 4,5 MB; opção 20 MiB depende de configuração/plano; proposta não depende dessa opção. Hobby com Fluid Compute documenta 2 GB e até 300 segundos; confirmar configuração efetiva no futuro Preview, sem a alterar nesta fase.
