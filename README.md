# CuePartner

A dark-mode, offline-first Progressive Web App (PWA) for solo acting self-tapes and line rehearsal, built with React, TypeScript, Vite, Tailwind CSS, IndexedDB (`idb`), and client-side PDF extraction (`pdfjs-dist`).

## Features

- **Script Importer & Editor:** Paste raw text or upload `.txt`, `.fountain`, or `.pdf` casting sides with automatic screenplay/stage parsing, character normalization, and bilingual demo scenes (*De Overdracht* & *Exit Interview*).
- **Reader Audio Engine:** ElevenLabs API integration (with EN + NL Audio Tag pre-processor & per-line regeneration), self-recorded reader audio (`MediaRecorder`), and zero-setup offline Web Speech API fallback.
- **Hands-Free Cue Advancement:** Voice/Silence Detection (VAD) with room-noise calibration and feedback guard, Bluetooth clicker/manual mode, and auto-timed WPM pacing.
- **Rehearsal & Self-Tape Modes:** Off-book masking (`Full`, `First Letters`, `Blurred`, `Hidden`), `"Line!"` prompt, loop ranges, Eyeline Mode (top 35%), pre-roll countdown (`0s / 3s / 5s`), and Take Tracker.
- **100% Client-Side & Private:** Scripts, cached MP3s, and recordings live locally in IndexedDB. Your ElevenLabs API key is stored only in `localStorage` and never committed or exported.

## Install & Deploy

- **Live URL:** https://chriskp.github.io/CuePartner/

### Enable GitHub Pages (First Time)

1. Push to `main` (automated workflow lives at `.github/workflows/deploy.yml`).
2. In your repository on GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Wait for the **Deploy CuePartner to GitHub Pages** workflow in the **Actions** tab to finish green.

### Install on Android / Tablet (OnePlus Pad 3)

1. Open `https://chriskp.github.io/CuePartner/` in **Chrome** or **Brave**.
2. Tap the browser menu (`⋮`) and select **Install app** (or **Add to Home screen**).
3. Launch **CuePartner** from your home screen so it opens standalone and caches the app shell.

### Verify Offline IndexedDB Playback

1. Open one of the pre-seeded demo scripts (or import a scene) and optionally record reader lines or pre-generate ElevenLabs audio.
2. Enable **Airplane mode** (or turn off Wi-Fi/data).
3. Force-close and reopen **CuePartner** from your home screen.
4. Confirm scripts load immediately from IndexedDB and cached/recorded reader audio (or Web Speech fallback) plays without network access.

## Local Development

```bash
npm install
npm run dev
npm run build
```
