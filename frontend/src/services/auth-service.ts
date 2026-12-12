import type { AuthSession, CitizenProfile } from "@/types"
import { MOCK_CITIZEN } from "@/lib/mock/users"
import { request } from "./_client"

export type CitizenBasics = Pick<CitizenProfile, "name" | "email" | "dob" | "gender" | "category" | "income" | "occupation" | "address"> & { familySize?: number }

export async function login(basics?: Partial<CitizenBasics>): Promise<AuthSession> {
  const citizen = {
    ...MOCK_CITIZEN,
    ...basics,
    address: { ...MOCK_CITIZEN.address, ...basics?.address },
    completeness: basics ? 100 : MOCK_CITIZEN.completeness,
  }
  return request(() => ({ role: "citizen", citizen }), 250)
}

export async function demoLogin(): Promise<AuthSession> {
  return login()
}

