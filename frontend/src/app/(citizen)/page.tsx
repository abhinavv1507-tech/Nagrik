"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRight, Sparkles } from "lucide-react"
import { ChatPanel } from "@/components/citizen/chat/chat-panel"
import { useApp } from "@/context/app-provider"
import { getRecommendedSchemes } from "@/services/scheme-service"
import type { Scheme } from "@/types"

const PROMPTS = [
  "Find schemes for my family",
  "Am I eligible for PM-KISAN?",
  "Help me start an application",
]

export default function CitizenHomePage() {
  const { session } = useApp()
  const firstName = session?.citizen?.name.split(" ")[0]
  const [prompt, setPrompt] = React.useState<string>()
  const [hasConversation, setHasConversation] = React.useState(false)
  const [schemes, setSchemes] = React.useState<Scheme[] | null>(null)

  React.useEffect(() => {
    if (!session?.citizen) return
    let active = true
    getRecommendedSchemes(session.citizen).then((items) => {
      if (active) setSchemes(items)
    })
    return () => { active = false }
  }, [session?.citizen])

  const spotlight = schemes?.[0]

  return (
    <div className="h-full min-h-0 overflow-hidden px-3 py-3 sm:px-5 sm:py-4">
      <section className="app-glass-panel flex h-full min-h-0 flex-col overflow-hidden px-4 pb-3 pt-4 sm:px-7 sm:pb-4 sm:pt-5">
        {!hasConversation && <header className="shrink-0 text-center">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">YOUR GUIDE TO GOVERNMENT SUPPORT</p>
          <h1 className="mt-1 font-serif text-2xl leading-tight text-[var(--text)] sm:text-3xl">{firstName ? <>Good to see you, <em>{firstName}.</em></> : <>Ask NAGRIK</>}</h1>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {PROMPTS.map((item) => <button key={item} onClick={() => setPrompt(item)} className="inline-flex items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] shadow-sm transition hover:-translate-y-0.5 hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"><Sparkles className="size-3.5 text-[var(--accent)]" />{item}<ArrowRight className="size-3 opacity-50" /></button>)}
          </div>
        </header>}
        <div className={`min-h-0 flex-1 overflow-hidden rounded-[26px] border border-[var(--hairline)] bg-[var(--surface)] p-3 text-[var(--text)] shadow-sm sm:p-5 ${hasConversation ? "" : "mt-4 sm:mt-5"}`}>
          <ChatPanel suggestedPrompt={prompt} onConversationChange={setHasConversation} />
        </div>
      </section>
    </div>
  )
}
