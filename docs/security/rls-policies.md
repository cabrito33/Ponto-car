# Autorização do catálogo

| Recurso | Visitante e conta autenticada comum | Administrador ativo | Operador da base |
|---|---|---|---|
| Viaturas | Consultar publicadas | Criar, consultar, editar e arquivar; DELETE recusado | Eliminação supervisionada quando autorizada |
| Fotografias e objetos | Ler apenas variantes autorizadas, com viatura publicada | Operações controladas descritas abaixo; sem escrita direta nos buckets finais | Manutenção supervisionada pela Storage API |
| Equipamento | Ler nomes associados a pelo menos uma publicação e as suas associações visíveis | Gerir associações; nomes associados não podem ser renomeados diretamente | Gerir |
| Perfis de funcionários | Sem acesso à tabela | Sem acesso à tabela | Criar, desativar e atribuir funções |
| RPC de autorização | Conta autenticada consulta a própria autorização | Consulta a própria autorização | Gerir definição |

Cada tabela pública tem RLS e grants explícitos. A política administrativa usa a mesma autorização em `USING` e `WITH CHECK`. Uma conta com sessão válida continua sujeita às políticas. O estado administrativo é lido da tabela a cada pedido. JWT e metadados editáveis pelo utilizador não transportam privilégios do stand.

A autorização administrativa também verifica se o `session_id` do JWT pertence a uma sessão existente do utilizador, sem `not_after` vencido. Assim, terminar essa sessão retira privilégios aos pedidos diretos mesmo que alguém conserve o token ainda não expirado. As mutações de fotografias bloqueiam a sessão atuante durante a transação. O processador revalida o perfil do solicitante de trabalho já aceite, sem exigir que a sessão humana original permaneça aberta. Esta verificação segue a [documentação oficial de sessões Supabase](https://supabase.com/docs/guides/auth/sessions); políticas adicionais de inatividade/time-box do projeto exigem validação operacional própria antes do lançamento.

A RPC pública de verificação administrativa é `SECURITY INVOKER`; o helper de autorização consulta a identidade da sessão. As RPCs de gestão recebem identificadores e revisões, mas revalidam a autorização no servidor da base de dados. Os helpers privilegiados estão no schema `private`, com `search_path` controlado. O proprietário das migrations é uma conta de confiança. O schema privado deve ficar fora dos schemas expostos pela Data API.

## Fotografias — Fase 4

A migration incremental `20261126201149_photo_lifecycle.sql` substitui a escrita administrativa direta nas imagens e nos buckets finais por operações controladas. Não aplicar o antigo procedimento manual de inserir metadados para publicar bytes.

| Identidade | Preparação | Variantes finais | Metadados e operações |
|---|---|---|---|
| Visitante/conta comum | Sem acesso | Download apenas de fotografias autorizadas em viaturas publicadas | Apenas metadados públicos |
| Administrador ativo | Upload no caminho reservado, sem overwrite | Consulta privada; sem upload/substituição direta | Solicita operações; altera ordem/principal/alt através de RPC com revisão |
| Processador técnico | Download apenas da origem autorizada por lease | Insere e confirma variantes da geração ativa; limpa apenas caminhos reclamados | Finalização restrita; sem poderes gerais sobre catálogo, perfis ou equipamento |
| Operador PostgreSQL | Administração supervisionada | Manutenção autorizada pela Storage API | Provisionamento privado e revogação das identidades |

`private.photo_processors` nunca é exposta na Data API. A conta técnica não pode promover-se, nem adquire privilégios administrativos por ter um perfil inserido por engano. Cada finalização revalida solicitante, executor, sessão, geração, revisão e lease. As contas Auth e perfis relevantes são bloqueados durante a transação para serializar revogação concorrente.

O staging privado aceita até 12 MiB e os caminhos derivam de UUIDs. Originais nunca são públicos. O processador valida os bytes, gera WebP, lê novamente as saídas e verifica SHA-256 antes de finalizar. As variantes finais não podem ser substituídas por clientes. Assinaturas de URLs não são permitidas nas políticas; URLs antigos emitidos antes da migration podem subsistir até à expiração e exigem revisão operacional se existirem.

A autorização pública depende do estado atual da fotografia e da viatura. Arquivar retira acesso sem depender da limpeza. Retirar a publicação retorna à cópia privada retida. Remover revoga primeiro os metadados, deixando a remoção física para manutenção controlada. Rotas de entrega usam no-store e nosniff, sem cache partilhada de Next Image.

As funções públicas de transição são invoker; os helpers privilegiados privados têm autorização explícita e search_path vazio. Auditoria identifica o solicitante capturado pela base e separa o executor técnico. Clientes não escrevem no histórico.

A reconciliação pagina quatro listas independentemente. Limpeza exige antiguidade mínima de 24 horas, ausência de referências vivas e tombstone que impede associação posterior. Eliminações usam exclusivamente Storage API. Não há cron automático.

[Provisionamento e recuperação](../storage-lifecycle.md). A confirmação de segurança depende dos testes reais de Auth/PostgREST/Storage em pilha descartável; testes WASM com substitutos não são equivalentes.
