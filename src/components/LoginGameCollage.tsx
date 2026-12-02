"use client";

import { useEffect, useRef } from "react";
import { Flag, Maximize } from "lucide-react";
import { WindowDots } from "./GameWindowBar";

type Scene = "snake" | "blocks" | "race" | "jump";

const games: { scene: Scene; name: string }[] = [
  { scene: "snake", name: "贪吃蛇" },
  { scene: "blocks", name: "彩虹打砖块" },
  { scene: "jump", name: "森林探险" },
  { scene: "race", name: "小车竞速" },
];

function drawScene(ctx: CanvasRenderingContext2D, scene: Scene) {
  const width = 420;
  const height = 236;
  const rect = (x: number, y: number, w: number, h: number, color: string, radius = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  };
  const circle = (x: number, y: number, radius: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  const path = (color: string, points: () => void, lineWidth: number, dashed = false) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dashed ? [13, 11] : []);
    ctx.beginPath();
    points();
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const grove = (x: number, y: number, r: number) => {
    circle(x, y + 3, r, "#218d45");
    circle(x - r / 3, y - r / 4, r * .75, "#63bc47");
    circle(x + r / 2, y - r / 5, r * .52, "#54ad44");
  };

  if (scene === "snake") {
    rect(0, 0, width, height, "#dff3b2");
    for (let x = 0; x < width; x += 22) path("#bad88c", () => { ctx.moveTo(x, 0); ctx.lineTo(x, height); }, 1);
    for (let y = 0; y < height; y += 22) path("#bad88c", () => { ctx.moveTo(0, y); ctx.lineTo(width, y); }, 1);
    [[77,150], [77,126], [77,102], [101,102], [125,102], [149,102], [173,102], [197,102], [221,102]].forEach(([x,y]) => {
      rect(x, y + 4, 26, 28, "#35880e", 8);
      rect(x, y, 26, 26, "#7bd118", 7);
      rect(x + 3, y + 4, 17, 5, "#a3e550", 3);
    });
    rect(241, 80, 43, 49, "#388e11", 13);
    rect(241, 77, 43, 45, "#80d51d", 13);
    circle(255, 94, 7, "#fff"); circle(272, 94, 7, "#fff");
    circle(257, 94, 3.4, "#15282e"); circle(274, 94, 3.4, "#15282e");
    rect(252, 108, 22, 4, "#2e7911", 2);
    circle(339, 118, 17, "#bd1e31"); circle(350, 117, 16, "#f43b3e");
    circle(337, 110, 5, "#fc7c72"); rect(344, 92, 4, 13, "#7a4928", 2);
    ctx.save(); ctx.translate(348, 98); ctx.rotate(-.5); rect(0, -6, 18, 9, "#429c26", 5); ctx.restore();
    return;
  }

  if (scene === "blocks") {
    rect(0, 0, width, height, "#142952");
    const colors = ["#fd685d", "#ff9d4f", "#fcdc4d", "#5dcf88", "#41b5ee", "#a27aff"];
    colors.forEach((color, row) => {
      for (let col = 0; col < 8; col++) {
        if (row > 3 && (col + row * 3) % 6 === 0) continue;
        rect(16 + col * 49, 19 + row * 22, 45, 17, color, 4);
        rect(18 + col * 49, 20 + row * 22, 41, 3, "#ffffff44", 2);
      }
    });
    path("#c6e8ff56", () => { ctx.moveTo(184, 205); ctx.lineTo(213, 166); }, 8);
    circle(215, 164, 8, "#fff");
    rect(145, 209, 92, 11, "#71caff", 6);
    rect(153, 209, 76, 3, "#e4f7ff", 3);
    return;
  }

  if (scene === "race") {
    rect(0, 0, width, height, "#9ddd55");
    [[31,31,29], [114,42,15], [264,146,26], [369,195,31], [397,163,17], [80,219,16], [177,202,26], [222,24,17]].forEach(([x,y,r]) => grove(x,y,r));
    const track = () => { ctx.moveTo(-38, 194); ctx.bezierCurveTo(64, 64, 129, 65, 192, 121); ctx.bezierCurveTo(278, 202, 355, 121, 459, 38); };
    path("#f9f2cf", track, 79);
    path("#ea5248", track, 77, true);
    path("#626b79", track, 64);
    path("#faf3c9", track, 3, true);
    ctx.save(); ctx.translate(131, 100); ctx.rotate(.22);
    rect(-23, -14, 46, 30, "#283348", 7);
    rect(-24, -11, 48, 23, "#fb8c30", 7);
    rect(-4, -9, 16, 19, "#25384e", 4);
    rect(-20, -7, 12, 3, "#ffdb8b", 2);
    rect(19, -8, 5, 5, "#fff8d5", 2); rect(19, 4, 5, 5, "#fff8d5", 2);
    ctx.restore();
    ctx.save(); ctx.translate(352, 107); ctx.rotate(-.72);
    for (let y = -30; y < 30; y += 10) for (let x = 0; x < 20; x += 10) rect(x, y, 10, 10, (x + y) % 20 === 0 ? "#fff" : "#252b36");
    ctx.restore();
    return;
  }

  rect(0, 0, width, height, "#69c6f7");
  [[45,52], [162,38], [305,58]].forEach(([x,y]) => {
    rect(x, y, 66, 17, "#dff6ff", 8);
    circle(x + 24, y + 2, 13, "#dff6ff"); circle(x + 43, y + 3, 10, "#dff6ff");
  });
  [[-5,188,44], [67,192,29], [216,210,57], [410,186,34]].forEach(([x,y,r]) => grove(x,y,r));
  const platforms = [[0,168,137], [160,189,121], [296,142,124]];
  platforms.forEach(([x,y,w]) => {
    rect(x, y, w, height - y, "#ce8c44");
    ctx.save(); ctx.beginPath(); ctx.rect(x,y,w,height-y); ctx.clip();
    for (let row = 0; y + row * 16 < height; row++) for (let col = 0; col * 16 < w; col++) {
      if ((col + row) % 2 === 0) rect(x + col * 16, y + row * 16, 16, 16, "#b5793b");
    }
    ctx.restore();
    rect(x, y, w, 13, "#4b9e24", 5); rect(x, y, w, 8, "#8cd631", 4);
  });
  [174, 208, 242].forEach((x) => { circle(x, 147, 9, "#cb790b"); circle(x, 145, 8, "#ffce42"); rect(x-1, 141, 3, 8, "#fff18a", 2); });
  rect(350, 93, 4, 49, "#573b2a", 2);
  ctx.fillStyle = "#f27a2b"; ctx.beginPath(); ctx.moveTo(354,94); ctx.lineTo(378,103); ctx.lineTo(354,114); ctx.fill();
  rect(98, 121, 30, 37, "#1a3c61", 7);
  rect(101, 137, 24, 17, "#2876c8", 5);
  rect(103, 120, 23, 17, "#ffd593", 5);
  rect(100, 115, 29, 9, "#ef6343", 4);
  circle(120, 129, 2.5, "#172947");
  rect(96, 151, 13, 6, "#172947", 3); rect(119, 154, 14, 6, "#172947", 3);
}

function GameScene({ scene }: { scene: Scene }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.scale(2, 2);
    drawScene(context, scene);
    context.resetTransform();
  }, [scene]);

  return <canvas ref={canvas} width={840} height={472} />;
}

export default function LoginGameCollage() {
  return <div className="login-collage" aria-hidden="true">
    <Flag className="login-collage-flag" />
    <span className="login-collage-pixels" />
    {games.map(({ scene, name }) => (
      <div key={scene} className={`login-game-window login-game-window-${scene}`}>
        <div className="login-game-chrome"><WindowDots /><span>{name}</span><Maximize size={13} /></div>
        <GameScene scene={scene} />
      </div>
    ))}
  </div>;
}
