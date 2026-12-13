import * as SecureStore from "expo-secure-store";
const key = "vcc-citizen-session";
const apiKey = "vcc-backend-url";
export async function readApiUrl() {
  return SecureStore.getItemAsync(apiKey);
}
export async function saveApiUrl(value: string) {
  await SecureStore.setItemAsync(apiKey, value);
}
export async function readToken() {
  return SecureStore.getItemAsync(key);
}
export async function saveToken(value: string) {
  await SecureStore.setItemAsync(key, value);
}
export async function clearToken() {
  await SecureStore.deleteItemAsync(key);
}
