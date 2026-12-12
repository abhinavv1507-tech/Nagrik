import type { Scheme } from "@/types"
import { MOCK_SCHEMES } from "@/lib/mock/schemes"
import { ServicesClient } from "@/components/citizen/services/services-client"

const API_BASE_URL = process.env.API_BASE_URL || "http://127.0.0.1:8000"

async function getInitialSchemes(): Promise<{ schemes: Scheme[]; error: boolean }> {
  try {
    const request = fetch(`${API_BASE_URL}/api/schemes?page=1&limit=18`, {
      next: { revalidate: 3600 },
    })
    let timeout: ReturnType<typeof setTimeout> | undefined
    const response = await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Scheme catalogue request timed out")), 2000)
      }),
    ]).finally(() => { if (timeout) clearTimeout(timeout) })
    if (!response.ok) throw new Error(`Catalogue request failed (${response.status})`)
    const data = await response.json() as { schemes?: Scheme[] }
    return { schemes: data.schemes ?? [], error: false }
  } catch (error) {
    if (process.env.NODE_ENV === "development") return { schemes: MOCK_SCHEMES.slice(0, 18), error: false }
    console.error("Unable to load the scheme catalogue:", error)
    return { schemes: [], error: true }
  }
}

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const initial = await getInitialSchemes()
  const { tab } = await searchParams
  return <ServicesClient initialSchemes={initial.schemes} initialError={initial.error} initialTab={tab === "recommended" ? "recommended" : "all"} />
}
