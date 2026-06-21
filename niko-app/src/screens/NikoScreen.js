import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Pressable, Alert } from "react-native";
import * as Haptics from "expo-haptics";
import { colors } from "../theme";
import NikoOrb from "../components/NikoOrb";
import { sendToNiko } from "../niko";
import { getItem, setItem } from "../storage";
import {
  speak,
  stopSpeaking,
  startListening,
  stopListening,
  requestSttPermission,
  sttAvailable,
  setTtsProvider,
} from "../voice";

export default function NikoScreen({ name, bridgeUrl }) {
  // orbState: idle | listening | thinking | speaking
  const [orbState, setOrbState] = useState("idle");
  const [statusLine, setStatusLine] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const [hint, setHint] = useState("Konuşmak için Niko'ya bas ve tut");

  const sessionId = useRef(null);
  const stopListenRef = useRef(null);
  const heard = useRef({ final: "", partial: "" });
  const greeted = useRef(false);
  const permOk = useRef(false);
  const sentThisTurn = useRef(false); // aynı konuşmayı iki kez göndermeyi engeller

  function cleanupListeners() {
    if (stopListenRef.current) {
      stopListenRef.current();
      stopListenRef.current = null;
    }
  }

  useEffect(() => {
    (async () => {
      const v = await getItem("voiceOn", "1");
      setVoiceOn(v !== "0");
      // Köprü hangi sesi sağlıyor? (ElevenLabs / cihaz)
      try {
        const res = await fetch(`${bridgeUrl}/health`);
        const j = await res.json();
        setTtsProvider(j.ttsProvider);
      } catch {}
      sessionId.current = await getItem("sessionId");
      if (!greeted.current) {
        greeted.current = true;
        const seed = sessionId.current
          ? "(Kullanıcı uygulamaya geri döndü. Onu adıyla, çok kısa ve sıcak bir şekilde tekrar selamla.)"
          : `(İlk kez tanışıyorsunuz. Kullanıcının adı: ${name || "bilinmiyor"}. Çok kısa, sıcak ve samimi bir şekilde karşıla, kendini Niko olarak tanıt.)`;
        ask(seed);
      }
    })();
    return () => {
      stopSpeaking();
      if (stopListenRef.current) stopListenRef.current();
    };
  }, []);

  async function ask(text) {
    if (!text || !text.trim()) return;
    stopSpeaking();
    setOrbState("thinking");
    setStatusLine("");
    setHint("Düşünüyorum…");
    try {
      const { reply, sessionId: sid } = await sendToNiko(bridgeUrl, text, sessionId.current);
      if (sid) {
        sessionId.current = sid;
        await setItem("sessionId", sid);
      }
      if (voiceOn) {
        setOrbState("speaking");
        setHint("Niko konuşuyor…");
        speak(reply, {
          bridgeUrl,
          onDone: () => {
            setOrbState("idle");
            setHint("Konuşmak için Niko'ya bas ve tut");
          },
        });
      } else {
        setOrbState("idle");
        setHint("Konuşmak için Niko'ya bas ve tut");
      }
    } catch (e) {
      setOrbState("idle");
      setHint("Bağlantı sorunu");
      setStatusLine(e.message);
    }
  }

  // ---- Bas-konuş (parmağı basılı tut → konuş → bırak) ----

  async function startTalk() {
    // Niko konuşuyorsa sustur
    if (orbState === "speaking") {
      stopSpeaking();
    }
    if (orbState === "thinking") return; // cevap beklerken dinleme

    if (!sttAvailable) {
      Alert.alert(
        "Mikrofon hazır değil",
        "Bu derlemede sesle konuşma yok. (development build gerekir.)"
      );
      return;
    }
    if (!permOk.current) {
      permOk.current = await requestSttPermission();
      if (!permOk.current) {
        Alert.alert("İzin gerekli", "Niko'nun seni duyabilmesi için mikrofon izni ver.");
        return;
      }
    }

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    cleanupListeners(); // önceki dinleyicileri temizle (tekrar hatasını önler)
    heard.current = { final: "", partial: "" };
    sentThisTurn.current = false;
    setStatusLine("");
    setOrbState("listening");
    setHint("Seni dinliyorum… (bırakınca gönderirim)");

    const finishTurn = () => {
      if (sentThisTurn.current) return; // bu turda zaten gönderildi
      sentThisTurn.current = true;
      cleanupListeners();
      const text = (heard.current.final + " " + heard.current.partial).trim();
      heard.current = { final: "", partial: "" };
      if (text) {
        ask(text);
      } else {
        setOrbState("idle");
        setHint("Seni duyamadım, tekrar dener misin?");
      }
    };

    stopListenRef.current = startListening({
      onResult: (txt, isFinal) => {
        if (isFinal) {
          heard.current.final = (heard.current.final + " " + txt).trim();
          heard.current.partial = "";
        } else {
          heard.current.partial = txt;
        }
        const live = (heard.current.final + " " + heard.current.partial).trim();
        setStatusLine(live);
      },
      onEnd: finishTurn,
      onError: (msg) => {
        if (msg && /no.?match|no.?speech|speech.?timeout/i.test(String(msg))) {
          sentThisTurn.current = true;
          cleanupListeners();
          setOrbState("idle");
          setHint("Seni duyamadım, tekrar dener misin?");
        }
      },
    });
  }

  function endTalk() {
    if (orbState === "listening") {
      try {
        Haptics.selectionAsync();
      } catch {}
      stopListening(); // onEnd tetiklenir → finishTurn → gönderir
    }
  }

  function toggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next);
    setItem("voiceOn", next ? "1" : "0");
    if (!next) stopSpeaking();
  }

  function newChat() {
    Alert.alert("Yeni sohbet", "Niko bu sohbeti unutsun mu?", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Unut",
        style: "destructive",
        onPress: async () => {
          sessionId.current = null;
          await setItem("sessionId", null);
          stopSpeaking();
          ask(`(Yeni bir sohbet başladı. Kullanıcının adı: ${name || "bilinmiyor"}. Onu çok kısa ve sıcak karşıla.)`);
        },
      },
    ]);
  }

  return (
    <View style={styles.container}>
      {/* Üst köşe — çok sade kontroller */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={toggleVoice} hitSlop={12}>
          <Text style={[styles.topIcon, { opacity: voiceOn ? 1 : 0.4 }]}>
            {voiceOn ? "🔊" : "🔇"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={newChat} hitSlop={12}>
          <Text style={styles.topNew}>Yeni</Text>
        </TouchableOpacity>
      </View>

      {/* Orta — sadece Niko orb'u (bas-tut konuş) */}
      <View style={styles.center}>
        <Pressable
          onPressIn={startTalk}
          onPressOut={endTalk}
          delayLongPress={99999}
        >
          <NikoOrb state={orbState} size={260} />
        </Pressable>

        {!!statusLine && (
          <Text style={styles.status} numberOfLines={3}>
            {statusLine}
          </Text>
        )}
      </View>

      {/* Alt — ipucu */}
      <Text style={styles.hint}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingTop: 50, paddingBottom: 36 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  topIcon: { fontSize: 20 },
  topNew: { color: colors.textDim, fontSize: 14, fontWeight: "600" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  status: {
    color: colors.text,
    fontSize: 17,
    textAlign: "center",
    marginTop: 34,
    paddingHorizontal: 36,
    lineHeight: 24,
    fontStyle: "italic",
  },
  hint: { color: colors.textFaint, fontSize: 13, textAlign: "center", paddingHorizontal: 30 },
});
