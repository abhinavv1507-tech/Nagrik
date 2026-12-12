import { Tabs } from "expo-router";
import { Bot, LayoutGrid, Files, UserRound } from "lucide-react-native";
import { useTheme } from "@/constants/theme";
export default function TabLayout(){const t=useTheme();return <Tabs screenOptions={{headerShown:false,tabBarActiveTintColor:t.accent,tabBarInactiveTintColor:t.muted,tabBarStyle:{height:68,paddingTop:8,paddingBottom:8,backgroundColor:t.surface,borderTopColor:t.border},tabBarLabelStyle:{fontSize:10,fontWeight:"600"}}}><Tabs.Screen name="index" options={{title:"NAGRIK",tabBarIcon:({color,size})=><Bot color={color} size={size}/>}}/><Tabs.Screen name="services" options={{title:"Services",tabBarIcon:({color,size})=><LayoutGrid color={color} size={size}/>}}/><Tabs.Screen name="applications" options={{title:"Applications",tabBarIcon:({color,size})=><Files color={color} size={size}/>}}/><Tabs.Screen name="profile" options={{title:"Profile",tabBarIcon:({color,size})=><UserRound color={color} size={size}/>}}/></Tabs>}

