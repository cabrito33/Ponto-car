# Modelo do catálogo

A migration inicial está em `supabase/migrations/20261124191511_catalog.sql`. A base começa vazia. A matrícula é representada pelo ano e mês da primeira matrícula. O modelo conserva cilindrada, emissões, potência, versão, livro de revisões, IVA, descrição e data de entrada usados pela interface `Car`.

```mermaid
erDiagram
  AUTH_USERS ||--o| STAFF_PROFILES : identifica
  VEHICLES ||--o{ VEHICLE_IMAGES : apresenta
  VEHICLES ||--o{ VEHICLE_FEATURES : possui
  FEATURES ||--o{ VEHICLE_FEATURES : classifica
  STORAGE_BUCKETS ||--o{ STORAGE_OBJECTS : contem
```

| Entidade | Chaves e regras |
|---|---|
| `vehicles` | UUID, slug único, preço em euros `numeric(12,2)`, quilómetros não negativos, mês 1–12, estados comerciais e editoriais independentes |
| `vehicle_images` | FK com eliminação em cascata, texto alternativo obrigatório, posição, máximo de uma capa por viatura, caminho único em cada bucket |
| `features` | UUID e nome único sem distinção de maiúsculas |
| `vehicle_features` | PK composta pelas duas FKs. Uma associação por equipamento e viatura |
| `staff_profiles` | PK partilhada com `auth.users.id`. Perfil inicialmente inativo e com função `staff` |
| `storage.objects` | A ligação a `vehicle_images` é lógica, pelo par bucket/caminho. As operações sobre bytes passam pela Storage API |

`created_at` regista a entrada. Triggers atualizam `updated_at` e atribuem `published_at` na transição para publicado. Arquivar limpa essa data. O histórico de manutenção é um resumo público opcional validado pelo stand. Não incluir nomes de antigos proprietários, matrículas de terceiros ou documentos internos. A garantia fica nula até validação. Fotos têm desempate por UUID quando a posição coincide. Há índices para as FKs, a capa única, a pesquisa de catálogo e o slug.

O catálogo lista apenas disponíveis. Uma ficha publicada pode continuar acessível como reservada ou vendida. Arquivar retira também o acesso público aos metadados da imagem e aos bytes na origem.

## Extensão de fotografias da Fase 4

A migration `20261126201149_photo_lifecycle.sql` acrescenta estados legacy/ready/published, miniatura e manifesto de variantes (hash, dimensões, tamanho e versão). As imagens legadas ficam privadas até reprocessamento. O índice de principal única mantém-se; alterações relevantes participam no contador de revisão monotónico e na auditoria.

`photo_operations` vincula UUID idempotente, viatura, fotografia, solicitante, finalidade, revisão, geração, lease e executor. As transições passam por RPCs; não há escrita livre dos clientes. Tabelas privadas guardam identidade técnica, drafts retidos, caminhos retirados e reclamações de limpeza. O catálogo não expõe estes registos internos.

```mermaid
erDiagram
  AUTH_USERS ||--o| PHOTO_PROCESSORS : autoriza_operador
  VEHICLES ||--o{ PHOTO_OPERATIONS : delimita
  VEHICLES ||--o{ VEHICLE_IMAGES : apresenta
  VEHICLE_IMAGES ||--o| PHOTO_DRAFTS : conserva
  PHOTO_OPERATIONS }o--|| AUTH_USERS : solicitante
```

A relação com bytes permanece lógica e não transacional: uma linha SQL não garante uma cópia Storage. Finalizações exigem verificação explícita; falhas e respostas desconhecidas são recuperadas pelo mesmo ID. [Ciclo de vida](storage-lifecycle.md).
