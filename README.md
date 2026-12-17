# Observatório do Mandato

Plataforma de análise legislativa que reúne dados oficiais da Câmara dos Deputados e do Senado Federal. Explore bancadas por estado, consulte votações nominais, compare mandatos e confira as fontes de cada resultado.

[Abrir a aplicação](https://observatorio.almalab.dev/?v=afinidade-20261127#pesquisa) · [Experimentar a afinidade de voto](https://observatorio.almalab.dev/?v=afinidade-20261127#comparar?a=204549&b=220657&painel=afinidade) · [Estudo de caso](docs/portfolio-observatorio.md)

A coleta em Python roda quatro vezes ao dia na VPS. O FastAPI serve as edições validadas e o assistente de pesquisa. O frontend em JavaScript cruza votos do mesmo lote e mostra os registros que sustentam os gráficos. A análise de afinidade cobre a Câmara e usa um cálculo determinístico. O chat usa IA para interpretar perguntas e consultar dados oficiais da Câmara.

## Confere esse voto?

[Abrir o verificador de votos](https://observatorio.almalab.dev/?v=confere-20261128#confere). Na página inicial, a conversa **Pergunte à Câmara** atende perguntas gerais sobre deputados. **Confere esse voto?** localiza um registro nominal na Câmara ou no Senado e gera uma ficha pública com links oficiais.

Quem recebe uma frase pode usar a IA para extrair o nome, a Casa, a proposta e o voto mencionado. A pessoa revisa esses campos e escolhe a decisão quando há mais de uma. Duas deliberações ligadas ao mesmo projeto podem tratar de objetos distintos, como o requerimento de urgência e o texto do projeto. Por isso, a descrição oficial aparece junto ao voto. Em votação secreta, a ficha informa o sigilo. Um registro individual ausente também tem indicação própria.

**Como funciona por dentro.** O navegador envia a frase ao FastAPI em `POST /api/confere/interpretar`. O modelo interpreta a entrada. O módulo `confere-records.js` busca o nome e a votação no acervo oficial da Casa e lê a posição registrada. O link da ficha leva os identificadores da Casa, da decisão e do parlamentar. Quem abre o link pode conferir as evidências sem repetir a interpretação por IA. O resultado reflete a edição disponível ao abrir a página.

**Fontes e cobertura.** A busca cobre as decisões presentes no acervo da edição. Consulte o [guia dos registros de votação da Câmara](https://dadosabertos.camara.leg.br/howtouse/2020-02-07-dados-votacoes.html) e a [documentação da API legislativa do Senado](https://legis.senado.leg.br/dadosabertos/api-docs/swagger-ui/index.html).

## Afinidade de voto

Em **Raio-X dos deputados → Comparar**, selecione uma dupla e veja quantas vezes os dois registraram a mesma posição. A lista de outros deputados permite ordenar por maior ou menor concordância e definir uma amostra mínima. Filtros por data e por termo no código ou na descrição valem para a afinidade. Os indicadores anuais do comparador mantêm o próprio período. Para começar por um caso real, entre em **Mapa → Minha bancada → uma votação dividida → Comparar um Sim e um Não**.

Em `afinidade.js`, `votingAffinity` percorre as decisões nominais do recorte, reduz os registros a uma posição por deputado e conta acordos do primeiro deputado com cada colega. Entra no denominador uma posição binária consistente de cada lado. Duplicatas iguais contam uma vez, enquanto registros conflitantes, outras posições e ausência de voto ficam fora. O painel exibe o denominador, a lista das decisões e uma URL com a dupla e os filtros. A lista usa o cadastro vigente e o link recalcula sobre a edição disponível quando for aberto.

O [estudo de caso para portfólio](docs/portfolio-observatorio.md) reúne o roteiro da demo, a arquitetura e as decisões de metodologia. Rode `node --test tests/afinidade.test.cjs tests/bancada.test.cjs` para conferir o cálculo e os casos de exclusão.

## Minha bancada no Mapa

Na camada **Representação** da Câmara, selecione uma UF. O painel mostra em quais votações nominais o estado teve pelo menos um registro **Sim** e um **Não**. As datas são inclusivas e ficam na URL. O filtro de partido do mapa continua valendo para o cadastro exibido, enquanto o placar usa todos os registros daquela UF na votação. Outros registros aparecem separados. Falta em plenário é medida em outra fonte.

Para seguir o fluxo no código, comece em `renderBancada` no arquivo `atlas.js`. Primeiro, o painel recorta por data as decisões nominais indexadas em `atlas.json`. Em seguida, carrega os arquivos de votos da mesma edição da VPS em grupos de até oito. `bancadaSplit` usa a UF registrada no momento do voto e soma as posições. A lista abre a ficha de votação com a UF selecionada. `live.js` mostra os nomes e os links oficiais e permite voltar ao recorte original. `node --test tests/bancada.test.cjs` reproduz o cálculo com uma votação do acervo local.

Esta primeira entrega cobre a Câmara e o filtro por período. A ficha reutiliza a explicação procedimental baseada na descrição da Câmara. Filtro por tema, integração com comparação e explicações geradas por IA ficam para as próximas etapas.

## Conversa integrada — trabalho de 19/11/2026

A pesquisa da página inicial foi substituída por uma conversa com o motor do Consulta Câmara e publicada em 19/11/2026. Hoje no Congresso permanece acima. O chat cobre a Câmara; os painéis e o mapa mantêm Câmara e Senado. [Abrir a edição com conversa](https://observatorio.almalab.dev/?v=20261119b#pesquisa). O parâmetro de versão evita reaproveitar o HTML anterior no cache do navegador.

**Caminho de uma pergunta:** `consulta.js` envia a pergunta e identificadores aleatórios de sessão/pedido para `POST /api/consulta/chat`. `consulta_api.py` valida o tamanho, verifica configuração e limites, e chama o motor incorporado em `consulta_camara/`. LangGraph organiza planejamento, validação, consulta e resposta. O modelo interpreta linguagem; funções Python fazem filtros e cálculos sobre fontes oficiais. As evidências retornam junto com a resposta. A segunda pergunta usa o contexto guardado no SQLite da mesma sessão. Nova conversa cria outra sessão.

**Consultas individuais** — O modelo traduz a pergunta em um plano. Se ele indicar uma limitação, o planejador pode pedir uma revisão antes de validar o plano. Uma consulta sobre “as despesas dela” pode aproveitar o nome da conversa anterior. Para frequência, despesas e PLs sem período, o padrão é o ano corrente. O cadastro dá preferência ao nome parlamentar exato e pede esclarecimento se a identificação continuar ambígua.

**Atividade no dia** — “O que Erika Hilton fez hoje?” consulta a frequência diária em plenário, os PLs apresentados com autoria ou coautoria e os votos nominais. A data de apresentação de um PL pode ser diferente da data de assinatura. O resumo cobre apenas essas fontes. Uma consulta sem registros não permite afirmar que alguém não trabalhou. Se uma fonte falha, as demais continuam visíveis.

O modelo recebe o plano anterior e até três pares recentes de pergunta e resposta da sessão. Decide se precisa consultar fontes de novo ou explicar as mesmas evidências. Em `consulta_camara/atividade.py`, o executor converte o período interpretado em datas de Brasília. Por exemplo, “mes” ou “mês” após o panorama diário mantém a pessoa e consulta o mês atual, incluindo a cota parlamentar. “Ano” usa o ano corrente. O modelo redige o resumo com os dados obtidos. Se o modelo estiver indisponível, há uma interpretação local limitada e um resumo estruturado.

**Como conferir os votos** — Em `consulta_camara/votos_individuais.py`, a pergunta “Como a deputada vem votando?” usa o ID parlamentar no arquivo anual `votacoesVotos` e cruza cada voto com `votacoes` pelo ID da decisão. O padrão é consultar 30 dias. O arquivo pode atrasar e ausência de voto não comprova falta. Para uma proposta com várias decisões, escolha uma votação.

**O que significa hoje** — `votacoes_dia.py` consulta um dia de Brasília e verifica o campo `data` de cada decisão. Para projetos, usa o objeto ou uma descrição explícita. A consulta examina até cinco páginas de cem registros e sinaliza cobertura parcial. Relatoria nessa busca depende de menção explícita na descrição da votação. Isso não cobre todas as designações e pareceres.

**Origem da cópia** — O motor veio de `RaulCF021/consulta-camara-ia`, commit `d9d2dc12f1e0ea06df19170f2d4d6579d341378c`. `consulta_camara/UPSTREAM.json` registra os hashes originais. Antes de importar outra revisão com `scripts/vendor_consulta.py`, preserve as adaptações locais de planejamento, filtros, contratos e votos. Revise o diff e rode `python -m unittest discover -s tests`, inclusive os cenários de `tests/test_consulta_individual.py`.

**Como executar:** instale `requirements.txt`, configure `OPENAI_API_KEY` no ambiente do processo ou `OBS_OPENAI_KEY_FILE` apontando para um arquivo de segredo desta instalação e execute `python -m uvicorn server:app --host 127.0.0.1 --port 8771`. Abra `http://127.0.0.1:8771/#pesquisa`. `.env.example` documenta as variáveis, mas não é carregado automaticamente. Sem modelo, a API retorna uma mensagem explícita de indisponibilidade. `OBS_CONSULTA_REQUIRE_AI=0` serve para desenvolvimento do modo simples, sem equivalência à interpretação por IA.

**Onde guardar dados** — `OBS_CONSULTA_DATA_DIR` define um diretório exclusivo, por padrão `var/consulta/`. Guarda conversas, métricas, limites e caches. Sessões possuem validade de sete dias. O navegador mantém sua referência somente em memória. Use um único worker enquanto o controle de concorrência for local ao processo.

**Limites de uso** — O chat e o Confere compartilham 40 pedidos por IP a cada hora cheia (`OBS_CONSULTA_IP_HOURLY_LIMIT`) e 100 por dia para o site (`OBS_CONSULTA_DAILY_LIMIT`). O dia vira à meia-noite UTC, às 21h de Brasília. Uma rede compartilhada pode usar a mesma cota. Cada pedido admitido pode gerar mais de uma chamada ao modelo. O serviço aceita duas consultas simultâneas. Pedidos recusados por ocupação não consomem cota. O erro HTTP 429 informa o horário de liberação em Brasília e os segundos restantes em `Retry-After`. Para testes locais, use uma pasta temporária em `OBS_CONSULTA_DATA_DIR`.

**Publicar sem depender do PC:** `deploy/compose.observatorio.yaml` prepara um serviço próprio, com dados e segredo separados e porta local 18184. Configure HTTPS no proxy da VPS para essa porta. Quando houver proxy, configure Uvicorn para confiar somente no IP/rede desse proxy, para os limites reconhecerem o visitante. Para manter a interface no Sites, configure a origem HTTPS da API no empacotamento (`OBS_PUBLIC_API_ORIGIN`) e a origem do Sites em `OBS_ALLOWED_ORIGINS`. O navegador nunca recebe a chave do modelo. O site acadêmico e seu serviço não são destino dessa API.

**Verificação:** `python -m unittest discover -s tests` passou nos cinco testes de rotas, validação, falta de chave, tamanho do pedido, resposta não cacheável, continuidade pelo grafo real com fontes/modelo simulados, isolamento de sessões e repetição idempotente. Separadamente, no site publicado, “Qual é a escolaridade de Erika Hilton?” retornou o perfil oficial e “E quais são as profissões dela?” conservou a parlamentar, usando GPT-5.4 e fontes reais. A tela foi conferida em 360 px sem transbordamento horizontal. A primeira sugestão de listagem de deputados por UF/partido retornou uma resposta genérica; foi removida porque essa combinação não faz parte do catálogo implementado nesta cópia. Não há promessa de responder qualquer pergunta parlamentar.

**Instalação em produção:** o serviço `observatorio-api-1` executa em Docker na VPS, com volume persistente para dados e configuração de credenciais fornecida pelo ambiente. A interface usa o endpoint público `/api/consulta/chat`. A primeira edição com chat no Sites foi a versão 16.

O proxy recebeu apenas um hostname novo. As rotas anteriores foram comparadas, os 11 contêineres preexistentes conservaram suas datas de início e o chatbot acadêmico respondeu saudável. O chat funciona com o PC desligado. A atualização dos painéis foi implantada separadamente, conforme a seção seguinte.

## Painéis atualizados automaticamente na VPS

**Relatorias da Câmara** — Em `collect.py`, `report_count` confere o deputado e o período no link das propostas relatadas. A Câmara exibe o zero sem link. O coletor só registra zero quando o valor aparece explicitamente no item “relatadas” do perfil do deputado e ano consultados. Se faltar evidência, o campo fica indisponível. Os testes estão em `tests/test_report_count.py`.

Se nenhuma relatoria positiva for encontrada no lote, `verify_release.py` impede a publicação conjunta. Confira os logs de `coleta`, compare o HTML oficial com o teste e verifique `/datasets/status.json` e `/datasets/current.json` após a nova coleta. A edição anterior continua pública até a validação das duas Casas.

O coletor `observatorio-coleta-1` consulta Câmara e Senado às **00h30, 06h30, 12h30 e 18h30, no horário de Brasília**, independentemente do PC. Ele executa Python, sem chamar IA. A configuração Docker reinicia o agendador após reinício do servidor. Não precisa de n8n. [Operação detalhada](ATUALIZACAO.md).

```text
Agendador na VPS → coletores → lote temporário → validações
                                            → edição imutável
                                            → troca atômica de current.json
Navegador → current.json → arquivos dessa mesma edição → painéis e mapas
```

O manifesto funciona como a capa de uma edição: aponta para uma pasta completa que não muda depois de publicada. `archive.js` resolve a edição uma vez ao abrir a página. `dashboard.js`, Senado, mapas, despesas, tramitações e Hoje no Congresso usam esse mesmo caminho. Assim, uma publicação durante a navegação não mistura autores de uma edição com votos de outra. Recarregar a página obtém a nova edição. Datas e próxima coleta aparecem no cabeçalho. As cópias locais em `public-data/` são o lote de desenvolvimento/recuperação; o site público lê o manifesto da VPS.

Em falha da fonte ou das validações, a edição anterior permanece disponível, com a data verdadeira. Tentativas ficam em um histórico separado. A retenção mantém pelo menos três edições e todas as dos últimos dois dias. A VPS não consulta as fontes oficiais de novo para cada visitante: os arquivos são compartilhados, com cache para edições imutáveis e sem cache para o manifesto.

A primeira atualização real publicou `20261119T205356414311Z`: 513 deputados, 82 registros retornados pelo cadastro do Senado, 56.801 proposições, 9.122 deliberações da Câmara e 74 do Senado. O cadastro do Senado é uma lista da fonte e pode incluir registros de uma transição de suplência; não representa uma ampliação do número de cadeiras. Foram conciliados os lançamentos de despesas e os vínculos entre propostas, decisões e votos. A falha inicial de UF ausente foi preservada e corrigida com fallback para o campo oficial dentro de Mandato.

Os testes agora cobrem publicação atômica, preservação do manifesto em falha, agenda em UTC equivalente a Brasília, cache das rotas, bloqueio de caminhos não publicados e o formato alternativo de UF do Senado. A automação anterior do Sites permanece desativada para evitar duas rotinas concorrentes.

Os registros abaixo descrevem também a edição anterior. A pesquisa lexical, seus CSVs e mapas de resposta eram da implementação anterior; não equivalem a capacidades da conversa nova. Mapas, tabelas estruturadas e exportação a partir do chat ainda exigem integração específica.

## Comece por aqui para aprender o projeto

O Observatório resolve dois problemas em momentos diferentes. Preparar uma edição envolve ler e cruzar grandes arquivos das Casas. Atender a um leitor envolve localizar uma pequena parte dessa edição e mostrá-la rapidamente. Separar esses trabalhos é a principal decisão de arquitetura.

```text
ATUALIZAÇÃO    tarefa agendada do Sites
                 → coletores Python → pasta temporária → validação
                 → lote de JSONs → publicação da edição no Sites

LEITURA        navegador → arquivos da edição publicada → filtro → tabela, mapa ou CSV

API LOCAL      navegador ou PowerShell → Uvicorn → FastAPI → API oficial da Câmara
```

A edição pública serve HTML, CSS próprio, JavaScript e dados estáticos. A opção de ampliar o histórico antigo de uma proposição também pode consultar a Câmara diretamente. O ambiente local oferece rotas ao vivo da Câmara e serve os mesmos arquivos de interface e de dados. A sigla API designa aqui uma interface acessível por requisições HTTP.

### Aula prática: siga o voto da fonte até a tela

1. **Comece pelos identificadores.** A PEC 32/2015 tem ID de proposição `1228863`. A votação do parecer tem outro ID, `1228863-102`. Uma proposta pode ter várias votações. Se você agrupar os votos apenas pelo número da PEC, misturará decisões diferentes.
2. **Veja o caminho público.** Abra a [votação publicada](https://observatorio.almalab.dev/#votacao/1228863-102) e procure `votos-63.json` em Ferramentas do desenvolvedor → Rede, recarregando a página com o painel aberto. Em [collect_legislative.py](collect_legislative.py), o coletor distribui as votações entre 64 arquivos. Para essa proposta, o resto de `1228863 / 64` é 63. Em [archive.js](archive.js), a função `archived` abre esse arquivo e escolhe a votação pelo ID completo. Em [live.js](live.js), a tela agrupa os registros por tipo de voto.
3. **Reproduza pela API local.** Com o servidor da seção “Como ligar no Windows” em execução, rode estes comandos de leitura no PowerShell:

```powershell
$r = Invoke-RestMethod 'http://127.0.0.1:8765/api/votacoes/1228863-102/votos'
$r.fonte
$r.dados.Count
$r.dados | Group-Object tipoVoto | Select-Object Name, Count
$r.dados | Where-Object { $_.deputado_.siglaUf -eq 'CE' } |
    Select-Object tipoVoto, @{Name='Nome'; Expression={$_.deputado_.nome}}
```

Na verificação de 05/11/2026, a consulta retornou 62 registros: 44 Sim e 18 Não. O filtro de CE seleciona registros entre os 62; ele não faz outra chamada. O arquivo publicado é uma fotografia da coleta, enquanto a API local pode refletir correções posteriores da Câmara.

4. **Leia a implementação da rota.** Em [server.py](server.py), procure `def votos(`. O decorador `@app.get` associa o caminho HTTP à função. O parâmetro `id` tem formato validado pelo FastAPI. A função chama `fetch`, que monta a URL oficial. `download` faz a requisição com `urllib.request`, lê o JSON e devolve os campos `dados`, `fonte`, `consultadoEm` e `temProxima`. A combinação de URL e janela de cinco minutos permite reaproveitar uma resposta em memória. Em `uvicorn server:app`, Uvicorn é o processo que escuta a porta, `server` é o módulo Python e `app` é a instância de FastAPI.
5. **Faça um teste de compreensão.** No [Swagger local](http://127.0.0.1:8765/docs), execute `GET /api/deputados` com UF CE e observe `siglaUf=CE` na fonte. Troque a página para zero. A declaração `Query(1, ge=1)` exige página maior ou igual a um. O retorno esperado é HTTP 422, antes de consultar a Câmara.

### O que estudar depois

| Pergunta | Onde procurar | O que explicar com suas palavras |
|---|---|---|
| Quem acorda o coletor? | [ATUALIZACAO.md](ATUALIZACAO.md) e [refresh_data.py](refresh_data.py) | O Sites agenda a tarefa; Python executa as etapas e valida o lote. |
| Como os dados se relacionam? | [collect_legislative.py](collect_legislative.py) | Identificadores ligam uma proposta às decisões e cada decisão aos votos. |
| Como a interface escolhe o caminho? | [package_site.py](package_site.py) e [live.js](live.js) | O pacote público marca o HTML com `data-transport="archive"`; a função `get` usa esse atributo para escolher o acervo. |
| Onde entra a interpretação de linguagem? | [nominal.js](nominal.js) e [atlas.js](atlas.js) | Regras e um classificador lexical pequeno identificam filtros. As contagens vêm dos registros. |
| Preciso de n8n? | [refresh_data.py](refresh_data.py) | Agendamento e execução já têm responsáveis. Usar n8n seria uma escolha para coordenar essas etapas por um fluxo visual, mantendo as regras de coleta e validação. |

A primeira meta de estudo é conseguir trocar a UF, prever o efeito, executar o comando e explicar por que o total geral da votação continua o mesmo.

## Senado Federal

A [área de senadores](https://observatorio.almalab.dev/#senado) reúne 81 parlamentares em exercício na coleta de 05/11/2026. Filtre nome, partido e UF, abra o perfil ou compare os registros de dois senadores nas mesmas votações. O período legislativo consultado começa em 01/01/2026. Para atualizar esse lote, execute `python collect_senate.py` antes do empacotamento.

O cadastro vem de `senador/lista/atual.json`. Para cada parlamentar, consultamos `processo` por código do autor, tipo PL e datas de apresentação. Obtivemos 449 vínculos entre senador e PL; coautorias podem vincular o mesmo projeto a várias pessoas. A consulta de `votacao` usa as datas da sessão, preserva apenas sessões da Casa SF e retornou 66 decisões nesta edição. Nas 40 secretas, o painel apresenta somente a decisão. Nas demais, preserva as classificações oficiais, inclusive registros diferentes de Sim, Não e Abstenção. O cadastro atual e os registros históricos de votação podem conter pessoas diferentes.

Frequência e despesas do Senado ainda não integram a comparação. Os números da Câmara são calculados separadamente.

## Edição de lançamento · Câmara dos Deputados

O painel combina uma fotografia anual da atividade parlamentar e um acervo pesquisável de propostas, decisões e votos da Câmara. Em **Painel**, selecione indicador, ordem, parlamentar, partido e UF. Em **Comparar**, escolha dois deputados. Os links das fichas permitem conferir as proposições, os votos e os registros oficiais.

### O que foi medido

- **Cadastro:** 513 deputados devolvidos pela listagem da Câmara na coleta de 05/11/2026. Os filtros usam partido e UF desse cadastro. Suplências e mudanças partidárias podem afetar comparações.
- **Plenário:** o perfil oficial de cada deputado discrimina dias de presença, ausência justificada e ausência não justificada. O percentual usa a soma das três categorias como denominador. A unidade é dia. Cada perfil aponta à listagem oficial das datas.
- **PLs:** o coletor cruza os arquivos anuais de proposições e autoria pelo identificador da proposta, filtra o tipo PL e separa a primeira assinatura das seguintes. O detalhe lista os projetos que entraram na contagem. A situação reflete o último andamento disponível na coleta; a ficha dá acesso ao registro oficial atualizado.
- **Relatorias:** o total reproduz o campo “relatadas” do perfil oficial no ano. Se a fonte omitir esse campo, o painel mostra indisponível e exclui o parlamentar da ordenação desse critério.
- **CEAP:** soma em centavos dos valores líquidos do arquivo anual, inclusive ajustes. O extrato mostra mês, fornecedor, categoria e documento quando disponível. Somente 512 dos 513 deputados tinham lançamentos vinculados por identificador no arquivo coletado. Ausência de registro não comprova gasto zero.
- **Votações:** a consulta distingue a decisão específica, seu órgão e seus votos individuais. É possível filtrar nome, estado e voto. Uma votação sem registros individuais exibe essa condição.

### Arquitetura e atualização

`collect.py` gera os arquivos públicos em `public-data/`. A comparação lê o mesmo lote para todos os deputados, registra a data e diferencia zero de dado indisponível. A edição pública distribui os registros da Câmara em arquivos estáticos. O navegador carrega as partes necessárias e filtra o acervo do ano. Essa escolha elimina uma dependência de rede que falhou durante o teste externo e mantém os números reproduzíveis. Em desenvolvimento, FastAPI também oferece consultas ao vivo. As telas públicas identificam a data de corte e preservam os links para a fonte. O acervo reúne 52.251 proposições, incluindo matérias anteriores ligadas a decisões de 2026, e 7.978 deliberações, das quais 159 têm votos individuais no arquivo da edição.

O coletor atualiza uma pasta de preparação e só libera o lote após a validação. O cabeçalho usa os horários de conclusão das coletas da Câmara e do Senado da edição que está sendo servida. Para preparar uma edição, em um checkout de preparação, execute:

```powershell
python refresh_data.py public-data
python package_site.py
```

A verificação confere identificadores, somas de despesas e separação das assinaturas. O empacotamento monta `site-publico/dist/client`. Publicar uma nova versão no mesmo projeto Sites é uma etapa separada. O arquivo de origem da CEAP contém campos adicionais que o coletor descarta. O extrato publicado conserva apenas os campos úteis à conferência dos gastos.

**Limites desta edição:** a comparação usa o ano de 2026 até a coleta. A seção do Senado usa seu próprio acervo e metodologia. As explicações das propostas usam texto oficial; a síntese com IA vinculada a versões específicas continua planejada. O protótipo fictício está preservado localmente e fica fora do pacote público.

### Como ligar no Windows

Pré-requisitos: Python 3.12 e acesso à internet. Em PowerShell, na pasta do projeto:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8765
```

Abra [o produto local](http://127.0.0.1:8765/) ou [a documentação interativa da API](http://127.0.0.1:8765/docs). Nas próximas vezes, basta executar o terceiro comando. Se o serviço já estiver rodando, abra o link diretamente. Para encerrar uma execução iniciada no terminal, use Ctrl+C.

### API local para desenvolvimento

**Navegador → FastAPI local → API v2 da Câmara.** O arquivo `live.js` traduz o formulário em parâmetros de URL. Isso permite compartilhar um recorte com outra pessoa que esteja rodando o projeto. O arquivo `server.py` valida os parâmetros, faz a consulta HTTPS sem chave de acesso e devolve `dados`, `fonte`, `consultadoEm` e `temProxima`. As listagens paginadas usam 20 registros por página. As votações de uma proposta e os votos de uma decisão usam os respectivos endpoints completos.

Uma consulta já realizada pode ser reaproveitada na mesma janela de cinco minutos. O cache em memória guarda até 256 respostas. Usamos essa abordagem para validar consultas reais sem exigir banco local. Uma classificação de toda a Câmara exigirá coletar e reconciliar o universo de registros. Ordenar só os vinte nomes da página produziria uma classificação enganosa.

| Exemplo de chamada local | Caminho oficial em /api/v2 |
|---|---|
| `/api/deputados?uf=CE&partido=PT` | `/deputados?siglaUf=CE&siglaPartido=PT` |
| `/api/propostas?tipo=PEC&numero=32&ano=2015` | `/proposicoes?siglaTipo=PEC&numero=32&ano=2015` |
| `/api/propostas?autor=62881` | `/proposicoes?idDeputadoAutor=62881` |
| `/api/propostas/1228863/votacoes` | `/proposicoes/1228863/votacoes` |
| `/api/votacoes/1228863-102/votos` | `/votacoes/1228863-102/votos` |
| `/api/deputados/62881/despesas?ano=2026&mes=6` | `/deputados/62881/despesas?ano=2026&mes=6` |

**Exercício:** consulte a PEC 32/2015, abra a votação da CCJC de 10/06/2026 e filtre os votos por CE e Sim. Compare com o registro oficial vinculado na ficha. A descrição registra uma aprovação de parecer. O objeto de cada voto deve ser lido junto com a etapa da tramitação.

**Verificação de 05/11/2026:** testamos no Edge a busca por UF e partido, a localização da PEC, o vínculo entre proposta e deliberação, os 62 votos individuais, o filtro combinado CE + Sim e a consulta de votações de um único dia. Confirmamos paginação de deputados e rejeição de intervalo invertido na API. Para incluir o último dia, o adaptador de votações envia o dia seguinte como limite superior à Câmara. Nas consultas de despesa testadas, a fonte devolveu uma lista vazia; isso não comprova gasto zero.

## Laboratório de interface com dados fictícios

Um dashboard para investigar como os parlamentares atuam, com ordenações independentes por frequência, autoria, coautoria, relatoria, votos e despesa. Cada proposta reúne sua finalidade, estágio e os votos individuais em cada decisão.

**Protótipo local com dados fictícios.** A amostra contém quatro mandatos, doze sessões, três propostas, duas votações e cinco lançamentos de despesas em março de 2026. A análise vale apenas para esse cenário didático.

## Abra e experimente

Abra [demo.html](demo.html) por duplo clique. Para executar com servidor local, use `python -m http.server 8000 --bind 127.0.0.1` e abra [localhost:8000](http://localhost:8000).

1. Em **Visão geral**, cartões resumem a amostra da Câmara no período. Altere a quinzena e observe a mudança no plenário, nos indicadores e no mapa de sessões. Estado, partido e critério pertencem ao painel **Investigar mandatos**.
2. Em **Mandatos**, combine CE com P2 e ordene por menos projetos próprios. Abra o nome para investigar suas coautorias, votos, frequência e despesas. Restaure o mês inteiro para comparar A (3 faltas em 6 sessões) com B (4 em 12).
3. Em **Propostas**, busque “bibliotecas” ou filtre por Educação. A lista usa a data de apresentação. Ao abrir uma ficha, você recebe o histórico completo da proposta, mesmo que uma votação caia fora da quinzena escolhida.
4. Em **Comparar**, escolha dois mandatos e examine os critérios lado a lado. Para investigar divergências, abra a proposta e confira o objeto da votação. No exemplo das bibliotecas, o sim apoia a tramitação urgente; no exemplo da iluminação, o voto decide o texto.
5. **Leia os limites:** quantidade de votos é uma contagem absoluta. Examine as sessões e o tempo em exercício antes de interpretar uma baixa contagem. Despesas medem valores registrados; o painel não usa o gasto como medida de produtividade.

## Como o protótipo funciona

| Arquivo | Responsabilidade |
|---|---|
| [demo.html](demo.html) | Define a estrutura do dashboard, os controles, a navegação por fragmento de URL e os rótulos em português. |
| [data.js](data.js) | Contém o calendário, os registros por mandato e as decisões fictícias. |
| [app.js](app.js) | Calcula indicadores a partir dos registros, filtra, ordena, renderiza painéis, fichas, datas e comparações. |
| [style.css](style.css) | Define paleta, hierarquia tipográfica, foco de teclado e adaptações para celular. |

**Um exercício para aprender.** Em uma cópia de `data.js`, troque uma ocorrência de F por J em um mandato e recarregue a tela. O numerador cai em uma unidade, o denominador permanece igual e a classificação daquela data muda. Lista, detalhe e comparação leem a mesma origem. Manter um total escrito à mão em cada tela permitiria que as três entrassem em contradição.

A posição de cada letra corresponde a uma sessão. Essa representação compacta serve para inspecionar doze datas no protótipo. Na coleta real, cada linha terá identificadores explícitos. Uma sessão omitida no meio de um vetor poderia deslocar todas as datas seguintes.

## Escolhas de produto e identidade

- **Entrada pelo dashboard.** A visão geral reúne mandatos, propostas, votos e frequência. O filtro de período atua sobre os painéis temporais. UF e partido restringem a lista de mandatos. No catálogo, a busca e o tema restringem as propostas.
- **Critérios independentes.** O produto permite ordenar uma medida específica. Uma nota geral exigiria decidir quantos projetos ou votos compensam uma ausência, uma escolha política que cabe ao eleitor.
- **Visual.** Azul-tinta e marfim sustentam sessões longas de leitura. A serifada destaca as perguntas, números tabulares facilitam comparar porcentagens e o amarelo destaca a medida selecionada e votos divergentes. Texto acompanha as cores.
- **Recorte pequeno.** HTML, CSS e JavaScript permitem testar o fluxo antes de instalar serviços. A demonstração permite consultar o mês completo ou cada quinzena.

## Evolução proposta para coleta histórica em banco

Fluxo previsto: **fonte oficial → coletor Python → PostgreSQL → API FastAPI → interface Next.js com TypeScript**. A edição publicada utiliza um acervo estático versionado. Avaliar a migração para banco conforme a necessidade de histórico e frequência de atualização.

| Camada | O que faz | Por que separá-la |
|---|---|---|
| Coletor Python | Percorre páginas e arquivos oficiais, registra origem e horário, normaliza identificadores e repete coletas quando há correções. | Uma consulta do cidadão pode usar o último lote completo durante uma indisponibilidade da Câmara. |
| PostgreSQL | Relaciona mandatos, períodos de exercício, sessões e registros. | Relações e restrições evitam duplicar a mesma presença e permitem reconstruir comparações. |
| FastAPI | Recebe período, UF e critério; devolve números, denominadores, cobertura e links de evidência. | Centraliza as regras para que lista e comparador apliquem a mesma definição. |
| Next.js e TypeScript | Exibem consultas navegáveis e compartilháveis, filtros e detalhes. | Links estáveis permitem compartilhar o mesmo recorte. Tipos explícitos ajudam a distinguir campo ausente de valor zero. |

Tailwind é uma opção para reaproveitar estilos durante a migração. Uma biblioteca de gráficos entra quando houver uma série temporal que justifique o custo. O coletor deve importar cada lote em transação, usar chaves oficiais para atualizar registros já conhecidos e publicar o horário da última coleta bem-sucedida.

### Modelo de dados a validar

| Relação | Unidade de cada registro |
|---|---|
| Parlamentar → exercício | Uma pessoa e seus intervalos em exercício, com Casa, UF e filiação datados. |
| Sessão → frequência | Um exercício e uma sessão, com elegibilidade, classificação oficial e origem. |
| Proposição → participação | Uma proposição, uma pessoa e um papel documentado, como autoria ou relatoria. |
| Proposição → tramitação | Um andamento datado. Apresentação e aprovação são acontecimentos distintos. |
| Votação → voto | Uma deliberação específica, seu objeto e o voto individual registrado. Uma proposta pode ter várias deliberações. |
| Despesa | Um lançamento com categoria, competência, valor e referência ao documento disponível. |
| Documento → resumo | Uma versão do texto oficial, a síntese correspondente e referências aos trechos usados. |
| Coleta → registro de origem | Identificador e URL oficiais, data do fato, data da coleta e versão usada pelo painel. |

## Regras antes de expor nomes reais

- **Frequência.** Começar pelo plenário. Identificar quais sessões exigiam presença de cada parlamentar, verificar licenças e suplências e conferir se a fonte distingue ausência justificada, injustificada e classificação pendente. Registro de voto e registro de presença medem coisas diferentes.
- **Cobertura.** Exibir zero apenas quando o universo consultado estiver completo. Com denominador zero, o percentual é inaplicável. Com cobertura incompleta, explicitar o período afetado e retirar o caso da ordenação comparativa até definir tratamento público.
- **Produção legislativa.** Permitir recorte por tipo de proposição, distinguir primeiro signatário e demais autores conforme os metadados disponíveis, e apresentar a relatoria separadamente. Mostrar a etapa alcançada e sua data.
- **Votações.** Preservar o valor oficial do voto, inclusive abstenção. Explicar o objeto da deliberação antes do placar. Vincular eventual justificativa a uma manifestação pública identificável.
- **Resumos com IA.** Indicar a versão resumida, a data e os trechos que sustentam a explicação. Mudança de texto exige nova revisão. Manter acesso ao original.
- **Despesas.** Delimitar a modalidade coberta, o período contábil e o tratamento de estornos antes de comparar valores.

Fontes de partida: [Dados Abertos da Câmara](https://dadosabertos.camara.leg.br/) e [Dados Abertos do Senado](https://www12.senado.leg.br/dados-abertos). O protótipo não consulta esses serviços. A disponibilidade de justificativas e o denominador de frequência seguem em investigação.

## Sequência de evolução

1. **Entregue nesta edição:** painel anual de indicadores reais, comparação, evidência de autoria, relatorias, frequência oficial em dias, extrato da cota e investigação de votos e propostas.
2. **Histórico:** persistir lotes sucessivos, intervalos em exercício e mudanças de filiação para permitir comparações entre anos e períodos comparáveis.
3. **Resumos assistidos:** vincular cada explicação à versão exata do texto e aos trechos utilizados; validar a diferença entre projeto, substitutivo e parecer.
4. **Senado:** documentar unidades, cobertura e regras próprias antes de habilitar consultas entre Casas.
## Registro de decisões e verificações

**05/11/2026 — primeira versão.** Escolhemos duas telas locais para testar a pergunta principal antes de investir na infraestrutura. No Edge headless, verificamos a troca de líder entre percentual e total, o filtro por CE, a abertura do detalhe, a navegação para o comparador e a troca de mandato. As duas telas couberam em 360 px sem rolagem horizontal. Validação de dados reais e testes com cidadãos continuam pendentes.

**05/11/2026 — ampliação do dashboard.** A primeira versão enfatizava faltas. A revisão passou a expor oito ordenações, filtros combináveis, mapa de sessões e fichas de proposta. O modelo usa identificadores para relacionar votos, propostas, relatorias e despesas aos mandatos. A função de cálculo alimenta a lista, o perfil e a comparação, usando a data do acontecimento relevante (por exemplo, a data da relatoria pode diferir da apresentação). A navegação lateral distingue exploração geral de investigação individual. A integração oficial, datas livres, IA e Senado continuam no roteiro.

**05/11/2026 — lançamento público.** Validamos na URL de produção o painel, o recorte por UF, a comparação, o perfil, a despesa mensal e o percurso da PEC 32/2015 até os 62 votos de uma deliberação. O comparador também foi verificado em 360 px. Os valores da CEAP foram reconciliados com todos os extratos publicados.

**Como manter este README:** a cada etapa, atualizar primeiro o que é executável e como reproduzir o resultado. Registrar aqui a decisão tomada, a razão, a alternativa considerada, a verificação realizada e qualquer limitação restante. Mover itens do roteiro para o histórico somente quando puderem ser demonstrados.

### Painel do Senado e painel individual

O Painel do Senado agrega as deliberações por mês e abre o mandato escolhido. O painel individual conta deliberações com registro nominal para aquele identificador e mostra os PLs vinculados na coleta. Um registro nominal pode conter uma classificação regimental. O mês da coleta tem cobertura parcial. Os gráficos compartilham os dados das fichas e o texto de cada coluna permanece legível sem interação.

A interface usa CSS próprio, sem Tailwind. A edição pública serve o acervo estático. FastAPI é usado para desenvolvimento local e para as rotas de consulta da Câmara.

O acesso principal **Raio-X dos senadores** abre a visão do Senado, com seleção direta do mandato no cabeçalho. A maquete isométrica é um SVG local. A perspectiva do fundo e os planos elevados são desenhados em CSS, sem dependência de WebGL.

A interface distribui a fonte variável DM Sans no próprio site (licença em dm-sans-license.txt). Os cartões compartilham um contorno externo claro e um filete interno escuro.

### Mapa e consultas

A aba Mapa e consultas cruza as 27 malhas de UFs e cinco regiões do IBGE com o cadastro parlamentar da coleta. Cada cor mede uma contagem. A camada de votação exige identificar a deliberação; quando há várias sobre a mesma matéria, o visitante escolhe uma. Os filtros, a pergunta e a votação selecionada têm URL compartilhável. O cadastro mostra o partido na coleta; a camada nominal da Câmara usa a sigla na votação. No Senado o acervo nominal desta edição contém a UF e o voto, por isso o filtro de sigla está disponível na camada de representação.

A pesquisa usa regras locais para três famílias de perguntas. Faltas somam dias de ausência por partido do cadastro e exibem denominadores. Divergência conta pares Sim/Não com orientação explícita do próprio partido na votação, excluindo blocos, liberações e demais posições; cada divergência abre a votação. Consultas sem cobertura são sinalizadas. Para reconstruir o índice e a geometria, execute `python collect_atlas.py` depois da coleta legislativa e antes de `python package_site.py`.

### Navegação e pesquisa

A página inicial é Pesquisa. Cada resposta calculada reúne uma tabela e um mapa por UF da respectiva medida. Nas divergências, o mapa soma os registros dos dez nomes exibidos. A aba Mapa permanece como explorador independente. Links antigos de mapa contendo pergunta encaminham para Pesquisa e conservam os parâmetros. O padrão visual e os nomes canônicos estão em DESIGN.md.

A consulta de votos reconhece o código da matéria, Casa, UF, região, etapa e posição. Um classificador lexical Bayes pequeno auxilia a identificação da posição, juntamente com regras explícitas. A contagem vem das linhas nominais da coleta. A edição não usa LLM externo. O indicador PLs assinados conta identificadores distintos na união de primeiras e demais assinaturas.

## Operação da atualização compartilhada

O Site publicado inclui na sua fonte o diretório jobs e ATUALIZACAO.md. Cada execução parte da edição vigente e usa uma credencial de publicação de curta duração emitida pelo Sites. O cabeçalho informa os horários em Brasília. Eles representam a conclusão da coleta e não a hora em que o Congresso registrou cada fato. Uma falha de fonte, validação ou implantação mantém o último lote publicado. Se o ano novo ainda não tem a cobertura mínima de registros exigida, o coletor preserva a edição anterior com sua data original. Para executar localmente, use `python refresh_data.py public-data` antes do empacotamento.

Agendamento ativo na nuvem do Sites: 00h30, 06h30, 12h30 e 18h30 (America/Sao_Paulo). Automação vinculada: Atualizar dados da Câmara e do Senado. A verificação inicial confirmou a implantação pública, os dois horários exibidos e a recuperação do coletor a partir de um checkout novo da fonte publicada.

Os raios-X das duas Casas compartilham as cinco abas Visão geral, Parlamentares, Propostas, Votações e Comparar. A Visão geral usa o mesmo componente para selecionar um mandato, ler o resumo e abrir deliberações recentes. Em Propostas do Senado, a busca cobre os PLs com autoria vinculada aos senadores do cadastro, deduplicados por matéria. A exploração de indicadores dos deputados fica em Parlamentares. Links anteriores com critério de ordenação são redirecionados para essa tela.

### Ficha de votação e CSV verificável

A ficha explica o objeto quando a descrição oficial começa com uma formulação reconhecida (por exemplo, retirada de pauta, urgência, parecer ou emenda). O enquadramento usa regras locais e mostra o trecho original e a fonte. Descrições ambíguas ficam com o registro oficial. O placar e os registros individuais continuam vinculados à decisão específica.

Na pesquisa, Baixar tabela (CSV) exporta as linhas visíveis com consulta, recorte, coleta e links. Nas respostas agregadas, Baixar registros do cálculo (CSV) inclui os perfis ou pares voto/orientação usados nas contagens exibidas. Os CSVs usam UTF-8 com BOM, ponto e vírgula e proteção contra fórmulas em campos de texto. Testamos downloads pelo navegador e reconciliamos os totais com os registros.

### Linha do tempo de cada proposta

A ficha da Câmara agrupa por data os andamentos do arquivo anual proposicoesTramitacoes, os documentos de alteração ligados por uriPropPrincipal e as votações vinculadas à proposta. O botão de histórico anterior consulta diretamente a API da Câmara para a tramitação e para as deliberações anteriores; em caso de indisponibilidade, mantém o recorte anual. Decisões fora da edição local abrem o registro oficial. No Senado, a ficha interna da matéria reúne a apresentação, movimentações, informes com documentos, emendas e suas decisões explícitas, publicação de norma e deliberações identificadas no acervo. Datas coincidentes não são usadas para inferir vínculos. Apresentação de uma emenda e decisão de aprová-la ou rejeitá-la têm registros distintos. A interface reproduz ementas e descrições documentadas, sem gerar diferenças de redação por inferência.

O coletor collect_history.py integra o ciclo de refresh_data.py após a coleta das duas Casas. Os índices são particionados pelo identificador da matéria. A consulta pública das etapas da edição funciona mesmo se a fonte ficar temporariamente fora do ar.

### Hoje no Congresso

O boletim acima da pesquisa usa a data dos atos, em Brasília, e os índices da edição. Conta separadamente matérias distintas que tiveram andamento e deliberações vinculadas à data. Ao expandir, o visitante vê as matérias ou decisões com seus links. Se a edição ainda não cobrir o dia atual, o boletim anterior aparece apenas sob sua data. A coleta automática gera hoje.json após as linhas do tempo.
