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
        html.match(new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content="([^"]*)"`, 'i')) ||
        html.match(new RegExp(`<meta[^>]+content="([^"]*)"[^>]+property=["']${prop}["']`, 'i')) ||
        html.match(new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content='([^']*)'`, 'i')) ||
        html.match(new RegExp(`<meta[^>]+content='([^']*)'[^>]+property=["']${prop}["']`, 'i'));
      return m ? cleanText(decodeEntities(m[1])) : null;
    };
    const description = pick('og:description');
    const title = pick('og:title');
    if (!description && !title) return res.status(404).json({ error: 'no_caption' });
    const caption = extractCaption(description || '');
    return res.status(200).json({ title, caption });
  } catch (e) {
    return res.status(502).json({ error: 'fetch_error' });
  }
}

// og:description usually looks like:
// '30K likes, 311 comments - coral.hota on October 1, 2025: "caption..."'
// Return only the caption inside the quotes, without likes/date/username.
export function extractCaption(description) {
  let s = cleanText(String(description || ''));
  const quoted = s.match(/:\s*["“]([\s\S]*)["”]\s*$/);
  if (quoted) return cleanText(quoted[1]);
  // No quotes: strip a leading "N likes, M comments - user on Date:" prefix.
  s = s.replace(
    /^[\d.,]+[KMB]?\s+likes?,\s*[\d.,]+[KMB]?\s+comments?\s*[-–—]\s*\S+(?:\s+on\s+[^:]+)?\s*:\s*/i,
    ''
  );
  s = s.replace(/^[\d.,]+[KMB]?\s+likes?,\s*[\d.,]+[KMB]?\s+comments?\s*[-–—:]\s*/i, '');
  return cleanText(s);
}

export function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => safeFromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeFromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function safeFromCodePoint(cp) {
  try {
    return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
  } catch {
    return '';
  }
}

// Remove bidi/direction control characters Instagram embeds in meta text.
export function cleanText(s) {
  return String(s).replace(/[‎‏‪-‮⁦-⁩]/g, '').trim();
}
