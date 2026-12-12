# Pesquisa web da NEXUS, modo gratuito

A busca usa o plano Starter da Exa, sem cartão nem ativação de faturamento. Crie uma chave exclusiva para a NEXUS e salve apenas em Edge Function Secrets, nome `NEXUS_EXA_API_KEY`. Sem chave, com a chave errada ou com `NEXUS_WEB_SEARCH_ENABLED=false`, a busca fica desativada ou exibe um aviso. Não há outro provedor, retentativas automáticas ou fallback pago.

A NEXUS usa uma única consulta Search auto por tentativa, até cinco resultados com trechos, sem resumos por página nem pesquisa profunda. O limite do banco é cinco tentativas por conta/dia e 600 no total/mês, inferior à franquia Starter para esse perfil de uso. Use uma chave exclusiva e não habilite faturamento. Consulte [preços e franquia](https://exa.ai/pricing/) e [referência de Search](https://exa.ai/docs/reference/search). A primeira pesquisa automática exige aceite. Enviamos só a pergunta pública, sem anexos, identificador do usuário, histórico, memória ou instruções de projeto. Links não são exibidos; sem resultados utilizáveis o sistema não tenta outra fonte e não inventa.

Teste simulado: `node tests/web-search.cjs`. Para teste real, salve a chave no painel privado e inicie uma consulta pública pela NEXUS. Não cole a chave em mensagens ou no código.
