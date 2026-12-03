# Processamento de fotografias

O módulo `src/lib/photos/process.ts` valida assinatura binária e MIME declarado, descodifica JPEG/PNG/WebP estáticos com Sharp e rejeita outros formatos. PNG animado é recusado também pela presença do chunk acTL. Sharp usa failOn warning, limite de 40 milhões de píxeis e quatro canais; máximo de 12 000 px por lado e 12 MiB de entrada. A orientação é corrigida antes de gerar WebP, sem preservar EXIF/GPS/XMP/ICC.

|Variante|Lado maior|Qualidade|Máximo de bytes|
|---|---:|---:|---:|
|Galeria|1920 px|82|4 MiB|
|Miniatura|640 px|80|1 MiB|

Não se ampliam imagens pequenas; as proporções são preservadas. As variantes são calculadas sequencialmente, com timeout de 20 segundos por variante. O chamador deve limitar concorrência e leases: o módulo isolado não constitui um limite global de processamento.

## Evidência inicial

`node --test tests/photo-processing.test.cjs`: cinco testes aprovados em 26/11/2026, incluindo orientação, ausência de metadados, MIME falsificado, corrupção, limites, WebP animado e PNG com acTL. TypeScript aprovado após correção de compatibilidade dos tipos Buffer.

A suíte foi entretanto alargada: os dez testes de processamento passaram novamente em 02/12/2026. A cobertura inclui também cabeçalhos WebP antes da descodificação, animações com um único frame, IEND terminal de PNG, remoção de XMP e hashes das variantes. Estes resultados não substituem a validação do fluxo administrativo completo.

A fixture sintética de cor uniforme, JPEG 2400×1200 com orientação e metadados técnicos, passou de 17 928 bytes para 3354 bytes na galeria e 442 bytes na miniatura. Estes valores não estimam a compressão de fotografias de automóveis: a textura uniforme comprime muito mais. Medições representativas e de desempenho do fluxo completo ainda pendentes.

## Limite de transporte

Originais de 12 MiB devem ser enviados diretamente ao Storage autenticado privado. O servidor recebe exclusivamente identificadores e metadados limitados, descarregando o objeto para processamento. Não aumentar Server Actions nem depender da opção Vercel paga de payloads maiores. A compatibilidade do fluxo completo será demonstrada nos testes de integração; o teste isolado deste módulo não a comprova.

## Medições sintéticas de 27/11/2026

Três imagens geradas programaticamente, 2400×1600, sem dados pessoais: gradiente (204652 → 20490 + 4482 bytes), textura (2885530 → 1033162 + 56018), ruído (3921516 → 1459206 + 96752). A soma representa galeria mais miniatura. Tempos locais de uma execução: 293/649/748 ms; não medem latência Vercel nem memória de pico. Resultados em `qa-fase-4/processing-lab.json`. Fotografias reais terão distribuição diferente.

Hipótese conservadora de planeamento: 30 fotografias por viatura e duas cópias retidas (draft/publicação), usando o exemplo sintético de ruído: cerca de 1,87/4,67/9,34 GB decimais para 20/50/100 viaturas. Pelo teto técnico de 4+1 MiB por fotografia, as mesmas quantidades podem atingir 5,86/14,65/29,30 GiB. Estes valores não são previsão de utilização média nem preço de serviço.

Originais pendentes até 12 MiB, operações falhadas, gerações anteriores e cópias órfãs acrescentam armazenamento. Sem manutenção, esse total pode crescer para além do inventário ativo. O período de segurança de 24 horas não é uma promessa de eliminação automática. Não foi contratado qualquer plano ou ativada tarefa automática.
