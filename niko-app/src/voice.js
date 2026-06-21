// Ses katmanı: TTS (Niko konuşur) + STT (kullanıcı konuşur).
//
// TTS  -> expo-speech: her yerde çalışır. En doğal Türkçe ses seçilir, emoji/işaret temizlenir.
// STT  -> expo-speech-recognition: native modül; "development build"de çalışır.

import * as Speech from "expo-speech";

// --- Ses çalma modülü (ElevenLabs mp3 için), güvenli yükle ---
let AudioMod = null;
try {
  AudioMod = require("expo-audio");
} catch (e) {
  AudioMod = null;
}

// --- STT modülünü güvenli yükle ---
let SR = null;
let _sttAvailable = false;
try {
  const mod = require("expo-speech-recognition");
  if (mod && mod.ExpoSpeechRecognitionModule) {
    SR = mod;
    _sttAvailable = true;
  }
} catch (e) {
  _sttAvailable = false;
}
export const sttAvailable = _sttAvailable;

// ---------------- En doğal Türkçe sesi seç ----------------

let _voiceId = undefined; // undefined: henüz seçilmedi, null: uygun yok
let _voicePromise = null;

async function pickVoice() {
  if (_voiceId !== undefined) return _voiceId;
  if (_voicePromise) return _voicePromise;
  _voicePromise = (async () => {
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      const tr = (voices || []).filter(
        (v) => v.language && v.language.toLowerCase().startsWith("tr")
      );
      if (tr.length === 0) {
        _voiceId = null;
        return null;
      }
      const score = (v) => {
        let s = 0;
        const id = (v.identifier || "").toLowerCase();
        const name = (v.name || "").toLowerCase();
        // Enhanced/yüksek kalite
        if (v.quality === Speech.VoiceQuality?.Enhanced) s += 5;
        // Çevrimiçi/nöral sesler daha doğal (Google: "network")
        if (id.includes("network")) s += 4;
        if (id.includes("neural") || name.includes("neural")) s += 4;
        // Google/Apple premium ipuçları
        if (id.includes("google") || name.includes("yelda") || name.includes("filiz")) s += 1;
        // Düşük kaliteli "compact"/"local" sesleri geri plana at
        if (id.includes("compact")) s -= 2;
        return s;
      };
      tr.sort((a, b) => score(b) - score(a));
      _voiceId = tr[0].identifier;
      return _voiceId;
    } catch {
      _voiceId = null;
      return null;
    }
  })();
  return _voicePromise;
}

// ---------------- Metni seslendirmeye hazırla (emoji/işaret temizle) ----------------

export function cleanForSpeech(text) {
  if (!text) return "";
  let t = String(text);
  // Emoji ve sembolleri kaldır
  t = t.replace(
    /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{1F1E6}-\u{1F1FF}\u{200D}\u{2022}\u{25AA}\u{25CF}\u{2728}]/gu,
    ""
  );
  // Markdown işaretlerini temizle
  t = t.replace(/[*_`#>~]/g, "");
  // Satır başı madde işaretleri / tireler
  t = t.replace(/^\s*[-•]\s*/gm, "");
  // Satır sonlarını cümle akışına çevir
  t = t.replace(/\s*\n+\s*/g, ". ");
  // Çoklu boşluk/nokta düzelt
  t = t.replace(/\.{2,}/g, ".").replace(/\s{2,}/g, " ").trim();
  return t;
}

// ---------------- TTS (Niko'nun sesi) ----------------

// Köprü hangi sesi sağlıyor: "elevenlabs" (insansı) | "device" (cihaz sesi)
let _ttsProvider = "device";
export function setTtsProvider(p) {
  _ttsProvider = p === "elevenlabs" ? "elevenlabs" : "device";
}
export function getTtsProvider() {
  return _ttsProvider;
}

let _audioModeSet = false;
async function ensureAudioMode() {
  if (_audioModeSet || !AudioMod?.setAudioModeAsync) return;
  try {
    await AudioMod.setAudioModeAsync({ playsInSilentMode: true });
    _audioModeSet = true;
  } catch {}
}

let _player = null;
let _watchdog = null;
function destroyPlayer() {
  if (_watchdog) {
    clearTimeout(_watchdog);
    _watchdog = null;
  }
  if (_player) {
    try {
      _player.remove();
    } catch {}
    _player = null;
  }
}

function deviceSpeak(clean, { onStart, onDone } = {}) {
  pickVoice().then((voice) => {
    const opts = {
      language: "tr-TR",
      rate: 0.96,
      pitch: 1.0,
      onStart: () => onStart && onStart(),
      onDone: () => onDone && onDone(),
      onStopped: () => onDone && onDone(),
      onError: () => onDone && onDone(),
    };
    if (voice) opts.voice = voice;
    try {
      Speech.stop();
    } catch {}
    Speech.speak(clean, opts);
  });
}

/**
 * Niko'yu seslendirir. ElevenLabs varsa köprüden mp3 çalar (insansı),
 * yoksa veya hata olursa cihaz sesine düşer.
 */
export async function speak(text, { bridgeUrl, onStart, onDone } = {}) {
  const clean = cleanForSpeech(text);
  if (!clean) {
    onDone && onDone();
    return;
  }
  stopSpeaking();

  if (_ttsProvider === "elevenlabs" && bridgeUrl && AudioMod?.createAudioPlayer) {
    try {
      await ensureAudioMode();
      const uri = `${bridgeUrl}/tts?text=${encodeURIComponent(clean)}`;
      const player = AudioMod.createAudioPlayer(uri);
      _player = player;

      let started = false;
      let finished = false;
      const finishOnce = () => {
        if (finished) return;
        finished = true;
        destroyPlayer();
        onDone && onDone();
      };

      // ElevenLabs hata verir/çalmazsa: 9 sn içinde başlamazsa cihaz sesine düş
      _watchdog = setTimeout(() => {
        if (!started && !finished) {
          finished = true;
          destroyPlayer();
          deviceSpeak(clean, { onStart, onDone });
        }
      }, 9000);

      player.addListener("playbackStatusUpdate", (s) => {
        if (!started && (s.playing || (s.currentTime || 0) > 0)) {
          started = true;
          if (_watchdog) {
            clearTimeout(_watchdog);
            _watchdog = null;
          }
          onStart && onStart();
        }
        if (s.didJustFinish) finishOnce();
      });

      player.play();
      return;
    } catch (e) {
      destroyPlayer();
      // ElevenLabs başarısız -> cihaz sesi
    }
  }

  deviceSpeak(clean, { onStart, onDone });
}

export function stopSpeaking() {
  destroyPlayer();
  try {
    Speech.stop();
  } catch {}
}

// ---------------- STT (kullanıcının sesi) ----------------

export async function requestSttPermission() {
  if (!_sttAvailable) return false;
  try {
    const res = await SR.ExpoSpeechRecognitionModule.requestPermissionsAsync();
    return !!res?.granted;
  } catch {
    return false;
  }
}

/**
 * Dinlemeye başla. Geri çağrılar: onResult(text, isFinal), onEnd(), onError(msg)
 * Dönen fonksiyon dinleyicileri temizler.
 */
export function startListening({ onResult, onEnd, onError } = {}) {
  if (!_sttAvailable) {
    onError && onError("STT bu derlemede yok (development build gerekir).");
    return () => {};
  }
  const M = SR.ExpoSpeechRecognitionModule;
  const subs = [];
  subs.push(
    M.addListener("result", (e) => {
      const r = e?.results?.[0];
      if (r) onResult && onResult(r.transcript, !!e.isFinal);
    })
  );
  subs.push(M.addListener("end", () => onEnd && onEnd()));
  subs.push(M.addListener("error", (e) => onError && onError(e?.error || e?.message || "hata")));

  try {
    M.start({
      lang: "tr-TR",
      interimResults: true,
      continuous: true, // bas-konuş: parmağı çekene kadar dinle
      requiresOnDeviceRecognition: false,
    });
  } catch (e) {
    onError && onError(e?.message || "Başlatılamadı");
  }

  return () => {
    subs.forEach((s) => {
      try {
        s.remove();
      } catch {}
    });
  };
}

export function stopListening() {
  if (!_sttAvailable) return;
  try {
    SR.ExpoSpeechRecognitionModule.stop();
  } catch {}
}
