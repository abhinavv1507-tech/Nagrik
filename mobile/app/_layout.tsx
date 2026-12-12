import React, { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StatusBar } from "expo-status-bar";
import { SessionProvider, useSession } from "@/store/session";
import { setUnauthorizedHandler } from "@/services/api/client";
import { useTheme } from "@/constants/theme";
import { OfflineBanner } from "@/components/offline-banner";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 5 * 60_000, retry: 1 }, mutations: { retry: 0 } } });
function Guard(){const {profile,loading,signOut}=useSession();const router=useRouter();const segments=useSegments();useEffect(()=>{setUnauthorizedHandler(()=>{void signOut();queryClient.clear();router.replace("/login")})},[signOut,router]);useEffect(()=>{if(loading)return;const inAuth=segments[0]==="login";if(!profile&&!inAuth)router.replace("/login");else if(profile&&inAuth)router.replace("/(tabs)")},[loading,profile,segments,router]);return null}
function Root(){const t=useTheme();return <><StatusBar style={t.bg==="#171613"?"light":"dark"}/><OfflineBanner/><Guard/><Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:t.bg}}}><Stack.Screen name="login"/><Stack.Screen name="(tabs)"/><Stack.Screen name="scheme/[id]"/><Stack.Screen name="compare"/><Stack.Screen name="apply/[id]"/><Stack.Screen name="application/[id]"/><Stack.Screen name="notifications"/></Stack></>}
export default function RootLayout(){return <QueryClientProvider client={queryClient}><SessionProvider><Root/></SessionProvider></QueryClientProvider>}
