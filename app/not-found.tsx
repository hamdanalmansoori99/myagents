import Link from "next/link"

export default function NotFound() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-20 text-center">
      <h2 className="text-4xl font-bold text-white mb-2">404</h2>
      <p className="text-sm text-white/40 mb-6">
        Agent not found. It may have been decommissioned.
      </p>
      <Link
        href="/"
        className="px-4 py-2 bg-white/10 text-white rounded-xl text-sm hover:bg-white/15 transition-colors"
      >
        Back to Agents
      </Link>
    </div>
  )
}
