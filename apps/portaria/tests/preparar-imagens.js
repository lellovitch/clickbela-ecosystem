// Gera rostos de teste a partir das fotos de exemplo do pacote face-api.
// Uso (com o servidor rodando em localhost:3100):
//   node tests/preparar-imagens.js node_modules/@vladmandic/face-api/demo /tmp/teste/img
//   cd /tmp/teste/img && ffmpeg -loop 1 -i p1_0_cam.jpg -t 3 -r 10 -pix_fmt yuv420p cam_A.y4m
const { chromium } = require('playwright');
const fs = require('fs');
const [demo, outDir] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('http://localhost:3100/configurar');
  await p.addScriptTag({ path: demo + '/../dist/face-api.js' });
  const out = await p.evaluate(async (b64s) => {
    const fa = window.faceapi;
    await fa.nets.ssdMobilenetv1.loadFromUri('/models');
    const res = {};
    const crop = (img, box, m, w, h, filter) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#556'; g.fillRect(0, 0, w, h);
      if (filter) g.filter = filter;
      const side = Math.max(box.width, box.height) * m;
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      const scale = Math.min(w, h) / side;
      g.drawImage(img, cx - side / 2, cy - side / 2, side, side, (w - side * scale) / 2, (h - side * scale) / 2, side * scale, side * scale);
      return c.toDataURL('image/jpeg', 0.9).split(',')[1];
    };
    let n = 0;
    for (const [i, b64] of b64s.entries()) {
      const img = new Image(); img.src = 'data:image/jpeg;base64,' + b64; await img.decode();
      const d = await fa.detectAllFaces(img, new fa.SsdMobilenetv1Options({ minConfidence: 0.6 }));
      for (const [j, det] of d.entries()) {
        const k = `p${i + 1}_${j}`;
        res[k] = crop(img, det.box, 2.2, 480, 480);
        if (i === 0 && j === 0) {
          res[k + '_var'] = crop(img, det.box, 1.7, 480, 480, 'brightness(1.15) contrast(0.9)');
          res[k + '_cam'] = crop(img, det.box, 2.6, 640, 480, 'brightness(0.95)');
        }
        n++;
      }
    }
    return res;
  }, ['sample1.jpg', 'sample3.jpg'].map(f => fs.readFileSync(demo + '/' + f).toString('base64')));
  for (const [k, v] of Object.entries(out)) fs.writeFileSync(`${outDir}/${k}.jpg`, Buffer.from(v, 'base64'));
  console.log(Object.keys(out));
  await b.close();
})();
