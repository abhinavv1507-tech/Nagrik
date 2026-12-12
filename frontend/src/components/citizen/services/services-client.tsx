"use client"

import * as React from "react"
import Link from "next/link"
import { GitCompareArrows, LayoutGrid, RotateCw } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { CardGridSkeleton } from "@/components/shared/loading-state"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SchemeFiltersBar } from "@/components/citizen/services/scheme-filters"
import { SchemeCard } from "@/components/citizen/services/scheme-card"
import { useApp } from "@/context/app-provider"
import { listSchemes, getRecommendedSchemes, type SchemeFilters } from "@/services/scheme-service"
import type { Scheme } from "@/types"

const catalogueCache = new Map<string, { schemes: Scheme[]; updatedAt: number }>()
const CACHE_KEY = "schemes:first-page"

export function prefetchSchemes() {
  const cached = catalogueCache.get(CACHE_KEY)
  if (cached && Date.now() - cached.updatedAt < 10 * 60_000) return Promise.resolve(cached.schemes)
  return listSchemes({ page: 1, limit: 18 }).then((schemes) => {
    catalogueCache.set(CACHE_KEY, { schemes, updatedAt: Date.now() })
    return schemes
  }).catch(() => cached?.schemes ?? [])
}

export function ServicesClient({ initialSchemes, initialError = false, initialTab = "all" }: { initialSchemes: Scheme[]; initialError?: boolean; initialTab?: string }) {
  const { session } = useApp()
  const citizen = session?.citizen
  const [tab, setTab] = React.useState(initialTab)
  const [filters, setFilters] = React.useState<SchemeFilters>({ category: "All", level: "All", sortBy: "relevance" })
  const [schemes, setSchemes] = React.useState<Scheme[]>(() => {
    const cached = catalogueCache.get(CACHE_KEY)
    if (cached && Date.now() - cached.updatedAt < 10 * 60_000) return cached.schemes
    catalogueCache.set(CACHE_KEY, { schemes: initialSchemes, updatedAt: Date.now() })
    return initialSchemes
  })
  const [query, setQuery] = React.useState("")
  const [debouncedQuery, setDebouncedQuery] = React.useState("")
  const [page, setPage] = React.useState(1)
  const [hasMore, setHasMore] = React.useState(initialSchemes.length === 18)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [error, setError] = React.useState<string | null>(initialError ? "Schemes could not be loaded. Check your connection and retry." : null)
  const [matchScores, setMatchScores] = React.useState<Record<string, number>>({})
  const [recommendations, setRecommendations] = React.useState<(Scheme & { matchScore?: number })[]>([])
  const [recommendationsLoading, setRecommendationsLoading] = React.useState(false)

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim().toLocaleLowerCase()), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  React.useEffect(() => {
    const cached = catalogueCache.get(CACHE_KEY)
    if (cached && Date.now() - cached.updatedAt >= 10 * 60_000) {
      void prefetchSchemes().then((fresh) => {
        if (fresh.length) setSchemes(fresh)
      })
    }
  }, [])

  React.useEffect(() => {
    if (tab !== "recommended") return
    if (!citizen) {
      setRecommendations([])
      setRecommendationsLoading(false)
      return
    }
    let active = true
    setRecommendationsLoading(true)
    setError(null)
    getRecommendedSchemes(citizen).then((list) => {
      if (!active) return
      const scores: Record<string, number> = {}
      list.forEach((scheme) => {
        const score = scheme.matchScore
        if (score != null) scores[scheme.id] = score
      })
      setMatchScores(scores)
      setRecommendations(list)
    }).catch(() => active && setError("Recommendations could not be loaded. Please retry."))
      .finally(() => active && setRecommendationsLoading(false))
    return () => { active = false }
  }, [tab, citizen])

  const filtered = React.useMemo(() => {
    let list = tab === "recommended" ? recommendations : schemes
    if (tab === "all") {
      if (filters.category && filters.category !== "All") list = list.filter((s) => s.category === filters.category)
      if (filters.level && filters.level !== "All") list = list.filter((s) => s.level === filters.level)
      if (debouncedQuery) list = list.filter((s) => `${s.title} ${s.shortDescription} ${s.department} ${s.ministry} ${s.benefitType}`.toLocaleLowerCase().includes(debouncedQuery))
      list = [...list]
      if (filters.sortBy === "newest") list.sort((a, b) => b.launchedOn.localeCompare(a.launchedOn))
      if (filters.sortBy === "beneficiaries") list.sort((a, b) => b.beneficiariesCount - a.beneficiariesCount)
      if (filters.sortBy === "rating") list.sort((a, b) => b.rating - a.rating)
    }
    return list
  }, [schemes, recommendations, filters, debouncedQuery, tab])

  async function loadMore() {
    setLoadingMore(true)
    setError(null)
    try {
      const nextPage = page + 1
      const next = await listSchemes({ page: nextPage, limit: 18 })
      setSchemes((current) => [...current, ...next])
      setPage(nextPage)
      setHasMore(next.length === 18)
      catalogueCache.set(CACHE_KEY, { schemes: [...schemes, ...next], updatedAt: Date.now() })
    } catch {
      setError("Schemes could not be loaded. Check your connection and retry.")
    } finally {
      setLoadingMore(false)
    }
  }

  async function retryInitial() {
    setLoadingMore(true)
    setError(null)
    try {
      const fresh = await listSchemes({ page: 1, limit: 18 })
      setSchemes(fresh)
      setPage(1)
      setHasMore(fresh.length === 18)
    } catch {
      setError("Schemes could not be loaded. Check your connection and retry.")
    } finally { setLoadingMore(false) }
  }

  function retry() {
    if (tab === "recommended" && citizen) {
      setRecommendationsLoading(true)
      setError(null)
      void getRecommendedSchemes(citizen).then((list) => {
        setRecommendations(list)
        setMatchScores(Object.fromEntries(list.filter((scheme) => scheme.matchScore != null).map((scheme) => [scheme.id, scheme.matchScore!])))
      }).catch(() => setError("Recommendations could not be loaded. Please retry.")).finally(() => setRecommendationsLoading(false))
      return
    }
    void (initialSchemes.length ? loadMore() : retryInitial())
  }

  return (
    <div className="nagrik-reveal mx-auto h-full min-h-0 max-w-7xl overflow-y-auto overscroll-contain px-4 py-8 sm:px-6 lg:py-10">
      <PageHeader title="Government Services" description="Discover, compare, and apply for central and state government schemes tailored to you." actions={<Button variant="outline" asChild className="gap-1.5"><Link href="/services/compare"><GitCompareArrows className="size-4" /> Compare Schemes</Link></Button>} />
      <Tabs value={tab} onValueChange={setTab} className="mb-5">
        <TabsList className="gap-1 rounded-none bg-transparent p-0">
          <TabsTrigger value="all" className={`rounded-none border-b-2 px-3 py-2 data-[state=active]:bg-transparent data-[state=active]:shadow-none ${tab === "all" ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground"}`}>All Schemes</TabsTrigger>
          <TabsTrigger value="recommended" className={`rounded-none border-b-2 px-3 py-2 data-[state=active]:bg-transparent data-[state=active]:shadow-none ${tab === "recommended" ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground"}`}>Recommended For You</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === "all" && <div className="mb-6"><SchemeFiltersBar filters={{ ...filters, query }} onChange={(next) => { setFilters(next); setQuery(next.query ?? "") }} /></div>}
      {error && <div role="alert" className="mb-4 flex items-center justify-between rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-foreground"><span>{error}</span><Button variant="outline" size="sm" onClick={retry}><RotateCw className="mr-2 size-4" />Retry</Button></div>}
      {tab === "recommended" && recommendationsLoading && <CardGridSkeleton count={6} />}
      {!recommendationsLoading && filtered.length === 0 && <EmptyState icon={LayoutGrid} title={tab === "recommended" && !citizen ? "Add your details to get recommendations" : tab === "recommended" ? "No recommendations found" : "No schemes match your filters"} description={tab === "recommended" && !citizen ? "Complete your profile with details such as your state, category, income, and occupation." : tab === "recommended" ? "We couldn't find schemes matching the profile details currently available." : "Try adjusting your search or filters to find relevant schemes."} />}
      {filtered.length > 0 && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((scheme) => <SchemeCard key={scheme.id} scheme={scheme} matchScore={tab === "recommended" ? matchScores[scheme.id] : undefined} />)}</div>}
      {loadingMore && <div className="mt-4"><CardGridSkeleton count={3} /></div>}
      {tab === "all" && hasMore && <div className="mt-6 flex justify-center"><Button variant="outline" onClick={loadMore} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more schemes"}</Button></div>}
    </div>
  )
}
