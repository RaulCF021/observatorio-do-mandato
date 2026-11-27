# Observatório do Mandato — do mapa ao voto individual

O Observatório é uma plataforma web de fiscalização legislativa. Reúne dados públicos da Câmara e do Senado em painéis, mapas e fichas de votação. Este estudo de caso acompanha um recorte da Câmara, desde a escolha do estado até a comparação de dois deputados.

## Problema

Quero saber quando os representantes do meu estado votaram de formas diferentes e se essa diferença aparece em outras decisões. Os registros da Câmara permitem responder, mas preciso juntar informações de várias votações e conferir quando os dois deputados participaram da mesma decisão.

## Demonstração em 60 a 90 segundos

1. Abra o Ceará na aba Mapa. Em **Minha bancada**, filtre 25/11/2026 a 25/11/2026.
2. Abra a votação do substitutivo ao PL 4887/2023. Mostre o placar do Ceará na lista e os votos individuais filtrados por UF na ficha.
3. Clique em **Comparar um Sim e um Não de CE**. O painel **Afinidade de voto** mostra a concordância do par, quantas votações sustentam o percentual e os registros de cada lado.
4. Aplique **PL 4887/2023** no campo de termo. Abra a votação na lista de divergências e confira a fonte oficial. Copie o link da comparação para compartilhar o par e os filtros.

Se o acervo já estiver em outro ano, use uma decisão dividida da edição disponível. A demonstração compartilha o recorte, que é recalculado sobre a edição vigente ao abrir o link. [Abrir o Ceará](https://observatorio-do-mandato.stripypansy2.chatgpt.site/?v=afinidade-20261127#mapa?uf=CE&inicio=2026-11-25&fim=2026-11-25)

## Resultado medido na demonstração

Na edição consultada em 27/11/2026, a bancada do Ceará registrou 13 Sim e 4 Não na votação do substitutivo. O atalho abriu AJ Albuquerque e André Fernandes. Dos 173 registros de votações nominais disponíveis no recorte completo da Câmara, 101 tinham posição binária comparável para ambos. Em 46, os dois votaram igual, o que dá 45,5% de concordância. Ao filtrar pelo PL 4887/2023, a amostra caiu para uma decisão comparável e os dois divergiram. Essa diferença mostra por que o painel apresenta percentual e denominador juntos. [Abrir a comparação](https://observatorio-do-mandato.stripypansy2.chatgpt.site/?v=afinidade-20261127#comparar?a=204549&b=220657&painel=afinidade)

Validação da entrega: quatro testes JavaScript, onze testes Python, fluxo publicado do mapa até a cópia do link e conferência de layout a 360 px. Os números descrevem a edição usada na demonstração.

## Como construí

| Camada | Decisão técnica |
| --- | --- |
| Coleta | Python busca registros oficiais em uma VPS, valida o lote e publica um manifesto que aponta para uma edição imutável. |
| Dados | O navegador fixa a edição ao abrir a página. A comparação usa o índice nominal para localizar os arquivos de votos e carrega em paralelo somente os grupos necessários para o recorte. |
| Métrica | Para cada dupla, comparo apenas deliberações em que os dois têm um Sim ou Não sem conflito no registro. Concordância é o número de posições iguais dividido pelo número de votações comparáveis. |
| Interface | JavaScript calcula o percentual, mostra o denominador e liga cada observação à ficha oficial. A lista de afinidade tem um mínimo ajustável de votos em comum, com 10 como padrão. |
| IA | O chat do projeto usa FastAPI para encaminhar perguntas e consultar dados oficiais. A métrica de afinidade é uma contagem reproduzível e independente do chat. |

## O que eu explicaria em entrevista

O caso mais fácil de interpretar errado é uma concordância de 100% apoiada em uma única votação. Por isso o painel mostra o denominador junto do percentual, e a lista de outros deputados exige uma amostra mínima. O percentual é descritivo e não controla agenda, período em exercício ou orientação partidária. Abstenções e registros ausentes ficam fora do denominador. O filtro por termo busca no código e na descrição da votação.

Cada consulta usa os dados de uma edição consistente. Isso evita que uma atualização da VPS no meio da navegação misture o índice de uma edição com os votos de outra. As fontes e os critérios ficam acessíveis junto do resultado.

## Texto para o portfólio

Construí o Observatório do Mandato, uma plataforma que coleta e valida dados oficiais da Câmara e do Senado e publica edições automaticamente em uma VPS. Implementei uma análise de afinidade entre deputados com base em votações nominais comparáveis. A interface mostra o tamanho da amostra, permite conferir cada voto na fonte oficial e compartilha a dupla e os filtros por URL.
