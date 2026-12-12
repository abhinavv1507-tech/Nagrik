"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { LandmarkIcon, ShieldCheck, Sparkles, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useApp } from "@/context/app-provider"
import type { CitizenBasics } from "@/services/auth-service"
import { MOCK_CITIZEN } from "@/lib/mock/users"

const EMPTY: CitizenBasics = {
  name: "", email: "", dob: "", gender: "other", category: "General", income: undefined,
  occupation: "", familySize: undefined,
  address: { line1: "", ward: "", district: "", state: "", pincode: "" },
}

const DEMO_BASICS: CitizenBasics = {
  name: MOCK_CITIZEN.name,
  email: MOCK_CITIZEN.email,
  dob: MOCK_CITIZEN.dob,
  gender: MOCK_CITIZEN.gender,
  category: MOCK_CITIZEN.category ?? "General",
  income: MOCK_CITIZEN.income,
  occupation: MOCK_CITIZEN.occupation,
  familySize: MOCK_CITIZEN.familySize,
  address: MOCK_CITIZEN.address,
}

function LoginPageInner() {
  const { login, session } = useApp()
  const router = useRouter()
  const [basics, setBasics] = React.useState<CitizenBasics>(EMPTY)
  const [loading, setLoading] = React.useState<"form" | "demo" | null>(null)
  const [error, setError] = React.useState("")

  React.useEffect(() => {
    if (session) router.replace("/")
  }, [session, router])

  async function submit(event: React.FormEvent, mode: "form" | "demo") {
    event.preventDefault()
    setLoading(mode)
    setError("")
    try { await login(basics); router.push("/") }
    catch { setError("We could not finish sign-in. Please try again."); setLoading(null) }
  }

  function update<K extends keyof CitizenBasics>(key: K, value: CitizenBasics[K]) {
    setBasics((current) => ({ ...current, [key]: value }))
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 px-4 py-8">
      <div className="w-full max-w-xl space-y-5">
        <header className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><LandmarkIcon className="size-6" /></div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome to NAGRIK</h1>
          <p className="max-w-md text-sm text-muted-foreground">Share a few details to find schemes that fit your household. You can update them later.</p>
        </header>

        <Card className="p-5 sm:p-7">
          <form onSubmit={(event) => submit(event, "form")} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="name">Full name</Label><Input id="name" autoComplete="name" required value={basics.name} onChange={(e) => update("name", e.target.value)} placeholder="Your name" /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="email">Email address</Label><Input id="email" type="email" autoComplete="email" required value={basics.email} onChange={(e) => update("email", e.target.value)} placeholder="you@example.com" /></div>
              <div className="space-y-1.5"><Label htmlFor="dob">Date of birth</Label><Input id="dob" type="date" required value={basics.dob} onChange={(e) => update("dob", e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="gender">Gender</Label><select id="gender" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={basics.gender} onChange={(e) => update("gender", e.target.value as CitizenBasics["gender"])}><option value="female">Female</option><option value="male">Male</option><option value="other">Prefer not to say / Other</option></select></div>
              <div className="space-y-1.5"><Label htmlFor="category">Social category</Label><select id="category" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={basics.category} onChange={(e) => update("category", e.target.value as CitizenBasics["category"])}>{["General", "OBC", "SC", "ST", "EWS"].map((item) => <option key={item}>{item}</option>)}</select></div>
              <div className="space-y-1.5"><Label htmlFor="income">Annual household income (₹)</Label><Input id="income" type="number" min="0" inputMode="numeric" value={basics.income ?? ""} onChange={(e) => update("income", e.target.value ? Number(e.target.value) : undefined)} placeholder="Optional" /></div>
              <div className="space-y-1.5"><Label htmlFor="occupation">Occupation</Label><Input id="occupation" value={basics.occupation ?? ""} onChange={(e) => update("occupation", e.target.value)} placeholder="Optional" /></div>
              <div className="space-y-1.5"><Label htmlFor="state">State / UT</Label><Input id="state" autoComplete="address-level1" required value={basics.address.state} onChange={(e) => setBasics((current) => ({ ...current, address: { ...current.address, state: e.target.value } }))} placeholder="Your state" /></div>
              <div className="space-y-1.5"><Label htmlFor="family">Household size</Label><Input id="family" type="number" min="1" max="30" value={basics.familySize ?? ""} onChange={(e) => update("familySize", e.target.value ? Number(e.target.value) : undefined)} placeholder="Optional" /></div>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading !== null}>{loading === "form" && <Loader2 className="size-4 animate-spin" />}Continue</Button>
          </form>

          <div className="my-5 flex items-center gap-3"><div className="h-px flex-1 bg-border" /><span className="text-xs text-muted-foreground">or</span><div className="h-px flex-1 bg-border" /></div>
          <Button variant="secondary" className="mt-3 w-full gap-2" disabled={loading !== null} onClick={() => { setBasics(DEMO_BASICS); setLoading("demo"); setError(""); void login(DEMO_BASICS).then(() => router.push("/")).catch(() => { setError("Could not start demo mode."); setLoading(null) }) }}>
            {loading === "demo" ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Continue in Demo Mode
          </Button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground"><ShieldCheck className="size-3.5" /> Your income and eligibility details are optional and editable later.</p>
        </Card>
      </div>
    </main>
  )
}

export default function LoginPage() { return <React.Suspense fallback={null}><LoginPageInner /></React.Suspense> }
