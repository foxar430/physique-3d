import * as THREE from 'three'

/* Textures dessinées une seule fois, partagées par toutes les scènes (aucun fichier à télécharger). */
const cache = new Map()
function make(key, w, h, draw, srgb = true) {
  if (!cache.has(key)) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d'), w, h)
    const t = new THREE.CanvasTexture(c)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    cache.set(key, t)
  }
  return cache.get(key)
}
/** hasard reproductible : le bois est le même à chaque visite */
function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

/** Lamellé-collé, presque blanc : la couleur du matériau le teinte. */
export const woodTexture = () =>
  make('wood', 1024, 512, (g, W, H) => {
    const r = rng(7)
    const rows = 6
    const ph = H / rows
    for (let k = 0; k < rows; k++) {
      let x = -r() * 400
      while (x < W) {
        const len = 340 + r() * 380
        const v = 196 + r() * 44
        g.save()
        g.beginPath(); g.rect(x, k * ph, len, ph); g.clip()
        g.fillStyle = `rgb(${v},${v * 0.965},${v * 0.92})`
        g.fillRect(x, k * ph, len, ph)
        const bow = (r() - 0.5) * 30
        for (let i = 0; i < 46; i++) {
          const y = k * ph + r() * ph
          g.strokeStyle = `rgba(${r() < 0.75 ? '70,42,20' : '255,240,215'},${0.05 + r() * 0.13})`
          g.lineWidth = 0.5 + r() * 1.6
          g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * 0.3, y + bow, x + len * 0.65, y - bow * 0.6, x + len, y + (r() - 0.5) * 8); g.stroke()
        }
        g.restore()
        g.fillStyle = 'rgba(45,25,10,0.4)'
        g.fillRect(x, k * ph, 1.5, ph)
        x += len
      }
      g.fillStyle = 'rgba(45,25,10,0.4)'
      g.fillRect(0, k * ph, W, 1.5)
    }
  })

/** Sol carrelé, fondu dans le décor sur les bords (alpha). */
export const floorTexture = () =>
  make('floor', 1024, 1024, (g, W) => {
    const r = rng(23)
    const n = 16
    const s = W / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = 74 + r() * 12
        g.fillStyle = `rgb(${v},${v + 6},${v + 14})`
        g.fillRect(i * s, j * s, s, s)
        g.strokeStyle = 'rgba(12,15,20,0.75)'
        g.lineWidth = 2
        g.strokeRect(i * s, j * s, s, s)
      }
    fade(g, W)
  })

export const grassTexture = () =>
  make('grass', 1024, 1024, (g, W) => {
    const r = rng(5)
    g.fillStyle = '#3f6533'
    g.fillRect(0, 0, W, W)
    for (let i = 0; i < 260; i++) {
      const x = r() * W, y = r() * W, q = 20 + r() * 70
      const gr = g.createRadialGradient(x, y, 0, x, y, q)
      gr.addColorStop(0, r() < 0.5 ? 'rgba(108,130,60,0.22)' : 'rgba(30,60,28,0.25)')
      gr.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = gr
      g.fillRect(x - q, y - q, 2 * q, 2 * q)
    }
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = `rgba(${50 + r() * 70},${90 + r() * 75},${35 + r() * 30},0.5)`
      g.fillRect(r() * W, r() * W, 1, 2 + r() * 3)
    }
  })

/** Masque : opaque au centre, transparent au bord (canal vert). */
export const fadeMask = () =>
  make('fade', 256, 256, (g, W) => {
    const gr = g.createRadialGradient(W / 2, W / 2, W * 0.12, W / 2, W / 2, W * 0.5)
    gr.addColorStop(0, '#fff')
    gr.addColorStop(1, '#000')
    g.fillStyle = gr
    g.fillRect(0, 0, W, W)
  }, false)

function fade(g, W) {
  const gr = g.createRadialGradient(W / 2, W / 2, W * 0.2, W / 2, W / 2, W * 0.5)
  gr.addColorStop(0, 'rgba(0,0,0,1)')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.globalCompositeOperation = 'destination-in'
  g.fillStyle = gr
  g.fillRect(0, 0, W, W)
}

/** Dégradé vertical du décor : couleurs du zénith (haut) au nadir (bas). */
export const skyTexture = (name, stops) =>
  make('sky-' + name, 4, 512, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H)
    stops.forEach(([t, c]) => gr.addColorStop(t, c))
    g.fillStyle = gr
    g.fillRect(0, 0, W, H)
  })

/** Règle graduée de `from` à `to` cm. */
export const rulerTexture = (from, to, { origin = false } = {}) =>
  make(`ruler${from}|${to}|${origin}`, 2048, 128, (g, W, H) => {
    g.fillStyle = '#efdca6'
    g.fillRect(0, 0, W, H)
    const r = rng(11)
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(150,105,40,${0.05 + r() * 0.08})`
      g.fillRect(0, r() * H, W, 1 + r() * 2)
    }
    g.fillStyle = '#20180c'
    const n = to - from
    const m = W * 0.02
    const px = (W - 2 * m) / n
    g.font = `bold ${Math.min(46, px * 3)}px system-ui, sans-serif`
    g.textAlign = 'center'
    for (let mm = 0; mm <= n * 10; mm++) {
      if (px < 14 && mm % 10) continue
      const x = m + (mm * px) / 10
      const cm = from + mm / 10
      const big = mm % 50 === 0, unit = mm % 10 === 0
      const w = big ? 3.5 : unit ? 2.5 : 1
      g.fillRect(x - w / 2, 0, w, big ? 58 : unit ? 42 : mm % 5 === 0 ? 30 : 20)
      if (big) g.fillText(origin && cm === 0 ? 'O' : String(cm).replace('-', '−'), x, 108)
    }
  })
