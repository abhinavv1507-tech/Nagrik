import React, { createContext, useContext, useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";

export type Profile = { id: string; name: string; email: string; dob: string; gender: string; category: string; income?: string; occupation?: string; state: string; familySize?: string };
type SessionContextValue = { profile: Profile | null; loading: boolean; signIn: (profile: Profile) => Promise<void>; signOut: () => Promise<void> };
const Context = createContext<SessionContextValue | null>(null);
const sample: Profile = { id: "cz-mobile-demo", name: "Ravish Kansal", email: "ravish.kansal@example.com", dob: "1992-04-18", gender: "male", category: "General", income: "380000", occupation: "Software Engineer", state: "Delhi", familySize: "4" };
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null); const [loading, setLoading] = useState(true);
  useEffect(() => { SecureStore.getItemAsync("nagrik.profile").then((raw) => { if (raw) setProfile(JSON.parse(raw)); }).finally(() => setLoading(false)); }, []);
  async function signIn(next: Profile) { await SecureStore.setItemAsync("nagrik.profile", JSON.stringify(next)); setProfile(next); }
  async function signOut() { await SecureStore.deleteItemAsync("nagrik.profile"); await SecureStore.deleteItemAsync("nagrik.access-token"); setProfile(null); }
  return <Context.Provider value={{ profile, loading, signIn, signOut }}>{children}</Context.Provider>;
}
export function useSession() { const value = useContext(Context); if (!value) throw new Error("useSession must be inside SessionProvider"); return value; }
export { sample as demoProfile };
