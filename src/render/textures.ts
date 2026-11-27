/** Barcha teksturalar kodda (canvas) chiziladi — tashqi asset kerak emas. */
import * as THREE from 'three';
import { seededRng } from '../core/rng';
import { PITCH } from '../game/match/constants';

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

/** Maysa atrofidagi hoshiya (metr). */
export const PITCH_MARGIN = 6;

export function pitchTexture(highDetail: boolean): THREE.CanvasTexture {
  const w = (PITCH.halfLength + PITCH_MARGIN) * 2;
  const h = (PITCH.halfWidth + PITCH_MARGIN) * 2;
  const scale = highDetail ? 30 : 16; // piksel / metr
  return canvasTexture(Math.round(w * scale), Math.round(h * scale), (ctx) => {
    const rng = seededRng(7);
    ctx.scale(scale, scale);
    ctx.translate(w / 2, h / 2);
    const { halfLength: L, halfWidth: W } = PITCH;

    // O'rilgan maysa: bo'ylama yo'llar va ularni kesuvchi xira yo'llar.
    const stripe = (L * 2) / 18;
    for (let i = -12; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#357a33' : '#428a3c';
      ctx.fillRect(i * stripe, -h / 2, stripe + 0.05, h);
    }
    const band = (W * 2) / 10;
    for (let j = -6; j < 6; j += 2) {
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fillRect(-w / 2, j * band, w, band);
    }

    // Yirik tus dog'lari — bir xil "plastik" ko'rinishni yo'qotadi.
    const blotch = (x: number, y: number, r: number, color: string) => {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (let i = 0; i < 260; i++) {
      const light = rng() < 0.5;
      blotch(
        (rng() - 0.5) * w,
        (rng() - 0.5) * h,
        1.5 + rng() * 6,
        light ? 'rgba(180,230,120,0.075)' : 'rgba(0,40,10,0.11)',
      );
    }
    // Ko'p o'ynaladigan joylardagi yeyilish.
    for (const x of [-L + 2, L - 2]) blotch(x, 0, 5.5, 'rgba(150,120,60,0.38)');
    for (const x of [-L + 11, L - 11, 0]) blotch(x, 0, 3.2, 'rgba(150,130,70,0.24)');

    // Alohida maysa tolalari.
    const blades = highDetail ? 90_000 : 24_000;
    ctx.lineWidth = 0.045;
    const tones = ['rgba(205,245,150,0.16)', 'rgba(0,35,8,0.2)', 'rgba(120,200,80,0.18)'];
    tones.forEach((tone) => {
      ctx.strokeStyle = tone;
      ctx.beginPath();
      for (let i = 0; i < blades / tones.length; i++) {
        const x = (rng() - 0.5) * w;
        const y = (rng() - 0.5) * h;
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rng() - 0.5) * 0.14, y - 0.1 - rng() * 0.2);
      }
      ctx.stroke();
    });

    // Chiziqlar.
    ctx.strokeStyle = 'rgba(244,250,240,0.93)';
    ctx.fillStyle = 'rgba(244,250,240,0.95)';
    ctx.lineWidth = 0.15;
    ctx.shadowColor = 'rgba(255,255,255,0.45)';
    ctx.shadowBlur = 2;
    ctx.strokeRect(-L, -W, L * 2, W * 2);
    const line = (x1: number, y1: number, x2: number, y2: number) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    const arc = (x: number, y: number, r: number, from = 0, to = Math.PI * 2) => {
      ctx.beginPath();
      ctx.arc(x, y, r, from, to);
      ctx.stroke();
    };
    const dot = (x: number) => {
      ctx.beginPath();
      ctx.arc(x, 0, 0.22, 0, Math.PI * 2);
      ctx.fill();
    };
    line(0, -W, 0, W);
    arc(0, 0, PITCH.centreRadius);
    dot(0);

    const bend = Math.acos((PITCH.boxDepth - PITCH.penaltySpot) / PITCH.centreRadius);
    for (const s of [-1, 1]) {
      const box = (depth: number, half: number) =>
        ctx.strokeRect(Math.min(s * L, s * (L - depth)), -half, depth, half * 2);
      box(PITCH.boxDepth, PITCH.boxHalfWidth);
      box(PITCH.smallBoxDepth, PITCH.smallBoxHalfWidth);
      const spot = s * (L - PITCH.penaltySpot);
      dot(spot);
      const centre = s < 0 ? 0 : Math.PI;
      arc(spot, 0, PITCH.centreRadius, centre - bend, centre + bend);
      for (const t of [-1, 1]) {
        const start = Math.atan2(-t, -s) - Math.PI / 4;
        arc(s * L, t * W, 1, start, start + Math.PI / 2);
      }
    }
  });
}

/**
 * Klassik to'p (kesilgan ikosaedr): har bir piksel uchun sferadagi yo'nalish
 * qaysi ko'pburchakka tegishli ekani hisoblanadi — UV buzilishisiz.
 */
export function ballTexture(): THREE.CanvasTexture {
  const width = 768;
  const height = 384;
  const phi = (1 + Math.sqrt(5)) / 2;
  const faces: { n: THREE.Vector3; h: number; pentagon: boolean }[] = [];
  const add = (x: number, y: number, z: number, pentagon: boolean) => {
    // Ko'pburchaklarning markazdan masofasi (qirra = 1).
    faces.push({ n: new THREE.Vector3(x, y, z).normalize(), h: pentagon ? 2.3274 : 2.2673, pentagon });
  };
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      add(0, a, b * phi, true);
      add(a, b * phi, 0, true);
      add(b * phi, 0, a, true);
      add(0, a / phi, b * phi, false);
      add(a / phi, b * phi, 0, false);
      add(b * phi, 0, a / phi, false);
      for (const c of [-1, 1]) add(a, b, c, false);
    }
  }

  return canvasTexture(width, height, (ctx) => {
    const image = ctx.createImageData(width, height);
    const dir = new THREE.Vector3();
    for (let y = 0; y < height; y++) {
      const theta = ((y + 0.5) / height) * Math.PI;
      for (let x = 0; x < width; x++) {
        const angle = ((x + 0.5) / width) * Math.PI * 2;
        dir.set(-Math.cos(angle) * Math.sin(theta), Math.cos(theta), Math.sin(angle) * Math.sin(theta));
        let best = -Infinity;
        let second = -Infinity;
        let pentagon = false;
        for (const face of faces) {
          const score = dir.dot(face.n) / face.h;
          if (score > best) {
            second = best;
            best = score;
            pentagon = face.pentagon;
          } else if (score > second) {
            second = score;
          }
        }
        const seam = Math.min(1, (best - second) / 0.0035);
        const base = pentagon ? [18, 22, 34] : [246, 248, 252];
        const i = (y * width + x) * 4;
        for (let k = 0; k < 3; k++) image.data[i + k] = 70 + (base[k]! - 70) * seam;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  });
}

export function adTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(2048, 64, (ctx) => {
    const ads = [
      ['⚽ FODBALL 3D', '#b6f23a', '#e4ff9a', '#0a1a06'],
      ['CHAMPIONS LEAGUE', '#0a1550', '#2b46c0', '#ffffff'],
      ['OYATILLO FC', '#e8a200', '#ffd66b', '#241a02'],
      ['PLAY NOW ▶', '#5b21b6', '#a855f7', '#ffffff'],
    ] as const;
    ads.forEach(([text, from, to, fg], i) => {
      const gradient = ctx.createLinearGradient(i * 512, 0, (i + 1) * 512, 64);
      gradient.addColorStop(0, from);
      gradient.addColorStop(0.5, to);
      gradient.addColorStop(1, from);
      ctx.fillStyle = gradient;
      ctx.fillRect(i * 512, 0, 512, 64);
      ctx.fillStyle = fg;
      ctx.font = '900 italic 36px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, i * 512 + 256, 34);
    });
    // LED panel katakchalari.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let x = 0; x < 2048; x += 4) ctx.fillRect(x, 0, 1, 64);
    for (let y = 0; y < 64; y += 4) ctx.fillRect(0, y, 2048, 1);
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Futbolka orqasidagi ism va raqam. */
export function shirtBackTexture(name: string, value: number, color: string): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText(name.toUpperCase(), 128, 44, 236);
    ctx.font = '900 168px system-ui, sans-serif';
    ctx.fillText(String(value), 128, 160);
  });
}

/** Yumshoq doiraviy dog': kontakt soyasi va projektor yog'dusi uchun. */
export function radialTexture(inner: string, outer = 'rgba(0,0,0,0)'): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(1, outer);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
}

export function labelTexture(text: string): THREE.CanvasTexture {
  return canvasTexture(512, 96, (ctx) => {
    ctx.font = '800 48px system-ui, sans-serif';
    const width = Math.min(500, ctx.measureText(text).width + 56);
    ctx.fillStyle = 'rgba(2,5,12,0.78)';
    ctx.beginPath();
    ctx.roundRect(256 - width / 2, 12, width, 72, 24);
    ctx.fill();
    ctx.fillStyle = '#c8ff4d';
    ctx.fillRect(256 - width / 2 + 24, 76, width - 48, 5);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 48, 470);
  });
}
