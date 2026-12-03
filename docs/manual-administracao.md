# Manual do inventário Ponto Car

1. Abra `/admin/login` e introduza o email e a palavra-passe da sua conta de funcionário. Em demonstração, o acesso está desativado. Se perder o acesso, contacte o operador responsável pelas contas.
2. Em **Resumo**, consulte a distribuição das viaturas. O valor anunciado soma os preços das viaturas disponíveis e publicadas. Selecionar um indicador abre o inventário correspondente.
3. Escolha **Adicionar viatura**. Preencha os dados da matrícula, as características e o preço. Indique a garantia apenas quando confirmada. Selecione os equipamentos existentes e escreva os novos, um por linha. Escolha **Guardar rascunho**.
4. Abra o anúncio através do nome da viatura em **Viaturas**. **Pré-visualizar ficha guardada** apresenta os dados já gravados e as fotografias existentes. As alterações ao formulário só ficam gravadas quando escolhe **Guardar alterações**.
5. Para alterar um preço, introduza o novo valor em **Preço (€)**. Preencha **Preço anterior (€)** apenas quando aplicável. O endereço do anúncio mantém-se.
6. Para publicar, confirme os dados e os direitos das fotografias. Em **Estado de publicação**, escolha **Publicado**, guarde e confirme. Uma fotografia privada de rascunho continua privada após publicar a viatura. A publicação das fotografias é uma operação explícita no gestor descrito abaixo.
7. Para reservar ou assinalar venda, altere **Estado comercial** para **Reservado** ou **Vendido**. A ficha publicada continua acessível pelo endereço, mas sai da listagem de disponíveis.
8. Para retirar um anúncio, escolha **Rascunho** ou **Arquivado** e confirme. Para repor um anúncio arquivado, guarde primeiro como rascunho. Depois reveja-o antes de publicar.
9. Se surgir um conflito, guarde uma cópia do texto que introduziu e volte a abrir a ficha. Compare a última versão antes de repetir a alteração. Em **Atividade**, filtre pelo identificador da viatura e abra um registo para comparar os valores.
10. Escolha **Terminar sessão** quando acabar, sobretudo em dispositivos partilhados.

## Fotografias — Fase 4 em validação

Este fluxo está em desenvolvimento na PR #4 e ainda não deve ser usado para lançar o catálogo comercial.

1. Crie e guarde primeiro a viatura como rascunho. Guarde ou resolva alterações pendentes da ficha antes de trabalhar na galeria.
2. Na secção de fotografias, escolha ficheiros ou arraste-os para a área indicada. Aceitam-se JPEG, PNG e WebP sem animação, até 12 MiB por ficheiro e 30 fotografias por viatura. Uma reserva pendente pode ocupar uma vaga.
3. Acompanhe cada transferência e aguarde o processamento. Transferência concluída não significa fotografia publicada. Se falhar, consulte a mensagem e use a opção de repetir/retomar; não recrie imediatamente o mesmo upload.
4. Organize a galeria por arrasto ou pelos botões de subir/descer. Escolha a principal e escreva um texto alternativo curto e descritivo para cada imagem. Guarde a ordem, a principal e os textos.
5. Publique explicitamente as fotografias prontas. Só serão acessíveis ao público quando a própria viatura também estiver publicada.
6. **Retirar publicação** volta a tornar a fotografia privada. **Remover** retira-a da galeria após confirmação. Estas ações têm efeitos diferentes; a limpeza física dos objetos pode ficar pendente.
7. Se outra sessão alterar a viatura ou a galeria, não repita a gravação cegamente. Preserve o texto que introduziu, volte a abrir a ficha e compare os dados atuais.
8. Fotografias anteriores a esta fase exigem reprocessamento. Arquivar a viatura retira o acesso público; restaurar para rascunho não republica automaticamente as fotografias.

A reconciliação começa por uma simulação e destina-se a manutenção supervisionada. Não executar eliminações em ambiente comercial sem autorização e revisão do relatório de candidatos. Objetos associados devem permanecer protegidos.
