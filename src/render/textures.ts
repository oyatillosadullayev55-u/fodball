/** Barcha teksturalar kodda (canvas) chiziladi — tashqi asset kerak emas. */
import * as THREE from 'three';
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
  texture.anisotropy = 8;
  return texture;
}

/** Maysa atrofidagi hoshiya (metr). */
export const PITCH_MARGIN = 6;

export function pitchTexture(): THREE.CanvasTexture {
  const scale = 17; // piksel / metr
  const w = (PITCH.halfLength + PITCH_MARGIN) * 2;
  const h = (PITCH.halfWidth + PITCH_MARGIN) * 2;
  return canvasTexture(Math.round(w * scale), Math.round(h * scale), (ctx) => {
    ctx.scale(scale, scale);
    ctx.translate(w / 2, h / 2);

    // Yo'l-yo'l maysa.
    const stripes = 20;
    const stripe = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? '#2c7a37' : '#34893f';
      ctx.fillRect(-w / 2 + i * stripe, -h / 2, stripe + 0.05, h);
    }
    // Maysa donadorligi.
    for (let i = 0; i < 26_000; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect((Math.random() - 0.5) * w, (Math.random() - 0.5) * h, 0.18, 0.32);
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 0.16;
    const { halfLength: L, halfWidth: W } = PITCH;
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
      ctx.arc(x, 0, 0.25, 0, Math.PI * 2);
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

export function ballTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = '#f7f8fb';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#10131c';
    const patch = (x: number, y: number, r: number) => {
      // Qutblarga yaqin yamoqlar UV cho'zilishini qoplash uchun kengaytiriladi.
      const stretch = 1 / Math.max(0.35, Math.sin((y / 256) * Math.PI));
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const px = x + Math.cos(a) * r * stretch;
        const py = y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.fill();
    };
    for (let i = 0; i < 5; i++) {
      patch(i * 102.4 + 20, 78, 24);
      patch(i * 102.4 + 71, 178, 24);
    }
    patch(256, 6, 20);
    patch(256, 250, 20);
  });
}

export function adTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(2048, 64, (ctx) => {
    const ads = [
      ['FODBALL 3D', '#c8ff4d', '#07120a'],
      ['CHAMPIONS LEAGUE', '#12235c', '#ffffff'],
      ['OYATILLO FC', '#ffc542', '#241a02'],
      ['PLAY NOW', '#8b5cf6', '#ffffff'],
    ] as const;
    ads.forEach(([text, bg, fg], i) => {
      ctx.fillStyle = bg;
      ctx.fillRect(i * 512, 0, 512, 64);
      ctx.fillStyle = fg;
      ctx.font = '900 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, i * 512 + 256, 34);
    });
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

export function shirtNumberTexture(value: number, color: string): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx) => {
    ctx.font = '900 92px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(String(value), 64, 70);
  });
}

export function labelTexture(text: string): THREE.CanvasTexture {
  return canvasTexture(512, 96, (ctx) => {
    ctx.font = '800 48px system-ui, sans-serif';
    const width = Math.min(500, ctx.measureText(text).width + 48);
    ctx.fillStyle = 'rgba(2,5,12,0.72)';
    ctx.beginPath();
    ctx.roundRect(256 - width / 2, 12, width, 72, 24);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 50, 470);
  });
}
