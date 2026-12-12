import React from "react";
import { ScrollView } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { Action, Body, Label, Panel, Screen } from "@/components/ui";
export default function Vault(){const [name,setName]=React.useState("");async function pick(){const result=await DocumentPicker.getDocumentAsync({copyToCacheDirectory:true});if(!result.canceled)setName(result.assets[0].name)}return <Screen><ScrollView contentContainerStyle={{padding:18,gap:12}}><Label size={26}>Document Vault</Label><Body>Choose a document stored on this device.</Body><Panel style={{gap:10}}>{name?<Label>{name}</Label>:<Body>No document selected yet.</Body>}<Action title="Choose document" onPress={()=>void pick()}/></Panel><Body>Vault sync and DigiLocker linking are not available in the current backend.</Body></ScrollView></Screen>}
