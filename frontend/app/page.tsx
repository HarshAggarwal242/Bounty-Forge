import Link from "next/link";

export default function Home() {
  return (
    <div className="py-12 md:py-24">
      {/* Hero */}
      <div className="text-center max-w-3xl mx-auto mb-16">
        <h1 className="text-4xl md:text-6xl font-bold text-gray-900 mb-6">
          Trustless Escrow.
          <br />
          <span className="text-blue-600">Portable Reputation.</span>
        </h1>
        <p className="text-lg md:text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
          Post bounties, hire freelancers, and earn soulbound reputation
          badges — all on-chain with no middleman taking a cut.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/board"
            className="px-8 py-3 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors text-center"
          >
            Browse Bounties
          </Link>
          <Link
            href="/create"
            className="px-8 py-3 rounded-lg bg-white border border-gray-300 text-gray-700 font-medium hover:bg-gray-50 transition-colors text-center"
          >
            Post a Bounty
          </Link>
        </div>
      </div>

      {/* Features */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
        {[
          {
            icon: "🔒",
            title: "On-Chain Escrow",
            desc: "Funds are locked in a Soroban smart contract. Released only when work is approved — no trust required.",
          },
          {
            icon: "🏆",
            title: "Soulbound Badges",
            desc: "Earn non-transferable reputation badges for completed work. Your track record follows you across the ecosystem.",
          },
          {
            icon: "⚡",
            title: "Instant Settlement",
            desc: "Built on Stellar — sub-second finality and near-zero fees. Disputes resolved by an on-chain arbitrator.",
          },
        ].map((f) => (
          <div
            key={f.title}
            className="bg-white rounded-xl border border-gray-200 p-6 text-center"
          >
            <div className="text-4xl mb-4">{f.icon}</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              {f.title}
            </h3>
            <p className="text-sm text-gray-600">{f.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
