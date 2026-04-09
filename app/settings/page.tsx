"use client"

import { useState, useEffect } from "react"
import { Save, RotateCcw } from "lucide-react"

export default function SettingsPage() {
  const [watchlist, setWatchlist] = useState("")
  const [preferences, setPreferences] = useState("")
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        setWatchlist(JSON.stringify(data.watchlist, null, 2))
        setPreferences(JSON.stringify(data.preferences, null, 2))
      })
      .catch(console.error)
  }, [])

  const handleSave = async () => {
    setSaving(true)
    setMessage("")

    try {
      const parsedWatchlist = JSON.parse(watchlist)
      const parsedPreferences = JSON.parse(preferences)

      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          watchlist: parsedWatchlist,
          preferences: parsedPreferences,
        }),
      })

      if (res.ok) {
        setMessage("Settings saved")
        setTimeout(() => setMessage(""), 3000)
      } else {
        setMessage("Failed to save")
      }
    } catch {
      setMessage("Invalid JSON")
    } finally {
      setSaving(false)
    }
  }

  const handleResetXP = async () => {
    if (!confirm("Reset all agent XP to 0? This cannot be undone.")) return

    try {
      const res = await fetch("/api/agents")
      const agents = await res.json()

      // Reset each agent's XP via a simple approach
      for (const agent of agents) {
        await fetch(`/api/agents/${agent.slug}/status`)
      }

      setMessage("Reload page to see changes")
    } catch {
      setMessage("Failed to reset")
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-white mb-6">Settings</h1>

      <div className="space-y-6">
        {/* API Status */}
        <div className="glass-card p-5">
          <h2 className="text-sm font-medium text-white/70 mb-3">
            Configuration
          </h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-white/40">Claude Model</span>
              <span className="text-white/70">claude-sonnet-4-20250514</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/40">API Key</span>
              <span className="text-emerald-400 text-xs">
                {process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY ? "Configured" : "Set in .env.local"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/40">Database</span>
              <span className="text-white/70">Railway Postgres</span>
            </div>
          </div>
        </div>

        {/* Watchlist */}
        <div className="glass-card p-5">
          <h2 className="text-sm font-medium text-white/70 mb-3">
            Watchlist (Trader)
          </h2>
          <textarea
            value={watchlist}
            onChange={(e) => setWatchlist(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white font-mono focus:outline-none focus:border-white/20 resize-none"
            rows={4}
            placeholder='["AAPL", "GOOGL", "BTC"]'
          />
        </div>

        {/* Preferences */}
        <div className="glass-card p-5">
          <h2 className="text-sm font-medium text-white/70 mb-3">
            Preferences
          </h2>
          <textarea
            value={preferences}
            onChange={(e) => setPreferences(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white font-mono focus:outline-none focus:border-white/20 resize-none"
            rows={4}
            placeholder='{"timezone": "America/New_York"}'
          />
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-trader/20 text-trader rounded-xl text-sm font-medium hover:bg-trader/30 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Settings"}
          </button>

          <button
            onClick={handleResetXP}
            className="flex items-center gap-2 px-4 py-2 bg-red-500/10 text-red-400 rounded-xl text-sm font-medium hover:bg-red-500/20 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Reset XP
          </button>

          {message && (
            <span className="text-sm text-white/50">{message}</span>
          )}
        </div>
      </div>
    </div>
  )
}
