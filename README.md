# LiveTalk — free real-time voice interpreter & live captions

A free alternative to paid interpreter apps and Otter.ai-style live transcription.
No account and no API key are needed.

## Run
Double-click **`start.bat`**. It opens `http://localhost:8765` in your browser. Use **Chrome or Edge**.
(Any static web server works. You can also host it free on GitHub Pages or Netlify and open it on your phone.)

## Modes
**🗣 Conversation (face-to-face interpreter)**
- Two people each get a side and pick a language (for example Tamil ⇄ English).
- Tap your mic and speak. A live preview of the translation appears on the other person's side while you talk.
- When you stop, the translation is **spoken aloud** in the other person's language.
- **⇅ Face-to-face mode** rotates the top half on a phone, so the person opposite can read it.
- 🔊 replays any message. ⇄ swaps languages. History is saved in the browser.

**📝 Live captions (lectures, meetings, videos)**
- Continuous listening with live translated captions. Timestamps go into the transcript.
- **⛶ Big-screen** caption view for projectors and TVs.
- Export as **TXT** or **SRT subtitles**, or copy to the clipboard.
- Optionally speaks each translated line.

**Smart translation**
- Tech words, names and brands stay in English (PyTorch, GPU, API…). You can edit the list in ⚙ Settings.
- If one free Google endpoint is rate-limited, it switches to another automatically.

## How it's free
| Part | Uses |
|---|---|
| Speech → text | Chrome/Edge built-in Web Speech API |
| Translation | Free Google Translate web endpoints |
| Voice | Your device's voices, or Google's free voice (natural Tamil) |

## Limits
- Needs an internet connection. Chrome's speech recognition runs on Google's servers.
- Works in Chrome or Edge. Firefox has no Web Speech recognition.
- Live captions work through the microphone. To caption a video on the same PC, play it out loud near the mic. Headphones won't work.
