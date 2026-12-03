# Configurar um ambiente Ponto Car

## Demonstração

Com Node 24, executar `npm ci` e `npm run dev`. Omitir `CATALOG_MODE` ou escolher `demo`. O catálogo de demonstração e os formulários WhatsApp funcionam sem conta Supabase.

## Pilha local isolada

Usar Docker com containers Linux e as portas locais da CLI livres. O identificador deste projeto é `ponto-car-fase2`. A configuração está em `supabase/config.jsonc`. A CLI 3.4.0 aplica as migrations ao iniciar uma base vazia.

```sh
npx --yes supabase@3.4.0 start
npx --yes supabase@3.4.0 gen types typescript --schema public | sed 's/[[:blank:]]*$//' > src/lib/supabase/database.types.ts
```

Num terminal privado, consultar `supabase status` através da mesma CLI. Copiar apenas o URL local e a publishable key para `.env.local`, a partir de `.env.example`. Escolher `CATALOG_MODE=supabase` e reiniciar a aplicação. O catálogo deve começar vazio. A chave pública começa por `sb_publishable_`. HTTPS é obrigatório fora do loopback. Não partilhar a saída de status.

O job `database` reproduz os testes em Ubuntu. Para repetir numa pilha **descartável, inicialmente vazia**, executar o seguinte a partir da raiz em Linux. O teste cria utilizadores e linhas técnicas. A porta 3111 deve estar livre.

```sh
PONTOCAR_EPHEMERAL_TEST=1 node --test tests/supabase.integration.cjs
```

O runner elimina o ambiente quando termina. Para reinicializar manualmente uma base local de testes, verificar primeiro o identificador do projeto e o destino mostrado pela CLI. `npx --yes supabase@3.4.0 db reset` apaga os dados locais e reaplica as migrations. Guardar dados que precisem de sobreviver antes de escolher este passo.

## Projeto alojado e primeiro administrador

1. Com autorização do proprietário, criar um projeto vazio dedicado a Ponto Car e escolher região, plano e responsáveis. Confirmar a referência do projeto com o proprietário antes de qualquer ligação ou operação. Usar ambientes separados para testes e produção.
2. Na Data API expor `public`, manter `private` fora da lista e desativar grants automáticos a novas tabelas. Em Auth desativar inscrições públicas e anónimas, configurar URLs de redirecionamento restritas ao ambiente e ativar email/password para as contas autorizadas.
3. Num checkout dedicado, executar `npx --yes supabase@3.4.0 link --project-ref <referência-confirmada>`. Inspecionar o destino e a pré-visualização de `db push --remote --dry-run` antes de aplicar a migration aprovada. Nunca fazer reset de uma base remota.
4. Criar a conta verificada do funcionário através da administração Auth do projeto, com credencial única distribuída por canal privado. Confirmar a identidade e copiar o UUID da conta. Como operador no SQL Editor, executar a instrução abaixo com o UUID e nome confirmados. A aplicação não possui credenciais para executar este passo.

```sql
insert into public.staff_profiles (id, name, role, active)
values ('<UUID confirmado em Auth>'::uuid, '<nome confirmado>', 'admin', true);
```

5. Testar login e logout em `/admin/login`. Para retirar acesso, definir `active=false` no perfil pelo SQL Editor. A autorização é reavaliada mesmo que a sessão de Auth ainda exista.
6. Na Vercel, escolher **Preview** e o projeto de testes dedicado. Definir `CATALOG_MODE=supabase`, `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Fazer uma nova build normal da preview após mudar as variáveis, que incluem valores públicos incorporados na build. Manter a produção em demo até decisão do proprietário. A indexação está bloqueada no código em ambos os modos.

Rever definições de email, recuperação de conta, políticas de retenção, backups e acesso dos operadores antes de introduzir dados comerciais. A inclusão de serviços com custo depende de autorização do proprietário.

Documentação oficial consultada para esta implementação. [SSR e cookies no Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs), [Data API](https://supabase.com/docs/guides/api/securing-your-api), [Storage e controlo de acesso](https://supabase.com/docs/guides/storage/security/access-control), [changelog Supabase](https://supabase.com/changelog).

A Fase 3 acrescenta uma migration incremental para gestão transacional e auditoria. Confirmar o limite de login em Auth e rever o requisito de MFA antes de disponibilizar o painel comercial. [Operação da Fase 3](fase-3-admin.md)

## Identidades técnicas — Fase 4

Não aplicar estes passos a um projeto comercial durante a validação desta PR. No ambiente descartável, os testes provisionam as identidades automaticamente; num futuro Preview dedicado, cabe ao operador confirmar o projeto e executar o provisionamento.

1. Aplicar todas as migrations, incluindo photo_lifecycle e a separação de autoridade de publicação, e manter o esquema private fora dos esquemas Data API.
2. Criar duas contas Auth técnicas distintas, com palavras-passe aleatórias guardadas num gestor de segredos: uma para processamento/staging/limpeza (`PHOTO_PROCESSOR_*`) e outra para publicação (`PHOTO_PUBLISHER_*`). Não criar perfil staff_profiles para estas contas e não lhes atribuir função admin.
3. Confirmar os UUIDs das contas e inserir ambos exclusivamente em `private.photo_processors(user_id, publication_only)` através do operador da base, distinguindo os papéis pela coluna `publication_only`: `false` para a conta de processamento (`PHOTO_PROCESSOR_*`) e `true` para a conta de publicação (`PHOTO_PUBLISHER_*`). A tabela não tem permissões de escrita para clientes.
4. Configurar `PHOTO_PROCESSOR_EMAIL`, `PHOTO_PROCESSOR_PASSWORD`, `PHOTO_PUBLISHER_EMAIL` e `PHOTO_PUBLISHER_PASSWORD` apenas nas variáveis do servidor do ambiente correto. Não usar prefixo NEXT_PUBLIC, não guardar os valores em ficheiros versionados nem em comandos que os imprimam. Usar a publishable key do próprio projeto; não usar service_role na aplicação.
5. Executar os testes de privilégios negativos e o upload/publicação/retirada num ambiente isolado. Confirmar que um funcionário comum, um administrador humano, o processador e o publicador têm âmbitos diferentes (o processador não consegue publicar nem alterar fotografias aprovadas; o publicador está restrito à publicação).
6. Verificar os limites Auth do projeto para os logins técnicos. O cliente do servidor agrega logins concorrentes e usa cache temporária de token; falhas de configuração devem permanecer fechadas, sem fallback privilegiado.

**Riscos residuais identificados**: a separação reduz o impacto caso uma das identidades seja comprometida isoladamente, mas o compromisso simultâneo das duas credenciais técnicas restaura a capacidade completa de processamento e publicação; além disso, as credenciais técnicas continuam sujeitas a rotação periódica, revogação de sessões e limites de taxa do Supabase Auth.

Para revogação/rotação, consultar [Storage lifecycle](storage-lifecycle.md). Retirar membership técnico e revogar sessões antes de abandonar uma credencial. A atualização de configuração remota deve ser autorizada separadamente; não foi executada durante esta implementação.

A migration retira a visibilidade das imagens legacy. Antes de futura migração comercial, inventariar os objetos existentes e planear reprocessamento e validação visual. Não promover automaticamente fotografias antigas a conteúdo validado.
