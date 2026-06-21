import React, { useEffect, useState } from "react";
import { View, ActivityIndicator, StatusBar } from "react-native";
import OnboardingScreen from "./src/screens/OnboardingScreen";
import NikoScreen from "./src/screens/NikoScreen";
import { getItem } from "./src/storage";
import { DEFAULT_BRIDGE_URL } from "./src/config";
import { colors } from "./src/theme";

export default function App() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(null); // {name, bridgeUrl} | null

  useEffect(() => {
    (async () => {
      const onboarded = await getItem("onboarded");
      if (onboarded === "1") {
        const name = (await getItem("name")) || "";
        const bridgeUrl = (await getItem("bridgeUrl")) || DEFAULT_BRIDGE_URL;
        setSession({ name, bridgeUrl });
      }
      setReady(true);
    })();
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={colors.niko1} size="large" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      {session ? (
        <NikoScreen
          name={session.name}
          bridgeUrl={session.bridgeUrl}
          onSettings={() => setSession(null)}
        />
      ) : (
        <OnboardingScreen onDone={(s) => setSession(s)} />
      )}
    </View>
  );
}
