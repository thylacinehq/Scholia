import DOMPurify from 'dompurify';
import { marked, type Tokens } from 'marked';
import hljs from 'highlight.js';
import { useAuthStore } from '../../stores/authStore';

interface LinkPreview {
  url: string;
  title?: string;
  description?: string;
  image?: string;
  site_name?: string;
  favicon?: string;
}

interface Props {
  content: string;
  linkPreviews?: LinkPreview[];
}

// Custom renderer for syntax-highlighted code blocks
const renderer = new marked.Renderer();
renderer.code = ({ text, lang }: Tokens.Code): string => {
  const language = lang && hljs.getLanguage(lang) ? lang : 'plaintext';
  const highlighted = hljs.highlight(text, { language, ignoreIllegals: true }).value;
  const langLabel = lang ? `<span class="hljs-lang-label">${lang}</span>` : '';
  return `<pre><code class="hljs language-${language}">${langLabel}${highlighted}</code></pre>`;
};

marked.setOptions({ breaks: true, gfm: true });
marked.use({ renderer });

function renderContent(content: string): string {
  let processed = content.replace(
    /@\[([^\]]+)\]\(([^)]+)\)/g,
    (_, name) => `<span class="mention-chip">@${name}</span>`
  );
  processed = processed.replace(
    /(?<![(\[])@([a-zA-Z0-9_]+)(?!\]|\))/g,
    '<span class="mention-chip">@$1</span>'
  );

  const rawHtml = marked.parse(processed) as string;
  return DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'em', 'code', 'pre', 'blockquote',
      'ul', 'ol', 'li', 'a', 'span', 'del', 'h1', 'h2', 'h3',
    ],
    ALLOWED_ATTR: ['href', 'class', 'target', 'rel'],
    FORCE_BODY: false,
  });
}

function getDomain(url: string): string {
  try { return new URL(url).hostname.replace('www.', ''); } catch { return url; }
}

export default function MessageRenderer({ content, linkPreviews }: Props) {
  const { user } = useAuthStore();
  const html = renderContent(content);

  // Check if any mention is directed at the current user
  const isMentioned = user && content.includes(`(${user.id})`);

  return (
    <div className={`message-content ${isMentioned ? 'ring-1 ring-amber-500/20 bg-amber-500/5 rounded px-1 -mx-1' : ''}`}>
      <div
        className="prose prose-sm prose-invert max-w-none
          prose-p:my-0.5 prose-p:leading-relaxed
          prose-code:bg-dark-700 prose-code:text-pulse-300 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-code:before:content-none prose-code:after:content-none
          prose-pre:bg-dark-800 prose-pre:border prose-pre:border-dark-700 prose-pre:rounded-lg prose-pre:text-xs
          prose-blockquote:border-l-pulse-500 prose-blockquote:text-dark-400 prose-blockquote:pl-3 prose-blockquote:not-italic
          prose-a:text-pulse-400 prose-a:no-underline hover:prose-a:underline
          prose-strong:text-white prose-em:text-dark-200
          [&_.mention-chip]:inline-flex [&_.mention-chip]:items-center [&_.mention-chip]:bg-pulse-500/15 [&_.mention-chip]:text-pulse-300 [&_.mention-chip]:px-1.5 [&_.mention-chip]:py-0.5 [&_.mention-chip]:rounded-full [&_.mention-chip]:text-xs [&_.mention-chip]:font-semibold [&_.mention-chip]:cursor-pointer [&_.mention-chip]:hover:bg-pulse-500/25"
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {/* Link preview cards */}
      {linkPreviews && linkPreviews.length > 0 && (
        <div className="mt-2 space-y-2">
          {linkPreviews.map((preview, i) => (
            <a
              key={i}
              href={preview.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex gap-3 bg-dark-800 border border-dark-700 hover:border-dark-500 rounded-xl overflow-hidden transition-colors group max-w-lg"
            >
              {preview.image && (
                <div className="flex-shrink-0 w-24 h-24 overflow-hidden">
                  <img
                    src={preview.image}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={e => (e.currentTarget.style.display = 'none')}
                  />
                </div>
              )}
              <div className={`flex flex-col justify-center py-2.5 pr-3 min-w-0 ${!preview.image ? 'pl-3' : ''}`}>
                <div className="flex items-center gap-1.5 mb-1">
                  {preview.favicon && (
                    <img
                      src={preview.favicon}
                      alt=""
                      className="w-3.5 h-3.5 rounded-sm"
                      onError={e => (e.currentTarget.style.display = 'none')}
                    />
                  )}
                  <span className="text-[10px] text-dark-500 truncate">{preview.site_name || getDomain(preview.url)}</span>
                </div>
                {preview.title && (
                  <p className="text-sm font-semibold text-white group-hover:text-pulse-300 transition-colors line-clamp-1">
                    {preview.title}
                  </p>
                )}
                {preview.description && (
                  <p className="text-xs text-dark-400 line-clamp-2 mt-0.5 leading-relaxed">
                    {preview.description}
                  </p>
                )}
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
