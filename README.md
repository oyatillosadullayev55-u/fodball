# ⚽ Fodball 3D — veb versiya

Flutter'dagi Fodball o'yinining brauzer uchun qayta yozilgan varianti: **TypeScript + Three.js + Vite**.

▶️ **O'ynash:** <https://oyatillosadullayev55-u.github.io/fodball/>
· Asl Flutter versiyasi [`flutter` branch'ida](https://github.com/oyatillosadullayev55-u/fodball/tree/flutter).

## Ishga tushirish

Node.js 22+ kerak.

```bash
npm install      # birinchi marta
npm run dev      # http://localhost:5173
```

VS Code'da: papkani oching → `Ctrl+Shift+B` (dev server) yoki `F5` (Chrome'da debug).

| Buyruq | Vazifasi |
| --- | --- |
| `npm run dev` | Ishlab chiqish serveri (o'zgarishlar darhol ko'rinadi) |
| `npm test` | Dvigatel va holat testlari (Vitest) |
| `npm run typecheck` | TypeScript tekshiruvi |
| `npm run build` | Tayyor saytni `dist/` ga yig'ish |
| `npm run preview` | `dist/` ni lokal tekshirish |
| `npm run deploy` | Saytni GitHub Pages'ga chiqarish |

## Rejimlar

- **11×11 match** — ikki taym, aut, burchak, darvozadan zarba, faul va penalti, assistlar, statistika.
- **UCL final** — g'alaba kubok va qo'shimcha mukofot beradi.
- **Penalti** — 10 zarba, kuch va aniqlik, ustun, aqlli darvozabon.
- **Klub** — 3 ta sxema, tarkib almashtirish, upgrade, paketlar, transferlar, yutuqlar.

## Boshqaruv

| Harakat | Klaviatura | Gamepad | Sensor |
| --- | --- | --- | --- |
| Yurish | WASD / strelkalar | chap stik | joystick |
| Sprint | Shift | RT / RB | SPRINT |
| Zarba (ushlab turing) / Tackle | J yoki Space | B | SHOOT / TACKLE |
| Pas / o'yinchi almashtirish | K | A | PASS / SWITCH |
| Uzun pas | L | X | LOB |
| Skill | I | Y | SKILL |
| Almashtirish | Q | LB | — |
| Pauza | Esc / P | Start | ⏸ |

Penaltida: sichqoncha yoki barmoq bilan nishon oling, bosib turing va qo'yib yuboring
(klaviaturada strelkalar + Space).

## Arxitektura

```
src/
├── core/      matematika, seed'li RNG, qat'iy qadamli o'yin sikli
├── game/      sof dvigatel (DOM'siz, testlanadi)
│   ├── match/    MatchEngine, AI, fizika, qoidalar
│   └── penalty/  PenaltyEngine
├── state/     yagona GameState, ma'lumotlar, sxemalar, localStorage
├── render/    Three.js: stadion, o'yinchilar, darvoza, effektlar
├── input/     klaviatura + gamepad + joystick
├── audio/     WebAudio bilan sintez qilingan ovozlar
├── ui/        router, ekranlar, komponentlar
└── styles/    CSS
```

Bog'liqlik bir yo'nalishda: `ui → render/input/audio → game/state → core`.
Dvigatel hodisa yuboradi (`engine.on(...)`), ovoz va effektlar shunga obuna bo'ladi.
Fizika 1/120 s qadam bilan yuradi, shuning uchun o'yin tezligi FPS'ga bog'liq emas.

## Saytga joylash (GitHub Pages)

Jonli sayt: <https://oyatillosadullayev55-u.github.io/fodball/>

```bash
npm run deploy
```

Buyruq testlar va build'ni bajaradi, so'ng `dist/` ni `gh-pages` branch'iga yuklaydi.
Sayt 1–2 daqiqada yangilanadi. Manba kodni alohida saqlang (`git commit`, `git push`).

### Ixtiyoriy: avtomatik joylash (GitHub Actions)

Har push'da o'zi joylansin desangiz:

1. `gh auth refresh -h github.com -s workflow`
2. `deploy/github-actions.yml` ni `.github/workflows/deploy.yml` ga ko'chiring, commit va push qiling.
3. **Settings → Pages → Source: GitHub Actions** ni tanlang.

Boshqa statik hosting (Netlify, Vercel) uchun build buyrug'i `npm run build`, papka `dist`.
Yo'llar nisbiy, router hash asosida — server sozlamasi kerak emas.

## Eslatma

- Progress faqat shu brauzerda saqlanadi, server yo'q.
- Haqiqiy to'lov yo'q: do'konda kunlik demo bonus bor.
- Klub va futbolchi nomlari hamda `public/assets` rasmlari asl loyihadan olingan. Saytni ommaga
  chiqarishdan oldin ulardan foydalanish huquqini tekshiring.
