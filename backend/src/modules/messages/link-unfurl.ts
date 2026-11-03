import * as cheerio from 'cheerio';

export interface LinkPreview {
  url: string;
  title?: string;
  description?: string;
  image?: string;
  site_name?: string;
  favicon?: string;
}

const TIMEOUT_MS = 5000;
const MAX_PREVIEWS_PER_MESSAGE = 3;

export function extractUrls(text: string): string[] {
  const urlRegex = /https?:\/\/[^\s<>"{}|\\^[\]`]+/g;
  const matches = text.match(urlRegex) || [];
  // Deduplicate and limit
  return [...new Set(matches)].slice(0, MAX_PREVIEWS_PER_MESSAGE);
}

export async function unfurlUrl(url: string): Promise<LinkPreview | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Pulse/1.0 LinkPreview',
        'Accept': 'text/html',
      },
      redirect: 'follow',
    });

    clearTimeout(timer);

    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) return null;

    const html = await response.text();
    const $ = cheerio.load(html);

    const meta = (name: string): string | undefined => {
      return $(`meta[property="${name}"]`).attr('content') ||
             $(`meta[name="${name}"]`).attr('content') ||
             undefined;
    };

    const title = meta('og:title') || meta('twitter:title') || $('title').text().trim() || undefined;
    const description = meta('og:description') || meta('twitter:description') || meta('description') || undefined;
    const image = meta('og:image') || meta('twitter:image') || undefined;
    const site_name = meta('og:site_name') || undefined;

    // Try to get favicon
    const faviconHref = $('link[rel="shortcut icon"]').attr('href') ||
                        $('link[rel="icon"]').first().attr('href');
    let favicon: string | undefined;
    if (faviconHref) {
      try {
        favicon = new URL(faviconHref, url).href;
      } catch { /* ignore */ }
    }
    if (!favicon) {
      const origin = new URL(url).origin;
      favicon = `${origin}/favicon.ico`;
    }

    if (!title && !description) return null;

    return {
      url,
      title: title?.substring(0, 200),
      description: description?.substring(0, 400),
      image: image?.startsWith('http') ? image : undefined,
      site_name,
      favicon,
    };
  } catch {
    return null;
  }
}

export async function unfurlMessage(content: string): Promise<LinkPreview[]> {
  const urls = extractUrls(content);
  if (!urls.length) return [];

  const results = await Promise.allSettled(urls.map(unfurlUrl));
  return results
    .filter((r): r is PromiseFulfilledResult<LinkPreview> => r.status === 'fulfilled' && r.value !== null)
    .map(r => r.value);
}
