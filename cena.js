// Dois elos entrelaçados, "impressos" camada por camada (WebGL puro, sem bibliotecas).
// Só desenha enquanto algo se move, para não gastar bateria.
(() => {
  const raiz = document.documentElement;
  const canvas = document.getElementById("cena");
  const botoes = [...document.querySelectorAll(".cores button")];
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }";
  const FRAG = `
precision highp float;
uniform vec2 tela; uniform float giro, topo; uniform vec3 cor;
const float BASE = -1.0, CAMADA = .075;

float elo(vec3 p, float lado) {
  p.x += lado * .97;
  p.yz = .70711 * vec2(p.y + lado * p.z, p.z - lado * p.y);  // 45 graus: os dois tocam a mesa
  p.x = max(abs(p.x) - .35, 0.);
  return length(vec2(length(p.xy) - 1., p.z)) - .33;
}
float solido(vec3 p) { return min(elo(p, 1.), elo(p, -1.)); }
float mapa(vec3 p) { return max(solido(p), max(p.z - topo, BASE - p.z)); }
float frisos(vec3 p) { return mapa(p) - .014 * abs(sin(3.14159 * (p.z - BASE) / CAMADA)); }
vec3 normal(vec3 p) {
  vec2 e = vec2(.006, 0.);
  return normalize(vec3(frisos(p + e.xyy) - frisos(p - e.xyy),
                        frisos(p + e.yxy) - frisos(p - e.yxy),
                        frisos(p + e.yyx) - frisos(p - e.yyx)));
}
float sombra(vec3 p, vec3 l) {
  float t = .06, s = 1.;
  for (int i = 0; i < 28; i++) {
    float d = mapa(p + l * t);
    s = min(s, 9. * d / t);
    t += clamp(d, .03, .4);
    if (s < .01 || t > 5.) break;
  }
  return clamp(s, 0., 1.);
}
void main() {
  float px = 1. / min(tela.x / 5.5, tela.y / 4.1);
  vec2 uv = (gl_FragCoord.xy - .5 * tela) * px;
  float cg = cos(giro), sg = sin(giro);
  vec3 dir = vec3(sg * .86, cg * .86, -.51);
  vec3 lado = vec3(cg, -sg, 0.);
  vec3 cima = cross(lado, dir);
  vec3 ro = lado * uv.x + cima * uv.y - dir * 5.;
  vec3 luz = normalize(-lado * .55 - dir * .35 + vec3(0., 0., 1.));

  float t = 0., perto = 9., tp = 0.;
  for (int i = 0; i < 90; i++) {
    float d = mapa(ro + dir * t);
    if (d < perto) { perto = d; tp = t; }
    if (d < .002 || t > 10.) break;
    t += d;
  }
  float cobre = 1. - smoothstep(.002, .002 + px * 1.2, perto);

  // sombra na mesa
  vec3 chao = ro + dir * ((BASE - ro.z) / dir.z);
  float a = 0.;
  if (cobre < 1. && length(chao.xy) < 5.) a = .3 * (1. - sombra(chao, luz));
  a *= smoothstep(0., .14, .5 - abs(gl_FragCoord.x / tela.x - .5));  // some antes da borda
  vec4 saida = vec4(vec3(.03, .07, .12) * a, a);

  if (cobre > 0.) {
    vec3 p = ro + dir * tp, n = normal(p);
    float dif = max(dot(n, luz), 0.) * sombra(p + n * .03, luz);
    float brilho = pow(max(dot(n, normalize(luz - dir)), 0.), 38.);
    vec3 c = cor * (.46 + .26 * n.z + .62 * dif) + .22 * brilho * dif;
    if (topo < 1.04) c = mix(c, vec3(1., .93, .78), .65 * smoothstep(topo - .07, topo, p.z));
    saida = mix(saida, vec4(min(c, 1.), 1.), cobre);
  }
  gl_FragColor = saida;
}`;

  let desenhar = () => {}, imprimir = () => {};

  const gl = canvas.getContext("webgl", { alpha: true, antialias: false });
  const prog = gl && montar();
  if (prog) iniciar();
  else {
    canvas.hidden = true;
    document.getElementById("reserva").removeAttribute("hidden");
  }

  function montar() {
    const p = gl.createProgram();
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, fonte);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) return p;
    console.error(gl.getProgramInfoLog(p));
    return null;
  }

  function iniciar() {
    const REPOUSO = 0.62, DURACAO = 2800;
    const u = {};
    let giro = REPOUSO, topo = 1.1, quadro = 0, inicio = 0, giroInicial = 0, animando = false;

    function preparar(p) {
      gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(p, "a");
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      for (const n of ["tela", "giro", "topo", "cor"]) u[n] = gl.getUniformLocation(p, n);
    }
    preparar(prog);

    function pintar(agora) {
      quadro = 0;
      if (animando) {
        const k = Math.min(Math.max((agora - inicio) / DURACAO, 0), 1);
        topo = -1 + 2.1 * k;
        if (giroInicial !== null) giro = REPOUSO + (giroInicial - REPOUSO) * Math.pow(1 - k, 3);
        animando = k < 1;
      }
      const hex = getComputedStyle(raiz).getPropertyValue("--peca").trim();
      const cor = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.tela, canvas.width, canvas.height);
      gl.uniform1f(u.giro, giro);
      gl.uniform1f(u.topo, topo);
      gl.uniform3fv(u.cor, cor);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (animando) desenhar();
    }
    desenhar = () => { if (!quadro) quadro = requestAnimationFrame(pintar); };
    imprimir = () => {
      if (!calmo) { animando = true; inicio = performance.now(); giroInicial = giro + 1.1; }
      desenhar();
    };

    new ResizeObserver(() => {
      const e = Math.min(devicePixelRatio || 1, 2, 1400 / Math.max(canvas.clientWidth, 1));
      canvas.width = Math.round(canvas.clientWidth * e);
      canvas.height = Math.round(canvas.clientHeight * e);
      desenhar();
    }).observe(canvas);

    let x = null;
    canvas.onpointerdown = (e) => { x = e.clientX; giroInicial = null; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = (e) => {
      if (x === null) return;
      giro += (e.clientX - x) * 0.009;
      x = e.clientX;
      desenhar();
    };
    canvas.onpointerup = canvas.onpointercancel = () => { x = null; };

    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => {
      const p = montar();
      if (p) { preparar(p); desenhar(); }
    });
    imprimir();
  }

  for (const b of botoes) {
    b.onclick = () => {
      raiz.dataset.cor = b.dataset.cor;
      for (const o of botoes) o.setAttribute("aria-pressed", o === b);
      imprimir();
    };
  }
})();
