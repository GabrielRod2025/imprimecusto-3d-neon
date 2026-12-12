# ImprimeCusto 3D Neon

Calculadora de custos para impressão 3D com orçamento por peça e por lote, catálogo de impressoras e filamentos, simulador de taxas e integrações opcionais.

## Começar

- Abra `public/oficina.html` no navegador para usar a calculadora local, salvar orçamentos e imprimir propostas. Os dados desse modo ficam no navegador. Use a exportação de backup para transferi-los.
- Para rodar o aplicativo completo, instale Node.js 22 ou superior, execute `npm ci`, copie `.env.example` para `.env` e execute `npm run dev`. Acesse `http://localhost:3000`.
- Use `npm run lint`, `npm run test:regression` e `npm run build` para validar alterações. Use `npm start` para servir a compilação.

## Configurar serviços próprios

1. Crie um projeto Firebase, ative os métodos de login desejados e preencha as variáveis públicas `VITE_FIREBASE_*`. Adicione o domínio do aplicativo à lista de domínios autorizados.
2. Configure `FIREBASE_PROJECT_ID` com o mesmo projeto da interface. Defina o mesmo e-mail verificado em `ADMIN_EMAIL` e `VITE_ADMIN_EMAIL`. Substitua `ADMIN_EMAIL_A_CONFIGURAR` no arquivo de regras local antes de aplicar as regras ao banco escolhido.
3. Configure `APP_URL` para a URL oficial do seu aplicativo. Para OAuth, cadastre o callback do Mercado Livre em `/api/ml/oauth-callback` e o do Mercado Pago em `/api/integrations/mercadopago/callback`. Use instância única, pois os estados OAuth de uso único ficam em memória.
4. Para integrações de marketplace, use suas próprias credenciais e uma chave aleatória `ENCRYPTION_SECRET` de pelo menos 32 caracteres. Guarde o diretório `.neon-runtime-data/` em armazenamento privado persistente. O webhook do Mercado Pago está desativado nesta distribuição. A consulta autenticada do status de pagamentos está disponível.
5. Para IA, configure sua chave Gemini no servidor. A disponibilidade de cada modelo depende do catálogo da conta. Use as taxas das suas próprias plataformas para validar os cálculos antes de vender.

Mantenha o arquivo `.env`, credenciais de serviço e bancos locais fora do Git. As variáveis prefixadas com `VITE_` são visíveis no navegador.

Distribuído sob a [licença MIT](LICENSE).
