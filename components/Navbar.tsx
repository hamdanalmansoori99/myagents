"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Brain, Newspaper, Settings, Activity } from "lucide-react"
import { cn } from "@/lib/utils"

const navItems = [
  { href: "/", label: "Agents", icon: Brain },
  { href: "/briefing", label: "Briefing", icon: Newspaper },
  { href: "/settings", label: "Settings", icon: Settings },
]

export default function Navbar() {
  const pathname = usePathname()

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-dark-card/80 backdrop-blur-md border-b border-white/5">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 group">
          <Activity className="w-5 h-5 text-trader group-hover:text-white transition-colors" />
          <span className="font-bold text-lg">
            Agent<span className="text-trader">Hub</span>
          </span>
        </Link>

        <div className="flex items-center gap-1">
          {navItems.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors",
                  isActive
                    ? "bg-white/10 text-white"
                    : "text-white/50 hover:text-white hover:bg-white/5"
                )}
              >
                <item.icon className="w-4 h-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </div>
    </nav>
  )
}
