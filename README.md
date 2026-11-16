# Ponto Car Website

Website oficial do stand automóvel **Ponto Car** (Amadora, Portugal) — Pinheiro & Barradas Lda (NIF 519369491).

## Identidade Visual & Design System
- **Cor Principal:** Vermelho Ponto Car (`#E30613`, `--brand`).
- **Neutros:** Preto quente (`#0E0E10`), Grafite (`#1A1A1E`), Off-White (`#F6F5F3`) e Branco (`#FFFFFF`).
- **Verde:** Usado exclusivamente no canal WhatsApp oficial (`#25D366`).
- **Assinatura Visual:** O motivo do "Ponto" vermelho (título do hero `Que carro procura●`, marcadores de secção, indicador de status ativo, orbe de luz no hero, botões com ponto de avanço).
- **Tipografia:** `Outfit` (Headings com peso 700-900) e `Inter` (Corpo de texto) via `next/font/google`.

## Origem das Fotografias & Placeholders
- **Fotos Reais do Stand:** Extraídas diretamente das fotografias fornecidas pelo stand com matrícula "PONTO CAR" em `/public/placeholders/`:
  - `opel-astra.jpg` (Opel Astra 1.6 CDTI Dynamic 2017)
  - `vw-up.jpg` (VW Up! 1.0 BMT Move 2013)
  - `mercedes-c200.jpg` (Mercedes-Benz C 200 d 2015)
  - `vw-sharan.jpg` (VW Sharan 2.0 TDI Confortline 2010)
- **Fotos de Placeholders:** Fotografias profissionais de alta resolução de viaturas reais descarregadas livres de direitos de Unsplash (`public/placeholders/` e `public/images/services/`) com enquadramento proporcional 4:3 consistente. Serão substituídas progressivamente pelas fotografias das viaturas reais à medida que derem entrada no stand.
- **Logótipo:** Imagem oficial `public/logo.png`.

## Factos a Confirmar com o Stand (Placeholders Explícitos)
Em cumprimento das diretrizes de rigor (nada de factos inventados), os seguintes dados foram assinalados como `[A confirmar com o stand]` em `src/config/site-config.ts`:
1. Morada exata em Amadora (a anterior morada fictícia foi removida).
2. Horário formal de funcionamento de segunda a sábado.
3. Endereço de email institucional.
4. Ano de fundação / histórico institucional.

## Como Executar Localmente
```bash
npm run dev
```
O servidor de desenvolvimento iniciará em `http://localhost:3000`.

Para gerar o build de produção:
```bash
npm run build
npm run start
```
"# Ponto-car" 
