/**
 * Cliforge HTTPS OAuth Relay (Deploy to Vercel in 1 command when sharing Cliforge.exe)
 *
 * TikTok requires an HTTPS redirect_uri in production. This tiny stateless relay receives
 * the OAuth callback over HTTPS and immediately redirects the user's browser back to the
 * Cliforge desktop app running locally on http://127.0.0.1:48291/oauth/callback/<platform>.
 */
export default function handler(req: any, res: any) {
  const { platform } = req.query;
  if (!['youtube', 'tiktok', 'x'].includes(String(platform))) {
    res.status(400).send('Unsupported platform');
    return;
  }

  const params = new URLSearchParams();
  for (const key of ['code', 'state', 'error', 'error_description', 'scopes']) {
    if (req.query[key]) params.set(key, String(req.query[key]));
  }

  const localTarget = `http://127.0.0.1:48291/oauth/callback/${platform}?${params.toString()}`;
  res.writeHead(302, { Location: localTarget });
  res.end();
}
