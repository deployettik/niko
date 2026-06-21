# Niko 🤖 — "Taşacak Bu Deniz" Yapay Zeka Arkadaşı

Dizideki Niko'ya birebir: sıcak, esprili, duygusal, hep yanında olan sesli yapay zeka arkadaşı.
Mobil uygulama (iOS + Android, Expo). Beyni: **Claude CLI** (yerel köprü üzerinden).

## Mimari

```
📱 Niko App (Expo)  ──HTTP──►  🖥️ niko-bridge (Node)  ──►  claude (CLI)
   - renkli orb                  - Niko kişiliği (system prompt)
   - sesli yanıt (TTS)           - hafıza (--session-id / --resume)
   - mikrofon (STT, dev build)
```

- **niko-bridge/** — Bilgisayarda çalışan köprü sunucu. Claude CLI'yı çağırır.
- **niko-app/** — Expo mobil uygulaması.

## Çalıştırma

### 1) Köprü sunucusunu başlat (bilgisayarda)
```bash
cd niko-bridge
npm start
```
Çıktıda yerel adresi görürsün. Bu makinenin IP'si: **192.168.1.167** → `http://192.168.1.167:4747`
(IP değişirse uygulamadaki "Niko köprü adresi" alanını güncelle.)

> Model varsayılan `sonnet` (hızlı). Daha derin sohbet için: `NIKO_MODEL=opus npm start`

### 2) Uygulamayı çalıştır (telefonda)
```bash
cd niko-app
npx expo start
```
- Telefona **Expo Go** kur, çıkan QR'ı okut.
- **Telefon ve bilgisayar AYNI Wi-Fi'da olmalı.**

Expo Go'da çalışan: renkli orb + yazılı sohbet + **Niko'nun sesli cevabı** + hafıza.

### 3) (İsteğe bağlı) Mikrofonla konuşmak için — development build
Sesle konuşma (STT) native modül ister, Expo Go'da çalışmaz. Aktif etmek için:
```bash
cd niko-app
npx expo run:android      # cihaz/emülatör bağlı olmalı
```
Bu derlemede mikrofon butonu çalışır; bas-konuş, Niko dinler ve sesli cevap verir.

## Özellikler
- 🎨 Dizideki gibi renkli, canlı animasyonlu **Niko orb'u** (boşta/dinliyor/düşünüyor/konuşuyor)
- 🗣️ **Niko sesli cevap verir** (Türkçe TTS)
- 🎙️ **Sesle konuşma** (dev build) — bas-konuş
- 💗 **Duygusal kişilik** — ruh haline göre ton değiştirir
- 🧠 **Hafıza** — adını ve konuşmayı hatırlar (oturum bazlı), "Yeni" ile sıfırlanır
- ⚙️ İsim ve köprü adresi kişiselleştirme

## Notlar
- Bu bir **deneme** projesi; yayınlanması için tasarlanmamıştır (köprü sunucu bilgisayarda çalışır).
- Niko kurgusal bir karakterdir; bu uygulama hayran/deneme amaçlıdır.
