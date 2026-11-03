import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

export default function GoogleMeetConnectedPage() {
  const [searchParams] = useSearchParams();
  const error = searchParams.get('error');
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    if (error) return;
    const timer = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) {
          clearInterval(timer);
          window.close();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [error]);

  return (
    <div className="min-h-screen bg-dark-950 flex items-center justify-center p-4">
      <div className="bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl p-10 max-w-md w-full text-center">
        {error ? (
          <>
            <div className="w-16 h-16 rounded-2xl bg-red-500/15 flex items-center justify-center text-3xl mx-auto mb-6">
              ✕
            </div>
            <h1 className="text-2xl font-black text-white mb-3">Connection Failed</h1>
            <p className="text-dark-400 text-sm mb-6">
              Could not connect your Google Meet account. Please try again.
              {error !== 'true' && (
                <span className="block mt-2 text-xs text-dark-500 font-mono">{error}</span>
              )}
            </p>
          </>
        ) : (
          <>
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 flex items-center justify-center text-3xl mx-auto mb-6">
              ✓
            </div>
            <h1 className="text-2xl font-black text-white mb-3">Google Meet Connected!</h1>
            <p className="text-dark-400 text-sm mb-6">
              Your Google account has been connected successfully. You can now use{' '}
              <code className="text-pulse-300 bg-dark-800 px-1.5 py-0.5 rounded font-mono text-xs">/gmeet</code>{' '}
              in any channel to start a meeting.
            </p>
            <p className="text-xs text-dark-600 mb-6">
              This tab will close automatically in {countdown}s
            </p>
          </>
        )}
        <Link
          to="/app"
          className="inline-block px-6 py-2.5 rounded-xl bg-pulse-500 hover:bg-pulse-600 text-white text-sm font-semibold transition-colors"
        >
          Back to Pulse
        </Link>
      </div>
    </div>
  );
}
