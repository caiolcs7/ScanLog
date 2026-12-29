/* Stoq · abertura do MACLED 3D. Roda antes do 3D (script comum, sem depender da placa de vídeo):
   mostra o progresso, percebe quando algo trava ou dá erro e oferece tentar de novo / abrir no modo leve. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var STEPS = [[0.2, 'Produtos do Protheus'], [0.7, 'Galpão e prateleiras'], [0.9, 'Caixas nos endereços'], [1, 'Luz e gráficos']];
  var last = Date.now(), done = false, failed = false, cur = 0;
  function steps() {
    var ol = $('ld-st'); if (!ol || ol.childNodes.length) return;
    STEPS.forEach(function (s) { var li = document.createElement('li'); li.textContent = s[1]; ol.appendChild(li); });
  }
  function set(p, s) {
    if (failed) return; last = Date.now(); cur = Math.max(cur, p); steps();
    var pc = Math.round(cur * 100);
    $('ld-i').style.transform = 'scaleX(' + Math.max(0.02, cur) + ')'; $('ld-p').textContent = pc + '%';
    if (s) $('ld-s').textContent = s;
    var li = $('ld-st').children;
    for (var i = 0; i < li.length; i++) { li[i].className = cur >= STEPS[i][0] ? 'ok' : (i === 0 || cur >= STEPS[i - 1][0]) ? 'now' : ''; }
  }
  function fail(msg, detail) {
    if (done) return; failed = true;
    var l = $('load'); l.classList.remove('out'); l.classList.add('err');
    $('ld-s').textContent = msg; $('ld-p').textContent = '';
    if (detail) $('ld-d').textContent = String(detail).slice(0, 220);
    $('ld-a').hidden = false;
  }
  function finish() { done = true; $('load').classList.add('out'); }
  window.ML_LOAD = { set: set, fail: fail, done: finish };
  document.addEventListener('DOMContentLoaded', function () {
    steps(); if (cur < 0.01) set(0.01, 'Baixando o 3D…');
    $('ld-r').addEventListener('click', function () { try { sessionStorage.removeItem('ml3d-safe'); } catch { /* sem armazenamento */ } location.reload(); });
    $('ld-l').addEventListener('click', function () { try { sessionStorage.setItem('ml3d-safe', '1'); } catch { /* sem armazenamento */ } location.reload(); });
  });
  /* erro de programa antes de terminar: mostra o motivo em vez de ficar parado */
  window.addEventListener('error', function (e) { if (!done) fail('Não consegui abrir o 3D neste computador.', e.message || (e.target && e.target.src ? 'Falhou ao baixar ' + e.target.src.split('/').pop() : '')); }, true);
  window.addEventListener('unhandledrejection', function (e) { if (!done) fail('Não consegui abrir o 3D neste computador.', e.reason && (e.reason.message || e.reason)); });
  /* nada avançou em 30 s: algo travou (rede ou placa de vídeo) */
  setInterval(function () { if (!done && !failed && Date.now() - last > 30000) fail('O 3D está demorando mais que o normal.', 'Parou em ' + Math.round(cur * 100) + '%'); }, 2000);
})();
