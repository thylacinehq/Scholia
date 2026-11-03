import { useState, useEffect, useRef } from 'react';

interface GifResult {
  id: string;
  url: string;
  preview: string;
  title: string;
  width: number;
  height: number;
}

interface Props {
  onSelect: (gif: GifResult) => void;
  onClose: () => void;
}

const TENOR_KEY = import.meta.env.VITE_TENOR_API_KEY || '';
const TENOR_BASE = 'https://tenor.googleapis.com/v2';

async function fetchGifs(query: string, limit = 20): Promise<GifResult[]> {
  if (!TENOR_KEY) return [];
  const endpoint = query.trim()
    ? `${TENOR_BASE}/search?q=${encodeURIComponent(query)}&key=${TENOR_KEY}&limit=${limit}&media_filter=gif`
    : `${TENOR_BASE}/featured?key=${TENOR_KEY}&limit=${limit}&media_filter=gif`;
  const res = await fetch(endpoint);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.results || []).map((r: {
    id: string;
    title: string;
    media_formats: {
      gif?: { url: string; dims: number[] };
      tinygif?: { url: string; dims: number[] };
      nanogif?: { url: string; dims: number[] };
    };
  }) => {
    const gif = r.media_formats?.gif;
    const preview = r.media_formats?.tinygif || r.media_formats?.nanogif || gif;
    return {
      id: r.id,
      title: r.title || '',
      url: gif?.url || '',
      preview: preview?.url || gif?.url || '',
      width: gif?.dims?.[0] || 200,
      height: gif?.dims?.[1] || 150,
    };
  }).filter((g: GifResult) => g.url);
}

export default function GifPicker({ onSelect, onClose }: Props) {
  const [search, setSearch] = useState('');
  const [gifs, setGifs] = useState<GifResult[]>([]);
  const [loading, setLoading] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    searchRef.current?.focus();
    if (!TENOR_KEY) return;
    loadGifs('');
  }, []);

  const loadGifs = async (q: string) => {
    setLoading(true);
    try {
      const results = await fetchGifs(q);
      setGifs(results);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => loadGifs(search), 400);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [search]);

  if (!TENOR_KEY) {
    return (
      <div className="w-72 bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-dark-800">
          <span className="text-xs font-semibold text-dark-400">GIF Picker</span>
          <button onClick={onClose} className="text-dark-600 hover:text-dark-300 text-sm">×</button>
        </div>
        <div className="p-4 text-center">
          <div className="text-2xl mb-2">🎬</div>
          <p className="text-xs text-dark-500 mb-1">GIF search requires a Tenor API key</p>
          <p className="text-[10px] text-dark-700">Add <code className="bg-dark-800 px-1 rounded">VITE_TENOR_API_KEY</code> to your <code className="bg-dark-800 px-1 rounded">.env</code> file</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-72 bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-dark-800">
        <svg className="w-3.5 h-3.5 text-dark-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          ref={searchRef}
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search GIFs..."
          className="flex-1 bg-transparent text-xs text-dark-200 placeholder-dark-600 outline-none"
        />
        <button onClick={onClose} className="text-dark-600 hover:text-dark-300 text-sm flex-shrink-0">×</button>
      </div>

      <div className="overflow-y-auto" style={{ height: '280px' }}>
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <svg className="animate-spin w-5 h-5 text-pulse-400" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
          </div>
        ) : gifs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-dark-600 text-xs">
            <span className="text-2xl mb-2">🔍</span>
            {search ? `No GIFs for "${search}"` : 'Search for a GIF'}
          </div>
        ) : (
          <div className="columns-2 gap-1 p-1.5 space-y-0">
            {gifs.map(gif => (
              <button
                key={gif.id}
                onClick={() => onSelect(gif)}
                className="w-full mb-1 rounded-lg overflow-hidden hover:ring-2 hover:ring-pulse-500 transition-all focus:outline-none focus:ring-2 focus:ring-pulse-500 block"
              >
                <img
                  src={gif.preview}
                  alt={gif.title}
                  className="w-full h-auto object-cover"
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="px-3 py-1.5 border-t border-dark-800 text-[10px] text-dark-700 text-right">
        Powered by Tenor
      </div>
    </div>
  );
}
