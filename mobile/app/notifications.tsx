import React from "react";
import { ScrollView } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/services/api/client";
import { useSession } from "@/store/session";
import { Body, Label, Panel, Screen } from "@/components/ui";
export default function Notifications(){const {profile}=useSession();const q=useQuery({queryKey:["notifications",profile?.id],enabled:!!profile,queryFn:()=>api<any>(`/api/crawler/notifications?citizen_id=${encodeURIComponent(profile!.id)}&unread_only=false`)});const rows=q.data?.notifications||[];return <Screen><ScrollView contentContainerStyle={{padding:18,gap:12}}><Label size={26}>Notifications</Label>{rows.map((n:any,i:number)=><Panel key={n.id||i} style={{gap:6}}><Label>{n.title||n.message||"NAGRIK update"}</Label><Body>{n.body||n.description||"Scheme information update"}</Body></Panel>)}{!q.isPending&&!rows.length&&<Panel><Body>No notifications yet.</Body></Panel>}</ScrollView></Screen>}
