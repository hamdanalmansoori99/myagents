"use client"

import { AlertTriangle } from "lucide-react"

export default function AgentError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="max-w-6xl mx-auto px-4 py-20 text-center">
      <AlertTriangle className="w-12 h-12 text-orange-400 mx-auto mb-4" />
      <h2 className="text-lg font-semibold text-white mb-2">
        Something went wrong
      </h2>
      <p className="text-sm text-white/40 mb-6 max-w-md mx-auto">
        {error.message || "Failed to load agent page. This might be a connection issue."}
      </p>
      <button
        onClick={reset}
        className="px-4 py-2 bg-white/10 text-white rounded-xl text-sm hover:bg-white/15 transition-colors"
      >
        Try again
      </button>
    </div>
  )
}
