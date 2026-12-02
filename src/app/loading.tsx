export default function RouteLoading() {
  return (
    <div className="max-w-3xl mx-auto py-12" role="status" aria-live="polite">
      <div className="teak-panel p-8 text-center space-y-3">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full border border-[#d6a24b] bg-[#361f16] text-2xl text-[#f5dfb0] animate-pulse">
          ௐ
        </div>
        <p className="font-heritage text-xl text-[#fff5e2] m-0">
          பல்லாங்குழி · Loading Table…
        </p>
        <p className="text-xs text-[#dec5a2] m-0">
          Preparing your Pallanguzhi heritage experience
        </p>
      </div>
    </div>
  );
}
