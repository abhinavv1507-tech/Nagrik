import React from "react";
import { ScrollView, Linking, Text, View } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react-native";
import { Action, Body, Label, Panel, Screen } from "@/components/ui";
import { getScheme, trackView } from "@/services/api/schemes";
import { useSession } from "@/store/session";
import { useEffect } from "react";
export default function SchemeDetail(){const {id}=useLocalSearchParams<{id:string}>();const {profile}=useSession();const q=useQuery({queryKey:["scheme",id],queryFn:()=>getScheme(id)});useEffect(()=>{if(profile&&id)void trackView(profile.id,id).catch(()=>{})},[id,profile?.id]);const s=q.data;return <Screen><ScrollView contentContainerStyle={{padding:20,gap:14}}><Action title="‹  Back to services" secondary onPress={()=>router.back()}/>{q.isPending?<Label>Loading scheme…</Label>:s?<><Label size={28}>{s.title}</Label><Body>{s.category} · {s.level} · {s.ministry}</Body><Panel style={{gap:10}}><Label>About this scheme</Label><Body>{s.description||s.shortDescription}</Body><Label>{s.benefitAmount||s.benefitType}</Label></Panel><Panel style={{gap:8}}><Label>Eligibility overview</Label>{(s.eligibilitySummary||[]).map((x,i)=><Body key={i}>• {x}</Body>)}</Panel><Panel style={{gap:8}}><Label>Documents to prepare</Label>{(s.documentsRequired||[]).map((x,i)=><Body key={i}>• {x}</Body>)}</Panel><Action title="Start application" onPress={()=>router.push(`/apply/${s.id}`)}/><Action title="Open official source" secondary onPress={()=>s.officialSourceUrl&&void Linking.openURL(s.officialSourceUrl)}/></>:<Text>Could not load scheme.</Text>}</ScrollView></Screen>}
