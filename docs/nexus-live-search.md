# Piloto: pesquisa na web dentro da NEXUS

A versão 4.26 inclui o fluxo da pesquisa integrada. O provedor fica indisponível sem a chave do plano gratuito guardada no servidor. Os testes automatizados usam respostas simuladas.

## Comportamento
- Em + → Pesquisa automática, o usuário autoriza o envio de perguntas públicas ao buscador Tavily. A preferência é por conta no aparelho, desligada por padrão. Há também modo manual "Pesquisar na web".
- O roteamento conservador busca termos de atualidade e perguntas explícitas; não manda anexos, memória, histórico, dados de projetos, nem texto que case com filtros de e-mail/senhas/números ou registros privados. Filtros não garantem detectar dados pessoais: o aviso explica para não digitá-los. "Sem web desta vez" desvia a pergunta para o chat comum após ação explícita.
- A consulta sai apenas após Enviar. O resultado é um resumo do buscador, não uma verificação independente de cada afirmação. A função valida e contabiliza resultados HTTPS de fontes distintas, mas envia ao navegador só o resumo, horário da consulta e contagem. Nenhum link aparece por padrão. Sem fontes, não mostramos resposta factual; sem resumo, pedimos para reformular. A saída é transitória, não entra no histórico ou memória e não é remetida ao Gemini.
- Não há fallback ou repetição automática em erro. A infraestrutura vê apenas a consulta atual; a API externa tem sua própria política. Evite saúde, finanças e dados sensíveis no piloto.

## Ativação (pendente)
1. Após autorização, um responsável cria um projeto/chave no plano Researcher gratuito da Tavily, sem cartão e sem ativar pay-as-you-go. A página oficial informa 1.000 créditos/mês. A busca basic usa 1 crédito, com auto_parameters desligado e nenhuma outra chamada. Confirme que esse projeto/key não é compartilhado com outro app.
2. Revise a minuta nexus-live-search-quota.sql e aplique via fluxo de migração autorizado. Confirme uma reserva atômica por requisição, 5 buscas/dia por pessoa, máximo de 600/mês no app e negação para papéis public/anon/authenticated. A reserva não é devolvida em falha a fim de limitar tentativas.
3. Implante a função nexus-search com sua política de JWT apropriada e chave NEXUS_TAVILY_API_KEY como Secret no Supabase. Sem a chave, ou com NEXUS_WEB_SEARCH_ENABLED=false, a busca fica desligada. Nunca cole a chave no chat ou no commit. Depois de salvar a chave do plano gratuito, valide um caso real de consulta pública, sem habilitar cobranças.
4. Execute node tests/web-search.cjs e faça o teste em um Android. Teste também desativação, o perfil Cliente e consultas confidenciais fictícias antes de disponibilizar.

## Documentação oficial
- https://www.tavily.com/pricing
- https://docs.tavily.com/documentation/api-credits
- https://docs.tavily.com/documentation/api-reference/endpoint/search
