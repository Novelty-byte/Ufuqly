import { LOGO_LETTERS, LOGO_SIZE } from "@/components/site/wordmark";
import type { Messages } from "@/messages/en";

/** The words in the film. On the airport's board his own flight is the last one. */
export type StoryText = Messages["landing"]["story"]["film"];

// one big picture with every card on it, four in a row
export const CELL = { w: 512, h: 340 } as const;
const ROWS = 6;
/** How far below the edge of its cell a sign begins. */
export const SIGN = 10;
export const AT = { found: 0, plan: 8, ufuqly: 12, pass: 13, search: 14, tick: 15, typing: 16, enough: 17, surprise: 18, off: 19, board: 20, gate: 22 } as const;
const INK = "#0f1830";
const QUIET = "#566179";
const PAPER = "#f8f4ea";
const BLUE = "#1f7fae";
const RUST = "#b0432b";
const AMBER = "#e6a83c";

/** Draws the cards like the captions: flat paper, an ink line round it, and a hard shadow. */
export async function drawCards(text: StoryText, fonts: { head: string; body: string; comic: string }) {
  const canvas = document.createElement("canvas");
  canvas.width = CELL.w * 4;
  canvas.height = CELL.h * ROWS;
  const c = canvas.getContext("2d")!;
  const all: (() => void)[] = [];
  const cell = (n: number, draw: () => void) =>
    all.push(() => {
      c.save();
      c.translate((n % 4) * CELL.w + 6, Math.floor(n / 4) * CELL.h + 6);
      draw();
      c.restore();
    });
  // the paper itself, without its shadow
  const W = CELL.w - 24;
  const H = CELL.h - 24;
  const box = (x: number, y: number, w: number, h: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  const paper = (w = W, h = H, r = 20, color = PAPER) => {
    box(11, 12, w, h, r, INK);
    box(0, 0, w, h, r, INK);
    box(6, 6, w - 12, h - 12, r - 6, color);
  };
  const line = (color: string, width: number, ...points: number[]) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c[i ? "lineTo" : "moveTo"](points[i], points[i + 1]);
    c.stroke();
  };
  /** Words in at most `lines` lines, smaller if they don't fit. Gives back where the next line would stand. */
  const words = (s: string, x: number, y: number, w: number, size: number, color: string, font = fonts.head, weight = 600, lines = 1) => {
    c.fillStyle = color;
    for (let px = size; ; px -= 2) {
      c.font = `${weight} ${px}px ${font}`;
      const out = [""];
      for (const word of s.split(" ")) {
        const next = `${out[out.length - 1]} ${word}`.trim();
        if (c.measureText(next).width <= w || !out[out.length - 1]) out[out.length - 1] = next;
        else out.push(word);
      }
      if (px > 18 && (out.length > lines || out.some((l) => c.measureText(l).width > w))) continue;
      out.forEach((l, i) => c.fillText(l, x, y + i * px * 1.14));
      return y + out.length * px * 1.14;
    }
  };

  text.found.forEach(({ title, trouble }, i) =>
    cell(AT.found + i, () => {
      paper();
      c.save();
      c.beginPath();
      c.roundRect(6, 6, W - 12, H - 12, 14);
      c.clip();
      box(0, 0, W, 58, 0, ["#c9d6e2", "#e9d9b4", "#bfd9e4"][i % 3]);
      box(0, 54, W, 5, 0, INK);
      c.restore();
      for (const k of [0, 1, 2]) box(24 + k * 24, 23, 14, 14, 7, k ? "#8fa0b4" : RUST);
      line(INK, 5, W - 44, 22, W - 28, 38);
      line(INK, 5, W - 28, 22, W - 44, 38);
      const y = words(title, 28, 112, W - 56, 45, INK, fonts.head, 600, 2);
      for (let k = 0; k < (y > 170 ? 1 : 2); k++) box(28, y - 18 + k * 28, (W - 56) * (0.92 - 0.24 * ((k + i) % 2)), 12, 6, "#d6d3ca");
      words(trouble, 28, H - 34, W - 56, 41, RUST, fonts.body, 700);
    }),
  );
  text.plan.forEach(({ name, kind, month }, i) =>
    cell(AT.plan + i, () => {
      paper();
      words(kind, 30, 64, W - 60, 33, BLUE, fonts.body, 700);
      words(name, 30, 130, W - 60, 52, INK, fonts.head, 600, 2);
      box(30, H - 96, W - 60, 4, 0, INK);
      words(month, 30, H - 38, W - 140, 38, QUIET, fonts.body, 600);
      c.strokeStyle = INK;
      c.lineWidth = 5;
      c.beginPath();
      c.arc(W - 58, H - 50, 24, 0, 7);
      c.stroke();
    }),
  );
  cell(AT.ufuqly, () => {
    paper();
    const k = (W - 120) / LOGO_SIZE.width;
    c.save();
    c.translate(60, 56);
    c.scale(k, k);
    for (const { top, bottom } of LOGO_LETTERS) {
      c.fillStyle = INK;
      c.fill(new Path2D(top));
      c.fillStyle = "#2f93c2";
      c.fill(new Path2D(bottom));
    }
    c.restore();
    c.textAlign = "center";
    words(text.ask, W / 2, H - 58, W - 60, 40, INK, fonts.body, 600);
    c.textAlign = "left";
  });
  cell(AT.pass, () => {
    const { title, from, to, gate, seat } = text.pass;
    paper();
    c.save();
    c.beginPath();
    c.roundRect(6, 6, W - 12, H - 12, 14);
    c.clip();
    box(0, 0, W, 78, 0, "#1b2a49");
    box(0, 78, W, 9, 0, AMBER);
    c.restore();
    words(title, 30, 56, W - 60, 38, PAPER, fonts.head, 600);
    words(from, 30, 164, 170, 54, INK, fonts.head, 600);
    c.textAlign = "right";
    words(to, W - 30, 164, 190, 54, INK, fonts.head, 600);
    c.textAlign = "left";
    c.setLineDash([2, 14]);
    line(BLUE, 6, 206, 147, W - 226, 147);
    c.setLineDash([]);
    box(30, 198, W - 60, 4, 0, INK);
    words(gate, 30, 264, 200, 42, INK, fonts.body, 700);
    words(seat, 250, 264, 200, 42, INK, fonts.body, 700);
  });
  cell(AT.tick, () => {
    box(0, 0, 120, 120, 60, INK);
    box(7, 7, 106, 106, 53, "#3f9b66");
    line("#fff", 14, 34, 62, 53, 80, 87, 42);
    // a plain spot of white: for the line, in any colour
    box(200, 0, 60, 60, 0, "#fff");
  });
  // the signs fill their cells to the edge, so they keep away from the cards above them, or a line of them would show there
  cell(AT.board, () => {
    c.translate(-6, SIGN - 6);
    box(0, 0, CELL.w * 2, CELL.h, 0, "#101b36");
    words(text.departures, 40, 62, 600, 40, AMBER, fonts.head, 600);
    text.flights.forEach(({ time, to, gate, state }, i, all) => {
      const his = i === all.length - 1;
      const y = 128 + i * 56;
      if (his) box(24, y - 40, CELL.w * 2 - 48, 54, 8, AMBER);
      for (const [s, x, w] of [[time, 40, 130], [to, 190, 380], [gate, 590, 160], [state, 760, 230]] as const) words(s, x, y, w, 36, his ? INK : "#dfe6ee", fonts.body, his ? 700 : 500);
    });
  });
  cell(AT.gate, () => {
    c.translate(-6, SIGN - 6);
    box(0, 0, CELL.w, 128, 0, "#1b2a49");
    box(0, 0, 128, 128, 0, AMBER);
    // a plane as such signs show it, on its way up
    c.save();
    c.translate(64, 64);
    c.rotate(Math.PI / 4);
    c.fillStyle = INK;
    c.fill(new Path2D("M0-44C5-44 7-36 7-28V-12L42 12V21L7 10V28L17 36V43L0 38L-17 43V36L-7 28V10L-42 21V12L-7-12V-28C-7-36-5-44 0-44Z"));
    c.restore();
    words(text.pass.gate, 160, 88, 330, 70, PAPER, fonts.head, 600);
  });
  const sound = (n: number, s: string, color: string, tilt: number) =>
    cell(n, () => {
      c.font = `800 170px ${fonts.comic}`;
      const px = Math.min(170, (170 * (W - 40) * (s.length > 6 ? 1.75 : 1)) / c.measureText(s).width);
      c.font = `800 ${px}px ${fonts.comic}`;
      const half = s.length > 6 ? [s.slice(0, s.lastIndexOf(" ", s.length / 2 + 3)), s.slice(s.lastIndexOf(" ", s.length / 2 + 3) + 1)] : [s];
      c.translate(W / 2, H / 2);
      c.rotate((tilt * Math.PI) / 180);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineJoin = "round";
      half.forEach((l, i) => {
        const y = (i - (half.length - 1) / 2) * px * 0.95;
        for (const [dx, dy] of [[7, 8], [0, 0]]) {
          c.strokeStyle = INK;
          c.lineWidth = px * 0.17;
          c.strokeText(l, dx, y + dy);
        }
        c.fillStyle = color;
        c.fillText(l, 0, y);
      });
    });
  sound(AT.typing, text.sounds.typing, PAPER, -9);
  sound(AT.enough, text.sounds.enough, "#f0704c", -7);
  sound(AT.surprise, text.sounds.found, AMBER, 6);
  sound(AT.off, text.sounds.off, PAPER, -14);

  // the search box with everything typed; `typed` tells where the end of so many letters is
  const typed: number[] = [];
  cell(AT.search, () => {
    paper(W, 108, 54);
    c.strokeStyle = BLUE;
    c.lineWidth = 7;
    c.beginPath();
    c.arc(50, 49, 15, 0, 7);
    c.stroke();
    line(BLUE, 8, 62, 61, 73, 72);
    c.font = `600 38px ${fonts.body}`;
    c.fillStyle = INK;
    const long = c.measureText(text.search).width;
    const k = Math.min(1, (W - 130) / long);
    c.fillText(text.search, 94, 67, W - 130);
    for (let i = 0; i <= text.search.length; i++) typed.push(6 + 94 + c.measureText(text.search.slice(0, i)).width * k);
  });
  // one card at a time: the page can go on scrolling in between
  for (const card of all) {
    card();
    await new Promise((done) => setTimeout(done));
  }
  return { canvas, typed };
}
/** Where a card is on the picture: left, top, width, height, from 0 to 1. */
export const cut = (n: number, x = 0, y = 0, w: number = CELL.w, h: number = CELL.h) => [((n % 4) * CELL.w + x) / (CELL.w * 4), (Math.floor(n / 4) * CELL.h + y) / (CELL.h * ROWS), w / (CELL.w * 4), h / (CELL.h * ROWS)] as const;
