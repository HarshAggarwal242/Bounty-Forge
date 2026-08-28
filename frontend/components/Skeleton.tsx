/** Skeleton card for bounty list loading state. */
export function SkeletonCard() {
  return (
    <div className="border border-gray-200 rounded-xl p-5 animate-pulse">
      <div className="flex items-center justify-between mb-3">
        <div className="h-5 bg-gray-200 rounded w-1/3" />
        <div className="h-5 bg-gray-200 rounded-full w-20" />
      </div>
      <div className="h-4 bg-gray-100 rounded w-2/3 mb-2" />
      <div className="h-4 bg-gray-100 rounded w-1/2 mb-4" />
      <div className="flex items-center justify-between">
        <div className="h-4 bg-gray-200 rounded w-24" />
        <div className="h-8 bg-gray-200 rounded w-16" />
      </div>
    </div>
  );
}

/** Skeleton for badge grid loading state. */
export function SkeletonBadge() {
  return (
    <div className="border border-gray-200 rounded-xl p-4 animate-pulse">
      <div className="h-10 w-10 bg-gray-200 rounded-full mb-3" />
      <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
      <div className="h-3 bg-gray-100 rounded w-1/2" />
    </div>
  );
}

/** Full-page skeleton for detail views. */
export function SkeletonDetail() {
  return (
    <div className="max-w-3xl mx-auto p-6 animate-pulse space-y-6">
      <div className="h-8 bg-gray-200 rounded w-2/3" />
      <div className="h-4 bg-gray-100 rounded w-1/3" />
      <div className="h-24 bg-gray-100 rounded" />
      <div className="flex gap-4">
        <div className="h-10 bg-gray-200 rounded w-32" />
        <div className="h-10 bg-gray-200 rounded w-32" />
      </div>
    </div>
  );
}
