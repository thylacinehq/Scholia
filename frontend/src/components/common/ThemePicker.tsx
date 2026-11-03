import { motion } from 'framer-motion';
import { ACCENT_THEMES, useThemeStore } from '../../stores/themeStore';

interface Props {
  onClose: () => void;
}

export default function ThemePicker({ onClose }: Props) {
  const { accent, setAccent } = useThemeStore();

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 8 }}
      transition={{ duration: 0.12 }}
      className="bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl p-4 w-56"
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider">Accent Color</span>
        <button onClick={onClose} className="text-dark-600 hover:text-dark-300 text-sm">×</button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {ACCENT_THEMES.map(theme => (
          <button
            key={theme.key}
            onClick={() => { setAccent(theme.key); onClose(); }}
            className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-all ${
              accent === theme.key
                ? 'border-pulse-500/50 bg-pulse-500/10'
                : 'border-dark-700 hover:border-dark-600 hover:bg-dark-800'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-full transition-all ${
                accent === theme.key ? 'ring-2 ring-offset-2 ring-offset-dark-900' : ''
              }`}
              style={{
                backgroundColor: theme.preview,
                ['--tw-ring-color' as string]: theme.preview,
              }}
            />
            <span className={`text-[10px] font-medium ${accent === theme.key ? 'text-dark-200' : 'text-dark-600'}`}>
              {theme.label}
            </span>
          </button>
        ))}
      </div>
    </motion.div>
  );
}
