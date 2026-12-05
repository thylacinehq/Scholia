import { useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '../../ui/Icon';

/** One box. Enter sends, Shift+Enter adds a line. Grows to six lines. */
export function Composer({ placeholder, onSend, autoFocus }: { placeholder: string; onSend: (text: string) => void; autoFocus?: boolean }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const ready = text.trim().length > 0;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 6 * 24 + 18)}px`;
  }, [text]);

  const send = () => {
    if (!ready) return;
    onSend(text.trim());
    setText('');
  };

  return (
    <div className="px-3 pb-3 sm:px-5">
      <div className="flex items-end gap-2 rounded-card border border-rule bg-sheet px-3 py-2 transition-colors focus-within:border-ink-3">
        <textarea
          ref={ref}
          rows={1}
          value={text}
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          className="min-h-[24px] flex-1 resize-none bg-transparent py-1 text-[15px] leading-6 text-ink outline-none placeholder:text-ink-3"
        />
        <button
          onClick={send}
          disabled={!ready}
          aria-label="Send"
          className={clsx(
            'grid h-8 w-8 shrink-0 place-items-center rounded-ctl transition-colors',
            ready ? 'bg-verdigris text-sheet hover:bg-verdigris-ink' : 'text-ink-3',
          )}
        >
          <Icon name="send" size={18} />
        </button>
      </div>
    </div>
  );
}
