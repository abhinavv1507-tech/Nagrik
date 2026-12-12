import React from "react";
import { View } from "react-native";
import { useTheme } from "@/constants/theme";
export function SkeletonRows(){const t=useTheme();return <View style={{gap:12,padding:16}}>{[0,1,2].map(i=><View key={i} style={{height:146,borderRadius:18,borderWidth:1,borderColor:t.border,backgroundColor:t.surface,padding:16,justifyContent:"space-between"}}><View style={{height:15,width:"72%",borderRadius:8,backgroundColor:t.surface2}}/><View style={{height:12,width:"88%",borderRadius:8,backgroundColor:t.surface2}}/><View style={{height:12,width:"52%",borderRadius:8,backgroundColor:t.surface2}}/></View>)}</View>}
