# Consulta Câmara dentro do Observatório

## Decisão e escopo

Incorporar uma cópia versionada do motor Python do repositório Consulta Câmara. Conforme correção do usuário em 19/11/2026, a conversa substitui a caixa de pesquisa atual, mantendo Hoje no Congresso acima. Usa `/api/consulta/chat` no backend FastAPI do Observatório. O projeto acadêmico, seu repositório, serviço e endereço permanecem independentes.

Um link externo não atende à experiência solicitada. Compartilhar o serviço acadêmico acoplaria disponibilidade, limites e armazenamento. A cópia local exige trazer melhorias explicitamente, mas permite preservar a avaliação e evoluir o produto.

## Arquitetura

Navegador → API do Observatório → LangGraph → planejamento validado → fontes oficiais → cálculos Python → resposta com evidências. A chave do modelo existe somente no servidor. SQLite guarda conversas e limites em diretório exclusivo. O chat cobre a Câmara; a pesquisa e os painéis existentes continuam incluindo o Senado.

O frontend estático pode configurar a origem HTTPS da API. O serviço Python precisa de hospedagem contínua, como VPS. A publicação estática sozinha não executa Python.

## Plano de implementação

- [x] Copiar dependências internas do motor, registrar commit e hashes e adaptar imports para pacote privado.
- [x] Criar rotas próprias, configuração isolada, limites, tratamento de falha e ciclo de vida do banco.
- [x] Inserir conversa acessível na Pesquisa, preservar contexto, mostrar fontes e permitir nova conversa.
- [x] Validar contrato, isolamento, falta de credencial e pergunta com continuação na interface.
- [x] Documentar instalação, publicação e evidências reais sem modificar o serviço acadêmico.

## Verificação

Testes do adaptador usam respostas simuladas para verificar roteamento e continuidade sem custo. A validação pela interface com modelo real deve ser identificada separadamente. Falhas de provedor não podem aparecer como respostas concluídas. A indisponibilidade do chat não deve impedir a consulta do acervo.

## Evidência em 19/11/2026

Cinco testes de integração passaram. O teste do grafo usa LangGraph e SQLite reais, modelo/fontes simulados, e verifica continuidade, isolamento e idempotência. Compilação Python e sintaxe de consulta.js passaram. No navegador local, a pesquisa nova, erro de configuração, preservação da pergunta e Nova conversa foram observados. A auditoria estática identificou um apontamento em senate.js:99, código anterior à integração; não é evidência de validação visual completa.

Bloqueio inicial resolvido após consulta autorizada ao outro chat: havia uma chave SSH diferente daquelas em ~/.ssh. A implantação criou somente o serviço Observatório, seus diretórios, arquivo de credencial exclusivo e hostname. Os 11 contêineres preexistentes conservaram datas de início; o endpoint acadêmico continuou saudável.

Publicação final: Sites versão 16, commit `000fd037ff879cd0f280168838e99925836cd60e`, API `https://observatorio-api.79.182.128.78.sslip.io`. CORS foi verificado para a origem exata do Sites. O navegador confirmou GPT-5.4, resposta com fonte de perfil e continuação com fonte de profissões para a mesma parlamentar. Largura 360 px não apresentou overflow. Captura local em `var/consulta-publicada.jpg`.

A primeira sugestão sobre listagem de deputados por UF/partido retornou resposta genérica. Essa sugestão excedia o catálogo da cópia incorporada e foi substituída por consultas suportadas; não houve ampliação silenciosa das capacidades nem alteração do projeto acadêmico. A coleta dos painéis continua independente do chat.
