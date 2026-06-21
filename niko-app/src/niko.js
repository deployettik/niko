// Niko köprü sunucusuna konuşan istemci.

export async function checkHealth(bridgeUrl) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`${bridgeUrl}/health`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return false;
    const j = await res.json();
    return !!j.ok;
  } catch {
    clearTimeout(t);
    return false;
  }
}

/**
 * Niko'ya mesaj gönderir.
 * @returns {Promise<{reply:string, sessionId:string}>}
 */
export async function sendToNiko(bridgeUrl, message, sessionId) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 60000); // CLI yavaş olabilir
  try {
    const res = await fetch(`${bridgeUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, sessionId: sessionId || undefined }),
      signal: ctrl.signal,
    });
    clearTimeout(t);
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || `Sunucu hatası (${res.status})`);
    return { reply: j.reply, sessionId: j.sessionId };
  } catch (e) {
    clearTimeout(t);
    if (e.name === "AbortError") throw new Error("Niko yanıt vermedi (zaman aşımı).");
    throw e;
  }
}
