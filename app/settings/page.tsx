"use client"

import { useState, useEffect } from "react"
import { Save, RotateCcw, RefreshCw, CheckCircle, AlertCircle } from "lucide-react"

export default function SettingsPage() {
  const [watchlist, setWatchlist] = useState("")
  const [preferences, setPreferences] = useState("")
  const [bbCookie, setBbCookie] = useState("")
  const [bbStatus, setBbStatus] = useState<"unknown" | "valid" | "expired">("unknown")
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        setWatchlist(JSON.stringify(data.watchlist, null, 2))
        const prefs = data.preferences || {}
        setBbCookie(prefs.bbCookie || "")
        // Remove bbCookie from displayed preferences
        const { bbCookie: _, ...rest } = prefs
        setPreferences(JSON.stringify(rest, null, 2))
        if (prefs.bbCookie) setBbStatus("valid")
      })
      .catch(console.error)
  }, [])

  const handleSave = async () => {
    setSaving(true)
    setMessage("")

    try {
      const parsedWatchlist = JSON.parse(watchlist)
      const parsedPreferences = JSON.parse(preferences)

      // Merge bbCookie into preferences
      if (bbCookie.trim()) {
        parsedPreferences.bbCookie = bbCookie.trim()
      }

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
        if (bbCookie.trim()) setBbStatus("valid")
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

  const handleTestBb = async () => {
    if (!bbCookie.trim()) {
      setMessage("Paste your BbRouter cookie first")
      return
    }

    setMessage("Testing Blackboard connection...")
    try {
      const res = await fetch("/api/blackboard/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cookie: bbCookie.trim() }),
      })
      const data = await res.json()
      if (data.success) {
        setBbStatus("valid")
        setMessage(`Connected as ${data.name} (${data.studentId})`)
      } else {
        setBbStatus("expired")
        setMessage("Cookie expired — log in to Blackboard and get a fresh one")
      }
    } catch {
      setMessage("Test failed")
    }
  }

  const handleResetXP = async () => {
    if (!confirm("Reset all agent XP to 0? This cannot be undone.")) return

    try {
      await fetch("/api/agents")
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
              <span className="text-white/40">Database</span>
              <span className="text-white/70">Railway Postgres</span>
            </div>
          </div>
        </div>

        {/* Blackboard Connection */}
        <div className="glass-card p-5 border-t-2 border-scholar/40">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-medium text-scholar">
              Blackboard Connection (Scholar)
            </h2>
            {bbStatus === "valid" && (
              <span className="flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle className="w-3 h-3" /> Connected
              </span>
            )}
            {bbStatus === "expired" && (
              <span className="flex items-center gap-1 text-xs text-red-400">
                <AlertCircle className="w-3 h-3" /> Expired
              </span>
            )}
          </div>
          <p className="text-xs text-white/30 mb-3">
            Log into Blackboard → F12 → Application → Cookies → Copy the <code className="text-scholar/60">BbRouter</code> value
          </p>
          <textarea
            value={bbCookie}
            onChange={(e) => setBbCookie(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs text-white font-mono focus:outline-none focus:border-scholar/30 resize-none"
            rows={3}
            placeholder="expires:...,id:...,sessionId:...,signature:...,site:...,user:...,v:2,xsrf:..."
          />
          <button
            onClick={handleTestBb}
            className="mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-scholar/10 text-scholar rounded-lg text-xs font-medium hover:bg-scholar/20 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            Test Connection
          </button>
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
            placeholder='{"timezone": "Asia/Dubai"}'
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
