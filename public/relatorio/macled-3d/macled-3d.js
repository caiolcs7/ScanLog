/* Stoq · MACLED em 3D (galpão das ruas LD1–LD4).
   Tudo é gerado em código: porta-paletes, caixas, texturas (concreto, bloco, laje nervurada, MDF, papelão),
   ambiente de luz (HDR gerado + luminárias redondas) e etiquetas. Os produtos vêm de dados.json
   (API do Protheus: saldo e endereço LD) e são atualizados ao abrir pela mesma API.
   Planta (vídeo do caio, 29/12): porão em L, cada LD é um corredor (E = estante da esquerda, D = da direita), começa no LD1
   (portão de entrada) e acaba no LD4 (na veneziana). Cada quadrado é uma coluna (C01…), cada andar
   uma prateleira (P01 embaixo). LD1 e LD2 com longarina laranja e MDF; LD3 e LD4 com longarina amarela.
   Técnicas de jogo: luz do piso assada com sombra das estantes, AO de contato, uma luz com sombra (sol da porta) em mapa
   estático, instâncias para tudo que repete, atlas único de etiquetas, desenho só quando algo muda. */
import * as T from '../vendor/three.module.min.js';
import { RoomEnvironment, EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, SMAAPass, ShaderPass, BufferGeometryUtils } from '../vendor/three-addons.js';

const $ = (id) => document.getElementById(id);
/* proteção de GPU: em placas/drivers do Windows (Direct3D) um único NaN/Inf num pixel do HDR se espalha pelo reflexo
   e a tela fica toda branca. Todo material passa a limpar a cor (NaN/Inf viram 0, teto 64) e o ambiente lido também. */
{
  const C = T.ShaderChunk, SAFE_FN = 'vec3 mlSafe(vec3 c){uvec3 b=floatBitsToUint(c)&uvec3(0x7f800000u);c=mix(c,vec3(0.0),vec3(equal(b,uvec3(0x7f800000u))));return clamp(c,0.0,64.0);}\n';
  C.common = C.common + '\n' + SAFE_FN;
  C.opaque_fragment = C.opaque_fragment.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', 'gl_FragColor = vec4( mlSafe( outgoingLight ), clamp( diffuseColor.a, 0.0, 1.0 ) );');
  C.envmap_physical_pars_fragment = C.envmap_physical_pars_fragment.replace('return PI * envMapColor.rgb * envMapIntensity;', 'return PI * mlSafe( envMapColor.rgb ) * envMapIntensity;').replace('return envMapColor.rgb * envMapIntensity;', 'return mlSafe( envMapColor.rgb ) * envMapIntensity;');
}
/* modo seguro: se a placa de vídeo derrubou o 3D uma vez nesta aba, volta sem sombras, sem sonda HDR e sem pós */
const SAFE = /[?&]seguro\b/.test(location.search) || sessionStorage.getItem('ml3d-safe') === '1';
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH = matchMedia('(pointer: coarse)').matches;
const API = 'https://pygedyytlcplfweibenv.supabase.co/rest/v1/rpc/protheus_consulta';
const KEY = 'sb_publishable_Wo0BJpc1B3O8Feog9to3yQ_PcBZfNcQ';
/* a abertura (abertura.js) mostra o progresso e os erros */
const LD = window.ML_LOAD || { set() {}, fail() {}, done() { $('load')?.classList.add('out'); } };
function prog(p, s) { LD.set(p, s); }
const nf = (v, d) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: d == null ? 3 : d });

/* ===================== planta do porão (metros; x = da esquerda p/ direita de quem entra, z = para o fundo, frente em z=0) =====================
   Desenho do caio (29/12) + vídeo desvirado: entra pelo portão de correr embaixo; à esquerda o LD1 (laranja, olha para o corredor),
   atrás dele um corredor com o LD4 na parede esquerda; à direita o LD2 (laranja), que sobe até o LD4 da parede do fundo;
   na parede da frente, à direita da entrada, o LD3; depois a estante cinza; à direita um "quadrado" com LD4 nos 3 lados
   e, no fundo à direita, o LD4 com as colunas 01 a 12 na parede. Medidas estimadas.
   Cada estante é desenhada no seu sistema local (colunas para -z, frente em x) e girada para o lugar (rot). */
const BW = 2.0, RD = 1.0, CH = 3.5, RH = 3.0; // largura do quadrado (coluna), profundidade, pé-direito, altura do porta-palete
const HALLX = 23.0, HALLZ = -15.0;
const DOOR = { x0: 5.3, x1: 6.95 }; // entrada: portão de correr (galpão), entre o LD1 e o LD3
/* estante ao longo de z (colunas indo para o fundo), frente em xf, f = +1 olha para +x */
function zl(o) { return Object.assign({ rot: 0, tx: 0, tz: 0, x0: o.f > 0 ? o.xf - RD : o.xf, x1: o.f > 0 ? o.xf : o.xf + RD, col0: 1 }, o); }
/* estante ao longo de x (colunas indo para a direita), frente em zf, f = +1 olha para a frente (+z) */
function xl(o) { return Object.assign({ rot: -Math.PI / 2, tx: o.xs, tz: 0, z0: 0, x0: o.f > 0 ? o.zf - RD : o.zf, x1: o.f > 0 ? o.zf : o.zf + RD, col0: 1 }, o); }
const LINES = [
  zl({ id: 'LD4W', xf: 1.1, f: 1, z0: -2.0, nb: 5, bw: 2.14, n: 5, beam: 'ye', rua: 'LD4', lado: null }),
  zl({ id: 'LD1E', xf: 5.2, f: 1, z0: -2.0, nb: 5, n: 5, beam: 'or', rua: 'LD1', lado: 'E' }),
  zl({ id: 'LD2D', xf: 8.8, f: -1, z0: -5.2, nb: 4, bw: 2.17, n: 4, beam: 'or', rua: 'LD2', lado: 'D' }),
  xl({ id: 'LD4NL', zf: -13.9, f: 1, xs: 1.2, nb: 3, bw: 2.4, n: 5, beam: 'ye', rua: 'LD4', lado: null }),
  xl({ id: 'LD3D', zf: -3.3, f: -1, xs: 7.7, nb: 4, bw: 2.4, n: 4, beam: 'ye', rua: 'LD3', lado: 'D' }),
  xl({ id: 'LD4S', zf: -3.3, f: -1, xs: 19.8, nb: 1, bw: 2.2, n: 4, beam: 'ye', rua: 'LD4', lado: null }),
  zl({ id: 'LD4D', xf: 22.0, f: -1, z0: -2.5, nb: 4, bw: 2.15, n: 3, beam: 'ye', rua: 'LD4', lado: 'D', col0: 6 }),
  xl({ id: 'LD4B', zf: -7.6, f: -1, xs: 14.6, nb: 3, bw: 2.5, n: 5, beam: 'ye', rua: 'LD4', lado: null }),
  zl({ id: 'LD4DN', xf: 22.0, f: -1, z0: -11.1, nb: 1, bw: 2.8, n: 5, beam: 'ye', rua: 'LD4', lado: null }),
  xl({ id: 'LD4E', zf: -13.9, f: 1, xs: 9.8, nb: 5, bw: 2.4, n: 5, beam: 'ye', rua: 'LD4', lado: 'E' }),
];
LINES.forEach((L) => { L.bw = L.bw || BW; L.z1 = L.z0 - L.nb * L.bw; L.c = Math.cos(L.rot); L.s = Math.sin(L.rot); });
/* local -> mundo */
function wx(L, x, z) { return [L.tx + x * L.c + z * L.s, L.tz - x * L.s + z * L.c]; }
function tr(L, t) { const [x, z] = wx(L, t[0], t[2]); const o = t.slice(); o[0] = x; o[2] = z; o[6] = (t[6] || 0) + L.rot; return o; }
function lineBox(L, m) { m = m || 0; const a = wx(L, L.x0 - m, L.z0 + m), b = wx(L, L.x1 + m, L.z1 - m); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; }
const PILLARS = [[7.0, -9.4], [19.5, -11.7], [17.0, -6.35], [20.3, -6.35]]; // o do corredor do LD1/LD2 (caio 29/12)
const START = { x: 6.15, z: -0.7, yaw: 0, pitch: -0.05 };
function levelY(L, k) { return 0.11 + k * ((RH - 0.11) / L.n); } // topo do deck da prateleira k (0 = P01)
function levelGap(L) { return (RH - 0.11) / L.n; }
function lineFor(rua, lado) { return LINES.find((l) => l.rua === rua && l.lado === lado) || LINES.find((l) => l.rua === rua && l.lado) || LINES.find((l) => l.rua === rua); }
function parseAd(a) {
  const m = /^(LD\d)A(\d)(?:C(\d+)|([A-Z]+))([EDC])P(\d+)$/.exec(a);
  if (!m) return null;
  return { rua: m[1], col: m[3] ? +m[3] : 0, arm: !!m[4], lado: m[5], p: +m[6] };
}
function slotOf(a) {
  const o = parseAd(a); if (!o) return null;
  const L = lineFor(o.rua, o.lado); if (!L) return null;
  if (o.arm) return { a, o, L, arm: true };
  const bay = Math.min(L.nb, Math.max(1, o.col - L.col0 + 1)) - 1;
  const k = Math.min(L.n, Math.max(1, o.p)) - 1;
  return { a, o, L, bay, k };
}
function bayZ(L, b) { return L.z0 - (b + 0.5) * L.bw; }
function frontX(L) { return L.f > 0 ? L.x1 : L.x0; }
const LADO = { E: 'lado esquerdo', D: 'lado direito', C: 'centro' };
function adText(a) { const o = parseAd(a); if (!o) return a; return o.rua + ' · ' + (o.arm ? 'Armário' : 'Coluna ' + String(o.col).padStart(2, '0')) + ' · Prateleira ' + o.p + ' · ' + LADO[o.lado]; }

/* ===================== dados ===================== */
let DATA = { t: null, it: {}, ad: {} };
async function loadData() {
  const r = await fetch('dados.json', { cache: 'no-cache' });
  DATA = await r.json();
}
/* atualiza saldo e endereços pela API (mesma regra do gerador: API manda; sem endereço na API, fica o da planilha) */
async function refreshLive() {
  const codes = Object.keys(DATA.it);
  if (!codes.length) return false;
  const r = await fetch(API, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_codigos: codes.slice(0, 500) }) });
  if (!r.ok) return false;
  const rows = await r.json();
  const before = JSON.stringify(DATA.ad);
  const plan = {}; // linhas de planilha (fonte 1) continuam valendo para quem não tem endereço na API
  for (const [a, l] of Object.entries(DATA.ad)) for (const x of l) if (x[2] === 1) (plan[x[0]] ||= []).push([a, x[1]]);
  const ad = {};
  for (const p of rows) {
    const it = DATA.it[p.codigo]; if (!it) continue;
    it[2] = +p.saldo_estoque;
    if (!(p.saldo_estoque > 0)) continue;
    const lds = (p.enderecos || []).filter((e) => /^LD\d/.test(e.endereco || ''));
    if (lds.length) for (const e of lds) (ad[e.endereco] ||= []).push([p.codigo, +e.qtd, 0]);
    else if (!(p.enderecos || []).length && plan[p.codigo]) for (const [a, q] of plan[p.codigo]) (ad[a] ||= []).push([p.codigo, q, 1]);
  }
  for (const l of Object.values(ad)) l.sort((x, y) => (x[0] < y[0] ? -1 : 1));
  DATA.ad = ad; DATA.t = new Date().toISOString();
  return JSON.stringify(ad) !== before;
}

/* ===================== renderizador, cena, câmera ===================== */
const cv = $('cv');
function fatal(msg, d) { LD.fail(msg, d); }
let R;
for (const pp of SAFE ? ['default', 'low-power'] : ['high-performance', 'default', 'low-power']) {
  try { R = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: pp, stencil: false }); break; } catch (e) { console.warn('WebGL ' + pp, e); }
}
if (!R) {
  const gl1 = (() => { try { return !!document.createElement('canvas').getContext('webgl'); } catch { return false; } })();
  fatal('O Chrome bloqueou o 3D neste site (isso acontece depois que a placa de vídeo trava). Feche todas as janelas do Chrome e abra de novo.', gl1 ? 'WebGL 2 indisponível' : 'WebGL indisponível');
  throw new Error('sem WebGL');
}
/* a placa de vídeo derrubou o 3D (tela branca/preta): reabre sozinho no modo seguro; se cair de novo, explica */
let lostOnce = false;
cv.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); if (lostOnce) return; lostOnce = true;
  if (SAFE) { fatal('A placa de vídeo deste computador parou o 3D. Feche outras abas pesadas e recarregue a página.'); return; }
  sessionStorage.setItem('ml3d-safe', '1'); fatal('Reabrindo o 3D no modo seguro…'); setTimeout(() => location.reload(), 900);
}, false);
cv.addEventListener('webglcontextrestored', () => location.reload(), false);
/* GPU fraca (integrada/celular): começa no modo leve */
const GPU = (() => { try { const g = R.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; } catch { return ''; } })();
const WEAK = TOUCH || /SwiftShader|llvmpipe|Mali|Adreno|PowerVR|Intel\(R\) (HD|UHD)|Intel HD|Microsoft Basic/i.test(GPU) || (navigator.hardwareConcurrency || 8) <= 4;
R.outputColorSpace = T.SRGBColorSpace;
R.toneMapping = T.ACESFilmicToneMapping; // ACES Filmic, como nos jogos
R.toneMappingExposure = 1.15;
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
const ANISO = Math.min(8, R.capabilities.getMaxAnisotropy());
const S = new T.Scene();
S.background = new T.Color(0x0f1113);
S.fog = new T.Fog(0x1a1c1f, 24, 58);
const cam = new T.PerspectiveCamera(66, 1, 0.05, 120);
/* alta só em placa de vídeo dedicada; o resto abre no leve (dá para trocar no menu) */
const STRONG = !TOUCH && /NVIDIA|GeForce|Quadro|RTX|GTX|Radeon RX|Radeon Pro|Apple M\d/i.test(GPU);
/* sem placa de vídeo (Chrome desenhando no processador): resolução menor e sem efeitos, para continuar andando liso */
const SOFT = /SwiftShader|llvmpipe|Software|Microsoft Basic/i.test(GPU);
const LITE = SAFE || SOFT;
let quality = STRONG && !WEAK && !LITE ? 'a' : 'b';
if (!STRONG) R.shadowMap.type = T.PCFShadowMap;
if (LITE) R.shadowMap.enabled = false;

/* ===================== texturas geradas ===================== */
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function cvs(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
function tex(c, srgb, rx, ry) { const t = new T.CanvasTexture(c); t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = ANISO; if (rx) t.repeat.set(rx, ry || rx); return t; }
function nrm(src, st) {
  const w = src.width, h = src.height, g = src.getContext('2d').getImageData(0, 0, w, h).data;
  return cvs(w, h, (cx) => {
    const o = cx.createImageData(w, h), d = o.data;
    const H = (x, y) => g[(((y + h) % h) * w + ((x + w) % w)) * 4];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * st / 255, dy = (H(x, y + 1) - H(x, y - 1)) * st / 255, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    cx.putImageData(o, 0, 0);
  });
}
function grain(g, w, h, a, b, n) { const im = g.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const v = (rnd() - 0.5) * n; d[i] = Math.max(0, Math.min(255, d[i] + v * a)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + v * a)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + v * b)); } g.putImageData(im, 0, 0); }
function blotch(g, w, h, n, col, rmin, rmax, amax) { for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, r = rmin + rnd() * (rmax - rmin), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col.replace('A', (rnd() * amax).toFixed(3))); gr.addColorStop(1, col.replace('A', '0')); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }

function makeTextures() {
  const X = {};
  /* piso de concreto alisado, gasto, com manchas e juntas */
  const fc = cvs(1024, 1024, (g, w, h) => {
    g.fillStyle = '#8d8b86'; g.fillRect(0, 0, w, h);
    blotch(g, w, h, 140, 'rgba(60,58,54,A)', 30, 180, 0.16);
    blotch(g, w, h, 90, 'rgba(190,186,178,A)', 20, 140, 0.16);
    blotch(g, w, h, 30, 'rgba(40,36,30,A)', 6, 40, 0.25);
    grain(g, w, h, 1, 1, 34);
    g.strokeStyle = 'rgba(40,40,40,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 1); g.lineTo(w, 1); g.moveTo(1, 0); g.lineTo(1, h); g.stroke();
    for (let i = 0; i < 7; i++) { g.strokeStyle = 'rgba(35,33,30,' + (0.12 + rnd() * 0.25) + ')'; g.lineWidth = 0.8 + rnd(); let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 14; j++) { x += (rnd() - 0.5) * 50; y += (rnd() - 0.3) * 40; g.lineTo(x, y); } g.stroke(); }
  });
  const fh = cvs(512, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); grain(g, w, h, 1, 1, 60); blotch(g, w, h, 60, 'rgba(255,255,255,A)', 10, 60, 0.2); });
  const fr = cvs(512, 512, (g, w, h) => { g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, w, h); blotch(g, w, h, 80, 'rgba(70,70,70,A)', 20, 120, 0.35); grain(g, w, h, 1, 1, 40); });
  X.floor = tex(fc, true, 1, 1); X.floorN = tex(nrm(fh, 1.2), false, 1, 1); X.floorR = tex(fr, false, 1, 1);
  /* parede de bloco pintado de branco, com faixa vinho embaixo (como nas fotos) */
  const wc = cvs(1024, 1024, (g, w, h) => {
    g.fillStyle = '#d9d7d0'; g.fillRect(0, 0, w, h);
    const bh = 128, bw = 256;
    for (let r = 0; r < h / bh; r++) for (let c = -1; c < w / bw + 1; c++) { const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh; const v = 196 + rnd() * 30 | 0; g.fillStyle = 'rgba(' + v + ',' + (v - 1) + ',' + (v - 6) + ',.55)'; g.fillRect(x + 5, y + 5, bw - 10, bh - 10); }
    g.strokeStyle = '#a9a69d'; g.lineWidth = 8;
    for (let r = 0; r <= h / bh; r++) { g.beginPath(); g.moveTo(0, r * bh); g.lineTo(w, r * bh); g.stroke(); }
    for (let r = 0; r < h / bh; r++) for (let c = 0; c <= w / bw; c++) { const x = c * bw + (r % 2 ? bw / 2 : 0); g.beginPath(); g.moveTo(x, r * bh); g.lineTo(x, r * bh + bh); g.stroke(); }
    blotch(g, w, h, 40, 'rgba(110,100,85,A)', 20, 160, 0.12);
    grain(g, w, h, 1, 1, 22);
  });
  X.wall = tex(wc, true, 1, 1);
  X.pillar = tex(cvs(256, 1024, (g, w, h) => { g.fillStyle = '#cfccc4'; g.fillRect(0, 0, w, h); blotch(g, w, h, 40, 'rgba(120,112,100,A)', 10, 80, 0.14); const gr = g.createLinearGradient(0, h * 0.86, 0, h); gr.addColorStop(0, 'rgba(70,62,52,0)'); gr.addColorStop(1, 'rgba(70,62,52,.55)'); g.fillStyle = gr; g.fillRect(0, h * 0.86, w, h * 0.14); for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(90,86,80,.18)'; g.fillRect(0, rnd() * h, w, 2); } grain(g, w, h, 1, 1, 22); }), true, 1, 1);
  X.wallN = tex(nrm(cvs(256, 256, (g, w, h) => { g.fillStyle = '#909090'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a5a5a'; for (let r = 0; r < 8; r++) { g.fillRect(0, r * 32, w, 2); for (let c = 0; c <= 4; c++) g.fillRect(c * 64 + (r % 2 ? 32 : 0), r * 32, 2, 32); } grain(g, w, h, 1, 1, 50); }), 2.2), false, 1, 1);
  /* laje nervurada: vigotas de concreto e lajotas brancas */
  const cc = cvs(512, 512, (g, w, h) => {
    g.fillStyle = '#e4e2dc'; g.fillRect(0, 0, w, h);
    blotch(g, w, h, 40, 'rgba(120,115,105,A)', 20, 120, 0.12);
    g.fillStyle = '#6f6d69'; g.fillRect(0, 0, w, 54);
    const gr = g.createLinearGradient(0, 54, 0, 90); gr.addColorStop(0, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 54, w, 36);
    grain(g, w, h, 1, 1, 26);
  });
  X.ceil = tex(cc, true, 1, 1);
  X.ceilN = tex(nrm(cvs(64, 256, (g, w, h) => { g.fillStyle = '#c0c0c0'; g.fillRect(0, 0, w, h); g.fillStyle = '#303030'; g.fillRect(0, 0, w, 26); g.fillStyle = '#707070'; g.fillRect(0, 26, w, 4); }), 4), false, 1, 1);
  /* montante azul com furos de encaixe */
  const uc = cvs(64, 512, (g, w, h) => {
    g.fillStyle = '#1f4c9c'; g.fillRect(0, 0, w, h); grain(g, w, h, 0.6, 1, 22);
    g.fillStyle = '#0b1220';
    for (let y = 6; y < h; y += 16) { g.beginPath(); g.ellipse(w * 0.5, y + 4, 5, 6, 0, 0, Math.PI * 2); g.fill(); g.fillRect(w * 0.5 - 3, y + 4, 6, 7); }
  });
  X.up = tex(uc, true, 1, 1); X.upN = tex(nrm(cvs(64, 512, (g, w, h) => { g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, w, h); g.fillStyle = '#101010'; for (let y = 6; y < h; y += 16) g.fillRect(w * 0.5 - 5, y, 10, 11); }), 3), false, 1, 1);
  /* MDF / aglomerado */
  const mc = cvs(512, 512, (g, w, h) => { g.fillStyle = '#c7a77c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = rnd(); g.fillStyle = v < 0.5 ? 'rgba(120,88,52,.35)' : 'rgba(232,210,170,.35)'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 4, 1 + rnd() * 2); } blotch(g, w, h, 30, 'rgba(70,50,30,A)', 20, 90, 0.18); });
  X.mdf = tex(mc, true, 1, 1);
  /* madeira de palete */
  const pc = cvs(256, 256, (g, w, h) => { g.fillStyle = '#8f7650'; g.fillRect(0, 0, w, h); for (let i = 0; i < 120; i++) { g.strokeStyle = 'rgba(' + (60 + rnd() * 40 | 0) + ',' + (44 + rnd() * 30 | 0) + ',24,' + (0.2 + rnd() * 0.3) + ')'; g.lineWidth = 0.6 + rnd() * 1.4; const y = rnd() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w / 3, y + (rnd() - 0.5) * 14, 2 * w / 3, y + (rnd() - 0.5) * 14, w, y); g.stroke(); } grain(g, w, h, 1, 1, 30); });
  X.wood = tex(pc, true, 1, 1);
  /* papelão kraft com fita e etiqueta branca de recebimento */
  const kc = cvs(512, 512, (g, w, h) => {
    g.fillStyle = '#b48c5c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(120,86,48,.18)' : 'rgba(220,190,140,.18)'; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 10, 1); }
    blotch(g, w, h, 10, 'rgba(90,60,30,A)', 30, 120, 0.12);
    g.fillStyle = 'rgba(205,170,120,.65)'; g.fillRect(0, h * 0.44, w, h * 0.12);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, h * 0.455, w, 3);
    g.fillStyle = '#f3f2ee'; g.fillRect(w * 0.58, h * 0.08, w * 0.3, h * 0.22);
    g.fillStyle = '#222'; for (let i = 0; i < 26; i++) { const x = w * 0.6 + i * 5.2; g.fillRect(x, h * 0.2, rnd() < 0.5 ? 2 : 3.4, h * 0.07); }
    g.fillStyle = '#555'; g.fillRect(w * 0.6, h * 0.11, w * 0.2, 6); g.fillRect(w * 0.6, h * 0.14, w * 0.14, 5);
    grain(g, w, h, 1, 1, 18);
  });
  X.kraft = tex(kc, true, 1, 1);
  X.kraftN = tex(nrm(cvs(256, 256, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 6) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, 0, 2, h); } grain(g, w, h, 1, 1, 30); }), 1.2), false, 1, 1);
  /* caixa branca de produto */
  const wb = cvs(256, 256, (g, w, h) => { g.fillStyle = '#e9e7e1'; g.fillRect(0, 0, w, h); blotch(g, w, h, 12, 'rgba(120,110,90,A)', 20, 90, 0.1); g.fillStyle = '#e0560f'; g.fillRect(0, h * 0.82, w, h * 0.05); g.fillStyle = '#2b2f33'; g.fillRect(w * 0.1, h * 0.12, w * 0.5, h * 0.06); g.fillRect(w * 0.1, h * 0.22, w * 0.32, h * 0.035); grain(g, w, h, 1, 1, 14); });
  X.white = tex(wb, true, 1, 1);
  /* caixa plástica azul (gaveteiro) com nervuras */
  const bc = cvs(256, 256, (g, w, h) => { g.fillStyle = '#2d5f9e'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.22)'; for (let x = 8; x < w; x += 22) g.fillRect(x, 10, 9, h - 20); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, w, 10); g.fillStyle = '#f4f4f0'; g.fillRect(w * 0.3, h * 0.36, w * 0.4, h * 0.2); grain(g, w, h, 0.6, 1, 16); });
  X.crate = tex(bc, true, 1, 1);
  const bcn = cvs(256, 256, (g, w, h) => { g.fillStyle = '#909090'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a4a4a'; for (let x = 8; x < w; x += 22) g.fillRect(x, 10, 9, h - 20); });
  X.crateN = tex(nrm(bcn, 2.5), false, 1, 1);
  /* micro-variações: mapa de rugosidade com sujeira, digitais e desgaste (um só, repetido em tudo que é pintado ou metal) */
  const gr = cvs(512, 512, (g, w, h) => { g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, w, h); blotch(g, w, h, 60, 'rgba(255,255,255,A)', 8, 70, 0.35); blotch(g, w, h, 40, 'rgba(40,40,40,A)', 4, 40, 0.3); for (let i = 0; i < 260; i++) { g.strokeStyle = 'rgba(' + (rnd() < 0.5 ? '255,255,255' : '30,30,30') + ',' + (0.08 + rnd() * 0.15).toFixed(2) + ')'; g.lineWidth = 0.6 + rnd(); g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 8); g.stroke(); } grain(g, w, h, 1, 1, 40); });
  X.grime = tex(gr, false, 1, 1);
  return X;
}

/* ===================== ambiente HDR gerado (sala com painéis de luz) ===================== */
function makeEnv() {
  const pm = new T.PMREMGenerator(R);
  const env = pm.fromScene(new RoomEnvironment(R), 0.04).texture;
  pm.dispose();
  S.environment = env;
}
/* sonda de reflexo HDR do próprio galpão (como os reflection probes dos jogos): o cubo é renderizado em ponto
   flutuante com as luzes, o sol da porta e as sombras, e vira o mapa de ambiente (luz indireta + reflexos) */
function bakeProbe() {
  const rt = new T.WebGLCubeRenderTarget(TOUCH ? 128 : 256, { type: T.HalfFloatType, generateMipmaps: false });
  const cc = new T.CubeCamera(0.1, 90, rt); cc.position.set(HALLX * 0.4, 1.8, HALLZ * 0.42);
  const hv = G.hl.visible, fog = S.fog; G.hl.visible = false; S.fog = null;
  R.shadowMap.needsUpdate = true; cc.update(R, S);
  const pm = new T.PMREMGenerator(R), old = S.environment; S.environment = pm.fromCubemap(rt.texture).texture;
  old?.dispose(); pm.dispose(); rt.dispose(); G.hl.visible = hv; S.fog = fog; R.shadowMap.needsUpdate = true;
  Object.values(M).forEach((m) => { if (m && m.isMaterial && m.envMapIntensity != null) m.envMapIntensity *= 1.6; });
}

/* ===================== construção ===================== */
const G = { rack: new T.Group(), prod: new T.Group(), gen: new T.Group(), tag: new T.Group(), ceil: new T.Group(), wall: new T.Group(), base: new T.Group(), hl: new T.Group() };
Object.values(G).forEach((g) => S.add(g));
const LV = []; // por prateleira (0..5; 5 = topo): grupos que sobem na vista explodida
for (let k = 0; k < 6; k++) { LV.push({ rack: new T.Group(), prod: new T.Group(), gen: new T.Group(), tag: new T.Group() }); G.rack.add(LV[k].rack); G.prod.add(LV[k].prod); G.gen.add(LV[k].gen); G.tag.add(LV[k].tag); }
const COLL = []; // retângulos de colisão [x0,z0,x1,z1]
const PICK = []; // malhas clicáveis
let M = {}; // materiais
let X = {};

function mats() {
  const std = (o) => new T.MeshStandardMaterial(o);
  M.floor = std({ map: X.floor, normalMap: X.floorN, normalScale: new T.Vector2(0.35, 0.35), roughnessMap: X.floorR, roughness: 0.7, metalness: 0, envMapIntensity: 0.4 });
  M.wall = std({ map: X.wall, normalMap: X.wallN, normalScale: new T.Vector2(0.5, 0.5), roughness: 0.93, envMapIntensity: 0.30 });
  M.wine = std({ color: 0x6d2a27, roughness: 0.8, envMapIntensity: 0.24 });
  M.ceil = std({ color: 0xa9a7a2, map: X.ceil, normalMap: X.ceilN, normalScale: new T.Vector2(0.8, 0.8), roughness: 0.95, envMapIntensity: 0.27 });
  M.conc = std({ map: X.floor, roughness: 0.9, color: 0xd8d5cd, envMapIntensity: 0.30 });
  M.up = std({ map: X.up, roughnessMap: X.grime, normalMap: X.upN, normalScale: new T.Vector2(0.6, 0.6), roughness: 0.45, metalness: 0.35, envMapIntensity: 0.54 });
  M.brace = std({ color: 0x1f4c9c, roughnessMap: X.grime, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.48 });
  M.or = new T.MeshStandardMaterial({ color: 0xd9531c, roughnessMap: X.grime, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.54 });
  M.ye = new T.MeshStandardMaterial({ color: 0xf0b90c, roughnessMap: X.grime, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.54 });
  M.mdf = std({ map: X.mdf, roughness: 0.85, envMapIntensity: 0.30 });
  M.wood = std({ map: X.wood, roughness: 0.9, envMapIntensity: 0.30 });
  M.kraft = std({ map: X.kraft, normalMap: X.kraftN, normalScale: new T.Vector2(0.25, 0.25), roughness: 0.88, envMapIntensity: 0.33 });
  M.white = std({ map: X.white, roughness: 0.7, envMapIntensity: 0.36 });
  M.crate = std({ map: X.crate, normalMap: X.crateN, normalScale: new T.Vector2(0.6, 0.6), roughness: 0.55, envMapIntensity: 0.42 });
  M.yline = std({ color: 0xe8b40c, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  M.dark = std({ color: 0x2a2d31, roughnessMap: X.grime, roughness: 0.55, metalness: 0.6 });
  M.grey = std({ color: 0x9da2a6, roughnessMap: X.grime, roughness: 0.42, metalness: 0.65 });
  M.steel = std({ color: 0xc9cdd0, roughnessMap: X.grime, roughness: 0.28, metalness: 0.95 });
  M.red = new T.MeshStandardMaterial({ color: 0xb5121b, roughness: 0.35 });
  M.lamp = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e2, emissiveIntensity: 3.2 });
  M.door = std({ color: 0x7f878c, roughnessMap: X.grime, roughness: 0.5, metalness: 0.55 });
  M.hit = new T.MeshBasicMaterial({ visible: false });
  M.cream = std({ color: 0xddd6c1, roughnessMap: X.grime, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.5 });
  M.pillar = std({ map: X.pillar, normalMap: X.floorN, normalScale: new T.Vector2(0.4, 0.4), roughness: 0.9, envMapIntensity: 0.32 });
  M.fireSign = std({ map: tex(cvs(128, 128, (g, w, h) => { g.fillStyle = '#c8161d'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(52, 30, 24, 70); g.fillRect(44, 22, 40, 12); g.beginPath(); g.arc(64, 98, 14, 0, 7); g.fill(); g.fillStyle = '#c8161d'; g.fillRect(58, 40, 12, 40); }), true), roughness: 0.5, emissive: 0x220000 });
}

/* geometria com UV em metros (para texturas repetirem certo) */
function boxUV(w, h, d, s) {
  const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (nx > 0.5) uv.setXY(i, z / s, y / s); else if (ny > 0.5) uv.setXY(i, x / s, z / s); else uv.setXY(i, x / s, y / s);
  }
  return g;
}
function addMesh(geo, mat, parent, x, y, z, cast) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !!cast; m.receiveShadow = true; parent.add(m); return m; }
function inst(geo, mat, list, parent, colors) {
  if (!list.length) return null;
  const m = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D(), c = new T.Color();
  list.forEach((t, i) => { o.position.set(t[0], t[1], t[2]); o.rotation.set(0, t[6] || 0, t[7] || 0); o.scale.set(t[3] || 1, t[4] || 1, t[5] || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (colors) m.setColorAt(i, c.set(colors[i])); });
  m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.computeBoundingSphere(); m.computeBoundingBox?.(); m.receiveShadow = true;
  parent.add(m); return m;
}

/* caixas que fazem sombra no piso (x0,z0,x1,z1,altura) */
function occluders() {
  const o = LINES.map((L) => [...lineBox(L, 0.02), RH + 0.35]);
  PILLARS.forEach(([x, z]) => o.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2, CH]));
  FIXT.forEach((f) => o.push(f));
  return o;
}
const FIXT = [[17.5, -3.0, 19.6, -2.35, 2.1], [9.85, -12.4, 10.4, -11.2, 2.1], [7.3, -2.3, HALLX, -2.0, CH], [7.3, -2.3, 7.6, 0, CH]]; // + muro de tijolo // estante cinza ao lado da porta, armário
function segHits(ax, ay, az, bx, by, bz, o) {
  /* segmento × caixa (método das placas) */
  let t0 = 0, t1 = 1;
  const d = [bx - ax, by - ay, bz - az], p = [ax, ay, az], lo = [o[0], 0, o[1]], hi = [o[2], o[4], o[3]];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (p[i] < lo[i] || p[i] > hi[i]) return false; continue; }
    let u = (lo[i] - p[i]) / d[i], v = (hi[i] - p[i]) / d[i]; if (u > v) { const w = u; u = v; v = w; }
    if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) return false;
  }
  return true;
}
function inside(x, z) { return x > 0 && x < HALLX && z < 0 && z > HALLZ; }
/* mapa de luz do piso, assado na hora: cada luminária ilumina o chão com sombra das estantes e pilares
   (técnica de jogo: luz indireta/sombra pré-calculada, custo zero por quadro) */
function bakeFloor(W, D, SC) {
  const occ = occluders(), lamps = lampSpots(), h = CH - 0.04;
  return cvs(Math.round(W * SC), Math.round(D * SC), (g, w, hh) => {
    const im = g.createImageData(w, hh), d = im.data;
    for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / SC, z = -(j + 0.5) / SC;
      let e = 0.1;
      if (inside(x, z)) {
        for (const [lx, lz] of lamps) {
          const dx = lx - x, dz = lz - z, r2 = dx * dx + dz * dz; if (r2 > 64) continue;
          let vis = 1;
          for (const o of occ) { if (o[0] > Math.max(x, lx) || o[2] < Math.min(x, lx) || o[1] > Math.max(z, lz) || o[3] < Math.min(z, lz)) continue; if (segHits(x, 0.02, z, lx, h, lz, o)) { vis = 0.08; break; } }
          const dd = Math.sqrt(r2 + h * h); e += vis * Math.pow(h / dd, 3) * 0.62;
        }
        /* luz do dia entrando pelo portão */
        const ddx = (x - (DOOR.x0 + DOOR.x1) / 2) / 2.2, ddz = (z + 0.2) / 7.5; if (z > -9) e += 1.6 * Math.exp(-(ddx * ddx + ddz * ddz) * 1.4);
      }
      const v = Math.pow(1 - Math.exp(-e * 1.25), 1 / 2.2) * 255, k = (j * w + i) * 4;
      d[k] = v; d[k + 1] = v * 0.995; d[k + 2] = v * 0.985; d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    g.filter = 'blur(1.4px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none';
  });
}
function wallTex(w, h) { const g = new T.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / 1.55, u.getY(i) * h / 1.55); return g; }
function buildHall() {
  /* piso em L com mapa de luz assado e oclusão de contato */
  const W = HALLX, D = -HALLZ, fg = new T.PlaneGeometry(W, D);
  fg.rotateX(-Math.PI / 2); fg.translate(W / 2, 0, -D / 2);
  const uv = fg.attributes.uv, uv1 = new Float32Array(uv.count * 2), p = fg.attributes.position;
  for (let i = 0; i < uv.count; i++) { uv.setXY(i, p.getX(i) / 3.2, -p.getZ(i) / 3.2); uv1[i * 2] = p.getX(i) / W; uv1[i * 2 + 1] = 1 + p.getZ(i) / D; }
  fg.setAttribute('uv1', new T.BufferAttribute(uv1, 2));
  const SC = TOUCH ? 7 : 10, lm = bakeFloor(W, D, SC);
  const ao = cvs(Math.round(W * 20), Math.round(D * 20), (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.filter = 'blur(7px)'; g.fillStyle = 'rgba(0,0,0,.7)';
    occluders().forEach((o) => g.fillRect(o[0] * 20 - 3, -o[3] * 20 - 3, (o[2] - o[0]) * 20 + 6, (o[3] - o[1]) * 20 + 6));
    g.filter = 'blur(10px)'; g.fillStyle = 'rgba(0,0,0,.5)';
    g.fillRect(0, 0, w, 8); g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h); g.fillRect(0, h - 8, w, 8);
  });
  const lmT = tex(lm, true); lmT.channel = 1; lmT.wrapS = lmT.wrapT = T.ClampToEdgeWrapping;
  const aoT = tex(ao, false); aoT.channel = 1; aoT.wrapS = aoT.wrapT = T.ClampToEdgeWrapping;
  M.floor.lightMap = lmT; M.floor.lightMapIntensity = 1.05; M.floor.aoMap = aoT; M.floor.aoMapIntensity = 1;
  const floor = addMesh(fg, M.floor, G.base, 0, 0, 0); floor.name = 'floor'; PICK.push(floor);

  /* paredes de bloco pintado com faixa vinho (como no vídeo) */
  const wallH = CH;
  const wl = (x, z, w, ry, par, mat) => {
    const m = new T.Mesh(wallTex(w, wallH), mat || M.wall); m.position.set(x, wallH / 2, z); m.rotation.y = ry; m.receiveShadow = true; (par || G.wall).add(m);
    const b = new T.Mesh(new T.PlaneGeometry(w, 0.34), M.wine); b.position.set(x + Math.sin(ry) * 0.006, 0.17, z + Math.cos(ry) * 0.006); b.rotation.y = ry; (par || G.wall).add(b);
    return m;
  };
  wl(0, HALLZ / 2, D, Math.PI / 2);
  wl(W / 2, HALLZ, W, 0);
  wl(W, HALLZ / 2, D, -Math.PI / 2);
  /* parede da frente: vão do portão (entre o LD1 e o LD3) */
  const dx0 = DOOR.x0, dx1 = DOOR.x1;
  /* à direita do portão: muro de tijolo pintado de branco, com as prateleiras na frente (caio 29/12) */
  const bk = cvs(512, 512, (g, w, h) => { g.fillStyle = '#d9d8d2'; g.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) { const x = c * 160 + (r % 2) * 80, y = r * 64; g.fillStyle = 'rgb(' + (238 + rnd() * 12 | 0) + ',' + (237 + rnd() * 12 | 0) + ',' + (232 + rnd() * 10 | 0) + ')'; g.fillRect(x + 5, y + 5, 150, 54); } blotch(g, w, h, 30, 'rgba(120,110,95,A)', 10, 70, 0.12); grain(g, w, h, 1, 1, 14); });
  const bkh = cvs(512, 512, (g, w, h) => { g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, h); g.fillStyle = '#b0b0b0'; for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) g.fillRect(c * 160 + (r % 2) * 80 + 6, r * 64 + 6, 148, 52); });
  M.brick = new T.MeshStandardMaterial({ map: tex(bk, true, 1, 1), normalMap: tex(nrm(bkh, 2.2), false, 1, 1), roughness: 0.92, envMapIntensity: 0.3 });
  frontWall.push(wl(dx0 / 2, 0, dx0, Math.PI)); frontWall.push(wl((dx1 + 7.55) / 2, 0, 7.55 - dx1, Math.PI));
  /* muro de tijolo branco (do começo do LD3 até a parede da direita): fica sempre à vista, as prateleiras encostam nele */
  const bw0 = 7.6, mz0 = -2.3, mu = new T.Mesh(boxUV(W - bw0, CH, 0.3, 1.55), M.brick); mu.position.set((bw0 + W) / 2, CH / 2, mz0 + 0.15); mu.receiveShadow = true; mu.castShadow = true;
  const mr = new T.Mesh(boxUV(0.3, CH, -mz0, 1.55), M.brick); mr.position.set(bw0 - 0.15, CH / 2, mz0 / 2); mr.receiveShadow = true; mr.castShadow = true; G.base.add(mr);
  COLL.push([bw0 - 0.3, mz0, W + 1, 1]); G.base.add(mu);
  const lint = new T.Mesh(wallTex(dx1 - dx0, wallH - 2.9), M.wall); lint.position.set((dx0 + dx1) / 2, 2.9 + (wallH - 2.9) / 2, 0); lint.rotation.y = Math.PI; G.wall.add(lint); frontWall.push(lint);
  /* colisão das paredes externas */
  COLL.push([-1, -0.12, dx0, 1], [dx1, -0.12, W + 1, 1], [-1, HALLZ - 1, 0.1, 1], [W - 0.1, HALLZ - 1, W + 1, 1], [-1, HALLZ - 1, W + 1, HALLZ + 0.12]);

  /* portão de correr de chapa ondulada, aberto: a folha fica para fora, encostada na parede, no trilho de cima */
  const dc = cvs(256, 512, (g, w, h) => { g.fillStyle = '#7b8388'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 14) { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(x + 9, 0, 4, h); } blotch(g, w, h, 20, 'rgba(40,40,40,A)', 10, 60, 0.25); grain(g, w, h, 1, 1, 18); });
  const gw = dx1 - dx0 + 0.3, gate = new T.Mesh(new T.PlaneGeometry(gw, 2.85), new T.MeshStandardMaterial({ map: tex(dc, true, gw / 1.2, 1), roughnessMap: X.grime, roughness: 0.45, metalness: 0.6, envMapIntensity: 0.6, side: T.DoubleSide }));
  gate.position.set(dx1 + gw / 2 - 0.1, 1.45, 0.14); G.wall.add(gate); frontWall.push(gate);
  const rail = new T.Mesh(new T.BoxGeometry(2 * gw + 0.4, 0.08, 0.08), M.dark); rail.position.set(dx1 - 0.1, 2.95, 0.12); G.wall.add(rail); frontWall.push(rail);
  [dx0 - 0.06, dx1 + 0.06].forEach((x) => { const post = new T.Mesh(new T.BoxGeometry(0.1, 2.9, 0.1), M.dark); post.position.set(x, 1.45, 0.06); G.wall.add(post); });
  const yard = new T.Mesh(new T.PlaneGeometry(6, 8), new T.MeshStandardMaterial({ color: 0xbfc1bd, map: X.floor, roughness: 0.9, emissive: 0x8d8f8a, emissiveIntensity: 0.6 })); yard.rotation.x = -Math.PI / 2; yard.position.set((dx0 + dx1) / 2, -0.01, 4.2); G.base.add(yard);
  const out = new T.Mesh(new T.BoxGeometry(9, 6, 8.2), new T.MeshBasicMaterial({ color: 0xe9edf0, side: T.BackSide })); out.position.set((dx0 + dx1) / 2, 2.9, 4.2); G.base.add(out); frontWall.push(out);
  const thr = cvs(512, 32, (g, w, h) => { for (let x = -h; x < w; x += 36) { g.fillStyle = '#e8b40c'; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 18, h); g.lineTo(x + 18 + h, 0); g.lineTo(x + h, 0); g.fill(); g.fillStyle = '#16181b'; g.beginPath(); g.moveTo(x + 18, h); g.lineTo(x + 36, h); g.lineTo(x + 36 + h, 0); g.lineTo(x + 18 + h, 0); g.fill(); } grain(g, w, h, 1, 1, 30); });
  const tm = new T.Mesh(new T.PlaneGeometry(dx1 - dx0, 0.14), new T.MeshStandardMaterial({ map: tex(thr, true), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 })); tm.rotation.x = -Math.PI / 2; tm.position.set((dx0 + dx1) / 2, 0.004, -0.12); G.base.add(tm);
  COLL.push([dx0 - 0.2, 0.35, dx1 + 0.2, 9]);
  /* raio de sol com poeira (planos aditivos, sem custo de sombra) */
  const beam = cvs(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,250,240,.0)'); gr.addColorStop(0.15, 'rgba(255,250,240,.55)'); gr.addColorStop(1, 'rgba(255,250,240,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h); });
  const bm = new T.MeshBasicMaterial({ map: tex(beam, true), transparent: true, opacity: 0.11, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  for (let i = 0; i < 3; i++) { const m = new T.Mesh(new T.PlaneGeometry(2.2, 7.5), bm); m.position.set((dx0 + dx1) / 2 + (i - 1) * 0.5, 1.1, -3.4); m.rotation.set(-Math.PI / 2 + 0.28, 0, (i - 1) * 0.5); G.base.add(m); }

  /* laje nervurada, vigas e pilares quadrados */
  const cgeo = new T.PlaneGeometry(W, D); cgeo.rotateX(Math.PI / 2); cgeo.translate(W / 2, 0, -D / 2);
  const cu = cgeo.attributes.uv, cp = cgeo.attributes.position; for (let i = 0; i < cu.count; i++) cu.setXY(i, cp.getX(i) / 2.4, -cp.getZ(i) / 0.55);
  const ce = new T.Mesh(cgeo, M.ceil); ce.position.set(0, CH, 0); G.ceil.add(ce);
  const vb = [[W / 2, CH - 0.17, -6.35, W, 0.34, 0.3], [W / 2, CH - 0.17, -11.7, W, 0.34, 0.3]];
  inst(boxUV(1, 1, 1, 1), M.conc, vb, G.ceil);
  const pg = boxUV(0.4, CH, 0.4, CH); X.pillar.offset.y = 0.5;
  PILLARS.forEach(([x, z]) => { addMesh(pg, M.pillar, G.wall, x, CH / 2, z, true); COLL.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2]); });
  /* extintores (nos pilares e perto da porta) com placa */
  const ext = makeExtinguisher();
  [[17.0, -6.11, 0], [19.5, -11.46, 0], [W - 0.11, -13.4, -Math.PI / 2]].forEach(([x, z, ry]) => { const e = ext.clone(); e.position.set(x, 0, z); e.rotation.y = ry; G.wall.add(e);
    const pl = new T.Mesh(new T.PlaneGeometry(0.3, 0.3), M.fireSign); pl.position.set(x + (ry ? -0.006 : 0), 1.85, z + (ry ? 0 : 0.006)); pl.rotation.y = ry; G.wall.add(pl); });
}

/* extintor PQS ABC 6 kg (padrão brasileiro): cilindro vermelho com verniz, válvula de latão cromado com gatilho,
   manômetro, trava com lacre, mangueira preta até o difusor, rótulo, suporte de parede e marcação de piso vermelha/amarela */
function makeExtinguisher() {
  const g = new T.Group();
  const red = new T.MeshStandardMaterial({ color: 0xb3120f, roughness: 0.32, metalness: 0.15 });
  const chrome = new T.MeshStandardMaterial({ color: 0xd9dbde, roughness: 0.16, metalness: 1 });
  const black = new T.MeshStandardMaterial({ color: 0x151515, roughness: 0.55, metalness: 0 });
  /* corpo torneado: fundo arredondado, ombro em cúpula, gargalo */
  const pr = [[0, 0], [0.072, 0.004], [0.083, 0.02], [0.084, 0.05], [0.084, 0.43], [0.081, 0.47], [0.07, 0.505], [0.05, 0.53], [0.026, 0.545], [0.022, 0.56], [0, 0.56]].map(([r, y]) => new T.Vector2(r, y));
  const body = new T.Mesh(new T.LatheGeometry(pr, 40), red); body.castShadow = true; g.add(body);
  /* rótulo branco com faixa de texto (canvas) */
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d');
  c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#b3120f'; c.fillRect(0, 0, 256, 22);
  c.fillStyle = '#fff'; c.font = 'bold 16px sans-serif'; c.textAlign = 'center'; c.fillText('EXTINTOR', 128, 17);
  c.fillStyle = '#111'; c.font = 'bold 30px sans-serif'; c.fillText('PQS', 128, 58); c.font = 'bold 18px sans-serif'; c.fillText('ABC · 6 kg', 128, 84);
  ['#1f6fd1', '#e0a400', '#c0392b'].forEach((col, i) => { c.fillStyle = col; c.fillRect(70 + i * 40, 96, 34, 22); c.fillStyle = '#fff'; c.font = 'bold 16px sans-serif'; c.fillText('ABC'[i], 87 + i * 40, 113); });
  const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
  const lab = new T.Mesh(new T.CylinderGeometry(0.0855, 0.0855, 0.17, 40, 1, true, -0.95, 1.9), new T.MeshStandardMaterial({ map: tx, roughness: 0.5 }));
  lab.position.y = 0.25; g.add(lab);
  /* válvula: colarinho, corpo, alça fixa e gatilho */
  const col = new T.Mesh(new T.CylinderGeometry(0.024, 0.026, 0.03, 20), chrome); col.position.y = 0.575; g.add(col);
  const vb = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 0.04), chrome); vb.position.set(0, 0.61, 0); g.add(vb);
  const out = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.05, 12), chrome); out.rotation.z = Math.PI / 2; out.position.set(0.045, 0.605, 0); g.add(out);
  const hnd = new T.Mesh(new T.BoxGeometry(0.15, 0.012, 0.03), chrome); hnd.position.set(-0.05, 0.64, 0); hnd.rotation.z = 0.12; g.add(hnd);
  const trg = new T.Mesh(new T.BoxGeometry(0.15, 0.012, 0.026), chrome); trg.position.set(-0.05, 0.672, 0); trg.rotation.z = 0.32; g.add(trg);
  /* manômetro: caixa cromada, mostrador branco com faixa verde e ponteiro */
  const gcv = document.createElement('canvas'); gcv.width = gcv.height = 64; const gc = gcv.getContext('2d');
  gc.fillStyle = '#fff'; gc.beginPath(); gc.arc(32, 32, 31, 0, 7); gc.fill(); gc.lineWidth = 7;
  gc.strokeStyle = '#d33'; gc.beginPath(); gc.arc(32, 32, 22, Math.PI * 0.8, Math.PI * 1.25); gc.stroke();
  gc.strokeStyle = '#2a9d3c'; gc.beginPath(); gc.arc(32, 32, 22, Math.PI * 1.25, Math.PI * 1.75); gc.stroke();
  gc.strokeStyle = '#d33'; gc.beginPath(); gc.arc(32, 32, 22, Math.PI * 1.75, Math.PI * 2.2); gc.stroke();
  gc.strokeStyle = '#111'; gc.lineWidth = 3; gc.beginPath(); gc.moveTo(32, 32); gc.lineTo(32, 10); gc.stroke();
  const gtx = new T.CanvasTexture(gcv); gtx.colorSpace = T.SRGBColorSpace;
  const gh = new T.Mesh(new T.CylinderGeometry(0.019, 0.019, 0.012, 24), chrome); gh.rotation.x = Math.PI / 2; gh.position.set(0, 0.615, 0.026); g.add(gh);
  const gf = new T.Mesh(new T.CircleGeometry(0.016, 24), new T.MeshBasicMaterial({ map: gtx, toneMapped: false })); gf.position.set(0, 0.615, 0.0325); g.add(gf);
  /* trava com argola e lacre */
  const pin = new T.Mesh(new T.TorusGeometry(0.013, 0.0025, 6, 16), chrome); pin.position.set(-0.012, 0.655, 0.028); g.add(pin);
  const seal = new T.Mesh(new T.SphereGeometry(0.005, 8, 6), new T.MeshStandardMaterial({ color: 0x1fa34a, roughness: 0.4 })); seal.position.set(-0.012, 0.64, 0.03); g.add(seal);
  /* mangueira: sai da válvula, desce pela lateral e o difusor fica preso na presilha */
  const hc = new T.CatmullRomCurve3([[0.07, 0.605, 0], [0.11, 0.58, 0.01], [0.115, 0.5, 0.02], [0.1, 0.36, 0.03], [0.095, 0.24, 0.035]].map(([x, y, z]) => new T.Vector3(x, y, z)));
  const hose = new T.Mesh(new T.TubeGeometry(hc, 24, 0.009, 8), black); hose.castShadow = true; g.add(hose);
  const noz = new T.Mesh(new T.CylinderGeometry(0.012, 0.016, 0.06, 12), black); noz.position.set(0.094, 0.2, 0.035); g.add(noz);
  const clip = new T.Mesh(new T.BoxGeometry(0.03, 0.015, 0.012), black); clip.position.set(0.088, 0.24, 0.03); g.add(clip);
  /* suporte de parede (chapa e gancho) */
  const br = new T.Mesh(new T.BoxGeometry(0.07, 0.2, 0.006), black); br.position.set(0, 0.45, -0.088); g.add(br);
  g.children.forEach((m) => { m.position.y += 0.98; });
  /* marcação de piso NR-23: quadrado vermelho com borda amarela, abaixo do extintor */
  const fl = new T.Group();
  const fy = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshStandardMaterial({ color: 0xe8b80c, roughness: 0.7 })); fy.rotation.x = -Math.PI / 2; fy.position.y = 0.003; fl.add(fy);
  const fr = new T.Mesh(new T.PlaneGeometry(0.7, 0.7), new T.MeshStandardMaterial({ color: 0xb51d16, roughness: 0.7 })); fr.rotation.x = -Math.PI / 2; fr.position.y = 0.004; fl.add(fr);
  fl.position.z = 0.55; fl.traverse((m) => { if (m.isMesh) m.receiveShadow = true; }); g.add(fl);
  return g;
}

/* luminárias redondas de sobrepor no teto: no meio de cada corredor (a cada 2 colunas) e nos corredores transversais */
function lampSpots() {
  /* grade de luminárias a cada ~3,3 m, só onde não há estante embaixo */
  const s = [], boxes = LINES.map((L) => lineBox(L, 0.35));
  for (let z = -1.9; z > HALLZ + 0.8; z -= 3.3) for (let x = 2.3; x < HALLX - 0.6; x += 3.3) {
    if (boxes.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3])) continue;
    if (PILLARS.some(([px, pz]) => Math.abs(px - x) < 0.6 && Math.abs(pz - z) < 0.6)) continue;
    s.push([x, z]);
  }
  return s;
}
let sun = null;
function buildLamps() {
  const body = new T.CylinderGeometry(0.2, 0.2, 0.05, 32), disc = new T.CylinderGeometry(0.175, 0.175, 0.008, 32);
  const spots = lampSpots(), bodies = [], discs = [];
  spots.forEach(([x, z]) => { bodies.push([x, CH - 0.025, z]); discs.push([x, CH - 0.053, z]); });
  inst(body, M.grey, bodies, G.ceil); inst(disc, M.lamp, discs, G.ceil);
  /* luzes de verdade (as outras já estão no mapa de luz do piso e no HDR) */
  /* sem luzes pontuais: a luz das luminárias vem do mapa de luz do piso e do reflexo HDR (cada luz a mais deixa todos os shaders mais pesados de compilar no Windows) */
  /* sol entrando pelo portão: a única luz com sombra dinâmica (mapa de sombra feito uma vez) */
  sun = new T.SpotLight(0xfff0d8, 60, 26, 0.62, 0.6, 1.4); const dcx = (DOOR.x0 + DOOR.x1) / 2; sun.position.set(dcx, 2.6, 5.5); sun.target.position.set(dcx - 0.4, 0, -9); S.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.camera.near = 1; sun.shadow.camera.far = 26;
  S.add(new T.HemisphereLight(0xe9edf2, 0x4a4640, 0.2));
}

/* ===================== porta-paletes ===================== */
function buildRacks() {
  const upG = {}, beamG = new T.BoxGeometry(0.05, 0.11, BW - 0.08), deckG = boxUV(RD - 0.06, 0.018, BW - 0.1, 1.2);
  const ups = [], braces = [], beams = { or: Array.from({ length: 6 }, () => []), ye: Array.from({ length: 6 }, () => []) }, decks = Array.from({ length: 6 }, () => []);
  const plates = [];
  LINES.forEach((L) => {
    const xf = frontX(L), xb = L.f > 0 ? L.x0 : L.x1;
    COLL.push(lineBox(L, 0.12));
    const u0 = ups.length, r0 = braces.length, b0 = { or: beams.or.map((a) => a.length), ye: beams.ye.map((a) => a.length) }, d0 = decks.map((a) => a.length);
    for (let b = 0; b <= L.nb; b++) {
      const z = L.z0 - b * L.bw;
      [xf - L.f * 0.045, xb + L.f * 0.045].forEach((x) => ups.push([x, RH / 2, z]));
      /* travamento lateral em zigue-zague */
      const dx = Math.abs(xf - xb) - 0.09, n = 5;
      for (let i = 0; i < n; i++) {
        const y0 = 0.15 + i * (RH - 0.3) / n, y1 = y0 + (RH - 0.3) / n, len = Math.hypot(dx, y1 - y0), ang = Math.atan2(y1 - y0, dx) * (i % 2 ? -1 : 1);
        braces.push([(L.x0 + L.x1) / 2, (y0 + y1) / 2, z, len, 1, 1, 0, ang]);
      }
      braces.push([(L.x0 + L.x1) / 2, 0.15, z, dx, 1, 1, 0, 0]); braces.push([(L.x0 + L.x1) / 2, RH - 0.15, z, dx, 1, 1, 0, 0]);
    }
    for (let b = 0; b < L.nb; b++) {
      const zc = bayZ(L, b);
      for (let k = 0; k <= L.n; k++) {
        const y = k < L.n ? levelY(L, k) - 0.06 : RH - 0.06, lk = Math.min(k, 5);
        beams[L.beam][lk].push([xf - L.f * 0.025, y, zc, 1, 1, L.bw / BW]); beams[L.beam][lk].push([xb + L.f * 0.025, y, zc, 1, 1, L.bw / BW]);
        if (L.beam === 'or' || k === L.n) decks[lk].push([(L.x0 + L.x1) / 2, y + 0.064, zc]);
      }
      /* plaquinha da coluna no montante (C01…) */
      if (L.rua) plates.push({ L, b, x: xf + L.f * 0.005, z: L.z0 - b * L.bw - 0.07 });
    }
    /* do sistema da estante para o galpão */
    const T2 = (a, i0) => { for (let i = i0; i < a.length; i++) a[i] = tr(L, a[i]); };
    T2(ups, u0); T2(braces, r0); ['or', 'ye'].forEach((c) => beams[c].forEach((a, k) => T2(a, b0[c][k]))); decks.forEach((a, k) => T2(a, d0[k]));
  });
  upG.g = boxUV(0.09, RH, 0.07, 0.35);
  inst(upG.g, M.up, ups, G.rack).castShadow = true;
  inst(new T.BoxGeometry(1, 0.022, 0.022), M.brace, braces, G.rack);
  for (let k = 0; k < 6; k++) { [inst(beamG, M.or, beams.or[k], LV[k].rack), inst(beamG, M.ye, beams.ye[k], LV[k].rack), inst(deckG, M.mdf, decks[k], LV[k].rack)].forEach((m) => { if (m) m.castShadow = true; }); }
  /* nas estantes amarelas: prateleira de chapa de madeira clara sobre a longarina (como nas fotos) */
  const yd = Array.from({ length: 6 }, () => []);
  LINES.filter((L) => L.beam === 'ye').forEach((L) => { for (let b = 0; b < L.nb; b++) for (let k = 0; k < L.n; k++) yd[k].push(tr(L, [(L.x0 + L.x1) / 2, levelY(L, k) + 0.004, bayZ(L, b), 1, 1, L.bw / BW])); });
  for (let k = 0; k < 6; k++) inst(deckG, M.mdf, yd[k], LV[k].rack);
  return plates;
}

/* ===================== etiquetas (atlas único) ===================== */
const ATW = 4096, ATH = 2048, CW = 256, CHh = 72, ACOLS = ATW / CW, AROWS = Math.floor(ATH / CHh);
let atlas, atlasTex, atlasN = 0, labelQuads = [];
function newAtlas() { atlas = cvs(ATW, ATH, (g) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, ATW, ATH); }); atlasN = 0; labelQuads = []; }
function cell(draw) {
  if (atlasN >= ACOLS * AROWS) return null;
  const i = atlasN++, cx = (i % ACOLS) * CW, cy = Math.floor(i / ACOLS) * CHh, g = atlas.getContext('2d');
  g.save(); g.beginPath(); g.rect(cx, cy, CW, CHh); g.clip(); g.translate(cx, cy); draw(g, CW, CHh); g.restore();
  return [cx / ATW, 1 - (cy + CHh) / ATH, (cx + CW) / ATW, 1 - cy / ATH];
}
function bars(g, x, y, w, h, s) { let k = 0; for (let i = 0; i < s.length; i++) k = (k * 31 + s.charCodeAt(i)) >>> 0; let xx = x; g.fillStyle = '#111'; while (xx < x + w) { k = (k * 1103515245 + 12345) >>> 0; const bw = 1 + (k >>> 28) % 3; if ((k >>> 16) & 1) g.fillRect(xx, y, bw, h); xx += bw + 1; } }
function labelAddr(a, short) {
  return cell((g, w, h) => {
    g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, w, h); g.fillStyle = '#111';
    g.font = '700 23px "Geist Mono",monospace'; g.textBaseline = 'top'; g.fillText(a, 8, 7);
    g.font = '600 17px "Geist",sans-serif'; g.fillStyle = '#e0560f'; g.fillText(short, 8, 38);
    bars(g, 150, 38, 98, 26, a);
  });
}
function labelItem(c, q, u) {
  return cell((g, w, h) => {
    g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, w, h); g.fillStyle = '#e0560f'; g.fillRect(0, 0, 6, h);
    g.fillStyle = '#111'; g.font = '700 22px "Geist Mono",monospace'; g.textBaseline = 'top';
    let s = c; while (g.measureText(s).width > w - 22 && s.length > 4) s = s.slice(0, -1); g.fillText(s, 14, 8);
    g.font = '600 21px "Geist",sans-serif'; g.fillStyle = '#3a3d40'; g.fillText(nf(q) + ' ' + (u || '').toLowerCase(), 14, 40);
    bars(g, 170, 42, 78, 22, c);
  });
}
function labelPlate(t) { return cell((g, w, h) => { g.fillStyle = '#16181b'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = '800 44px "Funnel Display","Geist",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(t, w / 2, h / 2 + 2); }); }
/* quad virado para o corredor (normal ±x) */
function quad(uv, x, y, z, w, h, f, k, L) { labelQuads.push({ uv, x, y, z, w, h, f, k, L }); } // coordenadas da estante L (ou do galpão)
function flushLabels() {
  atlasTex = tex(atlas, true); atlasTex.wrapS = atlasTex.wrapT = T.ClampToEdgeWrapping; atlasTex.generateMipmaps = true;
  const mat = new T.MeshStandardMaterial({ map: atlasTex, roughness: 0.6, envMapIntensity: 0.36, polygonOffset: true, polygonOffsetFactor: -4 });
  const by = Array.from({ length: 6 }, () => []);
  labelQuads.forEach((q) => by[Math.min(5, q.k || 0)].push(q));
  by.forEach((list, k) => {
    if (!list.length) return;
    const pos = [], uvs = [], nor = [], idx = [];
    list.forEach((q, i) => {
      const hw = q.w / 2, hh = q.h / 2, s = q.f; // frente para +x: largura ao longo de -z
      const P = [[q.x, q.y - hh, q.z + s * hw], [q.x, q.y - hh, q.z - s * hw], [q.x, q.y + hh, q.z - s * hw], [q.x, q.y + hh, q.z + s * hw]];
      const n = q.L ? [s * q.L.c, -s * q.L.s] : [s, 0];
      P.forEach((p) => { if (q.L) { const w = wx(q.L, p[0], p[2]); p[0] = w[0]; p[2] = w[1]; } pos.push(...p); nor.push(n[0], 0, n[1]); });
      uvs.push(q.uv[0], q.uv[1], q.uv[2], q.uv[1], q.uv[2], q.uv[3], q.uv[0], q.uv[3]);
      const o = i * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
    LV[k].tag.add(new T.Mesh(g, mat));
  });
}

/* placas das ruas penduradas no teto e na cabeceira das estantes */
function signTex(t, s) { return tex(cvs(1024, 320, (g, w, h) => { g.fillStyle = '#16181b'; g.fillRect(0, 0, w, h); g.fillStyle = '#e0560f'; g.fillRect(0, h - 22, w, 22); g.fillStyle = '#fff'; g.font = '800 150px "Funnel Display","Geist",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(t, w / 2, h / 2 - 22); if (s) { g.font = '600 40px "Geist",sans-serif'; g.fillStyle = '#c9c9c4'; g.fillText(s, w / 2, h - 60); } }), true); }
const SIGNS = [
  { t: 'LD1', s: 'à esquerda', x: 7.0, z: -2.9, ry: 0 }, { t: 'LD2', s: 'à direita', x: 7.0, z: -6.9, ry: 0 },
  { t: 'LD3', s: 'parede da frente', x: 11.8, z: -2.4, ry: Math.PI / 2 }, { t: 'LD4', s: 'começa aqui', x: 22.8, z: -4.2, ry: Math.PI / 2 },
  { t: 'LD4', s: 'colunas 01 a 12', x: 15.8, z: -15.4, ry: Math.PI / 2 }, { t: 'LD4', s: 'até o final', x: 2.35, z: -12.6, ry: Math.PI },
];
function buildSigns() {
  SIGNS.length = 0; // caio 29/12: sem placas penduradas no teto
  SIGNS.forEach((c) => {
    const sm = new T.MeshStandardMaterial({ color: 0x9a9a9a, map: signTex(c.t, c.s), roughness: 0.85 });
    [0, Math.PI].forEach((r) => { const m = new T.Mesh(new T.PlaneGeometry(1.9, 0.6), sm); m.position.set(c.x, CH - 0.62, c.z); m.rotation.y = c.ry + r; G.tag.add(m); }); // frente e verso legíveis
    [-0.85, 0.85].forEach((d) => { const r = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.32, 6), M.grey); r.position.set(c.x + d * Math.cos(c.ry), CH - 0.16, c.z - d * Math.sin(c.ry)); G.tag.add(r); });
  });
  /* placa na cabeceira de cada estante */
  LINES.forEach((L) => {
    const m = new T.Mesh(new T.PlaneGeometry(0.9, 0.3), new T.MeshStandardMaterial({ map: signTex(L.rua, L.lado ? LADO[L.lado] : ''), roughness: 0.5 }));
    const [x, z] = wx(L, (L.x0 + L.x1) / 2, L.z0 + 0.03); m.position.set(x, 2.35, z); m.rotation.y = L.rot; G.tag.add(m);
  });
}

/* ===================== produtos ===================== */
function kindOf(d) {
  d = (d || '').toUpperCase();
  if (/BATERIA|PILHA/.test(d)) return 'crate';
  if (/CABO|CONECTOR|FUSIVEL|PASTA|PULSEIRA|RESPIRO|BOCAL|PLUG|MANTA/.test(d)) return 'bin';
  if (/^LUM|LUM |LANTERNA|LAMPADA|BUZINA|TRIPE|FOTOCELULA|SUPRESSOR|SHORTING|REATOR/.test(d)) return 'white';
  if (/PCB|LED|MODULO|PLACA/.test(d)) return 'flat';
  return 'box';
}
const KD = { flat: [0.42, 0.11, 0.33], box: [0.32, 0.23, 0.3], white: [0.3, 0.22, 0.27], crate: [0.4, 0.2, 0.3], bin: [0.24, 0.13, 0.36] };
const KM = { flat: 'kraft', box: 'kraft', white: 'white', crate: 'crate', bin: 'crate' };
let SLOT = {}; // endereço -> {x,y,z,w,h,d,L,b,k}
const prodMeshes = [];
function slotBox(s) {
  const L = s.L, k = s.k, xf = frontX(L), gap = levelGap(L);
  return world({ lx: xf - L.f * RD / 2, y: levelY(L, k) + (gap - 0.12) / 2, lz: bayZ(L, s.bay), w: L.bw - 0.14, h: gap - 0.12, d: RD - 0.08, L, b: s.bay, k });
}
function world(sb) { const [x, z] = wx(sb.L, sb.lx, sb.lz); sb.x = x; sb.z = z; sb.ry = sb.L.rot; return sb;
}
function placeIn(sb, items, refs, out, rng) {
  /* reparte a largura do quadrado entre os itens do endereço; cada item vira caixas/gavetas */
  const L = sb.L, xf = frontX(L), n = items.length, share = sb.w / n;
  items.forEach((x, i) => {
    const kd = kindOf(x.d), dim = KD[kd].slice();
    const z0 = sb.lz + sb.w / 2 - i * share; // começa no lado do C01
    const want = Math.max(1, Math.min(12, Math.round(1 + Math.log10((x.q || 1) + 1) * 1.6)));
    let w = Math.min(dim[0], share - 0.03); const sc = w / dim[0]; let h = dim[1] * Math.max(0.75, sc), d = dim[2];
    const perRow = Math.max(1, Math.floor((share - 0.02) / (w + 0.015))), maxStack = Math.max(1, Math.floor((sb.h - 0.02) / (h + 0.005))), maxDeep = Math.max(1, Math.floor((sb.d) / (d + 0.02)));
    let placed = 0, first = null;
    for (let dd = 0; dd < maxDeep && placed < want; dd++) for (let st = 0; st < maxStack && placed < want; st++) for (let r = 0; r < perRow && placed < want; r++) {
      const jx = (rng() - 0.5) * 0.025, jz = (rng() - 0.5) * 0.02, rot = (rng() - 0.5) * 0.05;
      const bx = xf - L.f * (0.03 + d / 2 + dd * (d + 0.02)) + jx, by = levelY(L, sb.k) + h / 2 + st * (h + 0.004) + 0.002, bz = z0 - 0.015 - w / 2 - r * (w + 0.015) + jz;
      const col = kd === 'crate' || kd === 'bin' ? (rng() < 0.15 ? '#3f4652' : rng() < 0.3 ? '#4a87c9' : '#ffffff') : kd === 'white' ? '#ffffff' : (rng() < 0.5 ? '#ffffff' : rng() < 0.5 ? '#e9dccb' : '#d6c3aa');
      out[KM[kd]].push({ t: tr(L, [bx, by, bz, d, h, w, rot]), c: col, ref: refs ? refs[i] : null });
      if (!first || (dd === 0 && st === 0 && r === 0)) first = { x: bx, y: by, z: bz, w, h, d };
      placed++;
    }
    if (refs && first) {
      /* etiqueta na face da caixa voltada para o corredor */
      const uv = labelItem(x.c, x.q, x.u);
      if (uv) quad(uv, first.x + L.f * (first.d / 2 + 0.002), first.y, first.z, Math.min(0.24, first.w * 0.92), Math.min(0.068, first.h * 0.7), L.f, sb.k, L);
    }
  });
}
function buildProducts() {
  prodMeshes.splice(0).forEach((m) => { m.parent?.remove(m); if (m.geometry !== UNIT) m.geometry.dispose(); const i = PICK.indexOf(m); if (i >= 0) PICK.splice(i, 1); });
  LV.forEach((l) => { l.tag.clear(); });
  newAtlas(); SLOT = {}; seed = 23;
  const used = new Set();
  /* endereços com produto */
  const byLevel = Array.from({ length: 6 }, () => ({ kraft: [], white: [], crate: [] }));
  for (const [a, rows] of Object.entries(DATA.ad)) {
    const s = slotOf(a); if (!s) continue;
    if (s.arm) { SLOT[a] = armSlot(); continue; }
    const sb = slotBox(s); SLOT[a] = sb; used.add(s.L.id + '|' + s.bay + '|' + s.k);
    const items = rows.map((r) => { const it = DATA.it[r[0]] || ['', 'UN', 0, '']; return { c: r[0], q: r[1], d: it[0], u: it[1] }; });
    placeIn(sb, items, items.map((x) => ({ a, c: x.c })), byLevel[s.k], rnd);
  }
  /* etiqueta de endereço em todos os quadrados das ruas (na longarina da frente) e plaquinha da coluna */
  LINES.forEach((L) => { for (let b = 0; b < L.nb; b++) {
    const col = String(L.col0 + b).padStart(2, '0');
    for (let k = 0; k < L.n; k++) {
      const a = L.rua + 'A0C' + col + L.lado + 'P' + String(k + 1).padStart(2, '0');
      if (!SLOT[a]) SLOT[a] = slotBox({ L, bay: b, k });
      const uv = labelAddr(a, 'C' + col + ' · P' + (k + 1)); if (uv) quad(uv, frontX(L) + L.f * 0.003, levelY(L, k) - 0.06, bayZ(L, b) + L.bw / 2 - 0.36, 0.38, 0.105, L.f, k, L);
    }
    const p = labelPlate('C' + col); if (p) quad(p, frontX(L) + L.f * 0.004, RH - 0.2, L.z0 - b * L.bw, 0.2, 0.06, L.f, 5, L);
  } });
  { const s0 = armSlot(), uv = labelAddr('LD4A0ARMEP04', 'Armário · P4'); if (uv) quad(uv, s0.x + s0.d / 2 + 0.004, 1.45, s0.z, 0.38, 0.105, 1, 0); }
  /* estoque sem endereço no sistema (caixas que existem no galpão mas não têm LD no Protheus) */
  const genLv = Array.from({ length: 6 }, () => ({ kraft: [], white: [], crate: [] }));
  seed = 97;
  LINES.forEach((L) => { for (let b = 0; b < L.nb; b++) for (let k = 0; k <= L.n; k++) {
    if (used.has(L.id + '|' + b + '|' + k)) continue;
    const fill = k === L.n ? 0.85 : 0.8; if (rnd() > fill) continue;
    const top = k === L.n, sb = top ? world({ lx: (L.x0 + L.x1) / 2, y: RH + 0.3, lz: bayZ(L, b), w: L.bw - 0.14, h: 0.42, d: RD - 0.1, L, b, k }) : slotBox({ L, bay: b, k });
    const kinds = ['box', 'flat', 'white', 'crate'], n = 2 + Math.floor(rnd() * 3), items = [];
    for (let i = 0; i < n; i++) items.push({ c: '', q: Math.pow(10, 1.6 + rnd() * 3), d: kinds[Math.floor(rnd() * kinds.length)] === 'crate' ? 'BATERIA' : rnd() < 0.5 ? 'PCB' : 'X' });
    if (top) { sb.k = 5; placeTop(sb, genLv[5]); continue; }
    placeIn(sb, items, null, genLv[k], rnd);
  } });
  const mk = (list, mat, parent, pick) => {
    if (!list.length) return;
    const m = inst(UNIT, M[mat], list.map((o) => o.t), parent, list.map((o) => o.c));
    m.castShadow = true; m.userData.refs = pick ? list.map((o) => o.ref) : null; prodMeshes.push(m); if (pick) PICK.push(m);
  };
  for (let k = 0; k < 6; k++) { ['kraft', 'white', 'crate'].forEach((mt) => { mk(byLevel[k][mt], mt, LV[k].prod, true); mk(genLv[k][mt], mt, LV[k].gen, false); }); }
  /* paletes no topo */
  flushLabels();
  /* caixinhas invisíveis para clicar no endereço inteiro */
  const hits = Object.entries(SLOT).filter(([, s]) => !s.arm).map(([a, s]) => ({ a, s }));
  const hm = inst(UNIT, M.hit, hits.map(({ s }) => [s.x, s.y, s.z, s.d, s.h, s.w, s.ry || 0]), G.hl);
  if (hm) { hm.userData.slots = hits.map((h) => h.a); prodMeshes.push(hm); PICK.push(hm); }
  buildMinimap();
}
const UNIT = new T.BoxGeometry(1, 1, 1);
function placeTop(sb, out) {
  /* palete de madeira com caixas e engradados por cima da estante */
  const L = sb.L; palletList.push(tr(L, [sb.lx, RH + 0.075, sb.lz, 1, 1, L.bw / BW]));
  const n = 2 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const kd = rnd() < 0.3 ? 'crate' : rnd() < 0.3 ? 'white' : 'box', dm = KD[kd], w = dm[0] * 1.3, h = dm[1] * 1.4, d = Math.min(dm[2] * 1.6, RD - 0.15);
    const z = sb.lz + L.bw / 2 - 0.15 - w / 2 - i * (w + 0.05); if (z - w / 2 < sb.lz - L.bw / 2 + 0.1) break;
    out[KM[kd]].push({ t: tr(L, [sb.lx + (rnd() - 0.5) * 0.08, RH + 0.15 + h / 2, z, d, h, w, (rnd() - 0.5) * 0.12]), c: kd === 'crate' ? (rnd() < 0.5 ? '#ffffff' : '#7a2b2b') : '#ffffff', ref: null });
  }
}
let palletList = [], palletMesh = null;
function buildPallets() {
  if (!palletList.length) return;
  const parts = [];
  for (let i = 0; i < 7; i++) { const g = new T.BoxGeometry(RD - 0.06, 0.022, 0.1); g.translate(0, 0.064, -BW / 2 + 0.25 + i * (BW - 0.5) / 6); parts.push(g); }
  [-1, 0, 1].forEach((s) => { const g = new T.BoxGeometry(0.1, 0.09, BW - 0.3); g.translate(s * (RD - 0.2) / 2, 0.01, 0); parts.push(g); });
  const pg = BufferGeometryUtils.mergeGeometries(parts);
  palletMesh = inst(pg, M.wood, palletList, LV[5].gen);
}

function armSlot() {
  /* armário de gavetas (LD4A0ARM) na parede da direita, depois do quadrado do LD4 */
  return { arm: true, x: 10.12, y: 1.05, z: -11.8, w: 1.15, h: 2.1, d: 0.55, ry: 0, L: LINES[6], b: 0, k: 3 };
}
function buildCabinet() {
  const A = armSlot();
  /* frente creme com fileiras de gavetinhas etiquetadas */
  const fc = cvs(512, 1024, (g, w, h) => {
    g.fillStyle = '#ddd6c1'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9b9585'; g.lineWidth = 4; g.strokeRect(10, 10, w / 2 - 14, h - 20); g.strokeRect(w / 2 + 4, 10, w / 2 - 14, h - 20);
    for (let c = 0; c < 2; c++) for (let r = 0; r < 15; r++) { const x0 = 26 + c * (w / 2 - 6), y = 40 + r * 62; g.fillStyle = 'rgba(80,74,60,.5)'; g.fillRect(x0, y + 34, w / 2 - 50, 3); for (let i = 0; i < 9; i++) { g.fillStyle = '#3d3a33'; g.fillRect(x0 + i * 24, y + 8, 3, 24); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x0 + i * 24 + 5, y + 12, 14, 10); } }
    g.fillStyle = '#58564f'; g.fillRect(40, h - 150, 120, 70); g.fillStyle = '#8fa89a'; g.fillRect(50, h - 140, 100, 22);
    blotch(g, w, h, 30, 'rgba(90,80,60,A)', 10, 80, 0.15); grain(g, w, h, 1, 1, 14);
  });
  const cab = new T.Group();
  const body = new T.Mesh(new T.BoxGeometry(A.d, A.h, A.w), [M.cream, M.cream, M.cream, M.cream, M.cream, new T.MeshStandardMaterial({ map: tex(fc, true), roughness: 0.6, metalness: 0.2, envMapIntensity: 0.5 })]);
  body.material[1] = new T.MeshStandardMaterial({ map: tex(fc, true), roughness: 0.6, metalness: 0.2, envMapIntensity: 0.5 }); body.material[5] = M.cream;
  body.position.y = A.h / 2; body.castShadow = true; body.receiveShadow = true; cab.add(body);
  cab.position.set(A.x, 0, A.z); cab.rotation.y = Math.PI; G.base.add(cab); COLL.push([A.x - A.d / 2, A.z - A.w / 2, A.x + A.d / 2 + 0.05, A.z + A.w / 2]); // encostado atrás do LD2, de frente para o fundo

  /* estante cinza de cantoneira com engradados (perto da porta) */
  const gs = new T.Group(), sx = 0, sz0 = 1.05, sz1 = -1.05;
  const ang = []; [sz0, (sz0 + sz1) / 2, sz1].forEach((z) => [sx - 0.3, sx + 0.3].forEach((x) => ang.push([x, 1.05, z])));
  inst(new T.BoxGeometry(0.04, 2.1, 0.04), M.grey, ang, gs);
  const shv = []; [0.25, 0.85, 1.45, 2.05].forEach((y) => shv.push([sx, y, (sz0 + sz1) / 2, 1, 1, 1])); inst(new T.BoxGeometry(0.62, 0.02, sz0 - sz1), M.grey, shv, gs);
  const crates = [], cc = []; seed = 41;
  [0.27, 0.87, 1.47, 2.07].forEach((y) => { for (let z = sz0 - 0.3; z > sz1 + 0.25; z -= 0.46) { if (rnd() < 0.18) continue; crates.push([sx, y + 0.13, z, 0.5, 0.26, 0.4, (rnd() - 0.5) * 0.1]); cc.push(['#4a87c9', '#d9622b', '#3f4652', '#6d2a27', '#ffffff'][Math.floor(rnd() * 5)]); } });
  inst(UNIT, M.crate, crates, gs, cc).castShadow = true; gs.rotation.y = -Math.PI / 2; gs.position.set(18.55, 0, -2.68); G.base.add(gs); COLL.push([17.45, -3.05, 19.65, -2.3]);
  /* quadros elétricos com eletrodutos */
  const qe = new T.Group();
  [[-0.6, 0.5, 0.7, M.dark], [-1.2, 0.45, 0.55, M.grey], [-1.8, 0.4, 0.5, M.dark]].forEach(([z, w, h, m], i) => { const b = new T.Mesh(new T.BoxGeometry(0.18, h, w), m); b.position.set(7.21, 1.5 - i * 0.12, z); b.castShadow = true; qe.add(b); const c = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, CH - 1.5 - h / 2 + 0.12, 8), M.dark); c.position.set(7.23, (CH + 1.5 + h / 2) / 2 - i * 0.06, z); qe.add(c); });
  G.base.add(qe);
  /* veneziana creme na parede do fundo (final do LD4) e escada plataforma de aço */
  const vc = cvs(256, 256, (g, w, h) => { g.fillStyle = '#ddd6c1'; g.fillRect(0, 0, w, h); for (let y = 16; y < h - 10; y += 12) { g.fillStyle = 'rgba(60,55,45,.45)'; g.fillRect(14, y, w - 28, 4); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(14, y - 3, w - 28, 2); } g.strokeStyle = '#9b9585'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); grain(g, w, h, 1, 1, 12); });
  const ven = new T.Mesh(new T.PlaneGeometry(1.5, 1.3), new T.MeshStandardMaterial({ map: tex(vc, true), roughness: 0.6, metalness: 0.3 })); ven.position.set(1.75, 1.75, -0.02); ven.rotation.y = Math.PI; G.wall.add(ven); frontWall.push(ven);
  const lad = new T.Group(); const lw = 0.6, th = Math.atan2(0.6, 1.25);
  [-lw / 2, lw / 2].forEach((x) => { const r = new T.Mesh(new T.BoxGeometry(0.035, Math.hypot(0.6, 1.25), 0.05), M.steel); r.position.set(x, 0.625, -0.3); r.rotation.x = th; lad.add(r); const b = new T.Mesh(new T.BoxGeometry(0.035, 1.25, 0.035), M.steel); b.position.set(x, 0.625, 0.48); lad.add(b); const p = new T.Mesh(new T.BoxGeometry(0.03, 0.9, 0.03), M.steel); p.position.set(x, 1.7, 0.48); lad.add(p); const hr = new T.Mesh(new T.BoxGeometry(0.03, 0.03, 0.5), M.steel); hr.position.set(x, 2.15, 0.24); lad.add(hr); });
  for (let i = 0; i < 4; i++) { const y = 0.25 * (i + 1), t = new T.Mesh(new T.BoxGeometry(lw, 0.025, 0.16), M.steel); t.position.set(0, y, -0.6 + 0.6 * y / 1.25); lad.add(t); }
  const plat = new T.Mesh(new T.BoxGeometry(lw, 0.03, 0.5), M.steel); plat.position.set(0, 1.25, 0.24); lad.add(plat);
  lad.position.set(2.95, 0, -0.62); lad.traverse((m) => { m.castShadow = true; }); G.base.add(lad); COLL.push([2.55, -1.3, 3.35, 0]);
  /* carrinho de inox no corredor da frente */
  const cart = new T.Group();
  [[0.25, 0.25], [-0.25, 0.25], [0.25, -0.35], [-0.25, -0.35]].forEach(([x, z]) => { const l = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.95, 8), M.steel); l.position.set(x, 0.5, z); cart.add(l); });
  [0.15, 0.55, 0.95].forEach((y) => { const s0 = new T.Mesh(new T.BoxGeometry(0.55, 0.02, 0.65), M.steel); s0.position.set(0, y, -0.05); cart.add(s0); });
  cart.position.set(13.0, 0, -6.2); cart.rotation.y = 0.25; cart.traverse((m) => { m.castShadow = true; }); // mesa retirada (caio 29/12)
}

/* ===================== destaque (seleção) ===================== */
const hlBox = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), new T.LineBasicMaterial({ color: 0xff7a33, transparent: true, opacity: 1, depthTest: false }));
hlBox.renderOrder = 10; hlBox.visible = false; G.hl.add(hlBox);
const hlFill = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0xff7a33, transparent: true, opacity: 0.12, depthWrite: false }));
hlFill.visible = false; G.hl.add(hlFill);
let pathLine = null, pathPts = null;
function showPath(pts) {
  if (pathLine) { G.hl.remove(pathLine); pathLine.geometry.dispose(); pathLine = null; }
  pathPts = pts;
  if (!pts || pts.length < 2) return;
  /* setas no chão (fixas, sem animação em loop) */
  const arr = [], c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p.x, 0.012, p.z)), false, 'catmullrom', 0.05), len = c.getLength(), n = Math.max(2, Math.floor(len / 0.9));
  const sh = new T.Shape(); sh.moveTo(0, 0.18); sh.lineTo(0.14, -0.06); sh.lineTo(0.05, -0.06); sh.lineTo(0.05, -0.16); sh.lineTo(-0.05, -0.16); sh.lineTo(-0.05, -0.06); sh.lineTo(-0.14, -0.06); sh.closePath();
  const base = new T.ShapeGeometry(sh); base.rotateX(-Math.PI / 2);
  for (let i = 1; i < n; i++) { const t = i / n, p = c.getPointAt(t), tg = c.getTangentAt(t); const g = base.clone(); g.rotateY(Math.atan2(-tg.x, -tg.z) + Math.PI); g.translate(p.x, 0.012, p.z); arr.push(g); }
  const g = BufferGeometryUtils.mergeGeometries(arr); arr.forEach((a) => a.dispose());
  pathLine = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xff7a33, transparent: true, opacity: 0.85, depthWrite: false }));
  G.hl.add(pathLine);
}
function highlight(a) {
  const s = SLOT[a];
  if (!s) { hlBox.visible = hlFill.visible = false; return; }
  const ex = expl * s.k;
  [hlBox, hlFill].forEach((m) => { m.position.set(s.x, s.y + ex, s.z); m.rotation.y = s.ry || 0; m.scale.set(s.d + 0.04, s.h + 0.04, s.w + 0.04); m.visible = true; });
}

/* ===================== câmera: andar e vista de cima ===================== */
const P = { x: START.x, z: START.z, yaw: START.yaw, pitch: START.pitch, eye: 1.62 }; // yaw 0 = olhando para -z
const O = { tx: HALLX / 2, tz: HALLZ / 2 + 1.5, r: 46, th: -0.12, ph: 0.72 }; // órbita da vista de cima
let mode = 'walk', modeT = 1, auto = null, dirty = true, raf = 0, last = 0;
const keys = {};
function collide(x, z) { const r = 0.28; for (const c of COLL) if (x > c[0] - r && x < c[2] + r && z > c[1] - r && z < c[3] + r) return true; return false; }
function walkCam(out) { out.position.set(P.x, P.eye, P.z); out.quaternion.setFromEuler(new T.Euler(P.pitch, P.yaw, 0, 'YXZ')); }
function topCam(out) { const x = O.tx + O.r * Math.sin(O.ph) * Math.sin(O.th), y = O.r * Math.cos(O.ph), z = O.tz + O.r * Math.sin(O.ph) * Math.cos(O.th); out.position.set(x, y, z); out.lookAt(O.tx, 0, O.tz); }
const cA = new T.PerspectiveCamera(), cB = new T.PerspectiveCamera(); // câmeras: lookAt aponta o -z
function updateCam() {
  walkCam(cA); topCam(cB);
  const t = mode === 'walk' ? 1 - modeT : modeT, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  cam.position.lerpVectors(cA.position, cB.position, e); cam.quaternion.slerpQuaternions(cA.quaternion, cB.quaternion, e);
  cam.fov = 66 - e * 22; cam.updateProjectionMatrix(); R.toneMappingExposure = 1.15 + e * 0.3;
  const topish = mode === 'top' ? e > 0.02 : e > 0.6;
  G.ceil.visible = lay.ceil && !topish; LV.forEach(() => {}); frontWallVis(!topish);
}
let frontWall = [];
function frontWallVis(v) { frontWall.forEach((m) => (m.visible = v && lay.wall)); }
function wake() { dirty = true; if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
function advance(dt) {
  let moving = false;
  if (modeT < 1) { modeT = Math.min(1, modeT + dt / (RM ? 0.01 : 0.9)); moving = true; }
  if (auto) { moving = stepAuto(dt) || moving; }
  else if (mode === 'walk') {
    let f = 0, s = 0; if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1; if (keys.KeyD) s += 1; if (keys.KeyA) s -= 1;
    if (keys.ArrowLeft) { P.yaw += 1.8 * dt; moving = true; } if (keys.ArrowRight) { P.yaw -= 1.8 * dt; moving = true; }
    f += joy.y; s += joy.x;
    if (f || s) { const sp = (keys.ShiftLeft || keys.ShiftRight ? 4.2 : 2.1) * dt, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw); const dx = (-sy * f + cy * s) * sp, dz = (-cy * f - sy * s) * sp; if (!collide(P.x + dx, P.z)) P.x += dx; if (!collide(P.x, P.z + dz)) P.z += dz; moving = true; }
  }
  return moving;
}
let last0 = 0;
let frozen = false; // testes: quadro a quadro, sem o laço
function loop(now) {
  raf = 0; if (frozen) return; const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const moving = advance(dt);
  if (moving || dirty) { const t0 = performance.now(); updateCam(); render(); dirty = false; drawMM(); if (moving) budget(now - last0); last0 = t0; }
  if (moving) raf = requestAnimationFrame(loop);
}

/* caminho automático: pontos + olhar final */
function stepAuto(dt) {
  const a = auto, sp = a.speed || 2.0;
  if (a.i >= a.pts.length) {
    /* vira para o alvo */
    if (a.look) { const ty = Math.atan2(-(a.look.x - P.x), -(a.look.z - P.z)), tp = Math.atan2(a.look.y - P.eye, Math.hypot(a.look.x - P.x, a.look.z - P.z)); let dy = ((ty - P.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; const k = Math.min(1, dt * 4); P.yaw += dy * k; P.pitch += (tp - P.pitch) * k; if (Math.abs(dy) < 0.004 && Math.abs(tp - P.pitch) < 0.004) { auto = null; a.done?.(); return false; } return true; }
    auto = null; a.done?.(); return false;
  }
  const p = a.pts[a.i], dx = p.x - P.x, dz = p.z - P.z, d = Math.hypot(dx, dz), st = sp * dt;
  if (a.onStep) a.onStep();
  if (d <= st) { P.x = p.x; P.z = p.z; a.i++; return true; }
  P.x += dx / d * st; P.z += dz / d * st;
  /* olha para onde anda (suave), com leve desvio para as estantes no tour */
  const ty = Math.atan2(-dx, -dz) + (a.bias ? a.bias() : 0); let dy = ((ty - P.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; P.yaw += dy * Math.min(1, dt * 3); P.pitch += (-0.04 - P.pitch) * Math.min(1, dt * 2);
  return true;
}
/* rotas: A* numa grade de 25 cm sobre o piso livre (colisão), depois corta caminho onde dá para ver direto */
const GS = 0.25, GX = Math.ceil(HALLX / GS), GZ = Math.ceil(-HALLZ / GS);
let grid = null;
function gridFree() { if (!grid) { grid = new Uint8Array(GX * GZ); for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) grid[j * GX + i] = collide((i + 0.5) * GS, -(j + 0.5) * GS) ? 0 : 1; } return grid; }
const cellOf = (x, z) => [Math.max(0, Math.min(GX - 1, Math.floor(x / GS))), Math.max(0, Math.min(GZ - 1, Math.floor(-z / GS)))];
function nearFree(i, j) {
  const g = gridFree(); if (g[j * GX + i]) return [i, j];
  for (let r = 1; r < 40; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < GX && b < GZ && g[b * GX + a]) return [a, b]; }
  return [i, j];
}
function sight(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.1); for (let k = 1; k < n; k++) { const t = k / n; if (collide(ax + (bx - ax) * t, az + (bz - az) * t)) return false; } return true; }
function routeFrom(ax, az, tx, tz) {
  const g = gridFree(), [si, sj] = nearFree(...cellOf(ax, az)), [ti, tj] = nearFree(...cellOf(tx, tz)), N = GX * GZ, S0 = sj * GX + si, T0 = tj * GX + ti;
  const gs = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), shut = new Uint8Array(N), heap = [];
  const hf = (k) => Math.hypot((k % GX) - ti, Math.floor(k / GX) - tj);
  const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  gs[S0] = 0; push(S0, hf(S0));
  while (heap.length) {
    const [, u] = pop(); if (shut[u]) continue; shut[u] = 1; if (u === T0) break;
    const ui = u % GX, uj = Math.floor(u / GX);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const vi = ui + di, vj = uj + dj; if (vi < 0 || vj < 0 || vi >= GX || vj >= GZ) continue;
      const v = vj * GX + vi; if (!g[v] || shut[v]) continue; if (di && dj && (!g[uj * GX + vi] || !g[vj * GX + ui])) continue;
      const c = gs[u] + (di && dj ? 1.4142 : 1); if (c < gs[v]) { gs[v] = c; prev[v] = u; push(v, c + hf(v)); }
    }
  }
  if (prev[T0] < 0 && T0 !== S0) return [{ x: tx, z: tz }];
  const cells = []; for (let k = T0; k >= 0; k = prev[k]) cells.unshift(k);
  const raw = cells.map((k) => ({ x: ((k % GX) + 0.5) * GS, z: -(Math.floor(k / GX) + 0.5) * GS }));
  raw[raw.length - 1] = collide(tx, tz) ? raw[raw.length - 1] : { x: tx, z: tz };
  const out = []; let a = { x: ax, z: az };
  for (let i = 0; i < raw.length;) { let j = raw.length - 1; while (j > i && !sight(a.x, a.z, raw[j].x, raw[j].z)) j--; out.push(raw[j]); a = raw[j]; i = j + 1; }
  return out;
}
function route(tx, tz) { return routeFrom(P.x, P.z, tx, tz); }
function slotStand(s) {
  if (s.arm) return { stand: { x: s.x + 1.3, z: s.z }, look: { x: s.x, y: s.y, z: s.z } };
  const L = s.L, [x, z] = wx(L, frontX(L) + L.f * 1.0, s.lz), [lx, lz] = wx(L, frontX(L), s.lz);
  return { stand: { x, z }, look: { x: lx, y: s.y, z: lz } };
}
function goTo(a, done) {
  const s = SLOT[a]; if (!s) return;
  setMode('walk');
  const { stand, look } = slotStand(s);
  const pts = route(stand.x, stand.z);
  showPath([{ x: P.x, z: P.z }, ...pts]);
  if (RM) { P.x = stand.x; P.z = stand.z; P.yaw = Math.atan2(-(look.x - P.x), -(look.z - P.z)); P.pitch = Math.atan2(look.y - P.eye, Math.hypot(look.x - P.x, look.z - P.z)); wake(); done?.(); return; }
  auto = { pts, i: 0, look, speed: 2.6, done: () => { done?.(); } };
  wake();
}
function setMode(m) {
  if (m === mode) return;
  if (m === 'top') { O.tx = HALLX / 2; O.tz = HALLZ / 2 + 1.5; O.r = 46; O.th = -0.12; O.ph = 0.72; }
  mode = m; modeT = 0; auto = null; tour = null; $('cap').hidden = true; $('b-tour').setAttribute('aria-pressed', 'false');
  $('m-walk').setAttribute('aria-pressed', String(m === 'walk')); $('m-top').setAttribute('aria-pressed', String(m === 'top'));
  hint(); wake();
}

/* ===================== tour guiado (do LD1 ao LD4, como no vídeo) ===================== */
let tour = null;
function startTour() {
  setMode('walk'); selectNone();
  /* ordem do vídeo: LD1, LD2, LD3, começo do LD4 na porta, quadrado, fundo e final do LD4 na parede esquerda */
  const W = [
    { x: START.x, z: START.z, cap: 'Entrada da MACLED', sub: 'Entra pelo portão · começa no LD1 e acaba no LD4' },
    { x: 7.0, z: -3.2, cap: 'LD1', sub: 'Porta-palete laranja à esquerda · cada quadrado é uma coluna, cada andar uma prateleira', bias: 0.45 },
    { x: 7.0, z: -11.4, cap: 'LD1 até o final', bias: 0.45 },
    { x: 7.0, z: -12.8, cap: 'LD2', sub: 'À direita do LD1 · também laranja' },
    { x: 7.0, z: -5.6, bias: 0.45 },
    { x: 10.0, z: -4.8, cap: 'LD3', sub: 'Encostado no muro de tijolo · longarina amarela' },
    { x: 15.6, z: -4.5, bias: -0.5 },
    { x: 18.6, z: -4.4, cap: 'Começo do LD4 é aqui', sub: 'Depois da estante cinza' },
    { x: 19.6, z: -5.6, cap: 'LD4', sub: 'O quadrado do LD4 · estante nos três lados', bias: -0.3 },
    { x: 20.6, z: -8.0, bias: -0.4 },
    { x: 16.0, z: -10.6, bias: 0.4 },
    { x: 14.0, z: -12.5, cap: 'LD4 · colunas 01 a 12', sub: 'Na parede do fundo' },
    { x: 21.0, z: -12.5, bias: 0.45 },
    { x: 3.0, z: -12.6, cap: 'LD4 continua', sub: 'No fundo e na parede da esquerda · o LD4 é o mais comprido' },
    { x: 2.35, z: -2.6, cap: 'Final do LD4', sub: 'E aí acabam todos os LD · lado é igual a LD', bias: -0.35 },
  ];
  const pts = [], steps = [];
  for (let i = 1; i < W.length; i++) {
    const seg = routeFrom(W[i - 1].x, W[i - 1].z, W[i].x, W[i].z);
    seg.forEach((p, k) => { pts.push(p); steps.push({ cap: k === 0 ? W[i].cap : null, sub: W[i].sub, bias: W[i].bias || 0 }); });
  }
  P.x = START.x; P.z = START.z; P.yaw = 0; P.pitch = -0.04;
  let curBias = 0, si = 0;
  tour = { steps };
  $('b-tour').setAttribute('aria-pressed', 'true');
  auto = {
    pts, i: 0, speed: 2.0,
    bias: () => curBias,
    onStep: () => { if (auto && auto.i !== si) { si = auto.i; const s = steps[Math.min(si, steps.length - 1)]; if (s.cap) caption(s.cap, s.sub); curBias = s.bias || 0; } },
    done: () => { tour = null; $('b-tour').setAttribute('aria-pressed', 'false'); setTimeout(() => { $('cap').hidden = true; }, 2500); },
  };
  caption(W[0].cap, W[0].sub);
  wake();
}
function caption(t, s) { const c = $('cap'); c.textContent = t; if (s) { const sm = document.createElement('small'); sm.textContent = s; c.appendChild(sm); } c.hidden = false; }

/* ===================== render e pós-processamento ===================== */
let composer = null, gtao = null, bloom = null;
/* limpa NaN/infinito e estoura no máximo 32 em HDR antes do bloom (era o que deixava a tela toda branca ou preta) */
const ClampShader = { uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);bvec3 bad=bvec3(c.r!=c.r||c.r>65000.0,c.g!=c.g||c.g>65000.0,c.b!=c.b||c.b>65000.0);c.rgb=mix(c.rgb,vec3(0.0),vec3(bad));gl_FragColor=vec4(clamp(c.rgb,0.0,32.0),1.0);}' };
/* acabamento de cinema (estilo UE5): leve contraste, sombras um pouco frias, vinheta e grão bem fraco */
const GradeShader = { uniforms: { tDiffuse: { value: null }, res: { value: new T.Vector2(1, 1) } }, vertexShader: ClampShader.vertexShader,
  fragmentShader: 'uniform sampler2D tDiffuse;uniform vec2 res;varying vec2 vUv;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float l=dot(c,vec3(0.2126,0.7152,0.0722));c=mix(vec3(l),c,1.06);c=(c-0.5)*1.05+0.5;c+=vec3(-0.006,0.0,0.012)*(1.0-l);vec2 d=vUv-0.5;c*=1.0-0.32*dot(d,d)*1.6;c+=(h(vUv*res)-0.5)*0.012;gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);}' };
let grade = null;
const MAXPX = 2.4e6; // teto de pixels renderizados (1080p cheio); acima disso a GPU engasga
function prFor(w, h) { const want = SOFT ? 0.55 : quality === 'a' ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 1); return Math.max(0.45, Math.min(want, Math.sqrt(MAXPX / (w * h))) * dyn); }
let dyn = 1; // resolução dinâmica: cai se o quadro passar do orçamento
function makeComposer() {
  const w = innerWidth, h = innerHeight, pr = R.getPixelRatio();
  const rt = new T.WebGLRenderTarget(w * pr, h * pr, { type: T.HalfFloatType, samples: 2 });
  composer = new EffectComposer(R, rt);
  composer.addPass(new RenderPass(S, cam));
  gtao = new GTAOPass(S, cam, w, h); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = 0.9;
  gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 8 });
  composer.addPass(gtao);
  composer.addPass(new ShaderPass(ClampShader));
  /* bloom seletivo: só o que passa de 1.0 em HDR (luminárias e a luz do dia na porta) */
  bloom = new UnrealBloomPass(new T.Vector2(w / 2, h / 2), 0.24, 0.4, 1.0); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  grade = new ShaderPass(GradeShader); composer.addPass(grade);
  composer.addPass(new SMAAPass(w * pr, h * pr)); // MSAA 2x na geometria + SMAA nas bordas depois do pós
}
function resize() {
  const w = innerWidth, h = innerHeight;
  R.setPixelRatio(prFor(w, h));
  R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  if (quality === 'a') { if (!composer) makeComposer(); composer.setPixelRatio(R.getPixelRatio()); composer.setSize(w, h); grade.uniforms.res.value.set(w, h); }
  wake();
}
/* orçamento de quadro: mede só enquanto mexe; se ficar lento baixa a resolução e depois o AO, nunca trava */
let ft = 0, fn = 0, lastRs = 0;
function budget(ms) {
  if (ms > 400) return; ft += ms; fn++; if (fn < 10) return;
  const avg = ft / fn; ft = 0; fn = 0;
  const nowT = performance.now(); if (nowT - lastRs < 1200) return;
  if (avg > 40 && dyn > 0.5) { dyn = Math.max(0.5, dyn - 0.2); lastRs = nowT; resize(); }
  else if (avg > 40 && quality === 'a' && gtao && gtao.enabled) { gtao.enabled = false; }
  else if (avg < 14 && dyn < 1) { dyn = Math.min(1, dyn + 0.1); lastRs = nowT; resize(); }
}
function render() { if (quality === 'a' && composer) composer.render(); else R.render(S, cam); }
function setQuality(q) {
  quality = q; $('qa').setAttribute('aria-pressed', String(q === 'a')); $('qb').setAttribute('aria-pressed', String(q === 'b'));
  resize();
}

/* ===================== camadas ===================== */
const lay = { prod: true, gen: true, rack: true, tag: true, ceil: true, wall: true };
let lvOnly = -1, expl = 0;
function applyLayers() {
  G.prod.visible = lay.prod; G.gen.visible = lay.gen; G.rack.visible = lay.rack; G.tag.visible = lay.tag; G.wall.visible = lay.wall;
  rackUprights.forEach((m) => (m.visible = expl < 0.02));
  LV.forEach((l, k) => { const on = lvOnly < 0 || lvOnly === k; l.prod.visible = on; l.gen.visible = on; l.tag.visible = on; l.rack.visible = lvOnly < 0 || lvOnly === k; [l.prod, l.gen, l.tag, l.rack].forEach((g) => (g.position.y = expl * k)); });
  if (sel) highlight(sel.a);
  updateCam(); wake();
}
let rackUprights = [];

/* ===================== mini mapa ===================== */
const mmc = $('mmc'), mg = mmc.getContext('2d');
let mmBase = null;
const MMS = { sx: 0, sz: 0, s: 1, ox: 0, oy: 0 };
/* mapa com a entrada embaixo: andar para dentro dos corredores = subir no mapa */
const mx = (x) => MMS.ox + x * MMS.s, mz = (z) => MMS.oy + z * MMS.s;
function buildMinimap() {
  const W = mmc.width, H = mmc.height, pad = 16, s = Math.min((W - 2 * pad) / HALLX, (H - 2 * pad - 22) / -HALLZ);
  Object.assign(MMS, { s, ox: (W - HALLX * s) / 2, oy: H - pad - 18 });
  mmBase = cvs(W, H, (g) => {
    g.fillStyle = '#1b1e22'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2c3035'; g.fillRect(mx(0), mz(HALLZ), HALLX * s, -HALLZ * s);
    g.fillStyle = '#5d6268'; PILLARS.forEach(([x, z]) => g.fillRect(mx(x - 0.2), mz(z + 0.2), 0.4 * s + 1, 0.4 * s + 1));
    LINES.forEach((L) => {
      const b0 = lineBox(L); g.fillStyle = L.beam === 'or' ? '#c9531f' : '#d9a514';
      g.fillRect(mx(b0[0]), mz(b0[3]), (b0[2] - b0[0]) * s, (b0[3] - b0[1]) * s);
      g.fillStyle = 'rgba(255,255,255,.92)';
      for (let b = 0; b < L.nb; b++) {
        let has = false; for (const a in DATA.ad) { const sl = slotOf(a); if (sl && !sl.arm && sl.L === L && sl.bay === b) { has = true; break; } }
        if (!has) continue;
        const p = wx(L, frontX(L) - L.f * 0.06, L.z0 - b * L.bw - 0.12), q = wx(L, frontX(L), L.z0 - (b + 1) * L.bw + 0.12);
        g.fillRect(mx(Math.min(p[0], q[0])), mz(Math.max(p[1], q[1])), Math.max(3, Math.abs(p[0] - q[0]) * s), Math.max(3, Math.abs(p[1] - q[1]) * s));
      }
    });
    const A = armSlot(); g.fillStyle = '#ddd6c1'; g.fillRect(mx(A.x - A.d / 2), mz(A.z + A.w / 2), A.d * s, A.w * s);
    g.fillStyle = '#e0560f'; g.fillRect(mx(DOOR.x0), mz(0) - 2, (DOOR.x1 - DOOR.x0) * s, 4);
    g.font = '700 15px "Geist",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [['LD1', 3.0, -8.0], ['LD2', 10.5, -10.0], ['LD3', 12.0, -4.6], ['LD4', 21.0, -6.8], ['LD4', 17.5, -12.5], ['LD4', 2.3, -9.0]].forEach(([t, x, z]) => { const w = g.measureText(t).width + 10, y = mz(z); g.fillStyle = 'rgba(17,19,22,.88)'; g.fillRect(mx(x) - w / 2, y - 10, w, 20); g.fillStyle = '#fff'; g.fillText(t, mx(x), y); });
    g.fillStyle = '#c4c8cc'; g.font = '700 11px "Geist",sans-serif'; g.fillText('PORTÃO', mx((DOOR.x0 + DOOR.x1) / 2), H - 9);
  });
  drawMM();
}
function drawMM() {
  if (!mmBase) return;
  mg.drawImage(mmBase, 0, 0);
  if (pathLine && pathPts) { mg.strokeStyle = '#ff7a33'; mg.lineWidth = 3; mg.setLineDash([6, 5]); mg.beginPath(); pathPts.forEach((p, i) => (i ? mg.lineTo(mx(p.x), mz(p.z)) : mg.moveTo(mx(p.x), mz(p.z)))); mg.stroke(); mg.setLineDash([]); }
  if (sel && SLOT[sel.a]) { const t = SLOT[sel.a]; mg.fillStyle = '#ff7a33'; mg.strokeStyle = '#fff'; mg.lineWidth = 2; mg.beginPath(); mg.arc(mx(t.x), mz(t.z), 7, 0, 7); mg.fill(); mg.stroke(); }
  mg.save(); mg.translate(mx(P.x), mz(P.z)); mg.rotate(-P.yaw); mg.fillStyle = 'rgba(255,255,255,.16)'; mg.beginPath(); mg.moveTo(0, 0); mg.arc(0, 0, 46, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); mg.fill();
  mg.fillStyle = '#fff'; mg.strokeStyle = '#111'; mg.lineWidth = 2; mg.beginPath(); mg.moveTo(0, -11); mg.lineTo(7.5, 8); mg.lineTo(0, 4); mg.lineTo(-7.5, 8); mg.closePath(); mg.fill(); mg.stroke(); mg.restore();
}
mmc.addEventListener('click', (e) => {
  const r = mmc.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width * mmc.width - MMS.ox) / MMS.s, z = ((e.clientY - r.top) / r.height * mmc.height - MMS.oy) / MMS.s;
  if (!inside(x, z)) return;
  /* clicou numa estante: vai até o quadrado mais próximo */
  setMode('walk'); const pts = route(x, z); showPath([{ x: P.x, z: P.z }, ...pts]); auto = { pts, i: 0, speed: 2.8 }; wake();
});

/* ===================== seleção e ficha ===================== */
let sel = null;
function selectNone() { sel = null; $('info').hidden = true; hlBox.visible = hlFill.visible = false; showPath(null); wake(); }
function select(a, code) {
  sel = { a, c: code || null };
  const rows = DATA.ad[a] || [], o = parseAd(a);
  $('i-k').textContent = o ? o.rua + ' · ' + LADO[o.lado] : 'MACLED';
  $('i-t').textContent = a;
  $('i-s').textContent = o ? (o.arm ? 'Armário' : 'Coluna ' + String(o.col).padStart(2, '0')) + ' · Prateleira ' + o.p + ' · ' + (rows.length ? rows.length + (rows.length > 1 ? ' produtos' : ' produto') : 'vazio no sistema') : '';
  const ul = $('i-l'); ul.textContent = '';
  rows.forEach((r) => {
    const it = DATA.it[r[0]] || ['', '', 0, ''], li = document.createElement('li'); if (code && r[0] === code) li.className = 'on';
    const r1 = document.createElement('div'); r1.className = 'r1';
    const c = document.createElement('span'); c.className = 'c'; c.textContent = r[0];
    const q = document.createElement('span'); q.className = 'q'; q.textContent = nf(r[1]); const sm = document.createElement('small'); sm.textContent = (it[1] || '').toLowerCase(); q.appendChild(sm);
    r1.append(c, q); li.appendChild(r1);
    const d = document.createElement('p'); d.className = 'd'; d.textContent = it[0]; li.appendChild(d);
    const others = Object.keys(DATA.ad).filter((x) => x !== a && DATA.ad[x].some((y) => y[0] === r[0]));
    const t = document.createElement('p'); t.className = 't';
    t.textContent = 'Saldo total ' + nf(it[2]) + ' ' + (it[1] || '').toLowerCase() + (others.length ? ' · também em ' + others.join(', ') : '') + (r[2] === 1 ? ' · endereço da planilha da MACLED' : '');
    li.appendChild(t); ul.appendChild(li);
  });
  $('info').hidden = false; highlight(a); drawMM(); wake();
}
$('info-x').addEventListener('click', selectNone);
$('i-go').addEventListener('click', () => { if (sel) goTo(sel.a); });

/* ===================== busca ===================== */
const q = $('q'), res = $('res');
function norm(s) { return String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function search(v) {
  v = norm(v).trim(); res.textContent = '';
  if (!v) { res.hidden = true; return; }
  const out = [], words = v.split(/\s+/);
  for (const [a, rows] of Object.entries(DATA.ad)) for (const r of rows) {
    const it = DATA.it[r[0]] || ['', '', 0, '']; const hay = norm(r[0] + ' ' + it[0] + ' ' + a + ' ' + it[3]);
    if (words.every((w) => hay.indexOf(w) >= 0)) out.push({ a, c: r[0], q: r[1], d: it[0], u: it[1], sc: r[0].indexOf(v) === 0 ? 0 : a.indexOf(v) === 0 ? 1 : 2 });
  }
  out.sort((x, y) => x.sc - y.sc || (x.c < y.c ? -1 : 1));
  if (!out.length) { const p = document.createElement('p'); p.className = 'none'; p.textContent = 'Nada encontrado na MACLED.'; res.appendChild(p); }
  out.slice(0, 40).forEach((o) => {
    const b = document.createElement('button'); b.type = 'button';
    const c = document.createElement('span'); c.className = 'c'; c.textContent = o.c;
    const qq = document.createElement('span'); qq.className = 'q'; qq.textContent = nf(o.q) + ' ' + (o.u || '').toLowerCase();
    const d = document.createElement('span'); d.className = 'd'; d.textContent = o.d;
    const a = document.createElement('span'); a.className = 'a'; a.textContent = adText(o.a);
    b.append(c, qq, d, a); b.addEventListener('click', () => { res.hidden = true; q.blur(); select(o.a, o.c); goTo(o.a); });
    res.appendChild(b);
  });
  res.hidden = false;
}
q.addEventListener('input', () => search(q.value));
q.addEventListener('focus', () => { if (q.value) search(q.value); });
q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = res.querySelector('button'); if (b) b.click(); } if (e.key === 'Escape') { res.hidden = true; q.blur(); } });
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.srch')) res.hidden = true; });

/* ===================== entrada: arrastar, clicar, rodinha, toque ===================== */
const ray = new T.Raycaster(), ndc = new T.Vector2();
let drag = null; const pts = new Map();
function pick(cx, cy) {
  ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
  const hits = ray.intersectObjects(PICK.filter((m) => m.visible && (!m.parent || m.parent.visible) && (!m.parent || !m.parent.parent || m.parent.parent.visible)), false);
  for (const h of hits) {
    const m = h.object;
    if (m.userData.refs && h.instanceId != null) { const r = m.userData.refs[h.instanceId]; if (r) return { a: r.a, c: r.c }; }
    if (m.userData.slots && h.instanceId != null) return { a: m.userData.slots[h.instanceId] };
    if (m.name === 'floor') return { floor: h.point };
    return null;
  }
  return null;
}
cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button, moved: false, pinch: pts.size === 2 ? dist2() : 0 };
  if (auto && tour) { /* tocar durante o tour pausa e devolve o controle */ auto = null; tour = null; $('b-tour').setAttribute('aria-pressed', 'false'); }
  cv.classList.add('drag');
});
function dist2() { const a = [...pts.values()]; return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
cv.addEventListener('pointermove', (e) => {
  if (!drag || !pts.has(e.pointerId)) return;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
  if (pts.size === 2 && mode === 'top') { const d = dist2(); if (drag.pinch) O.r = Math.min(60, Math.max(6, O.r * drag.pinch / d)); drag.pinch = d; wake(); return; }
  if (mode === 'walk') { P.yaw += dx * 0.0042; P.pitch = Math.max(-1.2, Math.min(1.2, P.pitch + dy * 0.0036)); if (auto && !tour) auto.look = null; }
  else if (drag.b === 2 || e.shiftKey || pts.size === 2) { const s = O.r * 0.0018, c = Math.cos(O.th), si = Math.sin(O.th); O.tx = Math.min(HALLX, Math.max(0, O.tx - (dx * c - dy * si) * s)); O.tz = Math.min(0, Math.max(HALLZ, O.tz - (dx * si + dy * c) * s)); }
  else { O.th -= dx * 0.005; O.ph = Math.max(0.12, Math.min(1.35, O.ph - dy * 0.004)); }
  wake();
});
function endDrag(e) {
  pts.delete(e.pointerId); cv.classList.remove('drag');
  if (!drag) return; const was = drag; if (!pts.size) drag = null;
  if (was.moved || e.type === 'pointercancel') return;
  const h = pick(e.clientX, e.clientY);
  if (!h) { selectNone(); return; }
  if (h.a) { select(h.a, h.c); return; }
  if (h.floor) {
    selectNone();
    if (mode === 'top') { setMode('walk'); P.x = Math.min(HALLX - 0.5, Math.max(0.5, h.floor.x)); P.z = Math.min(-0.6, Math.max(HALLZ + 0.6, h.floor.z)); if (collide(P.x, P.z)) { const [i, j] = nearFree(...cellOf(P.x, P.z)); P.x = (i + 0.5) * GS; P.z = -(j + 0.5) * GS; } return; }
    const tx = h.floor.x, tz = h.floor.z; if (collide(tx, tz)) return;
    const pts2 = sight(P.x, P.z, tx, tz) ? [{ x: tx, z: tz }] : route(tx, tz);
    auto = { pts: pts2, i: 0, speed: 2.6 }; wake();
  }
}
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (mode === 'top') O.r = Math.min(60, Math.max(6, O.r * (1 + Math.sign(e.deltaY) * 0.09)));
  else { const st = -Math.sign(e.deltaY) * 0.5, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), dx = -sy * st, dz = -cy * st; if (!collide(P.x + dx, P.z + dz)) { P.x += dx; P.z += dz; } }
  wake();
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target === q) return;
  keys[e.code] = true;
  if (e.code === 'Escape') selectNone();
  if (/^(Key[WASD]|Arrow)/.test(e.code)) { if (tour) { auto = null; tour = null; $('b-tour').setAttribute('aria-pressed', 'false'); } else if (auto) auto = null; e.preventDefault(); wake(); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('resize', resize);

/* joystick (toque) */
const joy = { x: 0, y: 0 }, jEl = $('joy'), jK = jEl.firstElementChild;
if (TOUCH) jEl.hidden = false;
let jId = null;
jEl.addEventListener('pointerdown', (e) => { jId = e.pointerId; jEl.setPointerCapture(e.pointerId); jmove(e); if (tour) { auto = null; tour = null; } else auto = null; });
jEl.addEventListener('pointermove', (e) => { if (e.pointerId === jId) jmove(e); });
const jend = () => { jId = null; joy.x = joy.y = 0; jK.style.transform = ''; };
jEl.addEventListener('pointerup', jend); jEl.addEventListener('pointercancel', jend);
function jmove(e) { const r = jEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } joy.x = dx; joy.y = -dy; jK.style.transform = 'translate(' + dx * 32 + 'px,' + dy * 32 + 'px)'; if (mode !== 'walk') setMode('walk'); wake(); }

/* botões */
$('m-walk').addEventListener('click', () => setMode('walk'));
$('m-top').addEventListener('click', () => setMode('top'));
$('b-tour').addEventListener('click', () => { if (tour) { auto = null; tour = null; $('b-tour').setAttribute('aria-pressed', 'false'); $('cap').hidden = true; } else startTour(); });
$('b-home').addEventListener('click', () => { selectNone(); setMode('walk'); Object.assign(P, START); auto = null; wake(); });
$('b-lay').addEventListener('click', () => { const l = $('lay'), o = l.hidden; l.hidden = !o; if (o && innerWidth < 760) $('info').hidden = true; $('b-lay').setAttribute('aria-expanded', String(o)); });
document.querySelectorAll('#lay input[type=checkbox]').forEach((c) => c.addEventListener('change', () => { lay[c.dataset.l] = c.checked; applyLayers(); }));
$('ex').addEventListener('input', (e) => { expl = +e.target.value / 100 * 0.9; if (expl > 0 && mode === 'walk') setMode('top'); applyLayers(); });
$('qa').addEventListener('click', () => setQuality('a'));
$('qb').addEventListener('click', () => setQuality('b'));
function buildLevelButtons() {
  const box = $('lv'), mk = (t, k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(k === lvOnly)); b.addEventListener('click', () => { lvOnly = k; box.querySelectorAll('button').forEach((x, i) => x.setAttribute('aria-pressed', String(i - 1 === k))); applyLayers(); }); box.appendChild(b); };
  mk('Todas', -1); for (let k = 0; k < 5; k++) mk('P' + (k + 1), k);
}
let hintT = 0;
function hint() {
  const h = $('hint');
  h.textContent = mode === 'top' ? 'Arraste para girar · rodinha aproxima · botão direito move · toque no chão para descer' : TOUCH ? 'Arraste para olhar · use o círculo para andar · toque numa caixa para ver' : 'Arraste para olhar · W A S D andam · clique no chão para ir · clique numa caixa para ver';
  h.classList.remove('off'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.add('off'), 7000);
}

/* ===================== início ===================== */
async function start() {
  prog(0.05, 'Carregando os produtos…');
  await Promise.all([loadData(), document.fonts.load('800 40px "Funnel Display"'), document.fonts.load('700 20px "Geist Mono"'), document.fonts.load('600 20px "Geist"')].map((p) => p.catch(() => {})));
  prog(0.2, 'Gerando texturas…'); await frame();
  X = makeTextures(); mats(); makeEnv();
  prog(0.45, 'Montando estrutura…'); await frame();
  buildHall(); buildLamps(); buildRacks(); buildSigns(); buildCabinet();
  rackUprights = G.rack.children.filter((m) => m.isInstancedMesh);
  prog(0.7, 'Colocando os produtos nas prateleiras…'); await frame();
  palletList = []; buildProducts(); buildPallets(); R.shadowMap.needsUpdate = true;
  if (!LITE) bakeProbe();
  /* as luminárias acesas já ficaram gravadas no HDR e no mapa de luz do piso: tira as luzes de tempo real (shader bem mais leve) */
  buildLevelButtons();
  const nP = Object.keys(DATA.it).length, nA = Object.keys(DATA.ad).length;
  $('sub').textContent = 'Galpão · LD1 a LD4 · ' + nP + ' produtos com saldo em ' + nA + ' endereços';
  prog(0.9, 'Acendendo as luzes…'); await frame();
  setQuality(quality); applyLayers(); hint();
  prog(0.95, 'Preparando os gráficos…'); await (R.compileAsync ? R.compileAsync(S, cam) : Promise.resolve(R.compile(S, cam))).catch(() => {});
  prog(1); await frame();
  await heal();
  LD.done();
  const h = decodeURIComponent(location.hash.slice(1)).toUpperCase();
  if (h && SLOT[h]) setTimeout(() => { select(h); goTo(h); }, 400);
  else if (h && DATA.it[h]) { const a = Object.keys(DATA.ad).find((x) => DATA.ad[x].some((r) => r[0] === h)); if (a) setTimeout(() => { select(a, h); goTo(a); }, 400); }
  /* confere saldo e endereços com o Protheus (sem travar a tela) */
  refreshLive().then((changed) => {
    if (changed) { palletList = []; if (palletMesh) { palletMesh.parent.remove(palletMesh); palletMesh.geometry.dispose(); palletMesh = null; } buildProducts(); buildPallets(); R.shadowMap.needsUpdate = true; applyLayers(); if (sel) select(sel.a, sel.c); }
    const n = Object.keys(DATA.it).filter((c) => DATA.it[c][2] > 0).length;
    $('sub').textContent = 'Galpão · LD1 a LD4 · ' + n + ' produtos com saldo · atualizado com o Protheus agora';
  }).catch(() => {});
}
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
/* confere a imagem de verdade (a da tela, depois do tom e do pós) e, se a placa de vídeo entregar tudo branco,
   tudo preto ou uma cor só, desce de nível até aparecer: ambiente simples → sem sombras e sem pós → material leve → básico. */
function outputBad() {
  render();
  const gl = R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let n = 0, wh = 0, bk = 0, sum = 0, sq = 0;
  for (let i = 0; i < px.length; i += 4 * 7) { const l = (px[i] + px[i + 1] + px[i + 2]) / 3; n++; sum += l; sq += l * l; if (l > 244) wh++; if (l < 3) bk++; }
  const sd = Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2));
  if (window.__mlForceBad > 0) { window.__mlForceBad--; return true; } // só testes
  return wh > n * 0.6 || bk > n * 0.9 || sd < 3;
}
let healLv = 0;
function simpleMats(kind) {
  const cache = new Map();
  const conv = (m) => {
    if (!m || !m.isMaterial || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) return m;
    if (cache.has(m)) return cache.get(m);
    const C = kind === 'basic' ? T.MeshBasicMaterial : T.MeshLambertMaterial;
    const n = new C({ color: m.color, map: m.map, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors, depthWrite: m.depthWrite, lightMap: m.lightMap, lightMapIntensity: m.lightMapIntensity || 1, aoMap: m.aoMap, aoMapIntensity: m.aoMapIntensity == null ? 1 : m.aoMapIntensity });
    if (kind !== 'basic' && m.emissive) { n.emissive = m.emissive; n.emissiveMap = m.emissiveMap; n.emissiveIntensity = Math.min(1.5, m.emissiveIntensity || 1); }
    if (kind === 'basic' && m.emissive && (m.emissiveIntensity || 0) > 1) n.color = new T.Color(0xfff6e8);
    cache.set(m, n); return n;
  };
  S.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material); });
  for (const k in M) M[k] = conv(M[k]);
}
async function heal() {
  const steps = [
    () => { makeEnv(); },
    () => { quality = 'b'; R.shadowMap.enabled = false; resize(); },
    () => { S.environment = null; simpleMats('lambert'); S.add(new T.AmbientLight(0xffffff, 1.1), new T.HemisphereLight(0xf2f4f7, 0x55504a, 0.9)); },
    () => { simpleMats('basic'); R.toneMapping = T.NoToneMapping; },
  ];
  try {
    updateCam();
    while (outputBad()) {
      if (healLv >= steps.length) { fatal('A placa de vídeo deste computador não está desenhando o 3D.', 'Abra chrome://gpu e mande um print para o suporte · ' + GPU); await new Promise(() => {}); }
      console.warn('MACLED 3D: imagem errada, descendo para o nível ' + (healLv + 1));
      steps[healLv++]();
      S.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
      await frame(); updateCam();
    }
  } catch (e) { console.warn(e); }
}
start().catch((e) => { console.error(e); fatal('Não consegui montar o 3D neste computador.', (e && e.message) + ' · ' + GPU); });

/* para testes automáticos */
window.__ml3d = { freeze: (v) => { frozen = v; }, step: (dt) => { advance(dt); updateCam(); render(); drawMM(); }, P, O, setMode, goTo, select, startTour, wake, get SLOT() { return SLOT; }, get DATA() { return DATA; }, setQuality, applyLayers, lay };
