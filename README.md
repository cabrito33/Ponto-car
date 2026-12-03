# Ponto Car Website

Protótipo do website **Ponto Car** (Amadora, Portugal), com identidade premium dark preservada. O modo padrão apresenta o catálogo de demonstração. O modo Supabase consulta apenas viaturas publicadas no projeto configurado. Não existe backend de pedidos.

## Identidade Visual & Design System
- **Cor Principal:** Vermelho Ponto Car (`#E01F29`, `--brand`).
- **Neutros:** Preto (`#060607`), grafite (`#131316`), texto (`#F4F2EF`) e cinzento (`#A7ABB2`).
- **Verde:** Usado exclusivamente no canal WhatsApp oficial (`#25D366`).
- **Assinatura Visual:** O motivo do "Ponto" vermelho (título do hero `Que carro procura●`, marcadores de secção, indicador de status ativo, orbe de luz no hero, botões com ponto de avanço).
- **Tipografia:** `Outfit` (Headings com peso 700-900) e `Inter` (Corpo de texto) via `next/font/local`. Os ficheiros WOFF2 latinos e as licenças OFL estão em `app/fonts`.

## Origem das Fotografias & Placeholders
- **Fotos Reais do Stand:** Extraídas diretamente das fotografias fornecidas pelo stand com matrícula "PONTO CAR" em `/public/placeholders/`:
  - `opel-astra.jpg` (Opel Astra 1.6 CDTI Dynamic 2017)
  - `vw-up.jpg` (VW Up! 1.0 BMT Move 2013)
  - `mercedes-c200.jpg` (Mercedes-Benz C 200 d 2015)
  - `vw-sharan.jpg` (VW Sharan 2.0 TDI Confortline 2010)
- **Fotos de Placeholders:** Fotografias profissionais de alta resolução de viaturas reais descarregadas livres de direitos de Unsplash (`public/placeholders/` e `public/images/services/`) com enquadramento proporcional 4:3 consistente. Serão substituídas progressivamente pelas fotografias das viaturas reais à medida que derem entrada no stand.
- **Logótipo:** Imagem oficial `public/logo.png`.

## Backend e catálogo

Consulte [as decisões e os resultados da fase 2](docs/fase-2-backend.md), [o modelo relacional](docs/database-schema.md), [a configuração local e de Preview](docs/supabase-setup.md) e [as políticas de acesso](docs/security/rls-policies.md).

## Informação e validação

Contactos centralizados em `src/config/site-config.ts`, publicados na [fonte oficial](https://www.pontocar.pt/contactos), consultada em 18-11-2026: +351 912 339 030, vendas@pontocar.pt, Rua Comandante Ramiro Correia Nº2C Loja, 2700-206 Amadora. Continuam sujeitos a confirmação pelo proprietário. Horários, histórico, condições comerciais e textos jurídicos carecem de validação.

Consulte [a auditoria da fase 1](docs/auditoria-fase-1.md) para decisões, testes, riscos e pendências. As atribuições de origem/licença das fotografias acima são documentação herdada, não foram revalidadas nesta fase e não comprovam disponibilidade atual.

## SEO e ambiente

Copie `.env.example` para `.env.local` se precisar de configurar `NEXT_PUBLIC_SITE_URL`. Use a origem validada do protótipo. Sem essa variável, a compilação usa `https://$VERCEL_URL`, depois `https://$VERCEL_PROJECT_PRODUCTION_URL`; sem contexto de alojamento usa localhost apenas para execução local. A configuração pública não deve conter segredos. Valores inválidos impedem a compilação.

Todas as páginas têm `noindex,nofollow` nos dois modos e o sitemap está vazio. Uma futura autorização de lançamento exige uma alteração explícita no código.

A mudança futura para `https://pontocar.pt` exige validação do domínio pelo proprietário, stock real validado, revisão jurídica e atualização deliberada da configuração de indexação. Não basta mudar o URL. Esta PR não altera domínios nem efetua deploy.

## Funcionalidades sem backend

Os três formulários validam campos e abrem uma mensagem preparada no WhatsApp. O visitante tem de enviar manualmente; não existe confirmação de receção. Os dados não são persistidos pelo site, mas passam no URL ao WhatsApp quando se continua.

Favoritos e comparação (até três viaturas) estão disponíveis em `/selecionadas`. A seleção existe apenas em memória e mantém-se entre navegações internas; recarregar/fechar a página apaga-a. Não utiliza cookies nem armazenamento persistente.

## Como Executar Localmente
Use Node.js 24 (CI: 24.20.0) e instale a árvore fixada no lockfile:
```bash
npm ci
```

```bash
npm run dev
```
O servidor de desenvolvimento iniciará em `http://localhost:3000`.

Para gerar o build de produção:
```bash
npm run build
npm run start
```
## Verificação

```bash
npm run lint
npx next typegen
npx tsc --noEmit
npm test
npm run build
npm audit
npm audit --omit=dev
# Noutro terminal, depois do build:
npm run start -- --hostname 127.0.0.1
npm run test:smoke
```

`test:smoke` verifica respostas HTTP/HTML e imagens, não substitui testes num navegador. Pode definir `TEST_ORIGIN` para outra porta local. A imagem Open Graph estática pode ser regenerada com `node scripts/generate-og.cjs` usando o Sharp já instalado.

O workflow `.github/workflows/verify.yml` repete estas verificações nas PRs para `main`, incluindo smoke HTTP. As auditorias ficam no resumo e num artefacto JSON mesmo quando falham; qualquer vulnerabilidade reportada bloqueia o job. Actions fixadas por SHA, acesso apenas de leitura e sem credenciais persistidas no checkout.

## Administração do inventário

[Manual do proprietário](docs/manual-administracao.md) · [Arquitetura, permissões e testes da Fase 3](docs/fase-3-admin.md).

## Fotografias (Fase 4 em implementação)

[Desenho e estado](docs/fase-4-fotografias.md) · [Processamento e medições sintéticas](docs/image-processing.md) · [Storage, credenciais e recuperação](docs/storage-lifecycle.md).

A PR #4 permanece em rascunho até concluir a validação integrada. Os buckets permanecem privados; originais são enviados diretamente para staging e não atravessam o payload de uma função Vercel. A identidade técnica é configurada exclusivamente no servidor e não recebe poderes administrativos gerais. O modo demonstração continua a dispensar credenciais. MFA TOTP/AAL2 mantém-se obrigatório antes do lançamento comercial.
