# Validação do chat: lógica, pesquisa e estudos
Execute `node tests/question-routes.cjs` (Playwright com Chromium, indique `CHROMIUM_PATH` se necessário). A suíte usa a tela de chat em um viewport Android e intercepta os provedores. Em 4.39, 10 de 23 perguntas foram encaminhadas incorretamente; use a suíte para impedir regressões.
- Lógica: uma conta com os preços fornecidos e uma hipótese em que “hoje” é fictício não precisam de web. O modelo recebe o enunciado original.
- Pesquisa: pedidos explícitos de pesquisa ou de estudos publicados, resumo de notícias e previsão do tempo devem ir à web quando permitida. Só a pergunta pública é enviada. Projetos, anexos e preferências de privacidade não mudam.
- Estudos: explicações, exercícios e pedidos de pistas ficam no chat; continuação recebe o contexto. O modo Wikipédia não consulta sem consentimento e usa os trechos públicos sem enviar o histórico ou acionar memória.
- Criação: notícias fictícias e roteiros não disparam consulta automática.
A suíte verifica fluxo, dados transmitidos e tratamento de consentimento. Não avalia o texto gerado pelo Gemini nem a relevância dos resultados do Exa. Para confirmar na produção com uma conta de teste autorizada, exemplos: “Quanto é 15% de 240?” (36, sem busca); “Encontre estudos sobre o sono e a memória” (pesquisa, sem inventar referências); “Me dê uma pista sobre frações sem resolver” seguido de “Pode dar outra pista?” (contexto preservado, sem gabarito).

## Casos adicionais (4.41)
O teste inclui 31 perguntas de encaminhamento e 5 cenários de recuperação. Extensões: contas com condições declaradas no meio da frase, planos de estudos com “hoje”, cotações e notícias digitadas sem ponto de interrogação. A suíte também verifica limite 429, falha HTTP 502 com nova tentativa manual, cancelamento em andamento e comportamento do cartão temporário após nova resposta ou nova conversa. Chamadas externas continuam simuladas.

## Avisos de cota (4.42)
A busca separa cota diária da conta, outro limite do piloto e limite ou indisponibilidade do Exa. Depois de uma negativa do controle já existente, pode consultar somente o contador da conta autenticada para explicar o limite diário; em caso de dúvida, mantém o aviso geral. O aplicativo preserva a pergunta. Não alteramos limites, provedor, cobrança nem consentimento.
