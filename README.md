# Condominioflorida

Crie para mim um app de iPhone e Android para # Projeto: Sistema de Agendamento — Condomínio Flórida (Mobile-First Web App / PWA)



Atue como um **Engenheiro de Produto Full-Stack Sênior** e **Designer de UI/UX Mobile-First**.

Construa uma aplicação web responsiva (PWA-ready, foco absoluto em mobile) para agendamento e controle de acesso às áreas comuns (**Piscina** e **Salão de Festas**) do **Condomínio Flórida**, utilizando a stack nativa do projeto (**React + TypeScript + Tailwind CSS + shadcn/ui + Supabase**).



---



## 1. Identidade Visual & UX (Mobile-First Premium)

- **Idioma:** 100% Português do Brasil (`pt-BR`).

- **Estética:** Moderna, limpa e acolhedora (padrão residencial médio/alto padrão). Paleta sugerida: tons claros/neutros de fundo, verde-esmeralda ou azul-petróleo como cor primária (remetendo à piscina/arquitetura), amber para pendentes, vermelho apenas para erros/alertas.

- **Alvos de toque:** Botões e itens clicáveis com altura mínima de `44px` (`min-h-[44px]`).

- **Navegação:** `Bottom Navigation Bar` fixa no mobile (adaptada para sidebar/top bar em desktop/tablet):

  - Para **Condômino:** `Início` | `Agenda` | `Minhas Reservas` | `Perfil`

  - Para **Gerente/Admin:** `Painel` | `Scanner QR` | `Agenda Geral` | `Ocorrências`

- **Feedback & Estados:** Skeletons de carregamento, toasts claros, estados vazios bem ilustrados, transições suaves e feedback visual/sonoro no modo Scanner.



---



## 2. Perfis de Acesso & Segurança (Supabase Auth + RLS)

Use **Supabase Auth** + tabela `profiles` com papéis (`role`): `'condomino' | 'gerente' | 'admin'`.

- Todo usuário está vinculado a `bloco`, `apto` e status `ativo` (boolean).

- **RLS (Row Level Security) obrigatório em todas as tabelas:**

  - `condomino`: vê apenas suas próprias reservas, seus QR tokens e a disponibilidade agregada (sem expor nome/apto de outros moradores).

  - `gerente` / `admin`: acessa todas as reservas, realiza check-in via Scanner, gerencia áreas e registra ocorrências.

- **Rota protegida:** Redirecionamento automático conforme o `role` após login.



---



## 3. Regras de Negócio & Arquitetura no Supabase



### A. Áreas e Agendamento sem Conflito (`Double Booking`)

- Áreas iniciais via seed:

  - **Piscina (`pool`):** blocos pré-definidos (ex.: `08:00–14:00` e `14:00–20:00`).

  - **Salão de Festas (`hall`):** período integral ou parcial configurável por área.

- **Prevenção de conflito no banco:** Crie uma constraint `EXCLUDE USING gist` com `tstzrange` (extensão `btree_gist`) ou função RPC transacional para garantir que duas pessoas nunca reservem o mesmo horário simultaneamente.

- **Fluxo de pré-reserva:** O condômino escolhe área, data e bloco -> vê resumo com regras -> confirma -> status nasce como `confirmed` (ou `pending` com expiração opcional) e já habilita a geração do QR Code.



### B. Diferencial Crítico: Validação Presencial por QR Code Dinâmico

- O QR Code **não** deve conter apenas o ID puro da reserva (evitando prints/fraudes).

- **Geração (Edge Function ou RPC segura):** Ao abrir uma reserva ativa em *"Minhas Reservas"*, gere um token único temporário (`jti_nonce` + `expires_at` curto, ex.: 60–120 segundos) salvo na tabela `qr_tokens` com contador visual regressivo e botão de renovar.

- **Leitura (Tela do Gerente — Scanner QR):**

  - Use a câmera do dispositivo (ex.: biblioteca `html5-qrcode` ou `@zxing/browser`) **com modo de fallback manual** (digitar/colar código) para facilitar testes sem câmera.

  - Validação via **RPC transacional (`validate_qr_checkin`)** garantindo atomicidade e idempotência (`FOR UPDATE`):

    - **✅ Sucesso:** Valida assinatura/existência, expiração, janela de horário (`start_time - 15min` até `end_time`) e se não foi usado. Marca `qr_tokens.used_at = now()`, muda `reservations.status` para `'checked_in'`, grava log em `check_ins` (`result: 'success'`, `scanned_by_manager_id`, `timestamp`). Exibe **tela/modal verde** + bipe/vibração (`navigator.vibrate`).

    - **❌ Erro:** Exibe **alerta vermelho** com motivo claro (`Expirado`, `Já utilizado`, `Fora do horário`, `Inválido`) e registra tentativa em `check_ins` para auditoria.



### C. Controle de No-Show

- Crie uma view/consulta para o Gerente destacando reservas cujo período terminou sem `check_in` (`status = 'confirmed'` e `end_time + grace_hours < now()`), permitindo marcar como `'no_show'` e registrar ocorrência para o apartamento.



---



## 4. Modelo de Dados (SQL Migrations no Supabase)

Crie as migrations SQL com índices, `created_at`/`updated_at` e `enums`:

1. `profiles`: `id` (FK `auth.users`), `nome`, `bloco`, `apto`, `role`, `ativo`.

2. `areas`: `id`, `code` (`pool` | `hall`), `nome`, `descricao`, `regras`, `slots_config` (jsonb), `checkin_tolerance_min`, `noshow_grace_hours`, `ativa`.

3. `reservations`: `id`, `user_id`, `area_id`, `start_at`, `end_at`, `status` (`pending` | `confirmed` | `checked_in` | `completed` | `cancelled` | `no_show`), `notes`.

4. `qr_tokens`: `id`, `reservation_id`, `nonce_token` (unique), `expires_at`, `used_at`.

5. `check_ins`: `id`, `reservation_id`, `scanned_by`, `scanned_at`, `result` (`success` | `invalid` | `expired` | `duplicate` | `out_of_window`), `reason`.

6. `infractions` (opcional/simples): `id`, `reservation_id`, `user_id`, `created_by`, `descricao`, `status`.



---



## 5. Telas Principais a Entregar (em fluxo real e funcional)

1. **Login / Cadastro** (com seleção de Bloco/Apto no cadastro e opção de alternar rapidamente para demonstração com contas seed: 1 condômino e 1 gerente).

2. **Início (Condômino):** Saudação com nome e bloco/apto, cards rápidos de *Piscina* e *Salão de Festas*, card da próxima reserva ativa com atalho direto para o QR Code.

3. **Agenda (Seleção Visual):** Escolha de área, calendário mobile-friendly e grade de blocos coloridos (Disponível / Ocupado / Sua reserva).

4. **Minhas Reservas + Modal QR Dinâmico:** Abas *Ativas* e *Histórico*, cancelamento permitido dentro da regra, e QR Code dinâmico em tela cheia com brilho alto sugerido, timer de expiração e renovação automática.

5. **Painel & Scanner do Gerente:** KPIs do dia (reservas hoje, check-ins feitos, pendentes/no-show), leitor de QR em tela cheia com câmera + input manual de código, e feedback visual imediato (verde/vermelho).

6. **Ocorrências / No-Show:** Lista de reservas sem check-in com botão de ação rápida para notificar/registrar ocorrência.



---



## 6. Critérios de Qualidade

- Componentize bem (`src/components`, `src/pages`, `src/hooks`, `src/lib`).

- Nunca deixe botões mortos: todo fluxo principal deve ler e gravar no Supabase (com tratamento de erro amigável).

- Garanta **zero vazamento de PII**: na agenda pública do condomínio, mostre apenas "Ocupado", nunca nome/apto de outro morador.

- Ao finalizar, liste claramente as credenciais/instruções para testar o fluxo completo: **Login Condômino -> Reservar -> Gerar QR -> Login Gerente -> Escanear/Validar QR -> Conferir Check-in**.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://condominioflorida.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/b24c6a54-cc19-4415-9753-da7b3504cd17).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
