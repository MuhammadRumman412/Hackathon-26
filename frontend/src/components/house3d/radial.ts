import { CanvasTexture } from "three";

/**
 * Greyscale radial gradient (white centre) for use as an `alphaMap`: the sun's glow and the
 * ground's soft rim. `stops` are [offset 0-1, brightness 0-1] pairs from the centre outwards.
 * Greyscale on an opaque canvas, because alpha maps read the green channel, not alpha.
 */
export function radialTexture(stops: [number, number][]): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, value] of stops) {
    const v = Math.round(value * 255);
    gradient.addColorStop(offset, `rgb(${v},${v},${v})`);
  }
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new CanvasTexture(canvas);
}
