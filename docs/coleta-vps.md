# Coleta automática na VPS

Pedido de 19/11/2026: atualizar Câmara e Senado para todos, sem computador pessoal.

## Decisão

Um contêiner exclusivo executa os coletores Python existentes quatro vezes por dia (00h30, 06h30, 12h30, 18h30 em Brasília). Docker reinicia o agendador após reinício do servidor. Não depende de login SSH, cron do computador, n8n ou automações do Sites.

Cada execução prepara e valida um lote fora do diretório publicado. Após sucesso, grava uma edição imutável em datasets/releases e troca atomicamente current.json. A interface resolve esse manifesto uma vez por carregamento e mantém todos os arquivos na mesma edição. Falhas preservam a edição anterior e seus horários reais. status.json informa tentativas e próxima execução, separadamente da atualização bem-sucedida.

## Plano

- [x] Testar publicação atômica e preservação da edição em falha.
- [x] Implantar publicador/agendador isolados, sem chave de IA.
- [x] Servir edições pela API e ligar todos os leitores de JSON à edição selecionada.
- [x] Executar coleta completa real, verificar dados e datas públicas.
- [x] Publicar frontend e conferir Câmara, Senado, despesas e cabeçalho.
- [x] Documentar operação, logs, limites e evidências.

## Retenção e limites

Manter pelo menos três edições e todas as edições dos últimos dois dias. Remover somente diretórios de edições criados pelo publicador, nunca a edição apontada pelo manifesto. Um navegador aberto por mais de dois dias pode precisar recarregar. O coletor tem limite de CPU e memória e não monta o segredo de IA nem diretórios acadêmicos. Atualização da fonte oficial pode demorar; horário de coleta não é horário do ato legislativo.

## Resultado verificado

Sites versão 17, commit de interface `ac953e9edcdee79ecd6991389a021068650fec04`. Edição real `20261119T205356414311Z`, validada em 19/11/2026 às 17h53 em Brasília. CORS e conteúdo das datas públicas conferidos contra o manifesto. O navegador mostrou Câmara 17h53, Senado 17h52, 9.122 deliberações da Câmara, 74 do Senado, despesas com data da nova coleta e Hoje no Congresso com 28 matérias da Câmara e 45 do Senado. A captura está em `var/atualizacao-vps.jpg`.

Onze testes passaram e a auditoria estática estrita não apontou erros. A primeira tentativa real falhou no formato da UF do Senado, preservou a edição anterior e permaneceu no histórico. A leitura alternativa usa o campo oficial Mandato.UfParlamentar e tem teste de regressão. Após a correção, a coleta completa passou. O reinício do agendador manteve a edição e a próxima execução às 18h30. Isso comprova configuração persistente e coleta real; não se afirma que vários ciclos futuros já tenham sido observados.

Os 11 contêineres anteriores preservaram datas de início. O chatbot acadêmico respondeu saudável e o chat do Observatório continuou com modelo configurado. `var/coleta-vps-verificacao.json` registra essas conferências sem credenciais.
