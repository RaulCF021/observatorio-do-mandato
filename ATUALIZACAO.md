# Atualização automática na VPS — operação atual

Desde 19/11/2026, o contêiner `observatorio-coleta-1` coleta Câmara e Senado na VPS às **00h30, 06h30, 12h30 e 18h30, em Brasília**. Docker usa `restart: unless-stopped`; a agenda não depende do computador pessoal nem de uma sessão SSH. O agendamento antigo do Sites está desativado.

`schedule_data.py` mantém a agenda e o histórico de tentativas. `publish_data.py` copia a última edição para uma área temporária e chama `refresh_data.py`. Esse script coleta cadastro, presença, despesas, proposições, autorias, decisões, votos, orientações, mapas, tramitações e o boletim do dia. Só após as validações uma edição imutável entra em `datasets/releases/<id>`. A troca de `current.json` é atômica. Em erro, nenhuma data de sucesso é avançada e o lote anterior continua disponível.

O frontend do Sites resolve `https://observatorio-api.79.182.128.78.sslip.io/datasets/current.json` ao abrir a página. Todos os painéis, mapas, despesas e históricos usam a mesma edição durante aquele carregamento. Recarregar consulta a edição mais recente. A atualização dos dados não exige uma nova publicação do frontend. Os horários no cabeçalho vêm de `atualizacao.json` da edição efetivamente lida; a agenda/tentativa vem de `status.json`.

## Arquivos e isolamento

- Compose: `deploy/compose.observatorio.yaml` dentro do release na VPS.
- Coletores: diretório `jobs/` do release, montado somente para leitura.
- Dados: subdiretório `datasets/` do volume persistente do Observatório.
- Publicação atual: `current.json`; tentativas: `status.json` e `attempts.jsonl`.
- Edições completas: `releases/`. Manter pelo menos três edições e todas dos últimos dois dias.
- O coletor tem 0,75 CPU e 1,5 GiB de memória como limites. Ele não recebe a chave de IA nem monta dados do chatbot acadêmico.

## Operação

No servidor, consultar logs com `docker logs --tail 100 observatorio-coleta-1`. Para solicitar uma coleta antecipada, executar `docker exec observatorio-coleta-1 touch /datasets/.run-now`; o agendador verifica esse pedido em até um minuto. Pedidos durante uma coleta ficam para depois dela. O bloqueio de arquivo impede duas instâncias do agendador de publicar ao mesmo tempo.

Uma falha é registrada e a próxima tentativa automática ocorre no horário da agenda. Os clientes HTTP fazem suas próprias tentativas curtas. Se o processo for interrompido, a inicialização registra a interrupção e conserva a última edição publicada. Não alterar datas manualmente, não apagar falhas para aparentar sucesso e não executar limpeza global de Docker.

Na implantação, a primeira tentativa falhou porque um registro do Senado passou a informar UF em `Mandato.UfParlamentar`. A leitura foi ajustada e testada, mantendo a falha no histórico. A coleta seguinte publicou a edição `20261119T205356414311Z`: Câmara às 17h53, Senado às 17h52, validação às 17h53 de 19/11/2026, em Brasília. A contagem de registros do cadastro pode variar durante trocas de titulares/suplentes e não equivale ao número de cadeiras.

## Fluxo anterior do Sites — referência histórica, desativado

Execute no checkout atual da fonte deste Site, usando Python 3.11 ou superior e HTTPS de saída. A única dependência de coleta é a biblioteca padrão do Python. O processo independe do computador de quem criou o site.

1. Abra a revisão mais recente deste projeto pelo fluxo de fonte do Sites. Anote o commit inicial e a política de acesso atual. Não reutilize um checkout de outra execução.
2. Da raiz, execute `python jobs/refresh_data.py dist/client/public-data` (em Linux, também pode usar `python3`). Aguarde o término. O script consulta as fontes de ambas as Casas em uma pasta de preparação, reconcilia despesas, vínculos e votos e muda os arquivos apenas após a validação. O arquivo `dist/client/public-data/atualizacao.json` é produzido pelo coletor após sucesso. Nunca escreva as datas manualmente.
3. Se a coleta falhar por indisponibilidade transitória, repita uma vez após um intervalo. Se ainda falhar, não publique. A versão pública anterior continua atendendo.
4. Confira se a fonte remota continua no commit inicial. Se outra edição tiver avançado, reabra a fonte atualizada antes de publicar. Não sobrescreva alterações concorrentes. Prepare, envie e empacote essa revisão com o helper de publicação Sites. Salve e publique a versão no **mesmo Site**, preservando o público e os arquivos de apresentação. Não crie outro Site. Aguarde o status final. Se houver uma versão já salva, retome a publicação dela sem criar outra.
5. Leia `/public-data/atualizacao.json` na URL pública após a implantação, com um parâmetro de cache exclusivo, e compare Câmara, Senado e validação com a revisão produzida. Só informe atualização concluída após a correspondência. Uma resposta antiga exige nova verificação, não um novo horário.
