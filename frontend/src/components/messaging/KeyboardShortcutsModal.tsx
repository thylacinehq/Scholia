import { useEffect } from 'react';
import { motion } from 'framer-motion';

interface Props {
  onClose: () => void;
}

const SECTIONS = [
  {
    title: 'Navigation',
    items: [
      { keys: ['⌘K'], desc: 'Search messages & channels' },
      { keys: ['⌘/'], desc: 'Toggle keyboard shortcuts' },
      { keys: ['Esc'], desc: 'Close modal / dismiss picker' },
    ],
  },
  {
    title: 'Messaging',
    items: [
      { keys: ['Enter'], desc: 'Send message' },
      { keys: ['Shift+Enter'], desc: 'New line' },
      { keys: ['↑'], desc: 'Edit your last message' },
      { keys: ['Tab'], desc: 'Accept autocomplete suggestion' },
    ],
  },
  {
    title: 'Formatting',
    items: [
      { keys: ['**text**'], desc: 'Bold' },
      { keys: ['*text*'], desc: 'Italic' },
      { keys: ['`code`'], desc: 'Inline code' },
      { keys: ['```'], desc: 'Code block' },
      { keys: ['> text'], desc: 'Blockquote' },
    ],
  },
  {
    title: 'Slash Commands',
    items: [
      { keys: ['/status'], desc: 'Set your status emoji & text' },
      { keys: ['/away', '/online', '/dnd'], desc: 'Change presence' },
      { keys: ['/remind 30m'], desc: 'Set a reminder' },
      { keys: ['/topic'], desc: 'Set channel topic' },
      { keys: ['/mute', '/unmute'], desc: 'Toggle channel mute' },
      { keys: ['/me [action]'], desc: 'Action message' },
      { keys: ['/shrug'], desc: 'Append ¯\\_(ツ)_/¯' },
    ],
  },
];

export default function KeyboardShortcutsModal({ onClose }: Props) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.95, y: 8 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95 }}
        className="bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
        style={{ maxHeight: '85vh' }}
      >
        <div className="px-6 py-5 border-b border-dark-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Keyboard Shortcuts</h2>
            <p className="text-xs text-dark-500 mt-0.5">
              Type <kbd className="bg-dark-800 border border-dark-700 text-dark-400 px-1.5 py-0.5 rounded text-[10px] font-mono">/shortcuts</kbd> or press{' '}
              <kbd className="bg-dark-800 border border-dark-700 text-dark-400 px-1.5 py-0.5 rounded text-[10px] font-mono">?</kbd> to open anytime
            </p>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto p-6 grid grid-cols-2 gap-6" style={{ maxHeight: 'calc(85vh - 82px)' }}>
          {SECTIONS.map(section => (
            <div key={section.title}>
              <h3 className="text-[10px] font-bold text-dark-500 uppercase tracking-wider mb-3">{section.title}</h3>
              <div className="space-y-2.5">
                {section.items.map((item, i) => (
                  <div key={i} className="flex items-center justify-between gap-4">
                    <span className="text-sm text-dark-300">{item.desc}</span>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {item.keys.map((k, ki) => (
                        <kbd key={ki} className="bg-dark-800 border border-dark-700 text-dark-300 px-1.5 py-0.5 rounded text-xs font-mono whitespace-nowrap">
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
