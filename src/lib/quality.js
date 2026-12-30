import { useSyncExternalStore } from 'react'

/*
 * Qualité graphique. En mode « auto », on part d'une estimation de la carte graphique,
 * puis PerfGuard (Stage.jsx) mesure les images par seconde et baisse d'un cran si ça rame.
 */
export const TIERS = ['low', 'medium', 'high']
export const TIER_LABEL = { low: 'Légère', medium: 'Moyenne', high: 'Élevée' }

export const SETTINGS = {
  low: { dpr: [0.75, 1], shadows: false, shadowMap: 0, env: 64, detail: false },
  medium: { dpr: [1, 1.5], shadows: true, shadowMap: 1024, env: 128, detail: false },
  high: { dpr: [1, 2], shadows: true, shadowMap: 2048, env: 256, detail: true },
}

const KEY = 'p3d-quality' // choix de l'utilisateur : auto | low | medium | high
const AUTO = 'p3d-quality-auto' // dernier niveau mesuré en mode auto (gardé 7 jours)

const read = (k) => {
  try { return localStorage.getItem(k) } catch { return null }
}
const write = (k, v) => {
  try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* stockage indisponible */ }
}

function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return name
  } catch {
    return ''
  }
}

/** Estimation de départ, volontairement prudente. */
export function guessTier(gpu, cores = 4, memory = 8, mobile = false) {
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low'
  if (cores <= 2 || memory <= 2) return 'low'
  if (/intel.*\bhd graphics|\bgma\b|mali-[t4]|adreno.* [2-5]\d\d|geforce (gt )?[2-7]\d\dm?\b|radeon hd/i.test(gpu)) return 'low'
  if (!mobile && memory > 4 && /\b(rtx|gtx|quadro|radeon rx|arc|apple m\d)/i.test(gpu)) return 'high'
  return 'medium'
}

let choice = read(KEY)
if (choice !== 'auto' && !TIERS.includes(choice)) choice = 'auto'
let auto = null
let snap = null
const listeners = new Set()

function detect() {
  const [tier, at] = (read(AUTO) ?? '').split('|')
  if (TIERS.includes(tier) && Date.now() - Number(at) < 7 * 864e5) return tier
  const n = navigator
  return guessTier(gpuName(), n.hardwareConcurrency, n.deviceMemory, /android|iphone|ipad|mobile/i.test(n.userAgent))
}

function getSnapshot() {
  if (!snap) {
    if (choice === 'auto') auto ??= detect()
    snap = { choice, tier: choice === 'auto' ? auto : choice }
  }
  return snap
}
const emit = () => {
  snap = null
  listeners.forEach((f) => f())
}

export function setQuality(c) {
  choice = c
  write(KEY, c)
  if (c === 'auto') {
    auto = null // on refait la mesure
    probe = null
    settled = false
    write(AUTO, null)
  }
  emit()
}

let bad = 0
let good = 0
let probe = null // { tier, fps } avant la première baisse
let settled = false

const setAuto = (tier) => {
  auto = tier
  emit()
}
/** mesure terminée : c'est seulement là qu'on mémorise le niveau */
const settle = (tier) => {
  settled = true
  if (tier !== auto) setAuto(tier)
  write(AUTO, tier + '|' + Date.now())
}

/**
 * Reçoit une mesure d'images par seconde toutes les 2 s (mode auto seulement).
 * Deux mesures basses de suite → un cran de moins. Si même « légère » n'accélère rien,
 * c'est que l'écran ou le navigateur est bridé à 30 i/s : on rend le niveau de départ.
 */
export function reportFps(fps) {
  if (choice !== 'auto' || settled) return
  const { tier } = getSnapshot()
  if (fps >= 34) {
    bad = 0
    if (probe && ++good >= 2) settle(tier)
    return
  }
  good = 0
  if (++bad < 2) return
  bad = 0
  probe ??= { tier, fps }
  if (tier !== 'low') return setAuto(TIERS[TIERS.indexOf(tier) - 1])
  settle(fps < probe.fps * 1.15 ? probe.tier : 'low')
}

export const useQuality = () =>
  useSyncExternalStore((f) => (listeners.add(f), () => listeners.delete(f)), getSnapshot)
