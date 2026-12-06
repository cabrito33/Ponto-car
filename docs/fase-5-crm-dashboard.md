# Fase 5C.1 — Dashboard e listas do CRM

O dashboard e as listas consultam os dados do CRM através da sessão AAL2 já exigida pela aplicação e pelo PostgreSQL. Nesta fase a interface é de leitura. Os indicadores abrem listas com os mesmos filtros. A agenda de próximas marcações apresenta apenas test-drives confirmados com horário futuro. Os pedidos de marcação por confirmar aparecem separadamente.

A pesquisa de contactos (nome, email e telefone), pedidos (nome e viatura) e oportunidades (contacto e viatura) usa POST. Os termos ficam no corpo do pedido do navegador e fora do URL e do histórico de navegação. Os filtros de estado, tipo, origem e âmbito são validados no servidor. A pesquisa trata os caracteres especiais como texto literal.

As listas apresentam 25 registos por página, com contagem exata dos resultados e um limite de 500 páginas consultáveis. A paginação mantém a última pesquisa submetida. Um novo pedido limpa os resultados enquanto carrega e ignora respostas de pedidos anteriores. Uma recusa de autorização limpa também o termo de pesquisa. O dashboard sinaliza falhas parciais e mantém os resultados das consultas que continuam disponíveis.

A CI usa Supabase descartável, um fator TOTP de teste e dados fictícios. Os cenários abrangem pesquisa e paginação com mais de 200 contactos, indicadores, marcações passadas, falhas de consulta, desativação de perfil e larguras de 320, 390, 768 e 1440 px. O tempo médio de resposta e a taxa de conversão por período continuam reservados para uma fase posterior.
