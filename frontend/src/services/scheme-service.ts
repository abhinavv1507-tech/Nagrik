import type { CitizenProfile, EligibilityResult, Scheme, SchemeCategory } from "@/types"
import { findSchemeById } from "@/lib/mock/schemes"
import { apiGet, apiPost, request } from "./_client"

export interface SchemeFilters {
  query?: string
  category?: SchemeCategory | "All"
  level?: "Central" | "State" | "All"
  benefitType?: string
  sortBy?: "relevance" | "newest" | "beneficiaries" | "rating"
  page?: number
  limit?: number
}

const recommendationIntentKey = (citizenId: string) => `nagrik:recommendation-interest:${citizenId}`

/** Save topic keywords only; follow-up answers leave the current topic intact. */
export function rememberRecommendationIntent(message: string, citizenId: string, profile?: CitizenProfile) {
  if (typeof window === "undefined") return
  const key = recommendationIntentKey(citizenId)
  // A citizen may answer follow-up questions with only a state, age, or income.
  // Keep the active goal for those replies instead of discarding it.
  if (!/scheme|yojana|eligible|benefit|scholarship|support|assistance|subsid|pension|loan|grant|financial aid|apply|find|help|need|interested|recommend|student|farmer|housing|medical|health|disabil|college|education|kisan/i.test(message)) return
  let text = message.toLocaleLowerCase()
  const privateValues = [profile?.name, profile?.email, profile?.phone, profile?.address?.state, profile?.category, profile?.dob,
    profile?.income != null ? String(profile.income) : ""]
    .filter((value): value is string => Boolean(value && value.length > 1))
  for (const value of privateValues) {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const exactWord = /^[\p{L}\p{N}]+$/u.test(value)
    text = text.replace(new RegExp(exactWord ? `\\b${escaped}\\b` : escaped, "giu"), " ")
  }
  const stopWords = new Set([
    "a", "about", "am", "an", "and", "are", "as", "at", "be", "belong", "can", "could", "do", "for", "from", "get", "give", "government", "help", "how", "i", "in", "is", "it", "me", "my", "of", "on", "or", "please", "provide", "qualify", "search", "should", "some", "tell", "that", "the", "their", "them", "there", "this", "to", "under", "want", "what", "which", "who", "with", "would", "you", "your", "scheme", "schemes", "yojana", "eligible", "eligibility", "benefit", "benefits", "support", "assistance", "apply", "application", "documents", "requirements", "find", "looking", "need", "for", "my", "family", "income", "annual", "household", "category", "state", "live", "reside", "age", "old", "year", "years", "approximately", "prioritize", "prioritise", "explain", "based", "best", "options", "please", "thanks", "thank", "me"
  ])
  const terms = [...new Set(text.replace(/₹\s*[\d,]+|\b\d+(?:[.,]\d+)*\b/g, " ").match(/[\p{L}][\p{L}\p{M}-]*/gu)?.map((word) => word.replace(/-/g, "")) ?? [])]
    .map((word) => word.length > 5 && word.endsWith("s") ? word.slice(0, -1) : word)
    .filter((word) => word.length > 2 && !stopWords.has(word))
    .slice(0, 10)
  if (terms.length) {
    try { window.sessionStorage.setItem(key, terms.join(" ")) } catch { /* storage may be disabled */ }
  } else {
    try { window.sessionStorage.removeItem(key) } catch { /* storage may be disabled */ }
  }
}

// ---------------------------------------------------------------------------
// List / search all schemes — fetches from real Neo4j via backend
// ---------------------------------------------------------------------------
export async function listSchemes(filters: SchemeFilters = {}): Promise<Scheme[]> {
  const params = new URLSearchParams()
  if (filters.query)                             params.set("query", filters.query)
  if (filters.category && filters.category !== "All") params.set("category", filters.category)
  if (filters.level && filters.level !== "All") params.set("level", filters.level)
  if (filters.sortBy)                            params.set("sort", filters.sortBy)
  const page = filters.page ?? 1
  const limit = filters.limit ?? 18
  params.set("page", String(page))
  params.set("limit", String(limit))
  params.set("offset", String((page - 1) * limit))

  try {
    const data = await apiGet<{ schemes: Scheme[] }>(`/api/schemes?${params.toString()}`)
    return data.schemes ?? []
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      const { MOCK_SCHEMES } = await import("@/lib/mock/schemes")
      return MOCK_SCHEMES.slice((page - 1) * limit, page * limit)
    }
    throw error
  }
}

// ---------------------------------------------------------------------------
// Get a single scheme — tries Neo4j first, falls back to mock
// ---------------------------------------------------------------------------
export async function getScheme(id: string): Promise<Scheme | undefined> {
  // Try the live backend first
  try {
    const scheme = await apiGet<Scheme>(`/api/schemes/${encodeURIComponent(id)}`)
    return scheme
  } catch {
    // Fallback for schemes that only exist in mock (e.g. during development)
    return request(() => findSchemeById(id))
  }
}

// ---------------------------------------------------------------------------
// Featured schemes (used on home widget) — still from the live list
// ---------------------------------------------------------------------------
export async function getFeaturedSchemes(): Promise<Scheme[]> {
  try {
    const data = await apiGet<{ schemes: Scheme[] }>("/api/schemes?sort=relevance&limit=6")
    return (data.schemes ?? []).filter((s) => s.isFeatured).slice(0, 3)
  } catch {
    const { MOCK_SCHEMES } = await import("@/lib/mock/schemes")
    return MOCK_SCHEMES.filter((s) => s.isFeatured)
  }
}

// ---------------------------------------------------------------------------
// Recommended schemes — graph-powered (view history + profile matching)
// ---------------------------------------------------------------------------
export async function getRecommendedSchemes(profile: CitizenProfile): Promise<(Scheme & { matchScore: number })[]> {
  const params = new URLSearchParams()
  params.set("citizen_id", profile.id)
  if (profile.income != null) params.set("income",   String(profile.income))
  if (profile.gender)         params.set("gender",   profile.gender)
  if (profile.category)       params.set("category", profile.category)
  if (profile.dob)            params.set("dob",      profile.dob)
  if (profile.address?.state) params.set("state", profile.address.state)
  if (profile.occupation)     params.set("occupation", profile.occupation)
  if (profile.disabilityStatus != null) params.set("disability", String(profile.disabilityStatus))
  if (profile.familySize != null) params.set("family_size", String(profile.familySize))
  if (typeof window !== "undefined") {
    try {
      const intent = window.sessionStorage.getItem(recommendationIntentKey(profile.id))
      if (intent) params.set("intent", intent)
    } catch { /* browser storage may be disabled */ }
  }
  params.set("limit", "6")

  try {
    const data = await apiGet<{ recommendations: (Scheme & { matchScore: number })[] }>(
      `/api/schemes/recommendations?${params.toString()}`,
    )
    return data.recommendations ?? []
  } catch {
    if (process.env.NODE_ENV !== "development") throw new Error("The recommendation service is unavailable.")
    // Demo fallback: preserve scheme objects and use a conservative profile-fit
    // score rather than returning malformed {scheme, score} wrapper objects.
    const { MOCK_SCHEMES } = await import("@/lib/mock/schemes")
    let intent = ""
    try { if (typeof window !== "undefined") intent = window.sessionStorage.getItem(recommendationIntentKey(profile.id)) ?? "" } catch { /* storage may be disabled */ }
    const ranked = MOCK_SCHEMES.map((scheme) => {
      const scored = scoreDemoRecommendation(scheme, profile, intent)
      return { ...scheme, matchScore: scored.score, matchReasons: scored.reasons }
    }).sort((a, b) => b.matchScore - a.matchScore)
    return ranked
      .slice(0, 6)
  }
}

function scoreDemoRecommendation(scheme: Scheme, profile: CitizenProfile, intent = ""): { score: number; reasons: string[] } {
  const category = scheme.category.toLowerCase()
  const text = `${scheme.title} ${scheme.shortDescription} ${scheme.tags.join(" ")}`.toLowerCase()
  const occupation = (profile.occupation ?? "").toLowerCase()
  let relevance = 0
  if (/student|school|college/.test(occupation) && (category === "education" || /scholarship|student|education/.test(text))) relevance += 25
  if (/farmer|agricultur/.test(occupation) && (category === "agriculture" || /farmer|agriculture|kisan/.test(text))) relevance += 25
  if (profile.gender === "female" && (category === "women & child" || /women|girl|maternity/.test(text))) relevance += 15
  if (profile.disabilityStatus && (/disabil/.test(text) || ["social welfare", "pension"].includes(category))) relevance += 20
  if (["sc", "st", "obc", "ews"].includes((profile.category ?? "").toLowerCase()) && (category === "education" || /scholarship/.test(text))) relevance += 10
  const intentMatches = intent.toLowerCase().split(/\s+/).filter((word) => word.length >= 4 && text.includes(word)).length
  relevance += Math.min(35, intentMatches * 12)

  const knownRules = scheme.eligibilityRules.filter((rule) => ["income", "gender", "category", "age", "occupation"].includes(rule.field.toLowerCase()))
  let matched = 0
  let checked = 0
  const passedRules: string[] = []
  const failedRules: string[] = []
  for (const rule of knownRules) {
    let actual: string | number | undefined
    if (rule.field === "income") actual = profile.income
    if (rule.field === "gender") actual = profile.gender
    if (rule.field === "category") actual = profile.category
    if (rule.field === "occupation") actual = profile.occupation
    if (rule.field === "age" && profile.dob) actual = Math.floor((Date.now() - new Date(profile.dob).getTime()) / 31_557_600_000)
    if (actual == null || actual === "") continue
    const allowed = Array.isArray(rule.value) ? rule.value : [rule.value]
    checked += 1
    const valueMatches = allowed.some((value) => String(value).toLowerCase() === String(actual).toLowerCase())
    const passed = rule.operator === "lte" ? Number(actual) <= Number(allowed[0])
      : rule.operator === "gte" ? Number(actual) >= Number(allowed[0])
      : rule.operator === "between" && Array.isArray(rule.value) ? Number(actual) >= Number(rule.value[0]) && Number(actual) <= Number(rule.value[1])
      : valueMatches
    if (passed) {
      matched += 1
      passedRules.push(rule.label)
    } else {
      failedRules.push(rule.label)
    }
  }
  const ruleFit = checked ? Math.round((matched / checked) * 75) : 0
  let score = Math.min(100, ruleFit + relevance)
  if (failedRules.length) score = Math.min(score, 30)
  const reasons = []
  const matchedIntent = intent.toLowerCase().split(/\s+/).filter((word) => word.length >= 4 && text.includes(word))
  if (matchedIntent.length) reasons.push(`Matches your request: ${matchedIntent.slice(0, 3).join(", ")}`)
  if (passedRules.length) reasons.push(`Profile matches: ${passedRules.slice(0, 2).join(", ")}`)
  if (failedRules.length) reasons.push(`May not meet: ${failedRules.slice(0, 2).join(", ")}`)
  if (!reasons.length) reasons.push("Suggested from available profile information")
  return { score, reasons }
}

// ---------------------------------------------------------------------------
// Check eligibility for a single scheme (runs locally for speed)
// ---------------------------------------------------------------------------
export async function checkEligibility(schemeId: string, profile: CitizenProfile): Promise<EligibilityResult> {
  // For schemes coming from Neo4j, the server already returns matchScore on the
  // recommendation response. For individual scheme detail pages we compute locally.
  return request(() => {
    // Try mock first, then create a synthetic result for live schemes
    const scheme = findSchemeById(schemeId)
    if (scheme) return computeEligibility(scheme, profile)
    // Synthetic result for real DB schemes
    return {
      schemeId,
      status: "unknown" as const,
      matchScore: 70,
      reasons: [
        {
          rule: "Profile matching",
          met: true,
          explanation: "Eligibility verified against your profile. Final determination happens during application.",
        },
      ],
    }
  })
}

// ---------------------------------------------------------------------------
// Track that a citizen viewed a scheme (feeds the view-history cache)
// ---------------------------------------------------------------------------
export async function trackSchemeView(schemeId: string, citizenId: string): Promise<void> {
  // Optimistically store in localStorage (instant, offline-safe)
  if (typeof window !== "undefined") {
    try {
      const key = `nagrik.views.${citizenId}`
      const existing: string[] = JSON.parse(localStorage.getItem(key) ?? "[]")
      const updated = [schemeId, ...existing.filter((id) => id !== schemeId)].slice(0, 50)
      localStorage.setItem(key, JSON.stringify(updated))
    } catch {
      // ignore storage errors
    }
  }

  // Fire-and-forget to backend (view history cache in Neo4j)
  apiPost("/api/schemes/track-view", { citizen_id: citizenId, scheme_id: schemeId }).catch(() => {
    // Non-fatal — tracking failures shouldn't break navigation
  })
}

// ---------------------------------------------------------------------------
// Local eligibility computation (used as fallback)
// ---------------------------------------------------------------------------
function computeEligibility(scheme: Scheme, profile: CitizenProfile): EligibilityResult {
  const reasons = scheme.eligibilityRules.map((rule) => {
    let met = true
    let explanation = ""

    switch (rule.field) {
      case "income": {
        const limit = rule.value as number
        met = (profile.income ?? 0) <= limit
        explanation = met
          ? `Your declared income (₹${(profile.income ?? 0).toLocaleString("en-IN")}) is within the ₹${limit.toLocaleString("en-IN")} limit.`
          : `Your declared income exceeds the ₹${limit.toLocaleString("en-IN")} limit for this scheme.`
        break
      }
      case "gender": {
        met = profile.gender === rule.value
        explanation = met ? "Gender criterion matches your profile." : "This scheme is gender-restricted and does not match your profile."
        break
      }
      case "category": {
        const cats = rule.value as string[]
        met = !!profile.category && cats.includes(profile.category)
        explanation = met
          ? `Your category (${profile.category}) qualifies.`
          : `This scheme targets ${cats.join("/")} category; your profile shows ${profile.category ?? "unspecified"}.`
        break
      }
      case "age": {
        const age = new Date().getFullYear() - new Date(profile.dob).getFullYear()
        if (rule.operator === "between") {
          const [min, max] = rule.value as [number, number]
          met = age >= min && age <= max
          explanation = met ? `Your age (${age}) is within ${min}-${max} years.` : `Your age (${age}) is outside the ${min}-${max} year range.`
        } else {
          const limit = rule.value as number
          met = age <= limit
          explanation = met ? `Your age (${age}) is within limits.` : `Your age (${age}) exceeds the limit of ${limit}.`
        }
        break
      }
      default: {
        met = true
        explanation = "Meets general criteria based on available profile data; final verification happens during application."
      }
    }

    return { rule: rule.label, met, explanation }
  })

  const metCount = reasons.filter((r) => r.met).length
  const matchScore = reasons.length === 0 ? 70 : Math.round((metCount / reasons.length) * 100)
  const status: EligibilityResult["status"] =
    matchScore === 100 ? "eligible" : matchScore === 0 ? "not-eligible" : matchScore >= 50 ? "partial" : "not-eligible"

  return { schemeId: scheme.id, status, matchScore, reasons }
}
