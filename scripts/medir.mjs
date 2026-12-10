// Banco de pruebas de rendimiento: abre Chrome sin ventana, entra en la biblioteca
// y lee lo que mide la propia aplicación (ms de gráfica por fotograma, fps y resolución).
//
//   node scripts/medir.mjs <carpetaPerfil> [url] [--alta-gpu] [--js "código extra que devuelve algo"] [--captura imagen.png]
//
// <carpetaPerfil> es una carpeta vacía cualquiera FUERA del proyecto (perfil temporal de Chrome).
// Sin --alta-gpu, Chrome usa la gráfica que Windows le dé (en un portátil, la integrada);
// con --alta-gpu se le obliga a usar la dedicada. Hace falta el servidor en marcha (npm run dev).
// Añade &res=fija a la url para medir sin la resolución que se ajusta sola.
// La ruta de Chrome se puede cambiar con la variable de entorno CHROME.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const perfil = args[0];
if (!perfil) {
  console.log('Falta la carpeta de perfil. Uso: node scripts/medir.mjs <carpetaPerfil> [url] [--alta-gpu]');
  process.exit(1);
}
const url = args[1] && !args[1].startsWith('--') ? args[1] : 'http://localhost:5180/?ejemplo&metricas';
const altaGpu = args.includes('--alta-gpu');
const iJs = args.indexOf('--js');
const extra = iJs >= 0 ? args[iJs + 1] : 'null';
const iCap = args.indexOf('--captura');
const captura = iCap >= 0 ? args[iCap + 1] : '';
const PUERTO = 9377;
const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${perfil}`, '--window-size=1920,1080', '--force-device-scale-factor=1.25',
  '--no-first-run', '--disable-extensions', '--mute-audio', ...(altaGpu ? ['--force_high_performance_gpu'] : []), 'about:blank',
], { stdio: 'ignore' });
const sleep = (t) => new Promise((r) => setTimeout(r, t));
try {
  let ws;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try {
      const r = await fetch(`http://127.0.0.1:${PUERTO}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
      ws = (await r.json()).webSocketDebuggerUrl;
      break;
    } catch { /* aún arrancando */ }
  }
  if (!ws) throw new Error('Chrome no respondió');
  const s = new WebSocket(ws);
  await new Promise((r, j) => { s.onopen = r; s.onerror = j; });
  let id = 0;
  const pend = new Map();
  s.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); s.send(JSON.stringify({ id: n, method, params })); });
  const evaluar = async (expression) => {
    const m = await cdp('Runtime.evaluate', { expression: `(async()=>{${expression}})()`, awaitPromise: true, returnByValue: true });
    if (m.result?.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails.exception?.description ?? m.result.exceptionDetails));
    return m.result?.result?.value;
  };
  await sleep(2500);
  const res = await evaluar(`
    const sleep=t=>new Promise(r=>setTimeout(r,t));
    for(let i=0;i<60 && !window.__jugador;i++) await sleep(250);
    const J=window.__jugador; J.activar(true); await sleep(5000);
    J.teletransportar(0,0.95,9.2); await sleep(400); J.mirar(0,0.25); await sleep(1500);
    const {gl,scene}=window.__three;
    // Media de lo que publica la propia aplicación (cronómetro de gráfica incluido) durante un rato.
    window.__medir=async(ms=3000)=>{ await sleep(900); const g=[],f=[]; let e=0; const t0=performance.now(); while(performance.now()-t0<ms){ const m=window.__metricas; g.push(m.gpuMs); f.push(m.fps); e=m.escala; await sleep(250);} const med=a=>+(a.reduce((s,v)=>s+v,0)/a.length).toFixed(1); return {gpu:med(g), fps:med(f), escala:e}; };
    const m0=window.__metricas;
    const r={gpu: m0.grafica, lienzo:[gl.domElement.width, gl.domElement.height], draws:m0.draws, tri:m0.triangulos};
    r.base=await window.__medir();
    r.extra=await (async()=>{ ${extra} })();
    return r;`);
  console.log(JSON.stringify(res, null, 1));
  if (captura) {
    const img = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(captura, Buffer.from(img.result.data, 'base64'));
  }
  s.close();
} catch (e) {
  console.log('ERROR', e.message);
} finally {
  chrome.kill();
}
