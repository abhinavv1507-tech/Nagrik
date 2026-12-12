import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import * as Network from "expo-network";
import { useTheme } from "@/constants/theme";
export function OfflineBanner(){const [offline,setOffline]=useState(false);const t=useTheme();useEffect(()=>{let mounted=true;Network.getNetworkStateAsync().then(s=>mounted&&setOffline(!s.isConnected));const sub=Network.addNetworkStateListener(s=>setOffline(!s.isConnected));return()=>{mounted=false;sub.remove()}},[]);if(!offline)return null;return <View accessibilityRole="alert" style={{padding:8,backgroundColor:t.accentSoft}}><Text style={{textAlign:"center",color:t.text,fontWeight:"600"}}>You’re offline · showing saved information where available</Text></View>}
