# App do Girlies

React + Vite + TypeScript. Fala só com as funções públicas do banco (`supabase/README.md`).

- `npm ci && npm test`: regras das telas.
- Ponta a ponta: `npx supabase start` na raiz e depois `npm run e2e` aqui (usa `CHROME` para apontar outro navegador e `TELAS` para guardar imagens). Roda contra o banco local, nunca contra o real.
- `npm run build`: compila para `teste/`, que o GitHub Pages serve em https://matheus-batista-studio.github.io/app-habitos-em-grupo/teste/. Para publicar, compilar e levar `teste/` para a `main`.

`.env.production` só tem valores públicos. `VITE_CONTA_POR_EMAIL` liga a conta por e-mail e "Já tenho conta"; antes de ligar, o endereço do app precisa estar em Authentication > URL Configuration, e o envio de e-mail precisa de um serviço próprio, porque o embutido do Supabase só atende a equipe do projeto.
