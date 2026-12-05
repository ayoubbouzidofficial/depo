import { useEffect, useRef, useState } from 'react'

/**
 * Full-screen animated satin, drawn by a small WebGL shader.
 * - The surface is a height field made of slow, folded sine waves; light reflects off its slope (satin sheen).
 * - One loop lasts CYCLE seconds and every wave frequency is a whole multiple of it, so it loops seamlessly.
 * - Rendered at a fraction of screen resolution (the silk is soft, nobody can tell) and stretched by the GPU.
 * - Pauses when the tab is hidden; draws ONE still frame with "Reduce motion"; 30 fps + lower resolution on weak phones;
 *   falls back to a CSS gradient when WebGL is unavailable.
 */

const CYCLE = 30 // seconds per loop

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`

// Large folded satin: a few broad waves (low frequency) with analytic slopes for crisp lighting.
// All time terms are whole multiples of u_t (0..2π), so the loop is seamless.
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res;
uniform float u_t;
uniform vec3 u_deep;   // colour in the shadowed folds
uniform vec3 u_base;   // colour of lit cloth
uniform vec3 u_sheen;  // highlight colour
uniform float u_spec;  // highlight strength
uniform float u_contrast;

vec3 silk(vec2 q, float t) {
  // gentle drift of the whole drape
  float wy = q.y + 0.22 * sin(q.x * 0.7 + t);
  float dwy_dx = 0.22 * 0.7 * cos(q.x * 0.7 + t);
  // main diagonal folds (big)
  float a1 = q.x * 1.05 + wy * 1.7 + 0.8 * sin(wy * 0.8 - t);
  float da1x = 1.05 + 1.7 * dwy_dx + 0.8 * cos(wy * 0.8 - t) * 0.8 * dwy_dx;
  float da1y = 1.7 + 0.8 * cos(wy * 0.8 - t) * 0.8;
  // a crossing fold that makes the cloth twist
  float a2 = q.x * -0.6 + wy * 1.1 + 0.5 * sin(q.x * 0.9 + 2.0 * t) + t;
  float da2x = -0.6 + 1.1 * dwy_dx + 0.5 * 0.9 * cos(q.x * 0.9 + 2.0 * t);
  float da2y = 1.1;
  float h = 0.75 * sin(a1) + 0.35 * sin(a2);
  float dx = 0.75 * cos(a1) * da1x + 0.35 * cos(a2) * da2x;
  float dy = 0.75 * cos(a1) * da1y + 0.35 * cos(a2) * da2y;
  return vec3(h, dx, dy);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 q = vec2(uv.x * (u_res.x / u_res.y), uv.y) * 1.6;
  vec3 s = silk(q, u_t);
  vec3 n = normalize(vec3(-s.y * 0.8, -s.z * 0.8, 1.0));

  vec3 L = normalize(vec3(-0.5, 0.7, 0.5));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float nh = clamp(dot(n, H), 0.0, 1.0);
  float spec = pow(nh, 70.0);           // crisp glossy streak
  float sheen = pow(nh, 9.0);           // soft glow around it
  float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.0); // light catching the fold edges

  float lit = pow(smoothstep(0.05, 1.0, diff), u_contrast);
  vec3 col = mix(u_deep, u_base, lit);
  col += u_sheen * (spec * 1.3 + sheen * 0.28 + rim * 0.12) * u_spec;
  // soft vignette keeps the edges calm
  col *= mix(1.0, 0.82, smoothstep(0.4, 1.1, distance(uv, vec2(0.5, 0.55))));
  gl_FragColor = vec4(col, 1.0);
}`

type Palette = { deep: number[]; base: number[]; sheen: number[]; spec: number; contrast: number }
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
const PALETTES: Record<'dark' | 'light', Palette> = {
  // Black satin: near-pure black folds, bright white/silver highlights
  dark: { deep: hex('#000000'), base: hex('#16161a'), sheen: hex('#ffffff'), spec: 0.95, contrast: 1.8 },
  // Pearl satin: white cloth with soft grey shadows
  light: { deep: hex('#b9bcc4'), base: hex('#f6f6f8'), sheen: hex('#ffffff'), spec: 0.6, contrast: 0.9 },
}

const isDark = () => document.documentElement.classList.contains('dark')
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** Only genuinely low-end phones (few cores AND little memory). Flagships like the Galaxy S24 never match. */
function isWeakDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number }
  return (nav.hardwareConcurrency ?? 8) <= 4 && (nav.deviceMemory ?? 8) <= 2
}

type Mode = 'webgl' | 'webgl-lite' | 'fallback' | 'reduced-motion'
const debug = () => new URLSearchParams(window.location.search).get('silk') === 'debug'

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) ?? 'unknown error'
    console.error(`[silk] ${type === gl.VERTEX_SHADER ? 'vertex' : 'fragment'} shader failed to compile:`, log)
    throw new Error(log)
  }
  return sh
}

export function SilkBackground() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = useState(false)
  const [mode, setMode] = useState<Mode>()
  const [info, setInfo] = useState('')

  useEffect(() => {
    const canvas = ref.current!
    const fail = (why: string) => {
      console.warn(`[silk] WebGL unavailable (${why}) — showing the static satin fallback`)
      setInfo(why)
      setMode('fallback')
      setFallback(true)
    }
    const gl = (canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'default', preserveDrawingBuffer: false }) ??
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null
    if (!gl) return fail('no WebGL context')
    let prog: WebGLProgram
    try {
      prog = gl.createProgram()!
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG))
      gl.linkProgram(prog)
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('[silk] program failed to link:', gl.getProgramInfoLog(prog))
        throw new Error('link')
      }
    } catch (e) {
      return fail(`shader: ${(e as Error).message.slice(0, 80)}`)
    }
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const u = (n: string) => gl.getUniformLocation(prog, n)
    const uRes = u('u_res'), uT = u('u_t')

    const weak = isWeakDevice()
    const scale = (weak ? 0.3 : 0.5) * Math.min(window.devicePixelRatio || 1, 2)
    const frameMs = weak ? 1000 / 30 : 0

    function setPalette() {
      const p = PALETTES[isDark() ? 'dark' : 'light']
      gl!.uniform3fv(u('u_base'), p.base)
      gl!.uniform3fv(u('u_deep'), p.deep)
      gl!.uniform3fv(u('u_sheen'), p.sheen)
      gl!.uniform1f(u('u_spec'), p.spec)
      gl!.uniform1f(u('u_contrast'), p.contrast)
    }
    function resize() {
      const w = Math.max(1, Math.round(window.innerWidth * scale))
      const h = Math.max(1, Math.round(window.innerHeight * scale))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        gl!.viewport(0, 0, w, h)
      }
      gl!.uniform2f(uRes, w, h)
    }
    const start = performance.now() - Math.random() * CYCLE * 1000
    const draw = (now: number) => {
      gl!.uniform1f(uT, (((now - start) / 1000) % CYCLE) / CYCLE * Math.PI * 2)
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    }

    let raf = 0
    let last = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (frameMs && now - last < frameMs) return
      last = now
      draw(now)
    }
    const still = reducedMotion()
    setMode(still ? 'reduced-motion' : weak ? 'webgl-lite' : 'webgl')
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    setInfo(`${dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)} · ${Math.round(window.innerWidth * scale)}×${Math.round(window.innerHeight * scale)}`)
    const play = () => {
      cancelAnimationFrame(raf)
      if (still || document.hidden) draw(start + CYCLE * 250)
      else raf = requestAnimationFrame(loop)
    }

    setPalette()
    resize()
    play()

    const onResize = () => {
      resize()
      if (still) play()
    }
    const themeObserver = new MutationObserver(() => {
      setPalette()
      if (still) play()
    })
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', play)
    return () => {
      cancelAnimationFrame(raf)
      themeObserver.disconnect()
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', play)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [])

  return (
    <>
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {fallback ? <div className="silk-fallback absolute inset-0" /> : <canvas ref={ref} className="absolute inset-0 size-full" />}
      {/* Readability: a soft shade behind the top of the screen (greeting + balance) */}
      <div className="silk-scrim absolute inset-0" />
    </div>
    {debug() && mode && (
      <p className="pointer-events-none fixed start-2 top-[max(0.5rem,env(safe-area-inset-top))] z-[70] rounded-md bg-black/75 px-2 py-1 font-mono text-[11px] text-white">
        silk: {mode} · {info}
      </p>
    )}
    </>
  )
}
