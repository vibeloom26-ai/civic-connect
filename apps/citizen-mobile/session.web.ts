const key = "vcc-citizen-session";
const apiKey = "vcc-backend-url";
export async function readApiUrl() {
  return localStorage.getItem(apiKey);
}
export async function saveApiUrl(value: string) {
  localStorage.setItem(apiKey, value);
}
export async function readToken() {
  return sessionStorage.getItem(key);
}
export async function saveToken(value: string) {
  sessionStorage.setItem(key, value);
}
export async function clearToken() {
  sessionStorage.removeItem(key);
}
