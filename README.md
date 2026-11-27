<div align="center">

<a href="https://oyatillosadullayev55-u.github.io/fodball/">
  <img src="docs/banner.svg" alt="Fodball 3D — brauzerda o‘ynaladigan 3D futbol o‘yini" width="100%">
</a>

<br><br>

<a href="https://oyatillosadullayev55-u.github.io/fodball/">
  <img src="https://img.shields.io/badge/%E2%96%B6%20%20HOZIR%20O%E2%80%98YNASH-c8ff4d?style=for-the-badge&labelColor=c8ff4d" alt="Hozir o‘ynash" height="46">
</a>

<br>

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-0b1426?style=flat-square&logo=github&logoColor=white)

**O‘rnatish shart emas — havolani oching va maydonga chiqing.**<br>
Kompyuter, telefon va gamepad uchun.

[Skrinshotlar](#-skrinshotlar) ·
[Imkoniyatlar](#-imkoniyatlar) ·
[Boshqaruv](#-boshqaruv) ·
[Ishga tushirish](#-ishga-tushirish) ·
[Arxitektura](#-arxitektura)

</div>

<br>

## 📸 Skrinshotlar

<div align="center">

<img src="docs/screenshots/goal.jpg" alt="Gol bayrami: kamera gol muallifi atrofida aylanadi" width="100%">
<sub><b>GOL!</b> — kamera gol muallifi atrofida aylanadi, tribuna sakraydi</sub>

<br><br>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/match.jpg" alt="11 ga 11 o‘yin"></td>
    <td width="50%"><img src="docs/screenshots/penalty-goal.jpg" alt="Penalti: to‘p to‘rda, konfetti"></td>
  </tr>
  <tr>
    <td align="center"><b>11 × 11 match</b><br><sub>translyatsiya kamerasi, minimap, jonli hisob</sub></td>
    <td align="center"><b>Penalti</b><br><sub>sakrovchi darvozabon, konfetti, mushakbozlik</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/home.jpg" alt="Bosh menyu"></td>
    <td><img src="docs/screenshots/team.jpg" alt="Jamoa tarkibi"></td>
  </tr>
  <tr>
    <td align="center"><b>Bosh menyu</b><br><sub>navbatdagi o‘yin va turnir jadvali</sub></td>
    <td align="center"><b>My Club</b><br><sub>sxema, tarkib va jamoa kuchi</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/store.jpg" alt="Paket ochish"></td>
    <td><img src="docs/screenshots/mobile.jpg" alt="Telefonda joystick va tugmalar bilan o‘yin"></td>
  </tr>
  <tr>
    <td align="center"><b>Do‘kon</b><br><sub>paketdan yangi futbolchilar</sub></td>
    <td align="center"><b>Telefon</b><br><sub>suzuvchi joystick va kontekstli tugmalar</sub></td>
  </tr>
</table>

</div>

## ✨ Imkoniyatlar

<table>
<tr>
<td width="50%" valign="top">

### ⚽ Match
- Ikki taym va jonli 90 daqiqalik soat
- Aut, burchak, darvozadan zarba
- Faul, jarima to‘pi va penalti
- Zaryadlanadigan zarba, pas, uzun pas
- Tackle, skill va chidamlilik
- Assistlar va to‘liq statistika
- 3 qiyinlik, 1.5 / 3 / 5 daqiqalik o‘yin

</td>
<td width="50%" valign="top">

### 🥅 Penalti
- 10 zarbalik seriya
- Kuch va aniqlik muvozanati
- Banan zarbasi, ustun va to‘sin
- Zarbadan zarbaga aqlliroq darvozabon
- Eng uzun seriya va rekord
- Har gol uchun mukofot

</td>
</tr>
<tr>
<td valign="top">

### 🏟️ Klub
- `4-3-3` · `4-4-2` · `3-5-2` sxemalari
- Tarkib almashtirish va *Auto lineup*
- Futbolchilarni kuchaytirish
- Paketlar va transfer bozori
- Karyera, yutuqlar, XP va darajalar
- UCL finali va chempionlik ekrani

</td>
<td valign="top">

### 🎨 3D grafika
- Bloom va yakuniy rang ishlovi
- Ikki qavatli stadion va projektorlar
- GPU’da animatsiyalangan tomoshabinlar
- Kodda chizilgan maysa va to‘p
- To‘r tebranishi, to‘p izi, mushakbozlik
- Gol kamerasi
- Sekin qurilmada sifat avtomatik pasayadi

</td>
</tr>
</table>

## 🎮 Boshqaruv

| Harakat | ⌨️ Klaviatura | 🎮 Gamepad | 📱 Sensor |
| :--- | :---: | :---: | :---: |
| Yurish | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> yoki strelkalar | chap stik | joystick |
| Sprint | <kbd>Shift</kbd> | RT / RB | **SPRINT** |
| Zarba *(ushlab turing)* / Tackle | <kbd>J</kbd> yoki <kbd>Space</kbd> | B | **SHOOT** / **TACKLE** |
| Pas / O‘yinchi almashtirish | <kbd>K</kbd> | A | **PASS** / **SWITCH** |
| Uzun pas | <kbd>L</kbd> | X | **LOB** |
| Skill | <kbd>I</kbd> | Y | **SKILL** |
| O‘yinchi almashtirish | <kbd>Q</kbd> | LB | — |
| Pauza | <kbd>Esc</kbd> yoki <kbd>P</kbd> | Start | ⏸ |

> [!TIP]
> **Penaltida** sichqoncha yoki barmoq bilan nishon oling, bosib turib kuch to‘plang va qo‘yib yuboring.
> Juda kuchli zarba nishondan og‘adi. Klaviaturada: strelkalar va <kbd>Space</kbd>.

> [!NOTE]
> Telefonda match’ni yotiq holatda o‘ynash qulay. O‘yin qotsa: **Settings → Grafika → Tejamkor**.

## 🚀 Ishga tushirish

**Talab:** [Node.js](https://nodejs.org) 22.12 yoki yangiroq.

```bash
git clone https://github.com/oyatillosadullayev55-u/fodball.git
cd fodball
npm install
npm run dev        # http://localhost:5173
```

| Buyruq | Vazifasi |
| :--- | :--- |
| `npm run dev` | Ishlab chiqish serveri, o‘zgarishlar darhol ko‘rinadi |
| `npm test` | Dvigatel va holat testlari |
| `npm run typecheck` | TypeScript tekshiruvi |
| `npm run build` | Tayyor saytni `dist/` ga yig‘ish |
| `npm run preview` | `dist/` ni lokal tekshirish |
| `npm run deploy` | Test, build va GitHub Pages’ga chiqarish |

> [!TIP]
> **VS Code:** papkani oching, <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>B</kbd> dev serverni ishga tushiradi, <kbd>F5</kbd> Chrome’da debug ochadi.

## 🏗 Arxitektura

O‘yin qoidalari grafikadan to‘liq ajratilgan: dvigatel DOM va Three.js haqida hech narsa bilmaydi,
shuning uchun u brauzersiz testlanadi.

```mermaid
flowchart LR
    UI["🖥 ui<br/>router va ekranlar"] --> Render["🎨 render<br/>Three.js sahnalari"]
    UI --> Input["🕹 input<br/>klaviatura, joystick, gamepad"]
    UI --> Audio["🔊 audio<br/>WebAudio"]
    UI --> State["💾 state<br/>GameState va localStorage"]
    UI --> Game["⚙️ game<br/>MatchEngine, PenaltyEngine"]
    Render -. "holatni o‘qiydi" .-> Game
    Game -. "hodisalar" .-> UI
    Game --> Core["🧩 core<br/>matematika, RNG, sikl"]
```

| Qaror | Nega |
| :--- | :--- |
| **Qat’iy qadam** (1/120 s) | O‘yin tezligi FPS’ga bog‘liq emas |
| **Seed’li tasodif** | Testlarda o‘yin aynan takrorlanadi |
| **Hodisalar** (`engine.on`) | Ovoz va effektlar dvigatelga aralashmaydi |
| **Hash router, nisbiy yo‘llar** | Statik hostingda server sozlamasi kerak emas |
| **Versiyalangan saqlov** | Buzilgan ma’lumot o‘yinni to‘xtatmaydi |

<details>
<summary><b>📂 Papkalar tuzilishi</b></summary>

```text
src/
├── core/          matematika, seed'li RNG, qat'iy qadamli o'yin sikli
├── game/
│   ├── match/     MatchEngine, AI, fizika, qoidalar
│   └── penalty/   PenaltyEngine
├── state/         GameState, ma'lumotlar, sxemalar
├── render/        stadion, tomoshabinlar, o'yinchilar, effektlar, shaderlar
├── input/         klaviatura, gamepad, joystick
├── audio/         sintez qilingan ovozlar
├── ui/            router, komponentlar, ekranlar
└── styles/        CSS
tests/             match, penalti va holat testlari
scripts/           deploy
docs/              banner va skrinshotlar
```

</details>

<details>
<summary><b>🎨 Grafika qanday ishlaydi</b></summary>

<br>

- **Teksturalar** (maysa, to‘p, reklama, forma raqamlari) canvas’da kod bilan chiziladi.
- **To‘p naqshi** kesilgan ikosaedr geometriyasidan piksel-piksel hisoblanadi.
- **Tomoshabinlar** bitta `InstancedMesh`; sakrash va qo‘l ko‘tarish vertex shaderda.
- **Futbolchilar** bo‘g‘imlari birlashtirilgan, vertex rangli mesh — kam draw call.
- **Post-processing:** MSAA → bloom → tone mapping → rang va vinyetka.
- **Moslashuv:** kadrlar sekinlashsa, avval tiniqlik, keyin bloom kamayadi.

</details>

## 🧪 Testlar

```bash
npm test
```

Testlar gol, aut, taym, to‘liq AI o‘yinlari barqarorligi, penalti balansi va saqlov tiklanishini tekshiradi.

## 🌐 Saytga joylash

```bash
npm run deploy
```

Buyruq testlar va build’ni bajarib, `dist/` ni `gh-pages` branch’iga yuklaydi. Sayt 1–2 daqiqada yangilanadi.
Manba kodni alohida saqlang (`git commit`, `git push`).

<details>
<summary><b>Ixtiyoriy: GitHub Actions bilan avtomatik joylash</b></summary>

<br>

1. `gh auth refresh -h github.com -s workflow`
2. `deploy/github-actions.yml` faylini `.github/workflows/deploy.yml` ga ko‘chiring, commit va push qiling.
3. **Settings → Pages → Source: GitHub Actions** ni tanlang.

</details>

## 📝 Eslatma

- Progress faqat shu brauzerda saqlanadi, server yo‘q.
- Haqiqiy pul to‘lovi yo‘q: do‘konda kunlik demo bonus bor.
- Bu norasmiy loyiha: undagi klub va futbolchilarga aloqador tashkilotlar bilan bog‘liq emas.
- Asl **Flutter versiyasi** [`flutter` branch’ida](https://github.com/oyatillosadullayev55-u/fodball/tree/flutter) saqlangan.

<br>

<div align="center">

**Muallif:** [Oyatillo Sadullayev](https://github.com/oyatillosadullayev55-u)

⭐ O‘yin yoqqan bo‘lsa, repozitoriyga yulduzcha qo‘ying!

<sub><a href="#">⬆ Yuqoriga</a></sub>

</div>
