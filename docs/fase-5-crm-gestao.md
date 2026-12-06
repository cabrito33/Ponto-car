# Fase 5C.2A — Clientes, oportunidades e triagem

Em **Contactos**, o administrador pode abrir uma ficha ou criar um cliente com a primeira oportunidade. A criação exige a pesquisa prévia de canais coincidentes. Qualquer decisão de partilhar um canal é explícita. A ficha mostra os dados guardados e as oportunidades associadas e permite editar o contacto ou criar uma oportunidade adicional.

Em **Oportunidades**, a ficha permite editar a viatura e o responsável de um negócio aberto. Uma oportunidade equivalente só é criada depois de confirmação explícita. O PostgreSQL decide a equivalência, a elegibilidade do responsável e a compatibilidade da viatura.

Em **Pedidos**, a ficha mostra os dados submetidos e os detalhes da retoma ou do test-drive enquanto o pedido está pendente. É possível criar um cliente ou selecionar um cliente com pelo menos um canal coincidente. A aceitação permite criar uma oportunidade ou selecionar uma oportunidade aberta compatível do cliente escolhido. A rejeição exige confirmação e a RPC remove os dados submetidos. Uma operação bem-sucedida volta a carregar a ficha, e a navegação seguinte consulta as listas e os indicadores atualizados.

As fichas exigem autorização de CRM em AAL2 no servidor. As operações passam por um POST com validação de origem e corpo limitado, usam a sessão do administrador e delegam toda a escrita nas RPCs existentes. Os URLs das fichas contêm apenas IDs. A interface esconde a ficha e os formulários se uma operação devolver uma recusa de autorização.

Durante uma falha de transporte, **Repetir o pedido** reenvia o mesmo conteúdo, incluindo UUID ou revisão, enquanto a ficha estiver aberta. Se a revisão divergir, **Atualizar dados guardados** carrega a nova versão sem limpar o rascunho. Compare os valores antes de escolher **Usar a revisão atual e manter o rascunho**. Nas edições, as RPCs não têm recibo de idempotência. Uma resposta perdida após a gravação pode surgir como conflito na repetição. Compare o estado guardado antes de voltar a gravar.

## Limites dos contratos atuais

- O diretório de administradores não está acessível à aplicação. É possível manter a atribuição, atribuir ao próprio, remover o responsável ou indicar o UUID conhecido de outro administrador. A RPC valida a elegibilidade.
- A edição suporta um email e um telefone. A interface apresenta todos os canais existentes e bloqueia a edição de fichas com vários canais do mesmo tipo para evitar a sua remoção.
- A pesquisa exata de candidatos devolve até 25 contactos. Um pedido cuja viatura obrigatória deixou de estar ligada continua consultável e pode ser rejeitado.

Os testes de navegador usam o Supabase descartável, duas sessões administrativas com TOTP real para o conflito e dados fictícios. Cobrem criação, edição, duplicados, partilha de canal, oportunidade equivalente, triagem, falha após commit, AAL1, revogação, teclado e larguras de 320, 390, 768 e 1440 px.
