# NEXUS IA: piloto Android
Instalador de teste para Android 8.0 ou superior. O APK tem um lançador com o ícone da NEXUS e abre a versão online oficial em uma aba personalizada do Chrome; se o Chrome não estiver disponível, solicita o navegador Android padrão. Não é uma cópia nativa do chat, não funciona offline e não acessa credenciais, arquivos ou microfone diretamente. O APK não solicita permissões e não aceita URLs vindas de outros apps. Nenhum serviço ou conta de distribuição foi criado.

## Compilar
Use Android SDK Platform 35 e Build Tools 35.0.0, Java 21, Eclipse Compiler for Java 3.40.0 e zip. Configure as variáveis documentadas em `build.sh` e execute `./build.sh` desta pasta. Mantenha a chave de assinatura piloto fora do repositório. Nunca adicione segredos nem APK privado a um commit. O script confere assinatura, alinhamento, pacote e versão mínima. A chave é exclusiva para o piloto, não é uma assinatura de produção.

## Teste no dispositivo
Abra o APK em um Android 8 ou superior. Confirme o ícone NEXUS IA, toque em “Abrir a NEXUS”, confira o domínio HTTPS no navegador e a tela de entrada 4.22. Entre com sua própria conta, envie uma pergunta de teste e abra a aba Guri. Se não instalar, anote a mensagem exata e a versão do Android. Não desative o Play Protect.
