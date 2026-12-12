# Versão web e atualização no Android

O APK piloto é só a entrada para a NEXUS web. Alterações na web não exigem um APK novo.

Em cada release, atualize o título/versão da interface e o marcador `<meta name="nexus-release" content="X.Y">` em `conta.html`, e publique o mesmo `X.Y` em `nexus-version.json`, no mesmo commit. O service worker não guarda esses arquivos; o navegador checa o manifesto ao abrir, ao voltar para a página ou periodicamente enquanto ela está visível. Se o cache do site ainda não entregar o HTML novo, o app não recarrega a versão antiga.

A atualização automática só acontece em uma tela sem trabalho pendente e sem perda da sessão ativa. Se não for seguro, o app mostra «Atualizar», preserva rascunhos, anexos e respostas não salvas, e explica se será necessário entrar novamente. Instalações antigas precisam abrir uma versão nova pela primeira vez para receber o mecanismo.

Teste: `node tests/auto-update.cjs` (Chromium).
