"use client"

import * as React from "react"
import { CardGridSkeleton } from "@/components/shared/loading-state"

export default function ServicesLoading() {
  const [visible, setVisible] = React.useState(false)
  React.useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 200)
    return () => window.clearTimeout(timer)
  }, [])
  if (!visible) return null
  return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10"><div className="mb-6 h-20 animate-pulse rounded-xl bg-muted" /><div className="mb-5 h-10 w-56 animate-pulse rounded-lg bg-muted" /><CardGridSkeleton count={6} /></div>
}
