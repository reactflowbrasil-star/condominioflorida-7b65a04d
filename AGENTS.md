<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Web app only (TanStack Start + Lovable Cloud), installable through the manifest; no service worker. Why: the brief asks for a mobile-first PWA.
- Roles live in `public.user_roles`, never on `profiles`; check them with `is_staff` / `has_role`. Why: prevents privilege escalation.
- Reservations, QR tokens, check-ins and infractions are written only through `SECURITY DEFINER` database functions (`create_reservation`, `cancel_reservation`, `generate_qr_token`, `validate_qr_checkin`, `register_infraction`); the client has no direct write grant on those tables. Why: keeps conflict, window and idempotency rules atomic.
- Residents read area availability only through `get_availability`, which returns time ranges and `is_mine`. Why: no PII of other residents may reach the client.
- Signed-in screens live under `src/routes/_authenticated/` with `ssr: false`; resident screens under `_morador`, staff screens under `_gerencia`. Data access goes through `src/lib/api.ts`, pure rules through `src/lib/florida.ts`.
- All slot times are interpreted in `America/Sao_Paulo`.
