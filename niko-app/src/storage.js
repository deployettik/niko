// Basit kalıcı depolama — Niko'nun kullanıcıyı ve sohbeti hatırlaması için.
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEYS = {
  name: "niko.userName",
  sessionId: "niko.sessionId",
  bridgeUrl: "niko.bridgeUrl",
  voiceOn: "niko.voiceOn",
  onboarded: "niko.onboarded",
};

export async function getItem(key, fallback = null) {
  try {
    const v = await AsyncStorage.getItem(KEYS[key] || key);
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}

export async function setItem(key, value) {
  try {
    if (value == null) await AsyncStorage.removeItem(KEYS[key] || key);
    else await AsyncStorage.setItem(KEYS[key] || key, String(value));
  } catch {}
}

export async function clearAll() {
  try {
    await AsyncStorage.multiRemove(Object.values(KEYS));
  } catch {}
}

export { KEYS };
