/* Stoq · MACLED em 3D (galpão das ruas LD1–LD4).
   Tudo é gerado em código: porta-paletes, caixas, texturas (concreto, bloco, laje nervurada, MDF, papelão),
   ambiente de luz (HDR gerado + luminárias redondas) e etiquetas. Os produtos vêm de dados.json
   (API do Protheus: saldo e endereço LD) e são atualizados ao abrir pela mesma API.
   Planta (vídeo do caio, 29/12): porão em L, cada LD é um corredor (E = estante da esquerda, D = da direita), começa no LD1
   (pé da escada) e acaba no LD4 (porta de enrolar até a veneziana do fundo). Cada quadrado é uma coluna (C01…), cada andar
   uma prateleira (P01 embaixo). LD1 e LD2 com longarina laranja e MDF; LD3 e LD4 com longarina amarela.
   Técnicas de jogo: luz do piso assada com sombra das estantes, AO de contato, uma luz com sombra (sol da porta) em mapa
   estático, instâncias para tudo que repete, atlas único de etiquetas, desenho só quando algo muda. */
import * as T from '../vendor/three.module.min.js';
import { RoomEnvironment, EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, BufferGeometryUtils } from '../vendor/three-addons.js';

const $ = (id) => document.getElementById(id);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH = matchMedia('(pointer: coarse)').matches;
const API = 'https://pygedyytlcplfweibenv.supabase.co/rest/v1/rpc/protheus_consulta';
const KEY = 'sb_publishable_Wo0BJpc1B3O8Feog9to3yQ_PcBZfNcQ';
function prog(p, s) { $('ld-i').style.width = Math.round(p * 100) + '%'; if (s) $('ld-s').textContent = s; }
const nf = (v, d) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: d == null ? 3 : d });

/* ===================== planta do porão (metros; x = largura da esquerda p/ direita, z = fundo, frente em z=0) =====================
   Leitura do vídeo (29/12): cada LD é um corredor; E = estante da esquerda, D = da direita de quem entra.
   Escada de entrada na cabeça do LD1; LD2 à direita do LD1 (com parede de bloco entre eles), depois LD3; o LD4 começa
   na porta de enrolar, vai até o fundo (o mais comprido) e termina na parede com a veneziana. Pilares de concreto nos corredores. */
const BW = 2.3, RD = 1.0, CH = 3.5, RH = 3.0; // largura do quadrado (coluna), profundidade, pé-direito, altura do porta-palete
const FZ = -3.0; // cabeceira das estantes (fim do corredor da frente)
const HALLX = 17.1, BACKL = -26.2, BACKR = -32.6, STEPX = 9.1; // largura; fundo da parte esquerda e da direita (planta em L)
/* estantes: x0..x1, f = lado da frente (+1 olha para +x), n = prateleiras, nb = colunas, col0 = número da 1ª coluna */
const LINES = [
  { id: 'LD1E', x0: 0.1, x1: 1.1, f: 1, n: 5, beam: 'or', rua: 'LD1', lado: 'E', nb: 9, col0: 1 },
  { id: 'LD2E', x0: 3.65, x1: 4.65, f: 1, n: 4, beam: 'or', rua: 'LD2', lado: 'E', nb: 9, col0: 1 },
  { id: 'LD2D', x0: 7.05, x1: 8.05, f: -1, n: 4, beam: 'or', rua: 'LD2', lado: 'D', nb: 9, col0: 1 },
  { id: 'LD3E', x0: 8.1, x1: 9.1, f: 1, n: 4, beam: 'ye', rua: 'LD3', lado: 'E', nb: 9, col0: 1 },
  { id: 'LD3D', x0: 11.5, x1: 12.5, f: -1, n: 4, beam: 'ye', rua: 'LD3', lado: 'D', nb: 12, col0: 1 },
  { id: 'LD4E', x0: 12.55, x1: 13.55, f: 1, n: 5, beam: 'ye', rua: 'LD4', lado: 'E', nb: 12, col0: 1 },
  { id: 'LD4D', x0: 16.0, x1: 17.0, f: -1, n: 3, beam: 'ye', rua: 'LD4', lado: 'D', nb: 4, col0: 6 },
];
LINES.forEach((L) => { L.z0 = FZ - (L.col0 - 1) * BW; L.z1 = L.z0 - L.nb * BW; });
/* corredores (um por LD) e corredores transversais: frente (todos), fundo esquerdo (LD1–LD3), fundo direito (LD3–LD4) */
const CORR = [
  { x: 2.3, x0: 1.1, x1: 3.5, zEnd: BACKL, name: 'LD1', sub: 'esquerda colunas 01 a 09 · direita parede' },
  { x: 5.95, x0: 4.65, x1: 7.05, zEnd: BACKL, name: 'LD2', sub: 'esquerda e direita · colunas 01 a 09' },
  { x: 10.3, x0: 9.1, x1: 11.5, zEnd: BACKR, name: 'LD3', sub: 'esquerda 01 a 09 · direita 01 a 12' },
  { x: 14.85, x0: 13.55, x1: 15.95, zEnd: BACKR, name: 'LD4', sub: 'esquerda 01 a 12 · direita 06 a 09' },
];
const CROSS = [
  { z: -1.4, a: [0, 1, 2, 3] },
  { z: (FZ - 9 * BW + BACKL) / 2, a: [0, 1, 2] },
  { z: (FZ - 12 * BW + BACKR) / 2, a: [2, 3] },
];
const PILLARS = [];
[4.87, 13.77].forEach((x) => { for (let z = -4.6; z > (x < 9 ? BACKL : BACKR) + 2; z -= 6.9) PILLARS.push([x, z]); });
for (let z = -4.6; z > BACKL + 2; z -= 6.9) PILLARS.push([3.575, z]);
PILLARS.push([8.075, FZ + 0.25], [12.525, FZ + 0.25], [STEPX + 0.2, BACKL - 0.2]);
const START = { x: 2.3, z: -0.7, yaw: 0, pitch: -0.05 };
function levelY(L, k) { return 0.11 + k * ((RH - 0.11) / L.n); } // topo do deck da prateleira k (0 = P01)
function levelGap(L) { return (RH - 0.11) / L.n; }
function lineFor(rua, lado) { return LINES.find((l) => l.rua === rua && l.lado === lado) || LINES.find((l) => l.rua === rua); }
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
function bayZ(L, b) { return L.z0 - (b + 0.5) * BW; }
function frontX(L) { return L.f > 0 ? L.x1 : L.x0; }
function corrOf(L) { let best = 0, d = 1e9; CORR.forEach((c, i) => { const dd = Math.abs(c.x - frontX(L)); if (dd < d) { d = dd; best = i; } }); return best; }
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
const R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
R.outputColorSpace = T.SRGBColorSpace;
R.toneMapping = T.AgXToneMapping;
R.toneMappingExposure = 1.0;
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
const ANISO = Math.min(8, R.capabilities.getMaxAnisotropy());
const S = new T.Scene();
S.background = new T.Color(0x0f1113);
S.fog = new T.Fog(0x1a1c1f, 24, 58);
const cam = new T.PerspectiveCamera(66, 1, 0.05, 120);
let quality = TOUCH ? 'b' : 'a';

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
  return X;
}

/* ===================== ambiente HDR gerado (sala com painéis de luz) ===================== */
function makeEnv() {
  const pm = new T.PMREMGenerator(R);
  const env = pm.fromScene(new RoomEnvironment(R), 0.04).texture;
  pm.dispose();
  S.environment = env;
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
  M.up = std({ map: X.up, normalMap: X.upN, normalScale: new T.Vector2(0.6, 0.6), roughness: 0.45, metalness: 0.35, envMapIntensity: 0.54 });
  M.brace = std({ color: 0x1f4c9c, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.48 });
  M.or = new T.MeshPhysicalMaterial({ color: 0xd9531c, roughness: 0.42, metalness: 0.25, clearcoat: 0.4, clearcoatRoughness: 0.35, envMapIntensity: 0.54 });
  M.ye = new T.MeshPhysicalMaterial({ color: 0xf0b90c, roughness: 0.42, metalness: 0.25, clearcoat: 0.4, clearcoatRoughness: 0.35, envMapIntensity: 0.54 });
  M.mdf = std({ map: X.mdf, roughness: 0.85, envMapIntensity: 0.30 });
  M.wood = std({ map: X.wood, roughness: 0.9, envMapIntensity: 0.30 });
  M.kraft = std({ map: X.kraft, normalMap: X.kraftN, normalScale: new T.Vector2(0.25, 0.25), roughness: 0.88, envMapIntensity: 0.33 });
  M.white = std({ map: X.white, roughness: 0.7, envMapIntensity: 0.36 });
  M.crate = std({ map: X.crate, normalMap: X.crateN, normalScale: new T.Vector2(0.6, 0.6), roughness: 0.55, envMapIntensity: 0.42 });
  M.yline = std({ color: 0xe8b40c, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  M.dark = std({ color: 0x2a2d31, roughness: 0.55, metalness: 0.6 });
  M.grey = std({ color: 0x9da2a6, roughness: 0.42, metalness: 0.65 });
  M.steel = std({ color: 0xc9cdd0, roughness: 0.28, metalness: 0.95 });
  M.red = new T.MeshPhysicalMaterial({ color: 0xb5121b, roughness: 0.35, clearcoat: 0.8 });
  M.lamp = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e2, emissiveIntensity: 3.2 });
  M.door = std({ color: 0x7f878c, roughness: 0.5, metalness: 0.55 });
  M.hit = new T.MeshBasicMaterial({ visible: false });
  M.cream = std({ color: 0xddd6c1, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.5 });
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
  const o = LINES.map((L) => [L.x0 - 0.02, L.z1, L.x1 + 0.02, L.z0, RH + 0.35]);
  o.push([3.5, LINES[0].z1, 3.65, FZ, CH]);
  PILLARS.forEach(([x, z]) => o.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2, CH]));
  o.push([16.35, -6.3, 17.05, -3.3, 2.1], [16.5, -11.7, 17.05, -10.5, 2.0]);
  return o;
}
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
function inside(x, z) { return x > 0 && x < HALLX && z < 0 && z > (x < STEPX ? BACKL : BACKR); }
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
        /* luz do dia entrando pela porta de enrolar */
        const ddx = (x - 15.0) / 2.2, ddz = (z + 0.2) / 7.5; if (z > -9) e += 1.6 * Math.exp(-(ddx * ddx + ddz * ddz) * 1.4);
      }
      const v = Math.pow(1 - Math.exp(-e * 1.25), 1 / 2.2) * 255, k = (j * w + i) * 4;
      d[k] = v; d[k + 1] = v * 0.995; d[k + 2] = v * 0.985; d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    g.filter = 'blur(1.4px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none';
  });
}
function lShape(inset) {
  const s = new T.Shape(), i = inset || 0;
  s.moveTo(i, i); s.lineTo(HALLX - i, i); s.lineTo(HALLX - i, -BACKR - i); s.lineTo(STEPX + i, -BACKR - i); s.lineTo(STEPX + i, -BACKL - i); s.lineTo(i, -BACKL - i); s.closePath();
  return s;
}
function wallTex(w, h) { const g = new T.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / 1.55, u.getY(i) * h / 1.55); return g; }
function buildHall() {
  /* piso em L com mapa de luz assado e oclusão de contato */
  const W = HALLX, D = -BACKR, fg = new T.ShapeGeometry(lShape());
  fg.rotateX(-Math.PI / 2);
  const uv = fg.attributes.uv, uv1 = new Float32Array(uv.count * 2), p = fg.attributes.position;
  for (let i = 0; i < uv.count; i++) { uv.setXY(i, p.getX(i) / 3.2, -p.getZ(i) / 3.2); uv1[i * 2] = p.getX(i) / W; uv1[i * 2 + 1] = 1 + p.getZ(i) / D; }
  fg.setAttribute('uv1', new T.BufferAttribute(uv1, 2));
  const SC = TOUCH ? 7 : 10, lm = bakeFloor(W, D, SC);
  const ao = cvs(Math.round(W * 20), Math.round(D * 20), (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.filter = 'blur(7px)'; g.fillStyle = 'rgba(0,0,0,.7)';
    occluders().forEach((o) => g.fillRect(o[0] * 20 - 3, -o[3] * 20 - 3, (o[2] - o[0]) * 20 + 6, (o[3] - o[1]) * 20 + 6));
    g.filter = 'blur(10px)'; g.fillStyle = 'rgba(0,0,0,.5)';
    g.fillRect(0, 0, w, 8); g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h); g.fillRect(0, -BACKL * 20 - 8, STEPX * 20, 8); g.fillRect(STEPX * 20 - 4, -BACKL * 20, 8, (BACKL - BACKR) * 20); g.fillRect(STEPX * 20, h - 8, w, 8);
  });
  const lmT = tex(lm, true); lmT.channel = 1; lmT.wrapS = lmT.wrapT = T.ClampToEdgeWrapping;
  const aoT = tex(ao, false); aoT.channel = 1; aoT.wrapS = aoT.wrapT = T.ClampToEdgeWrapping;
  M.floor.lightMap = lmT; M.floor.lightMapIntensity = 1.05; M.floor.aoMap = aoT; M.floor.aoMapIntensity = 1;
  const floor = addMesh(fg, M.floor, G.base, 0, 0, 0); floor.name = 'floor'; PICK.push(floor);

  /* paredes de bloco pintado com faixa vinho (como no vídeo) */
  const wallH = CH;
  const wl = (x, z, w, ry, par) => {
    const m = new T.Mesh(wallTex(w, wallH), M.wall); m.position.set(x, wallH / 2, z); m.rotation.y = ry; m.receiveShadow = true; (par || G.wall).add(m);
    const b = new T.Mesh(new T.PlaneGeometry(w, 0.34), M.wine); b.position.set(x + Math.sin(ry) * 0.006, 0.17, z + Math.cos(ry) * 0.006); b.rotation.y = ry; (par || G.wall).add(b);
    return m;
  };
  wl(0, BACKL / 2, -BACKL, Math.PI / 2);
  wl(STEPX / 2, BACKL, STEPX, 0);
  wl(STEPX, (BACKL + BACKR) / 2, BACKL - BACKR, Math.PI / 2);
  wl((STEPX + HALLX) / 2, BACKR, HALLX - STEPX, 0);
  wl(HALLX, BACKR / 2, -BACKR, -Math.PI / 2);
  /* parede da frente: vão da escada (cabeça do LD1) e porta de enrolar (cabeça do LD4) */
  const sx0 = 1.2, sx1 = 3.4, dx0 = 13.7, dx1 = 16.3;
  [[sx0 / 2, sx0], [(sx1 + dx0) / 2, dx0 - sx1], [(dx1 + HALLX) / 2, HALLX - dx1]].forEach(([x, w]) => frontWall.push(wl(x, 0, w, Math.PI)));
  const lint = new T.Mesh(wallTex(dx1 - dx0, wallH - 2.9), M.wall); lint.position.set((dx0 + dx1) / 2, 2.9 + (wallH - 2.9) / 2, 0); lint.rotation.y = Math.PI; G.wall.add(lint); frontWall.push(lint);
  /* parede entre LD1 e LD2 (lado direito do LD1), com chapas perfuradas e papéis de identificação */
  const pz0 = FZ, pz1 = LINES[0].z1;
  addMesh(boxUV(0.15, CH, pz0 - pz1, 1), M.wall, G.wall, 3.575, CH / 2, (pz0 + pz1) / 2);
  [3.49, 3.66].forEach((x, i) => { const b = new T.Mesh(new T.PlaneGeometry(pz0 - pz1, 0.34), M.wine); b.position.set(x, 0.17, (pz0 + pz1) / 2); b.rotation.y = i ? Math.PI / 2 : -Math.PI / 2; G.wall.add(b); });
  const peg = cvs(512, 512, (g, w, h) => { g.fillStyle = '#4b5056'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2d31'; for (let y = 10; y < h; y += 20) for (let x = 10; x < w; x += 20) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); } for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(246,245,240,.95)'; const x = 20 + (i % 4) * 120, y = 24 + Math.floor(i / 4) * 120; g.fillRect(x, y, 90, 64); g.fillStyle = '#333'; g.fillRect(x + 8, y + 10, 60, 6); g.fillRect(x + 8, y + 24, 44, 5); g.fillRect(x + 8, y + 44, 70, 12); } grain(g, w, h, 1, 1, 14); });
  const pegM = new T.MeshStandardMaterial({ map: tex(peg, true), roughness: 0.55, metalness: 0.5, envMapIntensity: 0.5 });
  for (let z = FZ - 0.9; z > pz1 + 1.3; z -= 3.3) { const m = new T.Mesh(new T.PlaneGeometry(1.25, 1.25), pegM); m.position.set(3.485, 1.55, z); m.rotation.y = -Math.PI / 2; G.wall.add(m); }
  COLL.push([3.45, pz1, 3.7, pz0]);
  /* colisão das paredes externas */
  COLL.push([-1, -0.12, sx0, 1], [sx1, -0.12, HALLX + 1, 1], [sx0 - 0.2, 0.2, sx1 + 0.2, 8], [-1, BACKL - 1, 0.1, 1], [HALLX - 0.1, BACKR - 1, HALLX + 1, 1],
    [-1, BACKL - 3, STEPX, BACKL + 0.12], [STEPX - 3, BACKR - 1, STEPX + 0.12, BACKL], [STEPX, BACKR - 1, HALLX + 1, BACKR + 0.12]);

  /* escada de entrada (sobe para fora, paredes de azulejo branco) */
  const tl = cvs(256, 256, (g, w, h) => { g.fillStyle = '#d8d9d6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a7aaa8'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); } blotch(g, w, h, 8, 'rgba(255,255,255,A)', 10, 50, 0.3); grain(g, w, h, 1, 1, 10); });
  const tileM = new T.MeshStandardMaterial({ map: tex(tl, true, 1, 1), roughness: 0.25, envMapIntensity: 0.7 });
  const st = new T.Group(); const nS = 17, rise = 0.2, run = 0.28;
  const steps = []; for (let i = 0; i < nS; i++) steps.push([(sx0 + sx1) / 2, rise * (i + 0.5) - 0.0, 0.14 + run * (i + 0.5), sx1 - sx0, 1, 1]);
  inst(boxUV(1, rise, run, 1), M.conc, steps, st);
  const nos = steps.map((q) => [q[0], q[1] + rise / 2 - 0.01, q[2] - run / 2 + 0.02, sx1 - sx0, 1, 1]); inst(new T.BoxGeometry(1, 0.02, 0.04), M.dark, nos, st);
  const sl = nS * run + 0.5;
  [[sx0, Math.PI / 2], [sx1, -Math.PI / 2]].forEach(([x, ry]) => { const g = new T.PlaneGeometry(sl, CH + 3.6), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * sl / 0.6, u.getY(i) * (CH + 3.6) / 0.6); const m = new T.Mesh(g, tileM); m.position.set(x, (CH + 3.6) / 2, sl / 2); m.rotation.y = ry; st.add(m); });
  const rail = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, Math.hypot(nS * run, nS * rise), 10), M.steel); rail.position.set(sx1 - 0.08, nS * rise / 2 + 0.95, nS * run / 2 + 0.14); rail.rotation.x = Math.atan2(nS * run, nS * rise); st.add(rail);
  const sky = new T.Mesh(new T.PlaneGeometry(sx1 - sx0, 2.6), new T.MeshBasicMaterial({ color: 0xe9eef2 })); sky.position.set((sx0 + sx1) / 2, nS * rise + 1.3, sl); sky.rotation.y = Math.PI; st.add(sky);
  const sc = new T.Mesh(new T.PlaneGeometry(sx1 - sx0, sl), M.conc); sc.rotation.x = Math.PI / 2 + Math.atan2(nS * rise - 1, sl); sc.position.set((sx0 + sx1) / 2, CH + nS * rise / 2 + 0.3, sl / 2); st.add(sc);
  G.base.add(st);

  /* porta de enrolar aberta até 2,2 m, com o pátio claro lá fora e luz do dia entrando */
  const dc = cvs(256, 512, (g, w, h) => { g.fillStyle = '#7b8388'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 14) { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(0, y + 9, w, 4); } blotch(g, w, h, 20, 'rgba(40,40,40,A)', 10, 60, 0.25); grain(g, w, h, 1, 1, 18); });
  const door = new T.Mesh(new T.PlaneGeometry(dx1 - dx0, 0.7), new T.MeshStandardMaterial({ map: tex(dc, true, 1, 0.18), roughness: 0.45, metalness: 0.6, envMapIntensity: 0.6, side: T.DoubleSide }));
  door.position.set((dx0 + dx1) / 2, 2.55, 0.06); door.rotation.y = Math.PI; G.wall.add(door);
  const drum = new T.Mesh(new T.CylinderGeometry(0.24, 0.24, dx1 - dx0 + 0.2, 20), M.door); drum.rotation.z = Math.PI / 2; drum.position.set((dx0 + dx1) / 2, 3.15, -0.3); G.wall.add(drum);
  const yard = new T.Mesh(new T.PlaneGeometry(6, 8), new T.MeshStandardMaterial({ color: 0xbfc1bd, map: X.floor, roughness: 0.9, emissive: 0x8d8f8a, emissiveIntensity: 0.6 })); yard.rotation.x = -Math.PI / 2; yard.position.set((dx0 + dx1) / 2, -0.01, 4.2); G.base.add(yard);
  const out = new T.Mesh(new T.PlaneGeometry(9, 6), new T.MeshBasicMaterial({ color: 0xf3f6f8 })); out.position.set((dx0 + dx1) / 2, 2.5, 7.8); out.rotation.y = Math.PI; G.base.add(out);
  const thr = cvs(512, 32, (g, w, h) => { for (let x = -h; x < w; x += 36) { g.fillStyle = '#e8b40c'; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 18, h); g.lineTo(x + 18 + h, 0); g.lineTo(x + h, 0); g.fill(); g.fillStyle = '#16181b'; g.beginPath(); g.moveTo(x + 18, h); g.lineTo(x + 36, h); g.lineTo(x + 36 + h, 0); g.lineTo(x + 18 + h, 0); g.fill(); } grain(g, w, h, 1, 1, 30); });
  const tm = new T.Mesh(new T.PlaneGeometry(dx1 - dx0, 0.14), new T.MeshStandardMaterial({ map: tex(thr, true), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 })); tm.rotation.x = -Math.PI / 2; tm.position.set((dx0 + dx1) / 2, 0.004, -0.12); G.base.add(tm);
  COLL.push([dx0 - 0.2, -0.12, dx1 + 0.2, 9]);
  /* raio de sol com poeira (planos aditivos, sem custo de sombra) */
  const beam = cvs(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,250,240,.0)'); gr.addColorStop(0.15, 'rgba(255,250,240,.55)'); gr.addColorStop(1, 'rgba(255,250,240,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h); });
  const bm = new T.MeshBasicMaterial({ map: tex(beam, true), transparent: true, opacity: 0.11, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  for (let i = 0; i < 3; i++) { const m = new T.Mesh(new T.PlaneGeometry(2.2, 7.5), bm); m.position.set(15.0 + (i - 1) * 0.5, 1.1, -3.4); m.rotation.set(-Math.PI / 2 + 0.28, 0, (i - 1) * 0.5); G.base.add(m); }

  /* laje nervurada em L, vigas transversais e pilares quadrados */
  const cs = new T.Shape(); cs.moveTo(0, 0); cs.lineTo(HALLX, 0); cs.lineTo(HALLX, BACKR); cs.lineTo(STEPX, BACKR); cs.lineTo(STEPX, BACKL); cs.lineTo(0, BACKL); cs.closePath();
  const cgeo = new T.ShapeGeometry(cs); cgeo.rotateX(Math.PI / 2);
  const cu = cgeo.attributes.uv, cp = cgeo.attributes.position; for (let i = 0; i < cu.count; i++) cu.setXY(i, cp.getX(i) / 2.4, -cp.getZ(i) / 0.55);
  const ce = new T.Mesh(cgeo, M.ceil); ce.position.set(0, CH, 0); G.ceil.add(ce);
  const vb = []; for (let z = -4.6; z > BACKR + 1; z -= 6.9) { const x0 = z > BACKL ? 0 : STEPX; vb.push([(x0 + HALLX) / 2, CH - 0.17, z, HALLX - x0, 0.34, 0.3]); }
  vb.push([3.575, CH - 0.17, (FZ + BACKL) / 2, 0.3, 0.34, -BACKL]); vb.push([13.77, CH - 0.17, BACKR / 2, 0.3, 0.34, -BACKR]);
  inst(boxUV(1, 1, 1, 1), M.conc, vb, G.ceil);
  const pg = boxUV(0.4, CH, 0.4, CH); X.pillar.offset.y = 0.5;
  PILLARS.forEach(([x, z]) => { addMesh(pg, M.pillar, G.wall, x, CH / 2, z, true); COLL.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2]); });
  /* extintores (pilares da frente e perto da porta) e placas de saída */
  [[8.075, FZ + 0.46, 0], [12.525, FZ + 0.46, 0], [17.05, -6.7, -Math.PI / 2]].forEach(([x, z, ry]) => { const e = new T.Group(); const b = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.52, 20), M.red); b.position.y = 0.26; e.add(b); const h = new T.Mesh(new T.CylinderGeometry(0.03, 0.04, 0.08, 10), M.dark); h.position.y = 0.55; e.add(h); const hose = new T.Mesh(new T.TorusGeometry(0.09, 0.012, 6, 16, Math.PI), M.dark); hose.position.set(0.09, 0.42, 0); hose.rotation.z = -Math.PI / 2; e.add(hose); e.position.set(x, 0.9, z); e.rotation.y = ry; G.wall.add(e);
    const pl = new T.Mesh(new T.PlaneGeometry(0.3, 0.3), M.fireSign); pl.position.set(x + (ry ? -0.006 : 0), 1.85, z + (ry ? 0 : 0.006)); pl.rotation.y = ry; G.wall.add(pl); });
}

/* luminárias redondas de sobrepor no teto: no meio de cada corredor (a cada 2 colunas) e nos corredores transversais */
function lampSpots() {
  const s = [];
  CORR.forEach((c) => { for (let z = FZ - BW; z > c.zEnd + 2.0; z -= 2 * BW) s.push([c.x, z]); });
  CORR.forEach((c) => s.push([c.x, -1.4]));
  s.push([5.95, CROSS[1].z], [10.3, CROSS[1].z], [10.3, CROSS[2].z], [14.85, CROSS[2].z]);
  return s;
}
const LIGHTS = [];
let sun = null;
function buildLamps() {
  const body = new T.CylinderGeometry(0.2, 0.2, 0.05, 32), disc = new T.CylinderGeometry(0.175, 0.175, 0.008, 32);
  const spots = lampSpots(), bodies = [], discs = [];
  spots.forEach(([x, z]) => { bodies.push([x, CH - 0.025, z]); discs.push([x, CH - 0.053, z]); });
  inst(body, M.grey, bodies, G.ceil); inst(disc, M.lamp, discs, G.ceil);
  /* luzes de verdade (as outras já estão no mapa de luz do piso e no HDR) */
  spots.forEach(([x, z], i) => { if (i % 2) return; const l = new T.PointLight(0xeef1ff, 3.4, 9, 1.8); l.position.set(x, CH - 0.35, z); S.add(l); LIGHTS.push(l); });
  /* sol entrando pela porta de enrolar: a única luz com sombra dinâmica (mapa de sombra feito uma vez) */
  sun = new T.SpotLight(0xfff0d8, 60, 26, 0.62, 0.6, 1.4); sun.position.set(15.0, 2.6, 5.5); sun.target.position.set(14.6, 0, -9); S.add(sun, sun.target);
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
    COLL.push([L.x0 - 0.12, L.z1 - 0.1, L.x1 + 0.12, L.z0 + 0.1]);
    for (let b = 0; b <= L.nb; b++) {
      const z = L.z0 - b * BW;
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
        beams[L.beam][lk].push([xf - L.f * 0.025, y, zc]); beams[L.beam][lk].push([xb + L.f * 0.025, y, zc]);
        if (L.beam === 'or' || k === L.n) decks[lk].push([(L.x0 + L.x1) / 2, y + 0.064, zc]);
      }
      /* plaquinha da coluna no montante (C01…) */
      if (L.rua) plates.push({ L, b, x: xf + L.f * 0.005, z: L.z0 - b * BW - 0.07 });
    }
  });
  upG.g = boxUV(0.09, RH, 0.07, 0.35);
  inst(upG.g, M.up, ups, G.rack).castShadow = true;
  inst(new T.BoxGeometry(1, 0.022, 0.022), M.brace, braces, G.rack);
  for (let k = 0; k < 6; k++) { [inst(beamG, M.or, beams.or[k], LV[k].rack), inst(beamG, M.ye, beams.ye[k], LV[k].rack), inst(deckG, M.mdf, decks[k], LV[k].rack)].forEach((m) => { if (m) m.castShadow = true; }); }
  /* nas estantes amarelas: prateleira de chapa de madeira clara sobre a longarina (como nas fotos) */
  const yd = Array.from({ length: 6 }, () => []);
  LINES.filter((L) => L.beam === 'ye').forEach((L) => { for (let b = 0; b < L.nb; b++) for (let k = 0; k < L.n; k++) yd[k].push([(L.x0 + L.x1) / 2, levelY(L, k) + 0.004, bayZ(L, b)]); });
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
function quad(uv, x, y, z, w, h, f, k) { labelQuads.push({ uv, x, y, z, w, h, f, k }); }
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
      P.forEach((p) => { pos.push(...p); nor.push(s, 0, 0); });
      uvs.push(q.uv[0], q.uv[1], q.uv[2], q.uv[1], q.uv[2], q.uv[3], q.uv[0], q.uv[3]);
      const o = i * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
    LV[k].tag.add(new T.Mesh(g, mat));
  });
}

/* placas das ruas penduradas no teto e na cabeceira das estantes */
function signTex(t, s) { return tex(cvs(1024, 320, (g, w, h) => { g.fillStyle = '#16181b'; g.fillRect(0, 0, w, h); g.fillStyle = '#e0560f'; g.fillRect(0, h - 22, w, 22); g.fillStyle = '#fff'; g.font = '800 150px "Funnel Display","Geist",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(t, w / 2, h / 2 - 22); if (s) { g.font = '600 40px "Geist",sans-serif'; g.fillStyle = '#c9c9c4'; g.fillText(s, w / 2, h - 60); } }), true); }
function buildSigns() {
  CORR.forEach((c) => {
    const m = new T.Mesh(new T.PlaneGeometry(1.9, 0.6), new T.MeshStandardMaterial({ color: 0x9a9a9a, map: signTex(c.name, c.sub), roughness: 0.85, side: T.DoubleSide }));
    m.position.set(c.x, CH - 0.62, FZ + 0.45); G.tag.add(m);
    [-0.85, 0.85].forEach((dx) => { const r = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.32, 6), M.grey); r.position.set(c.x + dx, CH - 0.16, FZ + 0.45); G.tag.add(r); });
  });
  /* placa na cabeceira de cada estante */
  LINES.forEach((L) => {
    const m = new T.Mesh(new T.PlaneGeometry(0.9, 0.3), new T.MeshStandardMaterial({ map: signTex(L.rua, L.lado === 'E' ? 'lado esquerdo' : 'lado direito'), roughness: 0.5 }));
    m.position.set((L.x0 + L.x1) / 2, 2.35, L.z0 + 0.03); G.tag.add(m);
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
  return { x: xf - L.f * RD / 2, y: levelY(L, k) + (gap - 0.12) / 2, z: bayZ(L, s.bay), w: BW - 0.14, h: gap - 0.12, d: RD - 0.08, L, b: s.bay, k };
}
function placeIn(sb, items, refs, out, rng) {
  /* reparte a largura do quadrado entre os itens do endereço; cada item vira caixas/gavetas */
  const L = sb.L, xf = frontX(L), n = items.length, share = sb.w / n;
  items.forEach((x, i) => {
    const kd = kindOf(x.d), dim = KD[kd].slice();
    const z0 = sb.z + sb.w / 2 - i * share; // começa no lado do C01 (z maior)
    const want = Math.max(1, Math.min(12, Math.round(1 + Math.log10((x.q || 1) + 1) * 1.6)));
    let w = Math.min(dim[0], share - 0.03); const sc = w / dim[0]; let h = dim[1] * Math.max(0.75, sc), d = dim[2];
    const perRow = Math.max(1, Math.floor((share - 0.02) / (w + 0.015))), maxStack = Math.max(1, Math.floor((sb.h - 0.02) / (h + 0.005))), maxDeep = Math.max(1, Math.floor((sb.d) / (d + 0.02)));
    let placed = 0, first = null;
    for (let dd = 0; dd < maxDeep && placed < want; dd++) for (let st = 0; st < maxStack && placed < want; st++) for (let r = 0; r < perRow && placed < want; r++) {
      const jx = (rng() - 0.5) * 0.025, jz = (rng() - 0.5) * 0.02, rot = (rng() - 0.5) * 0.05;
      const bx = xf - L.f * (0.03 + d / 2 + dd * (d + 0.02)) + jx, by = levelY(L, sb.k) + h / 2 + st * (h + 0.004) + 0.002, bz = z0 - 0.015 - w / 2 - r * (w + 0.015) + jz;
      const col = kd === 'crate' || kd === 'bin' ? (rng() < 0.15 ? '#3f4652' : rng() < 0.3 ? '#4a87c9' : '#ffffff') : kd === 'white' ? '#ffffff' : (rng() < 0.5 ? '#ffffff' : rng() < 0.5 ? '#e9dccb' : '#d6c3aa');
      out[KM[kd]].push({ t: [bx, by, bz, d, h, w, rot], c: col, ref: refs ? refs[i] : null });
      if (!first || (dd === 0 && st === 0 && r === 0)) first = { x: bx, y: by, z: bz, w, h, d };
      placed++;
    }
    if (refs && first) {
      /* etiqueta na face da caixa voltada para o corredor */
      const uv = labelItem(x.c, x.q, x.u);
      if (uv) quad(uv, first.x + L.f * (first.d / 2 + 0.002), first.y, first.z, Math.min(0.24, first.w * 0.92), Math.min(0.068, first.h * 0.7), L.f, sb.k);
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
      const uv = labelAddr(a, 'C' + col + ' · P' + (k + 1)); if (uv) quad(uv, frontX(L) + L.f * 0.003, levelY(L, k) - 0.06, bayZ(L, b) + BW / 2 - 0.36, 0.38, 0.105, L.f, k);
    }
    const p = labelPlate('C' + col); if (p) quad(p, frontX(L) + L.f * 0.004, RH - 0.2, L.z0 - b * BW, 0.2, 0.06, L.f, 5);
  } });
  { const s0 = armSlot(), uv = labelAddr('LD4A0ARMEP04', 'Armário · P4'); if (uv) quad(uv, s0.x - s0.d / 2 - 0.004, 1.45, s0.z, 0.38, 0.105, -1, 0); }
  /* estoque sem endereço no sistema (caixas que existem no galpão mas não têm LD no Protheus) */
  const genLv = Array.from({ length: 6 }, () => ({ kraft: [], white: [], crate: [] }));
  seed = 97;
  LINES.forEach((L) => { for (let b = 0; b < L.nb; b++) for (let k = 0; k <= L.n; k++) {
    if (used.has(L.id + '|' + b + '|' + k)) continue;
    const fill = k === L.n ? 0.85 : 0.8; if (rnd() > fill) continue;
    const top = k === L.n, sb = top ? { x: (L.x0 + L.x1) / 2, y: RH + 0.3, z: bayZ(L, b), w: BW - 0.14, h: 0.42, d: RD - 0.1, L, b, k } : slotBox({ L, bay: b, k });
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
  const hm = inst(UNIT, M.hit, hits.map(({ s }) => [s.x, s.y, s.z, s.d, s.h, s.w]), G.hl);
  if (hm) { hm.userData.slots = hits.map((h) => h.a); prodMeshes.push(hm); PICK.push(hm); }
  buildMinimap();
}
const UNIT = new T.BoxGeometry(1, 1, 1);
function placeTop(sb, out) {
  /* palete de madeira com caixas e engradados por cima da estante */
  palletList.push([sb.x, RH + 0.075, sb.z]);
  const n = 2 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const kd = rnd() < 0.3 ? 'crate' : rnd() < 0.3 ? 'white' : 'box', dm = KD[kd], w = dm[0] * 1.3, h = dm[1] * 1.4, d = Math.min(dm[2] * 1.6, RD - 0.15);
    const z = sb.z + BW / 2 - 0.15 - w / 2 - i * (w + 0.05); if (z - w / 2 < sb.z - BW / 2 + 0.1) break;
    out[KM[kd]].push({ t: [sb.x + (rnd() - 0.5) * 0.08, RH + 0.15 + h / 2, z, d, h, w, (rnd() - 0.5) * 0.12], c: kd === 'crate' ? (rnd() < 0.5 ? '#ffffff' : '#7a2b2b') : '#ffffff', ref: null });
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
  /* armário de gavetas (LD4A0ARM) na parede direita do LD4, como no vídeo */
  return { arm: true, x: HALLX - 0.33, y: 1.05, z: -11.1, w: 1.15, h: 2.1, d: 0.55, L: LINES[5], b: 0, k: 3 };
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
  cab.position.set(A.x, 0, A.z); G.base.add(cab); COLL.push([A.x - A.d / 2 - 0.05, A.z - A.w / 2, HALLX, A.z + A.w / 2]);

  /* estante cinza de cantoneira com engradados (perto da porta) */
  const gs = new T.Group(), sx = HALLX - 0.38, sz0 = -3.3, sz1 = -6.3;
  const ang = []; [sz0, (sz0 + sz1) / 2, sz1].forEach((z) => [sx - 0.3, sx + 0.3].forEach((x) => ang.push([x, 1.05, z])));
  inst(new T.BoxGeometry(0.04, 2.1, 0.04), M.grey, ang, gs);
  const shv = []; [0.25, 0.85, 1.45, 2.05].forEach((y) => shv.push([sx, y, (sz0 + sz1) / 2, 1, 1, 1])); inst(new T.BoxGeometry(0.62, 0.02, sz0 - sz1), M.grey, shv, gs);
  const crates = [], cc = []; seed = 41;
  [0.27, 0.87, 1.47, 2.07].forEach((y) => { for (let z = sz0 - 0.3; z > sz1 + 0.25; z -= 0.46) { if (rnd() < 0.18) continue; crates.push([sx, y + 0.13, z, 0.5, 0.26, 0.4, (rnd() - 0.5) * 0.1]); cc.push(['#4a87c9', '#d9622b', '#3f4652', '#6d2a27', '#ffffff'][Math.floor(rnd() * 5)]); } });
  inst(UNIT, M.crate, crates, gs, cc).castShadow = true; G.base.add(gs);
  /* quadros elétricos com eletrodutos */
  const qe = new T.Group();
  [[-7.6, 0.5, 0.7, M.dark], [-8.3, 0.45, 0.55, M.grey], [-8.9, 0.4, 0.5, M.dark]].forEach(([z, w, h, m], i) => { const b = new T.Mesh(new T.BoxGeometry(0.18, h, w), m); b.position.set(HALLX - 0.1, 1.5 - i * 0.12, z); b.castShadow = true; qe.add(b); const c = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, CH - 1.5 - h / 2 + 0.12, 8), M.dark); c.position.set(HALLX - 0.08, (CH + 1.5 + h / 2) / 2 - i * 0.06, z); qe.add(c); });
  G.base.add(qe);
  /* veneziana creme na parede do fundo (final do LD4) e escada plataforma de aço */
  const vc = cvs(256, 256, (g, w, h) => { g.fillStyle = '#ddd6c1'; g.fillRect(0, 0, w, h); for (let y = 16; y < h - 10; y += 12) { g.fillStyle = 'rgba(60,55,45,.45)'; g.fillRect(14, y, w - 28, 4); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(14, y - 3, w - 28, 2); } g.strokeStyle = '#9b9585'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); grain(g, w, h, 1, 1, 12); });
  const ven = new T.Mesh(new T.PlaneGeometry(1.5, 1.3), new T.MeshStandardMaterial({ map: tex(vc, true), roughness: 0.6, metalness: 0.3 })); ven.position.set(14.85, 1.75, BACKR + 0.02); G.wall.add(ven);
  const lad = new T.Group(); const lw = 0.6, th = Math.atan2(0.6, 1.25);
  [-lw / 2, lw / 2].forEach((x) => { const r = new T.Mesh(new T.BoxGeometry(0.035, Math.hypot(0.6, 1.25), 0.05), M.steel); r.position.set(x, 0.625, -0.3); r.rotation.x = th; lad.add(r); const b = new T.Mesh(new T.BoxGeometry(0.035, 1.25, 0.035), M.steel); b.position.set(x, 0.625, 0.48); lad.add(b); const p = new T.Mesh(new T.BoxGeometry(0.03, 0.9, 0.03), M.steel); p.position.set(x, 1.7, 0.48); lad.add(p); const hr = new T.Mesh(new T.BoxGeometry(0.03, 0.03, 0.5), M.steel); hr.position.set(x, 2.15, 0.24); lad.add(hr); });
  for (let i = 0; i < 4; i++) { const y = 0.25 * (i + 1), t = new T.Mesh(new T.BoxGeometry(lw, 0.025, 0.16), M.steel); t.position.set(0, y, -0.6 + 0.6 * y / 1.25); lad.add(t); }
  const plat = new T.Mesh(new T.BoxGeometry(lw, 0.03, 0.5), M.steel); plat.position.set(0, 1.25, 0.24); lad.add(plat);
  lad.position.set(15.6, 0, -28.2); lad.rotation.y = Math.PI / 2; lad.traverse((m) => { m.castShadow = true; }); G.base.add(lad); COLL.push([14.9, -28.7, 16.1, -27.6]);
  /* carrinho de inox no corredor da frente */
  const cart = new T.Group();
  [[0.25, 0.25], [-0.25, 0.25], [0.25, -0.35], [-0.25, -0.35]].forEach(([x, z]) => { const l = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.95, 8), M.steel); l.position.set(x, 0.5, z); cart.add(l); });
  [0.15, 0.55, 0.95].forEach((y) => { const s0 = new T.Mesh(new T.BoxGeometry(0.55, 0.02, 0.65), M.steel); s0.position.set(0, y, -0.05); cart.add(s0); });
  cart.position.set(11.2, 0, -1.0); cart.rotation.y = 0.25; cart.traverse((m) => { m.castShadow = true; }); G.base.add(cart); COLL.push([10.8, -1.5, 11.6, -0.5]);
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
  [hlBox, hlFill].forEach((m) => { m.position.set(s.x, s.y + ex, s.z); m.scale.set(s.d + 0.04, s.h + 0.04, s.w + 0.04); m.visible = true; });
}

/* ===================== câmera: andar e vista de cima ===================== */
const P = { x: START.x, z: START.z, yaw: START.yaw, pitch: START.pitch, eye: 1.62 }; // yaw 0 = olhando para -z
const O = { tx: HALLX / 2, tz: BACKR / 2, r: 34, th: -0.55, ph: 0.95 }; // órbita da vista de cima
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
  cam.fov = 66 - e * 22; cam.updateProjectionMatrix(); R.toneMappingExposure = 1.0 + e * 0.3;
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
let frozen = false; // testes: quadro a quadro, sem o laço
function loop(now) {
  raf = 0; if (frozen) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const moving = advance(dt);
  if (moving || dirty) { updateCam(); render(); dirty = false; drawMM(); }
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
/* rotas: grafo pelos corredores (um por LD) e pelos corredores transversais da frente e do fundo */
function rackEnd(i) { return i < 2 ? LINES[0].z1 : LINES[4].z1; }
function corrIndexAt(x, z) { if (z > FZ + 0.1) return -1; for (let i = 0; i < CORR.length; i++) { const c = CORR[i]; if (x > c.x0 - 0.05 && x < c.x1 + 0.05 && z > rackEnd(i) - 0.1) return i; } return -1; }
function crossAt(x, z) { if (z > FZ) return 0; if (z < LINES[4].z1 && x > STEPX) return 2; if (z < LINES[0].z1 && x < STEPX + 2.5) return 1; return -1; }
function route(tx, tz) {
  const nodes = [{ x: P.x, z: P.z }, { x: tx, z: tz }], J = {};
  CROSS.forEach((c, j) => c.a.forEach((i) => { J[i + '|' + j] = nodes.length; nodes.push({ x: CORR[i].x, z: c.z, i, j }); }));
  const E = nodes.map(() => []), link = (a, b) => { const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z); E[a].push([b, d]); E[b].push([a, d]); };
  const js = Object.values(J);
  js.forEach((a) => js.forEach((b) => { if (a < b && (nodes[a].i === nodes[b].i || nodes[a].j === nodes[b].j)) link(a, b); }));
  const att = (n) => { const p = nodes[n], ci = corrIndexAt(p.x, p.z), xj = crossAt(p.x, p.z); js.forEach((k) => { if ((ci >= 0 && nodes[k].i === ci) || (xj >= 0 && nodes[k].j === xj)) link(n, k); }); return [ci, xj]; };
  const [a0, c0] = att(0), [a1, c1] = att(1);
  if ((a0 >= 0 && a0 === a1) || (c0 >= 0 && c0 === c1) || Math.hypot(P.x - tx, P.z - tz) < 1.2) link(0, 1);
  const dist = nodes.map(() => 1e9), prev = nodes.map(() => -1), done = nodes.map(() => false); dist[0] = 0;
  for (;;) { let u = -1; dist.forEach((d, k) => { if (!done[k] && d < 1e9 && (u < 0 || d < dist[u])) u = k; }); if (u < 0 || u === 1) break; done[u] = true; E[u].forEach(([v, w]) => { if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; } }); }
  const out = []; for (let k = 1; k > 0; k = prev[k]) { out.unshift({ x: nodes[k].x, z: nodes[k].z }); if (prev[k] < 0) break; }
  return out.filter((p, i, a) => i === 0 || Math.hypot(p.x - a[i - 1].x, p.z - a[i - 1].z) > 0.05);
}
function goTo(a, done) {
  const s = SLOT[a]; if (!s) return;
  setMode('walk');
  const ci = s.arm ? 3 : corrOf(s.L), cx = CORR[ci].x, tz = s.z, lookY = s.y;
  const stand = { x: s.arm ? s.x - 1.5 : cx + (frontX(s.L) - cx) * 0.12, z: tz };
  const pts = route(stand.x, stand.z);
  showPath([{ x: P.x, z: P.z }, ...pts]);
  const look = { x: s.arm ? s.x : frontX(s.L), y: lookY, z: tz };
  if (RM) { P.x = stand.x; P.z = stand.z; P.yaw = Math.atan2(-(look.x - P.x), -(look.z - P.z)); P.pitch = Math.atan2(look.y - P.eye, Math.abs(look.x - P.x)); wake(); done?.(); return; }
  auto = { pts, i: 0, look, speed: 2.6, done: () => { done?.(); } };
  wake();
}
function setMode(m) {
  if (m === mode) return;
  if (m === 'top') { O.tx = HALLX / 2; O.tz = BACKR / 2 + 1; O.r = 33; }
  mode = m; modeT = 0; auto = null; tour = null; $('cap').hidden = true; $('b-tour').setAttribute('aria-pressed', 'false');
  $('m-walk').setAttribute('aria-pressed', String(m === 'walk')); $('m-top').setAttribute('aria-pressed', String(m === 'top'));
  hint(); wake();
}

/* ===================== tour guiado (do LD1 ao LD4, como no vídeo) ===================== */
let tour = null;
function startTour() {
  setMode('walk'); selectNone();
  const c = CORR.map((k) => k.x), f = CROSS[0].z, bl = CROSS[1].z, br = CROSS[2].z;
  const steps = [
    { x: c[0], z: START.z, cap: 'Entrada da MACLED', sub: 'Desce a escada e já está no LD1 · começa no 1 e acaba no 4' },
    { x: c[0], z: FZ - 0.6, cap: 'LD1', sub: 'Porta-palete laranja à esquerda · parede de bloco à direita', bias: 0.4 },
    { x: c[0], z: LINES[0].z1 + 1.2, cap: 'LD1 até o final', sub: 'Cada quadrado é uma coluna · cada andar é uma prateleira', bias: 0.4 },
    { x: c[0], z: bl }, { x: c[1], z: bl, cap: 'LD2', sub: 'À direita do LD1' },
    { x: c[1], z: LINES[1].z1 + 1.2, bias: -0.35 }, { x: c[1], z: FZ - 0.4, cap: 'LD2', sub: 'Estantes laranja dos dois lados', bias: -0.35 },
    { x: c[1], z: f }, { x: c[2], z: f, cap: 'LD3', sub: 'Aí vem o LD3 · longarina amarela' },
    { x: c[2], z: FZ - 0.5, bias: -0.35 }, { x: c[2], z: br, cap: 'Fundo do LD3', sub: 'O lado direito do LD3 vai até a coluna 12' },
    { x: c[3], z: br, cap: 'LD4', sub: 'O LD4 é o mais comprido' },
    { x: c[3], z: FZ - 0.2, bias: -0.35 }, { x: c[3], z: -1.0, cap: 'Começo do LD4 é aqui', sub: 'Na porta de enrolar' },
    { x: c[3], z: FZ - 0.6, cap: 'LD4', sub: 'Esquerda colunas 01 a 12 · direita quadros, armário e colunas 06 a 09', bias: 0.3 },
    { x: c[3], z: LINES[5].z1 - 0.6, cap: 'Final do LD4', sub: 'E aí acabam todos os LD · lado é igual a LD', bias: 0.2 },
  ];
  P.x = START.x; P.z = START.z; P.yaw = 0; P.pitch = -0.04;
  let curBias = 0, si = 0;
  const pts = steps.map((s) => ({ x: s.x, z: s.z }));
  tour = { steps };
  $('b-tour').setAttribute('aria-pressed', 'true');
  auto = {
    pts, i: 0, speed: 2.0,
    bias: () => curBias,
    onStep: () => { if (auto && auto.i !== si) { si = auto.i; const s = steps[Math.min(si, steps.length - 1)]; if (s.cap) caption(s.cap, s.sub); curBias = s.bias || 0; } },
    done: () => { tour = null; $('b-tour').setAttribute('aria-pressed', 'false'); setTimeout(() => { $('cap').hidden = true; }, 2500); },
  };
  caption(steps[0].cap, steps[0].sub);
  wake();
}
function caption(t, s) { const c = $('cap'); c.textContent = t; if (s) { const sm = document.createElement('small'); sm.textContent = s; c.appendChild(sm); } c.hidden = false; }

/* ===================== render e pós-processamento ===================== */
let composer = null, gtao = null, bloom = null;
function makeComposer() {
  const w = innerWidth, h = innerHeight, pr = R.getPixelRatio();
  const rt = new T.WebGLRenderTarget(w * pr, h * pr, { type: T.HalfFloatType, samples: 4 });
  composer = new EffectComposer(R, rt);
  composer.addPass(new RenderPass(S, cam));
  gtao = new GTAOPass(S, cam, w, h); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = 0.9;
  gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  composer.addPass(gtao);
  bloom = new UnrealBloomPass(new T.Vector2(w, h), 0.28, 0.45, 0.97); composer.addPass(bloom);
  composer.addPass(new OutputPass());
}
function resize() {
  const w = innerWidth, h = innerHeight;
  R.setPixelRatio(quality === 'a' ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1.25));
  R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  if (quality === 'a') { if (!composer) makeComposer(); composer.setPixelRatio(R.getPixelRatio()); composer.setSize(w, h); }
  wake();
}
function render() { if (quality === 'a' && composer) composer.render(); else R.render(S, cam); }
function setQuality(q) {
  quality = q; $('qa').setAttribute('aria-pressed', String(q === 'a')); $('qb').setAttribute('aria-pressed', String(q === 'b'));
  LIGHTS.forEach((l, i) => (l.visible = q === 'a' || i % 2 === 0));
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
  const W = mmc.width, H = mmc.height, pad = 16, s = Math.min((W - 2 * pad) / HALLX, (H - 2 * pad - 22) / -BACKR);
  Object.assign(MMS, { s, ox: (W - HALLX * s) / 2, oy: H - pad - 18 });
  mmBase = cvs(W, H, (g) => {
    g.fillStyle = '#1b1e22'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2c3035'; g.beginPath(); [[0, 0], [HALLX, 0], [HALLX, BACKR], [STEPX, BACKR], [STEPX, BACKL], [0, BACKL]].forEach(([x, z], i) => (i ? g.lineTo(mx(x), mz(z)) : g.moveTo(mx(x), mz(z)))); g.closePath(); g.fill();
    g.fillStyle = '#7d8288'; g.fillRect(mx(3.5), mz(LINES[0].z1), 0.15 * s + 1, (FZ - LINES[0].z1) * s);
    g.fillStyle = '#5d6268'; PILLARS.forEach(([x, z]) => g.fillRect(mx(x - 0.2), mz(z - 0.2), 0.4 * s + 1, 0.4 * s + 1));
    LINES.forEach((L) => {
      g.fillStyle = L.beam === 'or' ? '#c9531f' : '#d9a514';
      g.fillRect(mx(L.x0), mz(L.z1), (L.x1 - L.x0) * s, L.nb * BW * s);
      g.fillStyle = 'rgba(255,255,255,.92)';
      for (let b = 0; b < L.nb; b++) { let has = false; for (const a in DATA.ad) { const sl = slotOf(a); if (sl && !sl.arm && sl.L === L && sl.bay === b) { has = true; break; } } if (has) g.fillRect(L.f > 0 ? mx(L.x1) - 3 : mx(L.x0), mz(L.z0 - (b + 1) * BW) + 2, 3, BW * s - 4); }
    });
    const A = armSlot(); g.fillStyle = '#ddd6c1'; g.fillRect(mx(A.x - A.d / 2), mz(A.z - A.w / 2), A.d * s, A.w * s);
    g.fillStyle = '#e0560f'; g.fillRect(mx(13.7), mz(0) - 2, 2.6 * s, 4);
    g.fillStyle = '#c4c8cc'; g.fillRect(mx(1.2), mz(0) - 2, 2.2 * s, 4);
    g.font = '700 15px "Geist",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    CORR.forEach((c) => { const t = c.name, w = g.measureText(t).width + 10, y = mz(FZ - 1.6); g.fillStyle = 'rgba(17,19,22,.88)'; g.fillRect(mx(c.x) - w / 2, y - 10, w, 20); g.fillStyle = '#fff'; g.fillText(t, mx(c.x), y); });
    g.fillStyle = '#c4c8cc'; g.font = '700 11px "Geist",sans-serif'; g.fillText('ESCADA', mx(2.3), H - 9); g.fillText('PORTA', mx(15.0), H - 9);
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
  let tx = x, tz = z; const ci = CORR.reduce((b, c, i) => (Math.abs(c.x - x) < Math.abs(CORR[b].x - x) ? i : b), 0);
  if (collide(x, z)) { tx = CORR[ci].x; tz = Math.max(CORR[ci].zEnd + 0.6, Math.min(-0.8, z)); }
  setMode('walk'); const pts = route(tx, tz); showPath([{ x: P.x, z: P.z }, ...pts]); auto = { pts, i: 0, speed: 2.8 }; wake();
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
  else if (drag.b === 2 || e.shiftKey || pts.size === 2) { const s = O.r * 0.0018, c = Math.cos(O.th), si = Math.sin(O.th); O.tx = Math.min(HALLX, Math.max(0, O.tx - (dx * c - dy * si) * s)); O.tz = Math.min(0, Math.max(BACKR, O.tz - (dx * si + dy * c) * s)); }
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
    if (mode === 'top') { setMode('walk'); P.x = Math.min(HALLX - 0.5, Math.max(0.5, h.floor.x)); P.z = Math.min(-0.6, Math.max(BACKR + 0.6, h.floor.z)); if (collide(P.x, P.z)) { const ci = CORR.reduce((b, c, i) => (Math.abs(c.x - P.x) < Math.abs(CORR[b].x - P.x) ? i : b), 0); P.x = CORR[ci].x; } return; }
    const tx = h.floor.x, tz = h.floor.z; if (collide(tx, tz)) return;
    const pts2 = Math.hypot(tx - P.x, tz - P.z) < 6 && !(corrIndexAt(P.x, P.z) !== corrIndexAt(tx, tz) && corrIndexAt(tx, tz) >= 0) ? [{ x: tx, z: tz }] : route(tx, tz);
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
  buildLevelButtons();
  const nP = Object.keys(DATA.it).length, nA = Object.keys(DATA.ad).length;
  $('sub').textContent = 'Galpão · LD1 a LD4 · ' + nP + ' produtos com saldo em ' + nA + ' endereços';
  prog(0.9, 'Acendendo as luzes…'); await frame();
  setQuality(quality); applyLayers(); hint();
  R.compile(S, cam);
  prog(1); await frame();
  $('load').classList.add('out'); setTimeout(() => $('load').remove(), 700);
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
start().catch((e) => { console.error(e); $('ld-s').textContent = 'Não consegui montar o 3D neste aparelho.'; });

/* para testes automáticos */
window.__ml3d = { freeze: (v) => { frozen = v; }, step: (dt) => { advance(dt); updateCam(); render(); drawMM(); }, P, O, setMode, goTo, select, startTour, wake, get SLOT() { return SLOT; }, get DATA() { return DATA; }, setQuality, applyLayers, lay };
