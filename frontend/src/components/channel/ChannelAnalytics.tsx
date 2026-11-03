import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import api from '../../services/api';

interface AnalyticsData {
  messages_today: number;
  messages_this_week: number;
  messages_this_month: number;
  messages_total: number;
  most_active_members: { user_id: string; display_name: string; avatar_url?: string; message_count: number }[];
  peak_hours: { hour: number; count: number }[];
  avg_response_time_seconds: number | null;
}

interface Props {
  channelId: string;
  channelName: string;
  onClose: () => void;
}

export default function ChannelAnalytics({ channelId, channelName, onClose }: Props) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/channels/${channelId}/analytics`)
      .then(r => setData(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [channelId]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const maxMemberCount = data?.most_active_members?.reduce((max, m) => Math.max(max, m.message_count), 0) || 1;
  const maxHourCount = data?.peak_hours?.reduce((max, h) => Math.max(max, h.count), 0) || 1;

  const formatResponseTime = (seconds: number | null) => {
    if (seconds === null || seconds === undefined) return 'N/A';
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
    return `${(seconds / 3600).toFixed(1)}h`;
  };

  return (
    <div className="fixed inset-0 z-50" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.15 }}
        className="relative mx-auto mt-[5vh] w-full max-w-2xl bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-800 flex-shrink-0">
          <div>
            <h2 className="font-bold text-dark-100 text-base">Channel Analytics</h2>
            <p className="text-xs text-dark-500 mt-0.5">#{channelName}</p>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading ? (
            <div className="flex items-center justify-center py-20 text-dark-600 text-sm">Loading analytics...</div>
          ) : !data ? (
            <div className="flex items-center justify-center py-20 text-dark-600 text-sm">No analytics data available.</div>
          ) : (
            <>
              {/* Top stats row */}
              <div className="grid grid-cols-4 gap-3">
                {[
                  { label: 'Today', value: data.messages_today },
                  { label: 'This Week', value: data.messages_this_week },
                  { label: 'This Month', value: data.messages_this_month },
                  { label: 'Total', value: data.messages_total },
                ].map(stat => (
                  <div key={stat.label} className="bg-dark-800 rounded-xl p-4 border border-dark-700">
                    <p className="text-[11px] text-dark-500 font-semibold uppercase tracking-wider mb-1">{stat.label}</p>
                    <p className="text-xl font-black text-dark-100">{stat.value?.toLocaleString() ?? 0}</p>
                  </div>
                ))}
              </div>

              {/* Most Active Members */}
              <div className="bg-dark-800 rounded-xl p-5 border border-dark-700">
                <h3 className="text-sm font-semibold text-dark-300 mb-3">Most Active Members</h3>
                {data.most_active_members && data.most_active_members.length > 0 ? (
                  <div className="space-y-2.5">
                    {data.most_active_members.slice(0, 5).map((member, idx) => (
                      <div key={member.user_id} className="flex items-center gap-3">
                        <span className="text-xs text-dark-600 w-4 text-right">{idx + 1}</span>
                        {member.avatar_url ? (
                          <img src={member.avatar_url} alt={member.display_name} className="w-6 h-6 rounded-full object-cover flex-shrink-0" />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-pulse-500/60 to-violet-600/60 flex items-center justify-center text-[9px] font-bold text-white flex-shrink-0">
                            {member.display_name[0]?.toUpperCase()}
                          </div>
                        )}
                        <span className="text-sm text-dark-200 w-28 truncate">{member.display_name}</span>
                        <div className="flex-1 h-2 bg-dark-700 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-pulse-500 to-violet-500 rounded-full transition-all"
                            style={{ width: `${(member.message_count / maxMemberCount) * 100}%` }}
                          />
                        </div>
                        <span className="text-xs text-dark-500 w-12 text-right">{member.message_count}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-dark-600">No member data available.</p>
                )}
              </div>

              {/* Peak Hours */}
              <div className="bg-dark-800 rounded-xl p-5 border border-dark-700">
                <h3 className="text-sm font-semibold text-dark-300 mb-3">Peak Hours</h3>
                <div className="flex items-end gap-[3px] h-24">
                  {(data.peak_hours && data.peak_hours.length > 0
                    ? data.peak_hours
                    : Array.from({ length: 24 }, (_, i) => ({ hour: i, count: 0 }))
                  ).map(h => (
                    <div
                      key={h.hour}
                      className="flex-1 flex flex-col items-center gap-1 group relative"
                    >
                      <div className="w-full relative" style={{ height: '80px' }}>
                        <div
                          className="absolute bottom-0 w-full bg-gradient-to-t from-pulse-500/60 to-pulse-400/30 rounded-sm transition-all hover:from-pulse-500/80 hover:to-pulse-400/50"
                          style={{ height: `${maxHourCount > 0 ? (h.count / maxHourCount) * 100 : 0}%`, minHeight: h.count > 0 ? '2px' : '0px' }}
                        />
                      </div>
                      {h.hour % 4 === 0 && (
                        <span className="text-[8px] text-dark-700">{h.hour}h</span>
                      )}
                      {/* Tooltip on hover */}
                      <div className="absolute bottom-full mb-1 hidden group-hover:block bg-dark-900 border border-dark-700 rounded px-1.5 py-0.5 text-[10px] text-dark-300 whitespace-nowrap z-10">
                        {h.hour}:00 - {h.count} msgs
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Average Response Time */}
              <div className="bg-dark-800 rounded-xl p-5 border border-dark-700">
                <h3 className="text-sm font-semibold text-dark-300 mb-1">Average Response Time</h3>
                <p className="text-2xl font-black text-dark-100">{formatResponseTime(data.avg_response_time_seconds)}</p>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
