"use client"

import * as React from "react"
import Link from "next/link"
import { FileStack, History } from "lucide-react"
import { Card } from "@/components/ui/card"
import { ListSkeleton } from "@/components/shared/loading-state"
import { EmptyState } from "@/components/shared/empty-state"
import { StatusBadge } from "@/components/shared/status-badge"
import { computeStatusMeta } from "@/services/application-service"
import { listApplications } from "@/services/application-service"
import { useApp } from "@/context/app-provider"
import { formatDate } from "@/lib/format"
import type { Application } from "@/types"

type HistoryEntry = { item: Application; date: string }

export function ServiceHistory() {
  const { session } = useApp()
  const citizen = session?.citizen
  const [entries, setEntries] = React.useState<HistoryEntry[] | null>(null)

  React.useEffect(() => {
    if (!citizen) return
    listApplications(citizen.id).then((apps) => {
      setEntries(apps.map((item) => ({ item, date: item.submittedOn ?? item.lastUpdated })))
    })
  }, [citizen])

  if (!entries) return <ListSkeleton count={5} />

  if (entries.length === 0) {
    return <EmptyState icon={History} title="No activity yet" description="Your applications will show up here." />
  }

  return (
    <div className="space-y-3">
      {entries.map((entry, i) => (
        <Link key={i} href={`/applications/${entry.item.id}`}>
          <Card className="flex items-center gap-4 p-4 transition-colors hover:bg-muted/40">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
              <FileStack className="size-4 text-muted-foreground" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{entry.item.schemeTitle}</p>
              <p className="text-xs text-muted-foreground">
                Scheme Application · {formatDate(entry.date)}
              </p>
            </div>
            <StatusBadge {...computeStatusMeta(entry.item.status)} className="shrink-0" />
          </Card>
        </Link>
      ))}
    </div>
  )
}
