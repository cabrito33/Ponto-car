# Evidências de navegador — PR #1

19-11-2026, código da aplicação em `e3b4ed6`; Chromium 159.0.8154.6, Playwright 1.65.1. [Resultados JSON](browser-results.json): 12 testes, 56 visitas a páginas, zero erros/warnings de consola, exceções ou recursos falhados. Suite: `tests/browser-review.test.cjs`.

Nos painéis seguintes, larguras da esquerda para a direita: **320, 390, 768, 1440 px**. As capturas foram reduzidas proporcionalmente para composição, sem alterar o conteúdo do site.

![Homepage](overview-home.png)
![Catálogo](overview-stock.png)
![Ficha](overview-stock-mercedes-benz-c200-d-avantgarde-2015.png)

Exemplos dos controlos (capturas de região; os elementos fixos podem sobrepor-se à região no ponto de scroll):

- [Encomenda 320](320-servicos-viatura-sob-encomenda-controls.png)
- [Simulador 390](390-servicos-financiamento-controls.png)
- [Encomenda 768](768-servicos-viatura-sob-encomenda-controls.png)
- [Simulador 1440](1440-servicos-financiamento-controls.png)

## Reproduzir sem acrescentar dependências à aplicação

Com Node 24, executar os comandos habituais do README e iniciar o build em `127.0.0.1:3000`. Noutro terminal PowerShell:

```powershell
$qaRoot = Join-Path $env:TEMP 'pontocar-pr1-browser-qa'
npm install --prefix $qaRoot --no-save --package-lock=false playwright@1.65.1
node (Join-Path $qaRoot 'node_modules/playwright/cli.js') install chromium
$env:PLAYWRIGHT_MODULE = Join-Path $qaRoot 'node_modules/playwright'
$env:QA_OUTPUT = Join-Path $qaRoot 'results'
node --test tests/browser-review.test.cjs
```

Cada contexto bloqueia tráfego externo e devolve uma página de teste; o WhatsApp não recebe os dados. Há também um cenário explícito de popup bloqueado. A suite não testa entrega de mensagens, dispositivos físicos, Safari ou conformidade WCAG integral. `npm test`/CI continuam a executar os unitários sem exigir Playwright; esta suite é opcional e documenta a revisão funcional.
