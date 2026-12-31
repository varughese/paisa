# Paisa

[Paisa](https://paisa.matv.fun/) tracks spending pace with Lunch Money. Create category views with independent weekly or monthly goals, compare spending across years, and add bonuses for activities such as running.

## Local development

Use Node.js 22.14 or later and pnpm 10.8.0. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. Run the tests with `pnpm test`.

The app opens with demo data. To use your budget, select **Connect Lunch Money** and enter a read-only key. Paisa saves the key in this browser’s local storage and sends requests directly to Lunch Money. Use **Settings → Disconnect Lunch Money** to remove the key from this browser. Keep personal keys out of the repository, build settings and deployed assets.

## Deployment

Cloudflare Workers Builds watches the `main` branch of `varughese/paisa`. It runs `pnpm run build:cloudflare` to export the app to `out/`, then `npx --yes wrangler@4.172.1 deploy` to publish the `paisa` Worker. Branch previews are disabled.

The custom domain and asset routing are configured in `wrangler.jsonc`. For a manual deployment from an authenticated Wrangler session, run `pnpm run deploy`.
