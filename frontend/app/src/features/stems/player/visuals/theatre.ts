// One carved side of the proscenium, mirrored to frame the empty stage.
// Coordinate system is 1000 units tall. Cache the ornament, relight it live.
const tau = 2 * Math.PI;
function wing(c: CanvasRenderingContext2D) {
  const gold = c.createLinearGradient(0, 0, 306, 0);
  ['#461721', '#cc6631', '#ffb759', '#561323', '#dda051', '#ffdc89', '#994123', '#401328'].forEach((v, i) =>
    gold.addColorStop(i / 7, v),
  );
  const bronze = c.createLinearGradient(47, 0, 261, 0);
  ['#732e21', '#ffb15b', '#a13d28', '#fed178', '#813420', '#371426'].forEach((v, i) => bronze.addColorStop(i / 5, v));
  const arch = 'M16 896V294Q16 193 97 163L150 102L203 163Q284 193 284 294V896Z';
  const path = (d: string, fill: string | CanvasGradient, line = '#471220', width = 3) => {
    const shape = new Path2D(d);
    c.fillStyle = fill;
    c.fill(shape);
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke(shape);
  };
  const oval = (x: number, y: number, rx: number, ry: number, paint: string | CanvasGradient) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    c.fillStyle = paint;
    c.fill();
  };
  c.fillStyle = '#2a0e1b';
  c.fillRect(0, 0, 307, 1000);
  for (let i = 0; i < 13; i++) {
    const x = 302 + 12 * i;
    const fold = c.createLinearGradient(x, 0, x + 12, 0);
    fold.addColorStop(0, '#35051b');
    fold.addColorStop(0.47, '#af192a');
    fold.addColorStop(1, '#5f0923');
    const dx = 12 - i * 0.49;
    const draw = new Path2D(
      'M' + x + ' 0h13Q' + (x - 33) + ' 565 ' + (x + dx - 41) + ' 896h-14Q' + (x - 48) + ' 565 ' + x + ' 0',
    );
    c.fillStyle = fold;
    c.fill(draw);
  }
  c.fillStyle = gold;
  c.fillRect(0, 0, 299, 958);
  path(arch, '#3c1029', '#ffbc65', 14);
  c.save();
  c.clip(new Path2D(arch));
  for (let j = 0; j < 22; j++)
    for (let i = 0; i < 8; i++) {
      const x = i * 38 + 19 * (j % 2),
        y = 150 + j * 36;
      c.save();
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      c.fillStyle = j % 2 ? '#47286e' : '#42184e';
      c.strokeStyle = '#a65a56';
      c.lineWidth = 2;
      c.fillRect(-12, -12, 24, 24);
      c.strokeRect(-12, -12, 24, 24);
      c.restore();
      oval(x, y, 4, 6, '#e99363');
    }
  c.restore();
  for (const x of [10, 281]) {
    c.fillStyle = gold;
    c.fillRect(x - 7, 0, 18, 944);
    for (let i = 0; i < 38; i++) oval(x + 2, 13 + 24 * i, 4, 7, '#ffc875');
  }
  // Recessed lacquer-and-bronze guardian, lotus plinth and fluted headdress.
  for (let i = 0; i < 22; i++) {
    c.save();
    c.translate(150, 429);
    c.rotate((i * tau) / 22);
    oval(0, -95, 11, 29, i % 2 ? '#e9a148' : '#903824');
    c.restore();
  }
  oval(150, 429, 91, 91, '#862529');
  oval(150, 429, 83, 83, '#390f26');
  path('M59 691Q39 587 82 528L125 500H172L218 530Q258 589 236 691Z', bronze);
  path('M116 439Q110 476 130 492L151 507L176 487Q193 465 183 434Z', bronze);
  path('M106 442L121 389L137 375L150 311L164 375L181 389L194 442Z', gold);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = bronze;
    c.fillRect(106 + i * 5, 436 - 12 * i, 88 - 10 * i, 6);
  }
  path('M126 452L144 458L134 459ZM155 458L173 452L162 459Z', '#472028');
  path('M151 454L144 472H155L151 454M140 482H160L150 486Z', '#7d2f1c');
  path('M86 532Q125 652 210 667L222 592Q154 587 136 507Z', gold);
  path('M70 568Q34 656 80 675L156 650L142 632L92 636L103 575Z', bronze);
  path('M214 567Q263 651 221 677L145 656L164 639L204 634L191 578Z', bronze);
  path('M151 682Q55 647 39 705Q15 758 149 755Q283 758 261 705Q239 657 151 682Z', bronze);
  path('M61 725Q173 737 213 690Q187 734 137 752Z', gold);
  for (let i = 0; i < 10; i++) oval(42 + 24 * i, 772, 14, 25, bronze);
  for (let j = 0; j < 6; j++) {
    c.fillStyle = j % 2 ? bronze : gold;
    c.fillRect(23 - j * 4, 790 + j * 21, 254 + j * 8, 19);
  }
  for (let i = 0; i < 9; i++) {
    c.save();
    c.translate(150, 87);
    c.rotate((tau * i) / 9);
    oval(0, -36, 13, 35, '#773125');
    oval(0, -38, 8, 22, '#ffc172');
    c.restore();
  }
}
let trim: HTMLCanvasElement | undefined;
export function theatre(c: CanvasRenderingContext2D, w: number, h: number) {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') return;
  if (!trim) {
    trim = document.createElement('canvas');
    trim.width = 920;
    trim.height = 2000;
    const brush = trim.getContext('2d')!;
    brush.scale(2, 2);
    wing(brush);
  }
  const width = Math.min(w * 0.207, h * 0.44);
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side > 0 ? 0 : w, 0);
    c.scale(side, 1);
    c.drawImage(trim, 0, 0, width, h);
    c.restore();
  }
  const folds = 16;
  for (let i = 0; i < folds; i++) {
    const x = (w * i) / folds,
      span = w / folds;
    const y = h * (0.12 + 0.047 * Math.cos((tau * (i + 0.5)) / folds));
    const g = c.createLinearGradient(x, 0, x + span, 0);
    g.addColorStop(0, '#4a0f20');
    g.addColorStop(0.28, '#a34127');
    g.addColorStop(0.73, '#581822');
    g.addColorStop(1, '#26071b');
    c.fillStyle = g;
    c.strokeStyle = '#d68b45';
    c.lineWidth = h * 0.003;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, y * 0.69);
    c.quadraticCurveTo(x + span * 0.55, y * 1.23, x + span, y * 0.69);
    c.lineTo(x + span, 0);
    c.fill();
    c.stroke();
  }
}
