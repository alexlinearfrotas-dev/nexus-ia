# NEXUS: integrações para um piloto privado

## O que esta versão oferece

- Perfis Cliente e Equipe na conta autenticada. Só o administrador, validado no servidor, pode atribuir um perfil. Atribuir um perfil não concede acesso aos arquivos, conversas ou serviços externos de outra pessoa. As permissões dos recursos existentes não foram alteradas.
- Continuação de tarefas com um resumo escolhido pelo usuário. Usa o Gemini existente. Não envia o histórico de outros chats nem executa operações externas.

## Gmail: próxima integração

1. Criar um cliente OAuth Web do Google para a NEXUS e habilitar a API do Gmail no projeto Google Cloud. Registrar exatamente o retorno HTTPS da integração.
2. Começar com contas de teste. `gmail.metadata` permite cabeçalhos, não o corpo nem buscas pelo parâmetro `q`; avaliar `gmail.readonly` somente se leitura e busca forem realmente necessárias. Os dois escopos são restritos e uso externo pode exigir verificação do Google e avaliação de segurança.
3. Autenticar a conta NEXUS primeiro. Vincular a autorização ao seu identificador, validar state e usar PKCE conforme o cliente. Consumir a tentativa apenas uma vez e trocar o código no servidor. Não colocar o segredo OAuth ou refresh token no app ou chat.
4. Guardar tokens criptografados somente se necessário, oferecer desconexão e exclusão, e não enviar o conteúdo de e-mails ao modelo neste piloto. Nenhum escopo de envio ou modificação.

Referências: [Gmail Scopes](https://developers.google.com/workspace/gmail/api/auth/scopes), [OAuth para aplicações web](https://developers.google.com/identity/protocols/oauth2/web-server) e [User Data Policy](https://developers.google.com/workspace/workspace-api-user-data-developer-policy).

## Tarefas em sites: próxima integração

- O site/PWA não controla páginas de outra origem. Prefira a API oficial do serviço; para sites sem API, a alternativa é um navegador separado e isolado por usuário.
- Começar com uma ação específica em um site de teste. Mostrar site, conta, ação, dados e destino antes da aprovação. A autorização deve expirar, ser específica e ser consumida uma só vez.
- Não usar uma sessão compartilhada. A pessoa faz login e resolve verificações interativas. Se a página ou o destino mudar, interromper e solicitar nova aprovação. Registrar resultado e parar sem repetir se não houver confirmação.

Referências: [Política de mesma origem](https://developer.mozilla.org/docs/Web/Security/Defenses/Same-origin_policy) e [permissão activeTab para extensões Chrome](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab).
