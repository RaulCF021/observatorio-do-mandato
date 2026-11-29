# Observatório · interface

A barra principal contém quatro links: Pesquisa, Mapa, Raio-X dos deputados e Raio-X dos senadores. Cada link usa uma borda contínua, uma seta e um estado de foco. A página ativa acrescenta um traço âmbar. Títulos informativos ficam fora da navegação. As abas de cada Casa usam o mesmo componente em live.js.

Pesquisa é a página inicial. Desde a integração de 19/11/2026, consulta.js substitui a caixa de pesquisa por conversa com o motor Consulta Câmara. Hoje no Congresso permanece acima. A conversa mostra resposta, fontes oficiais e evidências, aceita continuação e oferece Nova conversa. O chat cobre a Câmara; a aba Mapa conserva filtros territoriais e as duas Casas. Mapas de respostas do chat não são gerados nesta integração.

consulta.js é responsável por estado e formulário da conversa; consulta_api.py valida e executa pedidos. O estado visual fica apenas na memória da aba. Em falha, o texto volta ao campo, com mensagem acessível; o botão de envio fica bloqueado durante a consulta. Repetir a mesma pergunta após falha reutiliza o identificador do pedido para recuperar o resultado sem duplicar uma execução concluída. Nova conversa gera outra sessão. style.css mantém a superfície, DM Sans, bordas e foco existentes.

A fonte DM Sans, as bordas, o fundo em perspectiva e os indicadores de foco são definidos em style.css. As superfícies usam azul-ardósia, texto marfim e âmbar para seleção. No celular, a tabela e o mapa são empilhados.

Raio-X das duas Casas: uma lista de abas em live.js define rótulos e ordem; houseOverview gera as duas visões gerais. Mudanças nessa estrutura devem ser testadas nas duas Casas.

Dados compartilhados: archive.js é o único resolvedor da edição. Cada carregamento fixa o manifesto da VPS para evitar misturar lotes. O cabeçalho mostra as datas daquela edição e o estado da coleta automática; uma tentativa falha não substitui os horários de sucesso. Não existe fallback silencioso para o lote antigo embutido quando a origem de produção está configurada.

Minha bancada ocupa a coluna ao lado do mapa na camada Representação da Câmara, com o mapa acima em telas estreitas. A UF ativa ganha contorno âmbar. Cada decisão mostra data, órgão, descrição e placar com rótulos de texto. Datas e paginação ficam na URL. A ficha da decisão abre na mesma UF e oferece retorno para o recorte de origem.

Afinidade de voto entra no comparador da Câmara. Os dois nomes e a fração de votos iguais precedem a lista de decisões. As barras da lista de colegas são acompanhadas pelo percentual e pela amostra em texto. Os filtros da afinidade ficam na URL. O atalho em uma votação dividida abre a análise com um par observado naquela votação.

Confere esse voto? tem entrada em Pesquisa e um atalho na conversa. A pessoa revisa os dados extraídos pela IA ou preenche os mesmos campos manualmente. A ficha identifica a Casa, a pessoa, a data, o objeto da decisão e as fontes oficiais. Quando a proposta teve várias decisões, é preciso selecionar uma. Somente os identificadores da Casa, da votação e do parlamentar compõem o link compartilhável. A afirmação digitada e os campos de revisão ficam na memória da aba.

## Edição de 29 de novembro
A pesquisa abre com o boletim das duas Casas sobre uma grade cartográfica e a maquete do Congresso já presente nos painéis. A data precede o título. A área seguinte reúne conversa e conferência de votos em duas colunas no desktop e em uma coluna no celular. Os títulos editoriais usam uma serifada de sistema. A interface de dados usa DM Sans. Referências de organização e leitura: [Data Explorers](https://ourworldindata.org/explorers) e [Atlas do IBGE](https://www.ibge.gov.br/geociencias/todos-os-produtos-geociencias/16633-atlas-geografico-escolar.html).
