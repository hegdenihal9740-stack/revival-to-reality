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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules (SAC COMMUNITY)
- The app's API lives at `/api/v1/*` in `src/routes/api/v1/$.ts`, dispatching to `src/lib/sac-api.server.ts` (a port of the original PHP API); frontend libs keep calling it via `apiRequest` in `src/lib/api.ts`. Why: keeps the migrated frontend unchanged.
- App tables are reached only by the service role inside that API, which authenticates the bearer token and checks ownership/roles itself; tables have RLS on with no client policies. Why: mirrors the old server-side authorization.
- Uploaded images go to the private `media` storage bucket with a `media_files` row; public ones are served by `/api/v1/media/{id}`, private account photos via short-lived signed URLs.
- Original (MySQL) user IDs map to Cloud accounts through `public.legacy_users`; `claim_legacy_account` links and re-points records once a user signs in with a verified matching email. Why: imported users verify email and set a new password on first visit.
- Admin UI lives under the client-only `_authenticated` layout, validates roles before loading, and calls the existing server-authorized API; credentials never belong in app code. Why: private moderation must remain inaccessible to non-admins even on direct requests.

