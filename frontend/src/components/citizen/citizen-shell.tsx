"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { LandmarkIcon } from "lucide-react"
import { useApp } from "@/context/app-provider"
import { CitizenSidebar } from "./citizen-sidebar"
import { CitizenTopbar } from "./citizen-topbar"
import { CitizenBottomNav } from "./citizen-bottom-nav"
import { prefetchSchemes } from "@/components/citizen/services/services-client"

export function CitizenShell({ children }: { children: React.ReactNode }) {
  const [isMounted, setIsMounted] = React.useState(false)
  const { session, isAuthLoading } = useApp()
  const router = useRouter()

  React.useEffect(() => {
    setIsMounted(true)
    void prefetchSchemes()
  }, [])

  React.useEffect(() => {
    if (isMounted && !isAuthLoading && (!session || session.role !== "citizen")) {
      router.replace("/login")
    }
  }, [isMounted, isAuthLoading, session, router])

  if (!isMounted) {
    return null
  }

  if (isAuthLoading || !session || session.role !== "citizen") {
    return (
      <div suppressHydrationWarning className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background">
        <div suppressHydrationWarning className="flex size-12 animate-pulse items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <LandmarkIcon className="size-6" />
        </div>
        <p suppressHydrationWarning className="text-sm text-muted-foreground">Loading NAGRIK...</p>
      </div>
    )
  }

  return (
    <div className="min-h-svh overflow-hidden bg-[radial-gradient(ellipse_at_50%_12%,var(--cream),transparent_28%),radial-gradient(ellipse_at_5%_10%,var(--lavender),transparent_42%),radial-gradient(ellipse_at_95%_80%,var(--periwinkle),transparent_40%),var(--bg)] p-3 sm:p-5 lg:p-6">
      <div className="app-glass-shell mx-auto flex h-[calc(100svh-3rem)] min-h-0 max-w-[1800px] overflow-hidden">
        <CitizenSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <CitizenTopbar />
          <main className="min-h-0 flex-1 overflow-hidden pb-20 lg:pb-0">{children}</main>
        </div>
        <CitizenBottomNav />
      </div>
    </div>
  )
}
