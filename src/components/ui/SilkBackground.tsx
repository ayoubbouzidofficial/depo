import { useEffect, useRef, useState } from 'react'

/**
 * Full-screen animated satin, drawn by a small WebGL shader.
 * - The surface is a height field made of slow, folded sine waves; light reflects off its slope (satin sheen).
 * - One loop lasts CYCLE seconds and every wave frequency is a whole multiple of it, so it loops seamlessly.
 * - Rendered at a fraction of screen resolution (the silk is soft, nobody can tell) and stretched by the GPU.
 * - Pauses when the tab is hidden; draws ONE still frame with "Reduce motion"; 30 fps + lower resolution on weak phones;
 *   falls back to a CSS gradient when WebGL is unavailable.
 */

const CYCLE = 26 // seconds per loop

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `
precision mediump float;
uniform vec2 u_res;
uniform float u_t;      // 0..2π over one cycle
uniform vec3 u_base;    // background colour
uniform vec3 u_deep;    // colour in the folds
uniform vec3 u_sheen;   // highlight colour
uniform vec3 u_glow;    // violet glow
uniform float u_sheenAmt;
uniform float u_glowAmt;

// Height of the satin at point q, and its slope (analytic derivatives = smooth lighting, no extra samples)
vec3 silk(vec2 q, float t) {
  float h = 0.0; float dx = 0.0; float dy = 0.0;
  // a slow diagonal warp so the folds bend
  float wx = q.x + 0.35 * sin(q.y * 1.3 + t);
  float dwx_dy = 0.35 * 1.3 * cos(q.y * 1.3 + t);
  // three folds of decreasing size
  float a1 = wx * 1.6 + q.y * 2.4 + 0.9 * sin(q.x * 0.9 - t);
  float da1x = 1.6 + 0.9 * 0.9 * cos(q.x * 0.9 - t);
  float da1y = 1.6 * dwx_dy + 2.4;
  h += 0.55 * sin(a1); dx += 0.55 * cos(a1) * da1x; dy += 0.55 * cos(a1) * da1y;

  float a2 = wx * -1.1 + q.y * 3.3 + 0.6 * sin(q.y * 1.7 + 2.0 * t) + t;
  float da2x = -1.1;
  float da2y = -1.1 * dwx_dy + 3.3 + 0.6 * 1.7 * cos(q.y * 1.7 + 2.0 * t);
  h += 0.28 * sin(a2); dx += 0.28 * cos(a2) * da2x; dy += 0.28 * cos(a2) * da2y;

  float a3 = q.x * 2.7 + q.y * 1.2 - t;
  h += 0.12 * sin(a3); dx += 0.12 * cos(a3) * 2.7; dy += 0.12 * cos(a3) * 1.2;
  return vec3(h, dx, dy);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 q = vec2(uv.x * (u_res.x / u_res.y), uv.y) * 1.25;
  vec3 s = silk(q, u_t);
  vec3 n = normalize(vec3(-s.y * 0.55, -s.z * 0.55, 1.0));

  vec3 L = normalize(vec3(-0.45, 0.65, 0.62));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(clamp(dot(n, H), 0.0, 1.0), 38.0);   // tight satin highlight
  float soft = pow(clamp(dot(n, H), 0.0, 1.0), 6.0);     // broad sheen around it

  vec3 col = mix(u_deep, u_base, smoothstep(0.15, 0.95, diff));
  col += u_sheen * (spec * 0.9 + soft * 0.22) * u_sheenAmt;
  // faint violet glow, strongest near the top-right
  float g = 1.0 - smoothstep(0.0, 1.2, distance(uv, vec2(0.85, 0.9)));
  col += u_glow * g * u_glowAmt * (0.6 + 0.4 * soft);
  // soft vignette keeps the edges calm behind the content
  col *= mix(1.0, 0.9, smoothstep(0.45, 1.05, distance(uv, vec2(0.5))));
  gl_FragColor = vec4(col, 1.0);
}`

type Palette = { base: number[]; deep: number[]; sheen: number[]; glow: number[]; sheenAmt: number; glowAmt: number }
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
const PALETTES: Record<'dark' | 'light', Palette> = {
  dark: { base: hex('#101116'), deep: hex('#050507'), sheen: hex('#c9cdd8'), glow: hex('#5b3dd6'), sheenAmt: 0.55, glowAmt: 0.22 },
  light: { base: hex('#f6f6f9'), deep: hex('#d9dbe3'), sheen: hex('#ffffff'), glow: hex('#b9a6ff'), sheenAmt: 0.75, glowAmt: 0.18 },
}

const isDark = () => document.documentElement.classList.contains('dark')
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
function isWeakDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 3 || !!nav.connection?.saveData
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader')
  return sh
}

export function SilkBackground() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const canvas = ref.current!
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false })
    if (!gl) {
      setFallback(true)
      return
    }
    let prog: WebGLProgram
    try {
      prog = gl.createProgram()!
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG))
      gl.linkProgram(prog)
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link')
    } catch {
      setFallback(true)
      return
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
      gl!.uniform3fv(u('u_glow'), p.glow)
      gl!.uniform1f(u('u_sheenAmt'), p.sheenAmt)
      gl!.uniform1f(u('u_glowAmt'), p.glowAmt)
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
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {fallback ? <div className="silk-fallback absolute inset-0" /> : <canvas ref={ref} className="absolute inset-0 size-full" />}
    </div>
  )
}
