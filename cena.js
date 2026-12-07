// A logo ELO em 3D, impressa camada por camada (WebGL puro, sem bibliotecas).
// O volume nasce do próprio desenho da logo (#elo no index.html).
// Toque na logo para imprimir de novo; arraste para girar.
// Só desenha enquanto algo se move, para não gastar bateria.
(() => {
  const canvas = document.getElementById("cena");
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, stencil: true });
  if (!gl) return;

  // Medidas na unidade do desenho da logo
  const CENTRO = 234, BASE = 190.8, ALTURA = 126, FUNDO = 18, CAMADA = 4.2;
  const REPOUSO = -0.28, IMPRESSAO = 4200, SAIDA = 700;

  const VERT = `
attribute vec3 pos, nor;
uniform float giro; uniform vec3 desloc;
varying vec3 vp, vn;
vec3 rodar(vec3 p) {
  float c = cos(giro), s = sin(giro);
  p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
  return vec3(p.x, .976 * p.y - .218 * p.z, .976 * p.z + .218 * p.y);
}
void main() {
  vp = pos; vn = rodar(nor);
  vec3 q = rodar(pos + desloc);
  float w = 1. - q.z / 1100.;
  gl_Position = vec4(q.x / 200., (q.y + 32.) / 109. - w, -q.z / 500. * w, w);
}`;
  const FRAG = `
precision highp float;
uniform vec4 cor; uniform float topo, modo;
varying vec3 vp, vn;
void main() {
  if (modo < .5) { gl_FragColor = vec4(cor.rgb * cor.a, cor.a); return; }
  vec3 n = normalize(vn), luz = normalize(vec3(-.45, .55, .75));
  if (modo < 1.5) {
    if (vp.y > topo) discard;
    float f = fract(vp.y / ${CAMADA.toFixed(2)}) - .5;       // cada camada é um cordão arredondado
    n = normalize(n + vec3(0., f * .62 * (1. - abs(n.y)), 0.));
  }
  float d = max(dot(n, luz), 0.);
  vec3 c = mix(cor.rgb * vec3(.40, .30, .62), cor.rgb, smoothstep(.0, .72, d));
  if (modo > 1.5) c += .5 * pow(d, 12.);
  else c = mix(c, vec3(1., .86, .55), .8 * smoothstep(topo - 7., topo, vp.y) * step(topo, ${ALTURA.toFixed(1)}));
  gl_FragColor = vec4(min(c, 1.) * cor.a, cor.a);
}`;

  // ---------- geometria ----------
  // Transforma o desenho em contornos: retas viram um trecho; curvas, 48.
  const contornos = document.getElementById("elo").getAttribute("d").split("Z").filter(Boolean).map((sub) => {
    const pts = [];
    let x = 0, y = 0;
    for (const [, cmd, args] of sub.matchAll(/([MHVLCA])([^MHVLCA]*)/g)) {
      const n = args.trim().split(/[\s,]+/).map(Number);
      const x0 = x, y0 = y;
      if (cmd === "H") x = n[0];
      else if (cmd === "V") y = n[0];
      else [x, y] = n.slice(-2);
      if (cmd === "C" || cmd === "A") {
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute("d", `M${x0} ${y0}${cmd}${args}`);
        const total = p.getTotalLength();
        for (let i = 1; i < 48; i++) {
          const q = p.getPointAtLength((total * i) / 48);
          pts.push([q.x, q.y]);
        }
      }
      pts.push([x, y]);
    }
    return pts.map(([a, b]) => [a - CENTRO, BASE - b]);
  });

  const dados = [];
  const ponto = (p, n) => dados.push(...p, ...n);
  const quad = (a, b, c, d, n) => [a, b, c, a, c, d].forEach((p) => ponto(p, n));
  const marcar = (f) => { const inicio = dados.length / 6; f(); return [inicio, dados.length / 6 - inicio]; };

  const paredes = marcar(() => {
    for (const c of contornos) {
      const pares = c.map((a, i) => [a, c[(i + 1) % c.length]]);
      const sinal = Math.sign(pares.reduce((s, [a, b]) => s + a[0] * b[1] - b[0] * a[1], 0));
      for (const [a, b] of pares) {
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
        if (l < 0.01) continue;
        quad([...a, -FUNDO], [...b, -FUNDO], [...b, FUNDO], [...a, FUNDO], [(sinal * dy) / l, (-sinal * dx) / l, 0]);
      }
    }
  });
  const frentes = contornos.map((c) => marcar(() => c.forEach((p) => ponto([...p, FUNDO], [0, 0, 1]))));
  const tampa = marcar(() => quad([-200, -5, FUNDO], [200, -5, FUNDO], [200, 135, FUNDO], [-200, 135, FUNDO], [0, 0, 1]));
  const mesa = marcar(() => quad([-172, -.6, -44], [172, -.6, -44], [172, -.6, 44], [-172, -.6, 44], [0, 1, 0]));
  const perfil = (pts) => marcar(() => {
    for (let k = 0; k < pts.length - 1; k++) {
      const [r0, y0] = pts[k], [r1, y1] = pts[k + 1];
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12, b = ((i + 1) * Math.PI) / 12, m = (a + b) / 2, l = Math.hypot(r1 - r0, y1 - y0);
        const v = (r, y, t) => [r * Math.cos(t), y, r * Math.sin(t)];
        quad(v(r0, y0, a), v(r0, y0, b), v(r1, y1, b), v(r1, y1, a),
          [(Math.cos(m) * (y1 - y0)) / l, (r0 - r1) / l, (Math.sin(m) * (y1 - y0)) / l]);
      }
    }
  });
  const bico = perfil([[0, 0], [1.8, 0], [7, 9], [7, 16], [0, 16]]);
  const corpo = perfil([[0, 16], [12, 16], [12, 30], [0, 30]]);
  const tubo = perfil([[5, 30], [5, 48], [0, 48]]);

  // Trechos em que a altura y corta a logo: é a camada que está sendo impressa
  function corte(y) {
    const faixas = [];
    for (const c of contornos) {
      const xs = [];
      c.forEach((a, i) => {
        const b = c[(i + 1) % c.length];
        if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      });
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) faixas.push([xs[i], xs[i + 1]]);
    }
    return faixas;
  }

  // ---------- WebGL ----------
  const u = {};
  let fixo, movel, atributos;

  function preparar() {
    const p = gl.createProgram();
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, fonte);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(p)); return false; }
    gl.useProgram(p);
    for (const n of ["giro", "desloc", "cor", "topo", "modo"]) u[n] = gl.getUniformLocation(p, n);
    atributos = ["pos", "nor"].map((n) => gl.getAttribLocation(p, n));
    atributos.forEach((a) => gl.enableVertexAttribArray(a));
    fixo = gl.createBuffer();
    movel = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, fixo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dados), gl.STATIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
    return true;
  }
  function usar(buffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    atributos.forEach((a, i) => gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, i * 12));
  }
  function pintar(parte, modo, cor, tipo = gl.TRIANGLES) {
    gl.uniform1f(u.modo, modo);
    gl.uniform4fv(u.cor, cor);
    gl.drawArrays(tipo, ...parte);
  }
  // Face da frente: o stencil recorta a letra com exatidão, sem triangular
  function frente(modo, cor) {
    gl.enable(gl.STENCIL_TEST);
    for (const f of frentes) {
      gl.colorMask(false, false, false, false);
      gl.depthMask(false);
      gl.disable(gl.DEPTH_TEST);
      gl.stencilFunc(gl.ALWAYS, 0, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT);
      pintar(f, 0, cor, gl.TRIANGLE_FAN);
      gl.colorMask(true, true, true, true);
      if (modo) { gl.enable(gl.DEPTH_TEST); gl.depthMask(true); }
      gl.stencilFunc(gl.NOTEQUAL, 0, 255);
      gl.stencilOp(gl.ZERO, gl.ZERO, gl.ZERO);
      pintar(tampa, modo, cor);
    }
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
  }

  // ---------- animação ----------
  let giro = REPOUSO, alvo = REPOUSO, inicio = null, quadro = 0, anterior = 0, dedo = null;

  function cena(agora) {
    quadro = 0;
    const dt = Math.min(agora - anterior, 50);
    anterior = agora;
    giro += (alvo - giro) * (1 - Math.exp(-dt / (dedo ? 40 : 420)));

    let topo = ALTURA + 1, saida = 1;
    if (inicio !== null) {
      const t = Math.max(agora - inicio, 0);
      if (t < IMPRESSAO) topo = (ALTURA * t) / IMPRESSAO;
      saida = Math.min(Math.max((t - IMPRESSAO) / SAIDA, 0), 1);
      if (saida === 1) inicio = null;
    }
    const imprimindo = topo < ALTURA;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    usar(fixo);
    gl.uniform1f(u.giro, giro);
    gl.uniform1f(u.topo, topo);
    gl.uniform3f(u.desloc, 0, 0, 0);

    gl.disable(gl.DEPTH_TEST);
    pintar(mesa, 0, [1, 1, 1, .13]);
    if (imprimindo) frente(0, [1, 1, 1, .2]);   // prévia da peça, como no fatiador
    gl.enable(gl.DEPTH_TEST);
    pintar(paredes, 1, [.74, .50, .95, 1]);
    frente(1, [1, 1, 1, 1]);

    if (saida < 1) {
      const faixas = corte(Math.min(Math.max(topo, 4), ALTURA - 2));
      if (imprimindo) {
        const v = [];
        for (const [a, b] of corte(topo)) {
          for (const [x, z] of [[a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1]]) v.push(x, topo, z * FUNDO, 0, 1, 0);
        }
        usar(movel);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
        pintar([0, v.length / 6], 0, [1, .9, .66, 1]);
        usar(fixo);
      }
      const min = Math.min(...faixas.map((f) => f[0])), max = Math.max(...faixas.map((f) => f[1]));
      const vai = Math.abs((((Math.min(topo, ALTURA) / ALTURA) * 10) % 2) - 1);
      const alfa = 1 - saida;
      gl.uniform3f(u.desloc, min + (max - min) * vai, Math.min(topo, ALTURA) + .5 + 45 * saida * saida, 0);
      pintar(tubo, 2, [.62, .60, .72, alfa]);
      pintar(corpo, 2, [.80, .78, .90, alfa]);
      pintar(bico, 2, [1, .74, .30, alfa]);
    }
    if (inicio !== null || dedo || Math.abs(alvo - giro) > .002) pedir();
  }
  function pedir() {
    if (quadro) return;
    quadro = requestAnimationFrame(cena);
  }
  function imprimir() {
    if (!calmo) { inicio = performance.now(); giro = 0.45; }
    pedir();
  }

  if (!preparar()) return;
  canvas.parentElement.classList.add("em3d");

  new ResizeObserver(() => {
    const e = Math.min(devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(canvas.clientWidth * e);
    canvas.height = Math.round(canvas.clientHeight * e);
    pedir();
  }).observe(canvas);

  canvas.onpointerdown = (e) => { dedo = { x: e.clientX, andou: 0 }; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => {
    if (!dedo) return;
    const dx = e.clientX - dedo.x;
    dedo.x = e.clientX;
    dedo.andou += Math.abs(dx);
    alvo = Math.min(Math.max(alvo + dx * 0.007, -1.1), 1.1);
    pedir();
  };
  const soltar = (toque) => {
    if (!dedo) return;
    const parado = dedo.andou < 6;
    dedo = null;
    alvo = REPOUSO;
    if (toque && parado && inicio === null) imprimir();
    else pedir();
  };
  canvas.onpointerup = () => soltar(true);
  canvas.onpointercancel = () => soltar(false);

  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => { if (preparar()) pedir(); });
  imprimir();
})();
