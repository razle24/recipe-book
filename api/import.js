// Vercel serverless function: fetch an Instagram reel/post page and
// extract its caption from meta tags, so the app can parse it into a recipe.
// Instagram often blocks unauthenticated scraping; the app falls back to
// letting the user paste the caption manually.
export default async function handler(req, res) {
  const url = req.query.url;
  if (!url || !/^https:\/\/(www\.)?instagram\.com\/(reel|p|tv)\//.test(url)) {
    return res.status(400).json({ error: 'invalid_url' });
  }
  try {
    const r = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        'Accept-Language': 'he-IL,he;q=0.9,en;q=0.8',
      },
      redirect: 'follow',
    });
    if (!r.ok) return res.status(502).json({ error: 'fetch_failed', status: r.status });
    const html = await r.text();
    const pick = (prop) => {
      const m =
        html.match(new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']*)["']`, 'i')) ||
        html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${prop}["']`, 'i'));
      return m ? decodeEntities(m[1]) : null;
    };
    const description = pick('og:description');
    const title = pick('og:title');
    if (!description && !title) return res.status(404).json({ error: 'no_caption' });
    // og:description usually looks like: '123 likes, 4 comments - user on Date: "caption..."'
    let caption = description || '';
    const quoted = caption.match(/:\s*["“]([\s\S]*)["”]\s*$/);
    if (quoted) caption = quoted[1];
    return res.status(200).json({ title, caption });
  } catch (e) {
    return res.status(502).json({ error: 'fetch_error' });
  }
}

function decodeEntities(s) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}
