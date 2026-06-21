// Niko Köprü Sunucusu
// Mobil uygulama (Expo) ile Claude CLI arasında köprü kurar.
// Telefonda terminal yok; bu sunucu bilgisayarda çalışır, claude -p çağırır.
//
// Çalıştırma:  node server.js
// Endpoint:    POST /chat  { sessionId?, message }  ->  { reply, sessionId }

const http = require("http");
const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { NIKO_SYSTEM_PROMPT } = require("./niko-prompt");

const PORT = process.env.PORT || 4747;
const MODEL = process.env.NIKO_MODEL || "sonnet"; // hız için sonnet; istersen "opus"

// ---- ElevenLabs ses ayarları ----
// Anahtar/ses: önce ortam değişkeni, sonra niko-bridge/secrets.json dosyası.
function loadSecrets() {
  let fileCfg = {};
  try {
    const p = path.join(__dirname, "secrets.json");
    if (fs.existsSync(p)) fileCfg = JSON.parse(fs.readFileSync(p, "utf8"));
  } catch (e) {
    console.warn("[Niko] secrets.json okunamadı:", e.message);
  }
  return {
    apiKey: process.env.ELEVENLABS_API_KEY || fileCfg.apiKey || "",
    voiceId: process.env.ELEVENLABS_VOICE_ID || fileCfg.voiceId || "",
    modelId: process.env.ELEVENLABS_MODEL || fileCfg.modelId || "eleven_multilingual_v2",
  };
}
const ELEVEN = loadSecrets();
const TTS_ON = !!(ELEVEN.apiKey && ELEVEN.voiceId);

// Claude CLI'yı bul. Native claude.exe'yi DOĞRUDAN (shell olmadan) çağırırız;
// böylece çok satırlı --system-prompt argümanı bozulmaz (Windows shell escaping sorunu).
function resolveClaude() {
  if (process.env.CLAUDE_BIN) {
    return { bin: process.env.CLAUDE_BIN, useShell: false };
  }
  const candidates = [];
  if (process.platform === "win32" && process.env.APPDATA) {
    candidates.push(
      path.join(
        process.env.APPDATA,
        "npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe"
      )
    );
  }
  // Unix/mac: global npm bin'inde gerçek dosya
  for (const c of candidates) {
    if (fs.existsSync(c)) return { bin: c, useShell: false };
  }
  // Son çare: PATH'teki "claude" (Windows'ta .cmd shim → shell gerekir)
  return { bin: "claude", useShell: process.platform === "win32" };
}

const CLAUDE = resolveClaude();

/**
 * Claude CLI'yı print modunda tek seferlik çağırır.
 * create=true  -> --session-id ile YENİ oturum açar
 * create=false -> --resume ile var olan oturuma devam eder (hafıza)
 */
function runClaude(message, sessionId, create) {
  return new Promise((resolve, reject) => {
    const args = [
      "-p",
      message,
      "--model", MODEL,
      "--output-format", "json",
      "--system-prompt", NIKO_SYSTEM_PROMPT,
      // Niko sohbet eder; dosya/araç kullanmasına gerek yok (virgülle ayrılmış).
      "--disallowedTools", "Bash,Edit,Write,Read,Glob,Grep,WebSearch,WebFetch",
    ];

    if (create) {
      args.push("--session-id", sessionId);
    } else {
      args.push("--resume", sessionId);
    }

    const child = spawn(CLAUDE.bin, args, {
      shell: CLAUDE.useShell,
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));

    child.on("error", (err) => reject(err));

    child.on("close", (code) => {
      if (code !== 0) {
        return reject(new Error(`claude çıkış kodu ${code}: ${stderr || stdout}`));
      }
      try {
        const json = JSON.parse(stdout);
        const reply = (json.result || "").trim();
        const newSessionId = json.session_id || sessionId;
        resolve({ reply, sessionId: newSessionId });
      } catch (e) {
        reject(new Error(`Cevap çözümlenemedi: ${e.message}\n${stdout}`));
      }
    });
  });
}

/**
 * Niko'ya sorar. Telefon sessionId gönderdiyse resume (hafıza),
 * göndermediyse yeni oturum. Resume başarısızsa otomatik yeni oturuma düşer.
 */
async function askNiko(message, sessionId) {
  // Telefon bir sessionId verdiyse: var olan oturuma devam et (resume)
  if (sessionId) {
    try {
      return await runClaude(message, sessionId, false);
    } catch (e) {
      // Oturum bulunamadı/bozuldu -> temiz yeni oturum başlat
      if (/no conversation|not found|resume|no such|does not exist/i.test(e.message)) {
        console.warn(`[Niko] resume başarısız (${e.message.slice(0, 60)}…) -> yeni oturum`);
        return await runClaude(message, crypto.randomUUID(), true);
      }
      throw e;
    }
  }
  // sessionId yok: yeni oturum oluştur
  return await runClaude(message, crypto.randomUUID(), true);
}

// ElevenLabs ile metni doğal sese çevirir, mp3 (Buffer) döndürür.
async function elevenLabsTTS(text, voiceId) {
  const vid = voiceId || ELEVEN.voiceId;
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_128`;
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": ELEVEN.apiKey,
      "Content-Type": "application/json",
      accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: ELEVEN.modelId,
      voice_settings: {
        stability: 0.45,
        similarity_boost: 0.8,
        style: 0.35,
        use_speaker_boost: true,
      },
    }),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new Error(`ElevenLabs ${r.status}: ${t.slice(0, 200)}`);
  }
  const ab = await r.arrayBuffer();
  return Buffer.from(ab);
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return sendJson(res, 204, {});
  }

  // Sağlık kontrolü — uygulamanın bağlantıyı test etmesi için
  if (req.method === "GET" && req.url === "/health") {
    return sendJson(res, 200, {
      ok: true,
      name: "Niko",
      model: MODEL,
      ttsProvider: TTS_ON ? "elevenlabs" : "device",
    });
  }

  // Metni sese çevir (ElevenLabs). GET /tts?text=...  -> audio/mpeg
  if (req.method === "GET" && req.url.startsWith("/tts")) {
    (async () => {
      try {
        if (!TTS_ON) return sendJson(res, 503, { error: "ElevenLabs ayarlı değil." });
        const u = new URL(req.url, "http://localhost");
        const text = (u.searchParams.get("text") || "").trim();
        const voice = u.searchParams.get("v") || "";
        if (!text) return sendJson(res, 400, { error: "text gerekli" });
        const audio = await elevenLabsTTS(text, voice);
        res.writeHead(200, {
          "Content-Type": "audio/mpeg",
          "Content-Length": audio.length,
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store",
        });
        res.end(audio);
      } catch (err) {
        console.error("[Niko] TTS HATA:", err.message);
        sendJson(res, 502, { error: err.message });
      }
    })();
    return;
  }

  if (req.method === "POST" && req.url === "/chat") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1e6) req.destroy(); // 1MB sınırı
    });
    req.on("end", async () => {
      try {
        const { message, sessionId } = JSON.parse(body || "{}");
        if (!message || !message.trim()) {
          return sendJson(res, 400, { error: "Mesaj boş olamaz." });
        }
        console.log(`[Niko] (${(sessionId || "yeni").slice(0, 8)}) <- ${message}`);
        const result = await askNiko(message.trim(), sessionId);
        console.log(`[Niko] (${result.sessionId.slice(0, 8)}) -> ${result.reply}`);
        return sendJson(res, 200, result);
      } catch (err) {
        console.error("[Niko] HATA:", err.message);
        return sendJson(res, 500, { error: err.message });
      }
    });
    return;
  }

  sendJson(res, 404, { error: "Bulunamadı" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`\n  🤖 Niko köprüsü çalışıyor`);
  console.log(`  Model:  ${MODEL}`);
  console.log(`  Ses:    ${TTS_ON ? "ElevenLabs (" + ELEVEN.voiceId + ")" : "cihaz sesi (ElevenLabs ayarlı değil)"}`);
  console.log(`  Yerel:  http://localhost:${PORT}`);
  console.log(`  Ağdan:  http://<bilgisayar-IP>:${PORT}  (telefon aynı Wi-Fi'da)\n`);
});
