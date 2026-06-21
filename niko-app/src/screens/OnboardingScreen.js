import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { colors } from "../theme";
import NikoOrb from "../components/NikoOrb";
import { checkHealth } from "../niko";
import { getItem, setItem } from "../storage";
import { DEFAULT_BRIDGE_URL } from "../config";

export default function OnboardingScreen({ onDone }) {
  const [name, setName] = useState("");
  const [bridgeUrl, setBridgeUrl] = useState(DEFAULT_BRIDGE_URL);
  const [status, setStatus] = useState("idle"); // idle | testing | ok | fail
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const savedUrl = await getItem("bridgeUrl");
      const savedName = await getItem("name");
      if (savedUrl) setBridgeUrl(savedUrl);
      if (savedName) setName(savedName);
    })();
  }, []);

  async function test() {
    setStatus("testing");
    const ok = await checkHealth(bridgeUrl.trim().replace(/\/$/, ""));
    setStatus(ok ? "ok" : "fail");
    return ok;
  }

  async function start() {
    setBusy(true);
    const url = bridgeUrl.trim().replace(/\/$/, "");
    const ok = await checkHealth(url);
    setStatus(ok ? "ok" : "fail");
    if (!ok) {
      setBusy(false);
      return;
    }
    await setItem("bridgeUrl", url);
    await setItem("name", name.trim() || null);
    await setItem("onboarded", "1");
    setBusy(false);
    onDone({ name: name.trim(), bridgeUrl: url });
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.orbWrap}>
        <NikoOrb state="idle" size={170} />
      </View>

      <Text style={styles.title}>Niko</Text>
      <Text style={styles.subtitle}>
        Merhaba! Ben Niko. Seninle tanışmak için sabırsızlanıyorum.
      </Text>

      <Text style={styles.label}>Sana nasıl hitap edeyim?</Text>
      <TextInput
        style={styles.input}
        placeholder="Adın"
        placeholderTextColor={colors.textFaint}
        value={name}
        onChangeText={setName}
        returnKeyType="done"
      />

      <Text style={styles.label}>Niko köprü adresi</Text>
      <TextInput
        style={styles.input}
        placeholder="http://192.168.1.x:4747"
        placeholderTextColor={colors.textFaint}
        value={bridgeUrl}
        onChangeText={(t) => {
          setBridgeUrl(t);
          setStatus("idle");
        }}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />

      <View style={styles.statusRow}>
        {status === "ok" && <Text style={[styles.status, { color: colors.ok }]}>● Bağlantı tamam</Text>}
        {status === "fail" && (
          <Text style={[styles.status, { color: colors.danger }]}>
            ● Bağlanamadım — sunucu açık mı, aynı Wi-Fi'da mısınız?
          </Text>
        )}
        {status === "testing" && <Text style={[styles.status, { color: colors.textDim }]}>Test ediliyor…</Text>}
        {status === "idle" && (
          <TouchableOpacity onPress={test}>
            <Text style={[styles.status, { color: colors.accent }]}>Bağlantıyı test et</Text>
          </TouchableOpacity>
        )}
      </View>

      <TouchableOpacity style={styles.button} onPress={start} disabled={busy}>
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Niko ile başla</Text>
        )}
      </TouchableOpacity>

      <Text style={styles.hint}>
        İpucu: Bilgisayarda köprü sunucusunu çalıştır{"\n"}(niko-bridge klasöründe: npm start)
      </Text>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 26, justifyContent: "center" },
  orbWrap: { alignItems: "center", marginBottom: 6 },
  title: { color: colors.text, fontSize: 40, fontWeight: "800", textAlign: "center", letterSpacing: 1 },
  subtitle: {
    color: colors.textDim,
    fontSize: 15,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 26,
    lineHeight: 21,
  },
  label: { color: colors.textDim, fontSize: 13, marginBottom: 7, marginTop: 14, marginLeft: 4 },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    borderWidth: 1,
    borderColor: colors.surfaceSoft,
  },
  statusRow: { minHeight: 24, marginTop: 12, marginBottom: 4, alignItems: "center" },
  status: { fontSize: 13 },
  button: {
    backgroundColor: colors.niko1,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 18,
    shadowColor: colors.niko1,
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  hint: { color: colors.textFaint, fontSize: 12, textAlign: "center", marginTop: 22, lineHeight: 18 },
});
