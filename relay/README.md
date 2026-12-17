# Cliforge HTTPS OAuth Relay

When sharing `Cliforge-Setup.exe` with other users (especially for **TikTok**, which requires an HTTPS `redirect_uri`), deploy this tiny stateless folder to Vercel:

```bash
cd relay
npx vercel --prod
```

Then paste your deployed URL (e.g. `https://cliforge-auth.vercel.app`) into **Cliforge → Settings → OAuth Relay URL**, and register these redirect URIs in your developer apps:

- YouTube: `https://cliforge-auth.vercel.app/api/oauth/callback/youtube`
- TikTok: `https://cliforge-auth.vercel.app/api/oauth/callback/tiktok`
- X: `https://cliforge-auth.vercel.app/api/oauth/callback/x`

No tokens are stored on the relay — it simply forwards the browser OAuth code straight to the user's local desktop app (`http://127.0.0.1:48291`).
