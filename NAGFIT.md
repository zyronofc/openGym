# NagFit 1.0

A modified version of openGym 1.4.7 by Duarte Santos (https://github.com/DuarteSantos8/openGym),
changed on 23 December 2026. Licence: GNU AGPL v3 or later, like openGym (LICENSE). The exercise
pictures and animations are Gym visual's, licensed for openGym and unmodified non-commercial forks
of it only (NOTICE.md): do not sell this app.

What was added: `frontend/src/lib/nag*.js`, `components/Nag*.jsx`, `views/Nag.jsx`, `nag.css`.

## Build
    git clone -b nagfit https://github.com/zyronofc/openGym && cd openGym
    cd frontend && npm ci && VITE_MOBILE=1 npx vite build && node ../scripts/catalogue/stage-media.mjs dist
Then follow the steps at the top of `scripts/nagfit/repack.py`. Sign every update with the same key,
or Android will refuse to install it over the old one.
