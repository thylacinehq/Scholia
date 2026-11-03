import { useState, useRef, useEffect, useMemo } from 'react';
import api from '../../services/api';

interface CustomEmoji {
  name: string;
  storage_url: string;
}

interface Props {
  onSelect: (emoji: string) => void;
  onClose?: () => void;
}

const CATEGORIES: { name: string; icon: string; emojis: string[] }[] = [
  {
    name: 'Recent', icon: '🕐',
    emojis: [], // populated from localStorage
  },
  {
    name: 'Smileys', icon: '😀',
    emojis: ['😀','😃','😄','😁','😆','😅','🤣','😂','🙂','🙃','😉','😊','😇','🥰','😍','🤩','😘','😗','😚','😙','🥲','😋','😛','😜','🤪','😝','🤑','🤗','🤭','🤫','🤔','🤐','🤨','😐','😑','😶','😏','😒','🙄','😬','🤥','😌','😔','😪','🤤','😴','😷','🤒','🤕','🤢','🤧','🥵','🥶','🥴','😵','🤯','🤠','🥳','🥸','😎','🤓','🧐','😕','😟','🙁','☹️','😮','😯','😲','😳','🥺','😦','😧','😨','😰','😥','😢','😭','😱','😖','😣','😞','😓','😩','😫','🥱','😤','😡','😠','🤬','😈','👿','💀','☠️','💩','🤡','👹','👺','👻','👽','👾','🤖'],
  },
  {
    name: 'People', icon: '👋',
    emojis: ['👋','🤚','🖐','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍️','💅','🤳','💪','🦾','🦿','🦵','🦶','👂','🦻','👃','🫀','🫁','🧠','🦷','🦴','👀','👁','👅','👄','💋','👶','🧒','👦','👧','🧑','👱','👨','🧔','👩','🧓','👴','👵','🙍','🙎','🙅','🙆','💁','🙋','🧏','🙇','🤦','🤷'],
  },
  {
    name: 'Animals', icon: '🐶',
    emojis: ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🙈','🙉','🙊','🐒','🐔','🐧','🐦','🐤','🦆','🦅','🦉','🦇','🐺','🐗','🐴','🦄','🐝','🐛','🦋','🐌','🐞','🐜','🪲','🦟','🦗','🕷','🦂','🐢','🐍','🦎','🦖','🦕','🐙','🦑','🦐','🦞','🦀','🐡','🐠','🐟','🐬','🐳','🐋','🦈','🐊','🐅','🐆','🦓','🦍','🦧','🦣','🐘','🦛','🦏','🐪','🐫','🦒','🦘','🦬','🐃','🐂','🐄','🐎','🐖','🐏','🐑','🦙','🐐','🦌','🐕','🐩','🦮','🐈','🐓','🦃','🦤','🦚','🦜','🦢','🦩','🕊','🐇','🦝','🦨','🦡','🦫','🦦','🦥','🐁','🐀','🐿','🦔'],
  },
  {
    name: 'Food', icon: '🍕',
    emojis: ['🍏','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍈','🍒','🍑','🥭','🍍','🥥','🥝','🍅','🍆','🥑','🥦','🥬','🥒','🌶','🫑','🧄','🧅','🥔','🍠','🥐','🥯','🍞','🥖','🥨','🧀','🥚','🍳','🧈','🥞','🧇','🥓','🥩','🍗','🍖','🌭','🍔','🍟','🍕','🫓','🥙','🧆','🥚','🍱','🍘','🍙','🍚','🍛','🍜','🍝','🍠','🍢','🍣','🍤','🍥','🥮','🍡','🥟','🥠','🥡','🦪','🍦','🍧','🍨','🍩','🍪','🎂','🍰','🧁','🥧','🍫','🍬','🍭','🍮','🍯','🍼','🥛','☕','🫖','🍵','🧃','🥤','🧋','🍶','🍺','🍻','🥂','🍷','🥃','🍸','🍹','🧉','🍾','🧊'],
  },
  {
    name: 'Travel', icon: '✈️',
    emojis: ['🚗','🚕','🚙','🚌','🚎','🏎','🚓','🚑','🚒','🚐','🛻','🚚','🚛','🚜','🏍','🛵','🛺','🚲','🛴','🛹','🛼','🛷','⛸','🚏','🛣','🛤','⛽','🚨','🚥','🚦','🛑','🚧','⚓','🛟','⛵','🚤','🛥','🛳','⛴','🚢','✈️','🛩','🛫','🛬','🪂','💺','🚁','🚟','🚠','🚡','🛸','🚀','🛶','🏖','🏝','🏜','🏕','🗺','🧭','🌋','🏔','⛰','🗻','🏙','🌁','🌃','🌄','🌅','🌆','🌇','🌉','🌌','🌠','🎇','🎆','🏠','🏡','🏢','🏣','🏤','🏥','🏦','🏨','🏩','🏪','🏫','🏬','🏭','🏯','🏰','💒','🗼','🗽','🗾','🎌','🏳','🏴'],
  },
  {
    name: 'Activities', icon: '⚽',
    emojis: ['⚽','🏀','🏈','⚾','🥎','🎾','🏐','🏉','🥏','🎱','🪀','🏓','🏸','🏒','🏑','🥍','🏏','🪃','🥅','⛳','🪁','🏹','🎣','🤿','🥊','🥋','🎽','🛹','🛼','🛷','⛸','🥌','🎿','⛷','🏂','🪂','🏋','🤸','⛹','🤺','🏇','🧘','🏄','🏊','🤽','🚣','🧗','🚵','🚴','🏆','🥇','🥈','🥉','🏅','🎖','🎗','🎫','🎟','🎪','🤹','🎭','🩰','🎨','🎬','🎤','🎧','🎼','🎹','🪘','🥁','🎷','🎺','🎸','🪕','🎻','🎲','♟','🎯','🎳','🎮','🎰','🧩'],
  },
  {
    name: 'Objects', icon: '💡',
    emojis: ['📱','💻','🖥','🖨','⌨️','🖱','🖲','💾','💿','📀','🧮','📺','📷','📸','📹','🎥','📽','🎞','📞','☎️','📟','📠','📡','🔋','🔌','💡','🔦','🕯','🪔','🧯','🛢','💸','💵','💴','💶','💷','💰','💳','💎','⚖️','🔧','🪛','🔨','⚒','🛠','⛏','🪚','🔩','🪤','🧲','🔫','💣','🪓','🗡','⚔️','🛡','🚪','🪞','🪟','🛋','🪑','🚽','🚿','🛁','🧴','🧷','🧹','🧺','🧻','🪣','🧼','🫧','🪥','🧽','🪒','🧴','💊','💉','🩸','🩹','🩺','🌡','📦','📫','📬','📭','📮','📯','📃','📄','📑','📊','📈','📉','📋','📌','📍','📎','🖇','📏','📐','✂️','🗃','🗄','🗑','🔒','🔓','🔏','🔐','🔑','🗝','🔨','🪓','⛏','🛠','🗜','🔗','⛓','🧲','🪝','🗺','🗓','📅','📆','📇','📒','📓','📔','📕','📗','📘','📙','📚','📖','🔖','🏷','💰','💴','💵','💶','💷','💸','💳','🪙'],
  },
  {
    name: 'Symbols', icon: '❤️',
    emojis: ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❤️‍🔥','❤️‍🩹','💕','💞','💓','💗','💖','💘','💝','💟','☮️','✝️','☪️','🕉','☸️','🔯','✡️','🔱','⚜️','🏵','✳️','❇️','💠','🔰','♻️','🌐','⚙️','🔗','⚖️','🛡','🚫','⛔','📛','🔞','❌','✅','💯','🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤','🔺','🔻','🔷','🔶','🔹','🔸','🔲','🔳','▪️','▫️','◾','◽','◼️','◻️','🟥','🟧','🟨','🟩','🟦','🟪','⬛','⬜','🟫','🔈','🔉','🔊','📣','📢','🔔','🔕','🎵','🎶','⁉️','🔅','🔆','📶','🛜','📳','📴','📵','📱','💱','💲','🔣','🔤','🔡','🔠','🆎','🆑','🆒','🆓','🆔','🆕','🆖','🆗','🆘','🆙','🆚'],
  },
];

const RECENT_KEY = 'pulse_recent_emojis';

function getRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
}

function saveRecent(emoji: string) {
  const recent = getRecent().filter(e => e !== emoji);
  recent.unshift(emoji);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, 24)));
}

export default function EmojiPicker({ onSelect, onClose }: Props) {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState(0);
  const [customEmojis, setCustomEmojis] = useState<CustomEmoji[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);

  const recent = getRecent();
  const categories = useMemo(() => {
    const cats = [...CATEGORIES];
    cats[0] = { ...cats[0], emojis: recent };
    if (!recent.length) cats.shift();
    return cats;
  }, []);

  useEffect(() => {
    searchRef.current?.focus();
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', handler);
    api.get('/emojis').then(r => setCustomEmojis(r.data.data || [])).catch(() => {});
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const filtered = useMemo(() => {
    if (!search.trim()) return null;
    const q = search.toLowerCase();
    return CATEGORIES.flatMap(c => c.emojis).filter(e => e.includes(q)).slice(0, 60);
  }, [search]);

  const handleSelect = (emoji: string) => {
    saveRecent(emoji);
    onSelect(emoji);
  };

  // Build display categories: [custom?, recent?, ...standard]
  const allCategories = useMemo(() => {
    const result = [];
    if (customEmojis.length > 0) result.push({ name: 'Workspace', icon: '✨', isCustom: true });
    result.push(...categories.map(c => ({ ...c, isCustom: false })));
    return result;
  }, [categories, customEmojis]);

  const activeCat = allCategories[activeCategory];
  const activeEmojis = filtered || (activeCat?.isCustom ? [] : (activeCat as typeof CATEGORIES[0])?.emojis || []);

  return (
    <div className="bg-dark-900 border border-dark-700 rounded-xl shadow-2xl w-72 overflow-hidden flex flex-col" style={{ maxHeight: '340px' }}>
      {/* Search */}
      <div className="px-3 pt-3 pb-2">
        <input
          ref={searchRef}
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search emoji..."
          className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-1.5 text-xs text-dark-100 placeholder-dark-600 focus:outline-none focus:ring-1 focus:ring-pulse-500"
        />
      </div>

      {/* Category tabs */}
      {!search && (
        <div className="flex gap-0.5 px-2 pb-1 border-b border-dark-800 overflow-x-auto scrollbar-none">
          {allCategories.map((cat, i) => (
            <button
              key={cat.name}
              onClick={() => setActiveCategory(i)}
              title={cat.name}
              className={`flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-sm transition-all ${
                activeCategory === i ? 'bg-pulse-500/20' : 'hover:bg-dark-800'
              }`}
            >
              {cat.icon}
            </button>
          ))}
        </div>
      )}

      {/* Emoji grid */}
      <div className="overflow-y-auto flex-1 p-2">
        {!search && (
          <p className="text-[10px] font-semibold text-dark-600 uppercase tracking-wider mb-1.5 px-1">
            {activeCat?.name}
          </p>
        )}

        {/* Custom workspace emojis */}
        {!search && activeCat?.isCustom && (
          <div className="grid grid-cols-8 gap-0.5">
            {customEmojis.map(ce => (
              <button
                key={ce.name}
                onClick={() => onSelect(`![${ce.name}](${ce.storage_url})`)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-dark-800 transition-all active:scale-90 overflow-hidden p-0.5"
                title={`:${ce.name}:`}
              >
                <img src={ce.storage_url} alt={ce.name} className="w-6 h-6 object-contain" />
              </button>
            ))}
          </div>
        )}

        {/* Standard emojis */}
        {(!activeCat?.isCustom || search) && (
          <>
            {activeEmojis.length === 0 && search ? (
              <div className="text-center py-6 text-dark-600 text-xs">No emojis found</div>
            ) : (
              <div className="grid grid-cols-8 gap-0.5">
                {activeEmojis.map((emoji, i) => (
                  <button
                    key={`${emoji}-${i}`}
                    onClick={() => handleSelect(emoji)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-lg hover:bg-dark-800 transition-all active:scale-90"
                    title={emoji}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
