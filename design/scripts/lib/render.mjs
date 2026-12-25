/**
 * Headless-Chromium SVG rasteriser (Playwright) + optional sharp post-processing.
 */
import { resolveTool } from './tools.mjs';

/** Ensures the root <svg> element has explicit pixel width/height for rendering. */
export function sizeSvg(svg, width, height) {
  return svg.replace(/<svg\b([^>]*)>/, (_m, attrs) => {
    const cleaned = attrs.replace(/\s(width|height)="[^"]*"/g, '');
    return `<svg${cleaned} width="${width}" height="${height}">`;
  });
}

export async function createRenderer() {
  const { chromium } = resolveTool('playwright');
  const sharp = resolveTool('sharp', { optional: true });
  // CHROME_PATH lets the pipeline use a system Chrome/Chromium instead of Playwright's download.
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : undefined);
  const context = await browser.newContext({ deviceScaleFactor: 1 });
  const page = await context.newPage();

  /**
   * Render an SVG string to a raster buffer at exactly width×height pixels.
   * @param {string} svg
   * @param {{width:number,height:number,transparent?:boolean,format?:'png'|'jpeg',quality?:number}} opts
   */
  async function render(svg, { width, height, transparent = true, format = 'png', quality = 80 }) {
    await page.setViewportSize({ width, height });
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;background:transparent;overflow:hidden}
      svg{display:block}
    </style></head><body>${sizeSvg(svg, width, height)}</body></html>`;
    await page.setContent(html, { waitUntil: 'load' });
    // Raw PNG first (lossless); encode/optimise afterwards.
    const png = await page.screenshot({
      type: 'png',
      omitBackground: transparent,
      clip: { x: 0, y: 0, width, height },
    });
    if (format === 'jpeg') {
      if (sharp) {
        return sharp(png).flatten({ background: '#000000' }).jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:2:0' }).toBuffer();
      }
      return page.screenshot({ type: 'jpeg', quality, clip: { x: 0, y: 0, width, height } });
    }
    return png;
  }

  /**
   * Losslessly-ish shrink a PNG. `palette` uses libimagequant (great for flat illustrations).
   * @param {Buffer} png
   * @param {{palette?:boolean, colors?:number, opaque?:boolean}} opts
   */
  async function optimisePng(png, { palette = true, colors = 256, opaque = false } = {}) {
    if (!sharp) return png;
    let img = sharp(png);
    if (opaque) img = img.removeAlpha();
    const out = palette
      ? await img.png({ palette: true, colors, quality: 92, effort: 10, dither: 0.9, compressionLevel: 9 }).toBuffer()
      : await img.png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10 }).toBuffer();
    return out.length < png.length ? out : png;
  }

  async function close() {
    await browser.close();
  }

  return { render, optimisePng, close, hasSharp: Boolean(sharp), sharp };
}
