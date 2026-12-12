import type { CitizenProfile } from "@/types"
import { MOCK_CITIZEN } from "@/lib/mock/users"
import { request } from "./_client"

let profile: CitizenProfile = { ...MOCK_CITIZEN }
const PROFILE_KEY = "nagrik.session.profile"

export async function getProfile(): Promise<CitizenProfile> {
  return request(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = window.localStorage.getItem(PROFILE_KEY)
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<CitizenProfile>
          profile = { ...MOCK_CITIZEN, ...parsed, address: { ...MOCK_CITIZEN.address, ...parsed.address } }
        }
      } catch { /* use the last valid in-memory profile */ }
    }
    return { ...profile, address: { ...profile.address } }
  })
}

export async function updateProfile(patch: Partial<CitizenProfile>): Promise<CitizenProfile> {
  return request(() => {
    profile = { ...profile, ...patch }
    if (patch.address) profile.address = { ...profile.address, ...patch.address }
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)) } catch { /* storage may be unavailable */ }
    }
    return { ...profile }
  }, 600)
}
