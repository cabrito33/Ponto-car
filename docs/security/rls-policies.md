# Autorização do catálogo

| Recurso | Visitante e conta autenticada comum | Administrador ativo | Operador da base |
|---|---|---|---|
| Viaturas | Consultar publicadas | Criar, consultar, editar, arquivar e eliminar | Gerir |
| Fotografias e objetos | Ler apenas imagens associadas no bucket de publicação, com viatura publicada | Gerir nos dois buckets do catálogo | Gerir |
| Equipamento | Ler nomes associados a pelo menos uma publicação e as suas associações visíveis | Gerir nomes e associações | Gerir |
| Perfis de funcionários | Sem acesso à tabela | Sem acesso à tabela | Criar, desativar e atribuir funções |
| RPC de autorização | Conta autenticada consulta a própria autorização | Consulta a própria autorização | Gerir definição |

Cada tabela pública tem RLS e grants explícitos. A política administrativa usa a mesma autorização em `USING` e `WITH CHECK`. Uma conta com sessão válida continua sujeita às políticas. O estado administrativo é lido da tabela a cada pedido. JWT e metadados editáveis pelo utilizador não transportam privilégios do stand.

A RPC pública é `SECURITY INVOKER`. A função privilegiada está no schema `private`, com `search_path` vazio, sem parâmetros e com consulta limitada a `auth.uid()`. O proprietário da migration é uma conta de confiança. O schema privado deve ficar fora dos schemas expostos pela Data API.

## Fotografias

Os dois buckets são privados. O limite é 8 MiB por objeto, com JPEG, PNG ou WebP. Usar UUIDs novos e o formato `<vehicle-id>/<image-id>.<ext>`. O futuro gestor deve validar o conteúdo binário, remover EXIF e gerar a extensão a partir da imagem decodificada. O nome dado pelo utilizador nunca entra no caminho.

1. Criar a viatura em rascunho, gerar o UUID da foto, carregar para `vehicle-drafts` e inserir os metadados.
2. Depois da aprovação da fotografia, copiar os bytes para `vehicle-published` com o mesmo caminho. Confirmar a cópia pela Storage API. Atualizar o bucket nos metadados e publicar a viatura. Uma cópia sem associação continua privada.
3. Para retirar uma imagem, retirar primeiro a associação pública ou arquivar a viatura e depois remover os bytes pela Storage API. A página serve imagens por uma rota sem cache partilhada. A política pública permite apenas download e impede que o visitante emita URLs assinados que sobrevivam ao arquivo. Configurar os uploads com cache-control de zero segundos. Uma imagem já descarregada pode permanecer com o destinatário.
4. Para eliminar uma viatura, inventariar primeiro os objetos, arquivar, apagar por Storage e só depois eliminar a linha. Em caso de falha, repetir a remoção dos caminhos pendentes. Uma rotina de reconciliação futura deve comparar bucket/caminho com os metadados, aguardar um período de segurança para uploads em curso e rever a lista antes de eliminar órfãos. Nesta fase não existe limpeza automática.

Os testes em `tests/supabase.integration.cjs` utilizam Auth, PostgREST, Storage e a aplicação Next por HTTP. O runner cria contas efémeras e uma viatura técnica identificada por UUID. O teste exige uma pilha local descartável.
