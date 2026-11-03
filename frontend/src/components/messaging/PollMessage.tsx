import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';

interface PollData {
  id: string;
  question: string;
  options: string[];
  votes: { count: number; pct: number }[];
  totalVotes: number;
  userVote: number | null;
  is_closed: boolean;
}

interface Props {
  pollId: string;
}

export default function PollMessage({ pollId }: Props) {
  const [poll, setPoll] = useState<PollData | null>(null);
  const [voting, setVoting] = useState(false);
  const { user } = useAuthStore();

  useEffect(() => {
    load();
  }, [pollId]);

  const load = async () => {
    try {
      const r = await api.get(`/polls/${pollId}`);
      setPoll(r.data.data);
    } catch { /* ignore */ }
  };

  const vote = async (optionIndex: number) => {
    if (!poll || voting) return;
    setVoting(true);
    try {
      if (poll.userVote === optionIndex) {
        await api.delete(`/polls/${pollId}/vote`);
      } else {
        await api.post(`/polls/${pollId}/vote`, { option_index: optionIndex });
      }
      await load();
    } catch { /* ignore */ }
    finally { setVoting(false); }
  };

  if (!poll) {
    return (
      <div className="mt-2 rounded-xl border border-dark-700 bg-dark-800/50 p-4 max-w-md">
        <div className="h-4 w-48 bg-dark-700 rounded animate-pulse mb-3" />
        <div className="space-y-2">
          {[1,2,3].map(i => <div key={i} className="h-8 bg-dark-700 rounded-lg animate-pulse" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 rounded-xl border border-dark-700 bg-dark-800/50 p-4 max-w-md">
      <div className="flex items-start gap-2 mb-3">
        <span className="text-lg">📊</span>
        <div>
          <p className="text-sm font-semibold text-white leading-snug">{poll.question}</p>
          <p className="text-[10px] text-dark-500 mt-0.5">
            {poll.is_closed ? 'Poll closed' : `${poll.totalVotes} vote${poll.totalVotes !== 1 ? 's' : ''}`}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {poll.options.map((opt, i) => {
          const isVoted = poll.userVote === i;
          const voteData = poll.votes[i] || { count: 0, pct: 0 };
          const showResults = poll.userVote !== null || poll.is_closed;

          return (
            <button
              key={i}
              onClick={() => !poll.is_closed && vote(i)}
              disabled={voting || poll.is_closed}
              className={`w-full text-left relative overflow-hidden rounded-lg border transition-all ${
                isVoted
                  ? 'border-pulse-500/50 bg-pulse-500/10'
                  : 'border-dark-700 bg-dark-800/50 hover:border-dark-600'
              } ${poll.is_closed ? 'cursor-default' : 'cursor-pointer'}`}
            >
              {/* Progress bar */}
              {showResults && (
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                    isVoted ? 'bg-pulse-500/15' : 'bg-dark-700/50'
                  }`}
                  style={{ width: `${voteData.pct}%` }}
                />
              )}

              <div className="relative flex items-center justify-between px-3 py-2">
                <div className="flex items-center gap-2">
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                    isVoted ? 'border-pulse-500 bg-pulse-500' : 'border-dark-600'
                  }`}>
                    {isVoted && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                  <span className="text-sm text-dark-200">{opt}</span>
                </div>
                {showResults && (
                  <span className="text-xs text-dark-400 font-mono flex-shrink-0 ml-2">
                    {voteData.pct}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {poll.userVote !== null && !poll.is_closed && (
        <p className="text-[10px] text-dark-600 mt-2 text-center">Click your vote again to remove it</p>
      )}
    </div>
  );
}
