"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useRouter } from "next/navigation"
import { LandmarkIcon } from "lucide-react"
import { CITIZEN_NAV } from "@/lib/nav-config"
import { cn } from "@/lib/utils"
import { useApp } from "@/context/app-provider"
import { prefetchSchemes } from "@/components/citizen/services/services-client"

export function CitizenSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { t } = useApp()

  const getNavLabel = (href: string, fallback: string) => {
    if (href === "/") return t.nav.ai_assistant
    if (href === "/services") return t.nav.services
    if (href === "/applications") return t.nav.applications
    if (href === "/profile") return t.nav.profile
    return fallback
  }

  return (
    <aside className="hidden w-[248px] shrink-0 flex-col border-r border-border bg-sidebar lg:flex">
      <div className="flex h-16 items-center gap-2 border-b border-border px-5">
        <div className="flex size-9 items-center justify-center rounded-xl border border-primary/20 bg-accent text-primary">
          <LandmarkIcon className="size-4.5" />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight">NAGRIK</p>
          <p className="text-[11px] text-muted-foreground">Smart Civic Platform</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {CITIZEN_NAV.map((item) => {
          const active = item.matchPrefix ? pathname.startsWith(item.href) && item.href !== "/" : pathname === item.href
          const Icon = item.icon
          const label = getNavLabel(item.href, item.label)
          return (
            <Link
              key={item.href}
              href={item.href}
              onMouseEnter={item.href === "/services" ? () => { router.prefetch("/services"); void prefetchSchemes() } : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-[19px] stroke-[1.5]" />
              {label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}
