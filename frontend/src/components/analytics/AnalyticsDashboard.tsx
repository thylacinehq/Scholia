import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { format, subDays } from 'date-fns';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';

interface Analytics {
  members: { total: number; online: number };
  messages: { total: number; today: number; week: number };
  channels: { total: number; public: number; dms: number };
  activeToday: number;
  messageTrend: { date: string; count: string }[];
  topChannels: { name: string; type: string; message_count: string; active_users: string }[];
  memberGrowth: { date: string; new_members: string }[];
}

interface Props {
  onClose: () => void;
}

function Sparkline({ data, color = '#8b5cf6' }: { data: number[]; color?: string }) {
  if (!data.length) return null;
  const max = Math.max(...data, 1);
  const w = 120, h = 40;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - (v / max) * h}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" preserveAspectRatio="none" style={{ height: '40px' }}>
      <polyline fill="none" stroke={color} strokeWidth="2" points={pts} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function BarChart({ data, labelKey, valueKey }: {
  data: Record<string, string>[];
  labelKey: string;
  valueKey: string;
}) {
  const max = Math.max(...data.map(d => parseInt(d[valueKey]) || 0), 1);
  return (
    <div className="space-y-2">
      {data.map((d, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="text-xs text-dark-500 w-24 truncate shrink-0">
            {d[labelKey]?.length > 14 ? d[labelKey].slice(0, 14) + '…' : d[labelKey]}
          </span>
          <div className="flex-1 bg-dark-800 rounded-full h-2 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-pulse-500 to-violet-500 rounded-full transition-all"
              style={{ width: `${((parseInt(d[valueKey]) || 0) / max) * 100}%` }}
            />
          </div>
          <span className="text-xs font-bold text-dark-400 w-8 text-right">{d[valueKey]}</span>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsDashboard({ onClose }: Props) {
  const { user } = useAuthStore();
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/analytics/overview')
      .then(r => setData(r.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  // Fill gaps in trend data
  const trendFilled = (() => {
    if (!data) return [];
    const map = new Map<string, number>();
    data.messageTrend.forEach(d => map.set(d.date.slice(0, 10), parseInt(d.count)));
    return Array.from({ length: 14 }, (_, i) => {
      const d = format(subDays(new Date(), 13 - i), 'yyyy-MM-dd');
      return map.get(d) || 0;
    });
  })();

  const STAT_CARDS = data ? [
    { label: 'Total Members', value: data.members.total, sub: `${data.members.online} online now`, color: 'text-blue-400', icon: '👥' },
    { label: 'Messages Today', value: data.messages.today, sub: `${data.messages.week} this week`, color: 'text-emerald-400', icon: '💬' },
    { label: 'Active Today', value: data.activeToday, sub: `${Math.round((data.activeToday / Math.max(data.members.total, 1)) * 100)}% engagement`, color: 'text-pulse-400', icon: '⚡' },
    { label: 'Total Channels', value: data.channels.total, sub: `${data.channels.public} public · ${data.channels.dms} DMs`, color: 'text-amber-400', icon: '#' },
  ] : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative w-full max-w-3xl bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden"
        style={{ maxHeight: '85vh' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-dark-800">
          <div>
            <h2 className="font-bold text-dark-100 text-base">Workspace Analytics</h2>
            <p className="text-xs text-dark-500 mt-0.5">Real-time engagement & activity overview</p>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto p-6" style={{ maxHeight: 'calc(85vh - 80px)' }}>
          {loading ? (
            <div className="flex items-center justify-center py-20 text-dark-600 text-sm">
              <svg className="animate-spin w-5 h-5 mr-2" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Loading analytics...
            </div>
          ) : !data ? (
            <div className="text-center py-12 text-dark-500 text-sm">No analytics available</div>
          ) : (
            <div className="space-y-6">
              {/* Stat cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {STAT_CARDS.map(card => (
                  <div key={card.label} className="bg-dark-800 border border-dark-700 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xl">{card.icon}</span>
                      <span className="text-xs font-semibold text-dark-500 uppercase tracking-wider">{card.label}</span>
                    </div>
                    <div className={`text-3xl font-black ${card.color}`}>{card.value.toLocaleString()}</div>
                    <div className="text-xs text-dark-600 mt-0.5">{card.sub}</div>
                  </div>
                ))}
              </div>

              {/* Message trend */}
              <div className="bg-dark-800 border border-dark-700 rounded-xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-dark-300">Message Activity</h3>
                  <span className="text-xs text-dark-600">Last 14 days</span>
                </div>
                <div className="relative">
                  <Sparkline data={trendFilled} color="#8b5cf6" />
                  <div className="flex justify-between mt-1">
                    <span className="text-[10px] text-dark-700">{format(subDays(new Date(), 13), 'MMM d')}</span>
                    <span className="text-[10px] text-dark-700">Today</span>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-3 pt-3 border-t border-dark-700">
                  <div className="text-center">
                    <div className="text-lg font-black text-dark-200">{Math.max(...trendFilled)}</div>
                    <div className="text-[10px] text-dark-600">Peak day</div>
                  </div>
                  <div className="text-center">
                    <div className="text-lg font-black text-dark-200">
                      {Math.round(trendFilled.reduce((a, b) => a + b, 0) / 14)}
                    </div>
                    <div className="text-[10px] text-dark-600">Daily avg</div>
                  </div>
                  <div className="text-center">
                    <div className="text-lg font-black text-dark-200">{data.messages.total.toLocaleString()}</div>
                    <div className="text-[10px] text-dark-600">All time</div>
                  </div>
                </div>
              </div>

              {/* Top channels */}
              {data.topChannels.length > 0 && (
                <div className="bg-dark-800 border border-dark-700 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-dark-300">Top Channels</h3>
                    <span className="text-xs text-dark-600">Last 7 days</span>
                  </div>
                  <BarChart
                    data={data.topChannels.map(c => ({ name: c.type === 'dm' ? 'DM' : `#${c.name}`, message_count: c.message_count }))}
                    labelKey="name"
                    valueKey="message_count"
                  />
                </div>
              )}

              {/* Role breakdown */}
              {!['admin', 'owner'].includes(user?.role || '') && (
                <div className="p-4 bg-dark-800 border border-dark-700 rounded-xl text-xs text-dark-500 text-center">
                  Admin-only: Detailed member reports, audit logs, and export are available to workspace admins.
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
