# AGENTS.md — Belentani.cv-ai

Contexto breve y determinista para agentes que trabajen en este repositorio.

## Stack
- Tipo detectado por auditoría: next
- Dependencias clave: next, react, typescript, tailwindcss
- Ecosistemas: npm

## Comandos
- `npm run build` — next build && node scripts/copy-build.mjs
- `npm run db:generate` — prisma generate
- `npm run db:migrate` — prisma migrate dev
- `npm run db:push` — prisma db push --accept-data-loss
- `npm run db:reset` — prisma migrate reset
- `npm run dev` — next dev -p 3000
- `npm run lint` — eslint .
- `npm run start` — node scripts/start-standalone.mjs
- `npm run typecheck` — tsc --noEmit

## Reglas para agentes
- No reescribir historia ni hacer force-push.
- No tocar assets de audio, vídeo, letras, prompts ni composiciones.
- Cambios pequeños y verificables; ejecutar lint/test si existen.
- No commitear secretos ni ficheros `.env`.
