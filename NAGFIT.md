# NagFit 1.1.1

A modified version of openGym 1.4.7 by Duarte Santos (https://github.com/DuarteSantos8/openGym),
changed on 23 and 24 December 2026. Licence: GNU AGPL v3 or later, like openGym (LICENSE). The exercise
pictures and animations are Gym visual's, licensed for openGym and unmodified non-commercial forks
of it only (NOTICE.md): do not sell this app.

## The trainer's voice
Speech runs on the phone, in `scripts/nagfit/voice` (one Capacitor plugin) on top of:
- sherpa-onnx 1.13.8 (k2-fsa, Apache-2.0) with ONNX Runtime (Microsoft, MIT)
- Whisper base.en (OpenAI, MIT) to understand speech, Silero VAD (MIT) to notice it
- the Piper voice "joe" (en_US, medium; recordings CC0, NabuCasa/voice-datasets), pronounced by
  espeak-ng (GPL-3.0-or-later)
`scripts/nagfit/build-voice.sh` lists where to get them. The models are not in this repository.

Food photos, open questions and small talk go to the AI provider whose key the person adds, as
JSON over HTTPS. Without a key nothing leaves the phone.

## What was added
In `frontend/src`: `lib/nag*.js`, `lib/trainer.js`, `lib/ear.js`, `lib/foods.js`, `lib/fitness-answers.js`,
`components/Nag*.jsx`, `components/Trainer.jsx`, `components/AskTrainer.jsx`, `components/FoodCard.jsx`,
`views/Nag.jsx` and `nag.css`. The blue theme is in `index.css`.

## Build
    git clone -b nagfit https://github.com/zyronofc/openGym && cd openGym
    cd frontend && npm ci && VITE_MOBILE=1 npx vite build && node ../scripts/catalogue/stage-media.mjs dist
Then follow the steps at the top of `scripts/nagfit/repack.py`. Sign every update with the same key,
or Android will refuse to install it over the old one.
