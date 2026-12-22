# Zeraí

Fila de jogos compartilhada para um grupo de amigos: prioridades do grupo e individuais,
quem joga cada jogo, histórico de alterações e, nas próximas fases, jogatinas agendadas e
progresso calculado pelas conquistas da Steam.

O documento da ideia está em [`docs/ideia.pdf`](docs/ideia.pdf).

## Stack

- Next.js 16 (App Router, Cache Components) com TypeScript
- PostgreSQL com Prisma 7
- Better Auth com login Google
- Tailwind CSS 4
- APIs públicas da loja Steam (busca e detalhes de jogos)

## Rodar localmente

Requer Node.js 24 ou mais recente.

```bash
npm install
cp .env.example .env          # preencha os valores
npx prisma dev --name zerai --detach   # PostgreSQL local; copie a URL para DATABASE_URL
npx prisma migrate dev
npm run dev
```

Para parar o banco local: `npx prisma dev stop zerai`.

### Login Google

1. Em https://console.cloud.google.com/apis/credentials, crie um "ID do cliente OAuth" do tipo
   "Aplicativo da Web".
2. Em "URIs de redirecionamento autorizados", adicione
   `http://localhost:3000/api/auth/callback/google` (e a URL de produção, quando houver).
3. Copie o ID e a chave secreta para `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.

## Publicar na Vercel

1. Crie o banco no Supabase ou Neon e copie a connection string.
2. Importe o repositório do GitHub na Vercel.
3. Configure as variáveis de `.env.example`. `BETTER_AUTH_URL` deve ser a URL de produção.
4. Aplique as migrações no banco de produção: `npx prisma migrate deploy` com o
   `DATABASE_URL` de produção.
5. Adicione `<URL de produção>/api/auth/callback/google` no Google Cloud.

O `postinstall` roda `prisma generate`, então a Vercel gera o cliente Prisma no build.

## Scripts

| Comando             | O que faz                     |
| ------------------- | ----------------------------- |
| `npm run dev`       | Servidor de desenvolvimento   |
| `npm run build`     | Build de produção             |
| `npm run lint`      | ESLint                        |
| `npm run typecheck` | Verificação de tipos          |

## Estrutura

```
prisma/schema.prisma         Modelos (autenticação + app)
src/app/actions/             Server Actions (cada uma valida sessão e permissão)
src/app/g/[groupId]/         Páginas do grupo: fila, jogo, membros, listas, histórico
src/lib/                     Auth, Prisma, Steam, histórico, rótulos
src/components/              Componentes de interface
```

## Regras de permissão

- Qualquer membro do grupo adiciona jogos, reordena a fila, muda status e define participantes.
- Dropar ou remover um jogo do grupo exige votação dos participantes do jogo: aprova com mais da metade e expira em 7 dias. Um jogo dropado pode voltar para a fila sem votação.
- Qualquer membro agenda, cancela e registra jogatinas e marca interesse nos jogos. O interesse só aparece como contagem; não reordena a fila.
- As datas das jogatinas usam o horário de Brasília (`America/Sao_Paulo`).
- Cada um edita só a própria lista; os outros membros do grupo apenas visualizam.
- Toda alteração é registrada no histórico do grupo.
