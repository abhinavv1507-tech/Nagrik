import * as SecureStore from "expo-secure-store";
import type { Profile } from "@/store/session";

const stopWords = new Set(["about","am","an","and","are","can","could","find","for","from","government","help","how","i","in","is","it","me","my","of","please","qualify","scheme","schemes","should","support","the","to","want","what","which","with","you","your","income","annual","family","household","state","category","age","year","years","old"]);
export async function rememberIntent(message: string, profile: Profile) {
  if (!/scheme|yojana|eligible|benefit|scholarship|support|assistance|subsid|pension|loan|grant|apply|find|recommend|student|farmer|housing|health|college|education|kisan/i.test(message)) return;
  let text = message.toLowerCase();
  for (const value of [profile.name, profile.email, profile.state, profile.category, profile.dob, profile.income ?? ""]) {
    if (value) text = text.replaceAll(value.toLowerCase(), " ");
  }
  const words = [...new Set(text.normalize("NFKC").replace(/₹?\s*[\d,]+(?:\.\d+)?/g, " ").match(/[a-z\u0900-\u097f]{3,}/gi) ?? [])]
    .map(word => word.toLowerCase()).filter(word => !stopWords.has(word)).slice(0, 10);
  if (words.length) await SecureStore.setItemAsync(`nagrik.intent.${profile.id}`, words.join(" "));
}
