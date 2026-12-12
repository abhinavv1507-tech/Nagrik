import type { ComponentType } from "react"
import {
  Sparkles,
  LayoutGrid,
  FileStack,
  UserRound,
} from "lucide-react"

export interface NavItem {
  label: string
  href: string
  icon: ComponentType<{ className?: string }>
  matchPrefix?: boolean
}

export const CITIZEN_NAV: NavItem[] = [
  { label: "AI Assistant", href: "/", icon: Sparkles },
  { label: "Government Services", href: "/services", icon: LayoutGrid, matchPrefix: true },
  { label: "My Applications", href: "/applications", icon: FileStack, matchPrefix: true },
  { label: "Profile & Vault", href: "/profile", icon: UserRound, matchPrefix: true },
]
