import React from "react";
import { ScrollView } from "react-native";
import { useLocalSearchParams } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useQuery } from "@tanstack/react-query";
import { Body, Label, Panel, Screen } from "@/components/ui";
import { useSession } from "@/store/session";
export default function ApplicationDetail(){const {id}=useLocalSearchParams<{id:string}>();const {profile}=useSession();const q=useQuery({queryKey:["application",id],queryFn:async()=>JSON.parse(await SecureStore.getItemAsync(`nagrik.applications.${profile?.id}`)||"[]").find((x:any)=>x.id===id)});return <Screen><ScrollView contentContainerStyle={{padding:20,gap:12}}><Label size={26}>{q.data?.schemeTitle||"Application"}</Label><Panel style={{gap:8}}><Body>Status</Body><Label>{q.data?.status||"Not found"}</Label><Body>Reference {q.data?.referenceNumber||"—"}</Body><Body>Last updated {q.data?.lastUpdated?new Date(q.data.lastUpdated).toLocaleString():"—"}</Body></Panel></ScrollView></Screen>}
