# Revisão de Segurança HTTP e Processamento — Fase 4

Data: 2026-12-03  
Branch: `codex/fase-4-fotografias` (commit base analisado: `ffb1390`, CI Run [47160476018](https://github.com/cabrito33/Ponto-car/actions/runs/47160476018))

## Âmbito analisado

- `src/lib/photos/process.ts`
- `src/lib/photos/bytes.ts`
- `src/lib/photos/worker.ts`
- `src/lib/photos/processor-client.ts`
- `src/lib/photos/http.ts`
- `src/lib/photos/server-ops.ts`
- `src/lib/photos/contracts.ts` e `src/lib/photos/reconcile.ts` (suporte direto às rotas)
- Rotas administrativas: `app/admin/fotos/[id]/route.ts`, `app/admin/reconciliacao/api/route.ts`, `app/admin/viaturas/[id]/fotos/route.ts`, `app/admin/viaturas/[id]/fotos/operacoes/route.ts`
- Rota pública de entrega: `app/media/vehicles/[vehicle]/[file]/route.ts`

## Resumo da verificação

| Domínio | Estado | Evidência principal |
|---|---|---|
| Autorização | Conforme | `requireAdminApi()` (`http.ts:18-28`) e `requireAdmin()` (`admin.ts:29-37`) validam `auth.getUser()` + `is_catalog_admin()`. `processorClient` (`processor-client.ts:13-25,55-63`) seleciona `PHOTO_PUBLISHER_*` apenas para `op.kind === 'publish'` e `PHOTO_PROCESSOR_*` para processamento/limpeza; a rota pública usa `publicClient()` (`anon`) com RLS. |
| IDOR | Conforme | `server-ops.ts:44-189` valida `vehicleId` como UUID e vincula `operationId` a `vehicleId` via `operation(value, id, vehicleId)` (`contracts.ts:80-87`). `app/admin/fotos/[id]/route.ts:10-14` e `app/media/vehicles/[vehicle]/[file]/route.ts:13-28` validam UUIDs e restringem por estado (`ready`/`published` e `published` em `vehicle-published`). |
| CSRF | Conforme | As rotas de mutação (`app/admin/reconciliacao/api/route.ts:22`, `app/admin/viaturas/[id]/fotos/operacoes/route.ts:16`) executam `verifySameOrigin(request)` (`http.ts:10-16`) e `readJsonBody` (`http.ts:30-42`) com `Content-Type: application/json` estrito. |
| Exposição de credenciais | Conforme | `processor-client.ts` é `server-only`, nunca expõe `PHOTO_PROCESSOR_*`, `PHOTO_PUBLISHER_*` nem tokens ao cliente; `jsonError` (`http.ts:48-54`) devolve apenas códigos e mensagens mapeados em `PhotoError`. |
| Validação de ficheiros e limites de memória | Conforme | `readBounded` (`bytes.ts:5-22`) impõe teto real de bytes em streaming sem confiar apenas em `Content-Length`. `processPhoto` (`process.ts:8-78`) valida assinatura binária, MIME, cabeçalho WebP pré-descodificação (`inspectWebpHeader`), rejeita APNG (`acTL`) e exige `IEND`, limita a 12 MiB / 40 MP / 12 000 px / 20s e remove metadados EXIF/GPS. |
| Integridade dos bytes | Conforme | `worker.ts:61-63` re-descarrega os objetos gravados e valida tamanho, MIME `image/webp` e SHA-256 via `verifyBytes` (`bytes.ts:47-51`) antes de `photo_finish`. Ambas as rotas de entrega (`app/admin/fotos/[id]/route.ts:28`, `app/media/vehicles/[vehicle]/[file]/route.ts:39`) verificam o manifesto antes de responder. |
| Cache privada | Conforme | `mediaHeaders` (`contracts.ts:10`) define `Cache-Control: private, no-store` e `X-Content-Type-Options: nosniff` em todas as respostas JSON e binárias (incluindo erros 404/503). `storageReader` (`bytes.ts:34-36`) usa `cache: 'no-store'` e `cacheNonce`. |
| Recuperação após falhas | Conforme | `worker.ts:42-78` usa transporte de recuperação independente (`recover()`, timeout de 4s) para `photo_fail` e `photo_status`, preservando `ready` em respostas perdidas de `photo_finish`. `reconcile.ts:226-248` e `app/admin/reconciliacao/api/route.ts:31-38` preservam resultados de limpeza mesmo quando o diagnóstico seguinte falha. |

## Achados

Não foram identificadas vulnerabilidades de severidade Crítica, Alta, Média ou Baixa no código analisado.

### Notas informativas (sem impacto de vulnerabilidade)

1. **Entrega pública sem cache partilhada (`app/media/vehicles/[vehicle]/[file]/route.ts:40-42`)**  
   - **Severidade**: Informativa  
   - **Observação**: A rota pública devolve `Cache-Control: private, no-store`, obrigando cada visualização a consultar o estado RLS e o Storage. Esta decisão garante revogação imediata após retirada/remoção de fotografias, representando apenas um compromisso operacional de latência/custo em tráfego elevado.

## Conclusão sobre prontidão para merge técnico

Com base na auditoria SQL concluída (`docs/security/fase-4-review-sql.md`), na revisão das rotas HTTP e módulos de processamento de fotografias documentada neste relatório (sem vulnerabilidades abertas) e na aprovação integral da execução da CI [47160476018](https://github.com/cabrito33/Ponto-car/actions/runs/47160476018) (`verify`, `database` e `Vercel`), a PR #4 encontra-se **tecnicamente pronta para merge**, mantendo-se pendente apenas a decisão humana de aprovação/merge e o provisionamento manual das credenciais (`PHOTO_PROCESSOR_*` com `publication_only=false` e `PHOTO_PUBLISHER_*` com `publication_only=true` em `private.photo_processors`) antes da ativação em ambiente comercial.
