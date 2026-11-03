export function MessageSkeleton() {
  return (
    <div className="flex gap-3 px-4 py-3 animate-pulse">
      {/* Avatar */}
      <div className="w-8 h-8 rounded-full bg-dark-800 flex-shrink-0" />
      <div className="flex-1 space-y-2">
        {/* Name + timestamp line */}
        <div className="flex items-center gap-2">
          <div className="h-3 w-24 bg-dark-800 rounded" />
          <div className="h-2.5 w-14 bg-dark-800/60 rounded" />
        </div>
        {/* Message text lines */}
        <div className="h-3 w-3/4 bg-dark-800 rounded" />
        <div className="h-3 w-1/2 bg-dark-800 rounded" />
      </div>
    </div>
  );
}

export function MessageSkeletonGroup({ count = 5 }: { count?: number }) {
  return (
    <div>
      {Array.from({ length: count }).map((_, i) => (
        <MessageSkeleton key={i} />
      ))}
    </div>
  );
}

export function ChannelSkeleton() {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 animate-pulse">
      <div className="w-4 h-4 rounded bg-dark-800 flex-shrink-0" />
      <div className="h-3 flex-1 bg-dark-800 rounded" style={{ maxWidth: `${60 + Math.random() * 40}%` }} />
    </div>
  );
}

export function ChannelSkeletonGroup({ count = 8 }: { count?: number }) {
  return (
    <div className="space-y-0.5">
      {Array.from({ length: count }).map((_, i) => (
        <ChannelSkeleton key={i} />
      ))}
    </div>
  );
}
